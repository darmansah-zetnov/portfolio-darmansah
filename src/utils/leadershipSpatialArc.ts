/**
 * Pure math and physics helpers for the Leadership Shallow Spatial Arc Gallery.
 *
 * Models a gently curved digital exhibition wall viewed nearly straight-on:
 * - Zero spherical / hemispherical / dome mapping.
 * - Zero vertical curvature (yPx is always 0).
 * - Near-frontal perspective (1500-1800px desktop, flatter on mobile portrait).
 * - Restrained side yaw (max 2-5 deg) and shallow Z recession (max 10-30 px).
 * - Flat rectangular image planes with natural proportions preserved.
 */

export type SpatialFocusState = 'center' | 'adjacent' | 'distant';

export interface SpatialArcConfig {
  isMobile: boolean;
  /** CSS perspective distance in pixels (1500-1800 desktop, flatter on mobile). */
  perspectivePx: number;
  /** Maximum global pointer-driven X rotation in degrees (<= 5 deg desktop, 0 mobile). */
  maxGlobalRotateXDeg: number;
  /** Maximum global pointer-driven Y rotation in degrees (<= 3.5 deg desktop, 0 mobile). */
  maxGlobalRotateYDeg: number;
  /** Horizontal center-to-center spacing between adjacent artifact panels in pixels. */
  spacingPx: number;
  /** Yaw rotation magnitude for |offset| = 1 adjacent panels (degrees). */
  adjacentRotateYDeg: number;
  /** Hard upper clamp for any panel's absolute yaw rotation (degrees). */
  maxPanelRotateYDeg: number;
  /** Depth recession for |offset| = 1 adjacent panels (negative Z in pixels). */
  adjacentDepthPx: number;
  /** Hard upper clamp for any panel's absolute depth recession (pixels). */
  maxDepthPx: number;
  /** Scale of adjacent panels (|offset| = 1). */
  adjacentScale: number;
  /** Scale floor for distant panels (|offset| >= 2). */
  distantScale: number;
  /** Opacity of adjacent panels (|offset| = 1). */
  adjacentOpacity: number;
  /** Opacity floor for distant panels (|offset| >= 2). */
  distantOpacity: number;
  /** Per-frame inertial damping factor (0-1). Lower = more friction. */
  inertiaFriction: number;
  /** Maximum allowed horizontal momentum velocity (indexes per second). */
  maxVelocityIdxPerSec: number;
}

export interface SpatialArcPanelPose {
  /** Signed distance from current focal index (0 = centered). */
  offset: number;
  /** Focus hierarchy classification. */
  focusState: SpatialFocusState;
  /** Horizontal offset along the shallow exhibition wall (px). */
  xPx: number;
  /** Strictly 0 — no vertical orbit or dome curvature. */
  yPx: 0;
  /** Shallow negative Z recession (px). Strictly 0 at center, clamped within [-30, 0]. */
  zPx: number;
  /** Subtle inward yaw around Y axis (deg). Strictly 0 at center, clamped within [-5, 5]. */
  rotateYDeg: number;
  /** Natural scale factor (1 at center). */
  scale: number;
  /** Visual prominence opacity (1 at center). */
  opacity: number;
  /** Integer stacking layer keeping the active artifact cleanly in front. */
  zIndex: number;
}

export interface ArcPointerTilt {
  rotateXDeg: number;
  rotateYDeg: number;
}

