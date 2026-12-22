'use strict';
let midiAccess=null,port=null,mapping=[],learning=null,epoch=0;
const mapKey=p=>'takeRoom.map.1.'+p.id+'|'+p.name;
function mappingView(message){
  for(let p=0;p<16;p++){
    const entry=(learning||mapping)[p];
    $('p'+p).classList.toggle('learn',learning?.length===p);
    $('n'+p).textContent=entry?'Ch '+entry[0]+' · '+entry[1]:'—';
  }
  $('map').disabled=!port||mapping.length!==16||!!learning;
  $('learn').textContent=learning?'Cancel learn':'Learn 16 pads';
  $('inputKind').textContent=port?'MIDI · '+(learning||mapping).length+'/16':'Keys + touch';
  $('mapStatus').textContent=message|| (learning?'Tap pad '+(learning.length+1)+' · start at bottom left, go right, then up a row.':port?(mapping.length?'Pad map recalled. Relearn if you switched banks.':'Press Learn 16 pads, then tap the physical pads once each.'):'Select a connected MIDI input.');
  transport();
}
function disconnect(){
  epoch++;
  if(port){port.onmidimessage=null;if(recording)stop(true)}
  port=null;mapping=[];learning=null;$('signal').textContent='';
}
const selectNotice='Select your Maschine MIDI input below the pads.';
const openError='Could not open this port. Check MIDI mode and try again.';
const disconnectNotice='MIDI disconnected. Save take now, then reconnect and reselect the input.';
function ports(){
  if(port&&(midiAccess.inputs.get(port.id)!==port||port.state!=='connected')){
    disconnect();statusLine(disconnectNotice,true);
  }
  $('port').replaceChildren(new Option('Choose MIDI input',''));
  for(const p of midiAccess.inputs.values())if(p.state==='connected')$('port').add(new Option(p.name||'Unnamed input',p.id));
  $('port').value=port?.id||'';
  mappingView();
}
async function selectPort(){
  const p=midiAccess.inputs.get($('port').value);
  disconnect();const version=epoch;
  mappingView();
  if(!p)return;
  try{
    await p.open();
    if(version!==epoch||p.state!=='connected'||p.connection!=='open'||midiAccess.inputs.get(p.id)!==p)return;
    port=p;$('port').value=p.id;
    try{
      const saved=JSON.parse(localStorage.getItem(mapKey(p)));
      if(Array.isArray(saved)&&saved.length===16&&new Set(saved.map(x=>x.join(':'))).size===16&&
         saved.every(x=>Array.isArray(x)&&x.length===2&&x.every(Number.isInteger)&&x[0]>0&&x[0]<=16&&x[1]>=0&&x[1]<128))mapping=saved;
    }catch{}
    p.onmidimessage=e=>{
      if(version!==epoch||p!==port||midiAccess.inputs.get(p.id)!==p||p.state!=='connected'||p.connection!=='open')return;
      const [type,num,v]=e.data;
      if(e.data.length!==3||(type&240)!==144||!v||num>127||v>127)return;
      const channel=1+(type&15);
      $('signal').textContent='Ch '+channel+' · Note '+num+' · Strike '+v;
      const idx=(learning||mapping).findIndex(x=>x[0]===channel&&x[1]===num);
      if(learning){
        if(idx>=0)return mappingView('Already used for pad '+(idx+1)+'. Tap pad '+(learning.length+1)+' or cancel.');
        const pad=learning.length;learning.push([channel,num]);fire(note(pad,0,v));
        if(learning.length===16){
          mapping=learning;learning=null;let saved=true;
          try{localStorage.setItem(mapKey(p),JSON.stringify(mapping))}catch{saved=false}
          return mappingView(saved?'All 16 pads mapped. Saved for this input.':'All pads mapped for this session only.');
        }
        mappingView();
      }else if(idx>=0)strike(idx,v,e.timeStamp);
      else mappingView('Unmapped note. Learn the current bank before recording.');
    };
    mappingView();
    if($('status').textContent===disconnectNotice)statusLine('MIDI reconnected. Check the pad map before recording.');
    else if([selectNotice,openError].includes($('status').textContent))statusLine('MIDI connected. Check the pad map before recording.');
  }catch{
    if(version!==epoch)return;
    $('port').value='';
    statusLine(openError,true);
  }
}
$('connect').onclick=async()=>{
  audio();
  if(!navigator.requestMIDIAccess)return statusLine('Web MIDI unavailable. Open the local page in desktop Chrome. Keys still work.',true);
  try{
    if(!midiAccess)midiAccess=await navigator.requestMIDIAccess({sysex:false});
    midiAccess.onstatechange=ports;ports();
    statusLine($('port').options.length>1?selectNotice:'No MIDI input yet. Use MIDI mode, then reconnect.');
  }catch{statusLine('MIDI unavailable or permission declined. Keyboard and touch still work.',true)}
};
$('port').onchange=selectPort;
$('learn').onclick=()=>{if(!port||playing)return;audio();learning=learning?null:[];mappingView()};
function download(name,bytes,type){
  const url=URL.createObjectURL(new Blob([bytes],{type})),a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
$('map').onclick=()=>{if(mapping.length===16)download('Pad-map.csv','pad,channel,note\n'+mapping.map((v,p)=>[p+1,...v].join(',')).join('\n')+'\n','text/csv')};
$('save').onclick=()=>download('Take.json',JSON.stringify(song,null,2),'application/json');
$('open').onclick=()=>$('file').click();
$('file').onchange=async()=>{
  const f=$('file').files[0];$('file').value='';if(!f)return;
  try{
    if(f.size>3000000)throw Error('File too large');
    const prior=rev,loaded=validate(JSON.parse(await f.text()));
    if(playing||prior!==rev)throw Error('Take changed');
    replace(loaded);statusLine('Loaded '+song.hits.length+' hits.');
  }catch{statusLine('Could not load this take. The current loop is unchanged.',true)}
};
$('mid').onclick=()=>download('Performance.mid',BandExport.midi(song,$('split').value==='pads'),'audio/midi');
$('editable').onclick=()=>{
  const result=$('kitResult');
  try{
    const bytes=BandExport.editable(validate(song));
    download('Studio.zip',bytes,'application/zip');
    const silent=song.hits.filter(h=>h.velocity*h.volume<1).length;
    result.className=silent?'warn':'sub';
    const skipped=silent?(silent===song.hits.length?'All hits are silent in Studio. ':silent+(silent===1?' silent hit':' silent hits')+' kept only in Session.json. '):'';
    result.textContent=skipped+'Unzip Studio.zip and open Studio.RPP beside kit. Session.json keeps every original hit.';
  }catch(e){result.className='warn';result.textContent=e.message}
};
$('bundle').onclick=async()=>{
  if(exportingAudio)return;
  exportingAudio=true;
  transport();
  const warn=message=>{
    const result=$('kitResult');
    result.className='warn';result.textContent=message;
    statusLine(message,true);
  };
  try{
    const copy=structuredClone(song),renders=[];let size=0;
    for(let i=0;i<copy.hits.length;i++){
      if(i%16===0){statusLine('Rendering hit '+(i+1)+' of '+copy.hits.length+'…');await new Promise(resolve=>setTimeout(resolve,0))}
      const data=Kit.wav(Kit.render(copy.hits[i]));size+=data.length;
      if(size>220000000)throw Error('Audio exceeds 220 MB. Choose Save take to keep all edits. Editable kit preserves notes with dry sounds. For the full mix, export a shorter copy.');
      renders.push(data);
    }
    download('Band.zip',BandExport.bundle(copy,renders),'application/zip');
    if(JSON.stringify(copy)!==JSON.stringify(song)){
      warn('Band.zip contains the earlier take. Choose Audio items again to export the current take.');
    }else{
      $('kitResult').textContent='';
      statusLine('Unzip Band.zip and open Band.RPP. Keep the Audio folder beside it.');
    }
  }catch(e){warn('Export stopped. '+e.message)}finally{exportingAudio=false;transport()}
};
function reply(message){$('reply').textContent=message}
function offer(h,patch,text){
  if(!h)return reply('Select a hit first.');
  if('beat' in patch&&(patch.beat<0||patch.beat>=song.beats))return reply('That would leave the loop. No change.');
  if(Object.keys(patch).every(k=>h[k]===patch[k]))return reply('That hit already matches. No change.');
  pending={id:h.id,patch,rev};$('keep').disabled=$('compare').disabled=$('cancel').disabled=false;
  reply(text+' Hear the original loop, then the change. Keep commits it to this take only.');
}
function ask(){
  if(recording)return statusLine('Stop recording first.',true);
  const phrase=$('ask').value.trim().toLowerCase().replace(/[.!]$/,'').replace(/\s+/g,' ');
  $('ask').value='';$('ask').blur();
  const follow=question?.rev===rev&&/^(one[ -]sixteenth|1\/16)( note)?( later)?$/.test(phrase);
  stop(true);invalidate();
  const ks=sorted().filter(h=>h.sound===0),four=ks[3],target=hit();
  const delay=phrase==='move the fourth kick later';
  const later=phrase==='move the fourth kick one sixteenth note later';
  const soft=phrase==='make the fourth kick as soft as the second';
  if(delay||follow||later||soft){
    if(!four)return reply('I need four kicks in this take. Try Demo.');
    if(delay){question={rev};$('cancel').disabled=false;return reply('How far later should I move the fourth kick?')}
    if(soft){
      if(ks[1].velocity>=four.velocity)return reply('The second kick is not softer. No change.');
      return offer(four,{velocity:ks[1].velocity},'Fourth kick · strike '+four.velocity+' → '+ks[1].velocity+'.');
    }
    return offer(four,{beat:four.beat+.25},'Fourth kick · one sixteenth later ('+Math.round(15000/song.bpm)+' ms).');
  }
  if(!target)return reply('Select a hit in the loop, or load Demo to try the kick commands.');
  const cmd={'add echo':{fx:'echo'},'add drive':{fx:'drive'},'add room':{fx:'room'},'remove effects':{fx:'dry'},'pan left':{pan:-.65},'pan right':{pan:.65},'center':{pan:0},'quieter':{volume:Math.max(0,target.volume-.2)},'louder':{volume:Math.min(1.5,target.volume+.2)}};
  const instrument=Kit.names.findIndex(x=>phrase==='use '+x.toLowerCase());
  const patch=instrument>=0?{sound:instrument}:Object.hasOwn(cmd,phrase)?cmd[phrase]:null;
  if(patch)return offer(target,patch,'Selected '+Kit.names[target.sound]+' · '+phrase+'.');
  reply('No change. Try “Add room”, “Louder”, “Pan right”, “Use kick” or “Move the fourth kick later.”');
}
$('send').onclick=ask;$('ask').onkeydown=e=>{if(e.key==='Enter')ask()};
$('cancel').onclick=()=>{stop(true);invalidate();reply('Cancelled. Take unchanged.')};
$('keep').onclick=()=>{
  if(!pending||pending.rev!==rev)return;
  stop(true);selected=pending.id;const saved=edit(pending.patch);
  if(saved===undefined)return reply('Select a hit and try again.');
  reply(saved?'Saved in this browser. Undo restores the previous take.':'Applied to this take. Autosave unavailable. Choose Save take before leaving.');
};
$('compare').onclick=()=>{
  if(!pending||pending.rev!==rev)return;
  stop(true);audio();ab=true;transport();
  const sec=seconds(),length=song.beats,after=song.hits.map(h=>h.id===pending.id?{...h,...pending.patch}:h);
  const queue=[...song.hits,...after.map(h=>({...h,beat:h.beat+length}))].sort((a,b)=>a.beat-b.beat);
  const t=ctx.currentTime+.08;let i=0;
  function pump(){
    const beat=(ctx.currentTime-t)/sec;
    $('time').textContent=beat<length?'A':'B';
    while(i<queue.length&&queue[i].beat<beat+.12/sec){
      const h=queue[i++];fire(h,t+h.beat*sec);
    }
    if(beat>=length*2){stop(true);reply('Compared original and proposed loop. Keep or cancel.')}
  }
  reply('A · original, then B · proposed. Stop ends playback.');clock=setInterval(pump,20);pump();
};
window.addEventListener('pagehide',()=>{stop(true);persist()});
window.addEventListener('error',e=>statusLine('Could not complete that action. Save the take before reloading. '+e.message,true));
draw();
if(restoredAutosave)statusLine('Loaded browser autosave ('+song.bpm+' BPM, '+song.hits.length+(song.hits.length===1?' hit':' hits')+'). This copy may be older. Use Open for a newer take.');
let warm=0;
function warmKit(){if(!playing&&!ab)Kit.render({sound:warm++});if(warm<16)setTimeout(warmKit,playing?500:35)}
setTimeout(warmKit,100);
