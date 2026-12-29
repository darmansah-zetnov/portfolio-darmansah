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
 * Very subtle horizontal-feeling digital shutter pulse on sparse center barcode slits
 * strictly while progress sweeps past the middle span (zero at 0% and zero at 100%).
 */
export function computeCenterSlitBridgeOpacity(
  slitIndex: number,
  progressRatio: number
): number {
  const slit = CENTER_GLITCH_SLITS[slitIndex];
  if (!slit || !slit.hasPulse) return 0;
  const p = clampProgress01(progressRatio);
  if (p <= 0.1 || p >= 0.92) return 0;

  const halfWindow = 0.032;
  const dist = Math.abs(p - slit.pulseCenter);
  if (dist >= halfWindow) return 0;

  const env = Math.cos((dist / halfWindow) * Math.PI * 0.5);
  const flicker = 0.5 + 0.5 * Math.sin(p * 175 + slitIndex * 2.3);
  return Math.max(0, Math.min(0.45, env * env * (0.2 + 0.25 * flicker)));
}

/** Gentle vertical micro-shutter scale for pulsed slits only; returns 1 when settled. */
export function computeCenterSlitShutterScale(
  slitIndex: number,
  progressRatio: number
): number {
  const opacity = computeCenterSlitBridgeOpacity(slitIndex, progressRatio);
  if (opacity <= 0.001) return 1;
  return 0.55 + 0.45 * (opacity / 0.45);
}
