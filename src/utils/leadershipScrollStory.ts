/**
 * Pure deterministic scroll-driven storytelling math for /leadership (V5).
 *
 * Maps normalized native vertical scroll progress p in [0, 1] directly to
 * subtle, flat, editorial visual parameters without 3D distortion or timers.
 * Supports desktop, mobile portrait/landscape, and prefers-reduced-motion.
 */

export type ScrollStoryPhase = 'entering' | 'settling' | 'focused' | 'releasing';

export interface ScrollLayerState {
  opacity: number;
  translateYPx: number;
  scale: number;
}

export interface ScrollRevealState {
  opacity: number;
  translateYPx: number;
}

export interface LeadershipScrollStoryFrame {
  progress: number;
  phase: ScrollStoryPhase;
  /** Progress hairline fill in [0, 1]. */
  hairlineScaleX: number;
  /** Hero identity gentle recession as visitor scrolls into the artifact stage. */
  hero: ScrollLayerState;
  /** Quiet opening scroll cue fade-out as scrolling begins. */
  cueOpacity: number;
  /** Dominant artifact flat plane transform (zero perspective tilt/distortion). */
  artifact: ScrollLayerState;
  /** Soft static studio luminance backing opacity in [0, 1]. */
  haloOpacity: number;
  /** Coordinated staggered editorial info reveals. */
  title: ScrollRevealState;
  issuer: ScrollRevealState;
  metadata: ScrollRevealState;
  action: ScrollRevealState;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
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

function rangeProgress(progress: number, start: number, end: number): number {
  return smoothstep(start, end, progress);
}

/**
 * Computes normalized sticky runway progress in [0, 1] from a section's bounding rect.
 * When `leadInPx` is provided (e.g. for the opening stage beneath the hero), progress
 * begins advancing immediately as the artifact enters the viewport instead of waiting
 * for the sticky container to hit y=0.
 */
export function computeStickyRunwayProgress(
  sectionTopPx: number,
  sectionHeightPx: number,
  viewportHeightPx: number,
  leadInPx = 0
): number {
  const safeLead = Math.max(0, leadInPx);
  const travel = Math.max(1, sectionHeightPx - viewportHeightPx + safeLead);
  return clamp01((safeLead - sectionTopPx) / travel);
}

/**
 * Classifies the active storytelling phase from normalized scroll progress.
 */
export function resolveScrollStoryPhase(progress: number): ScrollStoryPhase {
  const p = clamp01(progress);
  if (p < 0.26) return 'entering';
  if (p < 0.54) return 'settling';
  if (p < 0.82) return 'focused';
  return 'releasing';
}

/**
 * Evaluates the full coordinated scroll-linked frame for an artifact stage.
 * Guarantees crisp flat scale=1, opacity=1, y=0 throughout the focused reading phase.
 */
export function evaluateLeadershipScrollStory(
  rawProgress: number,
  options: { isMobile?: boolean; reducedMotion?: boolean } = {}
): LeadershipScrollStoryFrame {
  const isMobile = Boolean(options.isMobile);
  const reducedMotion = Boolean(options.reducedMotion);

  if (reducedMotion) {
    return {
      progress: 1,
      phase: 'focused',
      hairlineScaleX: 1,
      hero: { opacity: 1, translateYPx: 0, scale: 1 },
      cueOpacity: 0,
      artifact: { opacity: 1, translateYPx: 0, scale: 1 },
      haloOpacity: 1,
      title: { opacity: 1, translateYPx: 0 },
      issuer: { opacity: 1, translateYPx: 0 },
      metadata: { opacity: 1, translateYPx: 0 },
      action: { opacity: 1, translateYPx: 0 },
    };
  }

  const p = clamp01(rawProgress);
  const phase = resolveScrollStoryPhase(p);

  // Opening hero subtly softens as the artifact takes focus
  const heroRecede = rangeProgress(p, 0, 0.28);
  const hero: ScrollLayerState = {
    opacity: Number(lerp(1, isMobile ? 0.45 : 0.26, heroRecede).toFixed(4)),
    translateYPx: normalizeZero(Number(lerp(0, isMobile ? -12 : -22, heroRecede).toFixed(2))),
    scale: Number(lerp(1, isMobile ? 0.99 : 0.982, heroRecede).toFixed(4)),
  };

  // Opening scroll cue fades quietly away once visitor begins scrolling
  const cueOpacity = Number((1 - rangeProgress(p, 0, 0.12)).toFixed(4));

  // Artifact enter (0 -> 0.30) and gentle release (0.82 -> 1.0)
  const enterT = rangeProgress(p, 0, 0.3);
  const releaseT = rangeProgress(p, 0.82, 1.0);

  const startY = isMobile ? 22 : 46;
  const exitY = isMobile ? -8 : -16;
  const startScale = isMobile ? 0.94 : 0.89;
  const exitScale = isMobile ? 0.992 : 0.986;

  const artifactOpacity =
    p < 0.82 ? lerp(0.32, 1, enterT) : lerp(1, isMobile ? 0.92 : 0.84, releaseT);
  const artifactY =
    p < 0.82 ? lerp(startY, 0, enterT) : lerp(0, exitY, releaseT);
  const artifactScale =
    p < 0.82 ? lerp(startScale, 1, enterT) : lerp(1, exitScale, releaseT);

  const artifact: ScrollLayerState = {
    opacity: Number(artifactOpacity.toFixed(4)),
    translateYPx: normalizeZero(Number(artifactY.toFixed(2))),
    scale: Number(artifactScale.toFixed(4)),
  };

  const haloOpacity = Number(
    (p < 0.82 ? lerp(0.15, 1, enterT) : lerp(1, 0.72, releaseT)).toFixed(4)
  );

  // Coordinated staggered editorial info reveal (settles crisply before p=0.60)
  const buildReveal = (start: number, end: number, travelPx: number): ScrollRevealState => {
    const t = rangeProgress(p, start, end);
    const out = p >= 0.84 ? rangeProgress(p, 0.84, 1.0) : 0;
    return {
      opacity: Number(lerp(t, t * (isMobile ? 0.92 : 0.85), out).toFixed(4)),
      translateYPx: normalizeZero(
        Number((lerp(travelPx, 0, t) - (isMobile ? 4 : 8) * out).toFixed(2))
      ),
    };
  };

  return {
    progress: Number(p.toFixed(4)),
    phase,
    hairlineScaleX: Number(p.toFixed(4)),
    hero,
    cueOpacity,
    artifact,
    haloOpacity,
    title: buildReveal(0.22, 0.42, isMobile ? 12 : 18),
    issuer: buildReveal(0.28, 0.47, isMobile ? 10 : 14),
    metadata: buildReveal(0.35, 0.54, isMobile ? 8 : 12),
    action: buildReveal(0.42, 0.59, isMobile ? 6 : 10),
  };
}
