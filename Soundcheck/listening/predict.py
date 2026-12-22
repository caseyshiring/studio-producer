"""Run on paired mono WAVs. Save raw predictions before any scoring."""
import io,json,sys,wave,hashlib,struct
from pathlib import Path
from detect import detect

def sha(data):
    return hashlib.sha256(data).hexdigest()

def predict(raw):
    with wave.open(io.BytesIO(raw),'rb') as w:
        n=w.getnframes()
        if w.getnchannels()!=1 or w.getsampwidth()!=2 or n%2:
            raise ValueError('requires equal passes of 16-bit mono audio')
        rate=w.getframerate()
        data=struct.unpack('<%dh'%n,w.readframes(n))
    a,b=data[:n//2],data[n//2:]
    # The detector sees two tuples and a rate, even when the caller knows filenames.
    return dict(rate=rate,pass_length=len(a),prediction=detect(a,b,rate))

if __name__=='__main__':
    dest=Path(sys.argv[1])
    sources=[Path(p).read_bytes() for p in sys.argv[2:]]
    results={sha(raw):predict(raw) for raw in sources}
    if len(results)!=len(sources): raise ValueError('duplicate input')
    record={'detector_sha256':sha(Path(__file__).with_name('detect.py').read_bytes()),
            'pairs':results}
    with dest.open('x') as f: json.dump(record,f,indent=2,sort_keys=True);f.write('\n')
    print('Unscored predictions SHA256',sha(dest.read_bytes()))
