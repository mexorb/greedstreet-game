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
    { offset: 0.0, vol: 0.34, woodFreq: 102, carpetFreq: 540 },
    { offset: 0.038, vol: 0.28, woodFreq: 116, carpetFreq: 620 },
    { offset: 0.082, vol: 0.3, woodFreq: 95, carpetFreq: 500 },
    { offset: 0.135, vol: 0.24, woodFreq: 110, carpetFreq: 570 },
    { offset: 0.195, vol: 0.19, woodFreq: 98, carpetFreq: 490 },
    { offset: 0.265, vol: 0.14, woodFreq: 92, carpetFreq: 440 },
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

  gain.gain.setValueAtTime(0.16, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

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
    gain.gain.setValueAtTime(0.22, now + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.26);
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
    gain.gain.setValueAtTime(0.21, now + idx * 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.3);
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
  gGain.gain.setValueAtTime(0.26, now);
  gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  gavel.connect(gGain);
  gGain.connect(ctx.destination);
  gavel.start(now);
  gavel.stop(now + 0.12);

  // Subtle warm brass bell overtone
  const bell = ctx.createOscillator();
  const bGain = ctx.createGain();
  bell.type = 'sine';
  bell.frequency.setValueAtTime(698.46, now + 0.03); // F5
  bGain.gain.setValueAtTime(0.16, now + 0.03);
  bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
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
    gain.gain.setValueAtTime(0.25, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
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
    gain.gain.setValueAtTime(0.19, now + 0.18 + idx * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + idx * 0.08 + 0.3);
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

  createPaperBurst(0, 0.18, 1100, 0.22);
  createPaperBurst(0.1, 0.15, 1400, 0.16);

  [196, 293.66, 392].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + idx * 0.06);
    oscGain.gain.setValueAtTime(0.16, now + idx * 0.06);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.28);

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
    gain.gain.setValueAtTime(0.2, now + idx * 0.065);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.065 + 0.25);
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
  thudGain.gain.setValueAtTime(0.28, now);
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
    gain.gain.setValueAtTime(0.19, now + 0.08 + idx * 0.09);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08 + idx * 0.09 + 0.23);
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
    gain.gain.setValueAtTime(0.19, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}

/**
 * Iconic Richup-inspired 4-note ascending chime notifying ONLY the player whose turn it is.
 */
export function playTurnStartSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 392.0, offset: 0, dur: 0.14 },     // G4
    { freq: 493.88, offset: 0.08, dur: 0.14 }, // B4
    { freq: 587.33, offset: 0.16, dur: 0.16 }, // D5
    { freq: 783.99, offset: 0.24, dur: 0.28 }, // G5
  ].forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.26, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}

/**
 * Descending jail siren + metallic iron cell-door clang when sent to Jail.
 */
export function playGoToJailSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Brief descending siren sweep
  const siren = ctx.createOscillator();
  const sGain = ctx.createGain();
  siren.type = 'triangle';
  siren.frequency.setValueAtTime(520, now);
  siren.frequency.exponentialRampToValueAtTime(220, now + 0.26);
  sGain.gain.setValueAtTime(0.22, now);
  sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
  siren.connect(sGain);
  sGain.connect(ctx.destination);
  siren.start(now);
  siren.stop(now + 0.29);

  // Heavy iron prison bars clang (two slightly detuned metallic partials)
  [145, 740, 1110].forEach((freq, idx) => {
    const clang = ctx.createOscillator();
    const cGain = ctx.createGain();
    clang.type = idx === 0 ? 'sine' : 'triangle';
    clang.frequency.setValueAtTime(freq, now + 0.14);
    clang.frequency.exponentialRampToValueAtTime(freq * 0.88, now + 0.45);
    cGain.gain.setValueAtTime(idx === 0 ? 0.28 : 0.12, now + 0.14);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    clang.connect(cGain);
    cGain.connect(ctx.destination);
    clang.start(now + 0.14);
    clang.stop(now + 0.48);
  });
}

/**
 * Crisp carpenter wood-hammer tap + rising tone for building a house or hotel.
 */
export function playBuildHouseSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 240, end: 140, offset: 0, vol: 0.25 },
    { freq: 310, end: 185, offset: 0.09, vol: 0.26 },
  ].forEach(({ freq, end, offset, vol }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + offset);
    osc.frequency.exponentialRampToValueAtTime(end, now + offset + 0.08);
    gain.gain.setValueAtTime(vol, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + 0.12);
  });

  const chime = ctx.createOscillator();
  const cGain = ctx.createGain();
  chime.type = 'sine';
  chime.frequency.setValueAtTime(659.25, now + 0.17);
  cGain.gain.setValueAtTime(0.18, now + 0.17);
  cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
  chime.connect(cGain);
  cGain.connect(ctx.destination);
  chime.start(now + 0.17);
  chime.stop(now + 0.38);
}

/**
 * Safe/vault drawer lock sound for mortgaging or unmortgaging properties.
 */
export function playMortgageSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 293.66, offset: 0, dur: 0.11 },
    { freq: 220.0, offset: 0.08, dur: 0.16 },
  ].forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.22, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}

/**
 * Pleasant two-way handshake bell for trade offers and deals.
 */
export function playTradeOfferSound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [
    { freq: 523.25, offset: 0, dur: 0.12 },
    { freq: 659.25, offset: 0.08, dur: 0.12 },
    { freq: 587.33, offset: 0.16, dur: 0.2 },
  ].forEach(({ freq, offset, dur }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now + offset);
    gain.gain.setValueAtTime(0.22, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.001, now + offset + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + offset);
    osc.stop(now + offset + dur + 0.02);
  });
}

/**
 * Soft dramatic descending bass chord when a player declares bankruptcy.
 */
export function playBankruptcySound(muted = false): void {
  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  [196.0, 185.0, 164.81, 130.81].forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + idx * 0.12);
    gain.gain.setValueAtTime(idx === 3 ? 0.28 : 0.2, now + idx * 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + (idx === 3 ? 0.38 : 0.14));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.12);
    osc.stop(now + idx * 0.12 + 0.4);
  });
}
