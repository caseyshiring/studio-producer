'use strict';
// AP-20. Local conversation adapter. The exact AP-19 module stays strict.
// Supply fresh snapshots with the ORIGINAL request through final delivery.
// A separate answer belongs only to the question object that elicited it.
const {previewChannel}=require('./preview.cjs');
const {isDeepStrictEqual:same}=require('node:util');
const {createHash}=require('node:crypto');
const ask='Move the fourth kick later.';
const resolved='Move the fourth kick one sixteenth note later.';
const prompt='How far later should I move the fourth kick?';
const source='a589641e9a6547515477af973bddd603e8b1e788fe5b3e47304642ef7ce30cda';
const keys=['midi','request','revision','selection','session','transport'];
const reply=/^(?:one[ -]sixteenth(?: note)?|1\/16(?: note)?)(?: later)?[.!]?$/i;
function check(ok,message){if(!ok)throw Error(message)}
function snapshot(state){
  check(state && same(Object.keys(state).sort(),keys),'unsupported state');
  const {midi,request,revision,selection,session,transport}=state;
  check(Buffer.isBuffer(midi) && typeof request==='string','unsupported state');
  return {midi:Buffer.from(midi),request,revision,selection,session,transport};
}
function eligible(s){
  check(s.session==='scratch' && s.selection==='single-kick-clip' &&
    s.revision===1 && s.transport==='stopped' &&
    createHash('sha256').update(s.midi).digest('hex')===source,'unsupported question state');
}
function conversationChannel(){
  const channel=previewChannel();
  let owner;
  function replaceSession(){
    if(owner)owner.cancel();
    const engine=channel.replaceSession();
    let pending;
    function active(){check(owner===session,'replaced conversation')}
    function cancel(){pending=undefined;engine.cancel()}
    function current(slot){active();check(slot===pending,'superseded turn')}
    function offer(slot,canonical){
      const ticket=engine.propose({...slot.original,request:canonical});
      current(slot);
      const result=Object.freeze({kind:'offer',proposal:Object.freeze(structuredClone(ticket.proposal))});
      pending={original:slot.original,canonical,ticket,offer:result};
      return result;
    }
    function request(state){
      active();
      cancel(); // Even an unsupported new request retires all earlier work.
      const slot={};
      pending=slot;
      const s=snapshot(state);
      current(slot);
      slot.original=s;
      if(s.request!==ask)return offer(slot,s.request);
      eligible(s);
      slot.question=Object.freeze({kind:'question',text:prompt});
      return slot.question;
    }
    // Consume the matching step before checking state. A failed check cannot
    // later be retried by restoring old state. Foreign handles leave it intact.
    function take(key,token,state){
      active();
      const slot=pending;
      check(token && slot && slot[key]===token,'expired '+key);
      const next={original:slot.original};
      pending=next;
      const s=snapshot(state);
      current(next);
      check(same(s,slot.original),'stale conversation state');
      return {slot,next,s};
    }
    function answer(question,text,state){
      const {next}=take('question',question,state);
      check(typeof text==='string' && reply.test(text.trim()),'unsupported timing answer');
      return offer(next,resolved);
    }
    function preview(result,state){
      const {slot,next,s}=take('offer',result,state);
      check(same(result.proposal,slot.ticket.proposal),'altered offer');
      const handle=engine.preview(slot.ticket,{...s,request:slot.canonical});
      current(next);
      pending={original:s,canonical:slot.canonical,handle};
      return handle;
    }
    function deliver(handle,state){
      const {slot,next,s}=take('handle',handle,state);
      const audio=engine.deliver(handle,{...s,request:slot.canonical});
      current(next);
      pending=undefined;
      return audio;
    }
    const session=Object.freeze({request,answer,preview,deliver,cancel});
    owner=session;
    return session;
  }
  return Object.freeze({replaceSession});
}
module.exports={conversationChannel};
