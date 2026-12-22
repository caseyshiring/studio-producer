'use strict';
(()=>{
 const el=id=>document.getElementById(id);
 // Pinned AP-05 render contract, independent of the external plan at page load.
 const fixture={"snapshot":{"session":"scratch","revision":0,"inputs":[{"id":"demo","label":"Guitar","channels":[2],"available":true}],"click":false,"transport":"stopped","monitoring":"direct","armed":[],"bpm":96},"source":{"id":"demo","label":"Guitar","channels":[2],"available":true},"click":true,"destination":"New guitar take","selectedTrack":"New take lane","revisionTag":"AP-05"};
 const {snapshot,source:input,destination}=fixture;
 const audio=new Audio('headphones-then-take.wav');
 const baseline=JSON.stringify(fixture);
 let approved=null,run=0,active=false;
 const faults={double:'Two guitar inputs. Choose a unique source.',missing:'Guitar input disconnected.',project:'Project changed.',selection:'Track selection changed.',revision:'Session edited.',record:'Recording in progress.'};
 function current(){
   return el('scenario').value==='ready' && JSON.stringify(window.offlinePlan)===baseline
 }
 window.routeCurrent=current;
 window.rejectExpiredRoute=()=>{if(!el('route').hidden&&!current())block()};
 function valid(){
   return !el('route').hidden&&approved===baseline&&current()
 }
 function show(text){el('phase').textContent=text}
 function stop(text){
   run++;active=false;audio.pause();audio.currentTime=0;
   el('compare').textContent='▶  Compare both';
   for(const id of ['phones','recorded'])el(id).classList.remove('active');
   el('progress').style.width='0';show(text)
 }
 function block(){
   window.dispatchEvent(new Event('routeinvalid'));
   approved=null;stop(faults[el('scenario').value]||'Preview expired. Check again.');
   el('compare').disabled=true;
   for(const id of ['chain','settings','sides'])el(id).style.display='none';
   el('tempo').textContent='Blocked';
   el('sessionTitle').textContent='No current preview';
 }
 function check(){
   approved=baseline;
   if(!valid())return block();
   stop('2.5 seconds each');
   el('sessionTitle').textContent='Simulation · '+snapshot.session;
   el('tempo').textContent=snapshot.bpm+' BPM';
   for(const id of ['chain','settings','sides'])el(id).style.display='';
   el('inputName').textContent=input.label+' · Input '+input.channels[0];
   el('takeName').textContent=destination;
   el('settings').textContent='Mono · '+snapshot.monitoring+' monitoring · No count-in';
   el('compare').disabled=false;
 }
 function tick(token){
   if(run!==token||!active)return;
   if(!valid())return block();
   const first=audio.currentTime<2.5;
   el('phones').classList.toggle('active',first);
   el('recorded').classList.toggle('active',!first);
   el('progress').style.width=(audio.currentTime*20)+'%';
   const message=first?'Headphones · With click':'Take · No click';
   if(el('phase').textContent!==message)show(message);
   requestAnimationFrame(()=>tick(token))
 }
 audio.onended=()=>{if(active&&audio.ended)stop('Finished · 5 seconds')};
 audio.onerror=()=>{if(active)stop('Audio unavailable. Check the local WAV file.')};
 el('compare').onclick=async()=>{
   if(!valid())return block();
   if(active)return stop('2.5 seconds each');
   const token=++run;active=true;
   el('compare').textContent='Ⅱ  Stop';
   try{
     await audio.play();
     if(token!==run)return;
     if(!valid())return block();
     if(Math.abs(audio.duration-5)>.01)return stop('Unexpected audio duration');
     tick(token)
   }catch{if(token===run)stop('Audio unavailable. Check the local WAV file.')}
 };
 el('scenario').onchange=block;el('recheck').onclick=check;
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active)stop('Playback paused. Compare again.')});
 function tab(guitar){
   if(guitar&&playing){playing=false;silence();el('play').textContent='▶  Play loop'}
   if(!guitar)stop('2.5 seconds each');
   el('route').hidden=!guitar;el('pads').hidden=guitar;
   el('beats').setAttribute('aria-pressed',!guitar);
   el('guitar').setAttribute('aria-pressed',guitar);
   if(guitar)check();else draw()
 }
 el('beats').onclick=()=>tab(false);el('guitar').onclick=()=>tab(true);
 window.addEventListener('hashchange',()=>tab(location.hash==='#route'));
 if(location.hash==='#route')tab(true);
})();
