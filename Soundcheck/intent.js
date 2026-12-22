'use strict';
function interpret(text){
 const q=text.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!?]$/,'').replace(/^please /,'');
 if(/^record (?:my )?(?:mono )?guitar with (?:a |the )?(?:click|metronome)$/.test(q))
   return {kind:'route',message:'Preview · Guitar input 2 with a headphone click.'};
 if(/^record (?:my )?(?:mono )?guitar$/.test(q))
   return {kind:'clarify',message:'Clarify · With a click? Only the click preview is available.'};
 if(/^(?:give (?:pad )?b4 a flatter kick|flatter kick(?: on (?:pad )?b4)?|make (?:the )?(?:kick on )?b4 flatter)$/.test(q))
   return {kind:'clarify',message:'Clarify · Less pitch bend or a softer attack?'};
 const hit=q.match(/^(less (?:pitch )?bend|softer attack|original)(?: on (?:pad )?b4)?$/);
 if(hit){
   const index=hit[1]==='original'?0:hit[1]==='softer attack'?2:1;
   return {kind:'pad',index,message:'Preview · B4 with '+['original sound','less pitch bend','a softer attack'][index]+'.'};
 }
 return {kind:'none',message:'No action · Try one preview: “less bend on B4” or “record guitar with a click”.'};
}
if(typeof module!=='undefined')module.exports={interpret};

