'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name));
const midi=read('B4-performance.mid'),late=read('timing/late.mid');
const timing=read('timing/fourth-kick-timing.wav'),strength=read('in-context/guitar-kick-ab.wav');
const {session,revision,selection,transport,request}=JSON.parse(read('relative-edit/proposal.json'));
const soft={session,revision,selection,transport,request,midi};
const move={...soft,request:'Move the fourth kick one sixteenth note later.'};
const partial={...soft,request:'Move the fourth kick later.'};
let blocked=0,count=0,reads=0,plans=0;
function forbidden(){blocked++;throw Error('forbidden call')}
const child=require('node:child_process');
for(const key of ['spawn','spawnSync','exec','execSync','execFile','execFileSync','fork'])
  child[key]=forbidden;
const api=require('../relative-edit/relative.cjs'),original=api.sessionForTest;
api.sessionForTest=()=>({...original(),approveForTest:forbidden,applyForTest:forbidden});
const normalRead=fs.readFileSync;
fs.readFileSync=function(p,...args){
  if(typeof p==='string' && /\.(wav|mid)$/.test(p)) reads++;
  return normalRead.call(this,p,...args);
};
const direct=require('./preview.cjs'),create=direct.previewChannel;
direct.previewChannel=()=>{
  const channel=create();
  return {replaceSession(){
    const s=channel.replaceSession();
    return {...s,propose(state){plans++;return s.propose(state)}};
  }};
};
const {conversationChannel}=require('./clarify.cjs');
fs.readFileSync=normalRead;
direct.previewChannel=create;
function no(label,fn,re){
  assert.throws(fn,re);count++;console.log('REFUSE',label);
}
const channel=conversationChannel(),s=channel.replaceSession();
const ask=()=>s.request(partial);
const reply='One sixteenth note.';
const resolve=()=>s.answer(ask(),reply,partial);
const expire=/expired question/;
function listen(offer,state,expected,conv=s){
  assert.equal(offer.kind,'offer');
  const h=conv.preview(offer,state);
  const result=conv.deliver(h,state);
  assert.deepEqual(result.proposal,offer.proposal);
  assert(result.wav.equals(expected));
  assert.throws(()=>conv.deliver(h,state),/expired handle/);
}
async function run(){
  const q=ask();
  assert.deepEqual(q,{kind:'question',text:'How far later should I move the fourth kick?'});
  assert(Object.isFrozen(q));
  no('question as offer',()=>s.preview(q,partial),/expired offer/);
  no('question as delivery',()=>s.deliver(q,partial),/expired handle/);
  assert.equal(reads,0);assert.equal(plans,0);
  console.log(partial.request,q.text,'Zero proposals or media reads.');
  const offer=s.answer(q,reply,{...partial,midi:Buffer.from(midi)});
  assert.equal(plans,1);
  assert.equal(offer.proposal.request,move.request);
  assert.deepEqual([offer.proposal.deltaTicks,offer.proposal.newTick],[120,1320]);
  assert(!('wav' in offer));
  no('answer twice',()=>s.answer(q,reply,partial),expire);
  listen(offer,partial,timing);
  console.log(reply,'Exact AP-18 WAV, 120 ticks later, offered before handoff.');
  for(const answer of ['one sixteenth','one-sixteenth note later','1/16','1/16 note later.']){
    listen(s.answer(ask(),answer,partial),partial,timing);
  }
  for(const bad of ['yes','later','a bit','one sixteenth earlier','one sixth','one eighth note',
    '1/16 or 1/8','one sixteenth?','do not move it','one sixteenth and softer','1/16 beat',
    'one sixteenth of a second','-1/16','',null]){
    const question=ask(),n=plans;
    no('answer '+JSON.stringify(bad),()=>s.answer(question,bad,partial),/unsupported timing answer/);
    assert.equal(n,plans);
    assert.throws(()=>s.answer(question,reply,partial),expire);
  }
  for(const [k,delta] of Object.entries({
    revision:{revision:2},selection:{selection:'other'},transport:{transport:'recording'},
    session:{session:'other'},source:{midi:late},request:{request:move.request}
  })){
    const stale={...partial,...delta};
    if(k!=='request')no(k+' at intake',()=>s.request(stale),/unsupported question state/);
    const question=ask();
    no(k+' at answer',()=>s.answer(question,reply,stale),/stale conversation state/);
    assert.throws(()=>s.answer(question,reply,partial),expire);
    no(k+' at preview',()=>s.preview(resolve(),stale),/stale conversation state/);
    const h=s.preview(resolve(),partial);
    no(k+' at delivery',()=>s.deliver(h,stale),/stale conversation state/);
    assert.throws(()=>s.deliver(h,partial),/expired handle/);
  }
  const reused={...partial,midi:Buffer.from(midi)};
  const bound=s.request(reused);
  reused.midi[40]=107; // test a change to the caller's own scratch buffer in place
  no('mutated snapshot',()=>s.answer(bound,reply,reused),/stale conversation state/);
  const first=ask(),second=ask();
  no('replaced same sentence',()=>s.answer(first,reply,partial),expire);
  no('question copy',()=>s.answer(structuredClone(second),reply,partial),expire);
  listen(s.answer(second,reply,partial),partial,timing);
  const old=ask(),exact=s.request(soft);
  no('strength supersedes question',()=>s.answer(old,reply,partial),expire);
  listen(exact,soft,strength);
  const prior=ask();
  no('new unsupported request',()=>s.request({...partial,request:'Move the fourth kick earlier.'}),/unsupported request/);
  no('after unsupported request',()=>s.answer(prior,reply,partial),expire);
  const cancelled=ask();
  const delayed=Promise.resolve().then(()=>s.answer(cancelled,reply,partial));
  s.cancel();
  await assert.rejects(delayed,expire);count++;console.log('REFUSE delayed answer after cancellation');
  const prepared=resolve();s.cancel();
  no('cancelled offer',()=>s.preview(prepared,partial),/expired offer/);
  const h=s.preview(resolve(),partial);s.cancel();
  no('cancelled delivery',()=>s.deliver(h,partial),/expired handle/);
  const stale=s.preview(s.request(soft),soft);
  const next=ask();
  no('question supersedes queued mix',()=>s.deliver(stale,soft),/expired handle/);
  listen(s.answer(next,reply,partial),partial,timing);
  const changed=resolve();changed.proposal.target.tick=0;
  no('altered target',()=>s.preview(changed,partial),/altered offer/);
  const outstanding=resolve();
  const another=ask();
  no('new question supersedes offer',()=>s.preview(outstanding,partial),/expired offer/);
  listen(s.answer(another,reply,partial),partial,timing);
  const mid=ask();
  no('cancel during snapshot',()=>s.answer(mid,reply,{...partial,get request(){s.cancel();return partial.request}}),/superseded/);
  const foreign=ask(),other=channel.replaceSession(),current=other.request(partial);
  no('old session',()=>s.answer(foreign,reply,partial),/replaced conversation/);
  no('foreign question',()=>other.answer(foreign,reply,partial),expire);
  listen(other.answer(current,reply,partial),partial,timing,other);
  for(const [state,expected] of [[move,timing],[soft,strength]]){
    listen(other.request(state),state,expected,other);
    const strict=direct.previewSession();
    const ticket=strict.propose(state);
    const handle=strict.preview(ticket,state);
    assert(strict.deliver(handle,state).wav.equals(expected));
  }
  for(const request of [partial.request,reply,'1/16','Move the fourth kick a bit later.']){
    no('strict entry '+request,()=>direct.previewSession().propose({...partial,request}),/unsupported request/);
  }
  assert.equal(blocked,0);
  assert(midi.equals(read('B4-performance.mid')) && late.equals(read('timing/late.mid')));
  console.log('PASS',count,'named refusals. Both strict requests byte-exact. Zero approval/apply/process calls.');
}
run().catch(e=>{console.error(e);process.exitCode=1});

