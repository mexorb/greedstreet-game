// Soft, Low-Fatigue Web Audio API Sound Effects for GREEDSTREET

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Soft felt/carpet-on-wood two-dice roll (warm, muted, non-harsh).
 */
export function playDiceRollSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const noiseDuration = 0.04;
  const bufferSize = Math.floor(ctx.sampleRate * noiseDuration);
  const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let s = 0; s < bufferSize; s++) {
    data[s] = (Math.random() * 2 - 1) * Math.exp(-s / (bufferSize * 0.35));
  }

  const hits = [
    { offset: 0.0, vol: 0.14, woodFreq: 102, carpetFreq: 520 },
    { offset: 0.038, vol: 0.12, woodFreq: 116, carpetFreq: 600 },
    { offset: 0.082, vol: 0.13, woodFreq: 95, carpetFreq: 490 },
    { offset: 0.135, vol: 0.1, woodFreq: 110, carpetFreq: 560 },
    { offset: 0.195, vol: 0.08, woodFreq: 98, carpetFreq: 480 },
    { offset: 0.265, vol: 0.055, woodFreq: 92, carpetFreq: 430 },
  ];

  hits.forEach(({ offset, vol, woodFreq, carpetFreq }) => {
    const t = now + offset;

    const carpetNoise = ctx.createBufferSource();
    carpetNoise.buffer = noiseBuffer;
    const carpetFilter = ctx.createBiquadFilter();
    carpetFilter.type = 'lowpass';
    carpetFilter.frequency.setValueAtTime(carpetFreq, t);

    const cGain = ctx.createGain();
    cGain.gain.setValueAtTime(vol, t);
    cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);

    carpetNoise.connect(carpetFilter);
    carpetFilter.connect(cGain);
    cGain.connect(ctx.destination);
    carpetNoise.start(t);

    const woodOsc = ctx.createOscillator();
    const woodFilter = ctx.createBiquadFilter();
    const wGain = ctx.createGain();
    woodOsc.type = 'sine';
    woodOsc.frequency.setValueAtTime(woodFreq, t);
    woodOsc.frequency.exponentialRampToValueAtTime(52, t + 0.045);

    woodFilter.type = 'lowpass';
    woodFilter.frequency.setValueAtTime(280, t);

    wGain.gain.setValueAtTime(vol * 0.65, t);
    wGain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);

    woodOsc.connect(woodFilter);
    woodFilter.connect(wGain);
    wGain.connect(ctx.destination);
    woodOsc.start(t);
    woodOsc.stop(t + 0.052);
  });
}

/**
 * Gentle marimba/kalimba-like wooden pawn step (soft pentatonic progression).
 */
export function playMarbleStepSound(stepIndex = 0, muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const pentatonic = [293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
  const baseFreq = pentatonic[stepIndex % pentatonic.length];

  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(baseFreq, now);
  osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.06, now + 0.055);

  gain.gain.setValueAtTime(0.048, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.08);
}

/**
 * Soft celesta two-note shimmer for cash / GO salary / rent collection.
 */
export function playCashChimeSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const notes = [523.25, 783.99]; // C5 -> G5
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.09);
    gain.gain.setValueAtTime(0.055, now + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.09);
    osc.stop(now + idx * 0.09 + 0.26);
  });
}

/**
 * Warm acoustic chord for buying a property deed.
 */
export function playPropertyPurchasedSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const chord = [440.0, 554.37, 659.25]; // A major warm triad
  chord.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.07);
    gain.gain.setValueAtTime(0.052, now + idx * 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.07);
    osc.stop(now + idx * 0.07 + 0.3);
  });
}

/**
 * Soft wooden gavel tap + warm bell for Auction Bids (distinct from property buy & cash).
 */
