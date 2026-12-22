'use strict';
const fs=require('node:fs'), assert=require('node:assert/strict');
const {normalize}=require('./apple-normalize.cjs');
const {parse,render,names}=require('./replay.cjs');
const read=name=>fs.readFileSync(__dirname+'/'+name);
let comparisons=0;
for(const edit of ['original','late','soft']){
 const source=read(edit+'.mid');
 for(const ppq of [480,960]){
   const apple=read(edit+'-'+ppq+'.mid');
   assert.equal(apple.readUInt16BE(12),ppq);
   assert.throws(()=>parse(apple),/Unsupported MIDI/);
   const copy=normalize(source,apple);
   assert(copy.equals(source));
   for(const [i,kind] of names.entries()){
     const expected=read(kind+'-'+edit+'.wav');
     const actual=render(copy,i);
     assert(actual.equals(expected),'audio mismatch: '+kind);
     assert.equal(actual.length,441044);
     let last=220499;
     while(last>=0&&!actual.readInt16LE(44+2*last))last--;
     assert.equal(220499-last,14167);
     comparisons++;
   }
   console.log(edit,ppq,'exact MIDI restored; three WAVs identical including 14,167 silent frames');
 }
}
const base=read('original.mid'),a=read('original-960.mid');
for(const [name,index] of Object.entries({layout:11,ppq:13,tempo:28,meter:33,chunk:48,velocity:52,gate:53,channel:50,pitch:51,release:56,offGrid:58,endTime:121,terminator:124})){
 const b=Buffer.from(a);b[index]^=1;
 assert.throws(()=>normalize(base,b),/Unverified rewrite|Unsupported MIDI/,name);
}
assert.equal(a.length,125);
const tail=Buffer.from(a);tail[121]^=2;
assert.throws(()=>normalize(base,tail),/loop end/);
for(const edit of ['late','soft'])assert.throws(()=>normalize(base,read(edit+'-960.mid')),/performance changed/);
assert.throws(()=>normalize(base,a.subarray(0,-1)),/track length/);
assert.throws(()=>normalize(base,Buffer.concat([a,Buffer.from([0])])),/track length/);
console.log(comparisons,'WAVs verified; 18 mismatches rejected including both other valid performances');
