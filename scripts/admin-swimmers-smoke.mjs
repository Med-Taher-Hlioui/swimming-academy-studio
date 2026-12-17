import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const origin=process.env.SHARK_SMOKE_ORIGIN??"http://127.0.0.1:3196";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const fixture=JSON.parse(process.env.SHARK_MANAGEMENT_FIXTURES??"{}");
assert.ok(fixture.admin?.email?.endsWith("@example.test")&&fixture.admin?.password&&fixture.parent?.email?.endsWith("@example.test")&&fixture.parent?.password,"Synthetic local Admin and Parent fixtures required.");
const browserPath=["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe","C:/Program Files/Google/Chrome/Application/chrome.exe"].find(existsSync);
assert.ok(browserPath,"Chrome or Edge is required.");
mkdirSync(".local-dev/phase62",{recursive:true});
const run=Date.now().toString(36),profile=mkdtempSync(join(process.cwd(),".local-dev/phase62/chrome-"));
const chrome=spawn(browserPath,["--headless=new","--disable-gpu","--disable-background-networking","--no-first-run","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:"ignore"});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));let ws;
async function wait(check,message){for(let i=0;i<300;i++){try{const value=await check();if(value)return value;}catch{}await pause(100);}throw new Error(message);}
try {
  const port=await wait(()=>readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0],"Browser did not start.");
  const target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:"PUT"})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  let nextId=0;const pending=new Map();ws.addEventListener("message",event=>{const response=JSON.parse(event.data);pending.get(response.id)?.(response);});
  function cdp(method,params={}){return new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Browser command timed out: ${method}`));},25000);pending.set(id,response=>{clearTimeout(timer);pending.delete(id);if(response.error)reject(new Error(`Browser command failed: ${method}`));else resolve(response.result);});ws.send(JSON.stringify({id,method,params}));});}
  async function evaluate(expression){const result=await cdp("Runtime.evaluate",{expression,returnByValue:true});if(result.exceptionDetails)throw new Error("Browser evaluation failed.");return result.result.value;}
  const string=JSON.stringify,body=()=>evaluate("document.body?.innerText??''"),has=async text=>{try{return await wait(async()=>String(await body()).includes(text),`Missing UI text: ${text}`);}catch(error){throw new Error(`${error.message}; page=${await evaluate("location.href")}; text=${String(await body()).slice(0,800)}`);}};
  async function go(path,expected){await evaluate("window.__oldDoc=true");await cdp("Page.navigate",{url:origin+path});await wait(()=>evaluate("!window.__oldDoc && document.readyState!=='loading'"),"Navigation did not finish.");await has(expected);}
  async function fill(selector,values,button){const clicked=await evaluate(`(() => {const f=document.querySelector(${string(selector)});if(!f)return false;for(const [name,value] of Object.entries(${string(values)})){const e=f.elements.namedItem(name);if(!e)return false;if(e.type==='checkbox')e.checked=value;else e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}if(!f.checkValidity())return false;const b=[...f.querySelectorAll('button')].find(e=>e.textContent.trim()===${string(button)});if(!b)return false;b.click();return true;})()`);assert.equal(clicked,true,`Form ready: ${button}`);await pause(500);}
  await cdp("Page.enable");await go("/admin/login","Admin sign-in");
  await fill("form",{email:fixture.admin.email,password:fixture.admin.password},"Sign in");await has("Vue d’ensemble");
  const name=`Nageur synthétique ${run}`,edited=`Nageur modifié ${run}`;
  await go("/admin/swimmers","Ajouter un nageur");
  assert.equal(await evaluate("(() => {const f=document.querySelector('.swimmer-create-card form');f.elements.namedItem('level').value='beginner';f.elements.namedItem('status').value='active';return f.checkValidity();})()"),false,"A name is required before creation");
  await fill(".swimmer-create-card form",{name,level:"beginner",status:"active"},"Créer la fiche nageur");await has(name);
  let swimmer=await evaluate("new URLSearchParams(location.search).get('swimmer')");assert.match(swimmer,/^[0-9a-f-]{36}$/i);
  console.log("PASS Admin swimmer create and detail read");
  await fill(".swimmer-profile form:has(select[name=level])",{name:edited,level:"developing",status:"trial"},"Enregistrer les modifications");await has(edited);
  await cdp("Page.reload");await has(edited);assert.ok(String(await body()).includes("En progression")||String(await body()).includes("À vérifier"));
  console.log("PASS swimmer edit and refresh persistence");
  await go(`/admin/swimmers?q=${encodeURIComponent(edited)}&level=developing&status=current`,edited);
  await go(`/admin/swimmers?q=missing-${run}&status=current`,"Aucun dossier correspondant");
  console.log("PASS swimmer search, level/status filtering and empty state");
  await go(`/admin/swimmers?swimmer=${swimmer}&status=current`,edited);
  const contact=`Responsable synthétique ${run}`;
  await fill(".swimmer-profile .swimmer-main-column form.swimmer-form",{name:contact,phone:"20123456",country:true},"Créer et associer le contact");
  await has(contact);await cdp("Page.reload");await has(contact);
  console.log("PASS guardian contact creation, association and refresh persistence");
  await go(`/admin/groups?swimmer=${swimmer}`,"Create training group");
  const group=`Groupe synthétique ${run}`;
  await fill("form:has(input[name=capacity])",{name:group,level:"developing",capacity:"4",schedule:"Créneau variable"},"Create group");await has(group);
  const groupId=await evaluate("new URLSearchParams(location.search).get('group')");assert.match(groupId,/^[0-9a-f-]{36}$/i);
  const today=await evaluate("new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Tunis',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())");
  const yesterday=await evaluate("new Date(Date.parse('"+today+"T00:00:00Z')-86400000).toISOString().slice(0,10)");
  await fill("form:has(select[name=swimmer]):has(select[name=group])",{swimmer,group:groupId,from:yesterday},"Assign swimmer");await has("1 / 4 places occupied today");
  await go(`/admin/swimmers?swimmer=${swimmer}`,edited);await has(group);await has("Affectation actuelle");await has("Terminez d’abord les affectations de groupe en cours avant d’archiver ce dossier.");
  console.log("PASS group assignment, dated roster and swimmer profile relationship");
  await go(`/admin/groups?group=${groupId}`,group);
  await fill("form:has(input[name=kind][value=swimmer])",{until:today},"End assignment");await has("0 / 4 places occupied today");
  await go(`/admin/swimmers?swimmer=${swimmer}`,edited);
  const archiveSelector=".swimmer-profile form:has(input[name=archive])";
  await fill(archiveSelector,{archive:true},"Enregistrer les modifications");await has("ARCHIVÉE");await cdp("Page.reload");await has("ARCHIVÉE");
  console.log("PASS archive and refresh persistence");
  await fill(archiveSelector,{archive:false},"Enregistrer les modifications");await has("ACTIVE");await cdp("Page.reload");await has("ACTIVE");
  console.log("PASS restore and refresh persistence");
  mkdirSync(".local-dev/phase62",{recursive:true});
  for(const width of [1440,1024,768,390,320]){await cdp("Emulation.setDeviceMetricsOverride",{width,height:1050,deviceScaleFactor:1,mobile:width<768});assert.equal(await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),true,`Horizontal overflow at ${width}px`);const shot=await cdp("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});writeFileSync(`.local-dev/phase62/swimmers-${width}.png`,Buffer.from(shot.data,"base64"));}
  console.log("PASS responsive layouts at 320, 390, 768, 1024 and 1440px");
  await fill("form",{},"Se déconnecter");await has("Admin sign-in");
  await go("/parent/login","Your verified account");await fill("form",{email:fixture.parent.email,password:fixture.parent.password},"Sign in");await has("Welcome to your Parent workspace");
  const child=await evaluate("(() => {const a=document.querySelector('a[href^=\"/parent/children/\"]');return a?{href:a.getAttribute('href'),name:a.innerText.trim()}:null;})()");assert.ok(child,"Synthetic Parent has a verified child relationship");
  await go("/admin/swimmers","Connectez-vous pour accéder à l’espace administrateur.");
  await go("/admin/login","Admin sign-in");await fill("form",{email:fixture.admin.email,password:fixture.admin.password},"Sign in");await has("Vue d’ensemble");
  const childId=new URL(child.href,origin).pathname.split("/").pop(),parentVisibleName=`${child.name} — synthétique vérifié`;
  await go(`/admin/swimmers?swimmer=${childId}`,child.name);
  await fill(".swimmer-profile form:has(select[name=level])",{name:parentVisibleName},"Enregistrer les modifications");await has(parentVisibleName);
  await go(child.href,parentVisibleName);
  await go(`/admin/swimmers?swimmer=${childId}`,parentVisibleName);
  await fill(".swimmer-profile form:has(select[name=level])",{name:child.name},"Enregistrer les modifications");await has(child.name);
  console.log("PASS Parent login, verified-child update visibility, restoration and Admin route isolation");
} finally {ws?.close();chrome.kill();await pause(400);try{rmSync(profile,{recursive:true,force:true});}catch{}}
