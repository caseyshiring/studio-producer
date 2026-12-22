// AP-12 private fixture worker. Only invoked by the separate test apply step.
// Returns a candidate in memory via stdout. No player, endpoints or file writes.
#include <AudioToolbox/AudioToolbox.h>
#include <CommonCrypto/CommonDigest.h>
#include <stdio.h>
#include <string.h>
#include <stdlib.h>
#define guard(cond,why) do { if(!(cond)){fprintf(stderr,"%s\n",why);exit(1);} }while(0)
#define ok(call) guard((call)==noErr,#call)
static int tick,after;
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
     if(time==tick/480.0&&note.channel==9&&note.note==36){
       ++matches;
       previous=note.velocity;
       if(apply){
         guard(note.velocity==expected&&note.duration==0.125,"stale target");
         note.velocity=after;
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
static int number(const char *s){
 guard(strlen(s)>0&&strlen(s)<=4&&strspn(s,"0123456789")==strlen(s),"invalid integer");
 return (int)strtol(s,NULL,10);
}
int main(int argc,char **argv){
 guard(argc==5,"source digest, tick, expected and new velocity required");
 tick=number(argv[2]);
 int prior=number(argv[3]);
 after=number(argv[4]);
 guard(tick>=0&&tick<3840&&prior<=127&&after>0&&after<prior,"invalid fixture request");
 unsigned char data[129],hash[CC_SHA256_DIGEST_LENGTH];
 size_t n=fread(data,1,sizeof(data),stdin);
 guard(n<=128&&feof(stdin)&&!ferror(stdin),"source length");
 CC_SHA256(data,(CC_LONG)n,hash);
 char hex[65];
 for(int i=0;i<32;++i)snprintf(hex+2*i,3,"%02x",hash[i]);
 guard(!strcmp(hex,argv[1]),"stale source");
 CFDataRef bytes=CFDataCreate(NULL,data,n);
 guard(bytes,"allocation failed");
 MusicSequence seq=NULL;
 ok(NewMusicSequence(&seq));
 ok(MusicSequenceFileLoadData(seq,bytes,kMusicSequenceFile_MIDIType,0));
 CFRelease(bytes);
 MusicTrack track=trackOf(seq);
 selectHit(track,0,prior);
 selectHit(track,1,prior);
 selectHit(track,0,after);
 CFDataRef result=NULL;
 ok(MusicSequenceFileCreateData(seq,kMusicSequenceFile_MIDIType,kMusicSequenceFileFlags_Default,480,&result));
 guard(result,"no output");
 MusicSequence copy=NULL;
 ok(NewMusicSequence(&copy));
 ok(MusicSequenceFileLoadData(copy,result,kMusicSequenceFile_MIDIType,0));
 selectHit(trackOf(copy),0,after);
 ok(DisposeMusicSequence(copy));
 ok(DisposeMusicSequence(seq));
 size_t length=CFDataGetLength(result);
 guard(fwrite(CFDataGetBytePtr(result),1,length,stdout)==length&&!fflush(stdout),"output failed");
 CFRelease(result);
 return 0;
}
