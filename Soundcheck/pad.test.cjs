const {test} = require('node:test');
const assert = require('node:assert/strict');
const {observePad,readNote}=require('./pad-input.js');
class Port extends EventTarget {
  type='input';id='fixture';state='connected';connection='open';
  addEventListener(type, fn){if(type==='midimessage') this.callback=fn;super.addEventListener(type,fn)}
  emit(data, timeStamp=20){
    let e=new Event('midimessage');
    Object.defineProperty(e,'timeStamp',{value:timeStamp});
    this.dispatchEvent(Object.assign(e,{data:new Uint8Array(data)}));
  }
  tap(note=61,v=30,ch=2){
    this.emit([143+ch,note,v]);this.emit([127+ch,note,67]);
  }
}
function fixture(){
 const a=new Port(), b=new Port(), hits=[];
 const pad=observePad({clock:()=>10,onHit:e=>hits.push(e)});
 pad.attach(a);pad.begin();
 function teach(port=a){
   port.tap();port.tap(61,115);port.tap(62);port.tap();
   assert.deepEqual(pad.snapshot().target,{id:'fixture',channel:2,note:61});
 }
 return {pad,a,b,hits,teach};
}
test('all channels and velocities, release forms and unrelated messages',()=>{
 for(let ch=1;ch<=16;ch++) for(let v=0;v<128;v++){
  assert.deepEqual(readNote([143+ch,0,v]),{channel:ch,note:0,velocity:v,attack:v>0});
  assert.equal(readNote([127+ch,127,v]).attack,false);
 }
 for(const bytes of [null,[],[144,3],[144,128,3],[144,-1,55],[144,60,2.5],[176,61,1],[248],[144,60,1,2],['144',1,1]])assert.equal(readNote(bytes),null);
});
test('only post-confirmation attacks on selected port, note and channel produce sound',()=>{
 const {pad,a,b,hits,teach}=fixture();
 let other=0;a.addEventListener('midimessage',()=>other++);
 teach();assert.equal(hits.length,0);
 b.tap();a.tap(61,32,3);a.tap(62);a.emit([145,61,0]);a.emit([145,61,22],5);
 for(const v of [1,33,87,127]) a.tap(61,v);
 assert.deepEqual(hits.map(h=>h.velocity),[1,33,87,127]);assert.equal(other,22);
 pad.invalidate();a.tap();assert.equal(hits.length,4);assert.equal(pad.snapshot().phase,'unmapped');
});
test('zero velocity release advances a matching held note only',()=>{
 const {pad,a}=fixture();a.emit([145,61,30]);a.emit([145,62,0]);
 assert.equal(pad.snapshot().phase,'soft');a.emit([145,61,0]);assert.equal(pad.snapshot().phase,'hard');
});
test('reject shared identity even after retraining',()=>{
 const {pad,a}=fixture();a.tap();a.tap(61,120);a.tap();
 assert.match(pad.snapshot().reason,/share/);pad.begin();a.tap();assert.equal(pad.snapshot().phase,'unmapped');
});
test('overlap, weak confirmation and inconsistent channels fail closed',()=>{
 for(const action of [a=>{a.emit([145,61,50]);a.tap(60)},a=>{a.tap();a.tap()},a=>{a.tap();a.tap(61,90,1)},a=>{a.tap();a.tap(61,90);a.tap(60);a.tap(62)}]){
 const {pad,a}=fixture();action(a);assert.equal(pad.snapshot().phase,'unmapped');
 }
});
test('same id or same object reconnect cannot replay old callbacks',()=>{
 for(const same of [true,false]){
 const {pad,a,b,hits,teach}=fixture();teach();
 const stale=a.callback;a.state='disconnected';a.dispatchEvent(new Event('statechange'));
 assert.equal(pad.snapshot().target,null);
 const port=same?a:b;port.state='connected';port.tap();pad.attach(port);port.tap();
 assert.equal(pad.snapshot().phase,'unmapped');pad.begin();teach(port);
 stale({target:a,timeStamp:20,data:[145,61,55]});assert.equal(hits.length,0);
 port.tap();assert.equal(hits.length,1);
 }
});
test('lost port with no notification, output and unknown inputs rejected',()=>{
 for(const props of [{id:''},{state:'disconnected'},{connection:'pending'},{type:'output'}]){
 const {pad,a,hits,teach}=fixture();teach();Object.assign(a,props);a.tap();
 assert.equal(hits.length,0);assert.equal(pad.snapshot().target,null);assert.equal(pad.attach(a),false);
 }
});

test('regressing events cannot finish a gesture or become an audible strike',()=>{
 const {a,pad,hits}=fixture();
 a.emit([145,61,25],15.75);a.emit([145,61,0],14.5);
 assert.equal(pad.snapshot().phase,'soft');
 a.emit([145,61,0],16);a.tap(61,100);a.tap(62);a.tap();
 assert.equal(pad.snapshot().mapped,true);
 a.emit([145,61,44],18.625);a.emit([145,61,123],22.875);a.emit([145,61,18],21.25);
 assert.deepEqual(hits,[{velocity:123,time:22.875}]);
});
