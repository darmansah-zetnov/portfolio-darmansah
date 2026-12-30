/**
 * Pure deterministic camera-lens depth-of-field math for /leadership (V6).
 *
 * Models a flat, near-frontal focus rail where the centered artifact is razor sharp
 * and neighboring/distant artifacts progressively fall into soft neutral bokeh blur.
 * Zero spherical/dome/fisheye projection and zero chromatic aberration.
 */

export type DepthFocusTier = 'center' | 'near-center' | 'adjacent' | 'distant';

export interface DepthOfFieldPose {
  /** Signed distance from current lens focal center (0 = razor sharp center). */
  offset: number;
  tier: DepthFocusTier;
  /** Horizontal displacement from center in pixels (0 for single-artifact focus). */
  xPx: number;
  /** Subtle vertical settle in pixels (0 across multi-item horizontal focus rail). */
  yPx: number;
  scale: number;
  opacity: number;
  /** Neutral CSS Gaussian blur radius in pixels (0 at exact center). */
  blurPx: number;
  /** Neutral brightness multiplier adapted for Light vs Dark theme. */
  brightness: number;
  /** Integer stacking order keeping centered sharp artifact cleanly on top. */
  zIndex: number;
}

export interface DepthOfFieldOptions {
  isMobile: boolean;
  isLightTheme: boolean;
  reducedMotion?: boolean;
  spacingPx?: number;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function normalizeZero(value: number): number {
  return Math.abs(value) < 0.0001 ? 0 : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Classifies an artifact's signed offset into its camera-lens focus tier.
 */
export function resolveDepthFocusTier(offset: number): DepthFocusTier {
  const abs = Math.abs(offset);
  if (abs < 0.16) return 'center';
  if (abs < 0.65) return 'near-center';
  if (abs < 1.5) return 'adjacent';
  return 'distant';
}

/**
 * Evaluates a single artifact's lens focus pose in a multi-artifact horizontal gallery.
 * Values follow the reference hierarchy:
 * - CENTER (0):       blur 0px, opacity 1.0, scale 1.0, brightness 1.0
 * - NEAR CENTER (0.5): blur ~3px, opacity ~0.85, scale ~0.97
 * - ADJACENT (1.0):   blur ~8.5px (desktop) / ~5.5px (mobile), opacity ~0.44, scale ~0.91
 * - DISTANT (>=2):    progressively softer, clamped to stay recognizable without distortion
 */
export function computeDepthOfFieldPose(
  offset: number,
  options: DepthOfFieldOptions
): DepthOfFieldPose {
  const { isMobile, isLightTheme, reducedMotion = false } = options;
  const abs = Math.abs(offset);
  const tier = resolveDepthFocusTier(offset);
  const spacingPx = options.spacingPx ?? (isMobile ? 290 : 540);
  const xPx = normalizeZero(offset * spacingPx);

  if (reducedMotion) {
    const isFocused = abs < 0.5;
    return {
      offset: normalizeZero(offset),
      tier,
      xPx,
      yPx: 0,
      scale: isFocused ? 1 : 0.96,
      opacity: isFocused ? 1 : 0.45,
      blurPx: 0,
      brightness: isFocused ? 1 : isLightTheme ? 0.95 : 0.78,
      zIndex: Math.max(1, 50 - Math.round(abs * 10)),
    };
  }

  const adjacentBlur = isMobile ? 5.5 : 8.5;
  const maxBlur = isMobile ? 9.5 : 14;
  const adjacentBrightness = isLightTheme ? 0.92 : 0.68;
  const minBrightness = isLightTheme ? 0.86 : 0.55;
  const adjacentOpacity = isMobile ? 0.42 : 0.45;
  const minOpacity = isMobile ? 0.2 : 0.24;
  const adjacentScale = isMobile ? 0.93 : 0.91;
  const minScale = isMobile ? 0.88 : 0.85;

  let blurPx: number;
  let opacity: number;
  let scale: number;
  let brightness: number;

  if (abs <= 0.5) {
    const t = smoothstep(0, 0.5, abs);
    blurPx = lerp(0, isMobile ? 2.2 : 3.2, t);
    opacity = lerp(1, isMobile ? 0.84 : 0.86, t);
    scale = lerp(1, isMobile ? 0.975 : 0.97, t);
    brightness = lerp(1, isLightTheme ? 0.97 : 0.88, t);
  } else if (abs <= 1) {
    const t = smoothstep(0.5, 1, abs);
    blurPx = lerp(isMobile ? 2.2 : 3.2, adjacentBlur, t);
    opacity = lerp(isMobile ? 0.84 : 0.86, adjacentOpacity, t);
    scale = lerp(isMobile ? 0.975 : 0.97, adjacentScale, t);
    brightness = lerp(isLightTheme ? 0.97 : 0.88, adjacentBrightness, t);
  } else {
    const t = smoothstep(1, 2.5, abs);
    blurPx = lerp(adjacentBlur, maxBlur, t);
    opacity = lerp(adjacentOpacity, minOpacity, t);
    scale = lerp(adjacentScale, minScale, t);
    brightness = lerp(adjacentBrightness, minBrightness, t);
  }

  return {
    offset: normalizeZero(offset),
    tier,
    xPx: Number(xPx.toFixed(2)),
    yPx: 0,
    scale: Number(scale.toFixed(4)),
    opacity: Number(opacity.toFixed(4)),
    blurPx: Number(blurPx.toFixed(2)),
    brightness: Number(brightness.toFixed(4)),
    zIndex: Math.max(1, 50 - Math.round(abs * 10)),
  };
}

/**
 * Evaluates a single-artifact rack-focus pull driven by normalized scroll progress p in [0, 1].
 * Used honestly when only one genuine Leadership artifact exists (zero fake side panels).
 * Pulls softly from mild entrance blur (0..0.30) into exact 0px razor focus (0.30..0.82),
 * then gently releases (0.82..1.0).
 */
export function computeSingleArtifactRackFocus(
  rawProgress: number,
  options: Omit<DepthOfFieldOptions, 'spacingPx'>
): DepthOfFieldPose {
  const { isMobile, isLightTheme, reducedMotion = false } = options;

  if (reducedMotion) {
    return {
      offset: 0,
      tier: 'center',
      xPx: 0,
      yPx: 0,
      scale: 1,
      opacity: 1,
      blurPx: 0,
      brightness: 1,
      zIndex: 50,
    };
  }

  const p = clamp01(rawProgress);
  const enterT = smoothstep(0, 0.3, p);
  const releaseT = smoothstep(0.82, 1, p);

  const startBlur = isMobile ? 2.5 : 4.5;
  const exitBlur = isMobile ? 1.5 : 2.6;
  const startOpacity = isMobile ? 0.56 : 0.44;
  const exitOpacity = isMobile ? 0.92 : 0.86;
  const startScale = isMobile ? 0.95 : 0.92;
  const exitScale = isMobile ? 0.992 : 0.988;
  const startY = isMobile ? 20 : 38;
  const exitY = isMobile ? -8 : -14;
  const startBrightness = isLightTheme ? 0.96 : 0.84;
  const exitBrightness = isLightTheme ? 0.97 : 0.9;

  const isReleasing = p >= 0.82;
  const blurPx = isReleasing ? lerp(0, exitBlur, releaseT) : lerp(startBlur, 0, enterT);
  const opacity = isReleasing ? lerp(1, exitOpacity, releaseT) : lerp(startOpacity, 1, enterT);
  const scale = isReleasing ? lerp(1, exitScale, releaseT) : lerp(startScale, 1, enterT);
  const yPx = isReleasing ? lerp(0, exitY, releaseT) : lerp(startY, 0, enterT);
  const brightness = isReleasing
    ? lerp(1, exitBrightness, releaseT)
    : lerp(startBrightness, 1, enterT);

  const tier: DepthFocusTier =
    blurPx < 0.35 ? 'center' : blurPx < 3.4 ? 'near-center' : 'adjacent';

  return {
    offset: 0,
    tier,
    xPx: 0,
    yPx: normalizeZero(Number(yPx.toFixed(2))),
    scale: Number(scale.toFixed(4)),
    opacity: Number(opacity.toFixed(4)),
    blurPx: Number(blurPx.toFixed(2)),
    brightness: Number(brightness.toFixed(4)),
    zIndex: 50,
  };
}

/**
 * Maps continuous scroll progress [0, 1] across a multi-artifact gallery into a
 * continuous focal index in [0, totalArtifacts - 1].
 */
export function mapScrollProgressToFocusIndex(
  rawProgress: number,
  totalArtifacts: number
): number {
  if (totalArtifacts <= 1) return 0;
  return clamp01(rawProgress) * (totalArtifacts - 1);
}

/**
 * Resolves the active integer artifact index nearest to the continuous focal center.
 */
export function resolveActiveFocusIndex(
  focusPosition: number,
  totalArtifacts: number
): number {
  if (totalArtifacts <= 1) return 0;
  return clamp(Math.round(focusPosition), 0, totalArtifacts - 1);
}

/**
 * Formats a clean neutral CSS filter string without any chromatic/color-shift effects.
 * Returns 'none' at exact sharp center to guarantee maximum browser rendering crispness.
 */
export function formatNeutralFocusFilter(blurPx: number, brightness: number): string {
  const cleanBlur = blurPx < 0.05 ? 0 : blurPx;
  const cleanBrightness = Math.abs(brightness - 1) < 0.005 ? 1 : brightness;
  if (cleanBlur === 0 && cleanBrightness === 1) {
    return 'none';
  }
  const parts: string[] = [];
  if (cleanBlur > 0) parts.push(`blur(${cleanBlur.toFixed(2)}px)`);
  if (cleanBrightness !== 1) parts.push(`brightness(${cleanBrightness.toFixed(3)})`);
  return parts.join(' ');
}
