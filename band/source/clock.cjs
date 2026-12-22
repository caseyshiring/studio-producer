// Run from an empty scratch folder, with Take Room.html beside this test or in its parent.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await browser.newPage({acceptDownloads:true});
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 const click=id=>p.click('#'+id), read=fn=>p.evaluate(fn);
 const download=async(id,dest)=>{let [d]=await Promise.all([p.waitForEvent('download',{timeout:60000}),click(id)]);await d.saveAs(path.resolve(dest))};
 const app=path.resolve(__dirname,path.basename(__dirname)==='source'?'..':'.','Take Room.html');
 await p.addInitScript(()=>{
  const input={id:'virtual',name:'Test port',state:'connected',connection:'closed',async open(){this.connection='open'}};
  const access={inputs:new Map([[input.id,input]])};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
  window.fixture={input,access,send:(n,v=96,ch=0)=>input.onmidimessage?.({data:new Uint8Array([144+ch,n,v]),timeStamp:performance.now()})};
 });
 await p.goto(pathToFileURL(app).href);
 await click('connect');await p.selectOption('#port','virtual');await click('learn');
 await read(()=>{for(let i=0;i<16;i++)fixture.send(48+i)});
 await p.selectOption('#bars','4');await p.selectOption('#snap','2');
 const stats=await read(async()=>{
  // Observe actual scheduled calls without substituting the browser's audio clock.
  const hits=[],gaps=[],sent=[];
  const orig=fire;
  fire=(h,t)=>{ hits.push({id:h.id,t,now:ctx.currentTime,beat:h.beat});return orig(h,t) };
  for(let step=0;step<16;step++)for(let a=0;a<4;a++)song.hits.push(note(4+a,step/4,82));
  const base=song.hits.map(h=>h.id);draw();
  start(false);
  const elapsed=()=>ctx.currentTime-origin;
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  while(elapsed()<.02)await sleep(3);
  $('record').click();
  for(let k=1;k<=8;k++){
   const at=k*.5*seconds()-.13;
   while(elapsed()<at)await sleep(3);
   sent.push(elapsed());
   for(let j=0;j<4;j++)fixture.send(48+j,95);
  }
  for(let j=0;j<4;j++)fixture.input.onmidimessage({data:new Uint8Array([128,48+j,0]),timeStamp:performance.now()});
  while(elapsed()<2.55)await sleep(5);
  $('record').click();
  while(elapsed()<5.03)await sleep(5);
  stop();
  const planned=hits.filter(h=>h.t!=null);
  const count=(id)=>planned.filter(h=>h.id===id).length;
  const extra=song.hits.slice(64);
  return {base:base.reduce((s,id)=>s+count(id),0),captured:extra.length,
   beatGroups:Array.from(new Set(extra.map(h=>h.beat))),sent,
   samePassRepeats:planned.filter(h=>!base.includes(h.id)&&h.t-origin<=2.501).length,
   replay:planned.filter(h=>!base.includes(h.id)&&h.t-origin>2.501).length,
   distinct:extra.filter(h=>count(h.id)===1).length,
   immediate:hits.length-planned.length,
   maxLateMs:Math.max(0,...planned.map(h=>h.now-h.t))*1000,
   uniqueBase:base.filter(id=>count(id)===2).length}
 });
 console.log(JSON.stringify(stats));
 assert.deepEqual(errors,[]);assert.equal(stats.base,132);assert.equal(stats.uniqueBase,60);
 assert.equal(stats.captured,32);assert.equal(stats.immediate,32);assert.equal(stats.replay,32);
 assert.equal(stats.samePassRepeats,0);assert.equal(stats.distinct,32);assert.equal(stats.beatGroups.length,8);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
