let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export function playSoftClick(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(240, now + 0.045);

  gain.gain.setValueAtTime(0.06, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.055);
}

export function playFoilRustle(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = createNoiseBuffer(ctx, 0.09);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(3200, now);
  filter.frequency.exponentialRampToValueAtTime(4800, now + 0.08);
  filter.Q.setValueAtTime(2.6, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.038, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
}

export function playTearTick(enabled: boolean, progress: number): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const source = ctx.createBufferSource();
  source.buffer = createNoiseBuffer(ctx, 0.045);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  const freq = 2200 + progress * 4200;
  filter.frequency.setValueAtTime(freq, now);
  filter.Q.setValueAtTime(2.1, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.065, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
}

export function playPackTear(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // High-energy metallic foil rip noise sweep
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.48);

  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(1600, now);
  bandpass.frequency.exponentialRampToValueAtTime(7200, now + 0.2);
  bandpass.frequency.exponentialRampToValueAtTime(2400, now + 0.46);
  bandpass.Q.setValueAtTime(1.25, now);

  const ripGain = ctx.createGain();
  ripGain.gain.setValueAtTime(0.02, now);
  ripGain.gain.linearRampToValueAtTime(0.22, now + 0.045);
  ripGain.gain.linearRampToValueAtTime(0.15, now + 0.26);
  ripGain.gain.exponentialRampToValueAtTime(0.001, now + 0.47);

  noise.connect(bandpass);
  bandpass.connect(ripGain);
  ripGain.connect(ctx.destination);
  noise.start(now);

  // Bass pop thump at the moment the seal bursts open
  const popOsc = ctx.createOscillator();
  const popGain = ctx.createGain();
  popOsc.type = 'sine';
  popOsc.frequency.setValueAtTime(190, now + 0.04);
  popOsc.frequency.exponentialRampToValueAtTime(52, now + 0.26);

  popGain.gain.setValueAtTime(0.001, now + 0.04);
  popGain.gain.linearRampToValueAtTime(0.22, now + 0.055);
  popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

  popOsc.connect(popGain);
  popGain.connect(ctx.destination);
  popOsc.start(now + 0.04);
  popOsc.stop(now + 0.3);
}

export function playCardSlide(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Airy slide whoosh
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.56);

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(620, now);
  filter.frequency.exponentialRampToValueAtTime(2800, now + 0.28);
  filter.frequency.exponentialRampToValueAtTime(900, now + 0.54);
  filter.Q.setValueAtTime(1.1, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.075, now + 0.16);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);

  // Subtle anticipation riser shimmer
  const riser = ctx.createOscillator();
  const riserGain = ctx.createGain();
  riser.type = 'triangle';
  riser.frequency.setValueAtTime(220, now);
  riser.frequency.exponentialRampToValueAtTime(587.33, now + 0.52);

  riserGain.gain.setValueAtTime(0.001, now);
  riserGain.gain.linearRampToValueAtTime(0.032, now + 0.34);
  riserGain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);

  riser.connect(riserGain);
  riserGain.connect(ctx.destination);
  riser.start(now);
  riser.stop(now + 0.6);
}

export function playHoloReveal(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Crisp punchy impact boom
  const boom = ctx.createOscillator();
  const boomGain = ctx.createGain();
  boom.type = 'sine';
  boom.frequency.setValueAtTime(150, now);
  boom.frequency.exponentialRampToValueAtTime(48, now + 0.34);
  boomGain.gain.setValueAtTime(0.001, now);
  boomGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
  boomGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
  boom.connect(boomGain);
  boomGain.connect(ctx.destination);
  boom.start(now);
  boom.stop(now + 0.38);

  // Heroic radiant D major ninth arpeggio chime
  const notes = [293.66, 369.99, 440.0, 587.33, 659.25, 880.0, 1174.66];
  notes.forEach((freq, idx) => {
    const start = now + 0.04 + idx * 0.052;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = idx >= 4 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.004, start + 0.9);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(idx >= 5 ? 0.032 : idx >= 3 ? 0.048 : 0.058, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.25);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 1.3);
  });
}

export function playCardFlip(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const noise = ctx.createBufferSource();
  noise.buffer = createNoiseBuffer(ctx, 0.14);

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(1400, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.03);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

export function playCoinChime(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [987.77, 1318.51];
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.06;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.065, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.26);
  });
}

export function playFullArtReveal(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Deep velvet sub-impact drop
  const sub = ctx.createOscillator();
  const subGain = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(165, now);
  sub.frequency.exponentialRampToValueAtTime(42, now + 0.55);
  subGain.gain.setValueAtTime(0.001, now);
  subGain.gain.linearRampToValueAtTime(0.22, now + 0.02);
  subGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.6);
  sub.connect(subGain);
  subGain.connect(ctx.destination);
  sub.start(now);
  sub.stop(now + 0.62);

  // Shimmering celestial ascending chord cascade (Dmaj9#11 feel)
  const chord = [293.66, 369.99, 440.0, 554.37, 659.25, 739.99, 880.0, 1174.66, 1479.98];
  chord.forEach((freq, idx) => {
    const start = now + 0.03 + idx * 0.048;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx >= 5 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.006, start + 1.35);

    const peak = idx >= 7 ? 0.028 : idx >= 4 ? 0.042 : 0.056;
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0006, start + 1.65);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 1.7);
  });
}

export function playDailyRewardChime(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [783.99, 987.77, 1174.66, 1567.98];
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.055;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = idx === notes.length - 1 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.068, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.42);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.45);
  });
}

export function playCandyCatch(enabled: boolean, combo = 1): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const pitchBoost = Math.min(combo, 6) * 55;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(660 + pitchBoost, now);
  osc.frequency.exponentialRampToValueAtTime(990 + pitchBoost, now + 0.085);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.07, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.18);
}

export function playCoalThud(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(160, now);
  osc.frequency.exponentialRampToValueAtTime(62, now + 0.18);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(420, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.085, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.21);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.22);
}

export function playQuizWrong(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [330, 261.63];
  notes.forEach((freq, idx) => {
    const start = now + idx * 0.09;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.06, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.16);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.18);
  });
}
