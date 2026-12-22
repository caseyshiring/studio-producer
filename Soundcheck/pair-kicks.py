"""Fixture-specific MIDI/WAV proof. Run capture-kicks.cjs in a scratch copy first."""
from array import array
from hashlib import sha256
from pathlib import Path
import json, math, sys, wave, zipfile
from reaper_fixture import phrase, DIGEST

root=Path(__file__).resolve().parent
target=root/'kick-references'
midi=root/'B4-performance.mid'
master=root/'B4-comparison.wav'
titles=['A-original','B-steadier','C-softer']
rate=44100
def require(ok,detail):
    if not ok:
        raise ValueError(detail)

def load(path, frames):
    with wave.open(str(path),'rb') as w:
        require(w.getparams()[:5]==(1,2,rate,frames,'NONE'),f'WAV format: {path.name}')
        data=w.readframes(frames)
        require(len(data)==frames*2,'Truncated WAV')
        return data

def rms(buf):
    return math.sqrt(sum(x*x for x in buf)/len(buf))

def measure(pcm,positions,velocities):
    samples=array('h',pcm)
    if sys.byteorder!='little':
        samples.byteswap()
    # This specific synth is silent between all eight attacks. Segment the
    # waveform from samples alone, independently of the parsed MIDI grid.
    last=-rate
    starts=[]
    for i,x in enumerate(samples):
        if x:
            if i-last>rate//250:
                starts.append(i)
            last=i
    require(len(starts)==len(positions),'wrong transient count')
    offsets=[s-p for s,p in zip(starts,positions)]
    for i,d in enumerate(offsets):
        require(0<=d<=5,f'hit {i+1} onset differs by {d} samples')
    require(len(samples)-last-1>=rate//4,'missing end silence')
    peak=max(map(abs,samples))
    require(peak<32767,'clipped')
    level=[rms(samples[p:p+rate//10]) for p in positions]
    order=sorted(range(len(level)),key=velocities.__getitem__)
    require(all(level[i]<level[j] for i,j in zip(order,order[1:])),'velocity order lost')
    return dict(first_nonzero_offsets=offsets, first_100ms_rms=[round(v,2) for v in level],
                attack_5ms_rms=[round(rms(samples[p:p+220]),2) for p in positions],
                end_silence_frames=len(samples)-last-1,peak=peak)

def main():
    events=phrase()
    raw=midi.read_bytes()
    tempo=int.from_bytes(raw[26:29],'big')
    require(tempo==625000,'Unexpected tempo')
    frames=round(8*rate*tempo/1e6)
    positions=[math.floor(a*rate*tempo/1e6+.5) for a,*_ in events]
    velocities=[e[-1] for e in events]
    require(sha256(master.read_bytes()).hexdigest()=='5477b268852f2624e6e6757acc265136feec1d65c9ca8892b11c4bab657201b8','Wrong reference master')
    master_pcm=load(master,frames*3)
    target.mkdir(exist_ok=True)
    report=dict(midi_sha256=DIGEST, rate=rate, frames=frames, nominal_start_samples=positions,
                velocities=velocities, variants={})
    for i,title in enumerate(titles):
        pcm=(root/f'{i}.pcm').read_bytes()
        require(pcm==master_pcm[2*i*frames:2*(i+1)*frames],'PCM differs from master: '+title)
        path=target/(title+'.wav')
        with wave.open(str(path),'wb') as w:
            w.setparams((1,2,rate,0,'NONE',''))
            w.writeframes(pcm)
        require(load(path,frames)==pcm,'WAV readback changed')
        row=measure(pcm,positions,velocities)
        row['wav_sha256']=sha256(path.read_bytes()).hexdigest()
        # Delay only the fourth hit by exactly 10 ms. No file length, note
        # count or MIDI changes. Run the onset check, not the hash check.
        a,b=positions[3]*2,positions[4]*2
        require(not any(pcm[b-882:b]),'Shift would truncate audio')
        corrupted=pcm[:a]+bytes(882)+pcm[a:b-882]+pcm[b:]
        try:
            measure(corrupted,positions,velocities)
        except ValueError as err:
            require(str(err).startswith('hit 4 onset differs'),str(err))
            row['negative_control']=str(err)
        else:
            raise ValueError('Missed shifted hit')
        report['variants'][title]=row
        print(title,row['first_nonzero_offsets'],row['negative_control'])
    rows=list(report['variants'].values())
    require(len({r['wav_sha256'] for r in rows})==3,'Duplicate sound')
    require(all(c<a for a,c in zip(rows[0]['attack_5ms_rms'],rows[2]['attack_5ms_rms'])),'Soft attack mismatch')
    require(sha256(midi.read_bytes()).hexdigest()==DIGEST,'MIDI changed')
    (target/'checks.json').write_text(json.dumps(report,indent=2)+'\n')
    with zipfile.ZipFile(root/'Soundcheck-B4.zip','w',zipfile.ZIP_DEFLATED) as z:
        for path in [midi]+[target/(t+'.wav') for t in titles]:
            z.writestr(path.name,path.read_bytes())
    with zipfile.ZipFile(root/'Soundcheck-B4.zip') as z:
        require(len(z.namelist())==4 and z.testzip() is None,'Archive unreadable')
        require(z.read(midi.name)==raw,'Archive MIDI mismatch')
        for t in titles:
            require(z.read(t+'.wav')==(target/(t+'.wav')).read_bytes(),'Archive WAV mismatch')
if __name__=='__main__':
    main()
