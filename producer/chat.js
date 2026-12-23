// The agent chooses musical intent. The desk owns state, parameter limits and playback.
let bridge=null,watch=null,lastShared='',writing=Promise.resolve(),audition=null;
function controls(){
 const c=nowClip(),i=selected[1],list=tracks[selected[0]].clips;
 const limits={moveMs:'relative integer -250 to 250, stay within neighbors, never cut audio',gainDb:'relative -6 to 6, ending between -60 and 0 dB'};
 if(c.sound===0)limits.tone=['original','steady','soft'];
 if(c.sound===1){
  limits.tone=['dry','room','echo'];
  limits.returnPercent='absolute 0 to 100, only with room or echo';
 }
 const timing=insight();
 if(match){
  const modes=['attack','peak'].filter(k=>match[k].available);
  if(modes.length)limits.align=modes;
 }
 const state={timing,session,track:selected[0]+1,clip:i+1,tempoGrid:tempo,atSec:c.at,lengthSec:c.audio.duration,
  gainDb:c.gain,sourcePeakDb:db(c.peak),sourceRmsDb:db(c.rms),previousSec:list[i-1]?.at,nextSec:list[i+1]?.at,
  kitSound:c.instrument||[ 'Kick','Snare' ][c.sound],strike:c.velocity,tone:c.shape==='quietEcho'?'echo':c.shape,
  returnPercent:c.wet??(c.shape==='quietEcho'?50:['room','echo'].includes(c.shape)?100:undefined),
  controls:limits,lastAudition:audition?.clip===c?audition.description:undefined};
 return state;
}
function renderTone(c,tone,wet){
 const snare=c.sound===1;
 const params={sound:c.sound,velocity:c.velocity,volume:c.volume,pan:c.pan};
 const data=Kit.render({...params,...(snare?{fx:tone}:{shape:tone})});
 if(snare&&tone!=='dry'&&wet!==100){
  const dry=Kit.render(params);
  data.forEach((samples,j)=>{
   for(let i=0;i<samples.length;i++){
    const direct=dry[j][i]??0;
    samples[i]=direct+(samples[i]-direct)*wet/100;
   }
  });
 }
 if(!snare){
  let sum=0;
  for(const ch of data)for(const x of ch)sum+=x*x;
  const ratio=c.referenceRms/Math.sqrt(sum/(2*data[0].length));
  for(const ch of data)for(let i=0;i<ch.length;i++)ch[i]*=ratio;
 }
 const audio=new AudioBuffer({length:data[0].length,numberOfChannels:2,sampleRate:44100});
 data.forEach((ch,i)=>audio.copyToChannel(ch,i));
 const result=prepare(audio,Kit.wav(data),c.at);
 if(!Number.isFinite(result.peak)||result.peak>=1)throw Error('Not enough headroom for that sound.');
 return {...result,gain:c.gain,shape:tone,wet:snare&&tone!=='dry'?wet:undefined};
}
function agentPlan(reply){
 if(loading||!reply||reply.session!==session)throw Error('The selection changed. Ask again for the current clip.');
 const e=reply.edit,c=nowClip(),s=controls(),patch={},summary=[];
 if(!e||typeof e!=='object'||Array.isArray(e)||Object.keys(e).some(k=>!Object.hasOwn(s.controls,k)))throw Error('Unsupported edit for this clip.');
 if('tone' in e||'returnPercent' in e){
  const tone='tone' in e?e.tone:s.tone;
  if(!s.controls.tone?.includes(tone))throw Error('Unsupported sound.');
  if('returnPercent' in e&&!['room','echo'].includes(tone))throw Error('Choose room or echo for a return level.');
  const wet='returnPercent' in e?e.returnPercent:(tone===s.tone?s.returnPercent:undefined)??100;
  if(!Number.isFinite(wet)||wet<0||wet>100)throw Error('Return must be 0 to 100%.');
  if(tone!==s.tone||(['room','echo'].includes(tone)&&wet!==s.returnPercent)){
   Object.assign(patch,renderTone(c,tone,wet));
   summary.push(shapeNames[tone]+(['room','echo'].includes(tone)?' at '+wet+'%':''));
  }
 }
 if('align' in e){
  if('moveMs' in e||'tone' in e||'returnPercent' in e||!s.controls.align?.includes(e.align))
   throw Error('Use one available timing match with the current sound.');
  const delta=match[e.align].shiftMs;
  patch.at=Math.round((c.at+delta/1000)*1e9)/1e9;
  if(!positionOK(c,patch.at))throw Error('No safe move for this selection.');
  summary.push((e.align==='attack'?'Line up attacks':'Line up peaks')+' · '+(delta>0?'later':'earlier')+' · '+(c.stem?'whole WAV':'one clip'));
 }
 if('moveMs' in e){
  if(!Number.isInteger(e.moveMs)||Math.abs(e.moveMs)>250)throw Error('Move must be within 250 ms.');
  if(e.moveMs){
   const at=c.at+e.moveMs/1000;
   if(!positionOK(c,at))throw Error('That would move the hit out of order.');
   patch.at=at;summary.push(Math.abs(e.moveMs)+' ms '+(e.moveMs>0?'later':'earlier'));
  }
 }
 if('gainDb' in e){
  if(!Number.isFinite(e.gainDb)||Math.abs(e.gainDb)>6||c.gain+e.gainDb>0||c.gain+e.gainDb< -60)throw Error('That level is outside the allowed range.');
  if(e.gainDb){patch.gain=c.gain+e.gainDb;summary.push('Gain '+fmt(patch.gain)+' dB')}
 }
 if(!summary.length)throw Error('No change to preview.');
 const explanation=typeof reply.message==='string'?reply.message.slice(0,300):'';
 clear();pending={clip:c,patch,text:summary.join(' · ')};
 $('plan').textContent=pending.text;
 $('notice').textContent=explanation;
 $('compare').disabled=$('cancel').disabled=false;$('export').disabled=true;
 $('status').textContent='Press Hear A / B to compare. The take is unchanged.';
}
function brief(){
 return 'Act as my producer. Discuss the musical goal. Use measured timing when asked to tighten a pair. You have numbers only, no audio. Check the reference and whole WAV scope. Use edit.align with attack for the starts or peak for early maxima when available. Do not guess a delay when a match is uncertain. Low and bright dB are approximate filtered levels relative to the hit. For a requested edit, propose the smallest useful combination of available controls. Ask if ambiguous. For unsupported tasks explain the limit. Return just JSON with session copied exactly, message (short listening advice), and edit (object with only changed controls, using the names and units below). Base the proposal on the kept clip, not on an audition. The player will compare before keeping. Selection: '+JSON.stringify(controls())+'\nMusician: '+$('prompt').value.slice(0,800);
}
function unLink(text){
 bridge=null;clearInterval(watch);watch=null;lastShared='';
 $('link').textContent='Link Codex chat';$('linkState').textContent=text;
}
function shareSelection(){
 const dir=bridge;
 if(!dir||loading||!tracks?.length)return;
 const data=JSON.stringify(controls(),null,2);
 if(lastShared===data)return;
 lastShared=data;
 writing=writing.then(async()=>{
  if(dir!==bridge||lastShared!==data)return;
  const handle=await dir.getFileHandle('Selection.json',{create:true});
  const file=await handle.createWritable();
  await file.write(data);await file.close();
  if(dir===bridge)$('linkState').textContent='Linked. Type or dictate in Codex with the Chat folder open. Return here to compare.';
 }).catch(()=>{if(dir===bridge)unLink('Could not write the selection. Relink the Chat folder or use copy and paste.')});
}
async function receive(){
 const dir=bridge;
 if(!dir||loading)return;
 try{
  const file=await (await dir.getFileHandle('Proposal.json')).getFile();
  if(file.size>4096)return;
  const reply=JSON.parse(await file.text());
  if(bridge===dir&&reply?.session===session)agentPlan(reply);
 }catch(e){
  if(e.name==='NotFoundError'||e.name==='SyntaxError')return;
  if(e.name==='NotAllowedError')unLink('Access ended. Link again to continue.');
  else refuse(e.message);
 }
}
$('link').onclick=async()=>{
 if(bridge)return unLink('Disconnected. Files stay in the Chat folder.');
 if(!window.showDirectoryPicker)return unLink('Folder linking needs desktop Chrome. You can still copy a brief.');
 try{
  const dir=await window.showDirectoryPicker({mode:'readwrite'});
  const flag=await (await dir.getFileHandle('Studio.link')).getFile();
  if(flag.size>64||(await flag.text()).trim()!=='STUDIO-PRODUCER-CHAT-1')throw Error();
  bridge=dir;$('link').textContent='Disconnect';shareSelection();watch=setInterval(receive,900);
 }catch(e){unLink(e.name==='AbortError'?'Link cancelled.':'Choose only the Chat folder included in this package.')}
};
document.addEventListener('visibilitychange',()=>{if(!document.hidden)receive()});
