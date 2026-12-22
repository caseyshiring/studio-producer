'use strict';
const $=id=>document.getElementById(id),keys='zxcvasdfqwer1234',colors=['#ffb078','#9decc7','#9eb5ff','#e2aaff'];
const storeKey='takeRoom.session.1',fxs=['dry','room','drive','echo','lofi'];
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const statusLine=(msg,warn=false)=>{$('status').textContent=msg;$('status').className=warn?'warn':''};
const id=()=>crypto.randomUUID();
const note=(pad,beat,velocity=100)=>({id:id(),pad,sound:pad,beat,velocity,volume:1,pan:0,fx:'dry'});
const empty=()=>({bpm:96,beats:8,hits:[]});
const lengths=[4,8,16,32,64,128,256];
function validate(s){
  const valid=(n,lo,hi)=>Number.isFinite(n)&&n>=lo&&n<=hi;
  if(!s||!valid(s.bpm,40,220)||!lengths.includes(s.beats)||!Array.isArray(s.hits)||s.hits.length>4096)throw Error('Unsupported session');
  const ids=new Set();
  for(const h of s.hits){
    if(!h||typeof h.id!=='string'||!h.id||ids.has(h.id)||!Number.isInteger(h.pad)||!valid(h.pad,0,15)||!Number.isInteger(h.sound)||!valid(h.sound,0,15)||!Number.isInteger(h.velocity)||!valid(h.velocity,1,127)||!valid(h.volume,0,1.5)||!valid(h.pan,-1,1)||!fxs.includes(h.fx)||!valid(h.beat,0,s.beats)||h.beat===s.beats)throw Error('Invalid hit in session');
    ids.add(h.id);
  }
  return {beats:s.beats,bpm:s.bpm,hits:s.hits.map(({id,pad,sound,velocity,volume,pan,fx,beat})=>({id,pad,sound,velocity,volume,pan,fx,beat}))};
}
function example(){
  const s=empty();
  [0,.75,1.75,2.5,4,4.75,5.5,6.75].forEach((b,i)=>s.hits.push(note(0,b,[108,49,86,118,101,36,78,124][i])));
  for(let n=1;n<8;n+=2)s.hits.push(note(1,n,105));
  for(let n=0;n<16;n++)s.hits.push(note(n===15?3:2,n/2,n%2?62:88));
  return s;
}
let song=empty(),selected=null,undo=[],rev=0,pending=null,question=null;
let restoredAutosave=false,autosaveBase;
try{
  autosaveBase=localStorage.getItem(storeKey);
  if(autosaveBase){song=validate(JSON.parse(autosaveBase));restoredAutosave=true}
}catch{}
const hit=()=>song.hits.find(h=>h.id===selected);
const sorted=()=>[...song.hits].sort((a,b)=>a.beat-b.beat);
function snapshot(){
  undo.push({song:structuredClone(song),selected});
  if(undo.length>40)undo.shift();
}
function invalidate(){
  $('kitResult').textContent='';
  rev++;pending=question=null;
  $('compare').disabled=$('keep').disabled=$('cancel').disabled=true;
  $('reply').textContent='Try “Move the fourth kick later.” Select a hit to try “Add echo”, “Pan left” or “Use snare”.';
}
// Only local edits and recorded hits need a write. A clean tab may hold an older copy.
let needsSave=false;
function persist(){
  if(!needsSave)return true;
  try{
    // Compare the exact copy this tab loaded or last saved, including edits at the same tempo.
    const next=JSON.stringify(song);
    if(localStorage.getItem(storeKey)!==autosaveBase){
      $('saveState').textContent='Browser copy changed. Choose Save take before closing or reloading.';
      return false;
    }
    localStorage.setItem(storeKey,next);
    autosaveBase=next;
    needsSave=false;
    $('saveState').textContent='Saved locally';
    return true;
  }
  catch{$('saveState').textContent='Autosave failed. Choose Save take before closing or reloading.';return false}
}
function changed(){needsSave=true;invalidate();const saved=persist();draw();return saved}
function replace(s){stop();snapshot();song=s;selected=s.hits[0]?.id??null;changed()}
let ctx,master,playing=false,recording=false,metronome=false,origin,until,clock,ab=false;
const sources=new Set(),buffers=new Map();
function audio(){
  if(!ctx){
    ctx=new AudioContext({latencyHint:'interactive'});
    master=ctx.createGain();master.gain.value=.68;
    const limit=ctx.createDynamicsCompressor();
    limit.threshold.value=-6;limit.knee.value=5;limit.ratio.value=12;limit.attack.value=.001;limit.release.value=.09;
    master.connect(limit).connect(ctx.destination);
  }
  if(ctx.state==='suspended')ctx.resume().catch(()=>statusLine('Click Play to resume sound.',true));
  return ctx;
}
function sample(h){
  const key=[h.sound,h.velocity,h.volume,h.pan,h.fx].join(':');
  if(!buffers.has(key)){
    const [l,r]=Kit.render(h),buf=ctx.createBuffer(2,l.length,44100);
    buf.copyToChannel(l,0);buf.copyToChannel(r,1);
    if(buffers.size>=160)buffers.delete(buffers.keys().next().value);
    buffers.set(key,buf);
  }
  return buffers.get(key);
}
function fire(h,at){
  audio();
  const n=ctx.createBufferSource();n.buffer=sample(h);n.connect(master);
  sources.add(n);n.onended=()=>sources.delete(n);n.start(at??ctx.currentTime);
  const el=$('p'+h.pad);
  if(el)setTimeout(()=>{el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),95)},Math.max(0,((at||0)-ctx.currentTime)*1000));
}
function tick(at,bar){
  const n=ctx.createOscillator(),g=ctx.createGain();n.frequency.value=bar?1400:950;
  g.gain.setValueAtTime(.23,at);g.gain.exponentialRampToValueAtTime(.0001,at+.045);
  n.connect(g).connect(master);sources.add(n);n.onended=()=>sources.delete(n);n.start(at);n.stop(at+.05);
}
function seconds(){return 60/song.bpm}
let exportingAudio=false;
function transport(){
  $('record').classList.toggle('active',recording);$('record').textContent=recording?'● End layer':'● Record';
  for(const key of ['bpm','bars','undo','bundle','mid','learn','connect','port','open','demo','clear','save'])$(key).disabled=playing||ab;
  $('learn').disabled||=!port;$('port').disabled||=!midiAccess;
  $('undo').disabled||=!undo.length;
  $('mid').disabled||=!song.hits.length;$('bundle').disabled||=exportingAudio||!song.hits.length;$('editable').disabled=playing||ab||!song.hits.length;
  $('send').disabled=recording;
  $('record').disabled=$('play').disabled=!!learning;
  $('play').textContent=playing?'■ End loop':'▶ Play';
}
let replayFrom=new WeakMap();
function stop(quiet=false){
  replayFrom=new WeakMap();
  if(recording)persist(); // A disconnect may precede the final animation frame.
  playing=recording=ab=false;clearInterval(clock);
  for(const source of sources){try{source.stop()}catch{}}
  sources.clear();
  $('time').textContent='1 . 1';
  if($('cursor'))$('cursor').style.left='88px';
  draw();
  if(!quiet)statusLine('Stopped. Save take keeps an editable copy.');
}
function schedule(){
  if(!playing)return;
  const sec=seconds(),now=(ctx.currentTime-origin)/sec,end=now+.095/sec;
  const from=Math.max(until,now-.01);until=end;
  for(let b=Math.ceil(from);b<end;b++)if(b<0||metronome)tick(origin+b*sec,b%4===0);
  for(let k=Math.max(0,Math.floor(from/song.beats));k<=Math.floor(end/song.beats);k++)
    for(const h of song.hits){
      const b=k*song.beats+h.beat;
      if(b>=from&&b<end&&b>=(replayFrom.get(h)??0))fire(h,origin+b*sec);
    }
  const local=Math.max(0,now%song.beats);
  $('time').textContent=now<0?'In '+Math.ceil(-now):(1+Math.floor(local/4))+' . '+(1+Math.floor(local%4));
  if($('cursor'))$('cursor').style.left='calc(88px + (100% - 88px) * '+local/song.beats+')';
}
function start(rec=false){
  if(learning)return;
  stop(true);audio();if(rec){snapshot();invalidate()}
  playing=true;recording=rec;
  until=rec?-4:0;origin=ctx.currentTime+.06-until*seconds();
  draw();schedule();clock=setInterval(schedule,22);
  statusLine(rec?'Four clicks, then play. The loop keeps layering until Stop.':'Looping. Press Record to add a layer.');
}
$('play').onclick=()=>playing?stop():start();
$('stop').onclick=()=>stop();
$('record').onclick=()=>{
  if(!playing)return start(true);
  if(ctx.currentTime<origin)return stop();
  if(!recording){snapshot();invalidate()}
  recording=!recording;draw();statusLine(recording?'Recording into the loop.':'Layer captured. Loop playing.');
};
$('click').onclick=()=>{metronome=!metronome;$('click').classList.toggle('active',metronome);$('click').setAttribute('aria-pressed',String(metronome))};
function strike(pad,velocity,stamp=performance.now()){
  if(ab)stop(true);
  if(learning)return;
  const h=note(pad,0,velocity);audio();
  const at=ctx.currentTime-clamp((performance.now()-stamp)/1000,0,.15);
  fire(h);
  if(!recording)return;
  if(at<origin-.04)return;
  if(song.hits.length>=4096){stop();return statusLine('Hit limit reached. Save this take before continuing.',true)}
  const snap=Number($('snap').value),raw=Math.max(0,(at-origin)/seconds());
  const snapped=snap?Math.round(raw*snap)/snap:raw;
  h.beat=snapped%song.beats;
  // Live monitoring already played this strike. Never echo it at its upcoming grid line.
  replayFrom.set(h,snapped+song.beats-.000001);
  song.hits.push(h);selected=h.id;
  needsSave=true;invalidate();queueDraw();
}
let queued=false;
function queueDraw(){if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;persist();draw()})}}
function choose(h){if(ab)stop(true);selected=h.id;invalidate();draw()}
function edit(patch){
  const h=hit();if(!h||recording)return;
  if(ab)stop(true);snapshot();Object.assign(h,patch);return changed();
}
function remove(){
  if(!hit()||recording)return;
  if(ab)stop(true);snapshot();song.hits=song.hits.filter(h=>h.id!==selected);selected=null;changed();
}
const padOrder=[12,13,14,15,8,9,10,11,4,5,6,7,0,1,2,3];
for(const p of padOrder){
  const el=document.createElement('button');el.className='pad';el.id='p'+p;el.style.setProperty('--c',colors[Math.floor(p/4)]);
  el.innerHTML='<span>'+String(p+1).padStart(2,'0')+'<b>'+keys[p].toUpperCase()+'</b></span><strong>'+(p===10?'Tamb.':Kit.names[p])+'</strong><small id="n'+p+'">—</small>';
  el.onpointerdown=e=>{e.preventDefault();strike(p,e.pressure>0&&e.pointerType==='pen'?Math.max(1,Math.round(127*e.pressure)):104,e.timeStamp)};
  el.onclick=e=>{if(!e.detail)strike(p,104)};
  $('pads').append(el);
}
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||e.repeat||['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;
  if(e.code==='Space'){e.preventDefault();playing?stop():start();return}
  const p=keys.indexOf(e.key.toLowerCase());
  if(e.key.length===1&&p>=0){e.preventDefault();strike(p,e.shiftKey?60:104,e.timeStamp)}
});
for(const b of lengths)$('bars').add(new Option(b/4+(b===4?' bar':' bars'),b));
Kit.names.forEach((s,i)=>$('sound').add(new Option(s,i)));
$('bpm').onchange=()=>{if(playing||ab)return;snapshot();song.bpm=clamp(Math.round(+$('bpm').value||96),40,220);changed()};
$('bars').onchange=()=>{
  const length=+$('bars').value;
  if(song.hits.some(h=>h.beat>=length)){$('bars').value=song.beats;return statusLine('That would cut off hits. Move or remove them first.',true)}
  snapshot();song.beats=length;changed();
};
$('undo').onclick=()=>{if(!undo.length)return;stop(true);({song,selected}=undo.pop());changed();statusLine('Undid the last change.')};
$('demo').onclick=()=>{replace(example());statusLine('Demo ready. Play the loop, or ask the Producer to change a hit.')};
$('clear').onclick=()=>{replace(empty());statusLine('Fresh loop. Undo brings back the previous take.')};
$('remove').onclick=remove;
$('audition').onclick=()=>{if(hit())fire(hit())};
for(const name of ['sound','fx','velocity','volume','pan','beat']){
  const el=$(name);
  el.onchange=()=>{
    const h=hit();if(!h)return;
    const val=name==='fx'?el.value:Number(el.value);
    if(name==='beat'&&(!(val>=0&&val<song.beats)||el.value==='')){el.value=h.beat;return statusLine('Position must be inside the loop, starting at zero.',true)}
    edit({[name]:val});if(!playing)fire(hit());
  };
  if(el.type==='range')el.oninput=()=>$('v'+name).textContent=display(name,+el.value);
}
function display(k,v){return k==='volume'?Math.round(v*100)+'%':k==='pan'?(v===0?'Center':Math.round(100*Math.abs(v))+(v<0?' L':' R')):v}
for(const [name,d] of [['prev',-1],['next',1]])$(name).onclick=()=>{
  const list=sorted(),i=list.indexOf(hit());
  if(list.length)choose(list[i<0?0:(i+d+list.length)%list.length]);
};
for(const [name,d] of [['ahead',.25],['back',-.25]])$(name).onclick=()=>{
  if(hit()){const beat=hit().beat+d;if(beat<0||beat>=song.beats)return statusLine('That would move the hit outside the loop.',true);edit({beat})}
};
function draw(){
  $('bpm').value=song.bpm;$('bars').value=song.beats;
  $('total').textContent=' · '+song.hits.length+' hits';
  const board=$('board');board.replaceChildren();
  board.style.width=Math.max(100,song.beats*44+88)+'px';
  const ruler=document.createElement('div');ruler.className='ruler';
  for(let i=0;i<song.beats;i++){const t=document.createElement('span');t.textContent=i%4?String(i%4+1):'Bar '+(1+i/4);ruler.append(t)}
  board.append(ruler);
  const rails=[];
  for(let p=0;p<16;p++){
    const lane=document.createElement('div');lane.className='lane';lane.style.setProperty('--c',colors[Math.floor(p/4)]);
    const label=document.createElement('button');label.className='laneName';label.textContent=(p+1)+' '+Kit.names[p];label.onclick=()=>strike(p,100);
    const rail=document.createElement('div');rails.push(rail);rail.className='rail';
    rail.style.setProperty('--beat',100/song.beats+'%');rail.style.setProperty('--step',25/song.beats+'%');
    rail.onclick=e=>{
      if(recording||e.target!==rail)return;
      if(song.hits.length>=4096)return statusLine('Loop full.',true);
      if(ab)stop(true);
      const step=clamp(Math.floor(e.offsetX/rail.clientWidth*song.beats*4),0,song.beats*4-1);
      snapshot();const h=note(p,step/4);song.hits.push(h);selected=h.id;changed();fire(h);
    };
    lane.append(label,rail);board.append(lane);
  }
  for(const h of song.hits){
    const n=document.createElement('button');n.className='note'+(selected===h.id?' chosen':'');
    n.style.width='calc('+25/song.beats+'% - 2px)';n.style.left='min('+h.beat/song.beats*100+'%, calc(100% - 7px))';
    n.style.opacity=.45+.55*h.velocity/127;
    n.title=Kit.names[h.sound]+' · '+h.beat.toFixed(3)+' beats · '+h.velocity;
    n.setAttribute('aria-label',n.title);n.onclick=()=>{if(!recording){choose(h);if(!playing)fire(h)}};
    rails[h.pad].append(n);
  }
  const cursor=document.createElement('div');cursor.id='cursor';cursor.className='cursor';cursor.style.left='88px';board.append(cursor);
  const h=hit();
  for(let p=0;p<16;p++)$('p'+p).classList.toggle('sel',h?.pad===p);
  $('editTitle').textContent=h?'Pad '+(h.pad+1)+' · '+Kit.names[h.sound]:'Hit editor';
  $('which').textContent=h?(sorted().indexOf(h)+1)+' / '+song.hits.length:'';
  for(const key of ['sound','fx','velocity','volume','pan','beat']){
    $(key).disabled=!h||recording;
    if(h)$(key).value=key==='beat'?+h.beat.toFixed(5):h[key];
    if($('v'+key))$('v'+key).textContent=h?(key==='beat'?'of '+song.beats:display(key,h[key])):'';
  }
  for(const k of ['back','ahead','audition','remove'])$(k).disabled=!h||recording;
  $('prev').disabled=$('next').disabled=!song.hits.length||recording;
  $('hint').textContent=h?'This hit only. The rest of the pad stays unchanged.':'Select a hit in the loop or use Next.';
  transport();
}
