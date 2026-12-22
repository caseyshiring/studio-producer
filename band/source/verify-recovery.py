"""Run after recovery.cjs from its scratch output directory."""
from pathlib import Path
import zipfile, json, io, wave, struct, re, collections, math
s=json.loads(Path("long.json").read_text())
assert s["beats"]==256 and len(s["hits"])==512
with zipfile.ZipFile("long.zip") as z:
 assert z.testzip() is None and len(z.namelist())==515
 assert json.loads(z.read("Session.json"))==s
 m=z.read("Performance.mid")
 assert m==Path("long.mid").read_bytes()
 assert struct.unpack(">4sIHHH",m[:14])==(b'MThd',6,1,17,960)
 gm=[36,38,42,46,41,45,48,49,39,37,54,56,51,60,62,75]
 pos=14
 for track in range(17):
  tag,size=struct.unpack(">4sI",m[pos:pos+8])
  assert tag==b'MTrk'
  pos+=8
  stream=io.BytesIO(m[pos:pos+size])
  pos+=size
  def var():
   n=0
   for _ in range(4):
    x=stream.read(1)[0]
    n=(n<<7)+(x&127)
    if x<128:return n
   raise ValueError('bad delta time')
  t=0
  notes=[]
  while stream.tell()<size:
   t+=var()
   op=stream.read(1)[0]
   if op==255:
    event=stream.read(1)[0]
    stream.read(var())
   else:
    assert op in (0x99,0x89)
    key,v=stream.read(2)
    if op==0x99:notes.append((t,key,v))
  assert t==256*960
  assert notes==sorted((round(h["beat"]*960),gm[h["sound"]],h["velocity"]) for h in s["hits"] if h["pad"]==track-1)
 assert pos==len(m)
 groups=z.read('Band.RPP').decode().split('  <TRACK')[1:]
 assert len(groups)==16
 seen=set()
 for pad,group in enumerate(groups):
  for t,name in re.findall(r'POSITION ([^\n]+).*?FILE "([^"]+)"',group,re.S):
   i=int(name[-9:-4])-1
   h=s['hits'][i]
   assert i not in seen and h['pad']==pad and math.isclose(float(t),h['beat']*60/s['bpm'],abs_tol=1e-8)
   seen.add(i)
   with wave.open(io.BytesIO(z.read(name))) as w:
    assert w.getnchannels()==2 and w.getframerate()==44100 and w.getsampwidth()==2
    assert any(w.readframes(w.getnframes()))
 assert len(seen)==512
 print('PASS all 512 hits across 16 pad tracks, MIDI pitch/velocity/ticks, stereo WAV presence, placement, and session round trip.')
