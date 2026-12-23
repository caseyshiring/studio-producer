const A=require('./producer/analysis.js'),assert=require('node:assert/strict');
function sample(rate,starts,freq=75,noise=0,scale=.6,slow=false){
 const left=new Float32Array(rate*2),right=left.slice();
 let seed=4;
 for(let i=0;i<left.length;i++){
  seed=Math.imul(1664525,seed)+1013904223|0;
  left[i]=noise*seed/2147483648;
  for(const start of starts){
   const t=i/rate-start;
   if(t>=0&&t<.32)left[i]+=scale*(slow?Math.min(1,t/.1):1)*Math.cos(2*Math.PI*freq*t)*Math.exp(-t/.049);
  }
  right[i]=-left[i];
 }
 return {at:0,audio:{length:left.length,sampleRate:rate,numberOfChannels:2,getChannelData:i=>i?right:left}};
}
const pair=(s,r,scope=()=>true)=>A.measure(s,[r],scope);
let count=0;
for(const rate of [22050,44100,48000,96000]){
 const s=sample(rate,[.12,.66,1.23],65,.001);
 for(const d of [-.037,.0045,.027]){
  const r=sample(rate,[.12+d,.66+d,1.23+d],3100,.001,.35);
  const m=pair(s,r);
  assert.equal(m.pairs.length,3);
  assert(m.attack.available&&Math.abs(m.attack.shiftMs-1000*d)<.1);
  assert(m.src[0].h.lowDb>m.target[0].h.lowDb&&m.src[0].h.brightDb<m.target[0].h.brightDb);
  assert(m.src[0].h.decay20Ms>80&&m.src[0].h.decay20Ms<160);
  count++;
 }
 for(const r of [sample(rate,[]),sample(rate,[.12,.66]),sample(rate,[.14,.63,1.24]),sample(rate,[.12,.66,1.23]),sample(rate,[.14,.68,1.25],65,0,1)]){
  assert.equal(pair(s,r).attack.available,false);
 }
 const hit=sample(rate,[.12]),ref=sample(rate,[.15]);
 assert(!pair(hit,ref,()=>false).attack.available);
 assert(!A.measure(hit,[ref,ref],()=>true).attack.available);
}
console.log('PASS',count,'signed shifts across four rates with noise and opposing stereo channels. Silence, missing hits, drift, coincidence, clipping, boundary and ambiguous reference declined.');
// Same attacks but velocity-dependent snare peaks. Accept only the consistent landmark.
require('./band/source/audio.js');
function kit(sound){
 const d=new Float32Array(44100*3);
 for(const [j,time] of [.24,1.09,1.94].entries()){
  d.set(Kit.render({sound,velocity:[107,92,118][j]})[0],Math.round(44100*(time+(sound ? .024 : 0))));
 }
 return {at:0,audio:{length:d.length,sampleRate:44100,numberOfChannels:1,getChannelData:()=>d}};
}
const varying=pair(kit(0),kit(1));
assert(varying.attack.available&&!varying.peak.available);
console.log('PASS consistent attacks, inconsistent peaks',varying.attack.shiftMs,varying.peak.spreadMs);
