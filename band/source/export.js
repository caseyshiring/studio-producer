// Pure byte exporters. Session text and IDs never become paths or RPP commands.
(() => {
  "use strict";
  const gm = [36, 38, 42, 46, 41, 45, 48, 49, 39, 37, 54, 56, 51, 60, 62, 75];
  const ppq = 960;
  const utf8 = new TextEncoder();
  const padNumber = pad => String(pad + 1).padStart(2, "0");
  const padName = pad => "Pad " + padNumber(pad);
  const fileName = ({pad, index}) =>
    "Audio/Pad-" + padNumber(pad) + "-Hit-" + String(index + 1).padStart(5, "0") + ".wav";

  function performance({bpm, beats, hits}) {
    const tempo = Math.round(60000000 / bpm);
    const end = Math.round(beats * ppq);
    if (!Number.isFinite(bpm) || tempo < 1 || tempo > 0xffffff ||
        !Number.isFinite(beats) || end < 1 || end > 0x0fffffff || !Array.isArray(hits)) {
      throw new RangeError("Invalid tempo or song length");
    }
    const voices = Array.from({length: 16}, () => []);
    const notes = [];
    for (const [index, hit] of hits.entries()) {
      const {pad, sound, beat, velocity} = hit;
      if (!Number.isInteger(pad) || pad < 0 || pad >= 16 ||
          !Number.isInteger(sound) || sound < 0 || sound >= 16 ||
          !Number.isInteger(velocity) || velocity < 1 || velocity > 127 ||
          !Number.isFinite(beat) || beat < 0 || beat >= beats) {
        throw new RangeError("Invalid hit " + (index + 1));
      }
      const tick = Math.min(end - 1, Math.round(beat * ppq));
      notes.push({index, pad, beat, tick, key: gm[sound], velocity});
    }
    notes.sort((a, b) => a.beat - b.beat || a.index - b.index);
    // Short drum gates. End a previous note before retriggering the same key.
    const next = new Map();
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      const following = next.get(n.key);
      n.off = Math.min(n.tick + ppq / 8, following?.tick === n.tick ? following.off : following?.tick ?? end);
      next.set(n.key, n);
    }
    for (const n of notes) voices[n.pad].push(n);
    return {tempo, end, notes, groups: voices.filter(group => group.length)};
  }

  // Standard MIDI File. Integers are big-endian except delta times, which are VLQs.
  const be16 = n => [n >>> 8 & 255, n & 255];
  const be32 = n => [...be16(n >>> 16), ...be16(n)];
  function vlq(n) {
    const bytes = [n & 127];
    while ((n >>>= 7)) bytes.unshift(128 | (n & 127));
    return bytes;
  }

  function encodeMidi({tempo, end, notes, groups}, split) {
    const data = [...utf8.encode("MThd"), ...be32(6), ...be16(split ? 1 : 0),
      ...be16(split ? groups.length + 1 : 1), ...be16(ppq)];
    function track(label, rows, conductor) {
      const name = utf8.encode(label);
      const body = [0, 255, 3, ...vlq(name.length), ...name];
      if (conductor) {
        body.push(0, 255, 81, 3, tempo >>> 16, ...be16(tempo), 0, 255, 88, 4, 4, 2, 24, 8);
      }
      const events = [];
      for (const n of rows) {
        events.push([n.tick, 0x99, n.key, n.velocity], [n.off, 0x89, n.key, 0]);
      }
      events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      let previous = 0;
      for (const [at, status, key, value] of events) {
        body.push(...vlq(at - previous), status, key, value);
        previous = at;
      }
      body.push(...vlq(end - previous), 255, 47, 0);
      data.push(...utf8.encode("MTrk"), ...be32(body.length));
      for (const byte of body) data.push(byte);
    }
    track(split ? "Tempo" : "Drums", split ? [] : notes, true);
    if (split) for (const group of groups) track(padName(group[0].pad), group, false);
    return Uint8Array.from(data);
  }

  function midi(song, split = true) {
    return encodeMidi(performance(song), split);
  }

  // Read actual sample duration. Never estimate the tail from the next trigger.
  function seconds(wav) {
    if (!(wav instanceof Uint8Array) || wav.length < 44) throw Error("Missing WAV");
    const v = new DataView(wav.buffer, wav.byteOffset, wav.byteLength);
    const u32 = i => v.getUint32(i, true);
    const u16 = i => v.getUint16(i, true);
    const tag = i => String.fromCharCode(...wav.subarray(i, i + 4));
    if (tag(0) !== "RIFF" || u32(4) + 8 !== wav.length || tag(8) !== "WAVE") {
      throw Error("Invalid WAV header");
    }
    let rate, stride, size;
    let i = 12;
    while (i + 8 <= wav.length) {
      const length = u32(i + 4);
      const p = i + 8;
      if (p + length > wav.length) throw Error("Truncated WAV");
      if (tag(i) === "fmt ") {
        if (length < 16 || rate !== undefined || ![1, 3].includes(u16(p))) {
          throw Error("Expected uncompressed WAV");
        }
        rate = u32(p + 4);
        stride = u16(p + 12);
        if (!stride || stride !== u16(p + 2) * u16(p + 14) / 8 || rate * stride !== u32(p + 8)) {
          throw Error("Invalid WAV frame size");
        }
      } else if (tag(i) === "data") {
        if (size !== undefined) throw Error("Ambiguous WAV");
        size = length;
      }
      i = p + length + (length & 1);
    }
    if (i !== wav.length || !rate || !size || size % stride) throw Error("Invalid WAV data");
    return size / stride / rate;
  }

  function project(song, groups, renders) {
    const duration = song.beats * 60 / song.bpm;
    const lines = ['<REAPER_PROJECT 0.1 "7.0" 0', '  TEMPO ' + song.bpm + ' 4 4',
      '  ITEMMIX 1', '  SELECTION 0 ' + duration, '  SELECTION2 0 ' + duration];
    for (const group of groups) {
      const label = padName(group[0].pad);
      lines.push('  <TRACK', '    NAME "' + label + '"', '    MAINSEND 1 0');
      for (const n of group) {
        const length = seconds(renders[n.index]);
        lines.push('    <ITEM', '      POSITION ' + n.beat * 60 / song.bpm,
          '      LENGTH ' + length, '      LOOP 0', '      MIXFLAG 1',
          '      FADEIN 1 0 0', '      FADEOUT 1 0 0',
          '      NAME "' + label + ' - Hit ' + (n.index + 1) + '"',
          '      VOLPAN 1 0 1 -1', '      SOFFS 0', '      <SOURCE WAVE',
          '        FILE "' + fileName(n) + '"', '      >', '    >');
      }
      lines.push('  >');
    }
    return utf8.encode(lines.concat('>', '').join('\r\n'));
  }

  const table = Uint32Array.from({length: 256}, (_, value) => {
    for (let i = 0; i < 8; i++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
    return value;
  });
  function crc32(bytes) {
    let crc = -1;
    for (let i = 0; i < bytes.length; i++) crc = (crc >>> 8) ^ table[(crc ^ bytes[i]) & 255];
    return (crc ^ -1) >>> 0;
  }

  // Stored ZIP32 with ASCII names and a deterministic DOS date of 1980-01-01.
  function zip(files) {
    const count = files.length;
    const entries = files.map(([path, data]) => ({name: utf8.encode(path), data}));
    const localSize = entries.reduce((n, f) => n + 30 + f.name.length + f.data.length, 0);
    const directorySize = entries.reduce((n, f) => n + 46 + f.name.length, 0);
    const size = localSize + directorySize + 22;
    if (count >= 65535 || size >= 0xffffffff) throw Error("Session exceeds ZIP32 limits");
    const out = new Uint8Array(size);
    const v = new DataView(out.buffer);
    let pos = 0;
    function word(x) { v.setUint16(pos, x, true); pos += 2; }
    function dword(x) { v.setUint32(pos, x, true); pos += 4; }
    function put(bytes) { out.set(bytes, pos); pos += bytes.length; }
    function info(f) {
      word(20); word(0); word(0); word(0); word(33);
      dword(f.crc); dword(f.data.length); dword(f.data.length);
      word(f.name.length); word(0);
    }
    for (const f of entries) {
      f.offset = pos;
      f.crc = crc32(f.data);
      dword(0x04034b50); info(f); put(f.name); put(f.data);
    }
    for (const f of entries) {
      dword(0x02014b50); word(20); info(f);
      word(0); word(0); word(0); dword(0); dword(f.offset);
      put(f.name);
    }
    dword(0x06054b50); word(0); word(0); word(count); word(count);
    dword(directorySize); dword(localSize); word(0);
    return out;
  }

  function bundle(song, renders) {
    const score = performance(song);
    if (!Array.isArray(renders) || renders.length !== song.hits.length) {
      throw Error("Expected one WAV per hit");
    }
    const files = [
      ["Band.RPP", project(song, score.groups, renders)],
      ["Performance.mid", encodeMidi(score, true)],
      ["Session.json", utf8.encode(JSON.stringify(song, null, 2) + "\n")]
    ];
    for (const note of score.notes) files.push([fileName(note), renders[note.index]]);
    return zip(files);
  }

  // Only the checked Studio project is embedded by build.py. Session strings never enter the RPP.
  const studio = null /* STUDIO_RPP */;
  function editable(song) {
    if (!studio || !song.hits.length || song.hits.length>4096 ||
        song.bpm<40 || song.bpm>220 || ![4,8,16,32,64,128,256].includes(song.beats))
      throw Error("Use a recorded Take Room loop and the bundled app.");
    // This dry sampler has no independent per-note volume. Round attenuation
    // down and exclude silence before computing retriggers or collisions.
    const hits=[];
    for(const h of song.hits){
      if(!Number.isFinite(h.volume)||h.volume<0||h.volume>1.5)throw Error("Invalid hit volume.");
      const velocity=Math.floor(h.velocity*Math.min(1,h.volume));
      if(velocity>0)hits.push({...h,velocity});
    }
    const {end,notes}=performance({...song,hits}), length=song.beats*60/song.bpm;
    const hex=x=>x.toString(16).padStart(2,'0');
    const used=new Set(), events=[];
    for(const n of notes){
      const slot=n.tick*128+n.key;
      if(used.has(slot))throw Error("Two hits use the same sound at the same time. Move one slightly or use Audio items.");
      used.add(slot);
      events.push([n.tick,0x99,n.key,n.velocity],[n.off,0x89,n.key,0]);
    }
    events.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    events.push([end,0xb0,123,0]);
    let previous=0;
    const rows=events.map(([at,status,key,value])=>{
      const line='        E '+(at-previous)+' '+[status,key,value].map(hex).join(' ');
      previous=at;
      return line;
    });
    const rpp=studio.replace('  TEMPO 96 4 4 0','  TEMPO '+song.bpm+' 4 4 0')
      .replace('  SELECTION 0 5\n  SELECTION2 0 5','  SELECTION 0 '+length+'\n  SELECTION2 0 '+length)
      .replace('      LENGTH 5\n','      LENGTH '+length+'\n')
      .replace('Two bars • edit any note','Take Room • edit any note')
      .replace(/^(?:        E [^\n]+\n)+/m,()=>rows.join('\n')+'\n');
    const files=[['Studio.RPP',utf8.encode(rpp)],['Session.json',utf8.encode(JSON.stringify(song,null,2)+'\n')]];
    for(let sound=0;sound<16;sound++)
      files.push(['kit/'+padNumber(sound)+'.wav',Kit.wav(Kit.render({sound,velocity:127}))]);
    return zip(files);
  }
  globalThis.BandExport = Object.freeze({midi, bundle, editable});
})();
