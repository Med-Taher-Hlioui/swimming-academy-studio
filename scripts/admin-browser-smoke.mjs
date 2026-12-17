import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origin=process.env.SHARK_SMOKE_ORIGIN??"http://127.0.0.1:3193";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const browserPath=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
assert.ok(browserPath,"Chrome or Edge is required.");
const password="Synthetic-Local-Phase3-Only!";
const profile=mkdtempSync(join(tmpdir(),"shark-admin-smoke-"));
const chrome=spawn(browserPath,["--headless=new","--disable-gpu","--disable-background-networking","--no-first-run",
  "--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{windowsHide:true,stdio:"ignore"});
const pause=(ms)=>new Promise(resolve=>setTimeout(resolve,ms));
let ws;
async function wait(check,message) {
  for(let i=0;i<300;i++){try{const value=await check();if(value)return value;}catch{} await pause(100);}
  throw new Error(message);
}
try {
  const port=await wait(()=>readFileSync(join(profile,"DevToolsActivePort"),"utf8").split("\n")[0],"Browser did not start.");
  const target=await (await fetch("http://127.0.0.1:"+port+"/json/new?about:blank",{method:"PUT"})).json();
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener("open",resolve,{once:true});ws.addEventListener("error",reject,{once:true});});
  let nextId=0, posted=0;
  const posts=new Set();
  const pending=new Map();
  ws.addEventListener("message",event=>{
    const response=JSON.parse(event.data);
    pending.get(response.id)?.(response);
    const packet=response.params;
    if(response.method==="Network.requestWillBeSent" && packet.request.method==="POST" && packet.request.url.startsWith(origin+"/admin")) posts.add(packet.requestId);
    if(response.method==="Network.loadingFinished" && posts.delete(packet.requestId)) posted++;
  });
  function cdp(method,params={}) {
    return new Promise((resolve,reject)=>{
      const id=++nextId;
      const timeout=setTimeout(()=>{pending.delete(id);reject(new Error("Browser command timed out: "+method));},25000);
      pending.set(id,response=>{
        clearTimeout(timeout);pending.delete(id);
        if(response.error) reject(new Error("Browser command failed: "+method)); else resolve(response.result);
      });
      ws.send(JSON.stringify({id,method,params}));
    });
  }
  async function evaluate(expression) {
    const result=await cdp("Runtime.evaluate",{expression,returnByValue:true});
    if(result.exceptionDetails) throw new Error("Browser evaluation failed.");
    return result.result.value;
  }
  const string=JSON.stringify;
  const content=(value)=>wait(()=>evaluate("document.body?.innerText.includes("+string(value)+")"),"Missing UI text: "+value);
  const path=(value)=>wait(()=>evaluate("location.pathname==="+string(value)),"Unexpected browser path: "+value);
  async function go(route,expected){
    await evaluate("window.__sharkOldDocument=true");
    await cdp("Page.navigate",{url:origin+route});
    await wait(()=>evaluate("!window.__sharkOldDocument && document.readyState!=='loading'"),"Navigation did not finish.");
    await content(expected);
  }
  async function form(button,values) {
    const marker="submit "+button;
    const previous=posted;
    await wait(()=>evaluate("Array.from(document.querySelectorAll('form button')).some(b=>b.textContent.trim()==="+string(button)+")"),marker);
    assert.equal(await evaluate(`(() => {
      const b=[...document.querySelectorAll('form button')].find(e=>e.textContent.trim()===${string(button)});
      if(!b)return false;
      for(const [name,value] of Object.entries(${string(values)})){
        const e=b.form.elements.namedItem(name);if(!e)return false;
        if(e.type==="checkbox")e.checked=value;else e.value=value;
        e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
      }
      if(!b.form.checkValidity())return false;
      b.click();return true;
    })()`),true,marker);
    await wait(()=>posted>previous,"No completed POST for "+button);
    await pause(300);
  }
  const save=()=>content("Changes saved.");
  await cdp("Network.enable");
  await go("/admin/registrations","Admin sign-in");
  await path("/admin/login");
  for(const email of ["shark-parent@example.test","shark-other@example.test"]){
    await form("Sign in",{email,password});
    await content("no Admin access");
    await go("/admin/login","Your account");
  }
  await form("Sign in",{email:"shark-admin@example.test",password});
  await content("Academy overview"); await path("/admin/dashboard");
  assert.equal(await evaluate("document.body.innerText.includes('Fictional academy records')"),false);
  console.log("PASS: anonymous, Parent and foreign Admin denied; scoped Admin signed in.");

  await go("/admin/swimmers","Register swimmer");
  await form("Create swimmer",{name:"Synthetic Phase3 Swimmer",level:"",status:"active"});
  await content("Select a reviewed skill level");
  await form("Create swimmer",{name:"Synthetic Phase3 Swimmer",level:"beginner",status:"active"});
  await content("Edit swimmer"); await save();
  const swimmer=await evaluate("new URLSearchParams(location.search).get('swimmer')");
  assert.match(swimmer,/^[0-9a-f-]{36}$/);
  await form("Save swimmer",{name:"Synthetic Updated Swimmer"}); await content("Synthetic Updated Swimmer");
  await form("Save birth date",{birth:"2014-01-23"});
  await wait(()=>evaluate("document.querySelector('input[name=birth]')?.value==='2014-01-23'"),"Birth date did not persist.");
  await form("Save Certificat",{status:"received"});
  await wait(()=>evaluate("[...document.querySelectorAll('form')].find(f=>f.querySelector('[name=type]')?.value==='certificate')?.querySelector('select').value==='received'"),"Document receipt did not persist.");
  await form("Create contact",{name:"Synthetic Guardian",phone:"20123456",country:true});
  const contact=await wait(()=>evaluate("[...document.querySelectorAll('select[name=contact] option')].find(o=>o.textContent==='Synthetic Guardian')?.value"),"Contact did not persist.");
  await form("Link guardian contact",{contact});
  await content("Unlink contact");
  await go("/admin/swimmers?q=Updated&level=beginner","Synthetic Updated Swimmer");
  assert.equal(await evaluate("document.body.innerText.includes('Synthetic Foreign Swimmer')"),false);
  await go("/admin/swimmers?swimmer="+process.env.SHARK_SMOKE_FOREIGN_SWIMMER,"Swimmer unavailable.");
  console.log("PASS: swimmer create/read/edit, validation, search, tenant scope, guardian association, restricted birth date and document receipt.");

  await go("/admin/subscriptions?swimmer="+swimmer,"Create a plan");
  await form("Create plan",{code:"60",label:"Synthetic Monthly Plan",price:"60",active:true});
  const plan=await wait(()=>evaluate("[...document.querySelectorAll('select[name=plan] option')].find(o=>o.textContent.includes('Synthetic Monthly Plan'))?.value"),"Plan did not persist.");
  await form("Assign subscription",{plan,start:"2026-06-01"});
  await content("60.000 TND at assignment");
  await form("Save monthly status",{status:"unknown"});
  await wait(()=>evaluate("document.querySelector('select[name=status]')?.value==='unknown'"),"Unknown status did not persist.");
  await form("Save monthly status",{status:"blank"});
  await wait(()=>evaluate("document.querySelector('select[name=status]')?.value==='blank'"),"Blank status did not persist.");
  await go("/admin/subscriptions?swimmer="+swimmer+"&plan="+plan,"Edit plan");
  await form("Save plan",{price:"70"});
  await content("70.000 TND"); await content("60.000 TND at assignment");
  console.log("PASS: exact plan price, subscription assignment, historical snapshot, unknown and NULL month edits.");

  await go("/admin/groups?swimmer="+swimmer,"Create training group");
  await form("Create group",{name:"Synthetic Training Group",level:"beginner",capacity:"12"});
  await content("Synthetic Training Group");
  await go("/admin/groups?swimmer="+swimmer,"Assign or transfer a swimmer");
  const group=await wait(()=>evaluate("[...document.querySelectorAll('select[name=group] option')].find(o=>o.textContent==='Synthetic Scheduled Group')?.value"),"Training group did not persist.");
  await form("Assign swimmer",{group,from:"2026-01-01"}); await save();
  await go("/admin/attendance?group="+group,"Schedule a session");
  const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Africa/Tunis",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  await form("Create session",{day:today}); await content("Session roster");
  await form("Update session",{status:"open"}); await content("Session status: open");
  await form("Save attendance",{status:"present"});
  await wait(()=>evaluate("document.querySelector('form [name=status] option[value=present]')?.selected && Number(document.querySelector('input[name=request]')?.form.elements.namedItem('version').value)>0"),"Attendance did not persist.");
  console.log("PASS: group creation and assignment, session creation and opening, attendance on the recorded roster.");

  await go("/admin/registrations","Review batch 1");
  await form("Preview report",{summary:string({mode:"dry-run",mappingVersion:"2.0",billingYear:2026,appliedRows:0,rows:3,quarantinedRows:3,
    sourceDigest:"a".repeat(64),previewDigest:"b".repeat(64),reasons:{skill_level_required:3,duplicate_swimmer_candidate:2}})});
  await content("0 accepted for review"); await content("duplicate swimmer candidate: 2");
  assert.equal(await evaluate("[...document.querySelectorAll('button')].some(b=>/apply workbook/i.test(b.innerText))"),false);
  const batchUrl=await evaluate("[...document.links].find(a=>a.textContent==='Review batch 1')?.getAttribute('href')");
  await go(batchUrl,"duplicate candidate");
  await form("Save review decision",{resolution:"excluded"}); await content("duplicate candidate · excluded");
  await go("/admin/dashboard","Payment statuses");
  await content("These are recorded statuses");
  await cdp("Network.clearBrowserCookies");
  const expired=Buffer.from(JSON.stringify({access_token:"expired.synthetic.token",refresh_token:"expired-synthetic-refresh",expires_at:1})).toString("base64url");
  await cdp("Network.setCookie",{url:origin+"/admin",path:"/admin",name:"shark-local-admin",value:"base64-"+expired,httpOnly:true});
  await go("/admin/swimmers","Admin sign-in");
  await content("Sign in to access the Admin workspace.");
  console.log("PASS: scoped import review and redacted summary; protected route denied after session cookie loss.");
} finally {
  ws?.close();
  chrome.kill();
  await pause(500);
  try {rmSync(profile,{recursive:true,force:true});} catch { /* Browser may still be releasing profile files. */ }
}


// The standalone runner has completed cleanup; do not wait for a DevTools socket close handshake.
process.exit(0);