function normalizeZero(value: number): number {
  return Math.abs(value) < 0.0001 ? 0 : value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes responsive shallow-arc parameters tuned separately for mobile portrait,
 * tablet, and desktop viewports.
 */
export function getSpatialArcConfig(
  viewportWidth: number,
  containerWidthPx = viewportWidth
): SpatialArcConfig {
  const safeContainer = Math.max(280, containerWidthPx);

  // Mobile portrait / compact screens: flatter perspective, zero vertical camera tilt.
  if (viewportWidth < 640) {
    return {
      isMobile: true,
      perspectivePx: 2100,
      maxGlobalRotateXDeg: 0,
      maxGlobalRotateYDeg: 0,
      spacingPx: Math.round(safeContainer * 0.94),
      adjacentRotateYDeg: 2.0,
      maxPanelRotateYDeg: 3.0,
      adjacentDepthPx: -10,
      maxDepthPx: 18,
      adjacentScale: 0.95,
      distantScale: 0.9,
      adjacentOpacity: 0.72,
      distantOpacity: 0.45,
      inertiaFriction: 0.88,
      maxVelocityIdxPerSec: 3.2,
    };
  }

  // Tablet viewports: restrained eye-level wall curve.
  if (viewportWidth < 1024) {
    return {
      isMobile: false,
      perspectivePx: 1800,
      maxGlobalRotateXDeg: 2.4,
      maxGlobalRotateYDeg: 2.0,
      spacingPx: Math.round(Math.min(safeContainer * 0.88, 680)),
      adjacentRotateYDeg: 2.8,
      maxPanelRotateYDeg: 4.2,
      adjacentDepthPx: -14,
      maxDepthPx: 24,
      adjacentScale: 0.94,
      distantScale: 0.88,
      adjacentOpacity: 0.76,
      distantOpacity: 0.5,
      inertiaFriction: 0.9,
      maxVelocityIdxPerSec: 3.6,
    };
  }

  // Desktop: classic shallow horizontal exhibition wall (1700px perspective, <= 5 deg max yaw).
  return {
    isMobile: false,
    perspectivePx: 1700,
    maxGlobalRotateXDeg: 3.2,
    maxGlobalRotateYDeg: 2.4,
    spacingPx: Math.round(Math.min(safeContainer * 0.84, 780)),
    adjacentRotateYDeg: 3.2,
    maxPanelRotateYDeg: 4.8,
    adjacentDepthPx: -16,
    maxDepthPx: 28,
    adjacentScale: 0.94,
    distantScale: 0.87,
    adjacentOpacity: 0.78,
    distantOpacity: 0.52,
    inertiaFriction: 0.91,
    maxVelocityIdxPerSec: 3.8,
  };
}

/**
 * Classifies a panel's offset into CENTER, ADJACENT, or DISTANT visual hierarchy.
 */
export function classifySpatialFocusState(offset: number): SpatialFocusState {
  const abs = Math.abs(offset);
  if (abs < 0.35) return 'center';
  if (abs < 1.35) return 'adjacent';
  return 'distant';
}

/**
 * Computes the flat-plane spatial pose for one artifact panel positioned at `offset`
 * relative to the active focal center (0 = frontal center, -1 = left neighbor, +1 = right neighbor).
 */
export function computeSpatialArcPose(
  offset: number,
  config: SpatialArcConfig
): SpatialArcPanelPose {
  const abs = Math.abs(offset);
  const sign = offset === 0 ? 0 : Math.sign(offset);
  const focusState = classifySpatialFocusState(offset);

  // Subtle horizontal spacing with slight gentle compression toward the distant edges
  const spacingCurve = abs <= 1 ? abs : 1 + (abs - 1) * 0.94;
  const xPx = normalizeZero(sign * spacingCurve * config.spacingPx);

  // Smooth shallow inward yaw (right panels rotate negative Y toward viewer, left positive Y)
  const rawYaw =
    abs <= 1
      ? abs * config.adjacentRotateYDeg
      : lerp(
          config.adjacentRotateYDeg,
          config.maxPanelRotateYDeg,
          clamp(abs - 1, 0, 1.5) / 1.5
        );
  const rotateYDeg = normalizeZero(-sign * Math.min(config.maxPanelRotateYDeg, rawYaw));

  // Shallow horizontal arc recession (strictly restrained within [-maxDepthPx, 0])
  const rawDepth =
    abs <= 1
      ? abs * Math.abs(config.adjacentDepthPx)
      : lerp(
          Math.abs(config.adjacentDepthPx),
          config.maxDepthPx,
          clamp(abs - 1, 0, 1.5) / 1.5
        );
  const zPx = normalizeZero(-Math.min(config.maxDepthPx, rawDepth));

  // Smooth scale interpolation
  const scale =
    abs <= 1
      ? lerp(1, config.adjacentScale, abs)
      : lerp(config.adjacentScale, config.distantScale, clamp(abs - 1, 0, 1.2) / 1.2);

  // Smooth visual prominence interpolation
  const opacity =
    abs <= 1
      ? lerp(1, config.adjacentOpacity, abs)
      : lerp(config.adjacentOpacity, config.distantOpacity, clamp(abs - 1, 0, 1.5) / 1.5);

  const zIndex = Math.max(1, 50 - Math.round(abs * 10));

  return {
    offset: normalizeZero(offset),
    focusState,
    xPx,
    yPx: 0,
    zPx,
    rotateYDeg,
    scale: Number(scale.toFixed(4)),
    opacity: Number(opacity.toFixed(4)),
    zIndex,
  };
}

/**
 * Computes restrained desktop-only eye-level pointer tilt (zero on mobile or reduced motion).
 * Keeps the central document plane crisp and readable.
 */
export function computeArcPointerTilt(
  normX: number,
  normY: number,
  config: SpatialArcConfig,
  reducedMotion: boolean
): ArcPointerTilt {
  if (reducedMotion || config.isMobile) {
    return { rotateXDeg: 0, rotateYDeg: 0 };
  }
  const cx = clamp(normX, -1, 1);
  const cy = clamp(normY, -1, 1);
  return {
    rotateXDeg: normalizeZero(Number((-cy * config.maxGlobalRotateXDeg).toFixed(3))),
    rotateYDeg: normalizeZero(Number((cx * config.maxGlobalRotateYDeg).toFixed(3))),
  };
}

/**
 * Steps horizontal drag momentum with controlled friction and clamps index position & velocity
 * so the gallery never spins uncontrollably or overshoots off-wall.
 */
export function stepArcMomentum(
  position: number,
  velocity: number,
  totalItems: number,
  dtSec: number,
  config: SpatialArcConfig
): { position: number; velocity: number; settled: boolean } {
  const maxIndex = Math.max(0, totalItems - 1);
  if (maxIndex === 0) {
    return { position: 0, velocity: 0, settled: true };
  }

  const safeDt = clamp(dtSec, 0, 0.05);
  const clampedVel = clamp(velocity, -config.maxVelocityIdxPerSec, config.maxVelocityIdxPerSec);
  const nextPos = clamp(position + clampedVel * safeDt, 0, maxIndex);
  const atBoundary = nextPos === 0 || nextPos === maxIndex;
  const decay = Math.pow(config.inertiaFriction, safeDt * 60);
  const nextVel = atBoundary ? 0 : clampedVel * decay;
  const settled = Math.abs(nextVel) < 0.025;

  return {
    position: nextPos,
    velocity: settled ? 0 : nextVel,
    settled,
  };
}

/**
 * Resolves the nearest valid integer artifact index after a drag/inertia gesture completes.
 */
export function resolveNearestArcIndex(position: number, totalItems: number): number {
  if (totalItems <= 1) return 0;
  return clamp(Math.round(position), 0, totalItems - 1);
}
