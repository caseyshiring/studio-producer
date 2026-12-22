'use strict';
// Synthetic, single-clip test contract. Planning never invokes a writer or host.
const {parse}=require('./replay.cjs');
const {createHash,randomUUID}=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const digest=b=>createHash('sha256').update(b).digest('hex');
function check(ok,msg){if(!ok)throw Error(msg)}
function describe({request,midi,session,revision,selection,transport}){
 check(typeof request==='string'&&/^make the fourth kick as soft as the second(?: kick)?[.!]?$/i.test(request.trim().replace(/\s+/g,' ')),'unsupported request');
 check(session==='scratch'&&selection==='single-kick-clip'&&transport==='stopped'&&Number.isSafeInteger(revision)&&revision>=0,'unsafe state');
 const hits=parse(midi); // verifies explicit one-track kick events and no overlaps
 const note=i=>({ordinal:i+1,tick:hits[i].tick,velocity:hits[i].v});
 const target=note(3),reference=note(1);
 check(reference.velocity<target.velocity,'would not soften');
 return {request,session,revision,selection,transport,sha256:digest(midi),
   action:'match MIDI velocity on a new copy',channel:10,pitch:36,ppq:480,
   target,reference,newVelocity:reference.velocity};
}
// Each object represents one test conversation. A superseding request (even a
// rejected one) voids past proposals. A receipt isn't real user authorization.
function sessionForTest(){
 let pending,receipt;
 function cancel(){pending=receipt=undefined}
 function propose(state){
   cancel();
   pending={id:randomUUID(),...describe(state)};
   return structuredClone(pending);
 }
 function approveForTest(reviewed){
   check(pending&&same(reviewed,pending)&&!receipt,'not the pending proposal');
   receipt=Object.freeze({proposalId:pending.id});
   return receipt;
 }
 function applyForTest(state,provided){
   check(pending&&receipt&&provided===receipt,'separate approval required');
   const plan=pending;
   cancel(); // consume even if freshness validation fails
   check(same({id:plan.id,...describe(state)},plan),'stale request, source or state');
   const expected=Buffer.from(state.midi);
   // Rewalk the validated event boundaries. No absolute target byte offset.
   let cursor=37;
   for(let i=1;i<=plan.target.ordinal;i++){
     while(expected[cursor++]&128){}
     if(i===plan.target.ordinal)expected[cursor+2]=plan.newVelocity;
     cursor+=7;
   }
   const intended=parse(state.midi).map((e,i)=>i+1===plan.target.ordinal?{...e,v:plan.newVelocity}:e);
   check(same(parse(expected),intended),'unapproved change');
   // Independent expected bytes are a check, never the returned edit.
   const worker=require('node:path').join(__dirname,'relative-worker');
   const result=require('node:child_process').spawnSync(worker,
     [plan.sha256,plan.target.tick,plan.target.velocity,plan.newVelocity].map(String),
     {input:state.midi,timeout:5000,maxBuffer:4096});
   check(result.status===0,'offline edit failed');
   require('./apple-normalize.cjs').normalize(expected,result.stdout);
   check(same({id:plan.id,...describe(state)},plan),'state changed during offline edit');
   return result.stdout;
 }
 return {propose,approveForTest,applyForTest,cancel};
}
module.exports={sessionForTest};
