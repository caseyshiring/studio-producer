'use strict';
// Shared by the browser preview and offline MIDI renderer.
function kick(kind,v,rate=44100){
 if(!Number.isInteger(kind)||kind<0||kind>2||!Number.isInteger(v)||v<1||v>127)throw RangeError('Unsupported kick or velocity');
 const a=v/127, out=new Float32Array(Math.round(.46*rate));
 const bend=kind===1?12:72, attack=kind===2?.009:.0014;
 for(let i=0;i<out.length;i++){
  let t=i/rate,phase=2*Math.PI*(54*t+bend*(.7+.3*a)*.026*(1-Math.exp(-t/.026)));
  let env=(1-Math.exp(-t/attack))*Math.exp(-t/(.083+.028*a))*Math.min(1,(out.length-i)/440);
  out[i]=.54*a**.8*env*(Math.sin(phase)+.18*a*Math.sin(2*phase)+a*(kind===2?.025:.22)*Math.sin(20*phase)*Math.exp(-130*t));
 }
 return out;
}
if(typeof module!=='undefined')module.exports=kick;
