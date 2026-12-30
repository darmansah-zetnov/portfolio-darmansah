export interface IndicatorSlit {
  /** Normalized left coordinate of the transparent vertical slit inside [0, 1]. */
  x: number;
  /** Normalized slit width (crisp varied gaps separating rectangular barcode segments). */
  width: number;
  /** Whether this slit uses a subtle brief shutter flicker while progress crosses it. */
  hasPulse: boolean;
  /** Progress window center where the brief shutter pulse peaks. */
  pulseCenter: number;
}

export interface IndicatorSlab {
  /** Normalized left coordinate in [0, 1]. */
  x: number;
  /** Normalized width in (0, 1]. */
  width: number;
}

/**
 * Structured editorial barcode rhythm for the center zone of the active typographic strip.
 * Matches the red-circled Eugene Tykva reference: varied chunky, medium, and thin rectangular
 * foreground slabs separated by crisp transparent dark slits. Starts and ends with a sharp
 * separating slit so both solid typographic ends stand out distinctly.
 */
export const CENTER_GLITCH_SLITS: IndicatorSlit[] = (() => {
  const gapsUnits = [
    6, 9, 5, 10, 6, 5, 9, 6, 11, 5, 8, 6, 10, 5, 9, 6, 5, 10, 6, 8, 5, 9, 5, 6, 10, 5, 8, 6,
  ];
  const slabsUnits = [
    26, 10, 38, 14, 8, 32, 16, 42, 12, 24, 15, 36, 9, 22, 40, 13, 28, 11, 34, 18, 30, 12, 26, 14,
    36, 10, 20,
  ];

  let total = 0;
  for (let i = 0; i < gapsUnits.length; i += 1) {
    total += gapsUnits[i] + (i < slabsUnits.length ? slabsUnits[i] : 0);
  }

  // Subtle controlled pulse on a sparse subset of slits (never blinking the whole strip)
  const pulsedIndices = new Set([2, 6, 10, 14, 18, 22, 25]);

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
      // Map center progress roughly into [0.18, 0.82] across the full row strip
      pulseCenter: 0.18 + (xNorm + widthNorm * 0.5) * 0.64,
    });
    cursor += gap;
    if (i < slabsUnits.length) {
      cursor += slabsUnits[i];
    }
  }
  return slits;
})();

/** Solid foreground slabs carved cleanly by CENTER_GLITCH_SLITS inside the center barcode span. */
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
 * Crisp digital shutter pulse on sparse center barcode slits strictly while progress
 * traverses the middle span (strictly zero at 0%, 0.08, 0.95, and 1.0).
 */
export function computeCenterSlitBridgeOpacity(
  slitIndex: number,
  progressRatio: number
): number {
  const slit = CENTER_GLITCH_SLITS[slitIndex];
  if (!slit || !slit.hasPulse) return 0;
  const p = clampProgress01(progressRatio);
  if (p <= 0.1 || p >= 0.92) return 0;

  const halfWindow = 0.038;
  const dist = Math.abs(p - slit.pulseCenter);
  if (dist >= halfWindow) return 0;

  const env = Math.cos((dist / halfWindow) * Math.PI * 0.5);
  const stepFlicker = Math.sin(p * 260 + slitIndex * 2.7) > -0.15 ? 1 : 0.25;
  return Math.max(0, Math.min(0.72, env * env * 0.72 * stepFlicker));
}

/** Crisp vertical micro-shutter scale for pulsed slits only; returns 1 when settled. */
export function computeCenterSlitShutterScale(
  slitIndex: number,
  progressRatio: number
): number {
  const opacity = computeCenterSlitBridgeOpacity(slitIndex, progressRatio);
  if (opacity <= 0.001) return 1;
  return 0.48 + 0.52 * (opacity / 0.72);
}

export interface GlitchBurstWindow {
  center: number;
  halfWidth: number;
  intensity: number;
  polarity: 1 | -1;
}

/**
 * Four short coordinated digital-interference bursts across the 4-second dwell.
 * Outside these windows (~80% of the cycle), the barcode rests razor-sharp and still.
 */
export const GLITCH_BURST_WINDOWS: GlitchBurstWindow[] = [
  { center: 0.22, halfWidth: 0.038, intensity: 0.85, polarity: 1 },
  { center: 0.43, halfWidth: 0.046, intensity: 1.0, polarity: -1 },
  { center: 0.64, halfWidth: 0.04, intensity: 0.92, polarity: 1 },
  { center: 0.81, halfWidth: 0.032, intensity: 0.78, polarity: -1 },
];

export interface BarcodeGlitchBandState {
  /** Horizontal displacement in SVG viewBox units (0..1000 space). */
  xShiftUnits: number;
  /** Overlay opacity in [0, 1]. Strictly 0 outside burst windows. */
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
  /** Strictly 0 at start, end, and between active scan intervals. */
  opacity: number;
}

