// With Playwright installed and Google Chrome present, run from the repo root.
'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
(async()=>{
const b=await chromium.launch({channel:'chrome',headless:true});
try{
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'producer-'));
 console.log(dir,b.version());
 const ctx=await b.newContext({offline:true,acceptDownloads:true,viewport:{width:1340,height:950}});
 ctx.setDefaultTimeout(15500);
 const errors=[];
 ctx.on('page',page=>{page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})});
 const p=await ctx.newPage();
 const save=async(page,id,name)=>{
  const [d]=await Promise.all([page.waitForEvent('download'),page.click('#'+id)]);
  const file=path.join(dir,name);await d.saveAs(file);return file;
 };
 const open=async(selector)=>{
  const [child]=await Promise.all([ctx.waitForEvent('page'),p.click(selector)]);
  await child.waitForLoadState();return child;
 };
 // Drive the browser side with an in-memory directory. No operating system permission changes.
 await p.addInitScript(()=>{
  window.testFiles={'Studio.link':'STUDIO-PRODUCER-CHAT-1'};
  window.showDirectoryPicker=async()=>({getFileHandle:async(name,opts={})=>{
   if(!(name in testFiles)&&!opts.create)throw new DOMException('missing','NotFoundError');
   return {getFile:async()=>new File([testFiles[name]],name),
    createWritable:async()=>{let body;return {write:async text=>{body=text},close:async()=>{testFiles[name]=body}}}};
  }});
 });
 await p.goto(pathToFileURL(path.resolve('Start Here.html')).href);
 assert.equal(await p.locator('.clip').count(),28);
 await p.screenshot({path:path.join(dir,'desk.png'),fullPage:true});
 await p.click('#play');await p.waitForFunction(()=>ctx.state==='running'&&voices.length===28);await p.click('#stop');
 await p.click('footer summary:has-text("Listen")');
 await p.evaluate(async()=>{for(const el of document.querySelectorAll('audio')){await el.play();el.pause()}});
 const r=await open('header a[href*="Take Room"]');assert.equal(await r.locator('.pad').count(),16);
 await r.click('#demo');await r.fill('#bpm','132');await r.locator('#bpm').blur();await r.selectOption('#fx','drive');
 await r.screenshot({path:path.join(dir,'drums.png'),fullPage:true});
 const f=await save(r,'save','Take.json');
 const song=JSON.parse(fs.readFileSync(f));assert.equal(song.bpm,132);assert.equal(song.hits[0].fx,'drive');
 await save(r,'editable','Studio.zip');await save(r,'bundle','Band.zip');await r.close();
 await p.setInputFiles('#takeFile',f);await p.waitForFunction(()=>tempo===132);
 assert.equal(await p.locator('.clip').count(),28);assert.equal(await p.locator('.track').count(),4);
 await save(p,'export','imported.zip');
 await p.selectOption('#pick','3');await p.click('#flatter');await p.click('#steady');
 assert.match(await p.innerText('#plan'),/Steadier pitch/);await p.click('#cancel');
 await p.locator('.clip').nth(9).click();
 await p.click('#link');await p.waitForFunction(()=>testFiles['Selection.json']);
 const snap=await p.evaluate(()=>JSON.parse(testFiles['Selection.json']));assert.equal(snap.kitSound,'Snare');
 const human=process.argv[2]?JSON.parse(fs.readFileSync(process.argv[2])):{edit:{tone:'room',returnPercent:40,moveMs:18},message:'Try this pocket.'};
 const inject=async value=>p.evaluate(x=>{testFiles['Proposal.json']=JSON.stringify(x)},value);
 await inject({...human,session:snap.session});
 await p.waitForFunction(()=>!!pending);
 assert.equal(await p.evaluate(()=>pending.patch.shape),'room');
 await p.screenshot({path:path.join(dir,'proposal.png'),fullPage:true});
 await p.click('#compare');await p.waitForFunction(()=>!document.querySelector('#keep').disabled);
 await p.click('#keep');await save(p,'export','agent.zip');
 await p.click('#undo');await p.evaluate(()=>receive());assert(await p.isDisabled('#keep')&&await p.isDisabled('#compare'));
 await p.click('#link');
 await p.click('summary:has-text("Use ChatGPT")');
 await p.fill('#prompt','How about just a touch of air?');
 await p.click('#copy');
 const key=await p.evaluate(()=>session);
 await p.fill('#code',JSON.stringify({session:key,edit:{tone:'echo',moveMs:500}}));await p.click('#preview');
 assert(await p.isDisabled('#compare'));
 await p.fill('#code',JSON.stringify({session:key,edit:{tone:'echo',returnPercent:70,gainDb:-2}}));await p.click('#preview');
 assert.equal(await p.evaluate(()=>pending.patch.wet),70);await p.click('#cancel');
 await p.fill('#prompt','Give this snare some space.');
 await p.click('#copy');await p.click('#gentle');await p.click('#compare');await p.waitForFunction(()=>!document.querySelector('#keep').disabled);
 await p.click('#lessEcho');await p.click('#compare');await p.waitForFunction(()=>!document.querySelector('#keep').disabled);
 await p.click('#keep');await save(p,'export','changed.zip');await p.click('#undo');await save(p,'export','undo.zip');
 await p.setInputFiles('#takeFile',{name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await p.waitForFunction(()=>document.querySelector('#notice').textContent.includes('Choose a Take Room'));
 assert.equal(await p.locator('.clip').count(),28);
 await p.setInputFiles('#files',path.resolve('band/kit/01.wav'));await p.waitForFunction(()=>tracks.length===1&&tempo===96);
 const s=await open('header a[href*="soundcheck"]');await s.click('#play');await s.click('[data-k="1"]');await s.click('#play');await s.close();
 await p.setViewportSize({width:390,height:844});assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log('PASS offline suite, audio, imports, FX, comparisons, exports, undo, invalid input, WAV, Soundcheck, narrow layout');
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
