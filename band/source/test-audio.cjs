// node test-audio.cjs, no audio device or filesystem output.
'use strict';
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
require('./audio.js');
const {names, render, wav} = globalThis.Kit;
const hash = data => createHash('sha256').update(data).digest('hex');
const energy = data => data.reduce((e, x) => e + x * x, 0);

assert.deepEqual(names, [
  'Kick', 'Snare', 'Closed hat', 'Open hat', 'Low tom', 'Mid tom', 'High tom', 'Crash',
  'Clap', 'Rim', 'Tambourine', 'Cowbell', 'Ride', 'Bongo', 'Conga', 'Claves'
]);

let peak = 0, count = 0;
function check(pair) {
  const [left, right] = pair;
  assert.equal(pair.length, 2);
  assert.equal(left.length, right.length);
  assert.notEqual(left, right);
  assert(left.length > 4410 && left.length < 44100 * 2.42);
  for (const data of pair) {
    assert(data instanceof Float32Array);
    assert(data[0] === 0 && data.at(-1) === 0);
    for (const x of data) peak = Math.max(peak, Math.abs(x));
  }
  assert(peak <= .930001, 'Clipping or non-finite sample');
  count++;
  return pair;
}

const unique = new Set(), fingerprints = [];
const timings = [];
for (const sound of names.keys()) {
  const start = performance.now();
  const [dry, center] = check(render({sound}));
  timings.push(performance.now() - start);
  assert.deepEqual(dry, center);
  fingerprints.push(hash(dry));
  const [left, muted] = check(render({sound, pan:-1}));
  assert(energy(muted) === 0);
  assert(Math.abs(energy(left) - 2 * energy(dry)) < 1e-5 * energy(left));
  const [half] = check(render({sound, volume:.5}));
  assert.deepEqual(half, dry.map(x => x / 2));
  const [silent] = check(render({sound, volume:0}));
  assert(energy(silent) === 0);

  for (const fx of ['dry', 'drive', 'lofi', 'room', 'echo']) {
    const hit = Object.freeze({sound, fx, velocity:100});
    const [a, b] = check(render(hit));
    const signature = hash(a);
    unique.add(signature);
    assert(energy(a.slice(0, 441)) > .0001, 'Missing onset');
    if (fx === 'room' || fx === 'echo') {
      assert(energy(a.slice(dry.length)) > 0);
      assert(energy(b.slice(dry.length)) > 0);
      assert.notEqual(signature, hash(b));
    } else {
      assert.equal(a.length, dry.length);
      assert.deepEqual(a, b);
    }
    const [quiet] = check(render({...hit, velocity:1}));
    const [soft] = check(render({...hit, velocity:48}));
    const [hard] = check(render({...hit, velocity:127}));
    assert(energy(quiet) > 0 && energy(quiet) < energy(soft));
    assert(energy(soft) < energy(a) && energy(a) < energy(hard));
    for (const pan of [-1, 1]) {
      const pair = check(render({...hit, volume:1.5, velocity:127, pan}));
      assert(energy(pair[pan < 0 ? 1 : 0]) === 0);
    }
    a.fill(0);
    assert.equal(hash(render(hit)[0]), signature, 'Render leaked shared data');
  }
}
assert.equal(unique.size, 80);
delete require.cache[require.resolve('./audio.js')];
require('./audio.js');
for (let i = 15; i >= 0; i--) {
  assert.equal(hash(globalThis.Kit.render({sound:i})[0]), fingerprints[i]);
}

const bytes = wav([new Float32Array([0, 1, -.5, -2]), new Float32Array([.5, -1, 0, 2])]);
assert(bytes instanceof Uint8Array);
const pcm = Buffer.from(bytes);
assert.equal(pcm.toString('ascii', 0, 4), 'RIFF');
assert.equal(pcm.readUInt32LE(4), pcm.length - 8);
assert.equal(pcm.toString('ascii', 8, 16), 'WAVEfmt ');
assert.equal(pcm.readUInt32LE(16), 16);
assert.equal(pcm.readUInt16LE(20), 1);
assert.equal(pcm.readUInt16LE(22), 2);
assert.equal(pcm.readUInt32LE(24), 44100);
assert.equal(pcm.readUInt32LE(28), 176400);
assert.equal(pcm.readUInt16LE(32), 4);
assert.equal(pcm.readUInt16LE(34), 16);
assert.equal(pcm.toString('ascii', 36, 40), 'data');
assert.equal(pcm.readUInt32LE(40), 16);
assert.deepEqual(Array.from({length:8}, (_, i) => pcm.readInt16LE(44 + 2*i)),
  [0, 16384, 32767, -32768, -16384, 0, -32768, 32767]);
assert.throws(() => wav([[0], []]), RangeError);
assert.throws(() => wav([[NaN], [1]]), RangeError);
for (const bad of [{sound:-1}, {sound:16}, {sound:.2}, {velocity:0}, {velocity:128},
                   {pan:NaN}, {pan:-2}, {volume:1.51}, {volume:-1}, {fx:'wet'}]) {
  assert.throws(() => render({sound:0, ...bad}), RangeError);
}
console.log('PASS', process.version, {count, unique:unique.size, peak, coldMaxMs: Math.max(...timings).toFixed(2)});
