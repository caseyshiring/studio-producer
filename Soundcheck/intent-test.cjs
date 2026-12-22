const {interpret}=require('./intent.js'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const cases={
 none:["don't record guitar with a click","do not record guitar","Give B3 a flatter kick","less bend on B40","less bend and record guitar with a click","record guitar without a click","keep","undo","never softer attack on B4","softer attack on B4, then save","record vocals","record stereo guitar with click","less bend on B4 or B3",""],
 clarify:['Give B4 a flatter kick.','make B4 flatter','Record guitar'],
 route:['Record guitar with a click','please record my mono guitar with the metronome.'],
 pad:['Softer attack on pad B4','original on B4',' less pitch   bend on B4!']
};
for(const [kind,phrases] of Object.entries(cases))for(const q of phrases)assert.equal(interpret(q).kind,kind,q);
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{for(const width of [390,1080]){
 const p=await b.newPage({viewport:{width,height:900}});p.setDefaultTimeout(4500);
 const errors=[];p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('file://'+__dirname+'/soundcheck.html');
 const ask=async t=>{await p.fill('#request',t);await p.press('#request','Enter')};
 for(const q of cases.none){await ask(q);assert.equal(await p.locator('#offers button').count(),0)}
 await ask(cases.clarify[0]);assert.equal(await p.locator('#offers button').count(),2);
 await p.screenshot({path:__dirname+'/ask-'+width+'.png',fullPage:true});
 await p.fill('#request','new');assert.equal(await p.locator('#offers button').count(),0);
 await ask(cases.route[0]);assert(await p.isHidden('#route'));await p.click('#offers button');
 assert(await p.isVisible('#route'));assert.equal(await p.innerText('#phase'),'2.5 seconds each');
 await ask(cases.pad[0]);assert(await p.evaluate(()=>selected===0&&!playing&&!context));await p.click('#offers button');
 assert(await p.evaluate(()=>selected===2&&saved===0&&!playing&&!context));
 await ask('keep');assert(await p.evaluate(()=>saved===0));
 await p.click('#guitar');await p.click('#safety summary');await p.selectOption('#scenario','double');
 await ask(cases.route[0]);assert.equal(await p.locator('#offers button').count(),0);
 assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
 console.log(width,'pass');await p.close();
 }}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
