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
const issues=[];
async function run(mode,fn){
 const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000,args:mode==='off'?['--disable-local-storage']:[]});
 try{
 const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:900}});
 if(mode==='quota')await ctx.addInitScript(()=>{
   Storage.prototype.setItem=function(){throw new DOMException('Test quota','QuotaExceededError')};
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
 assert.equal(await p.locator('.note').count(),0);
 const writable=await p.evaluate(()=>{try{localStorage.setItem('check','1');localStorage.removeItem('check');return true}catch{return false}});
 console.log(mode,'writable',writable);
 assert.equal(writable,mode==='normal');
 const snap=async tag=>p.screenshot({path:tag+'.png',clip:{x:0,y:0,width:1280,height:190},timeout});
 await fn({p,click,save,open,snap});
 assert.deepEqual(errors,[]);
 } finally{await browser.close()}
}
(async()=>{
 await run('normal',async({p,click,save,snap})=>{
  await click('demo');
  await p.fill('#bpm','137');await p.locator('#bpm').blur();
  await p.selectOption('#bars','16');
  await p.selectOption('#sound','13');await p.selectOption('#fx','echo');
  await p.fill('#beat','0.1875');await p.locator('#beat').blur();
  await p.locator('#pan').press('End');await p.locator('#velocity').press('Home');await p.locator('#velocity').press('PageUp');
  await p.locator('#volume').press('Home');await p.locator('#volume').press('PageUp');
  await save('save','control.json');
  const original=json('control.json'),h=original.hits[0];
  assert.equal(original.bpm,137);assert.equal(original.beats,16);assert.equal(original.hits.length,28);
  assert.deepEqual([h.beat,h.sound,h.fx,h.pan],[.1875,13,'echo',1]);assert(h.volume>0&&h.volume<1&&h.velocity>1&&h.velocity<100);
  await save('bundle','Band.zip');await save('editable','Studio.zip');
  for(const file of ['Band.zip','Studio.zip'])assert.deepEqual(JSON.parse(fromZip(file)),original);
  fs.writeFileSync('Session.json',fromZip('Band.zip'));
  await p.evaluate(()=>scrollTo(0,0));await snap('source');
  await p.fill('#ask','Pan left');await click('send');await click('keep');
  assert.match(await p.innerText('#reply'),/Saved in this browser/);
  await p.reload();await save('save','normal-check.json');
  assert.equal(json('normal-check.json').hits[0].pan,-.65);
 });
 await run('off',async({p,save,click,open,snap})=>{
  await open('Session.json');
  const hint=await p.innerText('#saveState');
  assert.match(hint,/Save take/);assert.doesNotMatch(hint,/saved locally/i);
  assert(await p.isEnabled('#save'));await snap('restored');
  await save('save','copy.json');assert.deepEqual(json('copy.json'),json('control.json'));
  for(const [k,name] of [['bundle','Band.zip'],['editable','Studio.zip']]){
    await save(k,'copy-'+name);execFileSync('python3',['-B','-c',`
from zipfile import ZipFile
import sys,json
with ZipFile(sys.argv[1]) as a, ZipFile('copy-'+sys.argv[1]) as b:
 assert a.namelist()==b.namelist()
 for key in a.namelist():
  if key=='Session.json':assert json.loads(a.read(key))==json.loads(b.read(key))
  else:assert a.read(key)==b.read(key),key
`,name],{timeout});
  }
  await p.fill('#ask','Pan left');await click('send');await click('keep');
  const response=await p.innerText('#reply');console.log('after Keep',response,'|',await p.innerText('#saveState'));
  if(/(kept|saved) locally/i.test(response))issues.push('Keep suggests persistence with browser storage disabled');
  assert.match(response,/Autosave unavailable.*Save take/);
  await p.locator('#reply').screenshot({path:'keep.png',timeout});
  await save('save','Take.json');
  const expected=json('control.json');expected.hits[0].pan=-.65;
  assert.deepEqual(json('Take.json'),expected);
  await p.reload();assert.equal(await p.locator('.note').count(),0);
  console.log('PASS 28 hits, edited instrument, timing, tempo, strike, volume, pan, echo, identical session data and byte-identical audio, MIDI, REAPER projects and samples. Reload without import is empty.');
 });
 await run('quota',async({p,save,open,snap})=>{
  await open('Take.json');assert.match(await p.innerText('#saveState'),/Save take/);
  await snap('portable');await save('save','reopened.json');
  assert.deepEqual(json('reopened.json'),json('Take.json'));
  console.log('PASS edited Take.json reopens in fresh Chrome with simulated quota rejection.');
 });
 assert.deepEqual(issues,[]);
})().catch(e=>{console.error(e);process.exitCode=1});
