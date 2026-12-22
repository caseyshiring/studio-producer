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
 ctx.setDefaultTimeout(timeout);ctx.setDefaultNavigationTimeout(timeout);
 const errors=[],failures=[];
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
 // Run each action on a fresh, untouched reader of the same file.
 const editor=await tab();
 for(const action of ['reload','close']){
  await editor.click('#demo');
  const initial=await stored(editor);
  assert.equal(initial.bpm,96);assert.equal(initial.hits.length,28);
  const reader=await tab();
  assert.equal(await reader.inputValue('#bpm'),'96');
  await snap(reader,action+'-old');
  // A separate marker confirms Chrome actually delivered pagehide before we check.
  await reader.evaluate(key=>window.addEventListener('pagehide',()=>localStorage.setItem(key,'seen'),{once:true}),action);
  await editor.bringToFront();
  await editor.fill('#bpm','137');await editor.locator('#bpm').blur();
  await editor.selectOption('#sound','13');await editor.selectOption('#fx','echo');
  await editor.locator('.rail').nth(4).click({position:{x:30,y:6}});
  await save(editor,'save',action+'.json');
  const latest=json(action+'.json');
  assert.equal(latest.bpm,137);assert.equal(latest.hits.length,29);
  assert.equal(latest.hits[28].pad,4);
  assert.deepEqual(latest.hits[0],{...initial.hits[0],sound:13,fx:'echo'});
  assert.deepEqual(latest.hits.slice(1,28),initial.hits.slice(1));
  assert.deepEqual(await stored(reader),latest);
  assert.equal(await reader.inputValue('#bpm'),'96');
  await snap(editor,action+'-new');
  if(action==='reload')await reader.reload();
  else{
   const closed=reader.waitForEvent('close',{timeout});
   await reader.close({runBeforeUnload:true});await closed;
  }
  await editor.waitForFunction(key=>localStorage.getItem(key)==='seen',action,{timeout});
  const actual=await stored(editor);
  const reopened=action==='reload'?reader:await tab();
  await snap(reopened,action+'-restored');
  await save(reopened,'save',action+'-restored.json');
  console.log(action,'pagehide confirmed. Expected 137 BPM and 29 hits. Stored',actual.bpm,'BPM and',actual.hits.length,'hits. Reopened',await reopened.inputValue('#bpm'),'BPM.');
  if(actual.bpm!==137)failures.push(action);
  else{
   assert.deepEqual(actual,latest);
   assert.deepEqual(json(action+'-restored.json'),latest);
   assert.equal(await reopened.locator('.note').count(),29);
   if(action==='close'){
    for(const [id,file] of [['bundle','Band.zip'],['editable','Studio.zip']]){
     await save(reopened,id,file);
     assert.deepEqual(JSON.parse(fromZip(file)),latest);
    }
    execFileSync('python3',['-B','-c',String.raw`
import json,re,zipfile,math
s=json.load(open('close.json'))
with zipfile.ZipFile('Band.zip') as z:
 assert z.testzip() is None
 project=z.read('Band.RPP').decode()
 assert 'TEMPO 137 4 4' in project and project.count('<ITEM')==29
 for i,h in enumerate(s['hits'],1):
  file=f"Audio/Pad-{h['pad']+1:02d}-Hit-{i:05d}.wav"
  assert f'FILE "{file}"' in project and any(z.read(file)[44:])
  start=project.split(f'FILE "{file}"')[0].rsplit('POSITION ',1)[1].split()[0]
  assert math.isclose(float(start),60*h['beat']/137,abs_tol=1e-6)
with zipfile.ZipFile('Studio.zip') as z:
 assert z.testzip() is None
 project=z.read('Studio.RPP').decode()
 assert 'TEMPO 137 4 4' in project and project.count('<TRACK')==17
 gm=[36,38,42,46,41,45,48,49,39,37,54,56,51,60,62,75]
 tick=0
 notes=[]
 for delta,event,pitch,velocity in re.findall(r'^        E (\d+) (..) (..) (..)$',project,re.M):
  tick+=int(delta)
  if event=='99':notes.append((tick,int(pitch,16),int(velocity,16)))
 assert sorted(notes)==sorted((round(h['beat']*960),gm[h['sound']],h['velocity']) for h in s['hits'])
 assert tick==s['beats']*960
`],{timeout});
    console.log('PASS 29 nonempty audio items at expected positions and 29 editable notes at expected times, pitches and velocities.');
    console.log('Both audio and editable archives preserve the complete 29-hit session.');
   }
  }
  await reopened.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(failures,[],'Older tab replaced newer autosave');
 console.log('PASS untouched tab reload and close.');
 // Simulate a transient quota error. The retry during reload must still save this edit.
 await editor.evaluate(()=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
   if(k==='takeRoom.session.1'){
    Storage.prototype.setItem=write;
    throw new DOMException('Synthetic quota','QuotaExceededError');
   }
   return write.call(this,k,v);
  };
 });
 await editor.fill('#bpm','121');await editor.locator('#bpm').blur();
 assert.match(await editor.innerText('#saveState'),/Autosave failed/);
 assert.equal((await stored(editor)).bpm,137);
 await save(editor,'save','retry.json');
 await editor.reload();
 assert.equal(await editor.inputValue('#bpm'),'121');
 assert.deepEqual(await stored(editor),json('retry.json'));
 console.log('PASS failed write retried at pagehide. Reload restored 121 BPM.');
 // Hold the drawing callback and end the layer before reload. stop() alone would
 // miss this hit since the tab is no longer recording at pagehide.
 await editor.click('#play');await editor.waitForFunction(()=>ctx.currentTime>origin,null,{timeout});
 await editor.click('#record');
 const pending=await editor.evaluate(()=>{
  window.requestAnimationFrame=()=>42;
  document.getElementById('p6').click();
  document.getElementById('record').click();
  return {recording,song,storedCount:JSON.parse(localStorage.getItem(storeKey)).hits.length};
 });
 assert.equal(pending.recording,false);assert.equal(pending.storedCount,29);
 assert.equal(pending.song.hits.length,30);assert.equal(pending.song.hits.at(-1).pad,6);
 await editor.reload();await save(editor,'save','strike.json');
 assert.deepEqual(json('strike.json'),pending.song);
 assert.deepEqual(errors,[]);
 console.log('PASS pending final strike survived reload before redraw with End layer already pressed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
