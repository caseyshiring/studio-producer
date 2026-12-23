// Render the README sketches offline with Playwright and macOS fonts.
const {chromium}=require('playwright'),path=require('node:path');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage({offline:true,viewport:{width:1080,height:530},deviceScaleFactor:1.5});
 for(const name of ['Studio','Chat','Attacks']){
 await p.setContent('<style>body{margin:0}</style><canvas width="1620" height="795" style="width:1080px;height:530px"></canvas>');
 await p.evaluate(name=>{
 const g=document.querySelector('canvas').getContext('2d');g.scale(1.5,1.5);
 const ink='#223344',green='#c1f1da',blue='#d6e8ff',peach='#ffdfc1',purple='#e9defc',white='#fffcf5',muted='#49586d',jade='#036c58',rust='#ad4820';
 g.fillStyle=white;g.fillRect(0,0,1080,530);
 for(let x=12;x<1080;x+=22)for(let y=12;y<530;y+=22){g.fillStyle='#e6e4dc';g.fillRect(x,y,1.8,1.8)}
 g.lineCap='round';g.lineJoin='round';
 const text=(s,x,y,size=21,col=ink,align='center',font='Chalkboard SE')=>{
  g.font=size+'px "'+font+'", "Comic Sans MS", sans-serif';g.textAlign=align;g.fillStyle=col;g.fillText(s,x,y)
 };
 const label=(s,x,y)=>text(s,x,y,18,muted,'center','Helvetica Neue');
 const line=(x,y,x1,y1,c=ink,bend=0,w=2.5)=>{
  g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo((x+x1)/2-bend,(y+y1)/2+bend,x1,y1);g.stroke()
 };
 function arrow(x,y,X,Y,c=ink){
  line(x,y,X,Y,c,2);const a=Math.atan2(Y-y,X-x);
  for(const r of [-.5,.5])line(X,Y,X-14*Math.cos(a+r),Y-14*Math.sin(a+r),c,0,2.7);
 }
 function box(x,y,w,h,color,title,subtitle){
  const rect=(u,v)=>{g.beginPath();g.roundRect(x+u,y+v,w,h,16)};
  rect(4,5);g.fillStyle='#d4d2c8';g.fill();rect(0,0);g.fillStyle=color;g.fill();
  g.strokeStyle=ink;g.lineWidth=2.3;g.stroke();
  line(x+15,y+2,x+w-18,y-1,ink,-2,.95);line(x-1,y+14,x+1,y+h-17,ink,2,.95);
  text(title,x+w/2,y+h/2-2,25);label(subtitle,x+w/2,y+h/2+26);
 }
 function title(k,s){
  text(k,42,41,16,jade,'left','Helvetica Neue');text(s,40,86,34,ink,'left');line(43,100,321,99,'#65bb9a',-2,4);
 }
 if(name==='Studio'){
  title('STUDIO PRODUCER    /    STUDIO MAP','From a drum take to an editable project');
  box(38,137,258,88,blue,'Take Room','Play pads and save a take');
  box(38,276,258,88,blue,'Separate WAVs','Export from the same start');
  box(402,200,275,104,green,'Studio Producer','Measure, compare, keep');
  box(778,137,261,88,peach,'REAPER project','Clips and original audio');
  box(778,276,261,88,purple,'Optional chat','Discuss an edit in Codex');
  arrow(306,181,392,226);arrow(306,317,392,277);
  arrow(686,226,767,181);arrow(686,267,769,306);arrow(769,334,686,290);
  text('Take.json',349,171,17,jade);text('ZIP',714,173,17,jade);
  line(40,397,1038,397,'#9fafb5',1,1.6);
  text('Other ways in',41,441,22,ink,'left');
  text('Pad lab',257,440,23,jade,'left');text('REAPER Assistant',588,440,23,rust,'left');
  text('Try sounds and routing',257,475,19,muted,'left','Helvetica Neue');
  text('Review a limited edit inside REAPER',588,475,19,muted,'left','Helvetica Neue');
 }
 if(name==='Chat'){
  title('STUDIO PRODUCER    /    CHAT','What crosses between the desk and the agent?');
  box(42,146,268,97,green,'Studio Mac','Audio stays on this Mac');
  box(764,146,268,97,purple,'Codex','You describe the goal');
  arrow(326,170,748,170,jade);text('Selection + timing measurements',538,152,21,jade);
  arrow(748,230,326,230,rust);text('Proposed edit + listening advice',539,215,21,rust);
  arrow(176,253,176,310);
  box(42,321,268,91,peach,'Hear A / B','Current take, then preview');
  arrow(323,366,405,366);box(417,321,226,91,green,'Keep','Undo is available');
  text('or',687,372,22);box(733,321,299,91,blue,'Discard','Leave the take alone');
  line(43,458,1035,458,'#9fafb5',1,1.6);
  text('Two Macs?  Copy the brief to chat, then paste the proposal back on the studio Mac.',540,498,22);
 }
 if(name==='Attacks'){
  title('STUDIO PRODUCER    /    TIMING SKETCH','Two ways to bring the drums together');
  for(let i=0;i<3;i++){
   const x=39+i*339;
   text(['Before','Match attacks','Match peaks'][i],x+155,151,25);
   const k=x+[64,112,74][i],s=x+112;
   for(const [j,start] of [k,s].entries()){
    const y=241+112*j,c=j?rust:jade,rise=j?12:50;
    line(x+10,y,x+297,y,muted,0,1);
    g.fillStyle=j?peach:green;g.beginPath();g.moveTo(start,y);
    for(let t=0;t<168;t++){const h=t<rise?t/rise:Math.exp(-(t-rise)/(j?29:42));g.lineTo(start+t,y-52*h)}
    g.lineTo(start+168,y);g.closePath();g.fill();g.strokeStyle=c;g.lineWidth=2;g.stroke();
    g.fillStyle=c;g.beginPath();g.arc(start+rise,y-52,5,0,7);g.fill();
    text(j?'snare':'kick',x+8,y-13,17,c,'left');
   }
   if(i){g.setLineDash([5,6]);line(i===1?k:k+50,175,i===1?s:s+12,363,ink,0,1.8);g.setLineDash([])}
   label(['Kick starts first','The starts coincide','The loudest points coincide'][i],x+155,404);
  }
  line(42,440,1036,440,'#9fafb5',1,1.6);
  text('Listen for the front edge of each hit. A slower build can put the peak later.',539,487,23);
 }
 },name);
 await p.screenshot({path:path.join(__dirname,name+'.png')});
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
