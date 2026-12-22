'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p));
const midi=read('B4-performance.mid'),wav=read('in-context/guitar-kick-ab.wav');
const {session,revision,selection,transport,request}=JSON.parse(read('relative-edit/proposal.json'));
const state={session,revision,selection,transport,request,midi};
let blocked=0,refusals=0;
function forbidden(){blocked++;throw Error('forbidden call')}
const child=require('node:child_process');
for(const key of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])
  child[key]=forbidden;
const api=require('../relative-edit/relative.cjs'),original=api.sessionForTest;
api.sessionForTest=()=>({...original(),approveForTest:forbidden,applyForTest:forbidden});
const {previewChannel}=require('./preview.cjs');
const alternate={...state,midi:Buffer.from(midi)};
alternate.midi[40]=107; // unrelated first strike, synthetic memory copy only
const {parse}=require('../replay.cjs');
const base=parse(midi);
assert.equal(base[0].v,108);
assert.deepEqual(parse(alternate.midi),base.map((e,i)=>i===0?{...e,v:107}:e));
const {id:a,sha256:x,...plan}=api.sessionForTest().propose(state);
const {id:b,sha256:y,...changed}=api.sessionForTest().propose(alternate);
assert.deepEqual(plan,changed);
assert.notEqual(x,y);
console.log('Valid alternate hit 1 at 107 vs 108, identical proposal fields except ID and SHA256.');
function refuse(label,fn,regex){
  assert.throws(fn,regex);refusals++;
  console.log('REFUSE',label,regex.source);
}
const channel=previewChannel();
const one=channel.replaceSession();
const prepare=s=>s.preview(s.propose(state),state);
const expired=/expired delivery/, stale=/expired or altered proposal/,wrong=/no verified mix/;
function expectMix(s,h){
  const got=s.deliver(h,state);
  assert.deepEqual(got.wav,wav);
  assert.equal(got.proposal.newVelocity,49);
  assert.throws(()=>s.deliver(h,state),expired);
}
async function run(){
  refuse('alternate at proposal',()=>one.propose(alternate),wrong);
  refuse('alternate at preparation',()=>one.preview(one.propose(state),alternate),wrong);
  for(const [reason,current,error] of [
    ['alternate after preparation',alternate,wrong],
    ['revision',{...state,revision:2},wrong],
    ['selection',{...state,selection:'other'},/unsafe state/],
    ['session',{...state,session:'other'},/unsafe state/],
    ['transport',{...state,transport:'recording'},/unsafe state/],
    ['negation',{...state,request:'Do not '+request},/unsupported request/]
  ]){
    const h=prepare(one);
    refuse(reason,()=>one.deliver(h,current),error);
    assert.throws(()=>one.deliver(h,state),expired);
  }
  const h=prepare(one);
  assert.equal(Reflect.ownKeys(h).length,0);
  assert(Object.isFrozen(h));
  const later=Promise.resolve().then(()=>one.deliver(h,state));
  one.cancel();
  await assert.rejects(later,expired);
  console.log('REFUSE queued microtask after cancel');refusals++;
  const first=prepare(one);
  assert.throws(()=>one.propose(alternate),wrong);
  refuse('invalid replacement voids ready',()=>one.deliver(first,state),expired);
  const old=prepare(one),newer=prepare(one);
  refuse('old handle after identical request',()=>one.deliver(old,state),expired);
  refuse('cloned handle',()=>one.deliver(structuredClone(newer),state),expired);
  expectMix(one,newer);
  const oldTicket=one.propose(state),current=one.propose(state);
  refuse('stale ticket',()=>one.preview(oldTicket,state),stale);
  expectMix(one,one.preview(current,state));
  const oldHandle=prepare(one);
  const delayed=Promise.resolve().then(()=>one.deliver(oldHandle,state));
  const two=channel.replaceSession();
  const queued=prepare(two);
  await assert.rejects(delayed,/replaced session/);
  console.log('REFUSE queued delivery after channel replacement');refusals++;
  refuse('old session cannot restart',()=>one.propose(state),/replaced session/);
  refuse('old handle in new session',()=>two.deliver(oldHandle,state),expired);
  one.cancel();
  expectMix(two,queued);
  const other=previewChannel().replaceSession();
  const foreignTicket=other.propose(state),own=two.propose(state);
  refuse('foreign ticket',()=>two.preview(foreignTicket,state),stale);
  const foreign=other.preview(foreignTicket,state),local=two.preview(own,state);
  refuse('foreign handle',()=>two.deliver(foreign,state),expired);
  expectMix(two,local);expectMix(other,foreign);
  const ready=prepare(two);
  const cancelDuringRead={...state,get request(){two.cancel();return request}};
  refuse('cancel during last read',()=>two.deliver(ready,cancelDuringRead),/superseded/);
  const input=Buffer.from(wav);
  const valid=two.preview(two.propose(state),state,input);
  input[500]^=1;
  await Promise.resolve();
  expectMix(two,valid);
  assert.deepEqual(read('B4-performance.mid'),midi);
  assert.deepEqual(read('in-context/guitar-kick-ab.wav'),wav);
  assert.equal(blocked,0);
  console.log('PASS',refusals,'named refusals. Latest tickets survive stale arrivals. Exact delayed mix delivered once.');
  console.log('0 approval/apply/process calls. Synthetic originals unchanged.');
}
run().catch(e=>{console.error(e);process.exitCode=1});
