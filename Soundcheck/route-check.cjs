const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 for(const fault of ['record','double','stale','selection','missing']){
   const page=await browser.newPage();
   await page.addInitScript(fault=>{
     Object.defineProperty(window,'offlinePlan',{set(value){
       if(fault==='record')value.snapshot.transport='recording';
       if(fault==='double')value.snapshot.inputs.push({...value.source,id:'second'});
       if(fault==='stale')value.snapshot.revision++;
       if(fault==='selection')value.selectedTrack='other';
       Object.defineProperty(window,'offlinePlan',{value:fault==='missing'?undefined:value})
     },configurable:true})
   },fault);
   await page.goto('file://'+__dirname+'/soundcheck.html#route');
   assert(await page.isDisabled('#compare'));assert(!await page.isVisible('#chain'));
   await page.close()
 }
 for (const width of [1080,390]){
  const p=await browser.newPage({viewport:{width,height:880}});
  const errors=[];p.on('pageerror',e=>errors.push(String(e)));
  p.setDefaultTimeout(8000);
  await p.addInitScript(()=>{let A=Audio;window.Audio=class extends A{constructor(src){super(src);window.player=this}}});
  await p.goto('file://'+__dirname+'/soundcheck.html#route');
  assert.equal(await p.innerText('#inputName'),'Guitar · Input 2');
  assert.equal(await p.innerText('#takeName'),'New guitar take');
  assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await p.click('#compare');await p.waitForSelector('#phones.active');
  await p.screenshot({path:__dirname+'/routing-'+width+'.png',fullPage:true});
  await p.waitForSelector('#recorded.active');await p.waitForFunction(()=>document.querySelector('#phase').textContent.includes('Finished'));
  await p.click('#safety summary');
  for(const fault of ['double','missing','project','revision','selection','record']){
   await p.click('#compare');await p.waitForSelector('#phones.active');
   await p.selectOption('#scenario',fault);
   assert(await p.evaluate(()=>player.paused&&player.currentTime===0));
   await p.click('#recheck');assert(await p.isDisabled('#compare'));assert(!await p.isVisible('#chain'));
   await p.selectOption('#scenario','ready');assert(await p.isDisabled('#compare'));await p.click('#recheck')
  }
  await p.click('#compare');await p.click('#beats');assert(await p.evaluate(()=>player.paused));
  await p.click('#play');await p.click('#guitar');assert(await p.evaluate(()=>!playing));
  await p.evaluate(()=>offlinePlan.snapshot.revision++);
  await p.click('#compare');assert(await p.isDisabled('#compare'));
  await p.click('#recheck');assert(await p.isDisabled('#compare'));
  assert.deepEqual(errors,[]);console.log('PASS',width);await p.close()
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
