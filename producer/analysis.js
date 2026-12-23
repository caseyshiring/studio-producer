// Analyze original samples per channel so out-of-phase stereo hits do not cancel.
const DrumAnalysis=(()=>{
 const round=x=>Math.round(x*1000)/1000;
 const median=a=>{const b=[...a].sort((x,y)=>x-y);return (b[(b.length-1)>>1]+b[b.length>>1])/2};
 const cache=new WeakMap();
 function inspect(audio){
  if(cache.has(audio))return cache.get(audio);
  const rate=audio.sampleRate,channels=Array.from({length:audio.numberOfChannels},(_,i)=>audio.getChannelData(i));
  const n=Math.ceil(audio.length*1000/rate),env=new Float64Array(n),low=new Float64Array(n),high=new Float64Array(n);
  const a=1-Math.exp(-2*Math.PI*150/rate),b=1-Math.exp(-2*Math.PI*2200/rate);
  let first=audio.length;
  for(const ch of channels){
   let bass=0,body=0;
   for(let i=0;i<ch.length;i++){
    const x=ch[i],j=Math.floor(i*1000/rate);
    if(x!==0&&i<first)first=i;
    bass+=a*(x-bass);body+=b*(x-body);
    env[j]+=x*x;low[j]+=bass*bass;high[j]+=(x-body)**2;
   }
  }
  let max=0;
  for(let i=0;i<n;i++){env[i]=Math.sqrt(env[i]*1000/(channels.length*rate));max=Math.max(max,env[i])}
  const noise=env.slice().sort()[Math.floor(n*.2)]||0;
  const hits=[],gate=Math.max(.0001,max*.075,noise*5);
  // A fast rise needs a quiet lead-in. Do not retrigger on the waveform's own cycles.
  let quiet=20;
  for(let i=0;i<n;i++){
   if(env[i]<gate*.55){quiet++;continue}
   if(env[i]<gate)continue;
   const ready=quiet>=12;quiet=0;
   if(!ready||i-(hits.at(-1)?.gate??-1000)<64)continue;
   let top=i;
   for(let k=i;k<Math.min(i+40,n);k++)if(env[k]>env[top])top=k;
   if(env[top]<gate*1.4)continue;
   let start=i;
   while(start>0&&i-start<10&&env[start-1]>Math.max(noise*3,env[top]*.025))start--;
   let onset=-1,peak=0,pk=0;
   const floor=Math.max(noise*5,env[top]*.055);
   for(let k=Math.floor(start*rate/1000);k<Math.min(audio.length,Math.ceil((i+40)*rate/1000));k++){
    for(const ch of channels){
     const v=Math.abs(ch[k]);
     if(v>floor&&onset<0)onset=k;
     if(v>peak){peak=v;pk=k}
    }
   }
   if(onset<0)continue;
   hits.push({gate:i,top,onset,pk,peak});
  }
  for(let i=0;i<hits.length;i++){
   const h=hits[i],end=hits[i+1]?.gate??n;
   let bass=0,crack=0,total=0,below=0,tail=null;
   for(let j=h.gate;j<end;j++){
    if(j<h.gate+80){bass+=low[j];crack+=high[j];total+=env[j]**2*channels.length*rate/1000}
    below=env[j]<env[h.top]*.1?below+1:0;
    if(below===12&&j-11>h.top&&tail===null)tail=j-11;
   }
   const rel=x=>Math.round(10*Math.log10(Math.max(x/total,1e-9)));
   Object.assign(h,{onsetMs:round(h.onset*1000/rate),peakMs:round(h.pk*1000/rate),peakDb:round(20*Math.log10(h.peak)),
    riseMs:round((h.pk-h.onset)*1000/rate),decay20Ms:tail===null?null:round(tail-h.top),
    lowDb:rel(bass),brightDb:rel(crack),slow:h.top-h.gate>26||h.peak>=.9999});
  }
  const result={hits,env,first,max,rate};cache.set(audio,result);return result;
 }
 function events(clips){
  return clips.flatMap((clip,k)=>inspect(clip.audio).hits.map(h=>({
   clip:k+1,attack:round(clip.at*1000+h.onsetMs),peak:round(clip.at*1000+h.peakMs),h,source:clip
  }))).sort((a,b)=>a.attack-b.attack);
 }
 function measure(clip,refs,scope){
  const src=events([clip]),target=events(refs),pairs=[];
  const reasons={empty:'No clear strike on one or both tracks.',missing:'Some strikes have no nearby match. Moving this clip could disturb the groove.',
   ambiguous:'More than one strike could match. Choose a more isolated take.',soft:'A slow or clipped attack makes this match uncertain.',
   drift:'The timing varies across these hits. A single move would pull some of them apart.',
   boundary:'Moving earlier would cut audio or cross another hit. Try moving the other track later.',
   close:'These hits already line up within a millisecond.'};
  let issue=!src.length||!target.length?'empty':null;
  const used=new Set();
  for(const s of src){
   const near=target.filter(r=>Math.abs(s.attack-r.attack)<=65);
   if(near.length!==1||used.has(near[0])){issue=issue||(near.length?'ambiguous':'missing');continue}
   const r=near[0];used.add(r);
   if(s.h.slow||r.h.slow)issue=issue||'soft';
   pairs.push({s,r});
  }
  function plan(key){
   const offsets=pairs.map(({s,r})=>r[key]-s[key]);
   const delta=offsets.length?round(median(offsets)):null;
   const spread=offsets.length?round(Math.max(...offsets)-Math.min(...offsets)):null;
   let reason=issue;
   if(!reason&&(spread>4||offsets.some(x=>Math.abs(x-delta)>Math.abs(x)+.1)))reason='drift';
   if(!reason&&Math.abs(delta)<=1)reason='close';
   const at=clip.at+delta/1000;
   if(!reason&&(!scope(at)||Math.abs(delta)>85))reason='boundary';
   return {shiftMs:delta,spreadMs:spread,available:!reason,reason:reason?reasons[reason]:null};
  }
  return {src,target,pairs,attack:plan('attack'),peak:plan('peak')};
 }
 return {inspect,measure,round};
})();
if(typeof module!=='undefined')module.exports=DrumAnalysis;
