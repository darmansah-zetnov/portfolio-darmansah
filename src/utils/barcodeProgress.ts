export interface IndicatorSlit {
  /** Normalized left coordinate of the transparent vertical slit inside [0, 1]. */
  x: number;
  /** Normalized slit width (dense unstructured gaps separating irregular barcode slabs). */
  width: number;
  /** Whether this slit participates in brief digital shutter flickers during transition windows. */
  hasPulse: boolean;
  /** Progress window center where the brief shutter pulse peaks. */
  pulseCenter: number;
  /** Subtle deterministic phase offset used for non-uniform glitch micro-flickers. */
  seed: number;
}

export interface IndicatorSlab {
  /** Normalized left coordinate in [0, 1]. */
  x: number;
  /** Normalized width in (0, 1]. */
  width: number;
}

export type IndicatorTransitionPhase =
  | 'left-cap'
  | 'fracture-glitch'
  | 'fragmented'
  | 'recover-glitch'
  | 'solid-out';

export interface GlitchTransitionBoundaries {
  /** Normalized row position [0..1] where the solid left cap ends and center cuts begin. */
  leftBoundary: number;
  /** Normalized row position [0..1] where center cuts end and the solid right year cap begins. */
  rightBoundary: number;
}

export interface GlitchTransitionWindows {
  fractureStart: number;
  fractureEnd: number;
  recoverStart: number;
  recoverEnd: number;
}

/** Default fallback boundary ratios used when live DOM dimensions are not yet measured (e.g. preloader). */
export const DEFAULT_GLITCH_BOUNDARIES: GlitchTransitionBoundaries = {
  leftBoundary: 0.09,
  rightBoundary: 0.91,
};

/**
 * Resolves exact boundary-locked transition windows so:
 * 1) `fracture-glitch` starts while the bar is STILL SOLID before entering the cuts,
 *    and peaks right as it transitions into the unstructured center journey.
 * 2) `fragmented` stays cleanly and permanently cut without distracting mid-bar noise.
 * 3) `recover-glitch` starts as the bar approaches the year cap, peaks right at the
 *    boundary into the solid right cap, and settles calmly beneath the year typography.
 */
export function resolveGlitchTransitionWindows(
  boundaries?: Partial<GlitchTransitionBoundaries>
): GlitchTransitionWindows {
  const leftB = clampProgress01(
    boundaries?.leftBoundary ?? DEFAULT_GLITCH_BOUNDARIES.leftBoundary
  );
  const rightB = clampProgress01(
    boundaries?.rightBoundary ?? DEFAULT_GLITCH_BOUNDARIES.rightBoundary
  );
  const safeLeft = Math.min(leftB, 0.42);
  const safeRight = Math.max(rightB, safeLeft + 0.22);

  // Start BEFORE leftBoundary (while bar is still solid!) and continue just into the opening cut & solid lead slab
  const fractureStart = Math.max(0.015, safeLeft - 0.036);
  const fractureEnd = Math.min(safeRight - 0.08, safeLeft + 0.095);

  // Start approaching the right year cap (still fragmented!) and peak cleanly into the solid cap seam
  const recoverStart = Math.max(fractureEnd + 0.08, safeRight - 0.095);
  const recoverEnd = Math.min(0.992, safeRight + 0.025);

  return {
    fractureStart,
    fractureEnd,
    recoverStart,
    recoverEnd,
  };
}

/** Deterministic pseudo-random float in [0, 1) from integer index. */
function hash01(index: number, salt: number): number {
  const raw = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453123;
  return raw - Math.floor(raw);
}

/**
 * Dense, macro-aperiodic unstructured fragmentation pattern (50 cuts) for the center
 * journey span of the loading indicator. Stays permanently cut once revealed so the
 * middle always reads as a traveled digital process — zero repeating macro clusters:
 * opens with a short solid lead-in slab (54u) where the pre-fracture glitch signals the
 * upcoming shatter, then mixes clustered monoliths, debris fields, an isolated giant slab
 * (78u), razor hairlines (2–3u), and wide dropout voids (22–32u).
 */
