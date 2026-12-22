'use strict';
(()=>{
 const field=$('#request'),answer=$('#answer'),offers=$('#offers');
 let generation=0;
 function clear(){generation++;offers.replaceChildren();answer.textContent=''}
 field.oninput=clear;
 for(const b of document.querySelectorAll('nav button,#recheck,#lesson button,#keep,#undo,[data-k]'))b.addEventListener('click',clear);
 window.addEventListener('hashchange',clear);
 window.addEventListener('routeinvalid',clear);
 function ready(){
   if(window.routeCurrent())return true;
   clear();
   window.rejectExpiredRoute();
   answer.textContent='No action · Check the simulated session.';
   return false;
 }
 $('#scenario').addEventListener('change',clear);
 function offer(text,index){
   const original=field.value,serial=generation;
   const button=document.createElement('button');
   button.textContent=text;
   button.onclick=()=>{
     if(serial!==generation)return;
     if(field.value!==original)return clear();
     if(!ready())return;
     clear();
     if(index===undefined){
       $('#guitar').click();
       if($('#compare').disabled)answer.textContent='No action · Check the simulated session.';
     }else{
       $('#beats').click();
       choose(index);
     }
   };
   offers.append(button)
 }
 $('#ask').onsubmit=e=>{
   e.preventDefault();clear();
   const p=interpret(field.value);
   if(p.kind!=='none'&&!ready())return;
   answer.textContent=p.message;
   if(p.kind==='pad')offer('Preview on B4',p.index);
   else if(p.kind==='route')offer('Show routing');
   else if(p.kind==='clarify'){
     if(p.message.includes('pitch')){
       offer('Less bend',1);offer('Softer attack',2)
     }else offer('With click')
   }
 };
})();
