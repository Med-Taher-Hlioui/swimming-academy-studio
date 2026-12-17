import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origin=process.env.SHARK_SMOKE_ORIGIN??"http://127.0.0.1:3197";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const browserPath=["C:/Program Files/Microsoft/Edge/Application/msedge.exe","C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
assert.ok(browserPath,"Microsoft Edge or Chrome is required.");
const fixture=JSON.parse(process.env.SHARK_MANAGEMENT_FIXTURES??"{}");
assert.ok(fixture.admin?.email?.endsWith("@example.test")&&fixture.admin?.password,"Synthetic local Admin fixture required.");
const run=Date.now().toString(36),profile=mkdtempSync(join(tmpdir(),"shark-coach-smoke-"));
const output=".local-dev/phase63";mkdirSync(output,{recursive:true});
const browser=spawn(browserPath,["--headless=new","--disable-gpu","--disable-background-networking","--no-first-run","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:"ignore"});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let socket,requestPosts=0;const posts=new Set(),pending=new Map();let nextId=0;
async function wait(check,message){for(let i=0;i<300;i++){try{const value=await check();if(value)return value;}catch{}await pause(100);}throw new Error(message);}
try {
  const port=await wait(()=>readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0],"Browser did not start.");
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:"PUT"})).json();
  socket=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
  socket.addEventListener("message",event=>{const item=JSON.parse(event.data);pending.get(item.id)?.(item);if(item.method==="Network.requestWillBeSent"&&item.params.request.method==="POST"&&item.params.request.url.startsWith(origin+"/admin"))posts.add(item.params.requestId);if(item.method==="Network.loadingFinished"&&posts.delete(item.params.requestId))requestPosts++;});
  function cdp(method,params={}){return new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(new Error("Browser command timed out: "+method));},25000);pending.set(id,item=>{clearTimeout(timer);pending.delete(id);if(item.error)reject(new Error("Browser command failed: "+method));else resolve(item.result);});socket.send(JSON.stringify({id,method,params}));});}
  async function evaluate(expression){const result=await cdp("Runtime.evaluate",{expression,returnByValue:true});if(result.exceptionDetails)throw new Error("Browser evaluation failed.");return result.result.value;}
  const q=JSON.stringify;
  async function has(value){await wait(()=>evaluate(`document.body?.innerText.includes(${q(value)})`),"Expected page text was missing.");}
  async function go(route,expected){const marker=await evaluate("window.__sharkOldDocument=true");void marker;await cdp("Page.navigate",{url:origin+route});await wait(()=>evaluate("!window.__sharkOldDocument && document.readyState!=='loading'"),"Page navigation did not finish.");await has(expected);}
  async function submit(selector,values,button){const before=requestPosts;const clicked=await evaluate(`(() => {const f=document.querySelector(${q(selector)});if(!f)return false;for(const [name,value] of Object.entries(${q(values)})){const e=f.elements.namedItem(name);if(!e)return false;if(e.type==='checkbox')e.checked=value;else e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}if(!f.checkValidity())return false;const b=[...f.querySelectorAll('button')].find(e=>e.textContent.trim()===${q(button)});if(!b)return false;b.click();return true;})()`);assert.equal(clicked,true,`Form is valid: ${button}`);await wait(()=>requestPosts>before,"Expected a completed mutation request.");await pause(350);}
  async function saveNotice(){await has("Modifications enregistrées.");}
  await cdp("Network.enable");await cdp("Page.enable");
  await go("/admin/login","Admin sign-in");
  await submit("form",{email:fixture.admin.email,password:fixture.admin.password},"Sign in");await has("Vue d’ensemble");

  const today=await evaluate("new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())");
  const yesterday=await evaluate("new Date(Date.parse('"+today+"T00:00:00Z')-86400000).toISOString().slice(0,10)");
  const tomorrow=await evaluate("new Date(Date.parse('"+today+"T00:00:00Z')+86400000).toISOString().slice(0,10)");
  const coachName=`Entraîneur synthétique ${run}`,editedCoach=`Entraîneur modifié ${run}`;
  await go("/admin/coaches","Ajouter un entraîneur");
  assert.equal(await evaluate("(() => {const f=document.querySelector('.coach-form');f.elements.namedItem('name').value='';return f.checkValidity();})()"),false,"Coach name is required");
  await submit(".coach-form",{name:coachName},"Créer la fiche entraîneur");await saveNotice();await has(coachName);await has("Aucun compte associé à cette fiche");
  const coachId=await evaluate("new URLSearchParams(location.search).get('coach')");assert.match(coachId,/^[0-9a-f-]{36}$/i);
  await submit(".coach-form",{name:editedCoach},"Enregistrer les modifications");await has(editedCoach);await saveNotice();await cdp("Page.reload");await has(editedCoach);
  console.log("PASS coach creation, profile, edit and reload persistence");

  await go("/admin/groups","Create training group");
  const groupName=`Groupe coach synthétique ${run}`;
  await submit("form:has(input[name=capacity])",{name:groupName,level:"beginner",capacity:"8",schedule:"Créneau synthétique"},"Create group");await has(groupName);await saveNotice();
  const groupId=await evaluate("new URLSearchParams(location.search).get('group')");assert.match(groupId,/^[0-9a-f-]{36}$/i);
  await go("/admin/swimmers","Ajouter un nageur");const swimmerName=`Nageur coach synthétique ${run}`;
  await submit(".swimmer-create-card form",{name:swimmerName,level:"beginner",status:"active"},"Créer la fiche nageur");await has(swimmerName);await saveNotice();
  const swimmerId=await evaluate("new URLSearchParams(location.search).get('swimmer')");assert.match(swimmerId,/^[0-9a-f-]{36}$/i);
  await go(`/admin/groups?group=${groupId}&swimmer=${swimmerId}`,groupName);
  await submit("form:has(select[name=swimmer]):has(select[name=group])",{swimmer:swimmerId,group:groupId,from:yesterday},"Assign swimmer");await has("1 / 8 places occupied today");await saveNotice();
  await go(`/admin/coaches?coach=${coachId}`,editedCoach);await has("Affecter à un groupe");
  await submit("details.coach-assignment-details form",{group:groupId,from:yesterday,until:"",primary:true},"Affecter l’entraîneur");await saveNotice();await has(groupName);await has(swimmerName);
  await cdp("Page.reload");await has(groupName);await has(swimmerName);
  console.log("PASS dated coach assignment, group roster relationship and refresh persistence");

  await submit("details.coach-assignment-details form",{group:groupId,from:yesterday,until:"",primary:true},"Affecter l’entraîneur");await has("conflit");
  assert.equal(await evaluate("document.querySelectorAll('.coach-history > li').length"),1,"Conflicting assignment must not add a row");
  await submit("details.coach-assignment-details form",{group:groupId,from:tomorrow,until:today,primary:false},"Affecter l’entraîneur");await has("Vérifiez les informations saisies.");
  console.log("PASS overlapping-assignment conflict and invalid-date validation");

  await go(`/admin/groups?group=${groupId}`,groupName);await has(editedCoach);await has(swimmerName);
  await go(`/admin/swimmers?swimmer=${swimmerId}`,swimmerName);await has(editedCoach);
  console.log("PASS group and swimmer views resolve the same authoritative coach assignment");

  await go(`/admin/coaches?q=${encodeURIComponent(editedCoach)}&status=current&account=unlinked`,editedCoach);
  await has("1 résultat");
  await go(`/admin/coaches?q=aucun-${run}`,"Aucun entraîneur correspondant");
  await go(`/admin/coaches?page=999`,"Entraîneurs");await has("page 1 sur");
  await go(`/admin/coaches?coach=${coachId}`,editedCoach);await has("Historique des affectations");
  console.log("PASS name search, account/status filters, empty search and stale-page clamping");

  await go(`/admin/coaches?coach=${coachId}`,editedCoach);
  await submit(".coach-history form:has(input[name=kind][value=coach])",{until:today},"Terminer l’affectation");await saveNotice();await has("Terminée");
  await cdp("Page.reload");await has("Aucune affectation de groupe active aujourd’hui");
  await go(`/admin/groups?group=${groupId}`,groupName);await has("0 / 8 places occupied today");
  await go(`/admin/swimmers?swimmer=${swimmerId}`,swimmerName);await has("Aucun entraîneur affecté à ces groupes.");
  console.log("PASS ending assignment, preserved history and related-view updates");

  // Separate unassigned coach tests the reversible archive flow without touching roster history.
  await go("/admin/coaches","Ajouter un entraîneur");const archiveName=`Entraîneur archivage synthétique ${run}`;
  await submit(".coach-form",{name:archiveName},"Créer la fiche entraîneur");await saveNotice();
  await submit(".coach-form",{name:archiveName,archive:true,confirmArchive:false},"Enregistrer les modifications");await has("Vérifiez les informations saisies.");
  await submit(".coach-form",{name:archiveName,archive:true,confirmArchive:true},"Enregistrer les modifications");await saveNotice();await has("ARCHIVÉE");await cdp("Page.reload");await has("ARCHIVÉE");
  await submit(".coach-form",{archive:false},"Enregistrer les modifications");await saveNotice();await has("ACTIVE");await cdp("Page.reload");await has("ACTIVE");
  await go(`/admin/coaches?status=archived&q=${encodeURIComponent(archiveName)}`,"Aucun entraîneur correspondant");
  console.log("PASS confirmed archive, restore and archive-filter behavior");

  await go(`/admin/coaches?coach=${coachId}`,editedCoach);
  for(const width of [1440,1024,768,390,320]) {
    await cdp("Emulation.setDeviceMetricsOverride",{width,height:1000,deviceScaleFactor:1,mobile:width<768});
    assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true,`Page-level horizontal overflow at ${width}px`);
    const shot=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
    writeFileSync(join(output,`coaches-${width}.png`),Buffer.from(shot.data,"base64"));
  }
  console.log("PASS 320, 390, 768, 1024 and 1440px layouts; screenshots saved under .local-dev/phase63/");
} finally {socket?.close();browser.kill();await pause(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
