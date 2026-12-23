"""Check both directions from test-timing.cjs and optionally render a listening example."""
from pathlib import Path
import array, io, re, sys, wave, zipfile
def read(name):
    with zipfile.ZipFile(Path(sys.argv[1]) / (name+'.zip')) as z:
        assert z.testzip() is None and len(z.namelist())==3
        return {k:z.read(k) for k in z.namelist()}
original=read('before')
assert read('restored')==original
def mix(data,expected):
    assert all(data[k]==original[k] for k in original if k.endswith('.wav'))
    stereo=[0.]*(44100*2*2)
    offsets=[]
    for block in data['Review.RPP'].decode().split('<ITEM')[1:]:
        def value(key):
            m=re.search(r'\b'+key+r' (\S+)',block)
            return float(m[1]) if m else 0.
        at,skip=value('POSITION'),value('SOFFS')
        assert at>=0 and skip>=0 and value('LENGTH')+skip==2 and value('VOLPAN')==1
        offsets.append(round((at-skip)*44100))
        with wave.open(io.BytesIO(data[re.search(r'FILE "([^"]+)"',block)[1]])) as f:
            assert f.getframerate()==44100 and f.getnchannels()==2 and f.getsampwidth()==2
            samples=array.array('h',f.readframes(f.getnframes()))
        assert not any(samples[:round(skip*44100)*2])
        for i,s in enumerate(samples):
            dest=i+offsets[-1]*2
            if 0<=dest<len(stereo):stereo[dest]+=s
    assert offsets==expected
    return stereo
a=mix(original,[0,0])
b=mix(read('later'),[882,0])
c=mix(read('earlier'),[0,-882])
assert b[1764:]==c[:-1764]
print('PASS both directions agree within the common time window, WAVs intact, no nonzero samples skipped, exact undo.')
if len(sys.argv)>2:
    with wave.open(sys.argv[2],'wb') as f:
        f.setparams((2,2,44100,0,'NONE','NONE'))
        scale=17000/max(max(map(abs,x)) for x in (a,b))
        for x in (a,b):f.writeframes(array.array('h',(round(y*scale) for y in x+[0]*44100)).tobytes())
