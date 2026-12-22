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
 await p.selectOption('#bars','256');await p.selectOption('#snap','4');
 await click('play');await p.waitForFunction(()=>ctx.currentTime>origin);await click('record');
 // 64 bars in accelerated batches. Drive the real MIDI handler while advancing the loop clock.
 for(let b=0;b<64;b++){
  await p.evaluate(b=>{
   for(let j=0;j<4;j++){
    origin=ctx.currentTime-(4*b+j+.01)*seconds();
    fixture.send(48+(b%4)*4+j,30+j*25);
    fixture.send(48+((b+1)%4)*4+j,127-j*20);
   }
  },b);
 }
 const state=await read(()=>{
  const stale=fixture.input.onmidimessage;
  fixture.input.state='disconnected';fixture.access.onstatechange();
  stale({data:[144,48,96],timeStamp:performance.now()});
  return {stopped:!port&&!playing&&!recording,song,backed:localStorage.getItem(storeKey)===JSON.stringify(song)};
 });
 assert(state.stopped);assert.equal(state.song.hits.length,512);
 assert(state.song.hits.every((h,i)=>h.beat===Math.floor(i/2)));
 console.log('512 hits, 256 chord positions and stale input refusal. Immediate autosave:',state.backed);
 await download('save','long.json');await download('mid','long.mid');await download('bundle','long.zip');
 assert.deepEqual(JSON.parse(fs.readFileSync('long.json')),state.song);
 await p.reload();assert.deepEqual(await read(()=>song),state.song);
 await click('clear');await p.setInputFiles('#file',path.resolve('long.json'));await p.waitForFunction(()=>song.hits.length===512);
 assert.deepEqual(await read(()=>song),state.song);
 await click('connect');await p.selectOption('#port','virtual');await p.waitForFunction(()=>port&&mapping.length===16);
 await click('play');await p.waitForFunction(()=>ctx.currentTime>origin);await click('record');
 const immediate=await read(()=>{
   fixture.send(48,62);fixture.input.state='disconnected';fixture.access.onstatechange();
   return {now:song.hits.length,saved:JSON.parse(localStorage.getItem(storeKey)).hits.length};
 });
 console.log('Reconnect after reload. Immediate disconnect on final strike:',immediate);
 assert.deepEqual(immediate,{now:513,saved:513});assert(state.backed);
 assert.deepEqual(errors,[]);
 console.log('PASS. Clock accelerated. No real hardware or latency measurement.');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
