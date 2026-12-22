-- @description Wednesday | Learn a Maschine drum kit in an empty, unsaved project
-- @version 1.0
-- Main action, REAPER 7. No extensions. See README.md before using this prototype.
local r, title = reaper, "Wednesday • Drum setup"
local sounds = {"Kick","Snare","Closed hat","Open hat","Low tom","Mid tom","High tom","Crash",
                "Clap","Rim","Tambourine","Cowbell","Ride","Bongo","Conga","Claves"}
local project, revision, kit, rate, port, device, start, previous, last, visible
local csv, mapping, seen, owned = nil, {}, {}, {}
local function check(ok, why)
  if not ok then error(why, 0) end
end
local function close()
  if visible then gfx.quit() visible=false end
end
local function guard()
  local active, path = r.EnumProjects(-1)
  check(active == project and project and path == "" and r.GetPlayStateEx(project)==0
    and r.CountTracks(project)==0 and r.CountProjectMarkers(project)==0
    and r.CountTempoTimeSigMarkers(project)==0 and r.IsProjectDirty(project)==0
    and r.GetProjectStateChangeCount(project)==revision,
    "Use a fresh, stopped, empty and unsaved project. Leave that tab untouched during setup.")
  local master = r.GetMasterTrack(project)
  check(master and r.GetMediaTrackInfo_Value(master,"I_MIDIHWOUT")<0
        and r.TrackFX_GetCount(master)==0, "Use a blank project with no master FX or MIDI hardware output.")
end
local function audioRate()
  local ok, value = r.GetAudioDeviceInfo("SRATE")
  check(ok and tonumber(value) and tonumber(value)>0, "REAPER must already have an active audio device.")
  return tonumber(value)
end
local function inputName(index)
  local ok, name = r.GetMIDIInputNameNoAlias(index,"")
  check(index>=0 and index<62 and index<r.GetNumMIDIInputs() and ok
        and name:lower():find("maschine",1,true), "Expected a present Maschine input. Check the port and restart.")
  return name
end
local function live()
  check(port and inputName(port)==device and audioRate()==rate, "Input or audio configuration changed. Start over.")
end
local function wav(i)
  return kit..string.format("%02d.wav",i)
end
local function checkFiles()
  for i=1,16 do
    local f = io.open(wav(i),"rb")
    local header = f and f:read(44)
    local size=f and f:seek("end")
    if f then f:close() end
    -- The supplied kit uses canonical 16-bit stereo PCM with a 44-byte header.
    check(size and size>44 and size%4==0 and header and #header==44 and header:sub(1,4)=="RIFF"
          and string.unpack("<I4",header,5)==size-8 and header:sub(9,16)=="WAVEfmt "
          and string.unpack("<I4",header,17)==16 and string.unpack("<I2",header,21)==1
          and string.unpack("<I2",header,23)==2 and string.unpack("<I2",header,35)==16
          and header:sub(37,40)=="data" and string.unpack("<I4",header,41)==size-44,
          "Missing or invalid kit WAV for pad "..i..". Keep the original folders together.")
  end
end
local function key(channel,note)
  return channel*128+note
