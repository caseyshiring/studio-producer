'use strict';
const $=id=>document.getElementById(id);
let tempo=96;
const colors=['#95dfbc','#f6b178','#aab6fd','#dfaeed','#9cdbe5','#ffc3c0'];
const demoHits=/*DEMO*/[];
let tracks,selected,before=[],pending,session,voices=[],ctx,timer,generation=0,importId=0,loading=false,previewed=false;
const fmt=x=>Number(x.toFixed(5)),db=x=>x>0?(20*Math.log10(x)).toFixed(1):'silent';
const nowClip=()=>tracks[selected[0]].clips[selected[1]];
const headroom=()=>.75/tracks.length;
const duration=()=>Math.max(...tracks.flatMap(t=>t.clips.map(c=>c.at+c.audio.duration)));
function stop(){
 generation++;clearTimeout(timer);
 for(const v of voices){v.onended=null;try{v.stop()}catch{}}
 voices=[];$('play').classList.remove('active');$('compare').classList.remove('active');
 $('status').textContent='Stopped. Select a clip to work on it.';
}
let heardEcho=null;
function rememberEcho(clip,patch){
 heardEcho={clip,patch};
 $('lessEcho').hidden=false;
}
function clear(){
 heardEcho=null;$('lessEcho').hidden=true;
 stop();$('clarify').hidden=true;pending=null;previewed=false;session=crypto.randomUUID().slice(0,12);
 $('code').value='';$('notice').textContent=$('feedback').textContent=$('plan').textContent='';
 $('brief').value='';$('brief').hidden=true;
 $('compare').disabled=$('keep').disabled=$('cancel').disabled=true;
 $('export').disabled=loading;
 if(bridge)queueMicrotask(shareSelection);
}
function prepare(audio,bytes,at){
 let peak=0,sum=0;
 const wave=Array(150).fill(0);
 for(let i=0;i<audio.numberOfChannels;i++){
  const data=audio.getChannelData(i);
  for(let j=0;j<data.length;j++){
   const v=Math.abs(data[j]),bin=Math.floor(150*j/data.length);
   peak=Math.max(v,peak);sum+=v*v;wave[bin]=Math.max(wave[bin],v);
  }
 }
 return {audio,bytes,at,gain:0,wave,peak,rms:Math.sqrt(sum/(audio.length*audio.numberOfChannels))};
}
function loadDemo(){
 const channels=Kit.names.slice(0,4).map(name=>({name,clips:[]}));
 for(const hit of demoHits){
  const data=Kit.render(hit),audio=new AudioBuffer({length:data[0].length,numberOfChannels:2,sampleRate:44100});
  data.forEach((c,i)=>audio.copyToChannel(c,i));
  const clip=prepare(audio,Kit.wav(data),hit.beat*60/96);
  if(hit.sound===0||hit.sound===1){
   clip.sound=hit.sound;clip.velocity=hit.velocity;
   clip.shape=hit.sound===1?'dry':'original';clip.referenceRms=clip.rms;
  }
  channels[hit.pad].clips.push(clip);
 }
 install(channels,true);
}
function install(ch,demo,bpm=96){
 tempo=bpm;reference=-1;$('timing').open=false;
 $('tip').hidden=!demo;
 importId++;tracks=ch;before=[];selected=[0,demo?3:0];loading=false;
 $('title').textContent=demo?'The soundcheck':'Studio takes';$('log').replaceChildren();
 $('prompt').value=demo?'Can you soften this kick without losing the low end?':'Can you tighten this against the reference without changing the sound?';
 draw();
}
function draw(){
 audition=null;clear();const root=$('tracks'),span=duration();root.replaceChildren();
 $('count').textContent=tracks.length+' tracks  /  '+tracks.reduce((n,t)=>n+t.clips.length,0)+' clips';
 $('length').textContent=span.toFixed(2)+' seconds';
 $('undo').disabled=!before.length;
 tracks.forEach(({name,clips},i)=>{
  const row=document.createElement('div'),label=document.createElement('div'),lane=document.createElement('div');
  row.className='track';label.className='name';label.title=label.textContent=name;lane.className='lane';
  row.append(label,lane);root.append(row);
  clips.forEach((c,j)=>{
   const b=document.createElement('button'),can=document.createElement('canvas');
   b.className='clip';b.style.setProperty('--t',colors[i%colors.length]);
   b.title=name+' · Clip '+(j+1)+' at '+fmt(c.at)+' s';b.setAttribute('aria-label',b.title);
   b.setAttribute('aria-pressed',String(selected[0]===i&&selected[1]===j));
   b.style.left=(100*Math.max(0,c.at)/span)+'%';
   const w=Math.min(c.audio.duration,(clips[j+1]?.at??span)-c.at)+Math.min(0,c.at);
   b.style.width='max(5px, calc('+(100*w/span)+'% - 2px))';
   b.onclick=()=>{if(!loading){selected=[i,j];draw()}};
   can.width=300;can.height=64;
   const g=can.getContext('2d');g.fillStyle='#172428';
   c.wave.forEach((v,k)=>{if(c.at<0)k=150*(k*c.audio.duration/150+c.at)/(c.audio.duration+c.at);const h=1+27*v/Math.max(.00001,c.peak)*10**(c.gain/20);g.fillRect(2*k,32-h,1,2*h)});
   b.append(can);lane.append(b);
  });
 });
 const c=nowClip();
 $('tonePanel').hidden=!c.velocity;
 $('pick').hidden=!tracks[selected[0]].imported;
 $('pick').replaceChildren(...tracks[selected[0]].clips.map((item,index)=>new Option('Hit '+(index+1)+' · '+(item.instrument||'Audio')+' · '+fmt(item.at)+' s',index)));
 $('pick').value=selected[1];
 if(c.velocity){
  const choice=qualities[c.sound];
  $('flatter').textContent=choice.request;
  $('quality').textContent=choice.question;
  $('contrast').textContent=choice.description;
  $('steady').textContent=shapeNames[choice.first];
  $('gentle').textContent=shapeNames[choice.second];
 }
 timing();updateRequest();
 $('focus').textContent='Track '+(selected[0]+1)+' · '+tracks[selected[0]].name+' · Clip '+(selected[1]+1);
 $('stats').textContent=(c.at<0?'Silent lead skipped '+fmt(-c.at):'Start '+fmt(c.at))+' s   /   Gain '+c.gain+' dB   /   Source peak '+db(c.peak)+' dBFS';
 if(c.velocity)$('stats').textContent+=' / Strike '+c.velocity+' / '+shapeNames[c.shape]+(Number.isFinite(c.wet)?' '+c.wet+'%':'');
 $('status').textContent='Ready. Try a change or play the whole take.';
}
function change(op,d){
 clear();
 if(loading)return;
 const c=nowClip(),i=selected[1],clips=tracks[selected[0]].clips;
 if(!Number.isInteger(d)||!d||!['MOVE','ITEM'].includes(op))return refuse('Use a whole, nonzero change.');
 const move=op==='MOVE',next=move?fmt(c.at+d/1000):c.gain+d;
 if(move&&(Math.abs(d)>250||!positionOK(c,next)))return refuse('Keep the clip after zero or at zero, in order and within 250 ms.');
 if(!move&&(Math.abs(d)>6||next>0||next< -60))return refuse('Use a change within 6 dB, ending between −60 and 0 dB.');
 const text=move?fmt(c.at)+' s to '+next+' s. Gain unchanged.':c.gain+' dB to '+next+' dB. Timing unchanged.';
 pending={clip:c,patch:{[move?'at':'gain']:next},text};$('plan').textContent=text;
 $('compare').disabled=$('cancel').disabled=false;$('export').disabled=true;
 $('status').textContent='Preview ready. Your take is unchanged.';
}
const shapeNames={original:'Original kick',steady:'Steadier pitch',soft:'Softer attack',dry:'Dry snare',room:'Short room',echo:'Distinct echo',quietEcho:'Quieter echo'};
const qualities=[
 {request:'Make this kick flatter',question:'What do you mean by “flatter”?',first:'steady',second:'soft',
  description:'Compare each with your current kick. Timing, strike and gain stay the same.'},
 {request:'Give this snare some space',question:'Do you want a short room or a distinct echo?',first:'room',second:'echo',
  description:'A room adds early reflections. Echo repeats the hit every 192 ms. The original strike stays in place.'}
];
function localSound(){
 const phrase=$('prompt').value.trim().toLowerCase().replace(/[.!?]$/,'').replace(/\s+/g,' ');
 if(phrase==='less of that echo')return 'lessEcho';
 if(/^(?:make (?:this|the) kick flatter|flatter kick)$/.test(phrase))return 0;
 if(/^give (?:this|the) snare some space$/.test(phrase))return 1;
}
function updateRequest(){
 $('copy').textContent=localSound()===undefined?'Copy AI brief':'Ask locally';
}
function askTone(){
 clear();
 const c=nowClip();
 if(!c.velocity||loading)return;
 const choice=qualities[c.sound];
 $('clarify').hidden=false;
 $('steady').disabled=c.shape===choice.first;
 $('gentle').disabled=c.shape===choice.second;
 $('cancel').disabled=false;
 $('status').textContent='Choose a quality to hear it in the whole take.';
}
function proposeTone(which){
 const c=nowClip();
 if(loading||!c.velocity||$('clarify').hidden)return;
 const shape=qualities[c.sound][which];
 if(c.shape===shape)return;
 askTone();
 let patch;
 try{patch=renderTone(c,shape,100)}catch(e){return refuse(e.message)}
 const text=shapeNames[shape]+' · Strike '+c.velocity+' at '+fmt(c.at)+' s.';
 pending={clip:c,patch,text};
 $('plan').textContent=text;
 $('compare').disabled=$('cancel').disabled=false;$('export').disabled=true;
 $('status').textContent='A is the current take. B changes only this '+(c.sound===1?'snare.':'kick.');
}
$('flatter').onclick=askTone;
$('steady').onclick=()=>proposeTone('first');
$('gentle').onclick=()=>proposeTone('second');
function lessEcho(){
 const heard=heardEcho;
 clear();
 if(loading||!heard||heard.clip!==nowClip()||heard.clip.sound!==1)
  return refuse('Listen to Distinct echo on this snare first. No change.');
 const clip=heard.clip,reference=heard.patch;
 const wet=(reference.wet??100)*.5;
 const patch=renderTone(clip,'echo',wet);
 patch.shape='quietEcho';
 const text='Echo return −6 dB · Four repeats, 192 ms apart. Dry snare unchanged.';
 pending={clip,patch,reference,text};
 $('plan').textContent=text;
 $('compare').disabled=$('cancel').disabled=false;$('export').disabled=true;
 $('status').textContent='A plays the echo you heard. B halves the return amplitude.';
}
$('lessEcho').onclick=lessEcho;
function refuse(msg){$('notice').textContent=msg}
async function play(ab){
 if(loading||ab&&!pending)return;
 stop();const id=generation;
 try{
  ctx??=new AudioContext();await ctx.resume();if(id!==generation)return;
  const proposed=ab?{...pending.clip,...pending.patch}:null;
  const reference=ab?pending.reference:null;
  const span=Math.max(duration(),proposed?proposed.at+proposed.audio.duration:0);
  const gap=span+.35,base=ctx.currentTime+.1;
  const master=ctx.createGain();master.gain.value=headroom();master.connect(ctx.destination);
  for(let pass=0;pass<=(ab?1:0);pass++)for(const track of tracks)for(const c of track.clips){
   const src=ctx.createBufferSource(),gain=ctx.createGain();
   const p=ab&&c===pending.clip?(pass?proposed:reference??c):c;
   src.buffer=p.audio;gain.gain.value=10**(p.gain/20);src.connect(gain).connect(master);voices.push(src);
   src.start(base+gap*pass+Math.max(0,p.at),Math.max(0,-p.at));
  }
  $(ab?'compare':'play').classList.add('active');
  function update(){
   if(id!==generation)return;
   const sec=ctx.currentTime-base;
   if(sec>=span+(ab?gap:0)){
    stop();
    if(ab){
     previewed=true;$('keep').disabled=false;
     $('status').textContent='Comparison finished. Keep or discard the edit.';
     audition={clip:pending.clip,description:pending.text};
     if(pending.patch.shape==='echo'&&pending.patch.gain===pending.clip.gain&&pending.patch.at===pending.clip.at)rememberEcho(pending.clip,pending.patch);
     if(bridge)shareSelection();
    }
    return;
   }
   $('status').textContent=(reference?(sec>=gap?'B · Quieter echo':'A · Full echo'):(sec>=gap?'B · Proposed':'A · Current'))+'   '+Math.max(0,sec%gap).toFixed(1)+' s';
   timer=setTimeout(update,60);
  }update();
 }catch(e){stop();refuse('Audio playback was unavailable. Try Chrome on your Mac.')}
}
$('play').onclick=()=>play(false);$('stop').onclick=stop;$('compare').onclick=()=>play(true);
$('late').onclick=()=>change('MOVE',35);$('soft').onclick=()=>change('ITEM',-3);
$('cancel').onclick=()=>{audition=null;clear();$('status').textContent='Discarded. Nothing changed.'};
$('keep').onclick=()=>{
 if(!pending||!previewed||pending.clip!==nowClip())return;
 const {clip,patch,text}=pending;before.push({clip,old:{wet:undefined,...clip},selected});
 Object.assign(clip,patch);
 const li=document.createElement('li');li.textContent=$('focus').textContent+'   '+text;$('log').prepend(li);
 draw();
 if(patch.shape==='echo')rememberEcho(clip,patch);
 $('status').textContent='Kept in this tab. Save a project before closing.';
};
$('undo').onclick=()=>{
 if(!before.length||loading)return;
 const x=before.pop();selected=x.selected;Object.assign(x.clip,x.old);$('log').firstChild.remove();draw();$('status').textContent='Last kept edit restored to its previous value.';
};
$('demo').onclick=()=>{if(!before.length||confirm('Replace the kept edits with the demo?'))loadDemo()};
$('prompt').oninput=()=>{
 const previous=heardEcho;
 clear();
 if(previous)rememberEcho(previous.clip,previous.patch);
 updateRequest();
};
$('code').oninput=()=>{if(pending){let v=$('code').value;clear();$('code').value=v}};
$('copy').onclick=async()=>{
 if(loading)return;
 const requested=localSound();
 if(requested==='lessEcho')return lessEcho();
 if(requested!==undefined){
  clear();
  if(requested!==nowClip().sound)return refuse('Select a dry kit '+(requested?'snare':'kick')+' first. No change.');
  askTone();$('quality').scrollIntoView({block:'nearest'});return;
 }
 clear();const c=nowClip(),id=session;
 const text=brief();
 $('brief').value=text;$('brief').hidden=false;
 try{await navigator.clipboard.writeText(text);if(id===session)refuse('Brief copied. Paste into your AI chat.')}catch{if(id===session){$('brief').select();refuse('Press Command-C to copy the selected brief.')}}
};
$('preview').onclick=()=>{
 const raw=$('code').value.trim();
 if(raw.startsWith('{')){
  try{agentPlan(JSON.parse(raw))}catch(e){refuse(e instanceof SyntaxError?'Paste the JSON reply without formatting.':e.message)}
  return;
 }
 const m=/^([a-f0-9-]{12}) (MOVE|ITEM) ([+-]?\d{1,3})$/.exec($('code').value.trim());
 if(!m||m[1]!==session){clear();return refuse('That reply does not match. Copy a fresh brief for this clip.')}
 change(m[2],Number(m[3]));
};
$('export').onclick=()=>{
 if(pending||loading)return;
 const lines=['<REAPER_PROJECT 0.1 "7.0" 0','  TEMPO '+tempo+' 4 4','  ITEMMIX 1'],files=[];
 tracks.forEach(({clips,pad},i)=>{
  lines.push('  <TRACK','    NAME "'+(pad===undefined?'Track '+(i+1):'Pad '+(pad+1))+'"','    VOLPAN '+headroom()+' 0 -1 -1 1','    MAINSEND 1 0');
  clips.forEach((c,j)=>{
   const path='Audio/Track-'+(i+1)+'-Clip-'+(j+1)+'.wav';
   files.push([path,c.bytes]);
   lines.push('    <ITEM','      POSITION '+Math.max(0,c.at),'      LENGTH '+(c.audio.duration+Math.min(0,c.at)),...(c.at<0?['      SOFFS '+(-c.at)]:[]),'      LOOP 0','      MIXFLAG 1','      FADEIN 1 0 0','      FADEOUT 1 0 0','      VOLPAN '+10**(c.gain/20)+' 0 1 -1','      <SOURCE WAVE','        FILE "'+path+'"','      >','    >');
  });
  lines.push('  >');
 });
 files.push(['Review.RPP',new TextEncoder().encode(lines.concat('>','').join('\r\n'))]);
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([zip(files)],{type:'application/zip'}));a.download='Studio Review.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 $('feedback').textContent='Unzip and open Review.RPP. Keep Audio beside it. Track faders include preview trim. Start at low volume.';
};
$('load').onclick=()=>$('files').click();
$('files').onchange=async()=>{
 const files=[...$('files').files];$('files').value='';
 if(!files.length||before.length&&!confirm('Replace the kept edits with these tracks?'))return;
 const ticket=++importId;loading=true;clear();$('status').textContent='Opening local audio…';
 try{
  if(files.length>6||files.reduce((s,f)=>s+f.size,0)>48000000)throw Error();
  const ch=[];
  for(const f of files){
   const bytes=new Uint8Array(await f.arrayBuffer()),v=new DataView(bytes.buffer);
   const tag=i=>String.fromCharCode(...bytes.slice(i,i+4));
   if(tag(0)!=='RIFF'||tag(8)!=='WAVE'||tag(12)!=='fmt '||v.getUint16(20,true)!==1||![1,2].includes(v.getUint16(22,true))||![16,24].includes(v.getUint16(34,true)))throw Error();
   const rate=v.getUint32(24,true);
   if(rate<22050||rate>96000)throw Error();
   const audio=await new OfflineAudioContext(2,1,rate).decodeAudioData(bytes.buffer.slice(0));
   if(audio.duration>60||!audio.length||audio.numberOfChannels>2)throw Error();
   if(ticket!==importId)return;
   ch.push({name:f.name.replace(/\.wav$/i,'').slice(0,80),clips:[{...prepare(audio,bytes,0),stem:true}]});
  }
  if(ticket===importId)install(ch,false);
 }catch{if(ticket===importId){loading=false;draw();refuse('Choose 1–6 standard PCM WAV files, 16 or 24 bit, 22.05–96 kHz, up to 60 seconds each and 48 MB total.')}}
};

