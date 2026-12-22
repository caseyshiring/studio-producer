"""Offline AP-18. Stage only synthetic AP-09 sources or check the saved comparison."""
import io, math, sys, zipfile
from pathlib import Path

root, dest = map(Path, sys.argv[2:])
sys.path.insert(0, str(root/'in-context'))
from compare import BAR, PASS, RATE, digest, guitar, pcm, require

def inputs():
    archive = (root/'B4-edits.zip').read_bytes()
    require(digest(archive)=='469ec7c141e80c783823b14691469b5e74fde411b4b9f37a8421010ef9f8dfce','AP-09 archive')
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        for name in ('original','late'):
            yield name+'.mid', z.read(name+'.mid')
            yield name+'.wav', z.read('A-original-'+name+'.wav')

def stage():
    dry = (root/'headphones-then-take.wav').read_bytes()
    require(digest(dry)=='e99352549d9f6cb2823e8f78a2cdd080a179c634c6169693a23b6c362dabddb7','dry source')
    bar = guitar(pcm(dry,48000,240000)[120000:])
    if sys.byteorder=='big':
        bar.byteswap()
    for name, data in [*inputs(),('dry.pcm',bar.tobytes())]:
        with (dest/name).open('xb') as f:
            f.write(data)

def decode(data):
    # Independent check of the archived constant-tempo MIDI, positive half-up rounding.
    ppq=int.from_bytes(data[12:14],'big')
    usec=int.from_bytes(data[26:29],'big')
    require((ppq,usec)==(480,625000),'unexpected time base')
    tick=0
    it=iter(data[37:])
    def delta():
        n=0
        for b in it:
            n=128*n+(b&127)
            if b<128: return n
        raise ValueError('truncated')
    notes=[]
    for i in range(8):
        tick+=delta()
        require((next(it),next(it))==(153,36),'wrong note')
        v=next(it)
        denom=ppq*1000000
        frame=(tick*usec*RATE+denom//2)//denom
        notes.append((tick,frame,v))
        length=delta()
        require(length==60 and (next(it),next(it),next(it))==(137,36,0),'gate')
        tick+=length
    require(tick+delta()==8*ppq and bytes(it)==bytes.fromhex('ff2f00'),'end')
    return notes

def audit():
    src=dict(inputs())
    ref=(root/'in-context/guitar-kick-ab.wav').read_bytes()
    require(digest(ref)=='de2c14d9d46520ae477c9d5ddad64866ed62d57b427b04825629a4cfaa3c6b8e','AP-15 mix')
    raw=(dest/'fourth-kick-timing.wav').read_bytes()
    both=pcm(raw,RATE,2*PASS)
    require(both[:PASS]==pcm(ref,RATE,2*PASS)[:PASS],'AP-15 original differs')
    notes=[decode(src[n+'.mid']) for n in ('original','late')]
    changed=[i for i,(a,b) in enumerate(zip(*notes)) if a!=b]
    require(changed==[3] and notes[0][3][2]==notes[1][3][2]==118,'unexpected edit')
    span=round(RATE*0.46)
    affected=set()
    residuals=[]
    for j,n in enumerate(('original','late')):
        tick,start,velocity=notes[j][3]
        affected.update(range(start,start+span))
        kick=pcm(src[n+'.wav'],RATE,PASS)
        part=both[PASS*j:PASS*(j+1)]
        residuals.append([x-round(y*3/4) for x,y in zip(part,kick)])
        peak=max(map(abs,part))
        require(peak<32768*10**(-1/20),'headroom')
        print(n,'tick',tick,'frame',start,'end exclusive',start+span,
              'velocity',velocity,'sample peak %.3f dBFS'%(20*math.log10(peak/32768)))
    require(residuals[0]==residuals[1]==residuals[0][:BAR]*2,'guitar changed')
    delta={i for i in range(PASS) if both[i]!=both[PASS+i]}
    require(delta and delta<=affected,'outside union or no difference')
    print('Independent MIDI audit:',len(delta),'different,',PASS-len(affected),
          'outside union, zero spill. Four identical guitar bars. Original equals AP-15.')
    print('SHA256',digest(raw))
    print('PASS offline sample checks only.')
if sys.argv[1]=='stage': stage()
elif sys.argv[1]=='audit': audit()
else: raise ValueError('stage or audit')

