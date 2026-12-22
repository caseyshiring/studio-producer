"""AP-04. Pure dry run, no device, filesystem, network or DAW access."""
from dataclasses import dataclass
import math
import re

@dataclass(frozen=True)
class Input:
    id: str
    label: str
    channels: tuple
    available: bool = True

@dataclass(frozen=True)
class State:
    session: str
    revision: int
    inputs: tuple
    click: bool = False
    transport: str = 'stopped'
    monitoring: str = 'direct'
    armed: tuple = ()
    bpm: int = 96

@dataclass(frozen=True)
class Plan:
    snapshot: State
    source: Input
    click: bool
    destination: str = 'New guitar take'

    def describe(self):
        layout = 'mono' if len(self.source.channels)==1 else 'stereo'
        click = f'simulated headphone bus at {self.snapshot.bpm} BPM' if self.click else 'off'
        available = ', '.join(x.label for x in self.snapshot.inputs if x.available)
        channels = ', '.join(map(str,self.source.channels))
        return (f'Preview only. Available: {available}. '
                f'{self.source.label} input {channels} → {self.destination} ({layout}). '
                'Count-in: none in this simulation. '
                f'Monitor: {self.snapshot.monitoring}, unchanged. Click: {click}. '
                'No track armed or recorded.')

def preview(request, state):
    phrase=' '.join(request.lower().split()).rstrip('.')
    match=re.fullmatch(r'(?:please )?record (?:my )?(?:(mono|stereo) )?guitar (with|without) (?:a |the )?(?:click|metronome)',phrase)
    if not match:
        raise ValueError('Ask for a guitar recording with or without a click')
    if not state.session or state.transport!='stopped' or state.armed:
        raise ValueError('Session not idle or another track armed')
    if state.monitoring not in ('off','direct','software'):
        raise ValueError('Monitoring path is uncertain')
    if type(state.bpm) is not int or not 30<=state.bpm<=240:
        raise ValueError('Unsupported tempo')
    width=2 if match[1]=='stereo' else 1
    candidates=[x for x in state.inputs if x.available and x.label.casefold()=='guitar' and len(x.channels)==width]
    if len(candidates)!=1:
        raise ValueError('Need one identifiable guitar input in the requested format')
    source=candidates[0]
    if not source.id or sum(x.id==source.id for x in state.inputs)!=1 or len(set(source.channels))!=width or any(type(n) is not int or n<=0 for n in source.channels):
        raise ValueError('Ambiguous device or channels')
    return Plan(state,source,match[2]=='with')

def simulate(plan, state, inputs, sample_rate=8000):
    """One synthetic beat with a mock direct-monitor return and a separate cue bus."""
    if state!=plan.snapshot:
        raise ValueError('State changed. Discard preview')
    frames=round(sample_rate*60/state.bpm)
    takes=[]
    for ch in plan.source.channels:
        signal=tuple(inputs[plan.source.id,ch])
        if len(signal)!=frames or not all(math.isfinite(x) and abs(x)<1 for x in signal) or not any(signal):
            raise ValueError('Missing, silent or clipped signal')
        takes.append(signal)
    click=tuple(.2*math.sin(2*math.pi*1000*i/sample_rate) if plan.click and i<sample_rate//80 else 0. for i in range(frames))
    cue=tuple(tuple((0 if state.monitoring=='off' else v)+c for v,c in zip(t,click)) for t in takes)
    if any(abs(x)>=1 for channel in cue for x in channel):
        raise ValueError('Monitor mix clips')
    return tuple(takes),cue

