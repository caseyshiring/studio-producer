# Take Room · Wednesday rehearsal

**Start in REAPER.** Open [Studio.RPP](Studio.RPP), keep the kit folder beside it and press Play. Double-click the MIDI item to edit notes. Tracks 2–17 mix the instruments. This demo uses General MIDI, starts disarmed and does not assume your pad map. For live MK3 learning use [the setup action](native/README.md) in a separate blank project.

**For individual hits** open **Take Room.html** in desktop Chrome. Click **Demo → Play** to hear the two-bar groove. Stop, select a hit, try **Add echo** in Producer and press **Hear A/B**. Keep or cancel. Commands are a small offline vocabulary. No account or network is needed.

## Play your own part

1. Turn monitoring down before playing. For the full-size Maschine MK3, enter MIDI mode with **Shift + Channel**. In Chrome choose **Connect MIDI**, allow MIDI access and choose the Maschine input. Press **Learn 16 pads** and play from bottom left to right, moving up one row at a time. Use **Save pad map** for the optional REAPER setup. Repeat learning after changing banks. [NI mode guide](https://support.native-instruments.com/support/solutions/articles/69000880031-native-instruments-switching-your-controller-to-midi-mode)
2. If MIDI is unavailable, use the labeled keys or click the pads. The bottom row is **Z X C V**. Select **New**, set tempo and bars, then **Record**. Wait for four clicks. Each pass adds a layer. **Stop → Save take** keeps a portable editable copy. Open that JSON file to resume. Save before closing or switching computers.
3. Click any hit or use **Prev / Next** for overlapping hits. Change timing, instrument, volume, velocity, stereo position or effect. Timing starts at beat zero. Try **Use snare**, **Pan right** or **Quieter**. Choose **Hear A/B → Keep** to apply a command. Undo restores the prior state.

## Take a recording into REAPER

- **Editable kit** downloads Studio.zip. Unzip it into a new folder, open the **Studio.RPP inside that folder** and press Play. The original kit’s Studio.RPP stays a demo. Your recording has one editable MIDI item, the recorded tempo and 16 instrument tracks. No manual pad map is needed for playback. Double-click the item to edit notes. Changing a hit’s instrument routes it to that sound’s track. The editable project uses dry samples. Volume cuts reduce MIDI velocity, rounded down. Muted hits and levels below velocity 1 stay out of playback. Boosts keep the original strike. Session.json retains every hit and edit. **Export MIDI** keeps the original strikes, including muted ones. Two simultaneous hits on the same sound can share a MIDI note, so use Audio items or separate the hits if the app flags a collision.
- **Audio items** keeps per-hit volume, pan and effects. Open Band.RPP from Band.zip for individual audio clips. Both exports include Session.json for reopening the original performance in Take Room.

## Other details

- **Rendered take.** Click **Audio items**, unzip Band.zip and open Band.RPP beside its Audio folder. Each used pad has its own track. Each hit has a separate rendered audio item. Move or process one item in REAPER. To replace its sound in Take Room, reopen Session.json and export again to a new folder. This does not sync edits back from REAPER. MIDI exports carry performance data without effects or samples. Keep playback levels low initially because the app's master compressor is separate.
- **Live pads.** [Native setup](native/README.md) learns the input and builds 16 independently mixable sampler tracks from one MIDI recording track. REAPER must already have that MIDI input enabled. Use a fresh blank project. Close Take Room first to avoid double playback.

**Test status · December 15.** Chrome tested with simulated MIDI. REAPER 7.86 passed recording, playback, track isolation and undo with virtual MIDI. The hardware identity check and dialogs were substituted in this test. The new editable export was checked offline after relocation. Opening the generated file in REAPER, the physical MK3 and live latency remain unverified. Keep your existing rehearsal rig available. This is a drum looper, with no microphone or band audio recording. Up to 64 bars and 4,096 hits. For large takes, choose **Save take** first to keep the complete session. Above 220 MB of rendered samples, Audio items stops. Export a shorter copy for the full mix or use Editable kit for dry instruments. Raw MIDI omits the mix and keeps original strikes, including muted hits. If you edit during rendering, Band.zip contains the take as it was when you started. Export again to include later changes.