end
local function readCSV()
  local ok, path = r.GetUserFileNameForRead("","Choose the Wednesday pad map","csv")
  if not ok then return end
  check(path:lower():match("%.csv$"),"Choose a CSV pad map.")
  local f = io.open(path,"rb")
  local raw = f and f:read(1025)
  if f then f:close() end
  check(raw and #raw<=1024,"Unreadable or oversized map.")
  raw=raw:gsub("\r\n","\n"):gsub("\n$","")
  local rows, used, header = {}, {}, false
  for line in (raw.."\n"):gmatch("([^\n]*)\n") do
    if not header then
      check(line=="pad,channel,note","Expected a Wednesday pad map with the original header.")
      header=true
    else
      local p,c,n=line:match("^(%d+),(%d+),(%d+)$")
      p,c,n=tonumber(p),tonumber(c),tonumber(n)
      check(p==#rows+1 and p<=16 and c>=1 and c<=16 and n<=127 and not used[key(c,n)],
            "Expected pads 1 through 16 in order, each with a unique channel and note.")
      used[key(c,n)]=true
      rows[p]={channel=c,note=n}
    end
  end
  check(#rows==16,"Map must have 16 pads.")
  return rows
end

local function set(track,attr,value)
  check(r.SetMediaTrackInfo_Value(track,attr,value) and
    math.abs(r.GetMediaTrackInfo_Value(track,attr)-value)<0.00001,"Could not confirm "..attr)
end
local function add(i,name)
  r.InsertTrackInProject(project,i,0)
  local t=r.GetTrack(project,i)
  check(t and r.CountTracks(project)==i+1,"Could not create track "..name)
  owned[#owned+1]=t
  set(t,"B_AUTO_RECARM",0)
  set(t,"I_RECARM",0)
  set(t,"I_RECMON",0)
  set(t,"I_RECINPUT",-1)
  check(r.GetMediaTrackInfo_Value(t,"I_MIDIHWOUT")<0 and r.GetTrackNumSends(t,1)==0
    and r.GetTrackNumSends(t,0)==0 and r.TrackFX_GetCount(t)==0 and r.TrackFX_GetRecCount(t)==0,
    "Unexpected routing or FX on "..name)
  check(r.GetSetMediaTrackInfo_String(t,"P_NAME",name,true),"Cannot name track.")
  set(t,"B_MAINSEND",i==0 and 0 or 1)
  return t
end
local function sampler(t,i,note)
  local fx=r.TrackFX_AddByName(t,"ReaSamplOmatic5000 (Cockos)",false,-1)
  check(fx==0,"Stock ReaSamplOmatic5000 unavailable.")
  local ok,name=r.TrackFX_GetFXName(t,fx)
  check(ok and name:lower():find("reasamplomatic5000 (cockos)",1,true)
        and r.TrackFX_GetEnabled(t,fx) and not r.TrackFX_GetOffline(t,fx),"Unexpected or inactive sampler.")
  check(r.TrackFX_SetNamedConfigParm(t,fx,"FILE0",wav(i)) and
        r.TrackFX_SetNamedConfigParm(t,fx,"DONE",""),"Cannot load sample "..i)
  local read,file=r.TrackFX_GetNamedConfigParm(t,fx,"FILE0")
  local extra,second=r.TrackFX_GetNamedConfigParm(t,fx,"FILE1")
  check(read and file==wav(i) and (not extra or second==""),"Unexpected sample list on pad "..i)
  -- Validate RS5k controls before assuming the common numeric layout.
  local function param(idx,word,v)
    local found,label=r.TrackFX_GetParamName(t,fx,idx)
    check(found and (label:lower():find(word,1,true) or (idx==2 and label:lower():find("min vol",1,true))) and r.TrackFX_SetParamNormalized(t,fx,idx,v),
          "Unrecognized sampler control "..idx.." on pad "..i)
  end
  param(2,"vel",0)
  param(3,"note range start",0)
  param(4,"note range end",note/127)
  param(3,"note range start",note/127)
  param(5,"pitch",0.5)
  param(6,"pitch",0.5)
  param(9,"attack",0)
  param(11,"obey",0)
  param(12,"loop",0)
  for _,idx in ipairs({3,4}) do
    check(math.abs(r.TrackFX_GetParamNormalized(t,fx,idx)*127-note)<0.01,"Cannot confirm trigger note.")
  end
end
local function build()
  local midi=add(0,"Wednesday MIDI • "..device)
  set(midi,"I_RECINPUT",4096+port*32)
  set(midi,"I_RECMODE",0)
  set(midi,"I_MIDI_INPUT_CHANMAP",-1)
  for i,pad in ipairs(mapping) do
    local track=add(i,string.format("%02d %s • ch %d / %d",i,sounds[i],pad.channel,pad.note))
    set(track,"D_VOL",0.25)
    sampler(track,i,pad.note)
    local send=r.CreateTrackSend(midi,track)
    check(send>=0,"Could not create MIDI send.")
    local function route(attr,value)
      check(r.SetTrackSendInfo_Value(midi,0,send,attr,value)
        and r.GetTrackSendInfo_Value(midi,0,send,attr)==value,"Cannot verify send "..attr)
    end
    route("I_SRCCHAN",-1)
    route("I_MIDIFLAGS",pad.channel)
  end
  live()
  check(r.EnumProjects(-1)==project and r.GetPlayStateEx(project)==0
    and r.CountTracks(project)==17 and r.GetTrackNumSends(midi,0)==16,"Project or routing changed.")
  set(midi,"I_RECMON",1)
  set(midi,"I_RECARM",1)
end
local function finish()
  close()
  local ready=r.time_precise()
  local msg=string.format("Use %s (input %d)?\n\n",device,port)
  for i,pad in ipairs(mapping) do
    msg=msg..string.format("%02d   %s    ch %d   note %d\n",i,sounds[i],pad.channel,pad.note)
  end
  msg=msg.."\nCreate 16 sampler tracks and arm one monitored MIDI track in this blank project? Lower your listening volume first. Recording will stay stopped."
  if r.ShowMessageBox(msg,title,4)~=6 then return end
  check(r.time_precise()-ready<60,"Confirmation expired. Start over.")
  guard()
  live()
  checkFiles()
  r.Undo_BeginBlock2(project)
  local ok,err=pcall(build)
  if not ok then
    -- Roll back only handles created here. Never undo unrelated history.
    for i=#owned,1,-1 do
      pcall(function()
        if r.ValidatePtr2(project,owned[i],"MediaTrack*") then r.DeleteTrack(owned[i]) end
      end)
    end
  end
  local label="Wednesday • Maschine drum kit"
  r.Undo_EndBlock2(project,ok and label or "Wednesday • aborted setup",-1)
  r.TrackList_AdjustWindows(false)
  r.UpdateArrange()
  check(ok,tostring(err).."\nSetup failed. Close this scratch tab without saving.")
  local undo=r.Undo_CanUndo2(project)==label and "Undo once to remove the kit." or "Undo unavailable. Close this scratch tab without saving to discard."
  r.ShowMessageBox("Try pad 1 softly for the kick. Track 1 monitors the kit. Recording is stopped.\n\n"..undo,title,0)
end

local function display()
  local i=#mapping+1
  gfx.set(0.07,0.09,0.12,1)
  gfx.rect(0,0,gfx.w,gfx.h,1)
  local function line(y,size,str)
    gfx.setfont(1,"Arial",size)
    gfx.x,gfx.y=18,y
    gfx.drawstr(str)
  end
  gfx.set(0.55,0.96,0.78,1)
  line(14,23,(csv and "Confirm" or "Tap").." pad "..i.."   /   "..sounds[i])
  gfx.set(0.93,0.95,1,1)
  line(54,16,"Row "..(1+(i-1)//4).." from bottom, column "..(1+(i-1)%4).." from left. One tap at a time.")
  line(85,15,device or "Waiting for Maschine in MIDI mode. Use only its pads.")
  line(114,14,"Esc cancels. No tracks are created until you confirm.")
  gfx.update()
end
local function hit()
  local candidate, head
  for i=0,256 do
    local seq,buf,age,dev=r.MIDI_GetRecentInputEvent(i)
    if i==0 then head=seq end
    if seq==last then last=head return candidate end
    check(seq~=0,"MIDI history changed. Restart setup.")
    if #buf==3 then
      local status,n,vel=buf:byte(1,3)
      if status>=144 and status<160 and vel>0 then
        check(not candidate,"Multiple hits arrived together. Restart and tap one at a time.")
        check(age<=0 and age>=-0.5*rate and n<=127 and vel<=127,"Stale or invalid hit. Restart setup.")
        check(dev>=0 and dev<62 and (not port or dev==port),"Wrong input or control-only port. Restart with just Maschine.")
        candidate={channel=status-143,note=n,port=dev}
      end
    end
  end
  error("Too much MIDI traffic. Restart setup.",0)
end
local step
local function tick()
  local ch=gfx.getchar()
  if ch<0 or ch==27 then close() return end
  guard()
  if port then live() end
  local now=r.time_precise()
  check(now-start<120 and now-previous<2,"Setup timed out. Check the enabled Maschine MIDI input and start again.")
  previous=now
  local pad=hit()
  if pad then
    if not port then port=pad.port device=inputName(port) end
    local id=key(pad.channel,pad.note)
    check(not seen[id],"That pad was already learned. Restart and tap each pad once.")
    if csv then
      check(id==key(csv[1].channel,csv[1].note),"Pad 1 differs from this map. Learn the pads directly instead.")
      mapping=csv
    else
      seen[id]=true
      mapping[#mapping+1]=pad
    end
    if #mapping==16 then finish() return end
  end
  display()
  r.defer(step)
end
local function begin()
  for _,api in ipairs({"InsertTrackInProject","ValidatePtr2","MIDI_GetRecentInputEvent",
      "GetMIDIInputNameNoAlias","TrackFX_SetNamedConfigParm","Undo_EndBlock2","DeleteTrack"}) do
    check(type(r[api])=="function","This build of REAPER lacks "..api..".")
  end
  project=r.EnumProjects(-1)
  revision=r.GetProjectStateChangeCount(project)
  guard()
  local _,filename=r.get_action_context()
  local root=filename:match("^(.*)[/\\][^/\\]+[/\\][^/\\]+$")
  check(root,"Keep the action in its original native folder.")
  kit=root.."/kit/"
  checkFiles()
  local mode=r.ShowMessageBox("Learn all 16 pads from Maschine?\n\nYes   Tap each pad, starting at bottom left.\nNo    Open a Wednesday CSV map and verify pad 1 only.\nCancel   Leave the project alone.",title,3)
  if mode==2 then return end
  if mode==7 then
    csv=readCSV()
    if not csv then return end
  end
  guard()
  rate=audioRate()
  gfx.init(title,474,155)
  visible=true
  display()
  last=r.MIDI_GetRecentInputEvent(0)
  start=r.time_precise()
  previous=start
  r.defer(step)
end
local function safe(fn)
  local ok,err=pcall(fn)
  if not ok then close() r.ShowMessageBox(tostring(err),title,0) end
end
step=function() safe(tick) end
r.defer(function() safe(begin) end)