$('pick').onchange=()=>{if(!loading){selected=[selected[0],Number($('pick').value)];draw()}};
$('take').onclick=()=>$('takeFile').click();
$('takeFile').onchange=async()=>{
 const file=$('takeFile').files[0];$('takeFile').value='';
 if(!file||before.length&&!confirm('Replace your kept edits with this take?'))return;
 const ticket=++importId;loading=true;clear();
 let message='Choose a Take Room JSON saved with Save take. Your previous tracks are still here.';
 try{
  if(file.size>4000000)throw Error();
  const take=validate(JSON.parse(await file.text()));
  if(ticket!==importId)return;
  if(!take.hits.length){message='This take has no hits. Save a recorded take in Take Room first.';throw Error()}
  const groups=new Map();let size=0;
  for(const h of take.hits.sort((a,b)=>a.beat-b.beat)){
   const data=Kit.render(h),bytes=Kit.wav(data);
   size+=bytes.length;
   if(size>96000000){message='That take exceeds 96 MB of rendered audio. Use Take Room to export it directly to REAPER.';throw Error()}
   const audio=new AudioBuffer({length:data[0].length,numberOfChannels:2,sampleRate:44100});
   data.forEach((samples,j)=>audio.copyToChannel(samples,j));
   const clip=prepare(audio,bytes,h.beat*60/take.bpm);
   clip.instrument=Kit.names[h.sound];
   if(h.sound<=1&&h.fx==='dry'&&h.volume>0){
    Object.assign(clip,{velocity:h.velocity,sound:h.sound,volume:h.volume,pan:h.pan,
     shape:h.sound===0?'original':'dry',referenceRms:clip.rms});
   }
   if(!groups.has(h.pad))groups.set(h.pad,{name:'Pad '+(h.pad+1),pad:h.pad,imported:true,clips:[]});
   groups.get(h.pad).clips.push(clip);
  }
  install([...groups.values()].sort((a,b)=>a.pad-b.pad),false,take.bpm);
  $('title').textContent='Take Room · '+take.bpm+' BPM';
  $('status').textContent='Loaded '+take.hits.length+' hits. Select a pad clip to try a change.';
 }catch{
  if(ticket===importId){loading=false;draw();refuse(message);$('status').textContent=message}
 }
};
/*CHAT*/
window.addEventListener('pagehide',()=>{stop();if(bridge)unLink('Disconnected.')});loadDemo();