export const CENTER_GLITCH_SLITS: IndicatorSlit[] = (() => {
  const gapsUnits = [
    4, 2, 14, 3, 2, 5, 29, 4, 9, 2,
    24, 3, 13, 6, 32, 2, 18, 5, 3, 8,
    26, 4, 15, 2, 31, 6, 3, 25, 11, 2,
    7, 19, 4, 28, 3, 6, 17, 2, 12, 23,
    4, 2, 10, 30, 5, 14, 2, 22, 6, 3,
  ];
  const slabsUnits = [
    54, 4, 58, 3, 29, 6, 4, 11, 3, 7,
    5, 19, 2, 6, 8, 3, 78, 5, 14, 4,
    2, 9, 17, 3, 44, 24, 6, 3, 11, 4,
    18, 2, 8, 5, 31, 3, 13, 4, 47, 6,
    16, 3, 9, 64, 5, 2, 21, 7, 12,
  ];

  let total = 0;
  for (let i = 0; i < gapsUnits.length; i += 1) {
    total += gapsUnits[i] + (i < slabsUnits.length ? slabsUnits[i] : 0);
  }

  const pulsedIndices = new Set([0, 1, 2, 46, 47, 48, 49]);

  const slits: IndicatorSlit[] = [];
  let cursor = 0;
  for (let i = 0; i < gapsUnits.length; i += 1) {
    const gap = gapsUnits[i];
    const xNorm = cursor / total;
    const widthNorm = gap / total;
    slits.push({
      x: xNorm,
      width: widthNorm,
      hasPulse: pulsedIndices.has(i),
      pulseCenter: i < 10 ? 0.14 + hash01(i, 91) * 0.04 : 0.86 + hash01(i, 91) * 0.05,
      seed: hash01(i, 137),
    });
    cursor += gap;
    if (i < slabsUnits.length) {
      cursor += slabsUnits[i];
    }
  }
  return slits;
})();

/** Solid foreground slabs carved permanently by CENTER_GLITCH_SLITS inside the center span. */
export const EDITORIAL_BAR_SLABS: IndicatorSlab[] = (() => {
  const slabs: IndicatorSlab[] = [];
  let cursor = 0;
  for (const slit of CENTER_GLITCH_SLITS) {
    if (slit.x > cursor) {
      slabs.push({ x: cursor, width: slit.x - cursor });
    }
    cursor = slit.x + slit.width;
  }
  if (cursor < 1 - 1e-6) {
    slabs.push({ x: cursor, width: 1 - cursor });
  }
  return slabs;
})();

/** Clamps normalized progress strictly into [0, 1]. */
export function clampProgress01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** Resolves the active transition narrative phase from normalized progress [0..1]. */
export function computeIndicatorPhase(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): IndicatorTransitionPhase {
  const p = clampProgress01(progressRatio);
  const w = resolveGlitchTransitionWindows(boundaries);
  if (p < w.fractureStart) return 'left-cap';
  if (p < w.fractureEnd) return 'fracture-glitch';
  if (p < w.recoverStart) return 'fragmented';
  if (p < w.recoverEnd) return 'recover-glitch';
  return 'solid-out';
}

/**
 * Computes the right-edge inset percentage [0, 100] for a strictly left-to-right
 * `clip-path: inset(0 <rightInset>% 0 0)` reveal across the entire active row.
 */
export function computeRightClipInsetPercent(progressRatio: number): number {
  const p = clampProgress01(progressRatio);
  const rightInset = (1 - p) * 100;
  return Math.abs(rightInset) < 1e-6 ? 0 : rightInset;
}

/** Formats the CSS clip-path string for strictly left-to-right clipping. */
export function computeProgressClipPath(progressRatio: number): string {
  const rightInset = computeRightClipInsetPercent(progressRatio);
  return `inset(0 ${rightInset.toFixed(3)}% 0 0)`;
}

/**
 * Crisp digital shutter pulse strictly confined to boundary edge slits during the
 * fracture / recovery transition signals. Zero throughout the calm fragmented middle and ends.
 */
export function computeCenterSlitBridgeOpacity(
  slitIndex: number,
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): number {
  const slit = CENTER_GLITCH_SLITS[slitIndex];
  if (!slit || !slit.hasPulse) return 0;
  const active = getActiveBurst(progressRatio, boundaries);
  if (!active || active.env < 0.12) return 0;
  if (active.window.role === 'fracture' && slitIndex > 5) return 0;
  if (active.window.role === 'recover' && slitIndex < CENTER_GLITCH_SLITS.length - 6) return 0;
  const stepFlicker = Math.sin(progressRatio * (280 + slit.seed * 120) + slitIndex * 3.1) > -0.15 ? 1 : 0.2;
  return Math.max(0, Math.min(0.72, active.env * 0.72 * stepFlicker));
}

