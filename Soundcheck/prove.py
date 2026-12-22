from pathlib import Path
from array import array
import math,wave
p=Path(__file__).parent
m=(p/'B4-performance.mid').read_bytes()
assert m[:14]==bytes.fromhex('4d546864000000060000000101e0') and m[14:18]==b'MTrk'
assert len(m)==22+int.from_bytes(m[18:22],'big')
assert m[22:29]==bytes.fromhex('00ff5103098968')
def vl():
 global offset
 n=0
 while True:
  b=m[offset];offset+=1;n=n*128+(b&127)
  if b<128:return n
offset=37
vel=[108,49,86,118,101,36,78,124]
steps=[0,3,7,10,16,19,22,27]
tick=0
for step,v in zip(steps,vel):
 tick+=vl()
 assert tick==step*120 and m[offset:offset+7]==bytes([153,36,v,60,137,36,0])
 offset+=7;tick+=60
assert tick+vl()==3840 and m[offset:]==bytes([255,47,0])
print('MIDI format 0, 480 PPQ, 96 bpm, 3840 ticks, all 8 onsets, durations, velocities and note-offs matched.')
data=[(p/f'{i}.pcm').read_bytes() for i in range(3)]
def rms(x):return math.sqrt(sum(v*v for v in x)/len(x))
early=[]
for i,b in enumerate(data):
 a=array('h',b)
 assert len(a)==220500 and max(map(abs,a))<32767
 levels=[]
 for step in steps:
  pos=math.floor(step*220500/32+.5)
  assert a[pos]==0 and any(a[pos+1:pos+6])
  levels.append(rms(a[pos:pos+4410]))
 assert sorted(range(8),key=vel.__getitem__)==sorted(range(8),key=levels.__getitem__)
 early.append(rms(a[:220]))
 crossings=[j for j in range(1,3000) if a[j-1]<=0<a[j]]
 print('ABC'[i], 'peak',round(max(map(abs,a))/32768,3),'first 5ms RMS',round(early[-1]),'positive crossings in 68 ms',len(crossings))
assert early[2]<.6*early[0]
with wave.open(str(p/'B4-comparison.wav'),'wb') as f:
 f.setparams((1,2,44100,0,'NONE',''));f.writeframes(b''.join(data))

