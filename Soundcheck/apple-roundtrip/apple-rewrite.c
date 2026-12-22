// Offline, disposable AP-09 fixture only. No player or device APIs.
#include <AudioToolbox/AudioToolbox.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define CHECK(x) do{if(!(x)){fprintf(stderr,"failed at line %d: %s\n",__LINE__,#x);exit(1);}}while(0)
typedef struct {double start,gate; unsigned channel,note,velocity,release;} Hit;
typedef struct {Hit hits[8];double end,seconds;} Report;
static Report readback(MusicSequence seq){
 Report result={0}; UInt32 count=0;MusicTrack track=NULL;
 CHECK(!MusicSequenceGetTrackCount(seq,&count)&&count==1);
 CHECK(!MusicSequenceGetIndTrack(seq,0,&track));
 UInt32 size=sizeof(result.end);
 CHECK(!MusicTrackGetProperty(track,kSequenceTrackProperty_TrackLength,&result.end,&size));
 CHECK(!MusicSequenceGetSecondsForBeats(seq,8,&result.seconds));
 MusicEventIterator it=NULL;
 CHECK(!NewMusicEventIterator(track,&it));
 unsigned n=0;
 for(;;){
  Boolean has=false; CHECK(!MusicEventIteratorHasCurrentEvent(it,&has));
  if(!has)break;
  double beat; MusicEventType type;const void *data=NULL;
  CHECK(!MusicEventIteratorGetEventInfo(it,&beat,&type,&data,&size));
  if(type==kMusicEventType_MIDINoteMessage){
   CHECK(n<8&&size>=sizeof(MIDINoteMessage)&&data);
   const MIDINoteMessage *h=data;
   result.hits[n++]=(Hit){beat,h->duration,h->channel,h->note,h->velocity,h->releaseVelocity};
  }
  CHECK(!MusicEventIteratorNextEvent(it));
 }
 CHECK(n==8);
 DisposeMusicEventIterator(it);
 return result;
}
static MusicSequence decode(CFDataRef bytes){
 MusicSequence seq=NULL;
 CHECK(!NewMusicSequence(&seq));
 CHECK(!MusicSequenceFileLoadData(seq,bytes,kMusicSequenceFile_MIDIType,0));
 return seq;
}
int main(void){
 const char *cases[]={"original","late","soft"};
 for(unsigned i=0;i<3;i++){
  char name[64]; snprintf(name,sizeof(name),"%s.mid",cases[i]);
  FILE* f=fopen(name,"rb"); CHECK(f);
  UInt8 bytes[256]; size_t n=fread(bytes,1,sizeof(bytes),f);
  CHECK(n>0&&feof(f)&&!ferror(f));fclose(f);
  CFDataRef input=CFDataCreate(NULL,bytes,n);
  MusicSequence src=decode(input);Report a=readback(src);
  for(int ppq=480;ppq<=960;ppq*=2){
   CFDataRef output=NULL;
   CHECK(!MusicSequenceFileCreateData(src,kMusicSequenceFile_MIDIType,kMusicSequenceFileFlags_Default,ppq,&output));
   CHECK(output);
   snprintf(name,sizeof(name),"%s-%d.mid",cases[i],ppq);
   FILE* out=fopen(name,"wbx"); CHECK(out);
   size_t length=CFDataGetLength(output);
   CHECK(fwrite(CFDataGetBytePtr(output),1,length,out)==length);CHECK(!fclose(out));
   MusicSequence dst=decode(output);Report b=readback(dst);
   int changed=0;
   for(int j=0;j<8;j++){
    Hit x=a.hits[j],y=b.hits[j];
    changed+=(x.start!=y.start||x.gate!=y.gate||x.channel!=y.channel||x.note!=y.note||x.velocity!=y.velocity||x.release!=y.release);
   }
   printf("%s %zu -> %zu bytes, changed notes %d/8, beat 8 seconds %.6f -> %.6f, track end %.6f -> %.6f, beats after last release %.6f -> %.6f\n",name,n,length,changed,a.seconds,b.seconds,a.end,b.end,a.end-a.hits[7].start-a.hits[7].gate,b.end-b.hits[7].start-b.hits[7].gate);
   CHECK(!changed && a.end==8 && b.end==8 && a.seconds==5 && b.seconds==5);
   CHECK(b.end-b.hits[7].start-b.hits[7].gate==1.125);
   DisposeMusicSequence(dst);CFRelease(output);
  }
  DisposeMusicSequence(src);CFRelease(input);
 }
}
