import type { LanguageCode, PrincipleEntry, SculptureKey } from '../data/philosophy';

export type PrincipleSculptureKey = Exclude<SculptureKey, 'hero'>;

export interface PrincipleSculptureCue {
  opacity: number;
  centerXFrac: number;
  centerYFrac: number;
  scaleMul: number;
  rotOffsetX: number;
  rotOffsetY: number;
  rotOffsetZ: number;
  zOffset: number;
  stageWidthFrac: number;
  stageHeightFrac: number;
}

export interface PrinciplesTimelineState {
  active: boolean;
  activeIndex: number;
  progress: number;
  /** Scroll-linked [0..1] optical blur-and-fade progress during Principle 10's closing transition */
  closingExit?: number;
  cues: Partial<Record<PrincipleSculptureKey, PrincipleSculptureCue>>;
}

export interface PrincipleTimelineSegment {
  principle: PrincipleEntry;
  index: number;
  weight: number;
  start: number;
  end: number;
  span: number;
  /** Progress inside the global timeline where the principle sits in crisp readable hold */
  readProgress: number;
}

export interface LayoutProfile {
  isDesktop: boolean;
  isLandscapePhone: boolean;
  isTabletPortrait: boolean;
  width: number;
  height: number;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeOutCubic(t: number): number {
  const inv = 1 - clamp01(t);
  return 1 - inv * inv * inv;
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function getLayoutProfile(width: number, height: number): LayoutProfile {
  const isDesktop = width > 1024;
  const isLandscapePhone = width <= 1024 && width > height && height < 600;
  const isTabletPortrait = width >= 768 && width <= 1024 && !isLandscapePhone;
  return {
    isDesktop,
    isLandscapePhone,
    isTabletPortrait,
    width,
    height,
  };
}

/**
 * Allocates proportional timeline weight per principle based on actual reflection length
 * so longer paragraphs breathe naturally without rushing or dragging.
 */
export function buildPrincipleTimelineSegments(
  principles: PrincipleEntry[],
  language: LanguageCode
): PrincipleTimelineSegment[] {
  const weights = principles.map((principle, idx) => {
    const text = (principle.reflection[language] ?? []).join(' ');
    const charWeight = text.length / 560;
    // Extra breathing room strictly for Principle 01's sequential entrance and Principle 10's top-to-bottom closing dissolve
    const firstSequenceBonus = idx === 0 ? 0.65 : 0;
    const finalSequenceBonus = idx === principles.length - 1 ? 0.68 : 0;
    return clamp(1.0 + charWeight * 0.85 + firstSequenceBonus + finalSequenceBonus, 1.45, 2.75);
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0) || 1;
  let cursor = 0;

  return principles.map((principle, index) => {
    const weight = weights[index];
    const start = cursor / totalWeight;
    cursor += weight;
    const end = cursor / totalWeight;
    const span = end - start;
    // Land cleanly on the crisp readable hold beat after the full L→R reflection wipe completes
    const readLocal = index === 0 ? 0.84 : index === principles.length - 1 ? 0.46 : 0.8;
    return {
      principle,
      index,
      weight,
      start,
      end,
      span,
      readProgress: start + span * readLocal,
    };
  });
}

/**
 * Computes total scroll track height (in px) calibrated proportionally to total weighted units
 * and viewport height. Never too fast, never exhausting.
 */
export function computeTimelineScrollDistancePx(
  segments: PrincipleTimelineSegment[],
  viewportHeight: number
): number {
  const totalWeight = segments.reduce((sum, s) => sum + s.weight, 0);
  const unitPx = clamp(viewportHeight * 0.92, 620, 900);
  return Math.round(totalWeight * unitPx);
}

/**
 * Computes deterministic, smoothly reversible 3D sculpture choreography cue for one principle
 * given its normalized local timeline progress `t` (allowed outside [0, 1] during cross-handoffs).
 */
export function computePrincipleSculptureCue(
  principle: PrincipleEntry,
  index: number,
  total: number,
  localT: number,
  profile: LayoutProfile
): PrincipleSculptureCue {
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const isSemesta = principle.sculptureKey === 'p01';
  const isTextLeft = principle.desktopAlign === 'text-left';

  // Strictly delay Principle 01's 3D visual until after:
  // 01 reveal -> Semesta reveal -> Subtitle reveal -> Typography Hold (localT 0.00 -> 0.34).
  // Principles 02–10 share a symmetric centered cross-dissolve overlap (-0.14..0.18 / 0.82..1.14)
  // so both forward and reverse scrolling cross smoothly at ~0.38 / 0.38 with zero black flash.
  const enterStart = isFirst ? 0.34 : -0.14;
  const enterEnd = isFirst ? 0.52 : 0.18;
  const exitStart = isLast ? 0.63 : 0.82;
  const exitEnd = isLast ? 0.78 : 1.14;

  const enterAlpha = isFirst && localT <= enterStart ? 0 : smootherstep(enterStart, enterEnd, localT);
  // For Principle 10, container-level blur + opacity drives the unified optical dissolve so
  // opacity stays synchronized cleanly while depth scale still recedes gracefully.
  const exitAlpha = isLast ? 0 : smootherstep(exitStart, exitEnd, localT);
  const exitDepthAlpha = smootherstep(exitStart, exitEnd, localT);
  const opacity = clamp01(enterAlpha * (1 - exitAlpha));

  // Monotonic Center-Depth Emergence presence: 0 -> 1 on reveal, 1 -> 0 on exit (zero overshoot).
  const depthPresence = clamp01(enterAlpha * (1 - exitDepthAlpha));

  // Subtle calm progress curve strictly for ambient scroll-linked tilt during reading
  const moveT = isFirst
    ? easeInOutCubic(clamp01((localT - 0.40) / 0.48))
    : isLast
      ? easeInOutCubic(clamp01((localT - 0.08) / 0.32))
      : easeInOutCubic(clamp01((localT - 0.14) / 0.56));

  let centerXFrac: number;
  let centerYFrac: number;
  let settledScale: number;
  let stageWidthFrac: number;
  let stageHeightFrac: number;

  if (profile.isDesktop) {
    // Clean 2-column split inside max-w-7xl px-20:
    // left typography column, right 3D stage column (height: 560px / 62vh).
    const containerW = Math.min(profile.width, 1280);
    const innerLeft = (profile.width - containerW) * 0.5 + 80;
    const innerW = Math.max(containerW - 160, 480);
    const rightColCenterPx = innerLeft + innerW * 0.74;
    const rightColWidthPx = innerW * 0.5;
    const desktopStageH = Math.max(560, profile.height * 0.62);
    centerXFrac = rightColCenterPx / Math.max(profile.width, 1);
    centerYFrac = 0.5;
    stageWidthFrac = clamp(rightColWidthPx / Math.max(profile.width, 1), 0.28, 0.48);
    stageHeightFrac = clamp(desktopStageH / Math.max(profile.height, 1), 0.54, 0.78);
    settledScale = 1.0;
  } else if (profile.isLandscapePhone) {
    centerXFrac = 0.73;
    centerYFrac = 0.5;
    stageWidthFrac = 0.44;
    stageHeightFrac = 0.68;
    settledScale = 1.0;
  } else if (profile.isTabletPortrait) {
    // Tablet (768px - 1024px): bounded 340px..420px stage zone
    const tabletStageH = clamp(profile.height * 0.38, 340, 420);
    centerXFrac = 0.5;
    centerYFrac = 0.42;
    stageWidthFrac = 0.88;
    stageHeightFrac = clamp(tabletStageH / Math.max(profile.height, 1), 0.32, 0.44);
    settledScale = 1.0;
  } else {
    // Mobile (< 768px): bounded 230px..300px stage zone
    const mobileStageH = clamp(profile.height * 0.33, 230, 300);
    centerXFrac = 0.5;
    centerYFrac = 0.42;
    stageWidthFrac = 0.9;
    stageHeightFrac = clamp(mobileStageH / Math.max(profile.height, 1), 0.28, 0.38);
    settledScale = 1.0;
  }

  // Exact Center-Depth Emergence scale: 0.60x -> 1.00x -> 0.60x (zero overshoot)
  const scaleMul = settledScale * lerp(0.6, 1.0, depthPresence);

  // Subtle scroll-linked rotation & gyroscopic viewpoint shift offsets
  const dir = index % 2 === 0 ? 1 : -1;
  const rotOffsetX = isSemesta ? lerp(-0.12, 0.12, moveT) : lerp(-0.1, 0.08, moveT);
  const rotOffsetY = isSemesta
    ? lerp(-0.32, 0.32, moveT)
    : lerp(-0.28 * dir, 0.28 * dir, clamp01(localT));
  const rotOffsetZ = isSemesta ? lerp(-0.075, 0.075, moveT) : lerp(-0.07 * dir, 0.07 * dir, moveT);

  // Smooth Z-axis depth emergence synchronized directly with opacity and scale
  const zOffset = lerp(-1.75, 0.0, depthPresence);

  return {
    opacity,
    centerXFrac,
    centerYFrac,
    scaleMul,
    rotOffsetX,
    rotOffsetY,
    rotOffsetZ,
    zOffset,
    stageWidthFrac,
    stageHeightFrac,
  };
}
