let reference=-1,match=null;
function positionOK(c,at){
 const list=tracks[selected[0]].clips,i=selected[1];
 if(at<0){
  if(!c.stem||-at*c.audio.sampleRate>DrumAnalysis.inspect(c.audio).first)return false;
 }
 return at>(list[i-1]?.at??-Infinity)&&at<(list[i+1]?.at??Infinity);
}
function describeHit(e){
 if(!e)return null;
 const {riseMs,decay20Ms,peakDb,lowDb,brightDb}=e.h;
 return {trackClip:e.clip,attackSec:fmt(e.attack/1000),peakSec:fmt(e.peak/1000),riseMs,decay20Ms,peakDb,lowDb,brightDb};
}
function insight(){
 if(!tracks?.length||loading)return;
 const c=nowClip(),hits=DrumAnalysis.inspect(c.audio).hits;
 const first=hits[0];
 const own={scope:c.stem?'entire WAV':'selected clip',strikeCount:hits.length,
  firstStrike:first?describeHit({attack:c.at*1000+first.onsetMs,peak:c.at*1000+first.peakMs,h:first,clip:selected[1]+1}):null};
 if(!match)return own;
 return {...own,fixedTrack:reference+1,referenceStrikeCount:match.target.length,pairCount:match.pairs.length,
  examples:match.pairs.slice(0,4).map(({s,r})=>({moving:describeHit({...s,clip:selected[1]+1}),fixed:describeHit(r)})),
  attack:match.attack,peak:match.peak};
}
function plotPair(pair,shift){
 const canvas=$('timingPlot');canvas.hidden=!pair;if(!pair)return;
 const W=canvas.width,H=canvas.height,g=canvas.getContext('2d'),center=pair.r.attack;
 g.clearRect(0,0,W,H);g.fillStyle='#10161a';g.fillRect(0,0,W,H);
 const span=300,scale=W/span,x=ms=>(ms-center+95)*scale;
 g.font='bold 24px -apple-system, sans-serif';
 for(const [i,e] of [pair.s,pair.r].entries()){
  const col=i?'#ffbf88':'#9df0cc',y=i?271:122;
  const {env,max}=DrumAnalysis.inspect(e.source.audio);
  const off=e.source.at*1000;
  g.fillStyle=col;g.fillText(i?'Reference':'Selected',20,y-68);
  g.fillStyle=col+'80';
  for(let ms=Math.max(0,Math.floor(center-96-off));ms<Math.min(env.length,center+205-off);ms++){
   const a=env[ms]*53/max;
   g.fillRect(x(ms+off),y-a,scale+.15,2*a);
  }
  g.fillStyle=col;
  g.fillRect(x(e.attack)-2,y-54,4,108);
  g.beginPath();g.arc(x(e.peak),y,7,0,Math.PI*2);g.fill();
  if(!i&&shift){
   const left=x(e.attack),right=x(e.attack+shift),sign=Math.sign(shift);
   g.strokeStyle='#fff';g.lineWidth=3;g.beginPath();g.moveTo(left,45);g.lineTo(right,45);
   g.lineTo(right-9*sign,37);g.moveTo(right,45);g.lineTo(right-9*sign,53);g.stroke();
  }
 }
 g.font='21px -apple-system,sans-serif';g.fillStyle='#aebdc6';
 for(const ms of [-50,0,50,100,150]){
  g.fillText(ms===0?'0':String(ms)+' ms',x(center+ms)-9,357);
 }
}
function timing(){
 const c=nowClip(),list=$('reference');
 const choices=tracks.map((t,i)=>i).filter(i=>i!==selected[0]);
 if(!choices.includes(reference))reference=choices.find(i=>/snare/i.test(tracks[i].name))??choices[0]??-1;
 list.replaceChildren(...choices.map(i=>new Option((i+1)+' · '+tracks[i].name,i)));
 list.value=reference;
 $('timing').hidden=reference<0;
 match=reference<0?null:DrumAnalysis.measure(c,tracks[reference].clips,at=>positionOK(c,at));
 if(!match)return;
 const {attack,peak,pairs}=match;
 const count=pairs.length,lead=attack.shiftMs>0?'early':'late';
 const what=c.stem?'whole WAV':'hit';
 $('matchText').textContent=attack.available?
  (count===1?'One pair':count+' pairs')+' · '+(count===1?'The selected '+what+' is ':'The selected track is typically ')+lead+'. Try moving it '+(lead==='early'?'later':'earlier')+'.':attack.reason;
 if(attack.available&&!peak.available&&peak.reason!==attack.reason)$('matchText').textContent+=' Peaks · '+peak.reason;
 $('alignAttack').disabled=!attack.available;
 $('alignPeak').disabled=!peak.available;
 $('alignPeak').title=peak.reason||'Compare the strongest early samples';
 $('scope').textContent=c.stem?'Moves this entire WAV. The reference stays put.':'Moves only the selected clip. The reference stays put.';
 plotPair(pairs[0],attack.available?attack.shiftMs:0);
 $('pairInfo').hidden=!pairs.length;
 if(count){
  const shape=e=>e.h.riseMs.toFixed(1)+' ms to peak · '+(e.h.decay20Ms===null?'decay unresolved':e.h.decay20Ms+' ms to fade 20 dB');
  const delta=p=>p.shiftMs===null?'unavailable':Math.abs(p.shiftMs).toFixed(2)+' ms '+(p.shiftMs<0?'earlier':'later');
  $('measurements').textContent='First match, selected · '+shape(pairs[0].s)+'\nReference · '+shape(pairs[0].r)+'\nAttack correction · '+delta(attack)+'\nPeak correction · '+delta(peak)+(peak.reason?' ('+peak.reason+')':'');
 }
 if(c.stem||tracks.some(t=>t.example))$('timing').open=true;
}
$('reference').onchange=()=>{reference=Number($('reference').value);draw()};
for(const key of ['attack','peak'])$('align'+key[0].toUpperCase()+key.slice(1)).onclick=()=>{
 if(loading)return;
 try{agentPlan({session,edit:{align:key},message:key==='attack'?'Listen for one clear strike instead of two edges.':'Compare the loudest early samples. The initial strikes may now land apart.'})}catch(e){refuse(e.message)}
};
$('example').onclick=()=>{
 if(before.length&&!confirm('Replace the current edits with a timing example?'))return;
 const demo=['Kick','Snare'].map((name,sound)=>{
  const data=[new Float32Array(44100*3),new Float32Array(44100*3)];
  for(const [j,time] of [.24,1.09,1.94].entries()){
   const d=Kit.render({sound,velocity:[107,92,105][j]});
   data.forEach((arr,i)=>arr.set(d[i],Math.round(44100*(time+(sound ? .024 : 0)))));
  }
  const a=new AudioBuffer({sampleRate:44100,numberOfChannels:2,length:data[0].length});
  data.forEach((v,i)=>a.copyToChannel(v,i));
  return {name,example:true,clips:[{...prepare(a,Kit.wav(data),0),stem:true}]};
 });
 install(demo,false);$('title').textContent='Kick and snare';
};
