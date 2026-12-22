'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {parse,render,wave,names}=require('./replay.cjs');
const input=fs.readFileSync(path.join(__dirname,'B4-performance.mid'));
const reference=require('./kick-references/checks.json');
const hash=b=>createHash('sha256').update(b).digest('hex');
assert.equal(hash(input),reference.midi_sha256);
function alter(changes){
 const b=Buffer.from(input);
 for(const [offset,x] of Object.entries(changes))b[Number(offset)]=x;
 return b;
}
// Only the fourth note changes. Extend its preceding delta by 120 ticks,
// then shorten the following delta by exactly 120 so the fifth stays put.
const late=alter({63:0x83,64:0x24,72:0x84,73:0x1c});
const soft=alter({67:49});
const ticks=[0,360,840,1200,1920,2280,2640,3240],vel=[108,49,86,118,101,36,78,124];
const files=new Map(), examples=[];
for(const [label,b] of [['original',input],['late',late],['soft',soft]]){
 assert.deepEqual(parse(b).map(e=>[e.tick,e.v]),ticks.map((t,i)=>[t+(label==='late'&&i===3?120:0),label==='soft'&&i===3?49:vel[i]]));
 files.set(label+'.mid',b);
}
const from=68906,to=75797,span=20286;
function crop(w,start,end){return w.subarray(44+2*start,44+2*end)}
function equal(x,y,label){assert(x.equals(y),label)}
function rms(b){
 let total=0;for(let i=0;i<b.length;i+=2)total+=b.readInt16LE(i)**2;
 return Math.sqrt(total/(b.length/2));
}
for(const [i,name] of names.entries()){
 const baseline=fs.readFileSync(path.join(__dirname,'kick-references',name+'.wav'));
 assert.equal(hash(baseline),reference.variants[name].wav_sha256);
 const trio=[input,late,soft].map(b=>render(b,i));
 const [a,b,c]=trio;
 equal(a,baseline,'baseline '+name);
 for(const w of trio)assert.equal(w.length,441044);
 const expected=Buffer.from(a);
 expected.fill(0,44+from*2,44+2*(from+span));
 crop(a,from,from+span).copy(expected,44+2*to);
 equal(b,expected,'moved hit or surrounding silence changed');
 equal(c.subarray(0,44+from*2),a.subarray(0,44+from*2),'earlier material changed');
 equal(c.subarray(44+2*(from+span)),a.subarray(44+2*(from+span)),'later material changed');
 const old=crop(a,from,from+span),quiet=crop(c,from,from+span);
 equal(quiet,crop(baseline,20672,20672+span),'velocity 49 should match hit two exactly');
 assert(rms(quiet)>0&&rms(quiet)<rms(old));
 assert(quiet.readInt16LE(0)===0&&quiet.subarray(2,12).some(Boolean));
 console.log(name,'exact baseline, hit 4 moved +6891 samples or velocity 118 → 49. RMS ratio', (rms(quiet)/rms(old)).toFixed(3),'all unrelated samples unchanged.');
 trio.forEach((w,j)=>files.set(name+'-'+['original','late','soft'][j]+'.wav',w));
 if(i===0)examples.push(...trio.map(w=>w.subarray(44)));
}
function resized(...parts){
 const b=Buffer.concat(parts);b.writeUInt32BE(b.length-22,18);return b;
}
const bad={
 format:alter({9:1}),tracks:alter({11:2}),resolution:alter({13:10}),tempo:alter({28:1}),
 channel:alter({38:144}),note:alter({39:37}),zero:alter({40:0}),invalid:alter({40:128}),
 duration:alter({41:61}),release:alter({42:128}),running:resized(input.subarray(0,47),input.subarray(48)),
 overlap:alter({46:0}),delta:alter({45:128}),end:alter({112:1}),
 extra:resized(input,Buffer.from([0])),truncated:resized(input.subarray(0,-3)),
 otherEvent:alter({38:176}),overflow:alter({99:0x87})
};
for(const [label,bytes] of Object.entries(bad))assert.throws(()=>render(bytes,0),/Unsupported MIDI/,label);
assert.throws(()=>render(input,3),RangeError);
assert.equal(hash(input),reference.midi_sha256);
console.log(Object.keys(bad).length,'unsupported MIDI cases rejected plus invalid sound.');
if(process.argv[2]){
 const folder=process.argv[2];
 fs.mkdirSync(folder);
 for(const [name,b] of files)fs.writeFileSync(path.join(folder,name),b,{flag:'wx'});
 fs.writeFileSync(path.join(folder,'listen.wav'),wave(Buffer.concat(examples)),{flag:'wx'});
}