export interface BarcodeGlitchTrigger {
  burstIndex: number;
  step: number;
  key: string;
  intensity: number;
  polarity: 1 | -1;
}

function getActiveBurst(progressRatio: number): {
  index: number;
  window: GlitchBurstWindow;
  env: number;
  localT: number;
} | null {
  const p = clampProgress01(progressRatio);
  if (p <= 0.12 || p >= 0.91) return null;
  for (let i = 0; i < GLITCH_BURST_WINDOWS.length; i += 1) {
    const w = GLITCH_BURST_WINDOWS[i];
    const dist = Math.abs(p - w.center);
    if (dist < w.halfWidth) {
      const normalized = dist / w.halfWidth;
      const env = Math.cos(normalized * Math.PI * 0.5);
      const localT = (p - (w.center - w.halfWidth)) / (w.halfWidth * 2);
      return { index: i, window: w, env: env * env * w.intensity, localT };
    }
  }
  return null;
}

/**
 * Deterministic discrete glitch frame key for exact audio-visual synchronization
 * between barcode/preloader SVG slice glitches and Web Audio noise bursts.
 */
export function getBarcodeGlitchTrigger(progressRatio: number): BarcodeGlitchTrigger | null {
  const active = getActiveBurst(progressRatio);
  if (!active || active.env < 0.08) return null;
  const step = Math.floor(active.localT * 6);
  const spike = step === 2 || step === 3 ? 1.0 : step === 1 || step === 4 ? 0.78 : 0.56;
  return {
    burstIndex: active.index,
    step,
    key: `${active.index}:${step}`,
    intensity: Math.max(0.35, Math.min(1, active.env * spike)),
    polarity: active.window.polarity,
  };
}

/** Deterministic burst energy in [0, 1]; strictly 0 at rest and edges. */
export function computeGlitchBurstEnergy(progressRatio: number): number {
  const active = getActiveBurst(progressRatio);
  return active ? active.env : 0;
}

/**
 * Stepped horizontal displacement for 3 independently clipped horizontal slices
 * (top, middle, bottom) of the center barcode SVG.
 * Uses crisp discrete frame steps so motion reads as authentic signal displacement
 * rather than continuous wobble.
 */
export function computeBarcodeGlitchBands(
  progressRatio: number
): [BarcodeGlitchBandState, BarcodeGlitchBandState, BarcodeGlitchBandState] {
  const active = getActiveBurst(progressRatio);
  if (!active || active.env < 0.02) {
    return [
      { xShiftUnits: 0, opacity: 0 },
      { xShiftUnits: 0, opacity: 0 },
      { xShiftUnits: 0, opacity: 0 },
    ];
  }

  const { window: w, env, localT } = active;
  // Crisp 6-step quantization across each short burst window
  const step = Math.floor(localT * 6);
  const pulseMask = step === 0 || step === 5 ? 0.55 : step === 2 || step === 3 ? 1.0 : 0.72;
  const dirA = step % 2 === 0 ? w.polarity : -w.polarity;
  const dirB = step % 3 === 0 ? -w.polarity : w.polarity;
  const dirC = step % 2 === 0 ? -w.polarity : w.polarity;

  const mag = env * pulseMask;

  return [
    {
      xShiftUnits: Number((dirA * 18 * mag).toFixed(2)),
      opacity: Number(Math.min(0.92, mag * 0.92).toFixed(3)),
    },
    {
      xShiftUnits: Number((dirB * 28 * mag).toFixed(2)),
      opacity: Number(Math.min(0.96, mag * 0.96).toFixed(3)),
    },
    {
      xShiftUnits: Number((dirC * 14 * mag).toFixed(2)),
      opacity: Number(Math.min(0.86, mag * 0.86).toFixed(3)),
    },
  ];
}

/** Subtle monochrome counter-displaced ghost echo during strongest burst frames only. */
export function computeBarcodeEchoOffset(progressRatio: number): BarcodeEchoState {
  const active = getActiveBurst(progressRatio);
  if (!active || active.env < 0.18) {
    return { xShiftUnits: 0, opacity: 0 };
  }
  const { window: w, env, localT } = active;
  const step = Math.floor(localT * 6);
  const spike = step === 2 || step === 3 ? 1 : 0.45;
  const dir = step % 2 === 0 ? -w.polarity : w.polarity;
  return {
    xShiftUnits: Number((dir * 12 * env * spike).toFixed(2)),
    opacity: Number(Math.min(0.34, env * spike * 0.34).toFixed(3)),
  };
}

/**
 * Traveling vertical scan distortion bar moving progressively left -> right
 * strictly following indicator progress inside the center barcode span.
 */
