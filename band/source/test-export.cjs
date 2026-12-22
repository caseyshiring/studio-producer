// node --test test-export.cjs. Synthetic data only. No host or filesystem output.
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {crc32} = require("node:zlib");
require("./export.js");
const {midi, bundle} = globalThis.BandExport;

const song = {
  bpm: 96, beats: 8, title: 'Rhythm 🎵',
  hits: [
    {id: 'x"\n>\n<TRACK ../other', pad: 1, beat: 2.5, sound: 0, velocity: 127},
    {id: 'y', pad: 15, beat: 0, sound: 15, velocity: 1},
    {id: 'z', pad: 1, beat: 0, sound: 1, velocity: 61},
    {id: 'a', pad: 1, beat: 1/16, sound: 1, velocity: 42}
  ]
};

function parseMidi(bytes) {
  assert(bytes instanceof Uint8Array);
  const b = Buffer.from(bytes);
  let i = 0;
  const read = n => { const value = b.readUIntBE(i,n); i += n; return value; };
  const take = n => { const bytes = b.subarray(i, i+n); i += n; return bytes; };
  function delta() {
    let n = 0;
    for (let j = 0; j < 4; j++) {
      const byte = read(1);
      n = n * 128 + (byte & 127);
      if (byte < 128) return n;
    }
    assert.fail("delta overflow");
  }
  assert.equal(take(4).toString(), "MThd");
  assert.equal(read(4), 6);
  const format = read(2), count = read(2), ppq = read(2);
  const tracks = [];
  for (let t = 0; t < count; t++) {
    assert.equal(take(4).toString(), "MTrk");
    const end = read(4) + i;
    const track = {events: []};
    let tick = 0;
    while (i < end) {
      tick += delta();
      const code = read(1);
      if (code === 0xff) {
        const type = read(1), data = take(delta());
        if (type === 3) track.label = data.toString();
        else if (type === 81) {
          assert.equal(tick, 0);
          track.tempo = data.readUIntBE(0,3);
        } else if (type === 88) assert.deepEqual([...data], [4,2,24,8]);
        else {
          assert.equal(type, 47);
          assert.equal(data.length, 0);
          assert.equal(i,end);
          track.end = tick;
        }
      } else {
        assert([0x89,0x99].includes(code));
        const key = read(1), value = read(1);
        assert(key < 128 && value < 128);
        assert.equal(value === 0, code === 0x89);
        track.events.push([tick,key,value]);
      }
    }
    assert.equal(i,end);
    assert(track.end > 0);
    tracks.push(track);
  }
  assert.equal(i,b.length);
  return {format,ppq,tracks};
}

test("MIDI split keeps pad identity, remaps voice, preserves silence and retriggers", () => {
  assert.deepEqual(parseMidi(midi(song)), {
    format: 1, ppq: 960,
    tracks: [
      {label:"Tempo",tempo:625000,events:[],end:7680},
      {label:"Pad 02",events:[
        [0,38,61],[60,38,0],[60,38,42],[180,38,0],[2400,36,127],[2520,36,0]
      ],end:7680},
      {label:"Pad 16",events:[[0,75,1],[120,75,0]],end:7680}
    ]
  });
});

test("MIDI merge keeps chord, velocity, all 16 GM keys and a hit near the end", () => {
  const {format, tracks} = parseMidi(midi(song,false));
  assert.equal(format,0);
  assert.equal(tracks.length,1);
  assert.equal(tracks[0].tempo,625000);
  assert.equal(tracks[0].end,7680);
  assert.deepEqual(tracks[0].events.filter(e => e[2]), [
    [0,75,1],[0,38,61],[60,38,42],[2400,36,127]
  ]);
  const hits = Array.from({length:16},(_,i)=>({...song.hits[1],pad:15-i,sound:i,beat:i/3}));
  const all = parseMidi(midi({...song, hits, beats:64},false)).tracks[0];
  assert.deepEqual(all.events.filter(e => e[2]).map(e=>e[1]),
    [36,38,42,46,41,45,48,49,39,37,54,56,51,60,62,75]);
  assert.equal(all.end,61440);
  const edge = parseMidi(midi({...song,hits:[{...hits[0],beat:7.99999}]},false));
  assert.deepEqual(edge.tracks[0].events,[[7679,36,1],[7680,36,0]]);
});

