/**
 * Original futuristic electronic adaptation of Pachelbel's Canon in D.
 *
 * Designed specifically for pure Web Audio API synthesis (zero raw MP3 playback,
 * zero piano samples, zero white-noise hiss, zero static drone).
 *
 * Tempo: 50 BPM (1 beat = 1.2 s, 1 chord bar = 4.8 s)
 * Harmonic Cycle: 8 bars = 38.4 s (Dmaj9 - Aadd9 - Bm9 - F#m7 - Gmaj9 - Dadd9 - Gmaj9 - Asus4/Aadd9)
 * Full Arrangement: 4 evolving cinematic movements = 32 bars (153.6 s) looping seamlessly:
 *   - Movement 0 (Horizon):      Warm sub-cello + velvet sci-fi pad + sparse glass pulse
 *   - Movement 1 (Signal):       Introduces the iconic descending holographic lead (Phrase A)
 *   - Movement 2 (Architecture): Majestic climax with full 4-note glass arpeggios & Phrase B lead
 *   - Movement 3 (Stillness):    Graceful wide resolution breathing softly back to Horizon
 */

export const CANON_BPM = 50;
export const CANON_BEAT_SEC = 60 / CANON_BPM; // 1.2 s
export const CANON_BEATS_PER_BAR = 4;
export const CANON_BAR_SEC = CANON_BEAT_SEC * CANON_BEATS_PER_BAR; // 4.8 s
export const CANON_CHORD_COUNT = 8;
export const CANON_MOVEMENT_COUNT = 4;
export const CANON_TOTAL_BARS = CANON_CHORD_COUNT * CANON_MOVEMENT_COUNT; // 32 bars = 153.6 s

export type CanonMovementId = 'horizon' | 'signal' | 'architecture' | 'stillness';

export interface CanonChordBar {
  readonly index: number;
  readonly symbol: string;
  /** Warm sub-cello fundamental (Hz) */
  readonly bassHz: number;
  /** Subtle octave-up cello harmonic (Hz) for balanced translation on small speakers */
  readonly bassOctaveHz: number;
  /** Lush sci-fi extended poly-pad triad/9th tones (Hz) */
  readonly padFreqs: readonly [number, number, number];
  /** Flowing liquid-glass arpeggio tones timed across beats 0..3 (Hz) */
  readonly arpFreqs: readonly [number, number, number, number];
  /** High luminous shimmer note floating in Movement 2/3 (Hz) */
  readonly crownHz: number;
}

export interface CanonLeadEvent {
  readonly freqHz: number;
  /** Beat offset inside the bar (0..3.5) */
  readonly beatOffset: number;
  /** Duration in beats */
  readonly durationBeats: number;
  /** Relative phrasing accent (0.6..1.05) */
  readonly velocity: number;
}

export interface CanonArpEvent {
  readonly freqHz: number;
  readonly beatOffset: number;
  readonly durationBeats: number;
  readonly velocity: number;
  readonly pan: number;
}

export interface CanonBarScore {
  readonly barNumber: number;
  readonly chordIndex: number;
  readonly movementIndex: number;
  readonly movementId: CanonMovementId;
  readonly chord: CanonChordBar;
  /** Smooth relative dynamics envelope per movement (0.72..1.08) */
  readonly padLevel: number;
  readonly bassLevel: number;
  readonly leadLevel: number;
  readonly crownLevel: number;
  readonly filterLift: number;
  readonly arpEvents: readonly CanonArpEvent[];
  readonly leadEvents: readonly CanonLeadEvent[];
}

/**
 * The iconic 8-bar Canon in D progression, re-harmonized with spacious modern
 * extensions (maj9 / add9 / m9 / sus4) for a refined, authoritative sci-fi sound.
 */
