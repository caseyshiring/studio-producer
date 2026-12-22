const {chromium}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try{
 let p=await browser.newPage({viewport:{width:1080,height:890}}),errors=[];
 p.on('pageerror',e=>errors.push(String(e)));
 await p.goto('file://'+__dirname+'/soundcheck.html');
 await p.click('#play');await p.waitForTimeout(180);
 let t=await p.evaluate(()=>startAt);
 await p.click('[data-k="1"]');assert(await p.evaluate(x=>startAt===x&&playing&&context.state==='running',t));
 assert(await p.evaluate(()=>selected===1&&source.s.buffer.getChannelData(0)[121]===render[1][121]&&source.offset>0&&Math.abs(source.when-startAt-source.offset)<1e-6));
 await p.click('#keep');assert(await p.evaluate(()=>saved===1));
 await p.waitForFunction(()=>context.currentTime-startAt>5.12);
 await p.click('[data-k="2"]');assert(await p.evaluate(()=>selected===2&&Math.abs(source.when-startAt-5-source.offset)<1e-6));
 await p.click('#undo');assert(await p.evaluate(()=>saved===0&&selected===0));
 async function say(s){await p.fill('input',s);await p.press('input','Enter')}
 await say('Give B4 a flatter kick.');assert.match(await p.innerText('#answer'),/Clarify/);
 await say('Give B3 a flatter kick.');assert.match(await p.innerText('#answer'),/No action/);
 assert(await p.evaluate(()=>selected===0&&saved===0));
 await say('softer attack on B4');await p.click('#offers button');await p.click('#keep');await say('original on B3');assert(await p.evaluate(()=>saved===2&&selected===2));
 
 let download=p.waitForEvent('download');await p.click('#export');await (await download).saveAs(__dirname+'/B4-performance.mid');
 await p.click('#undo');assert(await p.evaluate(()=>saved===0&&selected===0));await p.click('[data-v="32"]');
 await p.click('#play');await p.fill('input','');await p.click('[data-k="1"]');
 await p.screenshot({path:__dirname+'/studio.png',fullPage:true});
 await p.setViewportSize({width:390,height:820});assert(await p.evaluate(()=>document.body.scrollWidth<=390));
 await p.screenshot({path:__dirname+'/phone.png',fullPage:true});
 await p.click('#lesson summary');await p.click('#learn');
 for(const id of ['soft','hard','other','soft','hard','other'])await p.click('#'+id);
 assert(await p.evaluate(()=>learner.snapshot().mapped&&routed===1));
 await p.click('#replug');await p.click('#hard');
 assert(await p.evaluate(()=>!learner.snapshot().mapped&&routed===1));
 await p.click('#conflict');assert.match(await p.innerText('#feedback'),/Unmapped.*share/);
 await p.click('#learn');await p.click('#soft');
 await p.screenshot({path:__dirname+'/learn.png',fullPage:true});
 let data=await p.evaluate(()=>render.map(samples=>{
 const result=new Int16Array(samples.length);samples.forEach((x,i)=>result[i]=Math.round(x*32767));
 let bytes=new Uint8Array(result.buffer),s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.slice(i,i+8192));return btoa(s)}));
 for(let i=0;i<3;i++)fs.writeFileSync(__dirname+'/'+i+'.pcm',Buffer.from(data[i],'base64'));
 assert.deepEqual(errors,[]);console.log(browser.version(),'passed transport, preview, commit, undo, command target, downloads, mobile width');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
