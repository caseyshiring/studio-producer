'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {sessionForTest}=require('./relative.cjs');
const {normalize}=require('./apple-normalize.cjs');
const {parse,render,names}=require('./replay.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,n));
const initial={session:'scratch',revision:1,transport:'stopped',selection:'single-kick-clip',
  midi:read('original.mid'),request:'Make the fourth kick as soft as the second.'};
const child=require('node:child_process'),execute=child.spawnSync;
let calls=0;
child.spawnSync=(...args)=>{calls++;return execute(...args)};
const rejected=['do not make the fourth kick as soft as the second','make the fourth kick as soft as the second and move the third',
 'make the fourth and fifth kicks as soft as the second','make the fourth kick as soft as the second or first',
 'make that kick softer','make the fourth snare as soft as the second','make the fourth kick as soft as the second?',
 'make the fourth kick less punchy','make the fourth kick as soft as the second, not the first','undo',''];
const workflow=sessionForTest();
for(const request of rejected)assert.throws(()=>workflow.propose({...initial,request}),/unsupported/);
for(const midi of [read('soft.mid'),Buffer.alloc(0),read('fourth-soft.mid')])assert.throws(()=>workflow.propose({...initial,midi}));
const overlap=Buffer.from(initial.midi);overlap[46]=0; // short gap causing overlapping sounds
assert.throws(()=>workflow.propose({...initial,midi:overlap}),/overlapping/);
const plan=workflow.propose(initial);
assert.equal(plan.target.velocity,118);assert.equal(plan.newVelocity,49);
assert.throws(()=>workflow.applyForTest(initial),/approval/);
for(const patch of [{newVelocity:30},{target:plan.reference},{reference:plan.target},{revision:2}]){
 assert.throws(()=>workflow.approveForTest({...plan,...patch}));
}
const old=workflow.approveForTest(plan);
assert.throws(()=>workflow.applyForTest(initial,{...old}),/approval/);
assert.throws(()=>workflow.propose({...initial,request:'cancel'}));
assert.throws(()=>workflow.applyForTest(initial,old));
for(const change of [{midi:read('late.mid')},{revision:2},{transport:'recording'},{session:'other'},
 {selection:'two clips'},{request:'Make the fourth kick as soft as the second kick.'}]){
 const reviewed=workflow.propose(initial);
 const ticket=workflow.approveForTest(reviewed);
 assert.throws(()=>workflow.applyForTest({...initial,...change},ticket));
 assert.throws(()=>workflow.applyForTest(initial,ticket));
}
assert.equal(calls,0);
console.log('No worker calls during planning or refusals. 11 rejected texts, 4 invalid sources, 4 altered proposals, missing/forged/superseded approval and 6 stale cases.');
function apply(state){
 const conversation=sessionForTest();
 const proposal=conversation.propose(state);
 const before=calls;
 const reviewed=JSON.parse(JSON.stringify(proposal));
 assert.equal(reviewed.target.ordinal,4);assert.equal(reviewed.reference.ordinal,2);
 assert.equal(reviewed.newVelocity,reviewed.reference.velocity);
 assert.equal(reviewed.target.velocity,parse(state.midi)[3].v);
 assert.equal(reviewed.newVelocity,parse(state.midi)[1].v);
 const permit=conversation.approveForTest(reviewed);
 assert.equal(calls,before);
 const result=conversation.applyForTest(state,permit);
 assert.equal(calls,before+1);
 assert.throws(()=>conversation.applyForTest(state,permit));
 return {result,proposal};
}
const {result,proposal}=apply(initial);
assert(result.equals(read('fourth-soft.mid')));
const adjusted=normalize(read('soft.mid'),result);
for(const [i,n] of names.entries()){
 const actual=render(adjusted,i);
 assert(actual.equals(read(n+'-soft.wav')));
 const original=read(n+'-original.wav');
 assert(original.subarray(0,44+68906*2).equals(actual.subarray(0,44+68906*2)));
 assert(original.subarray(44+(68906+20286)*2).equals(actual.subarray(44+(68906+20286)*2)));
}
console.log('AP-11 MIDI exact and all 3 AP-09 soft renders exact. Other samples unchanged.');
const variant=read('late.mid');
variant[49]=67;variant[67]=110; // independent negative control against fixed constants
const expected=Buffer.from(variant);expected[67]=67;
const alt=apply({...initial,midi:variant});
assert.deepEqual(alt.proposal.target,{ordinal:4,tick:1320,velocity:110});
assert.equal(alt.proposal.newVelocity,67);
assert(normalize(expected,alt.result).equals(expected));
assert.equal(parse(variant)[3].v,110);
assert(initial.midi.equals(read('original.mid')));
assert.equal(calls,2);
console.log('Alternate fixture: tick 1320, 110 -> 67 from hit two. Both sources preserved and each approval consumed once.');
const changed={...initial};
const last=sessionForTest();
const reviewed=last.propose(changed);
const permission=last.approveForTest(reviewed);
child.spawnSync=(...args)=>{const r=execute(...args);changed.revision++;return r};
assert.throws(()=>last.applyForTest(changed,permission),/state changed during offline edit/);
assert.throws(()=>last.applyForTest(initial,permission),/approval/);
child.spawnSync=execute;
console.log('Discarded candidate after simulated revision change during worker execution.');
if(process.argv.includes('--example'))fs.writeFileSync(path.join(__dirname,'proposal.json'),JSON.stringify(proposal,null,2)+'\n',{flag:'wx'});
