import { ACHIEVEMENT_ITEMS, type AchievementItem } from '../data/achievements';

export interface GalleryPanelPose {
  /** Horizontal offset in pixels along the calm cylindrical depth plane. */
  xPx: number;
  /** Strictly 0 so panels glide horizontally without vertical wave bouncing. */
  yPx: number;
  /** Depth offset in pixels along Z-axis (negative recedes deeper into space). */
  zPx: number;
  /** Scale factor (1 when centered and focused). */
  scale: number;
  /** Perspective yaw around Y-axis in degrees (0 when centered). */
  rotateYDeg: number;
  /** Strictly 0 so cards do not tilt/roll sideways like a rollercoaster wave. */
  rotateZDeg: number;
  /** Panel opacity in [0, 1]. */
  opacity: number;
  /** Progressive depth/focus blur strictly off-center (0 when settled at center). */
  blurPx: number;
  /** Integer stacking order so the focused panel always remains clearly on top. */
  zIndex: number;
  /**
   * Optical wave & chromatic aberration intensity in [0, 1] inside the visual surface itself.
   * Strictly 0 when settled at exact focal center so certificate text remains razor sharp.
   */
  distortionStrength: number;
  /** Signed direction of travel relative to focal center in [-1, 1] for RGB channel dispersion. */
  signedMotion: number;
}

export interface GalleryWaveConfig {
  /** True when viewport width < 640px (mobile portrait/compact). */
  isMobile: boolean;
  /** Active panel rendered width in pixels (keeps exact uncropped document ratio). */
  panelWidthPx: number;
  /** Angular spacing between adjacent panels along the horizontal perspective stage (radians). */
  angleStepRad: number;
  /** Horizontal arc radius in pixels. */
  radiusX: number;
  /** Depth Z arc radius in pixels pulling peeking/exiting panels gracefully into depth. */
  radiusZ: number;
  /** Multiplier converting arc angle into subtle inward perspective yaw rotation. */
  rotateYMultiplier: number;
  /** Scale factor for adjacent peeking panels (|offset| = 1). */
  neighborScale: number;
  /** Opacity for adjacent peeking panels (|offset| = 1). */
  neighborOpacity: number;
  /** Progressive focus blur on adjacent peeking panels in pixels. */
  neighborBlurPx: number;
}

export function getGalleryPanelWidthPx(viewportWidth: number, viewportHeight: number): number {
  const heightBound =
    viewportHeight * (viewportWidth < 640 ? 0.42 : viewportWidth < 1024 ? 0.47 : 0.52) * 1.414;
  if (viewportWidth < 640) {
    return Math.min(viewportWidth * 0.78, 480, heightBound);
  }
  if (viewportWidth < 1024) {
    return Math.min(viewportWidth * 0.66, 700, heightBound);
  }
  return Math.min(viewportWidth * 0.56, 760, heightBound);
}

