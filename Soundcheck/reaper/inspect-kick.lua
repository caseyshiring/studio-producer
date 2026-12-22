-- AP-14 | Dormant Lua module for a future, isolated REAPER scratch project.
-- Unexecuted. Do not register as an Action. Only a future authorized caller
-- may load this module and call its returned function once, synchronously.
-- Loading alone does not query the session. Never use this as edit approval.
-- The calling action must also suppress default undo on every early exit.
local R = reaper
local function reject(code) return { ok = false, reason = code } end
local function unavailable() return reject("undo_suppression_unavailable") end

-- This only schedules one empty callback, never a polling loop or a read.
-- Missing/failed defer means host undo behavior is unknown. Do no inspection.
if type(R) ~= "table" or type(R.defer) ~= "function" then return unavailable end
local deferred = pcall(function() R.defer(function() end) end)
if not deferred then return unavailable end

local required = {
  "EnumProjects", "ValidatePtr2", "GetPlayStateEx", "GetProjectStateChangeCount",
  "CountTracks", "CountMediaItems", "GetMediaItem", "CountTakes", "GetActiveTake",
  "GetMediaItemTake_Source", "GetMediaSourceLength", "GetMediaSourceFileName",
  "GetMediaSourceParent", "GetMediaSourceType",
  "TakeIsMIDI", "MIDIEditor_GetActive", "MIDIEditor_GetTake", "MIDIEditor_EnumTakes",
  "GetMediaItemInfo_Value", "GetMediaItemTakeInfo_Value",
  "TimeMap2_timeToQN", "TimeMap_GetTimeSigAtTime", "CountTempoTimeSigMarkers",
  "MIDI_EnumSelNotes", "MIDI_GetNote", "MIDI_GetAllEvts", "MIDI_GetProjQNFromPPQPos"
}

-- AP-09 baseline. Time in quarter notes relative to item start, not host ticks.
local onsets = {0, 0.75, 1.75, 2.5, 4, 4.75, 5.5, 6.75}
local strengths = {108, 49, 86, 118, 101, 36, 78, 124}
local function same(a, b)
  return type(a) == "number" and math.abs(a - b) <= 1e-8
end

local function context()
  local project, path = R.EnumProjects(-1)
  if not project or path ~= "" or R.EnumProjects(0) ~= project
      or R.EnumProjects(1) ~= nil
      or R.ValidatePtr2(project, project, "ReaProject*") ~= true then
    return nil, "need_single_unsaved_project"
  end
  if R.EnumProjects(0x40000000) ~= nil then return nil, "rendering" end
  if R.GetPlayStateEx(project) ~= 0 then return nil, "transport_not_stopped" end
  local revision = R.GetProjectStateChangeCount(project)
  if math.type(revision) ~= "integer" or R.CountTracks(project) ~= 1
      or R.CountMediaItems(project) ~= 1 then return nil, "project_shape" end
  local item = R.GetMediaItem(project, 0)
  if not item or R.ValidatePtr2(project, item, "MediaItem*") ~= true
      or R.CountTakes(item) ~= 1 then return nil, "item_shape" end
  local take = R.GetActiveTake(item)
  if not take or R.ValidatePtr2(project, take, "MediaItem_Take*") ~= true
      or R.TakeIsMIDI(take) ~= true then return nil, "need_midi_take" end
  local editor = R.MIDIEditor_GetActive()
  if not editor or R.MIDIEditor_GetTake(editor) ~= take
      or R.MIDIEditor_EnumTakes(editor, 0, true) ~= take
      or R.MIDIEditor_EnumTakes(editor, 1, true) ~= nil then
    return nil, "need_one_focused_editable_take"
  end
  local source = R.GetMediaItemTake_Source(take)
  if not source or R.ValidatePtr2(project, source, "PCM_source*") ~= true
      or R.GetMediaSourceParent(source) ~= nil
      or R.GetMediaSourceType(source) ~= "MIDI"
      or R.GetMediaSourceFileName(source) ~= "" then
    return nil, "need_embedded_midi"
  end
  local span, beatBased = R.GetMediaSourceLength(source)
  if beatBased ~= true or not same(span, 8) then return nil, "source_length" end
  if R.GetMediaItemInfo_Value(item, "B_LOOPSRC") ~= 0
      or R.GetMediaItemInfo_Value(item, "B_MUTE") ~= 0
      or R.GetMediaItemInfo_Value(item, "C_LOCK") ~= 0
      or R.GetMediaItemTakeInfo_Value(take, "D_STARTOFFS") ~= 0
      or R.GetMediaItemTakeInfo_Value(take, "D_PLAYRATE") ~= 1
      or R.GetMediaItemTakeInfo_Value(take, "D_PITCH") ~= 0 then
    return nil, "unsupported_clip_settings"
  end
  local pos = R.GetMediaItemInfo_Value(item, "D_POSITION")
  local length = R.GetMediaItemInfo_Value(item, "D_LENGTH")
  if not same(pos, 0) or not same(length, 5)
      or R.CountTempoTimeSigMarkers(project) ~= 0 then return nil, "clip_or_tempo_map" end
  local num, den, bpm = R.TimeMap_GetTimeSigAtTime(project, pos)
  local start = R.TimeMap2_timeToQN(project, pos)
  if num ~= 4 or den ~= 4 or not same(bpm, 96)
      or not same(R.TimeMap2_timeToQN(project, pos + length) - start, 8) then
    return nil, "unexpected_meter_or_length"
  end
  return {project = project, revision = revision, item = item, take = take,
          source = source, editor = editor, start = start}
