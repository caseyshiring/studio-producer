'use strict';
// Equivalence check for a trusted AP-09 source and the observed AudioToolbox
// rewrite ONLY. Never guess which musical changes a user intended.
const {parse}=require('./replay.cjs');
function check(ok,why){if(!ok)throw Error('Unverified rewrite: '+why)}
function normalize(source, rewritten){
  parse(source);
  check(Buffer.isBuffer(rewritten)&&rewritten.length>=49&&rewritten.length<=160,'size');
  const ppq=rewritten.readUInt16BE(12);
  check(ppq===480||ppq===960,'resolution');
  check(rewritten.subarray(0,12).equals(Buffer.from('4d5468640000000600010002','hex')),'track layout');
  const meta=Buffer.from('4d54726b0000001300ff510309896800ff58040402180800ff2f004d54726b','hex');
  check(rewritten.subarray(14,45).equals(meta),'tempo, meter or chunk layout');
  check(rewritten.readUInt32BE(45)===rewritten.length-49,'track length');
  const events=[];
  let pos=49;
  function next(){check(pos<rewritten.length,'truncated');return rewritten[pos++]}
  function delta(){
    let n=next();
    if(n>=128){
      const low=next();
      check(n>128&&low<128,'delta encoding');
      n=(n-128)*128+low;
    }
    const ticks=n*480/ppq;
    check(Number.isInteger(ticks),'fractional tick');
    if(ticks>=128)events.push(128+(ticks>>7));
    events.push(ticks&127);
  }
  // Require eight explicit paired events plus one track end. The copied
  // status/data bytes and gate durations are checked by parse and equality.
  for(let i=0;i<16;i++){delta();events.push(next(),next(),next())}
  delta();
  check(rewritten.subarray(pos).equals(Buffer.from([255,47,0])),'track ending');
  const header=Buffer.from(source.subarray(0,37));
  const result=Buffer.concat([header,Buffer.from(events),Buffer.from([255,47,0])]);
  result.writeUInt32BE(result.length-22,18);
  parse(result);
  check(result.equals(source),'performance changed');
  return result;
}
module.exports={normalize};
