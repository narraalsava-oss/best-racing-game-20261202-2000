// Sound, synthesised live with WebAudio: no audio files, no network. An engine hum that
// rises with speed, tyre noise while drifting, beeps for the countdown and a little fanfare
// at the finish. Everything is guarded, so a browser that refuses audio just plays silent.
export function createAudio() {
  const audio = {
    context: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidGain: null,
    muted: false,
    started: false,
  };
  return audio;
}

/** Start the audio graph. Call from a user gesture; safe to call more than once. */
export function startAudio(audio) {
  if (audio.started) {
    if (audio.context && audio.context.state === 'suspended') audio.context.resume().catch(() => {});
    return;
  }
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    audio.context = ctx;
    audio.master = ctx.createGain();
    audio.master.gain.value = 0.5;
    audio.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitched by speed.
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(filter);
    audio.engineOsc2.connect(filter);
    filter.connect(audio.engineGain);
    audio.engineGain.connect(audio.master);
    audio.engineOsc.start();
    audio.engineOsc2.start();

    // Skid: looped white noise through a band-pass.
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const skid = ctx.createBufferSource();
    skid.buffer = noise;
    skid.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1100;
    band.Q.value = 0.8;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    skid.connect(band);
    band.connect(audio.skidGain);
    audio.skidGain.connect(audio.master);
    skid.start();

    audio.started = true;
  } catch {
    audio.started = false;
  }
}

/** Per-frame sound: engine pitch follows speed, skid noise follows the slide. */
export function updateAudio(audio, speedKmh, drifting, racing) {
  if (!audio.started || !audio.context || audio.muted) return;
  const t = audio.context.currentTime;
  const rev = racing ? 0.25 + (speedKmh / 240) * 0.75 : 0.12;
  audio.engineOsc.frequency.setTargetAtTime(55 + rev * 165, t, 0.05);
  audio.engineOsc2.frequency.setTargetAtTime((55 + rev * 165) * 1.5 + 3, t, 0.05);
  audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + rev * 0.05 : 0, t, 0.08);
  audio.skidGain.gain.setTargetAtTime(drifting ? 0.12 : 0, t, 0.05);
}

/** A short beep: the countdown lights and the lap chime. */
export function beep(audio, frequency = 880, duration = 0.12, when = 0) {
  if (!audio.started || !audio.context || audio.muted) return;
  try {
    const t = audio.context.currentTime + when;
    const osc = audio.context.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency;
    const gain = audio.context.createGain();
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  } catch {
    // Silent is fine.
  }
}

/** The finish fanfare: four rising notes. */
export function fanfare(audio) {
  if (!audio.started || audio.muted) return;
  [523, 659, 784, 1047].forEach((freq, i) => beep(audio, freq, 0.22, i * 0.13));
}

/** A scrape burst: filtered noise, short and quiet. */
export function scrapeNoise(audio) {
  if (!audio.started || !audio.context || audio.muted) return;
  try {
    const ctx = audio.context;
    const t = ctx.currentTime;
    const noise = ctx.createBuffer(1, ctx.sampleRate * 0.15, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const gain = ctx.createGain();
    gain.gain.value = 0.14;
    src.connect(gain);
    gain.connect(audio.master);
    src.start(t);
  } catch {
    // Silent is fine.
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.master) audio.master.gain.value = audio.muted ? 0 : 0.5;
  return audio.muted;
}