export function getGalleryWaveConfig(viewportWidth: number, viewportHeight = 900): GalleryWaveConfig {
  const panelWidthPx = getGalleryPanelWidthPx(viewportWidth, viewportHeight);

  if (viewportWidth < 640) {
    return {
      isMobile: true,
      panelWidthPx,
      angleStepRad: 0.52,
      radiusX: panelWidthPx * 2.0,
      radiusZ: 340,
      rotateYMultiplier: 0.65,
      neighborScale: 0.82,
      neighborOpacity: 0.36,
      neighborBlurPx: 1.6,
    };
  }
  if (viewportWidth < 1024) {
    return {
      isMobile: false,
      panelWidthPx,
      angleStepRad: 0.54,
      radiusX: panelWidthPx * 1.98,
      radiusZ: 480,
      rotateYMultiplier: 0.72,
      neighborScale: 0.78,
      neighborOpacity: 0.40,
      neighborBlurPx: 2.0,
    };
  }
  return {
    isMobile: false,
    panelWidthPx,
    angleStepRad: 0.55,
    radiusX: panelWidthPx * 1.98,
    radiusZ: 600,
    rotateYMultiplier: 0.78,
    neighborScale: 0.75,
    neighborOpacity: 0.42,
    neighborBlurPx: 2.2,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeZero(value: number): number {
  return !Number.isFinite(value) || Math.abs(value) < 1e-7 ? 0 : value;
}

/**
 * Wraps any signed index difference into the shortest circular interval [-total / 2, total / 2]
 * so horizontal transitions glide seamlessly across the last-to-first boundary in either direction.
 */
export function wrapCircularOffset(rawDiff: number, total: number): number {
  if (total <= 0) return 0;
  let wrapped = ((rawDiff % total) + total) % total;
  if (wrapped > total / 2) {
    wrapped -= total;
  }
  return normalizeZero(wrapped);
}

/**
 * Computes the shortest signed delta from continuous `currentProgress` to integer `targetIndex`
 * on a circular horizontal showcase of length `total`.
 */
export function computeShortestCircularDelta(
  currentProgress: number,
  targetIndex: number,
  total: number
): number {
  return wrapCircularOffset(targetIndex - currentProgress, total);
}

/**
 * Builds the 4-curve SVG `objectBoundingBox` clip-path string for the liquid edge wave effect.
 * At `distortionStrength === 0`, returns an exact crisp rectangle with zero curvature.
 */
export function buildOpticalWaveClipPath(
  distortionStrength: number,
  signedMotion: number,
  phase = 0
): string {
  const amp = clamp(distortionStrength, 0, 1);
  if (amp <= 0.002) {
    return 'M 0 0 L 1 0 L 1 1 L 0 1 Z';
  }

  const dir = signedMotion === 0 ? 1 : Math.sign(signedMotion);
  // Subtle optical wave peak (~1.8% of panel height) so corners bend gracefully without clipping text
  const topEdgeDip = amp * 0.017;
  const waveA = Math.sin(phase) * topEdgeDip * 0.55;
  const edgeSkew = dir * amp * 0.012;

  const yTL = clamp(Math.max(0, edgeSkew + topEdgeDip * 0.25), 0, 0.05);
  const yTR = clamp(Math.max(0, -edgeSkew + topEdgeDip * 0.25), 0, 0.05);
  const yTC1 = clamp(topEdgeDip * (0.85 + dir * 0.35) + waveA, 0, 0.06);
  const yTC2 = clamp(topEdgeDip * (0.15 - dir * 0.15) - waveA * 0.5, 0, 0.06);

  const yBL = clamp(1 - Math.max(0, -edgeSkew + topEdgeDip * 0.25), 0.95, 1);
  const yBR = clamp(1 - Math.max(0, edgeSkew + topEdgeDip * 0.25), 0.95, 1);
  const yBC1 = clamp(1 - topEdgeDip * (0.15 + dir * 0.15) + waveA * 0.5, 0.94, 1);
  const yBC2 = clamp(1 - topEdgeDip * (0.85 - dir * 0.35) - waveA, 0.94, 1);

  return `M 0 ${yTL.toFixed(4)} C 0.34 ${yTC1.toFixed(4)} 0.66 ${yTC2.toFixed(4)} 1 ${yTR.toFixed(4)} L 1 ${yBR.toFixed(4)} C 0.66 ${yBC1.toFixed(4)} 0.34 ${yBC2.toFixed(4)} 0 ${yBL.toFixed(4)} Z`;
}

/**
 * Pure deterministic horizontal spatial pose with internal surface-parallax drivers.
 * Panels move strictly horizontally (yPx === 0, rotateZDeg === 0) with smooth depth perspective,
 * while `distortionStrength` and `signedMotion` drive the optical wave bend, specular sheen,
 * and RGB edge chromatic aberration strictly inside the panel surface during movement.
 */
export function computeGalleryPanelPose(
  panelIndex: number,
  progress: number,
  config: GalleryWaveConfig,
  total = 4
): GalleryPanelPose {
  const d = wrapCircularOffset(panelIndex - progress, total);
  const absD = Math.abs(d);
  const nearT = clamp(absD, 0, 1);

  // Smooth horizontal cylindrical perspective rail (no vertical bouncing wave path)
  const angle = d * config.angleStepRad;
  const xPx = Math.sin(angle) * config.radiusX;
  const zPx = (Math.cos(angle) - 1) * config.radiusZ;
  const rotateYDeg = ((-angle * 180) / Math.PI) * config.rotateYMultiplier;

  const farT = clamp((absD - 1) / Math.max(0.4, total * 0.5 - 1), 0, 1);

  // Smooth depth scaling & focus falloff
  const scale =
    absD <= 1
      ? 1 - (1 - config.neighborScale) * Math.pow(nearT, 0.88)
      : config.neighborScale * (1 - 0.14 * farT);

  const smoothFade = 1 - farT * farT * (3 - 2 * farT);
  const opacity =
    absD <= 1
      ? 1 - (1 - config.neighborOpacity) * Math.pow(nearT, 0.86)
      : config.neighborOpacity * smoothFade;

  // Razor-sharp 0px blur inside focal settle window so every character on the certificate is legible
  const blurPx =
    absD <= 0.08
      ? 0
      : absD <= 1
        ? Math.pow((absD - 0.08) / 0.92, 1.05) * config.neighborBlurPx
        : config.neighborBlurPx + farT * 1.4;

  // Optical wave & RGB edge dispersion intensity: peaks cleanly mid-transit (|d| ≈ 0.5),
  // settles strictly to 0 when focused (d === 0) or parked at resting neighbor slot (|d| === 1).
  const distortionStrength = absD <= 1 ? Math.pow(Math.sin(nearT * Math.PI), 0.85) : 0;
  const signedMotion = d === 0 ? 0 : Math.sign(d) * distortionStrength;

  const zIndex = Math.max(1, Math.round(100 - absD * 32));

  return {
    xPx: normalizeZero(xPx),
    yPx: 0,
    zPx: normalizeZero(zPx),
    scale,
    rotateYDeg: normalizeZero(rotateYDeg),
    rotateZDeg: 0,
    opacity: clamp(opacity, 0, 1),
    blurPx: normalizeZero(blurPx),
    zIndex,
    distortionStrength: normalizeZero(distortionStrength),
    signedMotion: normalizeZero(signedMotion),
  };
}

export interface HomeReturnNavigationState {
  returnFrom?: string;
  focusAchievementId?: string;
}

/**
 * Extracts a target achievement ID when returning to "/" from any specialist
 * route backed by ACHIEVEMENT_ITEMS (/leadership, /engineering, /innovation).
 * Validates that the requested ID genuinely belongs to the originating route.
 * Direct visits to "/", /philosophy (no matching slide), or mismatched IDs
 * return null so default homepage behavior remains unchanged.
 */
export function resolveSpecialistReturnFocusId(
  state: unknown,
  items: readonly AchievementItem[] = ACHIEVEMENT_ITEMS
): string | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = state as HomeReturnNavigationState;
  if (typeof candidate.returnFrom !== 'string') return null;
  if (typeof candidate.focusAchievementId !== 'string') return null;
  const routeNorm = candidate.returnFrom.trim().toLowerCase().replace(/\/+$/, '');
  const idNorm = candidate.focusAchievementId.trim();
  if (!routeNorm || !idNorm) return null;
  const validMatch = items.some((item) => item.route === routeNorm && item.id === idNorm);
  return validMatch ? idNorm : null;
}

/**
 * Extracts a target achievement ID strictly when navigating back to "/" from
 * "/leadership". Preserved for backwards compatibility.
 */
export function resolveLeadershipReturnFocusId(state: unknown): string | null {
  if (!state || typeof state !== 'object') return null;
  const candidate = state as HomeReturnNavigationState;
  if (candidate.returnFrom !== '/leadership') return null;
  if (typeof candidate.focusAchievementId !== 'string') return null;
  const trimmed = candidate.focusAchievementId.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Resolves a carousel slide index strictly by stable item ID.
 * Returns -1 if not found so callers never silently select the wrong slide.
 */
export function resolveAchievementSlideIndex(
  entries: readonly { item: { id: string } }[],
  achievementId: string | null | undefined
): number {
  if (!achievementId || typeof achievementId !== 'string') return -1;
  const target = achievementId.trim();
  if (!target) return -1;
  return entries.findIndex((entry) => entry.item.id === target);
}

export type CertificateVisualLifecycleState = 'active' | 'entering' | 'leaving' | 'inactive';

export interface CertificateVisualState {
  lifecycle: CertificateVisualLifecycleState;
  /** Exact opacity in [0, 1]; strictly 1 inside the active focal zone. */
  opacity: number;
  /** Monochrome blend factor in [0, 1]; strictly 0 inside the active focal zone. */
  grayscale: number;
  /** Brightness factor in [0.86, 1]; strictly 1 inside the active focal zone. */
  brightness: number;
  /** Contrast factor in [1, 1.03]; strictly 1 inside the active focal zone. */
  contrast: number;
  /** Exact CSS filter string; strictly 'none' when active so zero extra filter pass dims the image. */
  filter: string;
}

export const CERTIFICATE_ACTIVE_HOLD_RADIUS = 0.08;
export const CERTIFICATE_SIDE_PREVIEW_OPACITY = 0.62;
export const CERTIFICATE_INACTIVE_BRIGHTNESS = 1;
export const CERTIFICATE_INACTIVE_CONTRAST = 1;
export const ACTIVE_INDEX_HYSTERESIS = 0.08;

/**
 * Resolves a flicker-free active slide index using circular hysteresis around |d| = 0.5.
 * Prevents fractional drag jitter (e.g. 0.498 <-> 0.503) from repeatedly toggling
 * activeIndex, captions, links/buttons, indicator glides, or sound triggers.
 */
export function resolveStableActiveIndex(
  continuousProgress: number,
  currentActiveIndex: number,
  total: number,
  hysteresis = ACTIVE_INDEX_HYSTERESIS
): number {
  if (total <= 0) return 0;
  const safeCurrent = ((Math.round(currentActiveIndex) % total) + total) % total;
  const distanceFromCurrent = Math.abs(wrapCircularOffset(safeCurrent - continuousProgress, total));
  if (distanceFromCurrent <= 0.5 + hysteresis) {
    return safeCurrent;
  }
  return ((Math.round(continuousProgress) % total) + total) % total;
}

/**
 * Computes the deterministic continuous visual appearance (opacity + pure grayscale filter)
 * for a certificate plate directly from its circular offset relative to the focal frame.
 * Theme-independent: produces identical visual state in Light Theme and Dark Theme.
 *
 * - ACTIVE (|d| <= 0.08): opacity === 1, filter === 'none' (preserves exact source colors & clarity).
 * - APPROACHING / LEAVING FOCUS (0.08 < |d| < 1): smoothstep interpolation using pure grayscale(0 -> 1)
 *   with brightness === 1 and contrast === 1 (natural luminance preserved, zero darkening).
 * - INACTIVE (|d| >= 1): grayscale(1) with natural luminance and smooth far fade.
 */
export function computeCertificateVisualState(
  circularOffset: number,
  total = 4,
  previousAbsOffset?: number
): CertificateVisualState {
  const absD = Math.abs(circularOffset);

  if (absD <= CERTIFICATE_ACTIVE_HOLD_RADIUS) {
    return {
      lifecycle: 'active',
      opacity: 1,
      grayscale: 0,
      brightness: 1,
      contrast: 1,
      filter: 'none',
    };
  }

  let lifecycle: CertificateVisualLifecycleState = 'inactive';
  if (absD < 1) {
    if (previousAbsOffset !== undefined && Number.isFinite(previousAbsOffset)) {
      lifecycle = absD < previousAbsOffset ? 'entering' : absD > previousAbsOffset ? 'leaving' : 'entering';
    } else {
      lifecycle = circularOffset > 0 ? 'entering' : 'leaving';
    }
  }

  if (absD < 1) {
    const u = clamp(
      (absD - CERTIFICATE_ACTIVE_HOLD_RADIUS) / (1 - CERTIFICATE_ACTIVE_HOLD_RADIUS),
      0,
      1
    );
    const inactiveT = u * u * (3 - 2 * u);
    const grayscale = inactiveT;
    const opacity = 1 - (1 - CERTIFICATE_SIDE_PREVIEW_OPACITY) * inactiveT;
    const filter = inactiveT <= 0.001 ? 'none' : `grayscale(${grayscale.toFixed(4)})`;

    return {
      lifecycle,
      opacity: clamp(opacity, 0, 1),
      grayscale,
      brightness: 1,
      contrast: 1,
      filter,
    };
  }

  const farT = clamp((absD - 1) / Math.max(0.4, total * 0.5 - 1), 0, 1);
  const smoothFade = 1 - farT * farT * (3 - 2 * farT);
  return {
    lifecycle: 'inactive',
    opacity: clamp(CERTIFICATE_SIDE_PREVIEW_OPACITY * smoothFade, 0, 1),
    grayscale: 1,
    brightness: CERTIFICATE_INACTIVE_BRIGHTNESS,
    contrast: CERTIFICATE_INACTIVE_CONTRAST,
    filter: 'grayscale(1)',
  };
}

