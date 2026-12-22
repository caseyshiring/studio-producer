// Original synthesized one-shots. No playback, device access or sample downloads.
(() => {
  'use strict';
  const rate = 44100, tau = 2 * Math.PI;
  const frames = seconds => Math.round(seconds * rate);
  const names = Object.freeze([
    'Kick', 'Snare', 'Closed hat', 'Open hat', 'Low tom', 'Mid tom', 'High tom', 'Crash',
    'Clap', 'Rim', 'Tambourine', 'Cowbell', 'Ride', 'Bongo', 'Conga', 'Claves'
  ]);
  const lengths = [.68, .42, .14, .68, .78, .67, .58, 1.55, .48, .19, .39, .46, 1.48, .33, .49, .16];
  const levels = [.59, .55, .29, .27, .52, .51, .48, .31, .51, .43, .28, .34, .28, .43, .45, .36];
  const cache = [];

  function source(id, shape) {
    const key = shape === 'original' ? id : shape;
    if (cache[key]) return cache[key];
    const out = new Float32Array(frames(lengths[id]));
    let seed = 44831 + 271 * id;
    function noise() {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    }

    // Each membrane mode starts sharp and settles independently.
    function tone(hz, amp, decay, bend = 0, settle = .012, delay = 0) {
      let phase = 0;
      const step = hz * tau / rate;
      const damp = Math.exp(-1 / (rate * decay));
      // Fixed cymbal partials only need one trigonometric evaluation per strike.
      if (!bend) {
        const a = 2 * Math.cos(step) * damp, b = damp * damp;
        let prev = -amp * Math.sin(step) / damp, cur = 0;
        for (let i = frames(delay); i < out.length; i++) {
          out[i] += cur;
          const next = a * cur - b * prev;
          prev = cur;
          cur = next;
        }
        return;
      }
      const relax = Math.exp(-1 / (rate * settle));
      for (let i = frames(delay); i < out.length && amp > .00001; i++) {
        out[i] += amp * Math.sin(phase);
        phase += step * (1 + bend);
        bend *= relax;
        amp *= damp;
      }
    }

    // Damped, band-limited noise for wires, mallets, stick impacts and metal.
    function band(hz, q, amp, decay, delay = 0, attack = .0003) {
      const w = tau * hz / rate, a = Math.sin(w) / (2 * q);
      const k = a / (1 + a), b = 2 * Math.cos(w) / (1 + a), c = (a - 1) / (1 + a);
      const damp = Math.exp(-1 / (rate * decay)), rise = Math.exp(-1 / (rate * attack));
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0, start = 1;
      for (let i = frames(delay); i < out.length && amp > .00001; i++) {
        const x = noise(), y = k * (x - x2) + b * y1 + c * y2;
        out[i] += amp * y * (1 - start);
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        amp *= damp;
        start *= rise;
      }
    }

    if (id === 0) {
      // Soundcheck's 12/72 bend ratio, or a gentler onset with less beater noise.
      const bend = shape === 'steady' ? 2.35 * (12 / 72) : 2.35;
      const beater = shape === 'soft' ? .025 / .22 : 1;
      tone(49, 1.12, .122, bend, .015);
      tone(98, .33, .054, bend, .015);
      tone(470, .25 * beater, .005, 3.5, .0016);
      band(3700, .8, .49 * beater, .004);
      if (shape === 'soft') {
        for (let i = 0; i < out.length; i++) out[i] *= 1 - Math.exp(-i / (rate * .009));
      }
    } else if (id === 1) {
      tone(181, .78, .054, .36);
      tone(327, .47, .043, .18);
      tone(692, .24, .021, .09);
      band(1300, 1, 1.22, .028);
      band(4700, .62, 1.45, .066, .001, .003);
      band(9700, 1.3, .77, .045);
    } else if ([2, 3, 7, 12].includes(id)) {
      const crash = id === 7, ride = id === 12;
      const decay = crash ? .335 : ride ? .296 : id === 3 ? .133 : .022;
      const swell = crash ? .019 : .003;
      band(10300, 1.5, 1.1, decay * .73, 0, swell);
      band(7180, 2, .94, decay, 0, swell);
      band(4380, 2.7, .65, decay, 0, swell);
      band(8000, 1.7, 1, .009);
      if (crash || ride) band(2500, 1.6, .71, decay, 0, swell);
      // Dense, inharmonic partials above the sizzle.
      for (let i = 0; i < 23; i++) {
        const hz = (crash || ride ? 1600 : 4100) + (i + noise() * .42) * 308;
        tone(hz, .055, decay * (.91 + .24 * noise()), 0, .033, .002 * (1 + noise()));
      }
      if (ride) {
        tone(1939, .29, .18);
        tone(3125, .22, .122);
        tone(4988, .18, .075);
      }
    } else if ([4, 5, 6, 13, 14].includes(id)) {
      const hand = id >= 13;
      const hz = hand ? (id === 13 ? 368 : 220) : [98, 131, 175][id - 4];
      const decay = lengths[id] * .185;
      tone(hz, .95, decay, hand ? .19 : .34, .024);
      tone(hz * 1.594, hand ? .67 : .38, decay * .58, .14);
      tone(hz * 2.139, .32, decay * .35, .21);
      tone(hz * 2.65, .22, .014, .11);
      band(hand ? 1540 : 2920, .75, hand ? 1.1 : .68, .009);
    } else if (id === 8) {
      for (const t of [0, .011, .021, .034]) {
        band(1170, 1.56, 1.52, .0057, t);
        band(2380, .91, 1.28, .008, t);
      }
      band(1710, 1.06, 1.07, .07, .034, .002);
      band(5830, 1.13, .58, .048, .034);
    } else if (id === 9) {
      tone(478, .56, .021, .22);
      tone(1284, .82, .026);
      tone(1790, .51, .019);
      band(2370, 1.13, 1.37, .006);
    } else if (id === 10) {
      for (const t of [0, .009, .026, .047]) {
        band(8990, 1.44, .84, .052, t);
        band(5430, 3.22, .73, .037, t);
        for (const hz of [3850, 6047, 7680, 9870]) tone(hz + 181 * noise(), .097, .058, 0, .01, t);
      }
      tone(361, .33, .022);
    } else if (id === 11) {
      for (const hz of [542, 803]) {
        tone(hz, .69, .082, .017);
        tone(hz * 3.01, .22, .038);
        tone(hz * 4.96, .11, .019);
      }
      band(1830, 1.29, 1, .008);
    } else {
      tone(2160, .84, .019, .032, .004);
      tone(3028, .38, .013);
      tone(1310, .29, .009);
      band(2700, 1, .94, .005);
    }

    // Round the peaks, remove DC, then trim to a per-instrument ceiling.
    let dc = 0, peak = 0;
    for (let i = 0; i < out.length; i++) {
      const value = Math.tanh(out[i] * 1.16);
      dc += .002 * (value - dc);
      out[i] = (value - dc) * Math.min(1, i / 14, (out.length - i - 1) / 640);
      peak = Math.max(peak, Math.abs(out[i]));
    }
    for (let i = 0; i < out.length; i++) out[i] *= levels[id] / peak;
    return cache[key] = out;
  }

  function space(input, fx, right) {
    if (fx === 'dry' || fx === 'drive' || fx === 'lofi') return input;
    const echo = fx === 'echo';
    const output = new Float32Array(input.length + frames(echo ? .82 : .62));
    output.set(input);
    if (echo) {
      let filtered = 0;
      const interval = frames(.192);
      const gains = [1, 2, 3, 4].map(n => ((n % 2 === 0) === right ? .37 : .16) * .56 ** (n - 1));
      for (let i = 0; i < input.length; i++) {
        filtered += .43 * (input[i] - filtered);
        for (let n = 1; n <= 4; n++) {
          output[i + n * interval] += filtered * gains[n - 1];
        }
      }
    } else {
      // Parallel damped early reflections with short, unequal feedback paths.
      for (const delay of (right ? [811, 1297, 1451, 1949] : [907, 1151, 1567, 1877])) {
        const ring = new Float32Array(delay);
        let low = 0;
        for (let i = 0; i < output.length; i++) {
          const j = i % delay;
          low += .53 * (ring[j] - low);
          ring[j] = (i < input.length ? input[i] : 0) + low * .62;
          output[i] += low * .137;
        }
      }
    }
    for (let i = 0; i < 640; i++) output[output.length - 1 - i] *= i / 640;
    return output;
  }

  function render({sound, velocity = 100, volume = 1, pan = 0, fx = 'dry', shape = 'original'}) {
    if (!Number.isInteger(sound) || sound < 0 || sound >= names.length ||
        !Number.isFinite(velocity) || velocity < 1 || velocity > 127 ||
        !Number.isFinite(volume) || volume < 0 || volume > 1.5 ||
        !Number.isFinite(pan) || Math.abs(pan) > 1 ||
        !['dry', 'room', 'echo', 'drive', 'lofi'].includes(fx)) throw new RangeError('Invalid hit');

    if (shape !== 'original' && (sound !== 0 || !['steady','soft'].includes(shape))) throw new RangeError('Invalid kick shape');
    const raw = source(sound, shape), mono = new Float32Array(raw.length);
    const strength = velocity / 127;
    let low = 0, held = 0;
    for (let i = 0; i < raw.length; i++) {
      low += .22 * (raw[i] - low);
      let sample = low + (.29 + .71 * strength) * (raw[i] - low);
      if (fx === 'drive') sample = .59 * Math.tanh(4.15 * sample);
      if (fx === 'lofi') {
        if (i % 4 === 0) held = Math.round(sample * 98) / 98;
        sample = .74 * held + .26 * sample;
      }
      mono[i] = sample * Math.min(1, (raw.length - i - 1) / 32);
    }
    const left = space(mono, fx, false), right = space(mono, fx, true);
    const l = new Float32Array(left.length), r = new Float32Array(right.length);
    let peak = 0;
    for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    const gain = volume * strength ** 1.12 * Math.min(1, .62 / peak);
    const gl = Math.sqrt((1 - pan) * .5) * gain, gr = Math.sqrt((1 + pan) * .5) * gain;
    for (let i = 0; i < left.length; i++) {
      l[i] = left[i] * gl;
      r[i] = right[i] * gr;
    }
    return [l, r];
  }

  function wav([left, right]) {
    const size = left.length * 4;
    if (!Number.isSafeInteger(size) || left.length !== right.length || size + 36 > 0xffffffff)
      throw new RangeError('Invalid stereo length');
    const bytes = new Uint8Array(44 + size), view = new DataView(bytes.buffer);
    const tag = (i, s) => { for (const c of s) bytes[i++] = c.charCodeAt(0); };
    const u32 = (i, n) => view.setUint32(i, n, true);
    const u16 = (i, n) => view.setUint16(i, n, true);
    tag(0, 'RIFF'); u32(4, 36 + size); tag(8, 'WAVEfmt '); u32(16, 16);
    u16(20, 1); u16(22, 2); u32(24, rate); u32(28, rate * 4);
    u16(32, 4); u16(34, 16); tag(36, 'data'); u32(40, size);
    const encode = value => {
      if (!Number.isFinite(value)) throw new RangeError('Non-finite audio sample');
      return Math.max(-32768, Math.min(32767, Math.round(value * 32768)));
    };
    for (let i = 0; i < left.length; i++) {
      view.setInt16(44 + 4 * i, encode(left[i]), true);
      view.setInt16(46 + 4 * i, encode(right[i]), true);
    }
    return bytes;
  }

  globalThis.Kit = Object.freeze({names, render, wav});
})();
