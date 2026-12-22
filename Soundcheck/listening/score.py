"""Score saved AP-21 predictions. Never call the detector from this process."""
from pathlib import Path
import hashlib,io,json,struct,sys,wave,zipfile

def sha(b):
    return hashlib.sha256(b).hexdigest()

def check(ok,label):
    if not ok: raise ValueError(label)

def decode(buf,rate):
    # Only the fixed-format AP-09 archive is supported.
    ppq=int.from_bytes(buf[12:14],'big')
    usec=int.from_bytes(buf[26:29],'big')
    check((ppq,usec)==(480,625000),'timing metadata')
    stream=iter(buf[37:])
    def delta():
        value=0
        for b in stream:
            value=value*128+(b&127)
            if b<128: return value
        raise ValueError('truncated MIDI')
    hits=[]
    tick=0
    for i in range(8):
        tick+=delta()
        check((next(stream),next(stream))==(153,36),'note on')
        velocity=next(stream)
        denom=ppq*1000000
        frame=(tick*usec*rate+denom//2)//denom
        hits.append((frame,velocity,tick))
        gate=delta()
        check(gate==60 and (next(stream),next(stream),next(stream))==(137,36,0),'release')
        tick+=gate
    check(tick+delta()==8*ppq and bytes(stream)==bytes.fromhex('ff2f00'),'end')
    return hits,usec/ppq/1000

def first_active(z,label,frame,rate):
    with wave.open(io.BytesIO(z.read('A-original-'+label+'.wav')),'rb') as w:
        check(w.getparams()[:3]==(1,2,rate),'archive format')
        w.setpos(frame)
        samples=struct.unpack('<128h',w.readframes(128))
        return frame+next(i for i,v in enumerate(samples) if v)

def score(root,artifact):
    raw=artifact.read_bytes()
    print('Prediction SHA256',sha(raw))
    record=json.loads(raw)
    check(record['detector_sha256']==sha(Path(__file__).with_name('detect.py').read_bytes()),'detector drift')
    pairs=record['pairs']
    check(len(pairs)==2,'expected two pairs')
    archive=(root/'B4-edits.zip').read_bytes()
    check(sha(archive)=='469ec7c141e80c783823b14691469b5e74fde411b4b9f37a8421010ef9f8dfce','archive drift')
    with zipfile.ZipFile(io.BytesIO(archive)) as z:
        for label,name in [('late','timing/fourth-kick-timing.wav'),('soft','in-context/guitar-kick-ab.wav')]:
            entry=pairs[sha((root/name).read_bytes())]
            rate=entry['rate']
            check(rate==44100 and entry['pass_length']==5*rate,'rate or length')
            pred=entry['prediction']
            before,ms_tick=decode(z.read('original.mid'),rate)
            after,_=decode(z.read(label+'.mid'),rate)
            changed=[i for i,pair in enumerate(zip(before,after)) if pair[0]!=pair[1]]
            check(len(changed)==1,'not a single hit')
            idx=changed[0]
            a,va,ta=before[idx]
            b,vb,tb=after[idx]
            print(label,'reference hit',idx+1,'velocity',va,'to',vb,'frames',a,'to',b)
            if label=='late':
                check(b>a and va==vb,'timing reference')
                check(pred['verdict']=='shift','did not detect shift')
                off=pred['frames']-(b-a)
                print('Detected shift %+d frames, %.6f ms. Sampled shift error %+d frames.' %
                      (pred['frames'],pred['ms'],off))
                print('MIDI delay %.6f ms. Error relative to MIDI %+.6f ms.' %
                      ((tb-ta)*ms_tick,pred['ms']-(tb-ta)*ms_tick))
                found=(pred['first_active_a'],pred['first_active_b'])
                signal=(first_active(z,'original',a,rate),first_active(z,label,b,rate))
                print('Predicted first active frames',found,'archived first nonzero frames',signal)
                print('Offsets from MIDI start frames',found[0]-a,found[1]-b)
                check(off==0 and signal==found and found[1]-found[0]==pred['frames'],'timing mismatch')
            else:
                check(a==b and va>vb,'strength reference')
                check(pred['verdict']=='no_exact_shift' and 'frames' not in pred,'false movement or inconclusive')
                print('Control: no exact shift, no delay reported. Does not classify the change.')
    print('PASS two archived synthetic comparisons. No general accuracy estimate.')
if __name__=='__main__': score(*map(Path,sys.argv[1:]))
