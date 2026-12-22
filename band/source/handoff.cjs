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
 assert(await p.isDisabled('#editable'));
 await p.fill('#bpm','137');await p.locator('#bpm').blur();await p.selectOption('#bars','16');
 await p.selectOption('#snap','4');
 await click('play');await p.waitForFunction(()=>ctx.currentTime>origin);await click('record');
 assert(await p.isDisabled('#editable'));
 await read(()=>{
  for(let j=0;j<16;j++){
    origin=ctx.currentTime-(Math.floor(j/2)*1.75+.01)*seconds();
    fixture.send(48+j,32+6*j);
  }
 });
 await click('stop');
 await p.selectOption('#sound','0');await p.selectOption('#fx','echo');
 await p.locator('#pan').press('End');
 await p.locator('#volume').press('Home');
 await p.locator('#volume').press('ArrowRight');
 await read(()=>{origin=ctx.currentTime;const h=note(0,15.99999,127);h.sound=15;song.hits.push(h);changed()});
 await read(()=>{
   const h=note(3,3.125,127);
   h.volume=0;h.sound=0;song.hits.push(h);changed();
 });
 await download('save','recorded.json');
 await download('editable','Studio.zip');
 assert.match(await p.innerText('#kitResult'),/1 silent hit kept only in Session.json/);
 await download('bundle','Band.zip');
 for(const w of [1350,390]){
   await p.setViewportSize({width:w,height:800});
   await p.locator('#editable').scrollIntoViewIfNeeded();
   assert(await read(()=>document.documentElement.scrollWidth<=innerWidth));
   const box=await p.locator('.export').boundingBox();
   await p.screenshot({path:'buttons'+w+'.png',clip:{x:0,y:Math.max(0,box.y-12),width:w,height:Math.min(800-box.y,box.height+154)}});
 }
 const prior=await read(()=>structuredClone(song));
 await read(()=>{song.hits.push({...note(0,0),volume:0});changed()});
 assert.equal(await p.innerText('#kitResult'),'');
 await download('editable','silent-collision.zip');
 await read(()=>{song.hits.forEach(h=>h.volume=0);changed()});
 await download('editable','all-muted.zip');
 assert.match(await p.innerText('#kitResult'),/All hits are silent/);
 await p.evaluate(s=>{song=s;song.hits.push(note(0,0));changed()},prior);
 await click('editable');
 assert.match(await p.innerText('#kitResult'),/same sound/);
 assert(await p.isEnabled('#bundle'));
 assert.deepEqual(errors,[]);
 console.log('PASS isolated Chrome, 16 simulated strikes at 137 BPM, swapped instrument, edited mix, extra end hit, mute, both exports, two widths, collision refusal.');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
