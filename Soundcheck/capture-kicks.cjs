// Run on a disposable copy only. No playback, devices, network or persistent profile.
const { chromium }=require('playwright');
const fs=require('node:fs'), assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage({offline:true});
  await page.goto(pathToFileURL(__dirname+'/soundcheck.html').href);
  const midi=await page.evaluate(()=>Array.from(midi()));
  assert.deepEqual(Buffer.from(midi),fs.readFileSync(__dirname+'/B4-performance.mid'));
  for(const i of [0,1,2]){
   const pcm=await page.evaluate(i=>{
    if(context||playing)throw Error('unexpected playback');
    if(labels[i]!=='ABC'[i])throw Error('wrong variant');
    const bytes=new Uint8Array(render[i].length*2);
    const view=new DataView(bytes.buffer);
    render[i].forEach((x,j)=>{
      if(!Number.isFinite(x)||Math.abs(x)>=1)throw Error('invalid sample');
      view.setInt16(j*2,Math.round(x*32767),true);
    });
    let parts=[];
    for(let j=0;j<bytes.length;j+=8192)parts.push(String.fromCharCode(...bytes.subarray(j,j+8192)));
    return btoa(parts.join(''));
   },i);
   fs.writeFileSync(__dirname+'/'+i+'.pcm',Buffer.from(pcm,'base64'));
  }
  console.log(browser.version(),'MIDI exact, 3 buffers captured without playback');
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
