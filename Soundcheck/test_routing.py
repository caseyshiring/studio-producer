import unittest, math
from dataclasses import replace
from routing import State, Input, preview, simulate

class Routes(unittest.TestCase):
    def setUp(self):
        self.g=Input('di','Guitar',(2,))
        self.state=State('demo',3,(Input('mic','Voice',(1,)),self.g))
        self.request='Record guitar with a click.'
        self.samples={('di',2):tuple(.4*math.sin(i*2*math.pi*110/8000) for i in range(5000)),('mic',1):(.2,)*5000}
    def test_click_never_printed(self):
        for mode in ('direct','software','off'):
            s=replace(self.state,monitoring=mode)
            on=preview(self.request,s)
            off=preview('Please record my mono guitar without the metronome',s)
            a,c=simulate(on,s,self.samples)
            b,d=simulate(off,s,self.samples)
            self.assertEqual(a,b)
            self.assertEqual(a,(self.samples['di',2],))
            self.assertNotEqual(c,d)
            self.assertEqual(d[0],(0,)*5000 if mode=='off' else a[0])
            self.assertEqual(c[0][100:],d[0][100:])
            self.assertFalse(s.click)
    def test_wrong_target_or_compound(self):
        for phrase in ['record vocals with click','record guitar','record guitar with click and erase last take','do not record guitar with a click','record stereo guitar with click']:
            with self.assertRaises(ValueError):preview(phrase,self.state)
    def test_no_guess(self):
        for props in [dict(transport='recording'),dict(armed=('vocal',)),dict(monitoring='unknown'),dict(inputs=(self.g,self.g)),dict(inputs=()),dict(inputs=(replace(self.g,available=False),))]:
            with self.assertRaises(ValueError):preview(self.request,replace(self.state,**props))
    def test_state_changed(self):
        p=preview(self.request,self.state)
        for props in [dict(inputs=()),dict(revision=4),dict(session='new'),dict(transport='playing')]:
            with self.assertRaises(ValueError):simulate(p,replace(self.state,**props),self.samples)
    def test_stereo_order(self):
        s=replace(self.state,inputs=(Input('di','Guitar',(3,2)),))
        p=preview('Record stereo guitar with click',s)
        self.samples['di',3]=(-.3,)*5000
        take,_=simulate(p,s,self.samples)
        self.assertEqual(take,(self.samples['di',3],self.samples['di',2]))
    def test_preview_description(self):
        text=preview(self.request,self.state).describe()
        for value in ('Voice, Guitar','Guitar input 2','Count-in: none','simulated headphone bus'):
            self.assertIn(value,text)
    def test_bad_signal(self):
        for sample in (0,1,-1,float('nan'),.95):
            with self.assertRaises(ValueError):
                simulate(preview(self.request,self.state),self.state,{('di',2):(sample,)*5000})
if __name__=='__main__':unittest.main()

