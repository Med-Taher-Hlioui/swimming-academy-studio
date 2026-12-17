import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const origin=process.env.SHARK_SMOKE_ORIGIN??"http://127.0.0.1:3193";
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
const browserPath=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(existsSync);
assert.ok(browserPath,"Chrome or Edge is required.");
const fixture=JSON.parse(process.env.SHARK_MANAGEMENT_FIXTURES??"{}");
assert.ok(fixture.admin?.email?.endsWith("@example.test")&&fixture.admin?.password&&fixture.parent?.email?.endsWith("@example.test"),"Synthetic local fixtures required");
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
    if(response.method==="Network.requestWillBeSent" && packet.request.method==="POST" && packet.request.url.startsWith(origin)) posts.add(packet.requestId);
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
  await go("/admin/dashboard", "Admin sign-in");
  await form("Sign in", fixture.parent);
  await content("no Admin access");
  console.log("PASS Parent denied Admin access");
  await go("/admin/login", "Your account");
  await form("Sign in", fixture.admin);
  await content("Vue d’ensemble");
  await content("Suivi des paiements");
  assert.equal(await evaluate("document.querySelector('.admin-workspace').lang"), "fr");
  assert.equal(await evaluate("document.querySelector('select[name=month]').value"), new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Tunis',month:'2-digit'}).format(new Date()).replace(/^0/,''));
  await evaluate("document.querySelector('select[name=month]').value='6';document.querySelector('input[name=year]').value='2026';document.querySelector('.overview-period').requestSubmit()");
  await wait(()=>evaluate("location.search.includes('month=6') && document.querySelector('.overview-period select')?.value==='6'"),"Period selection failed");
  await content("Juin 2026");
  await cdp("Page.reload");await content("Juin 2026");
  for(const label of ['Payé','En attente','Impayé','Inconnu','Valeur vide enregistrée','Présent','Absent','Excusé','Non renseigné'])await content(label);
  console.log("PASS current-month default, historical selection, reload and explicit billing/attendance states");
  await go('/admin/dashboard', 'Vue d’ensemble');
  mkdirSync('.local-dev/phase61',{recursive:true});
  for(const width of [1440,1024,768,390,320]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<768});
    assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth+1'),true,`Overflow at ${width}px`);
    await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:false}).then(r=>writeFileSync(`.local-dev/phase61/overview-${width}.png`,Buffer.from(r.data,'base64')));
    if(width===1440) {
      const layout=await cdp('Page.getLayoutMetrics');
      await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:layout.cssContentSize.width,height:layout.cssContentSize.height,scale:1}})
        .then(r=>writeFileSync('.local-dev/phase61/overview-desktop-full.png',Buffer.from(r.data,'base64')));
    }
  }
  await evaluate("document.querySelector('.admin-menu-button').click()");
  assert.equal(await evaluate("document.querySelector('#admin-mobile-navigation').open"),true);
  await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await wait(()=>evaluate("!document.querySelector('#admin-mobile-navigation').open"),"Escape failed");
  assert.equal(await evaluate("document.activeElement===document.querySelector('.admin-menu-button')"),true);
  await evaluate("document.querySelector('.admin-menu-button').click()");
  await evaluate("document.querySelector('#admin-mobile-navigation a[href=\"/admin/groups\"]').click()");
  await content('Training groups');
  console.log("PASS 320–1440px layouts, native modal focus restoration and mobile group navigation");
  for(const [route,label] of [['/admin/swimmers','Swimmer directory'],['/admin/coaches','Add coach'],['/admin/groups','Training groups'],['/admin/subscriptions','Plan catalog'],['/admin/attendance','Choose a training group'],['/admin/registrations','Import review'],['/admin/invitations','Parent invitations']])await go(route,label);
  await go('/parent','Sign in to continue');
  await form('Sign in',fixture.admin);await content('no active Parent membership');
  await go('/parent/login','Parent sign-in');
  await form('Sign in',fixture.parent);await content('Welcome to your Parent workspace');
  console.log('PASS existing Admin destinations and Admin denied Parent role; verified Parent dashboard available');
  await go('/admin/dashboard?month=6&year=2026','Vue d’ensemble');
  await form('Se déconnecter',{});await content('Admin sign-in');
  await go('/admin/dashboard','Sign in to access');
  console.log('PASS Admin logout and anonymous denial');
} finally {
  ws?.close();chrome.kill();await pause(500);try{rmSync(profile,{recursive:true,force:true});}catch{}
}
process.exit(0);
