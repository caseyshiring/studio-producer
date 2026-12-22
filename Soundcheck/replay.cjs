'use strict';
// Soundcheck-specific SMF subset: one track, explicit channel 10 kick messages,
// fixed tempo/meter, eight eighth-of-a-beat gates. Never decode arbitrary media.
const kick=require('./kick.js');
const rate=44100,frames=rate*5,tail=20286;
const names=['A-original','B-steadier','C-softer'];
const header=Buffer.from('4d546864000000060000000101e04d54726b','hex');
const meta=Buffer.from('00ff510309896800ff580404021808','hex');
function requireFormat(ok,msg){if(!ok)throw new Error('Unsupported MIDI: '+msg)}
function parse(bytes){
 requireFormat(Buffer.isBuffer(bytes)&&bytes.length>=37&&bytes.length<=128,'size');
 requireFormat(bytes.subarray(0,18).equals(header)&&bytes.readUInt32BE(18)===bytes.length-22,'header or length');
 requireFormat(bytes.subarray(22,37).equals(meta),'tempo or meter');
 let pos=37,tick=0,free=0;
 function next(){requireFormat(pos<bytes.length,'truncated');return bytes[pos++]}
 function delta(){
   const hi=next();
   if(hi<128)return hi;
   const lo=next();
   requireFormat(hi>128&&lo<128,'noncanonical delta');
   return (hi-128)*128+lo;
 }
 const events=[];
 for(let i=0;i<8;i++){
   tick+=delta();
   requireFormat(next()===0x99&&next()===36,'note or channel');
   const v=next();
   requireFormat(v>=1&&v<=127,'velocity');
   requireFormat(next()===60&&next()===0x89&&next()===36&&next()===0,'gate or release');
   const start=Math.round(tick*frames/3840);
   requireFormat(start>=free&&start+tail<=frames,'overlapping or truncated sound');
   events.push({tick,start,v});
   free=start+tail;tick+=60;
 }
 requireFormat(tick+delta()===3840&&bytes.subarray(pos).equals(Buffer.from([255,47,0])),'loop end or extra events');
 return events;
}
function wave(pcm){
 const h=Buffer.alloc(44);
 h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);
 h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);
 h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
 return Buffer.concat([h,pcm]);
}
function render(bytes,kind){
 const pcm=Buffer.alloc(frames*2);
 for(const {start,v} of parse(bytes)){
   const signal=kick(kind,v,rate);
   if(signal.length!==tail)throw Error('Kick duration changed');
   signal.forEach((x,i)=>{
     if(!Number.isFinite(x)||Math.abs(x)>=1)throw Error('Invalid sample');
     pcm.writeInt16LE(Math.round(x*32767),2*(start+i));
   });
 }
 return wave(pcm);
}
module.exports={parse,render,wave,names};

