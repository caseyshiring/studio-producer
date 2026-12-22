'use strict';
// Read-only Web MIDI input boundary. No device discovery, permission request,
// outbound MIDI, persistence or global listeners. Caller supplies a selected input.
function readNote(bytes) {
  if (!(Array.isArray(bytes) || bytes instanceof Uint8Array) || bytes.length !== 3) return null;
  const [status, note, velocity] = bytes;
  if (![status, note, velocity].every(Number.isInteger) ||
      status < 128 || status > 159 || note < 0 || note > 127 || velocity < 0 || velocity > 127) return null;
  return {channel: (status & 15) + 1, note, velocity,
          attack: status >= 144 && velocity > 0};
}

function observePad({onHit = () => {}, clock = () => performance.now()} = {}) {
  let binding = null, phase = 'unmapped', reason = 'No input';
  let candidate = null, held = null, firstVelocity = null, since = 0;
  // A known collision stays unsafe even after another learn attempt.
  const collisions = new Set();
  const key = n => JSON.stringify([binding.port.id, n.channel, n.note]);
  const reset = why => {
    phase = 'unmapped'; reason = why; candidate = held = firstVelocity = null;
  };
  function usable(port) {
    return port?.type === 'input' && typeof port.id === 'string' && port.id.trim() &&
      port.state === 'connected' && port.connection === 'open';
  }
  function detach(why = 'Disconnected') {
    const old = binding;
    binding = null;
    reset(why);
    if (old) {
      old.port.removeEventListener('midimessage', old.receive);
      old.port.removeEventListener('statechange', old.change);
    }
  }
  function valid() {
    if (!binding) return false;
    if (!usable(binding.port) || binding.port.id !== binding.id) {
      detach('Input unavailable'); return false;
    }
    return true;
  }
  function snapshot() {
    valid();
    return {phase, reason, mapped: phase === 'mapped',
      target: phase === 'mapped' ? {id: binding.id, channel: candidate.channel, note: candidate.note} : null};
  }
  function begin() {
    if (!valid()) return false;
    reset('Tap B4 softly, then release'); since = clock(); phase = 'soft';
    return true;
  }
  function receive(e) {
    if (!valid() || phase === 'unmapped' || !Number.isFinite(e.timeStamp) || e.timeStamp < since) return;
    const n = readNote(e.data);
    if (!n) return;
    since = e.timeStamp; // equal times are possible with reduced clock precision
    const id = key(n);
    if (phase === 'mapped') {
      if (n.attack && id === key(candidate)) onHit({velocity:n.velocity, time:e.timeStamp});
      return;
    }
    if (!n.attack) {
      if (held !== id) return;
      held = null;
      if (phase === 'soft') {phase = 'hard'; reason = 'Tap B4 harder, then release';}
      else if (phase === 'hard') {phase = 'neighbor'; reason = 'Tap a different pad to check for overlap';}
      else if (phase === 'neighbor') {phase = 'confirm'; reason = 'Tap B4 once more to confirm';}
      else if (phase === 'confirm') {phase = 'mapped'; reason = 'B4 learned against one neighbor';}
      return;
    }
    if (held !== null) return reset('Overlapping hits. Start over');
    if (phase === 'neighbor') {
      if (id === key(candidate)) {
        collisions.add(id); return reset('Two pads share this signal');
      }
    } else {
      if (collisions.has(id)) return reset('Known shared signal');
      if (phase === 'soft') {candidate = n; firstVelocity = n.velocity;}
      else if (id !== key(candidate)) return reset('Different signal. Start over');
      else if (phase === 'hard' && n.velocity <= firstVelocity) return reset('No increase in velocity');
    }
    held = id;
  }
  function attach(port) {
    detach('Select one connected input');
    if (!usable(port)) return false;
    const session = {port, id:port.id};
    binding = session;
    session.receive = e => { if (binding === session && e.target === port) receive(e); };
    session.change = () => { if (binding === session) detach('Input changed. Learn again'); };
    port.addEventListener('midimessage', session.receive);
    port.addEventListener('statechange', session.change);
    reset('Ready to learn B4');
    return true;
  }
  return {attach, begin, snapshot, detach, invalidate: () => reset('Mapping changed. Learn again')};
}
if (typeof module !== 'undefined') module.exports = {readNote, observePad};
