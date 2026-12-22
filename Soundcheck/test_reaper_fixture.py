from reaper_fixture import FakeSession, inspect, insert, undo
import unittest
from copy import deepcopy

class AdapterTests(unittest.TestCase):
    def test_round_trip(self):
        for resolution in (480,960,1920):
            h=FakeSession(resolution)
            old=deepcopy(h.tracks)
            receipt=insert(h,inspect(h))
            self.assertEqual(h.tracks["track-2"],old["track-2"])
            [clip]=h.tracks[h.scratch]
            self.assertEqual((clip["start"],clip["end"],clip["qn"]),(0,8,True))
            observed=clip["take"]["notes"]
            self.assertEqual(len(observed),8)
            for row,step,v in zip(observed,[0,3,7,10,16,19,22,27],[108,49,86,118,101,36,78,124]):
                self.assertEqual(row,(False,False,resolution*step/4,resolution*(step/4+.125),9,36,v))
            undo(h,receipt)
            self.assertEqual(h.tracks,old)
            with self.assertRaises(RuntimeError):undo(h,receipt)

    def test_stale_or_busy(self):
        for change in [dict(project=object()),dict(revision=34),dict(selected=[]),
                       dict(selected=['track-2']),dict(selected=['track-1','track-2']),
                       *(dict(transport=state) for state in (1,2,4,5,6))]:
            h=FakeSession()
            proposal=inspect(h)
            vars(h).update(change)
            old=deepcopy(h.tracks)
            with self.assertRaises(RuntimeError):insert(h,proposal)
            self.assertEqual(h.tracks,old)
            self.assertIsNone(h.pending)

    def test_failure_rolls_back_only_our_changes(self):
        for fn in ['MIDI_GetNote','GetActiveTake','MIDI_InsertNote','MIDI_CountEvts','CreateNewMIDIItemInProj']:
            h=FakeSession()
            h.history.append(('previous',{}))
            old=deepcopy(h.tracks)
            if fn=='MIDI_GetNote':
                h.RPR_MIDI_GetNote=lambda *a:(True,None,0,False,False,0,120,9,36,1)
            elif fn=='MIDI_CountEvts':
                h.RPR_MIDI_CountEvts=lambda *a:(1,None,7,0,0)
            else:
                setattr(h,'RPR_'+fn,lambda *a:None)
            with self.assertRaises(RuntimeError):insert(h,inspect(h))
            self.assertEqual(h.tracks,old)
            self.assertEqual(h.history,[('previous',{})])
            self.assertIsNone(h.pending)

    def test_foreign_undo_guard(self):
        h=FakeSession()
        receipt=insert(h,inspect(h))
        with self.assertRaises(RuntimeError):insert(h,receipt)
        h.history.append(('unrelated',{}))
        with self.assertRaises(RuntimeError):undo(h,receipt)
        self.assertEqual(len(h.history),2)
        h.history.pop()
        take=h.tracks[h.scratch][0]['take']
        h.RPR_MIDI_InsertNote(take,False,False,5600,5700,9,44,112,False)
        with self.assertRaises(RuntimeError):undo(h,receipt)
        self.assertEqual(len(h.tracks[h.scratch][0]['take']['notes']),9)
        h.revision+=1
        with self.assertRaises(RuntimeError):undo(h,receipt)
        self.assertEqual(len(h.history),1)

    def test_not_live(self):
        with self.assertRaises(ValueError):inspect(object())

if __name__=='__main__':unittest.main()

