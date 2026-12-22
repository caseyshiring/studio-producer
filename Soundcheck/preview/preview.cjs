'use strict';
// AP-19. One original performance, two distinct verified comparisons.
// All inputs are ordinary local data. No caller-supplied paths or output writes.
const {sessionForTest}=require('../relative-edit/relative.cjs');
const {parse}=require('../replay.cjs');
const {randomUUID,createHash}=require('node:crypto');
const {isDeepStrictEqual:same}=require('node:util');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const hash=data=>createHash('sha256').update(data).digest('hex');
const later='Move the fourth kick one sixteenth note later.';
const timingMix={
  path:'../timing/fourth-kick-timing.wav',
  sha256:'14c4070b4673e3d56f6d63bb9086b119de39138cfcfe5b5d09239d06afa62bc7'
};
const softerMix={
  path:'../in-context/guitar-kick-ab.wav',
  sha256:'de2c14d9d46520ae477c9d5ddad64866ed62d57b427b04825629a4cfaa3c6b8e'
};
const lateHash='f4f3bf6586635fa633a3e2320ba47fed481d1e32759c9bcd7408871160a4d6d5';
const expected={
  request:'Make the fourth kick as soft as the second.',
  session:'scratch',revision:1,selection:'single-kick-clip',transport:'stopped',
  sha256:'a589641e9a6547515477af973bddd603e8b1e788fe5b3e47304642ef7ce30cda',
  action:'match MIDI velocity on a new copy',channel:10,pitch:36,ppq:480,
  target:{ordinal:4,tick:1200,velocity:118},
  reference:{ordinal:2,tick:360,velocity:49},newVelocity:49
};
function check(value,message){if(!value)throw Error(message)}
// Both MIDI files are read-only. The proposed result is an archived performance,
// never a substitute for the original source. parse verifies the fixed format,
// tempo, channel, gates, pitch, event count and non-overlap for both files.
function timingProposal(state){
  const {session,revision,selection,transport,request,midi}=state;
  check(session===expected.session && selection===expected.selection &&
    transport===expected.transport && revision===expected.revision,'unsafe timing state');
  const sha256=hash(midi);
  check(sha256===expected.sha256,'wrong timing source');
  const result=readFileSync(join(__dirname,'../timing/late.mid'));
  const resultSha256=hash(result);
  check(resultSha256===lateHash,'wrong timing result');
  const before=parse(midi),after=parse(result);
  const ppq=midi.readUInt16BE(12),deltaTicks=ppq/4;
  const from=before[3],to=after[3];
  check(ppq===expected.ppq && to.tick-from.tick===deltaTicks && to.start>from.start &&
    from.v===to.v && before.every((note,i)=>i===3 || same(note,after[i])),
    'not a single sixteenth-note delay');
  return {
    id:randomUUID(),request,session,revision,selection,transport,sha256,resultSha256,
    action:'preview one sixteenth note later',channel:10,pitch:36,ppq,deltaTicks,
    target:{ordinal:4,tick:from.tick,velocity:from.v}, newTick:to.tick,
    beforeFrame:from.start,afterFrame:to.start
  };
}
function verified(state){
  check(state && Buffer.isBuffer(state.midi) &&
    same(Object.keys(state).sort(),['midi','request','revision','selection','session','transport']),
    'unsupported state');
  const snapshot={...state,midi:Buffer.from(state.midi)};
  if(snapshot.request===later) return timingProposal(snapshot);
  const {id,...fields}=sessionForTest().propose(snapshot);
  check(same(fields,expected),'no verified mix for this request, source or state');
  return {id,...fields};
}
// One channel owns a destination. Its old session cannot deliver to a new one.
// A standalone previewSession() has a private independent destination.
function previewChannel(){
  let owner;
  function replaceSession(){
    if(owner) owner.cancel();
    let pending,ready,generation;
    function cancel(){generation={};pending=ready=undefined}
    function unchanged(stamp){active();check(generation===stamp,'superseded request')}
    function active(){check(owner===session,'replaced session')}
    function propose(state){
      active();
      cancel(); // Also invalidates queued audio when the new request is refused.
      const stamp=generation;
      const proposal=verified(state);
      unchanged(stamp);
      const mix=proposal.request===later?timingMix:softerMix;
      pending={proposal,audioSha256:mix.sha256};
      return structuredClone(pending);
    }
    function preview(ticket,current,audio){
      active();
      const saved=pending,stamp=generation;
      // A late or unrelated attempt must not evict the current proposal.
      check(saved && ticket?.proposal?.id===saved.proposal.id,'expired or altered proposal');
      unchanged(stamp);
      pending=undefined;
      check(same(ticket,saved),'expired or altered proposal');
      const fresh=verified(current);
      check(same({...fresh,id:saved.proposal.id},saved.proposal),'stale proposal');
      const mix=fresh.request===later?timingMix:softerMix;
      check(mix.sha256===saved.audioSha256,'mismatched mix');
      const source=audio===undefined ? readFileSync(join(__dirname,mix.path)) : audio;
      check(Buffer.isBuffer(source),'missing audio');
      const wav=Buffer.from(source);
      check(hash(wav)===saved.audioSha256,'wrong audio');
      // Only a local opaque identity travels across the delay, never the bytes.
      const handle=Object.freeze(Object.create(null));
      unchanged(stamp);
      ready={handle,saved,wav};
      return handle;
    }
    // Call synchronously at the last point of use with a fresh state snapshot.
    // After this handoff the caller owns the bytes and cannot be revoked.
    function deliver(handle,current){
      active();
      const slot=ready,stamp=generation;
      check(slot && slot.handle===handle,'expired delivery');
      ready=undefined;
      const {saved,wav}=slot;
      const fresh=verified(current);
      check(same({...fresh,id:saved.proposal.id},saved.proposal),'stale proposal');
      check(hash(wav)===saved.audioSha256,'wrong audio');
      unchanged(stamp);
      return {...structuredClone(saved),wav};
    }
    const session=Object.freeze({propose,preview,deliver,cancel});
    owner=session;
    return session;
  }
  return Object.freeze({replaceSession});
}
function previewSession(){return previewChannel().replaceSession()}
module.exports={previewSession,previewChannel};


