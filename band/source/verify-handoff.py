"""Run after handoff.cjs in the same scratch folder. No REAPER or hardware access."""
from pathlib import Path
import base64, hashlib, json, math, re, struct, tempfile, zipfile
root=Path(__file__).resolve().parent
if root.name=='source':root=root.parent
session=json.loads(Path('recorded.json').read_text())
assert (session['bpm'],session['beats'],len(session['hits']))==(137,16,18)
assert session['hits'][15]['sound']==0 and session['hits'][15]['pad']==15
assert session['hits'][15]['fx']=='echo' and session['hits'][15]['pan']==1
with tempfile.TemporaryDirectory(dir='.') as tmp:
 d=Path(tmp)/'Rehearsal β'
 with zipfile.ZipFile('Studio.zip') as z:
  assert z.testzip() is None and len(z.namelist())==18
  assert set(z.namelist())=={'Studio.RPP','Session.json'}|{f'kit/{i:02d}.wav' for i in range(1,17)}
  folder=Path(tmp)/'download'
  z.extractall(folder)
  folder.rename(d)
 assert json.loads((d/'Session.json').read_text())==session
 s=(d/'Studio.RPP').read_text()
 original=(root/'Studio.RPP').read_bytes()
 assert hashlib.sha256(original).hexdigest()=='3b8f81d0aec39413e991e3c12287ee35383764a31f0ab563a25e16f17328a545'
 assert s.split('  <TRACK ')[2:]==original.decode().split('  <TRACK ')[2:]
 gm=[36,38,42,46,41,45,48,49,39,37,54,56,51,60,62,75]
 tracks=s.split('  <TRACK ')[2:]
 assert len(tracks)==16
 for i,track in enumerate(tracks):
  assert 'AUXRECV 0 0 1 0 0 0 0 -1 0 -1:U 0 -1' in track
  lines=track.split('<VST ')[1].splitlines()
  buf=base64.b64decode(lines[2])
  sample=f'kit/{i+1:02d}.wav'
  assert buf.split(b'\0',1)[0].decode()==sample
  assert (d/sample).read_bytes()==(root/sample).read_bytes()
  assert all(abs(127*v-gm[i])<.001 for v in struct.unpack_from('<dd',buf,35))
 assert '  TEMPO 137 4 4 0\n' in s
 times=re.findall(r'^\s*(?:LENGTH |SELECTION2? 0 )([.\d]+)$',s,re.M)
 assert len(times)==3 and all(math.isclose(float(t),16*60/137) for t in times)
 events=re.findall(r'^        E (\d+) (..) (..) (..)$',s,re.M)
 tick=0
 notes=[]
 active=set()
 for delta,kind,key,v in events:
  tick+=int(delta)
  key=int(key,16)
  if kind=='99':
   assert key not in active
   active.add(key)
   notes.append((tick,gm.index(key),int(v,16)))
  elif kind=='89':active.remove(key)
  else:assert (kind,key,v)==('b0',123,'00') and not active
 assert tick==16*960 and len(events)==35 and not active
 expected=[(min(tick-1,round(h['beat']*960)),h['sound'],h['velocity']) for h in session['hits'][:17]]
 assert session['hits'][15]['volume']==.01 and expected[15]==(11760,0,122)
 expected[15]=(11760,0,1)
 assert session['hits'][17]['volume']==0 and notes==expected
 assert 'Two bars' not in s and s.count('        E ')==35
with zipfile.ZipFile('Band.zip') as z:
 assert z.testzip()==None and len(z.namelist())==21
 assert json.loads(z.read('Session.json'))==session
 assert z.read('Band.RPP').count(b'<ITEM')==18
 assert not any(z.read('Audio/Pad-04-Hit-00018.wav')[44:])
 assert z.read('Audio/Pad-16-Hit-00016.wav')!=(root/'kit/01.wav').read_bytes()
with zipfile.ZipFile('silent-collision.zip') as z:
 assert z.read('Studio.RPP').decode()==s
 assert len(json.loads(z.read('Session.json'))['hits'])==19
with zipfile.ZipFile('all-muted.zip') as z:
 assert not re.search(rb' E \d+ 99 ',z.read('Studio.RPP'))
 muted=json.loads(z.read('Session.json'))['hits']
 assert len(muted)==19 and all(h['volume']==0 for h in muted)
print('PASS moved 137 BPM 16-beat project. All 16 original sample hashes, sampler note ranges, receives and unchanged track chunks verified. 17 audible notes, 1 muted. Reassigned kick at 1% changed from 122 to 1. Band preserved 18 items. All-muted and muted overlap checked.')
