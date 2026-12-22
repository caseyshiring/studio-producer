-- Run from producer. Data and all writes stay in the scratch directory.
local stage='.agents/scratch/rehearsal/'
local function read(p)
 local f=assert(io.open(p)); local s=f:read('a'); f:close(); return s
end
local function write(p,s) local f=assert(io.open(p,'w'));f:write(s);f:close() end
local proposal=read('trial.txt')
local session=read('fixture.txt')
local function test(name,line,option)
 local clock,rev,state,undos,sets,answer,selected,tab,auto,armed,lock,group=0.4552311,91,0,0,0,6,true,1,0,0,0,0
 local queue,flags={},option or {}
 local track={D_VOL=1,I_AUTOMODE=0,I_RECARM=0}
 local hit={D_POSITION=1.5625,D_VOL=1,C_LOCK=0,I_GROUPID=0}
 local function get(obj,key)return assert(obj[key]) end
 local function set(obj,key,v)sets=sets+1;if not flags.bad then obj[key]=v end;return true end
 local function defer(f)queue[#queue+1]=f end
 local function pump()assert(table.remove(queue,1))()end
 local counts={8,4,15,1}
 local items={}
 for t,n in ipairs(counts) do items[t]={};for i=1,n do items[t][i]=t==1 and i==4 and hit or {D_POSITION=0,D_VOL=1} end end
 local tracks={track,{D_VOL=1},{D_VOL=1},{D_VOL=1}}
 local R={defer=defer,get_action_context=function()return true,stage..'Studio Producer.lua' end,
 EnumProjects=function(i)if i==-1 then return tab end end,GetPlayStateEx=function()return state end,
 GetProjectStateChangeCount=function()return rev end,CountTracks=function()return 4 end,
 GetTrack=function(_,i)return tracks[i+1]end,GetMediaTrackInfo_Value=get,GetMediaItemInfo_Value=get,
 SetMediaTrackInfo_Value=set,SetMediaItemInfo_Value=set,IsTrackSelected=function(t)return t==track end,
 CountTrackMediaItems=function(t)for i,v in ipairs(tracks)do if t==v then return counts[i] end end end,
 GetTrackMediaItem=function(t,j)for i,v in ipairs(tracks)do if t==v then return items[i][j+1] end end end,
 IsMediaItemSelected=function(it)return selected and it==hit end,CountSelectedMediaItems=function()return 1 end,
 CountTrackEnvelopes=function()return auto end,GetTrackName=function()return true,'Kick' end,
 time_precise=function()return clock end,Undo_BeginBlock2=function()undos=undos+1 end,
 Undo_EndBlock2=function()undos=undos+1 end,UpdateArrange=function()end,
 ShowMessageBox=function(msg,_,kind)if kind==4 then
  if flags.deselect then selected=false end
  if flags.changed then rev=92 end
  if flags.replaced then write(stage..'Proposal.txt','changed') end
  return flags.cancel and 7 or 6
 end end}
 write(stage..'Proposal.txt','')
 assert(loadfile('../Assistant/Studio Producer.lua','t',setmetatable({reaper=R},{__index=_G})))()
 pump()
 assert(read(stage..'Session.txt')==session,read(stage..'Session.txt'))
 clock=flags.expire and 500 or 1
 if flags.play then state=5 end
 if flags.tab then tab=2 end
 if flags.group then hit.I_GROUPID=1 end
 if flags.auto then auto=1 end
 if flags.arm then track.I_RECARM=1 end
 if flags.lock then hit.C_LOCK=1 end
 if flags.unselect then selected=false end
 write(stage..'Proposal.txt',line)
 pump()
 local receipt=read(stage..'Session.txt')
 assert(not receipt:find('%.lua:'))
 assert(sets==(flags.ok or flags.bad) and undos==2 or sets==0 and not flags.ok and not flags.bad and undos==0,name..receipt)
 assert((receipt:find('Verified')~=nil)==(flags.ok==1),name..receipt)
 assert(math.abs(hit.D_POSITION-(flags.pos or 1.5625))<1e-8)
 assert(math.abs(track.D_VOL-(flags.track or 1))<1e-8 and math.abs(hit.D_VOL-(flags.gain or 1))<1e-8)
 if flags.stale then assert(#queue==1) else assert(#queue==0) end
 print(name,receipt:match('[^\n]+'))
end
test('cold request',proposal,{ok=1,pos=1.5975})
test('gain','455231 ITEM 1 4 -3',{ok=1,gain=10^(-3/20)})
test('fader','455231 TRACK 1 0 -2',{ok=1,track=10^(-2/20)})
for _,case in ipairs({'cancel','deselect','changed','replaced','play','tab','group','expire','auto','arm','lock','unselect'})do test(case,proposal,{[case]=true})end
test('readback',proposal,{bad=1})
test('stale','442 MOVE 1 4 35',{stale=true})
for _,x in ipairs({'TRACK 1 0 -9223372036854775808','ITEM 1 4 7','MOVE 1 4 251','MOVE 1 3 10','TRACK 1 0 1','MOVE 1 4 1\nTRACK 1 0 -1','RUN 1 4 1'})do test('reject','455231 '..x)end
write(stage..'Session.txt',session);write(stage..'Proposal.txt',proposal)
