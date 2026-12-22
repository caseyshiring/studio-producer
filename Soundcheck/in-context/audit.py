"""Independent PCM check against archived renders and aligned dry samples."""
from pathlib import Path
import io, sys, wave, zipfile, math, struct
def samples(raw,rate,frames):
    with wave.open(io.BytesIO(raw)) as w:
        if w.getparams()[:5] != (1,2,rate,frames,'NONE'):
            raise ValueError('format')
        return struct.unpack('<%dh'%frames,w.readframes(frames))
def check(ok,msg):
    if not ok: raise ValueError(msg)
def scaled(v):
    # integer round-to-even at 3/4 scale
    q, rem = divmod(3*v,4)
    return q + (rem > 2 or (rem == 2 and q % 2 == 1))
def audit(root, dest):
    full = samples((dest/'guitar-kick-ab.wav').read_bytes(),44100,441000)
    cue = samples((root/'headphones-then-take.wav').read_bytes(),48000,240000)
    with zipfile.ZipFile(root/'B4-edits.zip') as archive:
        drums = tuple(samples(archive.read('A-original-'+n+'.wav'),44100,220500)
                      for n in ('original','soft'))
    guitar = tuple(x-scaled(y) for x,y in zip(full,drums[0]+drums[1]))
    check(guitar == guitar[:110250]*4,'different accompaniment')
    # At every 147th output frame the 48 kHz source coordinate is integral.
    # The filter changes amplitudes slightly. Compare errors against both halves.
    aligned = guitar[:110250:147]
    errors = []
    for section in (cue[:120000],cue[120000:]):
        residuals = [x-.75*y for x,y in zip(aligned,section[::160])]
        errors.append(math.sqrt(sum(x*x for x in residuals)/len(residuals)))
    check(errors[1]<2 and errors[0]>10*errors[1],'dry timing or source')
    print('750 common sample times. Error RMS vs cue %.3f, vs dry %.3f PCM units.'%tuple(errors))
    a,b=full[:220500],full[220500:]
    check(a[:68906]==b[:68906] and a[89192:]==b[89192:] and a!=b,'spill or absent change')
    check(max(map(abs,full)) < 32767,'clipped')
    for width in (4410,20286):
        energy = [sum(x*x for x in p[68906:68906+width]) for p in (a,b)]
        print(width,'frames, B minus A %.3f dB'%(10*math.log10(energy[1]/energy[0])))
    print('PASS. Archive subtraction yields four identical guitar bars.')
if __name__=='__main__':
    audit(*map(Path,sys.argv[1:]))
