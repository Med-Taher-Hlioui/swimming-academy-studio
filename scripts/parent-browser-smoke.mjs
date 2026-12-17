import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origin=process.env.SHARK_SMOKE_ORIGIN??"http://127.0.0.1:3194";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const browserPath=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
assert.ok(browserPath,"Chrome or Edge is required.");
const fixture=JSON.parse(process.env.SHARK_PARENT_FIXTURES ?? "{}");
const password="Synthetic-Local-Phase4-Only!";
const profile=mkdtempSync(join(tmpdir(),"shark-parent-smoke-"));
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
    if(response.method==="Network.requestWillBeSent" && packet.request.method==="POST" && packet.request.url.startsWith(origin+"/")) posts.add(packet.requestId);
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
  await cdp("Network.enable");
  await go("/parent","Parent sign-in"); await path("/parent/login");
  await go("/parent/auth/callback?code=invalid&intent=https%3A%2F%2Fexample.invalid","sign-in link could not be verified");
  await path("/parent/login");
  await go("/admin/invitations","Admin sign-in");
  await form("Sign in",{email:"phase4-admin@example.test",password});
  await content("Academy overview");
  await go("/admin/invitations","New verified invitation");
  await form("Issue Parent invitation",{swimmer:fixture.child,email:"phase4-parent@example.test",relationship:"parent",history:fixture.cutoff,verified:true});
  const token=await wait(()=>evaluate("document.querySelector('[data-parent-token]')?.textContent"),"Admin token was not issued.");
  assert.match(token,/^[A-Za-z0-9_-]{43}$/);
  await go("/parent/login","Your verified account");
  await form("Sign in",{email:"phase4-wrong@example.test",password});
  await content("no active Parent membership");
  await go("/parent/invite","Invitation token");
  await form("Accept invitation",{token});
  await content("invitation could not be accepted");
  await form("Sign out",{});
  await content("You have signed out.");
  await go("/parent/login?intent=invite","Sign in to accept an invitation");
  await form("Sign in",{email:"phase4-parent@example.test",password});
  await content("Invitation token");
  await form("Accept invitation",{token});
  await content("Welcome to your Parent workspace");
  await go("/parent/children/"+fixture.child+"?academy="+fixture.academy,"Synthetic shared progress");
  for(const label of ["Synthetic Sibling","Synthetic Second Academy","Synthetic Parent Group","60.000 TND","June 2026","July 2026","Blank — no source value","Certificat","Received","present"])await content(label);
  for(const label of ["Synthetic confidential progress","Synthetic old progress","Synthetic Unrelated Child","August 2026","Extrait","absent"])assert.equal(await evaluate("document.body.innerText.includes("+string(label)+")"),false);
  console.log("PASS: Admin issuance, wrong-recipient denial, verified acceptance, linked children, attendance cutoff and published fields.");
  await go("/parent/invite","Invitation token");
  await form("Accept invitation",{token});
  await content("invitation could not be accepted");
  await go("/parent?academy="+fixture.other,"Synthetic Other Academy Child");
  assert.equal(await evaluate("document.body.innerText.includes('Synthetic Linked Child')"),false);
  const foreign=await fetch(origin+"/parent/children/"+fixture.unrelated+"?academy="+fixture.academy);
  assert.ok([200,404].includes(foreign.status));
  await go("/parent/children/"+fixture.unrelated+"?academy="+fixture.academy,"Page not found");
  await go("/parent?academy="+fixture.denied,"Page not found");
  await go("/parent","Welcome to your Parent workspace");
  await form("Sign out",{});
  await content("You have signed out.");
  await go("/parent","Sign in to continue");
  const expired=Buffer.from(JSON.stringify({access_token:"expired.synthetic.token",refresh_token:"expired-synthetic-refresh",expires_at:1})).toString("base64url");
  await cdp("Network.setCookie",{url:origin+"/parent",path:"/parent",name:"shark-local-parent",value:"base64-"+expired,httpOnly:true});
  await go("/parent","Sign in to continue");
  console.log("PASS: replay denial, multiple academies, cross-child/tenant denial, logout and expired-session denial.");

} finally {
  ws?.close();
  chrome.kill();
  await pause(500);
  try {rmSync(profile,{recursive:true,force:true});} catch { /* Browser may still be releasing profile files. */ }
}


// The standalone runner has completed cleanup; do not wait for a DevTools socket close handshake.
process.exit(0);
