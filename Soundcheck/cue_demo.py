"""Create a two-bar comparison: first bar cue, second bar dry. No input device."""
from routing import State,Input,preview,simulate
from pathlib import Path
import math, wave,struct
s=State("scratch",0,(Input("demo","Guitar",(2,)),))
plan=preview("Record guitar with a click",s)
print(plan.describe())
from dataclasses import asdict
import json
payload=dict(asdict(plan),selectedTrack="New take lane",revisionTag="AP-05")
Path(__file__).with_name('route-plan.js').write_text('window.offlinePlan = '+json.dumps(payload)+';\n')
dry=[];phones=[]
rate=48000
for f in (146.83,220.,293.66,369.99):
    samples=[]
    for i in range(round(60*rate/s.bpm)):
        t=i/rate
        env=(1-math.exp(-t*150))*math.exp(-5*t)*min(1,(.625-t)*100)
        samples.append(.32*env*sum(math.sin(2*math.pi*f*j*t)/j for j in range(1,6)))
    a,b=simulate(plan,s,{("demo",2):samples},rate)
    dry.extend(a[0]);phones.extend(b[0])
with wave.open(str(Path(__file__).with_name('headphones-then-take.wav')),'wb') as w:
    w.setparams((1,2,rate,0,'NONE',''))
    w.writeframes(b''.join(struct.pack('<h',round(x*32767)) for x in phones+dry))
print('First bar cue, second bar dry, frames per bar:',len(dry),'changed samples:',sum(a!=b for a,b in zip(dry,phones)))

