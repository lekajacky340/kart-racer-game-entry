// EMBERFALL GP — KART EDITION: procedural WebAudio. No sound files: the
// engine is an oscillator that follows speed, the drift is filtered noise,
// the countdown is three beeps and a higher GO, items blip, the finish
// plays a little fanfare. M mutes. Everything is guarded: with no audio
// device the game just stays silent.
export function createAudio() {
  return { ctx: null, muted: false, engine: null, engineGain: null, noise: null, noiseGain: null };
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    const osc = audio.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 60;
    const gain = audio.ctx.createGain();
    gain.gain.value = 0;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start();
    audio.engine = osc;
    audio.engineGain = gain;
    const len = audio.ctx.sampleRate * 1;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = audio.ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const nf = audio.ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 900;
    const ng = audio.ctx.createGain();
    ng.gain.value = 0;
    noise.connect(nf);
    nf.connect(ng);
    ng.connect(audio.ctx.destination);
    noise.start();
    audio.noiseGain = ng;
  } catch {
    audio.ctx = null;
  }
  return audio.ctx;
}

export function resumeAudio(audio) {
  const ctx = ensure(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  try {
    if (audio.engineGain) audio.engineGain.gain.value = 0;
    if (audio.noiseGain) audio.noiseGain.gain.value = 0;
  } catch {
    // Silent.
  }
}

// Called every frame while racing: engine pitch follows speed, drift hisses.
// Never throws: audio is cosmetic, and a stub AudioContext must not be
// able to stall the game loop.
export function audioFrame(audio, speed, drifting, boosting) {
  if (audio.muted) return;
  try {
    const ctx = ensure(audio);
    if (!ctx || !audio.engine) return;
    const s = Math.abs(speed);
    audio.engine.frequency.value = 55 + (s / 450) * 165 + (boosting ? 40 : 0);
    audio.engineGain.gain.value = s > 5 ? 0.045 + (s / 450) * 0.03 : 0;
    if (audio.noiseGain) audio.noiseGain.gain.value = drifting ? 0.05 : 0;
  } catch {
    // Silent.
  }
}

function blip(audio, freq, dur, type, vol, when = 0) {
  if (audio.muted) return;
  try {
    const ctx = ensure(audio);
    if (!ctx) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type || 'square';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.06, t);
    // Headless shells sometimes ship a partial AudioParam: ramp only if
    // the method is really there, and never let audio kill the game loop.
    try {
      if (typeof gain.gain.exponentialRampToValueAtTime === 'function') {
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      } else if (typeof gain.gain.linearRampToValueAtTime === 'function') {
        gain.gain.linearRampToValueAtTime(0.001, t + dur);
      }
    } catch {
      // No ramp: the note just stops.
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    // No audio device, or a stub implementation: stay silent.
  }
}

export function audioCountdown(audio, light) {
  blip(audio, light === 0 ? 880 : 440, 0.16, 'square', 0.07);
}

export function audioItem(audio) {
  blip(audio, 660, 0.09, 'sine', 0.07);
  blip(audio, 990, 0.12, 'sine', 0.06, 0.08);
}

export function audioBump(audio) {
  blip(audio, 140, 0.12, 'sawtooth', 0.08);
}

export function audioSpin(audio) {
  blip(audio, 520, 0.3, 'sawtooth', 0.06);
  blip(audio, 260, 0.3, 'sawtooth', 0.05, 0.1);
}

export function audioFinish(audio) {
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => blip(audio, f, 0.22, 'triangle', 0.08, i * 0.13));
}

export function audioBoost(audio) {
  blip(audio, 300, 0.25, 'sawtooth', 0.05);
}
