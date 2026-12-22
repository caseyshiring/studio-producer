# Studio Producer + Take Room

[**Download the full Mac package**](https://github.com/caseyshiring/studio-producer/archive/refs/heads/main.zip)

Unzip it, keep the folder together and open **Start Here.html** in desktop Chrome. Turn the speakers down before pressing **Play take**. The demo, pads, listening comparisons and file exports run locally without an installer or login. This is a browser app with optional REAPER tools.

![Studio Producer showing a combined timing and room proposal](Listen/Preview.png)

## First minute

1. Listen to the demo. Pick a kick and choose **Make this kick flatter**, or select a snare and choose **Give this snare some space**.
2. Pick a sound and press **Hear A / B**. A plays the current take. B changes the selected hit. Try **Less of that echo** after hearing a distinct echo.
3. **Keep** commits a preview in this tab. **Discard** cancels it. **Undo** reverses the last kept change. Save a REAPER project before closing. Keep its Audio folder alongside Review.RPP.

## Chat with a producer

Open the included **Chat** folder as its own project in Codex. In Studio Producer choose **Link Codex chat**, select that same Chat folder and allow access only to that folder. Select a clip. Type or dictate into Codex in your own words.

> Can this snare sit a little further back in a small live room? Keep my dynamics.

The agent gets clip measurements, selection, available controls and recent audition context. It can discuss tradeoffs, ask a question or combine available changes into one preview. Return to the browser to compare and decide. The model does not hear the audio. No built-in microphone or voice service. The musical shortcuts run locally.

If folder linking is unavailable or the chat is on another Mac, expand **Use ChatGPT or a second Mac**. Copy the brief into your existing chat. Paste the JSON proposal back on the studio Mac and choose **Preview**. The studio Mac keeps the session. This route uses manual transfer. No live network sync.

## Record your own part

Open **Take Room drums** from the top of the desk. Play the pads, use the keys or connect a Maschine MK3 in MIDI mode. Click **New**, then **Record**. After the four clicks, play your part. Stop and choose **Save take**. In Studio Producer click **Open Take Room file** and choose Take.json. Each used pad has a track. Each hit stays separate.

The desk preserves the take's tempo, timing, instrument, pan, volume and effects in the rendered audio. Use Take Room to edit the original MIDI performance or change instruments. The studio desk accepts up to 96 MB of rendered hits. Use Take Room's direct exports for larger takes. Keep the original JSON. The two tabs do not automatically sync edits.

## What’s included

- [Studio guide](Studio%20Guide.txt) covers the two Macs, local WAV tracks and the optional REAPER action.
- [Take Room guide](band/README.md) covers the 16 pads, map learning, editable MIDI and rendered projects. The supplied **band/Studio.RPP** uses the included kit.
- [Maschine setup](band/native/README.md) includes the optional REAPER action for a new blank project. **band/demo/Band.RPP** is a disposable test project.
- **Pad lab** opens Soundcheck, the B4 kick comparison and a simulated routing exercise. **Listen** contains stereo and mono comparison clips.
- [Development and test notes](DEVELOPMENT.md) explain the source, experiments, test coverage and current limits.

## Before rehearsal

Use a copy. The browser exports new projects. The separate **Assistant** folder contains an experimental Codex action that can edit a stopped REAPER project after confirmation. Read the guide first. It has only been tested with a simulated host. The physical MK3 and your audio setup are unverified.

Audio stays local unless you share it. Exported ZIPs can contain your original recordings and metadata. Chat uses your own account. The Chat folder exchanges selection and proposal files. Keep private recordings outside both agent folders. Review the files before granting access.
