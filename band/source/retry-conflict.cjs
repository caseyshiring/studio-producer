// Run in an empty scratch folder. Only synthetic downloads are compared.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const html=path.resolve(__dirname,path.basename(__dirname)==='source'?'..':'.','Take Room.html');
const url=pathToFileURL(html).href;
const timeout=10000;
const json=f=>JSON.parse(fs.readFileSync(f));
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000});
 try{
 const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:900}});
 ctx.setDefaultTimeout(timeout);ctx.setDefaultNavigationTimeout(timeout);
 const errors=[];
 async function tab(){
  const p=await ctx.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);
  return p;
 }
 const stored=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('takeRoom.session.1')));
 const save=async(p,id,file)=>{
  const [d]=await Promise.all([p.waitForEvent('download',{timeout}),p.click('#'+id)]);
  await d.saveAs(path.resolve(file));
 };
 const snap=(p,file)=>p.screenshot({path:file+'.png',clip:{x:0,y:0,width:1280,height:212},timeout});
 const tempo=async(p,bpm)=>{await p.fill('#bpm',String(bpm));await p.locator('#bpm').blur()};
 const a=await tab();
 await a.click('#demo');
 const base=await stored(a);
 assert.equal(base.bpm,96);assert.equal(base.hits.length,28);
 const b=await tab();assert.equal(await b.inputValue('#bpm'),'96');
 await a.evaluate(()=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(this===localStorage && k==='takeRoom.session.1'){
    Storage.prototype.setItem=write;
    throw new DOMException('Synthetic one-time quota failure','QuotaExceededError');
   }
   return write.call(this,k,v);
  };
  window.addEventListener('pagehide',()=>localStorage.setItem('test-exit','seen'),{once:true});
 });
 await tempo(a,121);
 assert.match(await a.innerText('#saveState'),/Autosave failed.*Save take/);
 assert.deepEqual(await stored(b),base);
 await snap(a,'failed-a');await save(a,'save','A.json');
 const first=json('A.json');assert.deepEqual(first,{...base,bpm:121});
 await tempo(b,137);
 await b.locator('.rail').nth(4).click({position:{x:30,y:6}});
 await b.selectOption('#fx','echo');
 await save(b,'save','B.json');const latest=json('B.json');
 assert.equal(latest.bpm,137);assert.equal(latest.hits.length,29);
 assert.deepEqual(latest.hits.slice(0,28),base.hits);
 assert.equal(latest.hits[28].fx,'echo');assert.equal(latest.hits[28].pad,4);
 assert.deepEqual(await stored(a),latest);assert.equal(await a.inputValue('#bpm'),'121');
 await snap(b,'saved-b');
 await a.reload();
 assert.equal(await b.evaluate(()=>localStorage.getItem('test-exit')),'seen');
 const result=await stored(b);
 await snap(a,'reload-a');await save(a,'save','reload.json');
 console.log('A failed once at 121 BPM, 28 hits. B saved 137 BPM, 29 hits. After A reloaded, shared copy:',result.bpm,'BPM,',result.hits.length,'hits. A shows',await a.inputValue('#bpm'),'BPM.');
 // Open each file independently so importing it cannot repair or replace the shared copy.
 for(const [name,take] of [['A',first],['B',latest]]){
  const fresh=await browser.newContext({offline:true,acceptDownloads:true});
  try{
   fresh.setDefaultTimeout(timeout);fresh.setDefaultNavigationTimeout(timeout);
   const p=await fresh.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);
   assert.equal(await stored(p),null);
   const [chooser]=await Promise.all([p.waitForEvent('filechooser',{timeout}),p.click('#open')]);
   await chooser.setFiles(path.resolve(name+'.json'));
   await p.waitForFunction(n=>document.getElementById('status').textContent==='Loaded '+n+' hits.',take.hits.length,{timeout});
   assert.equal(await p.inputValue('#bpm'),String(take.bpm));
   await save(p,'save',name+'-copy.json');
   assert.deepEqual(json(name+'-copy.json'),take);assert.deepEqual(await stored(p),take);
   console.log('PASS',name,'via Save take, fresh Open and re-save, all fields identical.');
  }finally{await fresh.close()}
 }
 assert.deepEqual(errors,[]);
 assert.equal(result.bpm,137,'A retry replaced B');
 assert.deepEqual(result,latest);assert.deepEqual(json('reload.json'),latest);
 assert.deepEqual(await stored(b),latest);
 console.log('PASS newer autosave preserved through failed older retry.');
 // The two tabs now agree. Change only an effect, keeping tempo and hit count identical.
 await b.selectOption('#fx','drive');
 const revised=structuredClone(latest);revised.hits[28].fx='drive';
 assert.deepEqual(await stored(a),revised);
 await tempo(a,122);
 assert.match(await a.innerText('#saveState'),/Browser copy changed.*Save take/);
 await snap(a,'visible-conflict');
 await save(a,'save','conflict.json');
 assert.deepEqual(json('conflict.json'),{...latest,bpm:122});
 assert.deepEqual(await stored(b),revised);
 await a.reload();await save(a,'save','after-conflict.json');
 assert.deepEqual(json('after-conflict.json'),revised);
 assert.deepEqual(errors,[]);
 console.log('PASS effect-only change detected. Older tab warned and downloadable. Newer take preserved.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
