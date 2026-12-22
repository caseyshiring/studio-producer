"""Verify the synthetic demo exports made by test-package.cjs."""
import sys,json,zipfile,re,math
from pathlib import Path
folder=Path(sys.argv[1])
def read(name):
 with zipfile.ZipFile(folder/(name+'.zip')) as z:
  assert z.testzip() is None
  return {f:z.read(f) for f in z.namelist()}
start=read('imported')
band=read('Band')
assert read('undo')==start
assert 'Studio.RPP' in read('Studio')
def clips(contents,path):
 data=contents[path].decode()
 assert data.count('<TRACK')==4 and 'TEMPO 132 4 4' in data
 hits=re.findall(r'POSITION (\S+).*?FILE "([^"]+)"',data,re.S)
 assert len(hits)==28
 return [(float(pos),contents[f]) for pos,f in hits]
assert clips(start,'Review.RPP')==clips(band,'Band.RPP')
for label in ('agent','changed'):
 result=read(label)
 assert {k for k in result if result[k]!=start[k]}=={'Review.RPP','Audio/Track-2-Clip-2.wav'}
 pairs=list(zip(clips(start,'Review.RPP'),clips(result,'Review.RPP')))
 assert [i for i,(a,b) in enumerate(pairs) if a!=b]==[9]
 expected=(json.loads(Path(sys.argv[2]).read_text())['edit']['moveMs'] if len(sys.argv)>2 else 18) if label=='agent' else 0
 assert math.isclose(pairs[9][1][0]-pairs[9][0][0],expected/1000,abs_tol=1e-8)
print('PASS all 28 Take Room WAVs and times, four tracks, retained tempo, combined proposal, echo refinement, isolated target, exact undo.')