end

-- Strict subset of Cockos' packed MIDI stream. No unknown flags or messages.
-- Both edges of hit four must be selected. Refuse alternative encodings.
local function matches(c, bytes)
  local cursor, tick = 1, 0
  for i = 1, 8 do
    local ok, selected, muted, first, last, channel, pitch, velocity =
      R.MIDI_GetNote(c.take, i - 1)
    if ok ~= true or selected ~= (i == 4) or muted ~= false
        or channel ~= 9 or pitch ~= 36 or velocity ~= strengths[i] then return false end
    for edge = 0, 1 do
      local delta, flags, message
      delta, flags, message, cursor = string.unpack("<i4Bs4", bytes, cursor)
      tick = tick + delta
      local expected = edge == 0 and string.char(0x99, 36, velocity)
                                  or string.char(0x89, 36, 0)
      if delta < 0 or flags ~= (selected and 1 or 0) or message ~= expected
          or tick ~= (edge == 0 and first or last)
          or not same(R.MIDI_GetProjQNFromPPQPos(c.take, tick) - c.start,
                      onsets[i] + edge / 8) then return false end
    end
  end
  -- Accept no trailer or exactly one unselected channel-1 CC123 at the end.
  -- This is a restrictive format hypothesis, not a guarantee of host output.
  if cursor == #bytes + 1 then return true end
  local delta, flags, message, after = string.unpack("<i4Bs4", bytes, cursor)
  return after == #bytes + 1 and delta > 0 and flags == 0
      and message == string.char(0xB0, 123, 0)
      and same(R.MIDI_GetProjQNFromPPQPos(c.take, tick + delta) - c.start, 8)
end

local function inspect()
  for _, name in ipairs(required) do
    if type(R[name]) ~= "function" then return reject("missing_api") end
  end
  local c, reason = context()
  if not c then return reject(reason) end
  local index = R.MIDI_EnumSelNotes(c.take, -1)
  if index ~= 3 or R.MIDI_EnumSelNotes(c.take, index) ~= -1 then
    return reject("select_only_fourth_kick")
  end
  local ok, bytes = R.MIDI_GetAllEvts(c.take)
  if ok ~= true or type(bytes) ~= "string" or (#bytes ~= 192 and #bytes ~= 204)
      or not matches(c, bytes) then return reject("unexpected_midi") end
  local fresh = context()
  if not fresh then return reject("state_changed") end
  for key, value in pairs(c) do
    if fresh[key] ~= value then return reject("state_changed") end
  end
  local read, again = R.MIDI_GetAllEvts(fresh.take)
  if read ~= true or again ~= bytes or R.GetPlayStateEx(c.project) ~= 0
      or R.GetProjectStateChangeCount(c.project) ~= c.revision then
    return reject("state_changed")
  end
  return {ok = true, selectedHit = 4, velocity = strengths[4],
          referenceHit = 2, referenceVelocity = strengths[2]}
end

-- The result stays in the caller. No console, dialog, state storage or files.
local used = false
return function()
  if used then return reject("already_checked") end
  used = true
  local ok, result = pcall(inspect)
  if not ok then return reject("read_or_decode_failed") end
  return result
end
