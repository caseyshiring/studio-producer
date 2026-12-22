// Offline Apple AudioToolbox readback of Soundcheck's exact performance.
// No MIDI endpoint, audio engine, player, microphone or Logic process.
#include <AudioToolbox/AudioToolbox.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#define CHECK(x) do { if (!(x)) {fprintf(stderr,"Mismatch at line %d: %s\n", __LINE__, #x);return 1;} } while(0)
int main(int argc, char **argv){
    CHECK(argc==2);
    CFURLRef url=CFURLCreateFromFileSystemRepresentation(NULL,(const UInt8*)argv[1],strlen(argv[1]),false);
    CHECK(url);
    MusicSequence seq=NULL;
    CHECK(NewMusicSequence(&seq)==0);
    CHECK(MusicSequenceFileLoad(seq,url,kMusicSequenceFile_MIDIType,0)==0);
    CFRelease(url);
    UInt32 count=0;
    CHECK(MusicSequenceGetTrackCount(seq,&count)==0 && count==1);
    MusicTrack track=NULL;
    CHECK(MusicSequenceGetIndTrack(seq,0,&track)==0);
    MusicEventIterator iter=NULL;
    CHECK(NewMusicEventIterator(track,&iter)==0);
    int step[]={0,3,7,10,16,19,22,27}, strength[]={108,49,86,118,101,36,78,124};
    int n=0;
    for(;;){
        Boolean has=false;
        CHECK(MusicEventIteratorHasCurrentEvent(iter,&has)==0);
        if(!has)break;
        MusicTimeStamp beat;
        MusicEventType type;
        const void *data;
        UInt32 size;
        CHECK(MusicEventIteratorGetEventInfo(iter,&beat,&type,&data,&size)==0);
        if(type==kMusicEventType_MIDINoteMessage){
            CHECK(data && n<8 && size>=sizeof(MIDINoteMessage));
            const MIDINoteMessage *hit=data;
            CHECK(fabs(beat-step[n]/4.)<1e-6 && fabs(hit->duration-.125)<1e-6);
            CHECK(hit->note==36 && hit->channel==9 && hit->velocity==strength[n]);
            printf("Beat %5.2f  ch %u  note %u  velocity %3u  length %.3f beats\n",
                   beat,hit->channel+1,hit->note,hit->velocity,hit->duration);
            n++;
        }
        CHECK(MusicEventIteratorNextEvent(iter)==0);
    }
    CHECK(n==8);
    Float64 seconds=0;
    CHECK(MusicSequenceGetSecondsForBeats(seq,8,&seconds)==0 && fabs(seconds-5)<1e-6);
    MusicTimeStamp end=0; UInt32 length=sizeof(end);
    CHECK(MusicTrackGetProperty(track,kSequenceTrackProperty_TrackLength,&end,&length)==0);
    printf("PASS: 8 notes, beat 8 maps to %.3f s. Reader track length: %.3f beats.\n",seconds,end);
    DisposeMusicEventIterator(iter);
    DisposeMusicSequence(seq);
    return 0;
}
