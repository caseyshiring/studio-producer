const {chromium}=require('playwright'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url');
require('./band/source/audio.js');
function stem(sound,times){
 const d=[new Float32Array(44100*2),new Float32Array(44100*2)];
 for(const t of times){
  const data=Kit.render({sound,velocity:107});
  d.forEach((v,i)=>v.set(data[i],Math.round(t*44100)));
 }
 return {name:(sound?'Snare':'Kick')+'-private.wav',mimeType:'audio/wav',buffer:Buffer.from(Kit.wav(d))};
}
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'groove-'));
  console.log(dir,b.version());
  const p=await b.newPage({offline:true,acceptDownloads:true,viewport:{width:1360,height:1000}});
  p.setDefaultTimeout(18000);
  const errors=[];p.on('pageerror',e=>{errors.push(e.message);console.error(e)});
  await p.addInitScript(()=>{
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copied=t}});
   const start=AudioBufferSourceNode.prototype.start;
   window.trace=[];AudioBufferSourceNode.prototype.start=function(t,off){trace.push({t,off});return start.call(this,t,off)};
  });
  const click=id=>p.click('#'+id);
  const save=async label=>{
   const [d]=await Promise.all([p.waitForEvent('download'),click('export')]);
   await d.saveAs(path.join(dir,label+'.zip'));
  };
  const hear=async()=>{
   await p.evaluate(()=>trace.length=0);
   await click('compare');await p.waitForFunction(()=>!document.querySelector('#keep').disabled);
   const ev=await p.evaluate(()=>trace);
   assert.equal(ev.length,4);await click('keep');return ev;
  };
  await p.goto(pathToFileURL(path.resolve('Start Here.html')).href);
  await click('example');
  const info=await p.evaluate(()=>controls());
  console.log(info.timing.attack,info.timing.peak);
  assert.equal(info.timing.pairCount,3);assert(info.controls.align.includes('attack'));
  assert(!await p.isDisabled('#alignPeak'));
  await click('alignPeak');assert.match(await p.innerText('#plan'),/peaks/);await click('cancel');
  await click('alignAttack');
  await p.screenshot({path:path.join(dir,'timing.png'),fullPage:true});
  await hear();assert(await p.isDisabled('#alignAttack'));await click('undo');
  const load=async times=>{
   await p.setInputFiles('#files',[stem(0,times),stem(1,[.21,1.06])]);
   await p.waitForFunction(()=>!loading&&tracks[0].name==='Kick-private');
  };
  await load([.19,1.04]);await save('before');
  await p.click('summary:has-text("Use ChatGPT")');await p.fill('#prompt','Could the kick lock in with the snare?');await click('copy');
  const brief=await p.evaluate(()=>copied);assert(!brief.includes('private'));
  const state=JSON.parse(brief.split('Selection: ')[1].split('\n')[0]);
  assert.equal(state.timing.pairCount,2);
  const code=JSON.stringify({session:state.session,edit:{align:'attack'}});
  await p.fill('#code',code);await click('preview');
  const ev=await hear();
  assert(Math.abs(ev[2].t-ev[3].t-.020)<.0001);await save('later');
  await click('undo');await save('restored');
  await p.locator('.clip').nth(1).click();await p.fill('#code',code);await click('preview');assert(await p.isDisabled('#compare'));
  await click('alignAttack');const early=await hear();assert(Math.abs(early[3].off-.020)<.0001);
  await save('earlier');await click('undo');
  await load([.19,1.09]);
  await p.waitForFunction(()=>match.attack.reason?.includes('varies'));
  assert(await p.isDisabled('#alignAttack')&&await p.isDisabled('#alignPeak'));
  await p.setViewportSize({width:390,height:844});await click('example');
  await p.screenshot({path:path.join(dir,'phone.png'),fullPage:true});
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);console.log('PASS demo, peak preview, measured chat edit, WAV stems both directions, selection guard, inconsistent timing and phone width.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
