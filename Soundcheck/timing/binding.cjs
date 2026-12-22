'use strict';
// Negative compatibility probe only. No change to AP-17's accepted source or request.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const [root,scratch]=process.argv.slice(2).map(s=>path.resolve(s));
const read=name=>fs.readFileSync(path.join(scratch,name));
const {previewSession}=require(path.join(root,'preview/preview.cjs'));
const {request,session,revision,selection,transport}=require(path.join(root,'relative-edit/proposal.json'));
const state={request,session,revision,selection,transport,midi:read('original.mid')};
const late={...state,midi:read('late.mid')};
const s=previewSession();
assert.throws(()=>s.propose(late),/no verified mix/);
assert.throws(()=>s.preview(s.propose(state),late),/no verified mix/);
assert.throws(()=>s.preview(s.propose(state),state,read('fourth-kick-timing.wav')),/wrong audio/);
const h=s.preview(s.propose(state),state);
assert.throws(()=>s.deliver(h,late),/no verified mix/);
const valid=s.deliver(s.preview(s.propose(state),state),state);
assert(valid.wav.equals(fs.readFileSync(path.join(root,'in-context/guitar-kick-ab.wav'))));
console.log('AP-17 refused late source at all three stages and refused timing audio for the softer request. AP-15 still exact.');
