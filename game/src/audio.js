// Stadium Sparks — audio: every sound is synthesised with the WebAudio API.
// No audio files, no network: kick thumps, whistle blasts and a crowd that
// roars when the ball crosses the line.

export function createAudio() {
  let ctx = null;
  let crowdGain = null;
  let crowdNodes = null;
  let muted = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    // A low bed of crowd murmur that runs under the whole match.
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.0;
    crowdGain.connect(ctx.destination);
    crowdNodes = startCrowdMurmur(ctx, crowdGain);
    return ctx;
  }

  // Filtered noise, looped, sounds like a distant crowd.
  function startCrowdMurmur(audioCtx, out) {
    const len = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    const g = audioCtx.createGain();
    g.gain.value = 0.5;
    src.connect(filter).connect(g).connect(out);
    src.start();
    return { src, filter, g };
  }

  function setCrowdLevel(level, rampSeconds = 0.4) {
    if (!ctx || !crowdGain) return;
    crowdGain.gain.cancelScheduledValues(ctx.currentTime);
    crowdGain.gain.linearRampToValueAtTime(level, ctx.currentTime + rampSeconds);
  }

  function blip(frequency, seconds, type, volume, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function thump(volume) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.12);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  function whistleBlast(times, gapSeconds) {
    if (!ctx || muted) return;
    for (let i = 0; i < times; i++) {
      blip(2350, 0.28, 'square', 0.06, i * gapSeconds);
      blip(2480, 0.28, 'square', 0.04, i * gapSeconds);
    }
  }

  return {
    // Call from any user gesture (kick-off click / key) to unlock audio.
    unlock() { ensureContext(); },
    setMuted(value) { muted = value; },
    isMuted() { return muted; },

    kick(power = 1) { ensureContext(); thump(0.25 + 0.35 * power); },
    pass() { ensureContext(); thump(0.22); blip(620, 0.07, 'triangle', 0.08); },
    bounce() { ensureContext(); thump(0.10); },
    tackle() { ensureContext(); thump(0.30); blip(180, 0.08, 'sawtooth', 0.05); },

    // The crowd erupts: murmur swells, then a rising cheer of voices.
    goalCheer() {
      ensureContext();
      if (!ctx) return;
      setCrowdLevel(0.5, 0.15);
      blip(520, 0.5, 'triangle', 0.10);
      blip(660, 0.6, 'triangle', 0.10, 0.08);
      blip(780, 0.9, 'triangle', 0.12, 0.16);
      blip(1040, 0.7, 'sine', 0.08, 0.24);
      window.setTimeout(() => setCrowdLevel(0.10, 1.6), 1800);
    },

    kickoffWhistle() { ensureContext(); whistleBlast(1, 0); },
    fullTimeWhistle() { ensureContext(); whistleBlast(3, 0.45); setCrowdLevel(0.16, 0.3); },

    // Quiet murmur while the match runs.
    startMatchBed() { ensureContext(); setCrowdLevel(0.10, 1.0); },
    stopMatchBed() { setCrowdLevel(0.0, 0.5); },
  };
}
