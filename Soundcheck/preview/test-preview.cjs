'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p));
const midi=read('B4-performance.mid'),wav=read('in-context/guitar-kick-ab.wav');
const initial=Buffer.from(midi);
const {id:old,...example}=JSON.parse(read('relative-edit/proposal.json'));
const {session,revision,selection,transport,request}=example;
const state={session,revision,selection,transport,request,midi};
const child=require('node:child_process');
let blocked=0, rejected=0;
function forbidden(){blocked++;throw Error('prohibited call')}
for(const name of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])
  child[name]=forbidden;
const api=require('../relative-edit/relative.cjs'),original=api.sessionForTest;
api.sessionForTest=()=>({...original(),approveForTest:forbidden,applyForTest:forbidden});
const {previewSession}=require('./preview.cjs');
const s=previewSession();
assert.deepEqual(Object.keys(s).sort(),['cancel','deliver','preview','propose']);
function reject(label,fn,reason){
  assert.throws(fn,reason);
  rejected++;
  console.log('REFUSE',label,reason.source);
}
const expired=/expired or altered proposal/;
const t=s.propose(state);
assert.notEqual(t.proposal.id,old);
assert.deepEqual(t.proposal,{id:t.proposal.id,...example});
const handle=s.preview(JSON.parse(JSON.stringify(t)),state);
const accepted=s.deliver(handle,state);
assert.deepEqual(accepted.wav,wav);
assert.equal(crypto.createHash('sha256').update(wav).digest('hex'),t.audioSha256);
console.log('MATCH',request,'hit 4',t.proposal.target.velocity,'to',t.proposal.newVelocity,
            accepted.wav.length,'bytes',t.audioSha256);
reject('replay',()=>s.preview(t,state),expired);
for(const [name,change,why] of [
 ['stale revision',{revision:2},/no verified mix/],
 ['selection',{selection:'other'},/unsafe state/],
 ['recording',{transport:'recording'},/unsafe state/],
 ['session',{session:'other'},/unsafe state/],
 ['unsupported field',{track:2},/unsupported state/],
 ['changed wording',{request:request.slice(0,-1)+' kick.'},/no verified mix/],
 ['changed target',{request:'Make the fifth kick as soft as the second.'},/unsupported request/],
 ['negation',{request:'Do not '+request},/unsupported request/],
 ['compound',{request:request+' Move it too.'},/unsupported request/],
 ['different source',{midi:read('apple-edit/fourth-soft.mid')},/Unsupported MIDI|would not soften|no verified mix/],
 ['missing MIDI',{midi:null},/unsupported state/]
]){
  const ticket=s.propose(state);
  reject(name,()=>s.preview(ticket,{...state,...change}),why);
  assert.throws(()=>s.preview(ticket,state),expired);
  const prior=s.propose(state);
  assert.throws(()=>s.propose({...state,...change}),why);
  assert.throws(()=>s.preview(prior,state),expired);
}
for(const [name,edit] of Object.entries({
 id:t=>t.proposal.id=old, target:t=>t.proposal.target.tick++,
 reference:t=>t.proposal.reference.velocity++, result:t=>t.proposal.newVelocity++,
 hash:t=>t.proposal.sha256='',audioHash:t=>t.audioSha256='',
 metadata:t=>t.proposal.approved=true
})){
 const ticket=s.propose(state);edit(ticket);
 reject('tamper '+name,()=>s.preview(ticket,state),expired);
}
const bad=Buffer.from(wav);bad[100]^=1;
for(const [name,b] of [['kick only',read('apple-edit/before-after.wav')],['one-bit corruption',bad],
 ['truncated',wav.subarray(0,-1)],['absent',null]]){
 const ticket=s.propose(state);
 reject(name,()=>s.preview(ticket,state,b),/wrong audio|missing audio/);
 assert.throws(()=>s.preview(ticket,state),expired);
}
const prior=s.propose(state);s.propose(state);
reject('superseded',()=>s.preview(prior,state),expired);
const cancelled=s.propose(state);s.cancel();
reject('cancelled',()=>s.preview(cancelled,state),expired);
const other=previewSession();other.propose(state);
reject('cross-session',()=>other.preview(s.propose(state),state),expired);
assert.deepEqual(midi,initial);
assert.deepEqual(read('B4-performance.mid'),initial);
assert.deepEqual(read('in-context/guitar-kick-ab.wav'),wav);
assert.equal(blocked,0);
console.log('PASS',rejected,'named refusals, 0 approval/apply/process calls, source and audio intact');