export function playAuctionBidSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;

  // Soft wooden gavel knock
  const gavel = ctx.createOscillator();
  const gGain = ctx.createGain();
  gavel.type = 'sine';
  gavel.frequency.setValueAtTime(210, now);
  gavel.frequency.exponentialRampToValueAtTime(95, now + 0.09);
  gGain.gain.setValueAtTime(0.09, now);
  gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
  gavel.connect(gGain);
  gGain.connect(ctx.destination);
  gavel.start(now);
  gavel.stop(now + 0.12);

  // Subtle warm brass bell overtone
  const bell = ctx.createOscillator();
  const bGain = ctx.createGain();
  bell.type = 'sine';
  bell.frequency.setValueAtTime(698.46, now + 0.03); // F5
  bGain.gain.setValueAtTime(0.038, now + 0.03);
  bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
  bell.connect(bGain);
  bGain.connect(ctx.destination);
  bell.start(now + 0.03);
  bell.stop(now + 0.24);
}

/**
 * Warm double-gavel + soothing chime when an auction is won.
 */
export function playAuctionWonSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [0, 0.12].forEach((offset) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now + offset);
    osc.frequency.exponentialRampToValueAtTime(88, now + offset + 0.08);
    gain.gain.setValueAtTime(0.08, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.11);
  });

  [493.88, 659.25].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + 0.18 + idx * 0.08);
    gain.gain.setValueAtTime(0.048, now + 0.18 + idx * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + idx * 0.08 + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.18 + idx * 0.08);
    osc.stop(now + 0.18 + idx * 0.08 + 0.3);
  });
}

/**
 * Soft RE4-inspired parchment unfold & warm muted lute chime for property cards.
 */
export function playPropertyNoteSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const createPaperBurst = (startOffset: number, dur: number, cutoff: number, vol: number) => {
    const bufferSize = Math.floor(ctx.sampleRate * dur);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.42));
    }

    const whiteNoise = ctx.createBufferSource();
    whiteNoise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(cutoff, now + startOffset);
    filter.Q.value = 1.4;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(vol, now + startOffset);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + startOffset + dur);

    whiteNoise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    whiteNoise.start(now + startOffset);
  };

  createPaperBurst(0, 0.18, 1100, 0.08);
  createPaperBurst(0.1, 0.15, 1400, 0.055);

  [196, 293.66, 392].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.06);
    oscGain.gain.setValueAtTime(0.042, now + idx * 0.06);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.26);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(now + idx * 0.06);
    osc.stop(now + idx * 0.06 + 0.28);
  });
}

export const playCardFlipSound = playPropertyNoteSound;

/**
 * Gentle breeze-chime for Chance / Community Chest cards.
 */
export function playChanceCardSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [392.0, 493.88, 587.33].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.065);
    gain.gain.setValueAtTime(0.05, now + idx * 0.065);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.065);
    osc.stop(now + idx * 0.065 + 0.26);
  });
}

/**
 * Mellow velvet stamp + soft descending bass pluck for Taxes / Jail.
 */
export function playTaxSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const thudOsc = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thudOsc.type = 'sine';
  thudOsc.frequency.setValueAtTime(125, now);
  thudOsc.frequency.exponentialRampToValueAtTime(55, now + 0.14);
  thudGain.gain.setValueAtTime(0.095, now);
  thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
  thudOsc.connect(thudGain);
  thudGain.connect(ctx.destination);
  thudOsc.start(now);
  thudOsc.stop(now + 0.17);

  [329.63, 246.94].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + 0.08 + idx * 0.09);
    gain.gain.setValueAtTime(0.052, now + 0.08 + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08 + idx * 0.09 + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + 0.08 + idx * 0.09);
    osc.stop(now + 0.08 + idx * 0.09 + 0.24);
  });
}

/**
 * Soft water-droplet chime for chat messages.
 */
export function playChatMessageSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 659.25, offset: 0, dur: 0.09 },
    { freq: 880.0, offset: 0.07, dur: 0.14 },
  ].forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.045, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}

/**
 * Soft generic two-note turn chime notifying when a player's turn begins.
 */
export function playTurnStartSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 440.0, offset: 0, dur: 0.12 },
    { freq: 587.33, offset: 0.08, dur: 0.18 },
  ].forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.042, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}
