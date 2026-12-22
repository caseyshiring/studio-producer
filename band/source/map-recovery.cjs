// Run in an empty scratch folder. No MIDI permissions or real hardware.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const html=path.resolve(__dirname,path.basename(__dirname)==='source'?'..':'.','Take Room.html');
const timeout=12000;
const bank=(start,channel)=>Array.from({length:16},(_,i)=>[channel+(i>>3),start+(i*5)%8]);
const first=bank(40,1),second=bank(60,9);
const csv=rows=>'pad,channel,note\n'+rows.map(([c,n],i)=>[i+1,c,n].join(',')).join('\n')+'\n';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000});
 try{
 const ctx=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width:1280,height:960}});
 ctx.setDefaultTimeout(timeout);ctx.setDefaultNavigationTimeout(timeout);
 await ctx.addInitScript(()=>{
  const make=()=>({id:'test',name:'Virtual pads',state:'connected',connection:'closed',async open(){this.connection='open'}});
  const input=make(),access={inputs:new Map([[input.id,input]])};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){fixture.played.push(this.buffer);return start.apply(this,args)};
  window.fixture={make,access,input,played:[],send([c,n],v=100,fn=this.input.onmidimessage){
   fn({data:new Uint8Array([143+c,n,v]),timeStamp:performance.now()});
  }};
 });
 const p=await ctx.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const click=id=>p.click('#'+id);
 const save=async(id,file)=>{
  const [d]=await Promise.all([p.waitForEvent('download',{timeout}),click(id)]);
  await d.saveAs(path.resolve(file));return fs.readFileSync(file,'utf8');
 };
 const snap=async file=>{await p.evaluate(()=>scrollTo(0,0));await p.screenshot({path:file+'.png',timeout})};
 const choose=async()=>{
  await p.selectOption('#port','test');
  await p.waitForFunction(()=>typeof fixture.input.onmidimessage==='function',null,{timeout});
 };
 const connect=async()=>{await click('connect');await choose()};
 const send=rows=>p.evaluate(seq=>seq.forEach(pair=>fixture.send(pair)),rows);
 const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('takeRoom.map.1.test|Virtual pads')));
 await p.goto(pathToFileURL(html).href);
 await click('demo');await p.fill('#bpm','119');await p.locator('#bpm').blur();
 await p.selectOption('#fx','echo');
 const original=JSON.parse(await save('save','original.json'));
 assert.equal(original.hits.length,28);assert.equal(original.hits[0].fx,'echo');
 const verify=async(tag,rows)=>{
  assert.deepEqual(await stored(),rows);
  assert.equal(await save('map',tag+'.csv'),csv(rows));
  const actual=await p.evaluate(seq=>{
   const f=fixture;f.played=[];
   // Unknown notes, zero velocity and the retired listener must produce no sound.
   f.send([16,117]);f.send(seq[0],0);
   if(f.stale)f.send(seq[0],110,f.stale);
   if(f.played.length)throw Error('Unexpected playback from rejected event');
   const seen=[];
   for(let i=0;i<16;i++){
    const v=32+6*i;f.send(seq[i],v);
    if(f.played.length!==i+1)throw Error('Missing or doubled hit '+i);
    const buf=f.played[i],ref=Kit.render({sound:i,velocity:v});
    if(buf.numberOfChannels!==2||buf.sampleRate!==44100)throw Error('Unexpected format');
    for(let c=0;c<2;c++){
     const data=buf.getChannelData(c);
     if(data.length!==ref[c].length||!data.every((x,k)=>x===ref[c][k]))throw Error('Wrong sound '+i);
    }
    seen.push(document.getElementById('n'+i).textContent);
   }
   return seen;
  },rows);
  assert.deepEqual(actual,rows.map(([ch,n])=>'Ch '+ch+' · '+n));
  assert.deepEqual(JSON.parse(await save('save',tag+'.json')),original);
  assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('takeRoom.session.1'))),original);
  console.log(tag,'PASS all 16 displayed and CSV routes, stereo buffers, rejected inputs and original take.');
 };
 const half=async()=>{
  await click('learn');await send(second.slice(0,8));await send([second[2]]);
  assert.match(await p.innerText('#mapStatus'),/Already used for pad 3.*pad 9/);
  assert.match(await p.innerText('#inputKind'),/8\/16/);
  assert(await p.isDisabled('#map'));assert(await p.isDisabled('#record'));
  assert.deepEqual(await stored(),first);
 };
 await connect();await click('learn');await send(first);await verify('learned',first);
 await half();await snap('half');await click('learn');await snap('cancel');await verify('cancel',first);
 await half();
 await p.evaluate(()=>{
  const f=fixture;f.stale=f.input.onmidimessage;f.input.state='disconnected';f.access.inputs.clear();f.access.onstatechange();
  f.played=[];f.send([10,60],110,f.stale);
 });
 assert.equal(await p.evaluate(()=>fixture.played.length),0);
 assert(await p.isDisabled('#map'));assert(await p.isDisabled('#learn'));
 assert.match(await p.innerText('#status'),/disconnected/i);
 assert.deepEqual(await stored(),first);await snap('disconnected');
 await p.evaluate(()=>{const f=fixture;f.input=f.make();f.access.inputs.set(f.input.id,f.input);f.access.onstatechange()});
 assert.match(await p.innerText('#status'),/disconnected/i);
 // New input is listed, then opening, but has not yet delivered its first successful open.
 await p.evaluate(()=>{fixture.input.open=()=>new Promise(resolve=>{
  fixture.finish=()=>{fixture.input.connection='open';resolve()};
 })});
 await p.selectOption('#port','test');
 assert.match(await p.innerText('#status'),/disconnected/i);
 assert(await p.isDisabled('#map'));
 await p.evaluate(()=>fixture.finish());
 await p.waitForFunction(()=>typeof fixture.input.onmidimessage==='function',null,{timeout});
 const status=await p.innerText('#status');await snap('reconnected');
 console.log('After selecting replacement:',status,'|',await p.innerText('#mapStatus'));
 await verify('reconnected',first);
 await p.reload();await connect();await verify('fresh',first);
 await half();await send(second.slice(8));await verify('completed',second);
 await p.reload();await connect();await verify('fresh-second',second);
 // B is the original input with the second bank. Give A a different saved map.
 await p.evaluate(rows=>{
  const f=fixture;
  f.a={...f.make(),id:'a',name:'Delayed pads'};
  localStorage.setItem('takeRoom.map.1.a|Delayed pads',JSON.stringify(rows));
  f.access.inputs.set('a',f.a);f.access.onstatechange();
 },first);
 await p.selectOption('#port','a');
 await p.evaluate(()=>{
  const f=fixture;
  f.stale=f.a.onmidimessage;
  if(!f.stale)throw Error('A never connected');
  f.a.open=()=>new Promise((resolve,reject)=>{
   f.finish=ok=>ok?resolve():reject(Error('synthetic failure'));
  });
 });
 await choose();
 for(const ok of [true,false]){
  await p.selectOption('#port','a');
  await choose();
  const before=await p.innerText('#status');
  await p.evaluate(success=>{fixture.finish(success);delete fixture.finish},ok);
  const after=await p.innerText('#status');
  console.log('Late A',ok?'success':'failure',before,'=>',after);
  assert.equal(await p.inputValue('#port'),'test');
  assert.equal(await p.evaluate(()=>fixture.a.onmidimessage),null);
  await verify(ok?'late-success':'late-failure',second);
  assert.match(before,/MIDI connected/);
  assert.equal(after,before,'Retired input changed current status');
 }
 await p.selectOption('#port','a');
 await p.evaluate(()=>fixture.finish(false));
 assert.match(await p.innerText('#status'),/Could not open this port/);
 assert.equal(await p.evaluate(()=>fixture.input.onmidimessage),null);
 console.log('Failed selection',await p.innerText('#inputKind'),await p.innerText('#n0'));
 assert(await p.isDisabled('#map'),'Map export enabled for failed input');
 await choose();
 assert.match(await p.innerText('#status'),/MIDI connected/);
 await verify('retry',second);
 await snap('retry');
 console.log('PASS current failure reported and B detached',browser.version());
 assert.deepEqual(errors,[]);
 assert.doesNotMatch(status,/disconnected|reselect the input/i,'Connected input still labelled disconnected');
 assert.match(status,/MIDI reconnected/);
 console.log('PASS interrupted learning, replacement connection and complete bank switch.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
