// Lightweight Web Audio API Sound Effects for GREEDSTREET

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playDiceRollSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Short noise burst for crisp acrylic/ivory dice-on-wood clack
  const noiseDuration = 0.036;
  const bufferSize = Math.floor(ctx.sampleRate * noiseDuration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let s = 0; s < bufferSize; s++) {
    data[s] = (Math.random() * 2 - 1) * Math.exp(-s / (bufferSize * 0.26));
  }

  // Dual-die bounce timings on a solid wooden table (initial drop + decelerating clatter)
  const bounces = [
    { offset: 0.0, vol: 0.34, woodFreq: 135, clackFreq: 2150 },
    { offset: 0.046, vol: 0.28, woodFreq: 155, clackFreq: 2480 },
    { offset: 0.105, vol: 0.3, woodFreq: 125, clackFreq: 1920 },
    { offset: 0.17, vol: 0.22, woodFreq: 162, clackFreq: 2640 },
    { offset: 0.245, vol: 0.17, woodFreq: 138, clackFreq: 2050 },
    { offset: 0.33, vol: 0.12, woodFreq: 148, clackFreq: 2320 },
    { offset: 0.42, vol: 0.075, woodFreq: 128, clackFreq: 1850 },
  ];

  bounces.forEach(({ offset, vol, woodFreq, clackFreq }) => {
    const t = now + offset;

    // 1. Crisp die-on-wood clack transient
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const clackFilter = ctx.createBiquadFilter();
    clackFilter.type = 'bandpass';
    clackFilter.frequency.setValueAtTime(clackFreq + (Math.random() - 0.5) * 260, t);
    clackFilter.Q.setValueAtTime(2.4, t);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(vol, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.034);

    noise.connect(clackFilter);
    clackFilter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(t);

    // 2. Warm wooden table resonance thud (low-passed wood body)
    const woodOsc = ctx.createOscillator();
    const woodFilter = ctx.createBiquadFilter();
    const wGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(woodFreq + (Math.random() - 0.5) * 18, t);
    woodOsc.frequency.exponentialRampToValueAtTime(56, t + 0.045);

    woodFilter.type = 'lowpass';
    woodFilter.frequency.setValueAtTime(480, t);

    wGain.gain.setValueAtTime(vol * 0.65, t);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);

    woodOsc.connect(woodFilter);
    woodFilter.connect(wGain);
    wGain.connect(ctx.destination);
    woodOsc.start(t);
    woodOsc.stop(t + 0.05);
  });
}

export function playMarbleStepSound(stepIndex = 0, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  // Slight ascending pitch per hop for satisfying board-step rhythm
  const baseFreq = 360 + (stepIndex % 6) * 35;
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.35, now + 0.05);

  gain.gain.setValueAtTime(0.11, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.085);
}

export function playCashChimeSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [587.33, 880]; // D5 -> A5
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.08);
    gain.gain.setValueAtTime(0.09, now + idx * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.08);
    osc.stop(now + idx * 0.08 + 0.24);
  });
}

export function playPropertyPurchasedSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Celebratory rising ka-ching chord (C5 -> E5 -> G5 -> C6)
  const chord = [523.25, 659.25, 783.99, 1046.5];
  chord.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.06);
    gain.gain.setValueAtTime(0.11, now + idx * 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.06);
    osc.stop(now + idx * 0.06 + 0.3);
  });
}

/**
 * Resident Evil 4-inspired letter / journal opening & page-turn sound for property cards.
 */
export function playPropertyNoteSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // 1. Initial parchment unfold + second page-turn flutter
  const createPaperBurst = (startOffset: number, dur: number, startFreq: number, endFreq: number, vol: number) => {
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(startFreq, now + startOffset);
    filter.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + dur * 0.65);
    filter.Q.value = 1.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vol, now + startOffset);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);

    whiteNoise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    whiteNoise.start(now + startOffset);
  };

  createPaperBurst(0, 0.22, 950, 2100, 0.2);
  createPaperBurst(0.11, 0.18, 1300, 2600, 0.14);

  // 2. Atmospheric RE4-style warm resonant chime (G3 -> D4 -> A4)
  [196, 293.66, 440].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.055);
    oscGain.gain.setValueAtTime(0.065, now + idx * 0.055);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.28);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + idx * 0.055);
    osc.stop(now + idx * 0.055 + 0.3);
  });
}

export const playCardFlipSound = playPropertyNoteSound;

/**
 * Distinct playful deck-snap & upward arpeggio for Chance / Community Chest cards.
 */
export function playChanceCardSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Crisp card snap
  const snapDur = 0.08;
  const bufferSize = Math.floor(ctx.sampleRate * snapDur);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.28));
  }
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.setValueAtTime(1800, now);
  const snapGain = ctx.createGain();
  snapGain.gain.setValueAtTime(0.14, now);
  snapGain.gain.exponentialRampToValueAtTime(0.001, now + snapDur);
  src.connect(filter);
  filter.connect(snapGain);
  snapGain.connect(ctx.destination);
  src.start(now);

  // Playful upward chime (C5 -> E5 -> G5 -> C6)
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.05);
    gain.gain.setValueAtTime(0.09, now + idx * 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.05);
    osc.stop(now + idx * 0.05 + 0.24);
  });
}

/**
 * Distinct stamp thud + descending tax deduction tone for Income Tax / Luxury Tax.
 */
export function playTaxSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Low stamp thud
  const thudOsc = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thudOsc.type = 'sine';
  thudOsc.frequency.setValueAtTime(140, now);
  thudOsc.frequency.exponentialRampToValueAtTime(52, now + 0.14);
  thudGain.gain.setValueAtTime(0.18, now);
  thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  thudOsc.connect(thudGain);
  thudGain.connect(ctx.destination);
  thudOsc.start(now);
  thudOsc.stop(now + 0.17);

  // Descending two-note coin deduction (G4 -> D4)
  [392, 293.66].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + 0.07 + idx * 0.09);
    gain.gain.setValueAtTime(0.1, now + 0.07 + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07 + idx * 0.09 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.07 + idx * 0.09);
    osc.stop(now + 0.07 + idx * 0.09 + 0.24);
  });
}