/** Crisp vertical micro-shutter scale for pulsed boundary slits only; returns 1 when settled. */
export function computeCenterSlitShutterScale(
  slitIndex: number,
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): number {
  const opacity = computeCenterSlitBridgeOpacity(slitIndex, progressRatio, boundaries);
  if (opacity <= 0.001) return 1;
  return 0.44 + 0.56 * (opacity / 0.72);
}

export type GlitchBurstRole = 'fracture' | 'recover';

export interface BarcodeGlitchBandState {
  /** Horizontal displacement in SVG viewBox units (0..1000 space). */
  xShiftUnits: number;
  /** Overlay opacity in [0, 1]. Strictly 0 outside transition windows. */
  opacity: number;
}

export interface BarcodeEchoState {
  xShiftUnits: number;
  opacity: number;
}

export interface BarcodeScanState {
  /** Normalized left coordinate inside [0, 1] of the center barcode span. */
  xNorm: number;
  /** Normalized width of the traveling scan slice inside [0, 1]. */
  widthNorm: number;
  /** Short horizontal micro-shift of the scan slice in viewBox units. */
  xShiftUnits: number;
  /** Strictly 0 outside active transition signals. */
  opacity: number;
}

export interface BarcodeGlitchTrigger {
  burstIndex: number;
  step: number;
  key: string;
  intensity: number;
  polarity: 1 | -1;
}

interface ActiveTransitionBurst {
  index: 0 | 1;
  window: {
    start: number;
    end: number;
    role: GlitchBurstRole;
    polarity: 1 | -1;
    intensity: number;
  };
  env: number;
  localT: number;
}

function getActiveBurst(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): ActiveTransitionBurst | null {
  const p = clampProgress01(progressRatio);
  const w = resolveGlitchTransitionWindows(boundaries);

  if (p >= w.fractureStart && p <= w.fractureEnd) {
    const span = Math.max(0.01, w.fractureEnd - w.fractureStart);
    const localT = (p - w.fractureStart) / span;
    // Smooth rise while bar is still solid -> strong sustained peak crossing into cuts -> clean ease-out
    const env = Math.pow(Math.sin(localT * Math.PI), 0.75);
    return {
      index: 0,
      window: {
        start: w.fractureStart,
        end: w.fractureEnd,
        role: 'fracture',
        polarity: 1,
        intensity: 1.0,
      },
      env,
      localT,
    };
  }

  if (p >= w.recoverStart && p <= w.recoverEnd) {
    const span = Math.max(0.01, w.recoverEnd - w.recoverStart);
    const localT = (p - w.recoverStart) / span;
    // Smooth signal rising before year cap -> peaks right at solid seam -> settles calmly inside year cap
    const env = Math.pow(Math.sin(localT * Math.PI), 0.75);
    return {
      index: 1,
      window: {
        start: w.recoverStart,
        end: w.recoverEnd,
        role: 'recover',
        polarity: -1,
        intensity: 1.0,
      },
      env,
      localT,
    };
  }

  return null;
}

/**
 * Deterministic discrete glitch frame key for exact audio-visual synchronization
 * strictly on the two transition signals (solid -> fragmented, fragmented -> solid).
 */
export function getBarcodeGlitchTrigger(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): BarcodeGlitchTrigger | null {
  const active = getActiveBurst(progressRatio, boundaries);
  if (!active || active.env < 0.08) return null;
  const stepCount = 8;
  const step = Math.min(stepCount - 1, Math.floor(active.localT * stepCount));
  const spike =
    step === 2 || step === 3 || step === 5 ? 1.0 : step === 1 || step === 4 ? 0.8 : 0.56;
  return {
    burstIndex: active.index,
    step,
    key: `${active.index}:${step}`,
    intensity: Math.max(0.35, Math.min(1, active.env * spike)),
    polarity: active.window.polarity,
  };
}

/** Deterministic burst energy in [0, 1]; strictly 0 outside the two transition windows. */
export function computeGlitchBurstEnergy(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): number {
  const active = getActiveBurst(progressRatio, boundaries);
  return active ? active.env : 0;
}

