'use strict';
// Local synthetic fixtures only. Simulate a replaced result in memory, never write it.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex');
const file=n=>path.join(__dirname,'..',n);
const read=n=>fs.readFileSync(file(n));
const midi=read('B4-performance.mid'),late=read('timing/late.mid');
const softer=read('in-context/guitar-kick-ab.wav'),timing=read('timing/fourth-kick-timing.wav');
const original=Buffer.from(midi);
const {session,revision,selection,transport,request}=JSON.parse(read('relative-edit/proposal.json'));
const soft={session,revision,selection,transport,request,midi};
const move={...soft,request:'Move the fourth kick one sixteenth note later.'};
const child=require('node:child_process');
let blocked=0,refusals=0;
function forbidden(){blocked++;throw Error('forbidden call')}
for(const key of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])
  child[key]=forbidden;
const api=require('../relative-edit/relative.cjs'),planner=api.sessionForTest;
api.sessionForTest=()=>({...planner(),approveForTest:forbidden,applyForTest:forbidden});
const normalRead=fs.readFileSync;
let wrongResult=false;
fs.readFileSync=function(name,...rest){
  if(wrongResult && name===file('timing/late.mid'))return Buffer.from(original);
  return normalRead.call(this,name,...rest);
};
const {previewChannel}=require('./preview.cjs');
fs.readFileSync=normalRead;
function refuse(label,fn,reason){
  assert.throws(fn,reason);refusals++;
  console.log('REFUSE',label);
}
const channel=previewChannel(),s=channel.replaceSession();
const prepare=(state)=>s.preview(s.propose(state),state);
const expired=/expired delivery/;
function match(state,wav){
  const ticket=s.propose(state);
  const h=s.preview(JSON.parse(JSON.stringify(ticket)),state);
  const result=s.deliver(h,state);
  assert.deepEqual(result.proposal,ticket.proposal);
  assert(result.wav.equals(wav));
  assert.equal(result.audioSha256,hash(wav));
  assert.throws(()=>s.deliver(h,state),expired);
  return result.proposal;
}
async function run(){
  const plan=match(move,timing);
  assert.equal(plan.sha256,hash(original));
  assert.equal(plan.resultSha256,hash(late));
  assert.notEqual(plan.sha256,plan.resultSha256);
  assert.deepEqual(plan.target,{ordinal:4,tick:1200,velocity:118});
  assert.deepEqual([plan.ppq,plan.deltaTicks,plan.newTick,plan.beforeFrame,plan.afterFrame],
                   [480,120,1320,68906,75797]);
  assert.equal(plan.deltaTicks,plan.ppq/4);
  assert.equal(plan.newTick-plan.target.tick,plan.deltaTicks);
  const {parse}=require('../replay.cjs');
  const before=parse(original),after=parse(late);
  assert.deepEqual(after,before.map((v,i)=>i===3?{tick:1320,start:75797,v:118}:v));
  const softerPlan=match(soft,softer);
  assert.equal(softerPlan.newVelocity,49);
  assert.equal(softerPlan.target.tick,1200);
  assert(!softer.equals(timing));
  assert(softer.subarray(44,44+441000).equals(timing.subarray(44,44+441000)));
  console.log('MATCH timing 1200 -> 1320 ticks (+120), 68906 -> 75797 frames, strength 118 unchanged',hash(timing));
  console.log('MATCH strength 118 -> 49 at tick 1200',hash(softer));
  for(const [state,other,badMix,label] of [[move,soft,softer,'later'],[soft,move,timing,'softer']]){
    refuse(label+' swapped mix',()=>s.preview(s.propose(state),state,badMix),/wrong audio/);
    refuse(label+' request switch at prepare',()=>s.preview(s.propose(state),other),/stale proposal/);
    refuse(label+' request switch at delivery',()=>s.deliver(prepare(state),other),/stale proposal/);
    const h=prepare(state),replacement=prepare(other);
    refuse(label+' replaced',()=>s.deliver(h,state),expired);
    assert(s.deliver(replacement,other).wav.equals(badMix));
  }
  const reversed=Buffer.concat([timing.subarray(0,44),timing.subarray(441044),timing.subarray(44,441044)]);
  refuse('reversed A/B',()=>s.preview(s.propose(move),move,reversed),/wrong audio/);
  for(const [label,patch] of Object.entries({earlier:{newTick:1080},negative:{deltaTicks:-120},
      result:{resultSha256:hash(midi)},strength:{newVelocity:49},frame:{afterFrame:68906}})){
    const ticket=s.propose(move);Object.assign(ticket.proposal,patch);
    refuse('altered '+label,()=>s.preview(ticket,move),/expired or altered/);
  }
  for(const phrase of ['Move the fourth kick one sixteenth note earlier.',
      'Move the fourth kick later.', 'Move the kick one sixteenth note later.',
      'Move the fourth kick one eighth note later.', 'Move the third kick one sixteenth note later.',
      'Do not move the fourth kick one sixteenth note later.',
      'Move the fourth kick one sixteenth note later and make it softer.',
      'Move the fourth kick one sixteenth note later?']){
    const h=prepare(move);
    refuse(phrase,()=>s.propose({...move,request:phrase}),/unsupported request/);
    assert.throws(()=>s.deliver(h,move),expired);
  }
  for(const [label,delta] of Object.entries({selection:{selection:'other'},revision:{revision:2},
      transport:{transport:'recording'},session:{session:'other'},lateAsSource:{midi:late}})){
    const bad={...move,...delta};
    const reason=/unsafe timing state|wrong timing source/;
    refuse(label+' as proposal',()=>s.propose(bad),reason);
    refuse(label+' before prepare',()=>s.preview(s.propose(move),bad),reason);
    const h=prepare(move);
    refuse(label+' before delivery',()=>s.deliver(h,bad),reason);
    assert.throws(()=>s.deliver(h,move),expired);
  }
  for(const stage of ['proposal','preparation','delivery']){
    const ticket=s.propose(move),h=stage==='delivery'?s.preview(ticket,move):null;
    wrongResult=true;
    try{
      refuse('substituted result at '+stage,()=>stage==='proposal'?s.propose(move):
        stage==='preparation'?s.preview(ticket,move):s.deliver(h,move),/wrong timing result/);
    }finally{wrongResult=false}
  }
  const t=s.propose(move);s.cancel();
  refuse('cancel before preparation',()=>s.preview(t,move),/expired or altered/);
  const h=prepare(move);
  const queued=Promise.resolve().then(()=>s.deliver(h,move));
  s.cancel();
  await assert.rejects(queued,expired);refusals++;
  console.log('REFUSE delayed timing after cancel');
  const saved=prepare(move);
  const next=channel.replaceSession();
  refuse('replaced session',()=>s.deliver(saved,move),/replaced session/);
  refuse('foreign handle',()=>next.deliver(saved,move),expired);
  assert.deepEqual(read('B4-performance.mid'),original);
  assert.deepEqual(midi,original);
  assert.deepEqual(read('timing/late.mid'),late);
  assert.equal(blocked,0);
  console.log('PASS',refusals,'named refusals. Both MIDI originals intact. Zero approval/apply/process calls.');
}
run().catch(e=>{console.error(e);process.exitCode=1});
