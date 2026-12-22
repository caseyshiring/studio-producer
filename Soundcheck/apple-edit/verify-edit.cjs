// Run in disposable scratch beside the extracted AP-09 files and AP-10 converter.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {normalize}=require('./apple-normalize.cjs');
const {names,parse,render}=require('./replay.cjs');
const read=n=>fs.readFileSync(path.join(__dirname,n));
const hash=b=>createHash('sha256').update(b).digest('hex');
const original=read('original.mid'),soft=read('soft.mid');
assert.equal(hash(original),'a589641e9a6547515477af973bddd603e8b1e788fe5b3e47304642ef7ce30cda');
assert.equal(hash(soft),'0aafdbc06e8277eadae32e2969ffb349d742aa4bf3521b16273b3183c4a48acc');
function run(input,...args){
 const r=spawnSync(path.join(__dirname,'edit-hit'),args,{input,timeout:5000,maxBuffer:4096});
 if(r.error)throw r.error;
 return r;
}
for(const [input,mode,reason] of [[read('late.mid'),[],'stale source'],[soft,[],'stale source'],
 [original.subarray(1),[],'source length'],[original,['stale'],'stale target'],
 [original,['duplicate'],'missing or ambiguous target']]){
 const r=run(input,...mode);
 assert.equal(r.status,1);
 assert.equal(r.stderr.toString().trim(),reason);
 assert.equal(r.stdout.length,0);
 console.log('rejected',mode[0]||hash(input).slice(0,8),reason,'no output');
}
const candidate=run(original);
assert.equal(candidate.status,0,candidate.stderr.toString());
const canonical=normalize(soft,candidate.stdout);
const before=parse(original),after=parse(canonical);
assert.deepEqual(before[3],{tick:1200,start:68906,v:118});
const comparison=[];
const intended=before.map((hit,i)=>i===3?{...hit,v:49}:hit);
assert.deepEqual(after,intended);
console.log('Only hit 4: ch 10, note 36, beat offset 2.5, velocity 118 -> 49. All positions and other velocities unchanged.');
for(const [i,name] of names.entries()){
 const a=render(original,i),b=render(canonical,i);
 assert(a.equals(read(name+'-original.wav')));
 assert(b.equals(read(name+'-soft.wav')));
 if(i===0)comparison.push(a.subarray(44),b.subarray(44));
 const start=44+before[3].start*2,end=start+20286*2;
 assert(!a.subarray(start,end).equals(b.subarray(start,end)));
 assert(a.subarray(0,start).equals(b.subarray(0,start)));
 assert(a.subarray(end).equals(b.subarray(end)));

 console.log(name,'exact soft reference, unchanged outside hit 4');
}
const dest=path.join(__dirname,'fourth-soft.mid');
function save(current=()=>read('original.mid')){
 assert(current().equals(original),'source replaced');
 fs.writeFileSync(dest,candidate.stdout,{flag:'wx'});
}
assert.throws(()=>save(()=>soft),/source replaced/);
assert(!fs.existsSync(dest));
console.log('Stale pre-save snapshot rejected.');
save();
assert.throws(save,{code:'EEXIST'});
assert(read('fourth-soft.mid').equals(candidate.stdout));
assert(read('original.mid').equals(original));
for(const [i,name] of names.entries()){
 assert(render(read('original.mid'),i).equals(read(name+'-original.wav')));
}
console.log('All three originals re-rendered exactly after save.');
console.log('Exclusive output verified. New copy:',hash(candidate.stdout),'original:',hash(original));

const {wave}=require('./replay.cjs');
const clip=wave(Buffer.concat(comparison));
fs.writeFileSync(path.join(__dirname,'before-after.wav'),clip,{flag:'wx'});
assert(read('before-after.wav').equals(clip));