/**
 * Stepped horizontal displacement for 4 asymmetric horizontal slices of the center barcode SVG.
 * Fires exclusively during the two transition signals (entering cuts & returning to solid cap).
 */
export function computeBarcodeGlitchBands(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): [
  BarcodeGlitchBandState,
  BarcodeGlitchBandState,
  BarcodeGlitchBandState,
  BarcodeGlitchBandState,
] {
  const active = getActiveBurst(progressRatio, boundaries);
  if (!active || active.env < 0.02) {
    return [
      { xShiftUnits: 0, opacity: 0 },
      { xShiftUnits: 0, opacity: 0 },
      { xShiftUnits: 0, opacity: 0 },
      { xShiftUnits: 0, opacity: 0 },
    ];
  }

  const { window: w, env, localT, index } = active;
  const stepCount = 8;
  const step = Math.min(stepCount - 1, Math.floor(localT * stepCount));
  const pulseTable = [0.58, 0.9, 1.0, 0.72, 0.96, 0.8, 0.84, 0.44] as const;
  const pulseMask = pulseTable[step];
  const mag = env * pulseMask;

  const shiftForBand = (bandIdx: number, maxShift: number, maxOpacity: number) => {
    const h = hash01(step * 13 + bandIdx * 7 + index * 31, 41);
    const dir = h > 0.5 ? w.polarity : -w.polarity;
    const amp = 0.48 + hash01(step * 19 + bandIdx * 11 + index * 23, 67) * 0.62;
    return {
      xShiftUnits: Number((dir * maxShift * mag * amp).toFixed(2)),
      opacity: Number(Math.min(maxOpacity, mag * maxOpacity).toFixed(3)),
    };
  };

  return [
    shiftForBand(0, 24, 0.92),
    shiftForBand(1, 34, 0.96),
    shiftForBand(2, 20, 0.9),
    shiftForBand(3, 28, 0.94),
  ];
}

/** Subtle monochrome counter-displaced ghost echo during the two transition windows. */
export function computeBarcodeEchoOffset(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): BarcodeEchoState {
  const active = getActiveBurst(progressRatio, boundaries);
  if (!active || active.env < 0.1) {
    return { xShiftUnits: 0, opacity: 0 };
  }
  const { window: w, env, localT, index } = active;
  const step = Math.min(7, Math.floor(localT * 8));
  const spike = step === 2 || step === 4 || step === 5 ? 1 : 0.52;
  const dir = hash01(step + index * 17, 29) > 0.5 ? -w.polarity : w.polarity;
  return {
    xShiftUnits: Number((dir * 16 * env * spike).toFixed(2)),
    opacity: Number(Math.min(0.4, env * spike * 0.4).toFixed(3)),
  };
}

/**
 * Crisp vertical scan distortion slice active exclusively during the two transition signals
 * (opening edge entering the cuts, closing edge returning to the solid year cap).
 */
export function computeBarcodeScanDistortion(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): BarcodeScanState {
  const active = getActiveBurst(progressRatio, boundaries);
  if (!active || active.env < 0.08) {
    return { xNorm: 0, widthNorm: 0.036, xShiftUnits: 0, opacity: 0 };
  }
  const widthNorm = 0.034 + 0.022 * active.env;
  const baseNorm =
    active.window.role === 'fracture'
      ? Math.min(0.14, active.localT * 0.14)
      : Math.max(0.84, 1 - widthNorm - (1 - active.localT) * 0.14);
  const step = Math.floor(active.localT * 8);
  const xShiftUnits = (hash01(step, 83) > 0.5 ? 1 : -1) * 10 * active.env;
  return {
    xNorm: Number(Math.max(0, Math.min(1 - widthNorm, baseNorm)).toFixed(4)),
    widthNorm: Number(widthNorm.toFixed(4)),
    xShiftUnits: Number(xShiftUnits.toFixed(2)),
    opacity: Number(Math.min(0.88, active.env * 0.88).toFixed(3)),
  };
}

