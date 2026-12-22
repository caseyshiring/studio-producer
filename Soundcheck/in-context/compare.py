"""AP-15. Python 3 standard library. Run with the AI Producer root and empty output directory."""
import hashlib, io, json, math, sys, wave, zipfile
from array import array
from pathlib import Path

RATE, BAR, PASS = 44100, 110250, 220500
START, END = 68906, 68906 + 20286
def require(test, msg):
    if not test:
        raise ValueError(msg)

def pcm(data, rate, frames):
    with wave.open(io.BytesIO(data), 'rb') as wav:
        require(wav.getparams()[:5] == (1, 2, rate, frames, 'NONE'), 'format')
        samples = array('h', wav.readframes(frames))
        if sys.byteorder == 'big':
            samples.byteswap()
        require(len(samples) == frames, 'truncated')
        return samples

def digest(data):
    return hashlib.sha256(data).hexdigest()

def guitar(dry):
    # 147 output frames per 160 input frames. Symmetric, zero-delay low-pass
    # kernel with a Blackman window. Wrap only within the isolated dry bar.
    require(len(dry) == 120000, 'dry length')
    kernels = []
    for phase in range(147):
        row = []
        for n in range(-47, 49):
            x = n - phase / 147
            window = 0.42 + 0.5*math.cos(math.pi*x/48) + 0.08*math.cos(math.pi*x/24)
            row.append(window * (0.86 if x == 0 else math.sin(math.pi*0.86*x)/(math.pi*x)))
        norm = sum(row)
        kernels.append([v/norm for v in row])
    bar = array('h')
    for i in range(BAR):
        base, phase = divmod(i*160, 147)
        sample = sum(dry[(base-47+k) % len(dry)]*w for k,w in enumerate(kernels[phase]))
        bar.append(round(0.75*sample))
    return bar

def verify(mix, kick, bar):
    require(len(mix) == len(kick) == PASS*2 and len(bar) == BAR, 'duration')
    require(max(map(abs,mix)) < 32768*10**(-1/20), 'less than 1 dB sample headroom')
    # Infer the accompaniment from the saved output and the reference kick.
    residual = [x-round(3*y/4) for x,y in zip(mix,kick)]
    for n in range(4):
        require(residual[n*BAR:(n+1)*BAR] == list(bar), 'accompaniment or gain')
    require(mix[:START] == mix[PASS:PASS+START] and mix[END:PASS] == mix[PASS+END:], 'spill')
    require(mix[START:END] != mix[PASS+START:PASS+END], 'no edit')
    for i in range(PASS):
        require(mix[i+PASS]-mix[i] == round(3*kick[i+PASS]/4)-round(3*kick[i]/4), 'wrong difference')

def rms_db(samples):
    return 10*math.log10(sum(x*x for x in samples)/len(samples)/32768**2)

def main(root, out):
    raw = (root/'headphones-then-take.wav').read_bytes()
    ab = (root/'apple-edit/before-after.wav').read_bytes()
    require(digest(raw) == 'e99352549d9f6cb2823e8f78a2cdd080a179c634c6169693a23b6c362dabddb7', 'guitar source')
    require(digest(ab) == 'ec87d244dbd89982d4f00b8ae0d2a012b6f6875f09215dd956644fb4e7bb4c0a', 'kick source')
    print('Cue/dry source SHA256',digest(raw))
    print('Kick pair SHA256',digest(ab))
    bar = guitar(pcm(raw,48000,240000)[120000:])
    kick = pcm(ab,RATE,PASS*2)
    with zipfile.ZipFile(root/'B4-edits.zip') as refs:
        for n, version in enumerate(('original','soft')):
            ref = pcm(refs.read('A-original-'+version+'.wav'),RATE,PASS)
            require(kick[n*PASS:(n+1)*PASS] == ref, 'AP09 mismatch')
    p = json.loads((root/'relative-edit/proposal.json').read_text())
    require((p['target']['ordinal'], p['target']['velocity'], p['reference']['ordinal'],
             p['reference']['velocity'], p['newVelocity']) == (4,118,2,49,49), 'proposal')
    require(round(p['target']['tick']/p['ppq']*60/96*RATE) == START, 'start frame')
    print('Exact AP09 original and soft, AP12 target 118 to 49. Original onset grid checked below.')
    for n in (0,PASS):
        for step in (0,3,7,10,16,19,22,27):
            t = n + math.floor(step*PASS/32 + 0.5)
            require((t==0 or kick[t-1]==0) and kick[t]==0 and kick[t+1]!=0, 'onset')
    mix = array('h',(round(0.75*x)+bar[i%BAR] for i,x in enumerate(kick)))
    verify(mix,kick,bar)
    buf = io.BytesIO()
    if sys.byteorder == 'big':
        mix.byteswap()
    with wave.open(buf,'wb') as w:
        w.setparams((1,2,RATE,0,'NONE',''))
        w.writeframes(mix.tobytes())
    dest = out/'guitar-kick-ab.wav'
    with dest.open('xb') as f:
        f.write(buf.getvalue())
    saved = dest.read_bytes()
    result = pcm(saved,RATE,2*PASS)
    verify(result,kick,bar)
    print('Output SHA256',digest(saved))
    print('441000 frames mono 16-bit 44100 Hz. Four identical 110250-frame guitar residuals.')
    print('Both passes: 0.75 per stem, rounded before sum. No limiter or normalization.')
    changed = [i for i in range(PASS) if result[i]!=result[PASS+i]]
    print('Changed samples',len(changed),'first/last',changed[0],changed[-1],
          'unchanged outside [68906,89192)',PASS-(END-START))
    for n,label in ((0,'A'),(PASS,'B')):
        part = result[n:n+PASS]
        print(label,'peak dBFS %.3f, fourth hit RMS dBFS %.3f, first 100 ms RMS dBFS %.3f, kick-only RMS dBFS %.3f' %
              (20*math.log10(max(map(abs,part))/32768),rms_db(part[START:END]),
               rms_db(part[START:START+4410]),rms_db([round(.75*x) for x in kick[n+START:n+END]])))
    for label,idx in [('unrelated hit',PASS+100),('inside edit',PASS+START+500),('tail',PASS+END)]:
        bad = result[:]
        bad[idx] += 1
        try:
            verify(bad,kick,bar)
        except ValueError as exc:
            print('Rejected one-unit change',label,str(exc))
        else:
            raise ValueError('missed corruption')
    print('PASS. Sample peak only. No human preference or hardware claim.')

if __name__ == '__main__':
    main(*map(Path,sys.argv[1:]))

