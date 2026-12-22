// Run in an empty scratch folder. Only synthetic downloads are compared.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const html=path.resolve(__dirname,path.basename(__dirname)==='source'?'..':'.','Take Room.html');
const url=pathToFileURL(html).href;
const timeout=10000;
const fromZip=(archive)=>execFileSync('unzip',['-p',archive,'Session.json'],{timeout});
const json=f=>JSON.parse(fs.readFileSync(f));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000});
 try{
 const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:900}});
 await ctx.addInitScript(()=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(this===localStorage&&key==='takeRoom.session.1'&&sessionStorage.getItem('simulateQuota')){
    sessionStorage.setItem('rejects',String(Number(sessionStorage.getItem('rejects'))+1));
    throw new DOMException('Test quota','QuotaExceededError');
   }
   return write.call(this,key,value);
  };
 });
 const p=await ctx.newPage();p.setDefaultTimeout(timeout);p.setDefaultNavigationTimeout(timeout);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const click=id=>p.click('#'+id);
 const save=async(id,f)=>{
  const [d]=await Promise.all([p.waitForEvent('download',{timeout}),click(id)]);
  await d.saveAs(path.resolve(f));
 };
 const open=async f=>{
  const file=p.waitForEvent('filechooser',{timeout});await click('open');
  await (await file).setFiles(path.resolve(f));
  await p.waitForFunction(()=>document.querySelector('#status').textContent==='Loaded 28 hits.',null,{timeout});
 };
 await p.goto(url);
 assert.doesNotMatch(await p.innerText('#status'),/Loaded browser autosave/);
 const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('takeRoom.session.1')));
 const rejects=()=>p.evaluate(()=>Number(sessionStorage.getItem('rejects')));
 const snap=async tag=>{
  await p.evaluate(()=>scrollTo(0,0));
  await p.screenshot({path:tag+'.png',clip:{x:0,y:0,width:1280,height:212},timeout});
 };
 await click('demo');await save('save','original.json');
 const old=json('original.json');
 assert.equal(old.bpm,96);assert.equal(old.hits.length,28);assert.deepEqual(await stored(),old);
 await p.evaluate(()=>sessionStorage.setItem('simulateQuota','1'));
 await p.fill('#bpm','137');await p.locator('#bpm').blur();
 await p.selectOption('#sound','13');await p.selectOption('#fx','echo');
 const warning=await p.innerText('#saveState');assert.match(warning,/Save take/);
 await snap('failed');
 await save('save','Take.json');
 const current=json('Take.json'),expected=structuredClone(old);
 expected.bpm=137;Object.assign(expected.hits[0],{sound:13,fx:'echo'});
 assert.deepEqual(current,expected);assert.deepEqual(await stored(),old);
 const archives=[['bundle','Band.zip'],['editable','Studio.zip']];
 for(const [id,file] of archives){
  await save(id,file);assert.deepEqual(JSON.parse(fromZip(file)),current);
 }
 const count=await rejects();assert(count>0);
 await p.reload();const message=await p.innerText('#status');
 assert((await rejects())>count,'quota rejection must include pagehide');
 assert.equal(await p.inputValue('#bpm'),'96');await snap('reload');
 await save('save','reloaded.json');assert.deepEqual(json('reloaded.json'),old);
 console.log('Edit:',warning,'| after reload:',message);
 await open('Take.json');await snap('opened');
 assert.equal(await p.inputValue('#bpm'),'137');
 assert.match(await p.innerText('#saveState'),/Save take/);
 await save('save','opened.json');assert.deepEqual(json('opened.json'),current);
 assert.deepEqual(await stored(),old);
 for(const [id,file] of archives){
  await save(id,'copy-'+file);
  execFileSync('python3',['-B','-c',`
from zipfile import ZipFile
import sys,json
with ZipFile(sys.argv[1]) as a, ZipFile('copy-'+sys.argv[1]) as b:
 assert a.namelist()==b.namelist()
 for key in a.namelist():
  if key=='Session.json':assert json.loads(a.read(key))==json.loads(b.read(key))
  else:assert a.read(key)==b.read(key),key
`,file],{timeout});
 }
 await p.reload();assert.equal(await p.inputValue('#bpm'),'96');
 await p.evaluate(()=>sessionStorage.removeItem('simulateQuota'));
 await open('Take.json');assert.deepEqual(await stored(),current);
 assert.equal(await p.innerText('#saveState'),'Saved locally');
 await p.reload();await save('save','healthy.json');
 assert.deepEqual(json('healthy.json'),current);
 console.log('Open restored 28 hits at 137 BPM during failure. Both exports matched. Healthy reload:',await p.innerText('#status'));
 assert.deepEqual(errors,[]);
 assert.match(message,/autosave.*96 BPM.*older.*Open/i);
 assert.match(warning,/fail.*Save take/i);
 assert.match(await p.innerText('#status'),/autosave.*137 BPM/i);
 await click('clear');
 const blank=await stored();assert.equal(blank.hits.length,0);
 await p.evaluate(()=>sessionStorage.setItem('simulateQuota','1'));
 await open('Take.json');assert.deepEqual(await stored(),blank);
 assert.match(await p.innerText('#saveState'),/Save take/);
 await p.reload();assert.equal(await p.locator('.note').count(),0);
 const blankStatus=await p.innerText('#status');
 console.log('Previously empty autosave:',blankStatus);
 assert.match(blankStatus,/autosave.*0 hits.*older.*Open/i);
 await open('Take.json');await save('save','from-empty.json');
 assert.deepEqual(json('from-empty.json'),current);
 assert.deepEqual(errors,[]);
 console.log('PASS stale autosave, portable recovery, healthy save and reload.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