export function computeBarcodeScanDistortion(progressRatio: number): BarcodeScanState {
  const p = clampProgress01(progressRatio);
  if (p <= 0.04 || p >= 0.96) {
    return { xNorm: 0, widthNorm: 0.048, xShiftUnits: 0, opacity: 0 };
  }
  const centerProgress = (p - 0.04) / (0.96 - 0.04);
  const widthNorm = 0.048;
  const xNorm = Math.max(0, Math.min(1 - widthNorm, centerProgress * (1 - widthNorm)));
  const burst = getActiveBurst(p);
  const step = burst ? Math.floor(burst.localT * 6) : 0;
  const xShiftUnits = burst ? (step % 2 === 0 ? 1 : -1) * 10 * burst.env : 0;
  const baseOpacity = 0.14;
  const opacity = burst ? Math.min(0.88, baseOpacity + burst.env * 0.72) : baseOpacity;
  return {
    xNorm: Number(xNorm.toFixed(4)),
    widthNorm,
    xShiftUnits: Number(xShiftUnits.toFixed(2)),
    opacity: Number(opacity.toFixed(3)),
  };
}

export interface FullRowGlitchState {
  /** Whether a coordinated burst frame is currently active. */
  active: boolean;
  /** Strictly 0 so the loading indicator stays rock-solid with zero wobble/shake. */
  xShiftPx: number;
  /** Strictly 0 so the loading indicator never tilts or rocks. */
  skewDeg: number;
  /** Very subtle horizontal chromatic displacement in pixels (0 outside burst). */
  chromaticOffsetPx: number;
  /** Opacity for the classic RGB chromatic fringe in [0, 0.48]. */
  chromaticOpacity: number;
  /** Subtle overall signal-flicker opacity in [0.84, 1]. Strictly 1 outside bursts. */
  barOpacity: number;
  /** Vertical position percentage (0..100) for the crisp horizontal scan-tear line. */
  tearLineTopPct: number;
  /** Height in pixels (1 or 2) of the horizontal scan-tear line. */
  tearLineHeightPx: number;
  /** Opacity of the horizontal scan-tear line in [0, 1]. Strictly 0 outside peak frames. */
  tearLineOpacity: number;
}

/**
 * Coordinates the ENTIRE active loading indicator (left solid cap + center barcode +
 * right solid cap + inverted typography) as one stationary, crisp digital glitch unit.
 * Never wobbles or tilts (`xShiftPx = 0`, `skewDeg = 0`): interference reads through
 * discrete RGB chromatic split, peak signal flicker, and a thin horizontal tear line.
 */
export function computeFullRowGlitch(progressRatio: number): FullRowGlitchState {
  const active = getActiveBurst(progressRatio);
  if (!active || active.env < 0.08) {
    return {
      active: false,
      xShiftPx: 0,
      skewDeg: 0,
      chromaticOffsetPx: 0,
      chromaticOpacity: 0,
      barOpacity: 1,
      tearLineTopPct: 0,
      tearLineHeightPx: 1,
      tearLineOpacity: 0,
    };
  }

  const { window: w, env, localT } = active;
  // 6 crisp stepped sub-frames inside each short burst window
  const step = Math.floor(localT * 6);
  const stepPattern = [0.42, 0.78, 1.0, -0.88, 0.65, 0.32] as const;
  const stepSignMag = stepPattern[Math.min(5, Math.max(0, step))];
  const absSpike = Math.abs(stepSignMag);
  const dir = stepSignMag >= 0 ? w.polarity : -w.polarity;
  const mag = env * absSpike;

  // Discrete horizontal scan-tear slice positions spanning the full indicator width
  const tearTopOptions = [24, 62, 38, 72, 18, 54] as const;
  const tearLineTopPct = tearTopOptions[Math.min(5, Math.max(0, step))];
  const showTear = step === 1 || step === 2 || step === 3 || step === 4;
  const tearLineHeightPx = step === 2 ? 2 : 1;
  const tearLineOpacity = showTear ? Number(Math.min(0.95, 0.55 + env * 0.4).toFixed(3)) : 0;

  // Crisp single-frame digital signal flicker on peak steps
  const barOpacity =
    step === 2 ? Math.max(0.84, 1 - env * 0.16) : step === 3 ? Math.max(0.9, 1 - env * 0.1) : 1;

  return {
    active: true,
    xShiftPx: 0,
    skewDeg: 0,
    chromaticOffsetPx: Number((dir * 2.1 * mag).toFixed(2)),
    chromaticOpacity: Number(Math.min(0.48, mag * 0.48).toFixed(3)),
    barOpacity: Number(barOpacity.toFixed(3)),
    tearLineTopPct,
    tearLineHeightPx,
    tearLineOpacity,
  };
}
