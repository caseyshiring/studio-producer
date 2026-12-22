# Play the kit in REAPER

Updated December 15, 2026

Use [Wednesday.lua](Wednesday.lua) to set up live drums in a new, blank REAPER 7 project. The setup passed [REAPER checks with virtual MIDI](../checks/REAPER-786.txt). The physical MK3 and device selection are unverified. For playback without a controller, open [Studio.RPP](../Studio.RPP) and press Play.

1. Keep the [kit folder](../kit/) next to the folder containing this guide. Use an empty, unsaved tab with transport stopped, an active audio device and an already enabled Maschine MIDI input. Lower the listening volume and close the browser instrument to avoid doubled hits.
2. In the main Actions list, choose Load ReaScript under New action and load [Wednesday.lua](Wednesday.lua) in place. Run it. Loading adds the action to REAPER's list. The script leaves MIDI preferences alone.
3. Choose Yes and tap one pad at a time in MIDI mode. Begin at bottom left, move right, then go up a row. No opens a Wednesday CSV map instead. Only pad 1 is checked live for imports. Prefer learning again after any controller change.
4. Confirm the input name and 16 assignments. Try the kick gently. Track 1 listens and captures the performance when you press Record. Mix sounds independently on tracks 2 through 17.

| Left | | | Right |
|---|---|---|---|
| 13 Ride | 14 Bongo | 15 Conga | 16 Claves |
| 9 Clap | 10 Rim | 11 Tambourine | 12 Cowbell |
| 5 Low tom | 6 Mid tom | 7 High tom | 8 Crash |
| 1 Kick | 2 Snare | 3 Closed hat | 4 Open hat |

Press Esc while learning to cancel. Immediately after setup, Undo once removes the tracks when undo history is enabled. If setup fails, close the scratch tab without saving. Loading the action is separate from project undo.

The kit uses the original dry samples. Browser effects and recorded performances stay separate. The script never starts transport, saves a project or adds a hardware output. Playback goes through the project's existing master output.