export const CANON_CHORD_BARS: readonly CanonChordBar[] = [
  {
    index: 0,
    symbol: 'Dmaj9',
    bassHz: 73.42, // D2
    bassOctaveHz: 146.83, // D3
    padFreqs: [220.0, 329.63, 369.99], // A3, E4, F#4
    arpFreqs: [293.66, 369.99, 440.0, 659.25], // D4, F#4, A4, E5
    crownHz: 587.33, // D5
  },
  {
    index: 1,
    symbol: 'Aadd9',
    bassHz: 55.0, // A1
    bassOctaveHz: 110.0, // A2
    padFreqs: [164.81, 246.94, 277.18], // E3, B3, C#4
    arpFreqs: [220.0, 277.18, 329.63, 493.88], // A3, C#4, E4, B4
    crownHz: 440.0, // A4
  },
  {
    index: 2,
    symbol: 'Bm9',
    bassHz: 61.74, // B1
    bassOctaveHz: 123.47, // B2
    padFreqs: [185.0, 277.18, 293.66], // F#3, C#4, D4
    arpFreqs: [246.94, 293.66, 369.99, 554.37], // B3, D4, F#4, C#5
    crownHz: 587.33, // D5
  },
  {
    index: 3,
    symbol: 'F#m7',
    bassHz: 92.5, // F#2
    bassOctaveHz: 185.0, // F#3
    padFreqs: [138.59, 164.81, 220.0], // C#3, E3, A3
    arpFreqs: [185.0, 220.0, 277.18, 440.0], // F#3, A3, C#4, A4
    crownHz: 493.88, // B4 -> airy 11th color
  },
  {
    index: 4,
    symbol: 'Gmaj9',
    bassHz: 98.0, // G2
    bassOctaveHz: 196.0, // G3
    padFreqs: [146.83, 185.0, 220.0], // D3, F#3, A3
    arpFreqs: [196.0, 246.94, 293.66, 369.99], // G3, B3, D4, F#4
    crownHz: 587.33, // D5
  },
  {
    index: 5,
    symbol: 'Dadd9',
    bassHz: 73.42, // D2
    bassOctaveHz: 146.83, // D3
    padFreqs: [220.0, 293.66, 329.63], // A3, D4, E4
    arpFreqs: [293.66, 369.99, 440.0, 587.33], // D4, F#4, A4, D5
    crownHz: 659.25, // E5
  },
  {
    index: 6,
    symbol: 'Gmaj9',
    bassHz: 98.0, // G2
    bassOctaveHz: 196.0, // G3
    padFreqs: [146.83, 220.0, 246.94], // D3, A3, B3
    arpFreqs: [196.0, 246.94, 329.63, 440.0], // G3, B3, E4, A4
    crownHz: 493.88, // B4
  },
  {
    index: 7,
    symbol: 'Aadd9',
    bassHz: 110.0, // A2
    bassOctaveHz: 220.0, // A3
    padFreqs: [164.81, 220.0, 246.94], // E3, A3, B3 (sus4 color resolving cleanly)
    arpFreqs: [220.0, 293.66, 329.63, 554.37], // A3, D4, E4, C#5
    crownHz: 554.37, // C#5 leading tone back into Dmaj9
  },
];

/**
 * Recognizable Canon in D descending melodic cantus firmus (Phrase A):
 * F#5 -> E5 -> D5 -> C#5 -> B4 -> A4 -> B4 -> C#5
 */
const LEAD_PHRASE_A_HZ: readonly number[] = [
  739.99, // F#5
  659.25, // E5
  587.33, // D5
  554.37, // C#5
  493.88, // B4
  440.0, // A4
  493.88, // B4
  554.37, // C#5
];

/**
 * Soaring Canon variation (Phrase B) with gentle passing lyricism in the climax:
 * D5 -> C#5 -> B4 -> A4 -> G4 -> F#4 -> G4 -> A4/E5 lift
 */
const LEAD_PHRASE_B_HZ: readonly number[] = [
  587.33, // D5
  554.37, // C#5
  493.88, // B4
  440.0, // A4
  392.0, // G4
  369.99, // F#4
  392.0, // G4
  440.0, // A4
];

const MOVEMENT_IDS: readonly CanonMovementId[] = [
  'horizon',
  'signal',
  'architecture',
  'stillness',
];

const ARP_PAN_PATTERN: readonly number[] = [-0.34, 0.28, -0.18, 0.36];

/**
 * Returns the complete deterministic score for any bar index across the
 * infinite seamless 32-bar futuristic Canon in D arrangement.
 */