export interface FullRowGlitchState {
  /** Whether a transition glitch signal is currently active. */
  active: boolean;
  /** Role of the active transition ('fracture' | 'recover' | 'none'). */
  role: GlitchBurstRole | 'none';
  /** Strictly 0 so the loading indicator stays rock-solid with zero wobble/shake. */
  xShiftPx: number;
  /** Strictly 0 so the loading indicator never tilts or rocks. */
  skewDeg: number;
  /** Crisp horizontal chromatic displacement in pixels applied strictly to the bar (never typography). */
  chromaticOffsetPx: number;
  /** Opacity for the classic RGB chromatic fringe in [0, 0.58]. */
  chromaticOpacity: number;
  /** Subtle overall bar-only signal-flicker opacity in [0.78, 1]. Strictly 1 outside transitions. */
  barOpacity: number;
  /** Vertical position percentage (0..100) for primary full-width horizontal scan-tear line. */
  tearLineTopPct: number;
  /** Height in pixels (1 or 2) of the primary horizontal scan-tear line. */
  tearLineHeightPx: number;
  /** Opacity of the primary horizontal scan-tear line in [0, 1]. Strictly 0 outside transitions. */
  tearLineOpacity: number;
  /** Vertical position percentage (0..100) for secondary asymmetric scan-tear line. */
  secondaryTearTopPct: number;
  /** Opacity of the secondary scan-tear line in [0, 1]. */
  secondaryTearOpacity: number;
}

/**
 * Coordinates the ENTIRE active loading indicator BAR strictly during its TWO transitions:
 * 1) `fracture`: starts while STILL SOLID right before entering the unstructured cuts.
 * 2) `recover`: fires approaching the solid right year cap to signal returning whole.
 * Leaves the permanently cut middle trail crisp and quiet, and NEVER affects typography.
 */
export function computeFullRowGlitch(
  progressRatio: number,
  boundaries?: Partial<GlitchTransitionBoundaries>
): FullRowGlitchState {
  const active = getActiveBurst(progressRatio, boundaries);
  if (!active || active.env < 0.05) {
    return {
      active: false,
      role: 'none',
      xShiftPx: 0,
      skewDeg: 0,
      chromaticOffsetPx: 0,
      chromaticOpacity: 0,
      barOpacity: 1,
      tearLineTopPct: 0,
      tearLineHeightPx: 1,
      tearLineOpacity: 0,
      secondaryTearTopPct: 0,
      secondaryTearOpacity: 0,
    };
  }

  const { window: w, env, localT, index } = active;
  const step = Math.min(7, Math.floor(localT * 8));
  const stepPattern = [0.58, 0.88, 1.0, -0.82, 0.96, -0.72, 0.68, 0.36] as const;
  const stepSignMag = stepPattern[step];
  const absSpike = Math.abs(stepSignMag);
  const dir = stepSignMag >= 0 ? w.polarity : -w.polarity;
  const mag = env * absSpike;

  // Asymmetric full-width horizontal scan-tear lines spanning the entire loading bar
  const tearTopPct = 14 + Math.round(hash01(step * 17 + index * 29, 101) * 72);
  const showTear = step >= 0 && step <= 6;
  const tearLineHeightPx = env > 0.55 && (step === 1 || step === 2 || step === 4) ? 2 : 1;
  const tearLineOpacity = showTear ? Number(Math.min(0.96, 0.45 + env * 0.51).toFixed(3)) : 0;

  // Secondary thinner asymmetric tear line reinforcing both transition signals
  const showSecondary = step === 1 || step === 2 || step === 3 || step === 5;
  const secondaryTearTopPct = ((tearTopPct + 34 + Math.round(hash01(step, 149) * 24)) % 88) + 6;
  const secondaryTearOpacity = showSecondary
    ? Number(Math.min(0.88, 0.38 + env * 0.5).toFixed(3))
    : 0;

  // Crisp bar-only signal flicker (never applied to left/right/year typography glyphs)
  const barOpacity =
    step === 2
      ? Math.max(0.78, 1 - env * 0.22)
      : step === 4
        ? Math.max(0.84, 1 - env * 0.16)
        : 1;

  return {
    active: true,
    role: w.role,
    xShiftPx: 0,
    skewDeg: 0,
    chromaticOffsetPx: Number((dir * 2.6 * mag).toFixed(2)),
    chromaticOpacity: Number(Math.min(0.58, mag * 0.58).toFixed(3)),
    barOpacity: Number(barOpacity.toFixed(3)),
    tearLineTopPct: tearTopPct,
    tearLineHeightPx,
    tearLineOpacity,
    secondaryTearTopPct,
    secondaryTearOpacity,
  };
}
