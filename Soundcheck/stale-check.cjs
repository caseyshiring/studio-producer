const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const page=await b.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 await page.goto('file://'+__dirname+'/soundcheck.html');
 const failures=[],passed=[];
 const changes={
   'request edit':()=>{const f=document.querySelector('#request');f.value='cancel';f.dispatchEvent(new Event('input'))},
   'scenario round trip':()=>{const e=document.querySelector('#scenario');for(const x of ['record','ready']){e.value=x;e.dispatchEvent(new Event('change'))}},
   'track selection':()=>window.offlinePlan.selectedTrack='unrelated',
   'session revision':()=>window.offlinePlan.snapshot.revision++,
   'input collision':()=>window.offlinePlan.snapshot.inputs.push(window.offlinePlan.source),
   'MIDI reconnect':()=>document.querySelector('#replug').click(),
   'new review':()=>document.querySelector('#ask').requestSubmit()
 };
 for(const phrase of ['record guitar','record guitar with a click','give B4 a flatter kick','less bend on B4']){
   for(const [name,fn] of Object.entries(changes)){
     await page.reload();
     await page.fill('#request',phrase);
     await page.press('#request','Enter');
     const choice=await page.$('#offers button');
     assert(choice,phrase);
     await page.evaluate(fn);
     const state=()=>page.evaluate(()=>[selected,saved,playing,document.querySelector('#route').hidden,document.querySelector('#phase').textContent]);
     const before=await state();
     await choice.evaluate(btn=>btn.click());
     const same=JSON.stringify(before)===JSON.stringify(await state()) && (name!=='new review'||await page.locator('#offers button').count()>0);
     (same?passed:failures).push(phrase+' / '+name);
   }
 }
 for(const q of ['record guitar','record guitar with a click']){
   await page.reload();
   await page.click('#play');await page.waitForFunction(()=>playing);
   await page.fill('#request',q);await page.press('#request','Enter');
   await page.evaluate(()=>offlinePlan.snapshot.revision++);
   await page.click('#offers button');
   assert(await page.evaluate(()=>playing&&saved===0&&document.querySelector('#route').hidden));
   await page.press('#request','Enter');
   assert.equal(await page.locator('#offers button').count(),0);
   assert.match(await page.innerText('#answer'),/No action/);
   await page.click('#play');
 }
 await page.reload();
 await page.click('#guitar');
 await page.fill('#request','record guitar');await page.press('#request','Enter');
 const stale=await page.$('#offers button');
 await page.evaluate(()=>{
   const track=offlinePlan.selectedTrack;
   offlinePlan.selectedTrack='other';document.getElementById('compare').click();
   offlinePlan.selectedTrack=track;
 });
 await stale.evaluate(btn=>btn.click());
 assert(await page.isDisabled('#compare'));
 assert.equal(await page.locator('#offers button').count(),0);
 await page.click('#safety summary');await page.click('#recheck');
 assert(await page.isEnabled('#compare'));
 await page.press('#request','Enter');await page.click('#offers button');
 assert(await page.isEnabled('#compare'));
 console.log('PASS visible route stays blocked until recheck, then accepts a fresh offer');
 console.log('Blocked',passed.length,'Failures',failures);
 assert.deepEqual(errors,[]);assert.equal(failures.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1})
