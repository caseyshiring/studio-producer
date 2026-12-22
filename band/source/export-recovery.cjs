// From an empty scratch directory run node /path/to/source/export-recovery.cjs.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {execFileSync}=require('node:child_process');
const app=path.resolve(__dirname,path.basename(__dirname)==='source'?'..':'.','Take Room.html');
const session=f=>JSON.parse(execFileSync('unzip',['-p',f,'Session.json']));
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
  const p=await b.newPage({acceptDownloads:true});
  const errors=[],downloads=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('download',d=>downloads.push(d.suggestedFilename()));
  const read=fn=>p.evaluate(fn);
  const save=async(id,file)=>{
    const [d]=await Promise.all([p.waitForEvent('download',{timeout:6000}),p.click('#'+id)]);
    await d.saveAs(path.resolve(file));
  };
  await p.goto(pathToFileURL(app).href);
  await p.click('#demo');
  const original=await read(()=>{
    song.hits.forEach((h,i)=>h.id='strike-'+i);
    selected=song.hits[0].id;edit({fx:'echo',volume:.25,pan:-.6});return song;
  });
  assert.equal(original.hits[0].fx,'echo');assert.equal(original.hits[0].volume,.25);
  const refusal=await read(async()=>{
    const real=window.Kit;
    let count=0;
    // Return only byte counts. The third hit exceeds the limit by a single byte.
    window.Kit={...real,wav:()=>({length:[110000000,110000000,1][count++]})};
    try{await $('bundle').onclick()}finally{window.Kit=real}
    return {count,status:$('status').textContent,ready:['bundle','save','editable'].every(k=>!$(k).disabled),take:song};
  });
  assert.equal(refusal.count,3);assert(refusal.ready);assert.deepEqual(refusal.take,original);
  console.log('Limit refusal',refusal.status);
  await save('save','original.json');await save('editable','original.zip');
  assert.deepEqual(downloads,['Take.json','Studio.zip']);
  assert.deepEqual(JSON.parse(fs.readFileSync('original.json')),original);
  assert.deepEqual(session('original.zip'),original);
  await p.reload();assert.deepEqual(await read(()=>song),original);
  await p.locator('.note').first().click();
  const zip=p.waitForEvent('download',{timeout:6000});
  const result=await read(async()=>{
    // Pause after 16 real renders. Edit using the normal inspector and check re-entry.
    const native=window.setTimeout;
    let yields=0,release,ready;
    const reached=new Promise(r=>{ready=r});
    window.setTimeout=(cb,ms,...args)=>{
      if(ms===0 && ++yields===2){release=cb;ready();return 0}
      return native(cb,ms,...args);
    };
    const task=$('bundle').onclick();
    try{
      await reached;
      $('volume').value='.66';$('volume').dispatchEvent(new Event('change'));
      const duplicateEnabled=!$('bundle').disabled;
      window.setTimeout=native;release();await task;
      return {duplicateEnabled,status:$('status').textContent,take:song};
    }finally{window.setTimeout=native}
  });
  await (await zip).saveAs(path.resolve('snapshot.zip'));
  console.log('During export, second export available',result.duplicateEnabled,'|',result.status);
  assert.deepEqual(session('snapshot.zip'),original);
  assert.equal(result.take.hits[0].volume,.66);
  await p.reload();assert.deepEqual(await read(()=>song),result.take);
  await save('editable','edited.zip');assert.deepEqual(session('edited.zip'),result.take);
  await save('bundle','latest.zip');assert.deepEqual(session('latest.zip'),result.take);
  const wav=zip=>execFileSync('unzip',['-p',zip,'Audio/Pad-01-Hit-00001.wav']);
  assert.notDeepEqual(wav('snapshot.zip'),wav('latest.zip'));
  await p.click('#clear');await p.setInputFiles('#file',path.resolve('original.json'));
  await p.waitForFunction(()=>song.hits.length===28);
  assert.deepEqual(await read(()=>song),original);
  assert.deepEqual(errors,[]);
  console.log('PASS saved take, editable kits, snapshot, autosave, repeat audio export, original reopen.');
  assert(!result.duplicateEnabled);
  assert.match(result.status,/before|earlier|newer/i);
  assert.match(refusal.status,/save take/i);
  assert.match(refusal.status,/editable kit/i);
  assert.doesNotMatch(refusal.status,/export midi instead/i);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
