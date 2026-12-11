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

  // Soft felt/carpet-on-wood noise burst + subtle ivory-on-ivory click buffer
  const noiseDuration = 0.045;
  const bufferSize = Math.floor(ctx.sampleRate * noiseDuration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let s = 0; s < bufferSize; s++) {
    data[s] = (Math.random() * 2 - 1) * Math.exp(-s / (bufferSize * 0.34));
  }

  // Two dice tumbling & colliding on carpet laid over a solid wooden table
  const hits = [
    { offset: 0.0, vol: 0.3, woodFreq: 108, carpetFreq: 620, clickVol: 0.16 },
    { offset: 0.032, vol: 0.25, woodFreq: 122, carpetFreq: 740, clickVol: 0.22 },
    { offset: 0.072, vol: 0.28, woodFreq: 98, carpetFreq: 560, clickVol: 0.18 },
    { offset: 0.12, vol: 0.22, woodFreq: 118, carpetFreq: 680, clickVol: 0.2 },
    { offset: 0.175, vol: 0.18, woodFreq: 104, carpetFreq: 590, clickVol: 0.12 },
    { offset: 0.24, vol: 0.14, woodFreq: 112, carpetFreq: 640, clickVol: 0.09 },
    { offset: 0.315, vol: 0.1, woodFreq: 96, carpetFreq: 520, clickVol: 0.06 },
    { offset: 0.4, vol: 0.06, woodFreq: 90, carpetFreq: 480, clickVol: 0.03 },
  ];

  hits.forEach(({ offset, vol, woodFreq, carpetFreq, clickVol }) => {
    const t = now + offset;

    // 1. Carpet/felt-damped impact brush (mid-low bandpass)
    const carpetNoise = ctx.createBufferSource();
    carpetNoise.buffer = noiseBuffer;
    const carpetFilter = ctx.createBiquadFilter();
    carpetFilter.type = 'bandpass';
    carpetFilter.frequency.setValueAtTime(carpetFreq + (Math.random() - 0.5) * 140, t);
    carpetFilter.Q.setValueAtTime(1.1, t);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(vol, t);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.042);

    carpetNoise.connect(carpetFilter);
    carpetFilter.connect(cGain);
    cGain.connect(ctx.destination);
    carpetNoise.start(t);

    // 2. Two-dice ivory-on-ivory collision click (subtle crisp transient)
    if (clickVol > 0.04) {
      const clickNoise = ctx.createBufferSource();
      clickNoise.buffer = noiseBuffer;
      const clickFilter = ctx.createBiquadFilter();
      clickFilter.type = 'bandpass';
      clickFilter.frequency.setValueAtTime(2150 + (Math.random() - 0.5) * 350, t);
      clickFilter.Q.setValueAtTime(2.6, t);

      const kGain = ctx.createGain();
      kGain.gain.setValueAtTime(clickVol, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

      clickNoise.connect(clickFilter);
      clickFilter.connect(kGain);
      kGain.connect(ctx.destination);
      clickNoise.start(t);
    }

    // 3. Muffled wooden table thud underneath the carpet
    const woodOsc = ctx.createOscillator();
    const woodFilter = ctx.createBiquadFilter();
    const wGain = ctx.createGain();
    woodOsc.type = 'triangle';
    woodOsc.frequency.setValueAtTime(woodFreq + (Math.random() - 0.5) * 12, t);
    woodOsc.frequency.exponentialRampToValueAtTime(48, t + 0.046);

    woodFilter.type = 'lowpass';
    woodFilter.frequency.setValueAtTime(360, t);

    wGain.gain.setValueAtTime(vol * 0.72, t);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

    woodOsc.connect(woodFilter);
    woodFilter.connect(wGain);
    wGain.connect(ctx.destination);
    woodOsc.start(t);
    woodOsc.stop(t + 0.054);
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

/**
 * Unique crisp two-tone glass bubble chime for player chat messages.
 */
export function playChatMessageSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 784, offset: 0, dur: 0.09 },
    { freq: 1174.66, offset: 0.065, dur: 0.14 },
  ].forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.09, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}
