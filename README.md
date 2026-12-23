# Studio Producer + Take Room

Record a drum part or bring in separate tracks. Studio Producer measures the hits, lets you compare a change in the mix, and saves a new REAPER project. You decide which version feels better.

Unzip the package, keep the folder together and open [Start Here.html](Start%20Here.html) in desktop Chrome on a Mac. Start at low volume. Playback, recording on the pads, waveform analysis and export work locally. Chat and REAPER are optional.

## Hear it first

Choose **Try drum timing**. The kick comes in a little early on three backbeats. Choose **Line up attacks**, then **Hear A / B**. A plays the take as recorded. B moves the kick against the snare. Listen for whether the drums land together or lose some bounce. Choose **Keep** or **Discard**. You can undo a kept edit.

For a quick listen without the app, [play a separate five-second example](Listen/Tighter%20drums.wav). The second pass starts at 2.5 seconds. Both passes use the same levels.

## Find your starting point

A pad performance gives you each strike separately. A WAV recording gives you one clip per file. That difference determines what will move.

![Studio map showing pad takes and WAVs entering the desk, the chat round trip and the project export](Guide/Studio.png)

| I want to… | Where to start | What to keep |
| --- | --- | --- |
| Play a part on 16 pads, keys or a MIDI controller | [Take Room](band/README.md) | Save the take as JSON for further editing. Use the editable MIDI export to change notes or instruments in REAPER. |
| Tighten the drums on a recording | Open WAV tracks in Studio Producer | Select the track to move. Choose the reference under Compare timing. |
| Edit one hit in a performance | Open Take Room file in Studio Producer | Each used pad has a track. Pick a hit for timing, level or available sound edits. |
| Talk through an idea | [Producer chat](Chat/AGENTS.md) | Preview a suggestion in the browser. You decide what to keep. |
| Explore the kit and routing | [Pad lab](Soundcheck/soundcheck.html) and [listening examples](Listen/) | Try sounds and simulated routing without connecting a device. |
| Continue in REAPER | [Studio guide](Studio%20Guide.txt) and [Maschine setup](band/native/README.md) | Keep the project and its audio together. The separate [Assistant](Assistant/) action is experimental. |

## Tighten a recording

1. Export a short passage with separate kick and snare WAVs. Start both exports at the same point, including any quiet lead-in. Choose a passage where the two parts are meant to land together.
2. Open the files together. Click the kick waveform. Under **Compare timing**, choose the snare under **Hold steady**. Confirm the track names and whether the change affects one clip or a whole file.
3. Start with **Line up attacks** to line up the initial strikes. Try **Line up peaks** if you want the strongest early moments together instead. Discard a preview before trying the other option.
4. Listen with the rest of the music. A consistent offset can be part of the performance. If the hits already feel right, leave them alone.

A kick can build for longer than a snare. Lining up the loudest moments can leave a gap between the starts.

![Sketch comparing an early kick, shared starts and shared peaks](Guide/Attacks.png)

The desk scans both channels of the decoded audio. It estimates the start, the strongest early sample, the rise to that peak, and how long the energy takes to fall by 20 dB. It also compares low and high frequency energy. A line marks each start in the detail view. A dot marks each peak. The plot shows the first pair. The proposed shift uses all the matched strikes.

![Timing demo showing three paired hits and the suggested kick move](Guide/Timing.png)

The desk checks for a consistent offset. If clear hits are missing, ambiguous or too far apart, or if different hits need different moves, it can decline a match. Try a shorter passage. Tracks with bleed, ghost notes, flams or sustained sounds can fool the detector. It cannot separate a mixed drum recording, determine artistic intent or correct individual hits inside a continuous WAV. When a clip needs to move before the beginning of the project, the desk can skip digital silence at the start. It will not skip recorded sound.

## Talk to the producer

Open just the included **Chat** folder in Codex. In Studio Producer choose **Link Codex chat**, select that same folder, then select the clip and reference. Type or dictate a request in Codex. Try a request like this.

> Can you get the kick and snare to land together? Keep the snare where it is.

You can ask for an explanation, compare changes or refine an audition before keeping it. The agent can use the measured attack or peak match without asking you to work out the delay. It can also adjust gain, move a clip, soften a dry kit kick, or add room or echo to a dry kit snare. Its choices depend on the selected clip. Use Take Room for instrument changes.

The browser shares measurements and available controls with chat. Your audio stays in the browser. A reply belongs to the selection that produced it.

![Sketch showing selection measurements going to Codex and a proposal returning to the desk for listening](Guide/Chat.png)

With two Macs, keep the session on the studio Mac. Expand **Use ChatGPT or a second Mac**. Copy the brief into chat on the other Mac. Bring the JSON reply back to the studio Mac, paste it and choose **Preview**. This is a manual handoff. The recordings can stay on the studio Mac.

Chat uses your own account. The model receives measurements. The desk has no built-in microphone service. Disconnect when finished. Selection and proposal files remain in the Chat folder. Keep private audio outside both agent folders.

## Save and reopen

Choose **Save REAPER project** before closing the tab. Unzip the result and keep **Review.RPP** beside **Audio**. A WAV export includes your original recordings and can include metadata. Treat it as private. Keep the original JSON if you want to change a pad instrument or edit its MIDI later. Changes in one tab do not sync to another.

- WAV input accepts up to six standard PCM files, mono or stereo, 16 or 24 bit, 22.05–96 kHz, up to a minute each and 48 MB total. The desk uses seconds for audio timing. Its WAV grid assumes 96 BPM.
- A Take Room import keeps its tempo. The desk accepts up to 96 MB of rendered hits. Take Room can export larger takes directly.
- The optional REAPER 7 action reviews selected item timing, item level or track level on a stopped project. The waveform tool runs in the browser. Use the [demo project](band/demo/Band.RPP) before trying the action on a copy of your music.

The timing trials used synthetic recordings and offline Chrome. Hardware, latency, the folder permission dialog and the current action in a running REAPER session still need studio verification. See [how the analysis works and how to reproduce the tests](DEVELOPMENT.md).
