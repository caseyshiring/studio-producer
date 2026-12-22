# Package notes

Everything needed for local playback is included. The source remains editable. No build step is required to play.

- Start Here.html is built from producer/page.html, producer/desk.js and producer/chat.js with the synth, validator and ZIP writer shared with Take Room. Run `python3 build.py` at the root to rebuild both HTML pages.
- The Chat directory defines the browser agent's role. Selection.json describes the controls currently supported. Proposal.json may combine relative timing, gain, kick character, snare space and return amount in one edit. The desktop browser checks the selection ID, ranges and neighbor order. It never executes code from the reply. Only the user keeps an audition. Later edits use the current kept clip.
- Assistant is a separate workflow for REAPER 7. Its session files and text proposals do not interchange with Chat. The action only permits a bounded track or item level adjustment or whole-item movement after review. Do not use it on a live recording.
- band/source contains Take Room and its test fixtures. Soundcheck preserves the earlier pad, routing, MIDI readback, listening and preview experiments. The dormant inspection script in Soundcheck/reaper is research material. Only the documented studio and pad setup actions are intended for trial use.

## Checks

Use Node 23 or newer, Python 3.9+, and Lua 5.3 via texlua for the corresponding checks. Browser tests use Playwright with a separate Chrome profile. No packages are required for normal standalone use.

- Run `node test-package.cjs` from the root with Playwright available. Run `python3 verify-export.py DIRECTORY` with the temporary folder it prints. An optional second test input is a JSON proposal for a room edit with a timing adjustment. Supply the same proposal path to both commands.
- Run `node band/source/test-audio.cjs` and `node --test band/source/test-export.cjs` for the shared audio renderer and MIDI export.
- Run `texlua mock.lua.test --kit` in band/native. For the other action, in producer create an empty .agents/scratch/rehearsal directory and run `texlua test.lua`. Neither check launches REAPER.
- In Soundcheck run `python3 -B -m unittest test_routing test_reaper_fixture`, `node test-replay.cjs` and `node --test pad.test.cjs` for the earlier routing, MIDI and mapping checks. Use disposable folders for experiments that write files.

The integrated test exercises a 132 BPM demo transfer, sound changes, a combined proposal, stale and invalid replies, undo, WAV import and project exports. It simulates the folder picker and file handles. Real folder permissions, hardware, live recording latency and the new REAPER action in a running host remain unverified. The included [earlier virtual MIDI results](band/checks/REAPER-786.txt) apply to the drum kit setup only.
