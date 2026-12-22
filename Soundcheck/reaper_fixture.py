"""AP-03: Python ReaScript contract probe, deliberately offline.
Only FakeSession is accepted. No REAPER import, command bridge or project file.
Time is expressed in project quarter notes, not fixed host ticks.
"""
from dataclasses import dataclass
from copy import deepcopy
from pathlib import Path
from hashlib import sha256

LABEL = "Soundcheck B4 fixture"
DIGEST = "a589641e9a6547515477af973bddd603e8b1e788fe5b3e47304642ef7ce30cda"

def phrase():
    """Decode only the fixed AP-01 fixture, never a user-supplied MIDI file."""
    data = Path(__file__).with_name("B4-performance.mid").read_bytes()
    if sha256(data).hexdigest() != DIGEST:
        raise ValueError("Unexpected MIDI fixture")
    offset, tick, events = 37, 0, []
    while len(events) < 8:
        delta = 0
        while True:
            b = data[offset]
            offset += 1
            delta = delta * 128 + (b & 127)
            if b < 128:
                break
        tick += delta
        status, pitch, velocity, length = data[offset:offset+4]
        events.append((tick/480, (tick+length)/480, status & 15, pitch, velocity))
        offset += 7
        tick += length
    return tuple(events)

@dataclass(frozen=True)
class Ticket:
    project: object
    track: str
    revision: int

def inspect(host):
    if type(host) is not FakeSession:
        raise ValueError("Only a disposable fixture is allowed")
    project, _, _, _ = host.RPR_EnumProjects(-1, "", 1024)
    if host.RPR_GetPlayStateEx(project) != 0:
        raise RuntimeError("Transport not stopped")
    track = host.RPR_GetSelectedTrack(project, 0)
    if not track or host.RPR_GetSelectedTrack(project, 1) or track != host.scratch:
        raise RuntimeError("Select only the disposable track")
    return Ticket(project, track, host.RPR_GetProjectStateChangeCount(project))

def undo(host, receipt):
    if inspect(host) != receipt or host.RPR_Undo_CanUndo2(receipt.project) != LABEL:
        raise RuntimeError("Undo target has changed")
    host.RPR_Undo_DoUndo2(receipt.project)

def insert(host, proposal):
    if inspect(host) != proposal or host.RPR_CountTrackMediaItems(proposal.track):
        raise RuntimeError("Stale proposal or occupied track")
    events = phrase()
    project = proposal.project
    host.RPR_Undo_BeginBlock2(project)
    try:
        item = host.RPR_CreateNewMIDIItemInProj(proposal.track, 0, 8, True)
        if not item:
            raise RuntimeError("Cannot create clip")
        take = host.RPR_GetActiveTake(item)
        if not take:
            raise RuntimeError("Missing MIDI take")
        expected = []
        for start, end, channel, pitch, velocity in events:
            a = host.RPR_MIDI_GetPPQPosFromProjQN(take, start)
            b = host.RPR_MIDI_GetPPQPosFromProjQN(take, end)
            expected.append((False, False, a, b, channel, pitch, velocity))
            if not host.RPR_MIDI_InsertNote(take, *expected[-1], True):
                raise RuntimeError("Insert failed")
        host.RPR_MIDI_Sort(take)
        ok, _, count, cc, sysex = host.RPR_MIDI_CountEvts(take, 0, 0, 0)
        if not ok or (count,cc,sysex) != (len(expected),0,0):
            raise RuntimeError("Event count mismatch")
        for i, row in enumerate(expected):
            result = host.RPR_MIDI_GetNote(take, i, False, False, 0., 0., 0, 0, 0)
            if not result[0] or tuple(result[3:]) != row:
                raise RuntimeError("Note readback mismatch")
    except Exception:
        host.RPR_Undo_EndBlock2(project, LABEL, -1)
        if host.RPR_GetProjectStateChangeCount(project) != proposal.revision:
            receipt = inspect(host)
            if receipt.project is not project or receipt.track != proposal.track:
                raise RuntimeError("Project changed during edit")
            undo(host, receipt)
        raise
    host.RPR_Undo_EndBlock2(project, LABEL, -1)
    return inspect(host)

class FakeSession:
    """Tiny, synchronous in-memory subset of the REAPER Python API."""
    def __init__(self, ppq=960):
        self.project = object()
        self.scratch = "track-1"
        self.selected = [self.scratch]
        self.tracks = {self.scratch: [], "track-2": [{"audio": "unchanged"}]}
        self.revision = self.transport = 0
        self.ppq = ppq
        self.history = []
        self.pending = None

    def RPR_EnumProjects(self, index, name, size):
        return self.project,index,name,size
    def RPR_GetSelectedTrack(self, project, i):
        return self.selected[i] if 0 <= i < len(self.selected) else None
    def RPR_GetProjectStateChangeCount(self, project):
        return self.revision
    def RPR_GetPlayStateEx(self, project):
        return self.transport
    def RPR_CountTrackMediaItems(self, track):
        return len(self.tracks[track])
    def RPR_Undo_BeginBlock2(self, project):
        if self.pending is not None:
            raise RuntimeError("Nested edit")
        self.pending = deepcopy(self.tracks)
    def RPR_Undo_EndBlock2(self, project, label, flags):
        if self.pending != self.tracks:
            self.history.append((label, self.pending))
        self.pending = None
    def RPR_Undo_CanUndo2(self, project):
        return self.history[-1][0] if self.history else None
    def RPR_Undo_DoUndo2(self, project):
        _, self.tracks = self.history.pop()
        self.revision += 1
    def RPR_CreateNewMIDIItemInProj(self, track, start, end, qn):
        item = dict(start=start,end=end,qn=qn,take={'notes':[]})
        self.tracks[track].append(item)
        self.revision += 1
        return item
    def RPR_GetActiveTake(self, item):
        return item['take']
    def RPR_MIDI_GetPPQPosFromProjQN(self, take, time):
        return time*self.ppq
    def RPR_MIDI_InsertNote(self, take, selected, muted, a, b, channel, note, v, no_sort):
        self.revision += 1
        take['notes'].append((selected, muted, a, b, channel, note, v))
        return True
    def RPR_MIDI_Sort(self, take):
        self.revision += 1
        take['notes'].sort(key=lambda row: row[2])
    def RPR_MIDI_CountEvts(self,take,*_):
        return 1,take,len(take['notes']),0,0
    def RPR_MIDI_GetNote(self,take,i,*_):
        return (True,take,i,*take['notes'][i])