export function getCanonBarScore(rawBarNumber: number): CanonBarScore {
  const safeBar = Number.isFinite(rawBarNumber) ? Math.max(0, Math.floor(rawBarNumber)) : 0;
  const barNumber = safeBar % CANON_TOTAL_BARS;
  const chordIndex = barNumber % CANON_CHORD_COUNT;
  const movementIndex = Math.floor(barNumber / CANON_CHORD_COUNT);
  const movementId = MOVEMENT_IDS[movementIndex] ?? 'horizon';
  const chord = CANON_CHORD_BARS[chordIndex];

  // Gentle emotional swell within each 8-bar movement (peaks near bar 5..6, breathes at bar 7)
  const phraseArc = Math.sin(((chordIndex + 0.5) / CANON_CHORD_COUNT) * Math.PI);
  const arp = chord.arpFreqs;

  let padLevel = 0.86 + phraseArc * 0.12;
  let bassLevel = 0.88 + phraseArc * 0.1;
  let leadLevel = 0;
  let crownLevel = 0;
  let filterLift = 1;
  let arpEvents: CanonArpEvent[] = [];
  let leadEvents: CanonLeadEvent[] = [];

  if (movementId === 'horizon') {
    // Genesis: serene monumental chord world with sparse glass echoes
    padLevel = 0.82 + phraseArc * 0.14;
    bassLevel = 0.84 + phraseArc * 0.1;
    filterLift = 0.9;
    crownLevel = chordIndex >= 4 ? 0.55 : 0.28;
    arpEvents = [
      { freqHz: arp[0], beatOffset: 0.5, durationBeats: 2.6, velocity: 0.56, pan: -0.24 },
      { freqHz: arp[2], beatOffset: 2.5, durationBeats: 2.4, velocity: 0.62, pan: 0.26 },
    ];
  } else if (movementId === 'signal') {
    // Theme I: iconic descending Canon melody emerges clearly in holographic glass
    padLevel = 0.9 + phraseArc * 0.12;
    bassLevel = 0.94 + phraseArc * 0.08;
    leadLevel = 0.88;
    crownLevel = 0.45;
    filterLift = 1.02;
    arpEvents = [
      { freqHz: arp[0], beatOffset: 0.0, durationBeats: 2.1, velocity: 0.54, pan: ARP_PAN_PATTERN[0] },
      { freqHz: arp[1], beatOffset: 1.5, durationBeats: 1.9, velocity: 0.6, pan: ARP_PAN_PATTERN[1] },
      { freqHz: arp[2], beatOffset: 2.5, durationBeats: 2.2, velocity: 0.66, pan: ARP_PAN_PATTERN[2] },
    ];
    leadEvents = [
      {
        freqHz: LEAD_PHRASE_A_HZ[chordIndex],
        beatOffset: 0.0,
        durationBeats: 3.7,
        velocity: 0.88 + phraseArc * 0.12,
      },
    ];
  } else if (movementId === 'architecture') {
    // Climax: wide authoritative sci-fi immersion with flowing 4-note glass arpeggio & Phrase B
    padLevel = 1.0 + phraseArc * 0.1;
    bassLevel = 1.0 + phraseArc * 0.08;
    leadLevel = 0.96;
    crownLevel = 0.85;
    filterLift = 1.15;
    arpEvents = [
      { freqHz: arp[0], beatOffset: 0.0, durationBeats: 1.8, velocity: 0.6, pan: ARP_PAN_PATTERN[0] },
      { freqHz: arp[1], beatOffset: 1.0, durationBeats: 1.7, velocity: 0.64, pan: ARP_PAN_PATTERN[1] },
      { freqHz: arp[2], beatOffset: 2.0, durationBeats: 1.8, velocity: 0.72, pan: ARP_PAN_PATTERN[2] },
      { freqHz: arp[3], beatOffset: 3.0, durationBeats: 2.1, velocity: 0.78, pan: ARP_PAN_PATTERN[3] },
    ];
    const mainHz = LEAD_PHRASE_B_HZ[chordIndex];
    const liftHz = chordIndex === 7 ? 554.37 : LEAD_PHRASE_A_HZ[chordIndex];
    leadEvents = [
      { freqHz: mainHz, beatOffset: 0.0, durationBeats: 2.15, velocity: 0.86 },
      { freqHz: liftHz, beatOffset: 2.0, durationBeats: 2.05, velocity: 0.94 + phraseArc * 0.08 },
    ];
  } else {
    // Stillness: graceful resolution dissolving softly back into Horizon
    const tailFade = 1 - (chordIndex / CANON_CHORD_COUNT) * 0.24;
    padLevel = (0.94 + phraseArc * 0.08) * tailFade;
    bassLevel = 0.86 * tailFade;
    leadLevel = chordIndex < 6 ? 0.56 * tailFade : 0;
    crownLevel = 0.64 * tailFade;
    filterLift = 0.94;
    arpEvents = [
      { freqHz: arp[0], beatOffset: 0.0, durationBeats: 2.5, velocity: 0.52 * tailFade, pan: -0.28 },
      { freqHz: arp[2], beatOffset: 2.0, durationBeats: 2.6, velocity: 0.58 * tailFade, pan: 0.3 },
    ];
    if (chordIndex < 6) {
      leadEvents = [
        {
          freqHz: LEAD_PHRASE_A_HZ[chordIndex],
          beatOffset: 0.25,
          durationBeats: 3.2,
          velocity: 0.68 * tailFade,
        },
      ];
    }
  }

  return {
    barNumber,
    chordIndex,
    movementIndex,
    movementId,
    chord,
    padLevel,
    bassLevel,
    leadLevel,
    crownLevel,
    filterLift,
    arpEvents,
    leadEvents,
  };
}
