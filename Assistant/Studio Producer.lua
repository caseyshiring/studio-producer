-- @description Studio Producer | supervised local mix assistant for REAPER 7
-- @version 0.1
-- Only plain bounded numbers from a local file. Never evaluates supplied code.
local R=reaper
local home=({R.get_action_context()})[2]:match('^(.*[/\\])')
local title='Studio Producer'
local project=R.EnumProjects(-1)
local function alert(s,k) return R.ShowMessageBox(s,title,k or 0) end
local function save(name,text)
  local f=assert(io.open(home..name,'wb'),'Move Assistant to a writable local folder.')
  assert(f:write(text)); assert(f:close())
end
local function proposal()
  local f=io.open(home..'Proposal.txt','rb')
  if not f then return '' end
  local line=f:read(180) or ''
  local extra=f:read(1)
  f:close()
  return extra and 'oversize' or line:match('^%s*(.-)%s*$')
end
local function stopped()
  return R.EnumProjects(-1)==project and R.GetPlayStateEx(project)==0
    and not R.EnumProjects(0x40000000)
end
local function field(track,k) return R.GetMediaTrackInfo_Value(track,k) end
local function itemField(item,k) return R.GetMediaItemInfo_Value(item,k) end
local function db(v) return 20*math.log(v,10) end
local function number(n) return ('%.4f'):format(n) end
local function capture()
  assert(stopped(),'Stop playback and recording first.')
  local revision=R.GetProjectStateChangeCount(project)
  local count=R.CountTracks(project)
  assert(count>0 and count<=64,'Open the included demo or a copy with 1 to 64 tracks.')
  local tracks,lines={},{}
  for i=1,count do
    local tr=R.GetTrack(project,i-1)
    local vol=field(tr,'D_VOL')
    local n=R.CountTrackMediaItems(tr)
    local t={tr=tr,vol=vol,items={}}
    tracks[i]=t
    local line=('Track %d | %s dB | %d items'):format(i,vol>0 and number(db(vol)) or 'silent',n)
    if R.IsTrackSelected(tr) then line=line..' | selected' end
    if n<=128 then
      for j=1,n do
        local it=R.GetTrackMediaItem(tr,j-1)
        local at=itemField(it,'D_POSITION')
        local gain=itemField(it,'D_VOL')
        t.items[j]={ptr=it,at=at,gain=gain}
        if R.IsMediaItemSelected(it) then
          line=line..(' | selected item %d at %ss, %s dB'):format(j,number(at),gain>0 and number(db(gain)) or 'silent')
        end
      end
    end
    lines[i]=line
  end
  assert(revision==R.GetProjectStateChangeCount(project),'Project changed during inspection.')
  return {tracks=tracks,revision=revision,summary=table.concat(lines,'\n')}
end
local function check(s)
  assert(stopped() and R.GetProjectStateChangeCount(project)==s.revision,'Project changed or transport active. Run again.')
end
local function plan(s,code,key)
  local tag,op,i,j,d=code:match('^(%d+) ([A-Z]+) (%d+) (%d+) ([%+%-]?%d%d?%d?)$')
  assert(tag==key,'Old or invalid proposal. Run again.')
  i,j,d=tonumber(i),tonumber(j),tonumber(d)
  local t=s.tracks[i]
  assert(t and d~=0,'Invalid track or change.')
  local tr=t.tr
  assert(field(tr,'I_RECARM')==0 and field(tr,'I_AUTOMODE')<=1 and R.CountTrackEnvelopes(tr)==0,
    'Choose a disarmed track without automation.')
  local track=op=='TRACK'
  local move=op=='MOVE'
  assert(track or move or op=='ITEM','Unknown action.')
  local it=t.items[j]
  assert((track and j==0) or (not track and it and R.IsMediaItemSelected(it.ptr)),
    'Select the intended item in REAPER before running the assistant.')
  local obj=track and tr or it.ptr
  if not track then
    assert(itemField(obj,'C_LOCK')==0 and itemField(obj,'I_GROUPID')==0 and R.CountSelectedMediaItems(project)==1,
      'Select a single unlocked, ungrouped item.')
  end
  local get=track and field or itemField
  local set=track and R.SetMediaTrackInfo_Value or R.SetMediaItemInfo_Value
  local param=move and 'D_POSITION' or 'D_VOL'
  local old=get(obj,param)
  local new,detail
  if move then
    new=old+d/1000
    assert(math.abs(d)<=250 and new>=0,'Move must be within 250 ms and inside the project.')
    detail=number(old)..' s to '..number(new)..' s'
  else
    assert(d>=-6 and d<=6,'Change must be within 6 dB.')
    new=old*10^(d/20)
    assert(old>0 and math.abs(d)<=6 and new<=1.00000001,'Use a change within 6 dB, ending at or below unity.')
    detail=number(db(old))..' dB to '..number(db(new))..' dB'
  end
  local _,name=R.GetTrackName(tr,'')
  local target=('Track %d  %s'):format(i,name:gsub('%c',' '):sub(1,64))
  if not track then target=target..' / item '..j end
  return target..'\n'..detail,function()
    check(s)
    if not track then
      assert(R.CountSelectedMediaItems(project)==1 and R.IsMediaItemSelected(obj),'Selection changed.')
    end
    assert(get(obj,param)==old,'Value changed. Run again.')
    R.Undo_BeginBlock2(project)
    local ok,err=pcall(function()
      assert(set(obj,param,new),'REAPER rejected the change.')
      assert(math.abs(get(obj,param)-new)<0.000001,'Readback mismatch. Inspect the copy and use Undo.')
    end)
    R.Undo_EndBlock2(project,title..' '..op,-1)
    R.UpdateArrange()
    assert(ok,err)
    return op..' track '..i..' item '..j..' '..detail
  end
end
local function run()
  local s=capture()
  local key=tostring(math.floor(R.time_precise()*1000000))
  local initial=proposal()
  local snapshot='Session '..key..' | stopped | review expires after 5 minutes\n'..s.summary..'\n'
  save('Session.txt',snapshot)
  local start=R.time_precise()
  local function finish(msg)
    save('Session.txt','Closed '..key..' | '..msg..'\n')
    if stopped() then alert(msg) end
  end
  local loop
  local function poll()
    check(s)
    assert(R.time_precise()-start<300,'Request expired. Run again.')
    local q=proposal()
    if q==initial or q=='' or not q:match('^'..key..' ') then return R.defer(loop) end
    local label,apply=plan(s,q,key)
    local yes=alert(label..'\n\nApply this one edit? Listen with Play, then use Undo to revert.',4)
    if yes~=6 then return finish('Declined. No edit.') end
    assert(R.time_precise()-start<300 and proposal()==q,'Proposal changed or expired.')
    local result=apply()
    finish('Verified '..result..'. Play to listen. Use Undo now to revert.')
  end
  loop=function()
    if R.time_precise()<(s.next or 0) then return R.defer(loop) end
    s.next=R.time_precise()+0.25
    local ok,e=pcall(poll)
    if not ok then
      local why=tostring(e):gsub('^.*%.lua:%d+: ','')
      if why:find('[/\\]') then why='Read or write failed. Check the local folder and project copy.' end
      finish('Stopped. '..why)
    end
  end
  R.defer(loop)
end
R.defer(function()
  local ok,e=pcall(run)
  if not ok then alert(tostring(e)) end
end)
