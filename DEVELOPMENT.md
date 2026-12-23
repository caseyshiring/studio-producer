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

## Timing analysis

[analysis.js](producer/analysis.js) reads each PCM channel independently, sums squares in 1 ms bins and caches the envelope per audio buffer. It finds fast rises over an adaptive floor, then traces the start back to a sample threshold. It reports the largest absolute sample in the first 40 ms after triggering. Rise time ends at that sample. Decay runs from the envelope crest to 12 consecutive bins below one tenth of the crest. An unresolved drop stays unknown. The 150 Hz low-pass and 2.2 kHz high-pass are first-order estimates over the first 80 ms. The bands describe the strike. Detection uses the broadband signal to avoid moving a transient to a filter-dependent peak.

[timing.js](producer/timing.js) compares a selected clip with one reference track. Look for a unique reference attack within 65 ms of each detected strike. Take the median reference time minus selected time separately for starts and peaks. Reject ambiguous or missing matches, slow or clipped candidates, a spread over 4 ms, a shift that worsens a pair beyond tolerance, or a clip-order violation. Leave differences within 1 ms alone. These thresholds are heuristics for sparse drums. Close double hits can merge. Missed quiet hits and bleed can give false matches. Sub-millisecond sample measurements do not establish perceptual accuracy.

The agent sees aggregate offsets, reasons and up to four example pairs. A proposal selects an available landmark. The browser recomputes eligibility for the current selection and uses the measured shift. It rejects simultaneous alignment and sound replacement or a second timing move. For negative placement, playback skips verified digital silence and the project stores a source offset with shorter item length. The WAV data stays intact.

Run these from the package root with the test dependencies described earlier.

- Run `node test-analysis.cjs` for 12 known offsets, opposing stereo channels, noise, ambiguous pairs and inconsistent peaks.
- Run `node test-timing.cjs` with Playwright for the demo and generated WAV imports. Run `python3 verify-timing.py DIRECTORY` with the printed folder to compare the exports. An optional second argument writes a listening example with shared gain. The browser test supplies a simulated chat proposal and a temporary clipboard.
- Run `node Guide/draw.cjs` with Playwright and macOS fonts to render the three README sketches.

Run `node Guide/readme.cjs` from the root with the marked package available to regenerate the browser guide after editing the README. The generated HTML needs no dependencies.
