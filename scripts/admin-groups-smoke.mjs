import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origin=process.env.SHARK_SMOKE_ORIGIN??"http://127.0.0.1:3197";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const fixture=JSON.parse(process.env.SHARK_MANAGEMENT_FIXTURES??"{}");
assert.ok(fixture.admin?.email?.endsWith("@example.test")&&fixture.admin?.password,"Synthetic local Admin fixture required.");
const browserPath=["C:/Program Files/Microsoft/Edge/Application/msedge.exe","C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
assert.ok(browserPath,"Microsoft Edge or Chrome is required.");
const output=".local-dev/phase64";mkdirSync(output,{recursive:true});
const run=Date.now().toString(36),profile=mkdtempSync(join(tmpdir(),"shark-groups-smoke-"));
const browser=spawn(browserPath,["--headless=new","--disable-gpu","--disable-background-networking","--no-first-run","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:"ignore"});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket,nextId=0;const pending=new Map();
async function wait(check,message){for(let i=0;i<300;i++){try{const value=await check();if(value)return value;}catch{}await pause(100);}throw new Error(message);}
try {
  const port=await wait(()=>readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0],"Browser did not start.");
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:"PUT"})).json();socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
  socket.addEventListener("message",event=>{const response=JSON.parse(event.data);pending.get(response.id)?.(response);});
  function cdp(method,params={}){return new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(new Error("Browser command timed out: "+method));},25000);pending.set(id,response=>{clearTimeout(timer);pending.delete(id);if(response.error)reject(new Error("Browser command failed: "+method));else resolve(response.result);});socket.send(JSON.stringify({id,method,params}));});}
  async function evaluate(expression){const result=await cdp("Runtime.evaluate",{expression,returnByValue:true});if(result.exceptionDetails)throw new Error("Browser evaluation failed.");return result.result.value;}
  const quote=JSON.stringify,has=async text=>{await wait(()=>evaluate(`document.body?.innerText.includes(${quote(text)})`),"Expected UI text missing: "+text);};
  async function go(route,expected){await evaluate("window.__sharkOldDocument=true");await cdp("Page.navigate",{url:origin+route});await wait(()=>evaluate("!window.__sharkOldDocument && document.readyState!=='loading'"),"Page navigation did not finish.");await has(expected);}
  async function submit(selector,values,button){const clicked=await evaluate(`(() => {const f=document.querySelector(${quote(selector)});if(!f)return false;for(const [name,value] of Object.entries(${quote(values)})){const e=f.elements.namedItem(name);if(!e)return false;if(e.type==='checkbox')e.checked=value;else e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}if(!f.checkValidity())return false;const b=[...f.querySelectorAll('button')].find(e=>e.textContent.trim()===${quote(button)});if(!b)return false;b.click();return true;})()`);assert.equal(clicked,true,"Form valid: "+button);await has("Modifications enregistrées.");}
  await cdp("Page.enable");await cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
  await go("/admin/login","Admin sign-in");await submit("form",{email:fixture.admin.email,password:fixture.admin.password},"Sign in");await has("Vue d’ensemble");
  const day=await evaluate("new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())");
  const yesterday=await evaluate("new Date(Date.parse('"+day+"T00:00:00Z')-86400000).toISOString().slice(0,10)");
  const name=`Groupe synthétique ${run}`;
  await go("/admin/groups","Créer un groupe");
  assert.equal(await evaluate("(() => {const f=document.querySelector('.group-form');f.elements.namedItem('name').value='';return f.checkValidity();})()"),false,"Group name is required");
  await submit("form.group-form",{name,level:"beginner",capacity:"2",schedule:"Créneau synthétique"},"Créer le groupe");await has(name);
  const group=await evaluate("new URLSearchParams(location.search).get('group')");assert.match(group,/^[0-9a-f-]{36}$/i);await cdp("Page.reload");await has(name);
  await go(`/admin/groups?q=${encodeURIComponent(name)}&level=beginner&status=current`,name);await has("1 résultat");
  console.log("PASS group create, read, validation, filtered search and refresh persistence");

  const swimmerName=`Nageur synthétique ${run}`;
  await go("/admin/swimmers","Ajouter un nageur");await submit(".swimmer-create-card form",{name:swimmerName,level:"beginner",status:"active"},"Créer la fiche nageur");
  const swimmer=await evaluate("new URLSearchParams(location.search).get('swimmer')");assert.match(swimmer,/^[0-9a-f-]{36}$/i);
  await go(`/admin/groups?group=${group}`,name);await has("Affecter ou transférer un nageur");
  await submit("details.group-details form:has(select[name=swimmer])",{swimmer,from:yesterday,until:""},"Affecter au groupe");await has("1/2 places occupées aujourd’hui");await cdp("Page.reload");await has(swimmerName);
  console.log("PASS dated swimmer assignment, roster capacity and refresh persistence");

  const coachName=`Entraîneur synthétique ${run}`;await go("/admin/coaches","Ajouter un entraîneur");await submit(".coach-form",{name:coachName},"Créer la fiche entraîneur");
  const coach=await evaluate("new URLSearchParams(location.search).get('coach')");assert.match(coach,/^[0-9a-f-]{36}$/i);
  await go(`/admin/groups?group=${group}`,name);await submit("details.group-details form:has(select[name=coach])",{coach,from:yesterday,until:"",primary:true},"Affecter l’entraîneur");await has(coachName);
  await go(`/admin/coaches?coach=${coach}`,coachName);await has(name);await has(swimmerName);
  await go(`/admin/swimmers?swimmer=${swimmer}`,swimmerName);await has(coachName);
  console.log("PASS coach assignment, group roster and related Coach/Swimmer views");

  await go(`/admin/groups?group=${group}`,name);await submit("details.group-details form:has(select[name=weekday])",{weekday:"2",startTime:"09:00",endTime:"10:00",from:yesterday,until:""},"Ajouter la règle d’horaire");await has("Mardi · 09:00–10:00");await cdp("Page.reload");await has("Mardi · 09:00–10:00");
  console.log("PASS recurring schedule creation and persistence");

  await submit(".group-profile form:has(input[name=kind][value=swimmer])",{until:day},"Terminer l’affectation");await has("0/2 places occupées aujourd’hui");
  await submit(".group-profile form:has(input[name=kind][value=coach])",{until:day},"Terminer l’affectation");
  await submit(".group-profile form:has(input[name=kind][value=scheduleRule])",{until:day},"Terminer");await has("Terminé");
  await cdp("Page.reload");await has("Historique des nageurs");
  console.log("PASS ending dated relationships and preserving history");

  await go(`/admin/groups?group=${group}`,name);
  await submit(".group-form",{archive:true,confirmArchive:false},"Enregistrer le groupe");await has("Vérifiez les informations saisies.");
  await submit(".group-form",{archive:true,confirmArchive:true},"Enregistrer le groupe");await has("ARCHIVÉE");await cdp("Page.reload");await has("ARCHIVÉE");
  await submit(".group-form",{archive:false},"Enregistrer le groupe");await has("ACTIVE");await cdp("Page.reload");await has("ACTIVE");
  console.log("PASS explicit archive confirmation, restore and refresh persistence");

  for(const width of [320,390,768,1024,1440]) {await cdp("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:width<768});assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true,`Horizontal page overflow at ${width}px`);const shot=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});writeFileSync(join(output,`groups-${width}.png`),Buffer.from(shot.data,"base64"));}
  console.log("PASS 320, 390, 768, 1024 and 1440px layouts; screenshots saved under .local-dev/phase64/");
} finally {socket?.close();browser.kill();await pause(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
