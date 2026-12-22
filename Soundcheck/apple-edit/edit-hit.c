// AP-11: fixed offline experiment. Only the approved AP-09 input is accepted.
// Returns a candidate in memory via stdout. No player, endpoints or file writes.
#include <AudioToolbox/AudioToolbox.h>
#include <CommonCrypto/CommonDigest.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#define guard(cond,why) do { if(!(cond)){fprintf(stderr,"%s\n",why);exit(1);} }while(0)
#define ok(call) guard((call)==noErr,#call)
static const char original[]="a589641e9a6547515477af973bddd603e8b1e788fe5b3e47304642ef7ce30cda";
static MusicTrack trackOf(MusicSequence seq){
 UInt32 count=0;
 ok(MusicSequenceGetTrackCount(seq,&count));
 guard(count==1,"expected one performance track");
 MusicTrack track=NULL;
 ok(MusicSequenceGetIndTrack(seq,0,&track));
 return track;
}
// First pass counts identities without using velocity as a tie-breaker.
// The second pass edits only after a unique target and prior value were proved.
static void selectHit(MusicTrack track, int apply, int expected){
 MusicEventIterator it=NULL;
 ok(NewMusicEventIterator(track,&it));
 unsigned hits=0,matches=0;
 int previous=-1;
 for(;;){
   Boolean has=false;
   ok(MusicEventIteratorHasCurrentEvent(it,&has));
   if(!has)break;
   MusicTimeStamp time;
   MusicEventType type;
   const void *data=NULL;
   UInt32 length=0;
   ok(MusicEventIteratorGetEventInfo(it,&time,&type,&data,&length));
   if(type==kMusicEventType_MIDINoteMessage){
     guard(data&&length>=sizeof(MIDINoteMessage),"malformed note");
     MIDINoteMessage note=*(const MIDINoteMessage *)data;
     ++hits;
     if(time==2.5&&note.channel==9&&note.note==36){
       ++matches;
       previous=note.velocity;
       if(apply){
         guard(note.velocity==expected&&note.duration==0.125,"stale target");
         note.velocity=49;
         ok(MusicEventIteratorSetEventInfo(it,type,&note));
       }
     }
   }
   ok(MusicEventIteratorNextEvent(it));
 }
 ok(DisposeMusicEventIterator(it));
 guard(matches==1,"missing or ambiguous target");
 guard(hits==8&&previous==expected,"stale target");
}
int main(int argc,char **argv){
 guard(argc==1||(argc==2&&(!strcmp(argv[1],"duplicate")||!strcmp(argv[1],"stale"))),"invalid test mode");
 unsigned char data[114],hash[CC_SHA256_DIGEST_LENGTH];
 size_t n=fread(data,1,sizeof(data),stdin);
 guard(n==113&&feof(stdin)&&!ferror(stdin),"source length");
 CC_SHA256(data,(CC_LONG)n,hash);
 char hex[65];
 for(int i=0;i<32;++i)snprintf(hex+2*i,3,"%02x",hash[i]);
 guard(!strcmp(hex,original),"stale source");
 CFDataRef bytes=CFDataCreate(NULL,data,n);
 guard(bytes,"allocation failed");
 MusicSequence seq=NULL;
 ok(NewMusicSequence(&seq));
 ok(MusicSequenceFileLoadData(seq,bytes,kMusicSequenceFile_MIDIType,0));
 CFRelease(bytes);
 MusicTrack track=trackOf(seq);
 if(argc==2&&!strcmp(argv[1],"duplicate")){
   MIDINoteMessage extra={9,36,55,0,0.125};
   ok(MusicTrackNewMIDINoteEvent(track,2.5,&extra));
 }
 selectHit(track,0,argc==2&&!strcmp(argv[1],"stale")?117:118);
 guard(argc==1,"negative test unexpectedly passed");
 selectHit(track,1,118);
 selectHit(track,0,49);
 CFDataRef result=NULL;
 ok(MusicSequenceFileCreateData(seq,kMusicSequenceFile_MIDIType,kMusicSequenceFileFlags_Default,480,&result));
 guard(result,"no output");
 MusicSequence copy=NULL;
 ok(NewMusicSequence(&copy));
 ok(MusicSequenceFileLoadData(copy,result,kMusicSequenceFile_MIDIType,0));
 selectHit(trackOf(copy),0,49);
 ok(DisposeMusicSequence(copy));
 ok(DisposeMusicSequence(seq));
 size_t length=CFDataGetLength(result);
 guard(fwrite(CFDataGetBytePtr(result),1,length,stdout)==length&&!fflush(stdout),"output failed");
 CFRelease(result);
 return 0;
}
