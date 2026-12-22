'use strict';
// AP-18, offline, synthetic AP-09 source pair only. No session or text binding.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const [root,scratch]=process.argv.slice(2).map(x=>path.resolve(x));
const {parse,render,wave}=require(path.join(root,'replay.cjs'));
const synth=require(path.join(root,'kick.js'));
const read=name=>fs.readFileSync(path.join(scratch,name));
const rate=44100,frames=5*rate;
const dry=read('dry.pcm');
assert.equal(dry.length,frames);
function load(name){
  const midi=read(name+'.mid'),audio=render(midi,0);
  assert(audio.equals(read(name+'.wav')),'synth must reproduce archived audio');
  return {hits:parse(midi),kick:audio.subarray(44)};
}
const a=load('original'),b=load('late');
const changed=a.hits.flatMap((hit,i)=>hit.tick===b.hits[i].tick?[]:[i]);
assert.deepEqual(changed,[3]);
const index=changed[0],old=a.hits[index],late=b.hits[index];
assert.deepEqual(a.hits.map(h=>h.v),b.hits.map(h=>h.v));
assert.equal(late.tick-old.tick,120);
const span=synth(0,old.v,rate).length;
const windows=[old,late].map(({start})=>[start,start+span]);
const inside=i=>windows.some(([lo,hi])=>lo<=i&&i<hi);
const slice=(take,h)=>take.kick.subarray(2*h.start,2*(h.start+span));
a.hits.forEach((hit,i)=>assert(slice(a,hit).equals(slice(b,b.hits[i])),'different strike '+i));
console.log('Both AP-09 renders exact. All 8 strike waveforms identical at decoded offsets.');
console.log('Moved hit',index+1,old,'to',late,'frames later',late.start-old.start);
console.log('Half-open windows',windows,'from synth length',span);
function scale(x){ // Match AP-15 ties-to-even rounding
  const v=x*0.75,n=Math.floor(v);
  return v-n===0.5 && n%2===0 ? n : Math.round(v);
}
function mix({kick}){
  const out=Buffer.alloc(2*frames);
  for(let i=0;i<frames;i++){
    const v=scale(kick.readInt16LE(i*2))+dry.readInt16LE(i*2%dry.length);
    out.writeInt16LE(v,2*i);
  }
  return out;
}
function verify(x,y){
  assert.equal(x.length,frames*2);
  assert.equal(y.length,frames*2);
  let differences=0;
  for(let i=0;i<frames;i++){
    const p=2*i;
    const diff=y.readInt16LE(p)-x.readInt16LE(p);
    if(diff){
      assert(inside(i),'outside union');
      differences++;
    }
    assert.equal(diff,scale(b.kick.readInt16LE(p))-scale(a.kick.readInt16LE(p)),'wrong delta');
    assert.equal(x.readInt16LE(p)-scale(a.kick.readInt16LE(p)),dry.readInt16LE(p%dry.length),'guitar mismatch');
  }
  assert(differences>0);
  return differences;
}
const first=mix(a),second=mix(b);
console.log('Differences matching the expected kick delta:',verify(first,second));
for(const i of [old.start-1,old.start+1,late.start+1,late.start+span-1,late.start+span]){
  const bad=Buffer.from(second);
  bad[2*i]^=1;
  assert.throws(()=>verify(first,bad),inside(i)?/wrong delta/:/outside union/);
  console.log('Rejected one-bit change at frame',i,inside(i)?'inside':'outside');
}
const both=Buffer.concat([first,second]);
const filename='fourth-kick-timing.wav';
fs.writeFileSync(path.join(scratch,filename),wave(both),{flag:'wx'});
assert(read(filename).subarray(44).equals(both));