function wav(frames, rate) {
  const b = Buffer.alloc(44 + frames * 4 + 7).subarray(7); // Nonzero byte offset
  b.write("RIFF"); b.writeUInt32LE(b.length - 8,4); b.write("WAVEfmt ",8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(2,22);
  b.writeUInt32LE(rate,24); b.writeUInt32LE(rate * 4,28);
  b.writeUInt16LE(4,32); b.writeUInt16LE(16,34);
  b.write("data",36); b.writeUInt32LE(frames * 4,40);
  b.writeInt16LE(frames,44); b.writeInt16LE(-frames,46);
  return b;
}
const renders = [wav(22050,44100),wav(4800,48000),wav(16000,32000),wav(6000,48000)];

function readZip(bytes) {
  assert(bytes instanceof Uint8Array);
  const b = Buffer.from(bytes);
  const u16 = offset => b.readUInt16LE(offset), u32 = offset => b.readUInt32LE(offset);
  const end = b.length - 22, count = u16(end+10);
  assert.equal(u32(end),0x06054b50);
  assert.equal(u16(end+8),count);
  let p = u32(end+16);
  assert.equal(p + u32(end+12),end);
  const files = new Map();
  for (let j = 0; j < count; j++) {
    const local = u32(p+42);
    assert.equal(u32(p),0x02014b50);
    assert.equal(u32(local),0x04034b50);
    assert.equal(u16(p+10),0);
    assert.equal(u16(p+12),0);
    assert.equal(u16(p+14),33);
    assert.deepEqual(b.subarray(p+6,p+32),b.subarray(local+4,local+30));
    const nameSize = u16(p+28), size = u32(p+20);
    const name = b.toString("ascii",p+46,p+46+nameSize);
    assert.equal(name,b.toString("ascii",local+30,local+30+nameSize));
    const start = local + 30 + nameSize + u16(local+28);
    const data = b.subarray(start,start+size);
    assert.equal(size,u32(p+24));
    assert.equal(crc32(data),u32(p+16));
    assert(!files.has(name));
    files.set(name,data);
    p += 46 + nameSize + u16(p+30) + u16(p+32);
  }
  assert.equal(p,end);
  return files;
}

test("ZIP round trip preserves session, split MIDI and original per-hit WAV bytes", () => {
  const original = structuredClone(song);
  const zip = bundle(song,renders);
  assert.deepEqual(song,original);
  assert.deepEqual(zip,bundle(song,renders));
  const files = readZip(zip);
  assert.equal(files.size,7);
  assert.deepEqual(JSON.parse(files.get("Session.json")),original);
  assert.deepEqual(files.get("Performance.mid"),Buffer.from(midi(song)));
  const project = files.get("Band.RPP").toString();
  assert(!project.includes("../other"));
  const stack = [], tracks = [];
  let item;
  for (const raw of project.trim().split(/\r?\n/)) {
    const line = raw.trim();
    const parent = stack.at(-1);
    if (line.startsWith("<")) {
      const block = line.slice(1).split(" ")[0];
      assert.equal(parent, {REAPER_PROJECT:undefined, TRACK:"REAPER_PROJECT", ITEM:"TRACK", SOURCE:"ITEM"}[block]);
      stack.push(block);
      if (block === "TRACK") tracks.push({items:[]});
      if (block === "ITEM") tracks.at(-1).items.push(item = {});
      if (block === "SOURCE") assert.equal(line,"<SOURCE WAVE");
    } else if (line === ">") assert(stack.pop());
    else if (parent === "TRACK" && line.startsWith("NAME ")) tracks.at(-1).name = JSON.parse(line.slice(5));
    else if (parent === "ITEM" && line.startsWith("POSITION ")) item.start = Number(line.slice(9));
    else if (parent === "ITEM" && line.startsWith("LENGTH ")) item.length = Number(line.slice(7));
    else if (parent === "SOURCE" && line.startsWith("FILE ")) item.path = JSON.parse(line.slice(5));
  }
  assert.deepEqual(stack,[]);
  assert.match(project,/TEMPO 96 4 4/);
  assert.match(project,/SELECTION 0 5\r/);
  assert.equal(project.match(/MIXFLAG 1/g).length,4);
  assert.deepEqual(tracks,[
    {name:"Pad 02",items:[
      {start:0,length:.5,path:"Audio/Pad-02-Hit-00003.wav"},
      {start:.0390625,length:.125,path:"Audio/Pad-02-Hit-00004.wav"},
      {start:1.5625,length:.5,path:"Audio/Pad-02-Hit-00001.wav"}
    ]},
    {name:"Pad 16",items:[{start:0,length:.1,path:"Audio/Pad-16-Hit-00002.wav"}]}
  ]);
  for (const track of tracks) for (const {path} of track.items) {
    const index = Number(path.match(/Hit-(\d+)/)[1]) - 1;
    assert.deepEqual(files.get(path),renders[index]);
  }
});

test("Invalid timing, notes, missing audio and truncated samples fail before export", () => {
  for (const patch of [{sound:16},{velocity:0},{pad:-1},{beat:-1},{beat:8},{beat:NaN}]) {
    assert.throws(() => midi({...song,hits:[{...song.hits[0],...patch}]}),RangeError);
  }
  assert.throws(() => midi({...song,bpm:0}),RangeError);
  assert.throws(() => bundle(song,[]), /one WAV/);
  assert.throws(() => bundle(song,[renders[0].subarray(0,60),...renders.slice(1)]),/WAV/);
});
