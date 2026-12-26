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
  const isDesktop = width >= 1024;
  const isLandscapePhone = width < 1024 && width > height && height < 600;
  const isTabletPortrait = width >= 640 && width < 1024 && !isLandscapePhone;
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
  const enterStart = isFirst ? 0.34 : -0.055;
  const enterEnd = isFirst ? 0.48 : 0.19;
  const exitStart = isLast ? 0.63 : 0.86;
  const exitEnd = isLast ? 0.78 : 1.05;

  const enterAlpha = isFirst && localT <= enterStart ? 0 : smootherstep(enterStart, enterEnd, localT);
  // For Principle 10, container-level blur + opacity drives the unified optical dissolve so
  // both shader and physical materials fade cohesively with zero double-fade curve distortion.
  const exitAlpha = isLast ? 0 : smootherstep(exitStart, exitEnd, localT);
  const opacity = clamp01(enterAlpha * (1 - exitAlpha));

  // Continuous choreography envelopes:
  // moveT: glides from dominant intro pose into spacious Phase B reading pose
  const moveT = isFirst
    ? easeInOutCubic(clamp01((localT - 0.46) / 0.22))
    : isLast
      ? easeInOutCubic(clamp01((localT - 0.09) / 0.18))
      : easeInOutCubic(clamp01((localT - 0.16) / 0.28));
  // exitT: subtle poised drift outward during Phase C handoff (Stage 02 recession on Warisan: 0.63->0.78)
  const exitDriftT = isLast
    ? easeInOutCubic(clamp01((localT - 0.63) / 0.15))
    : easeInOutCubic(clamp01((localT - 0.84) / 0.2));
  // arrivalT: gentle settle during 3D entrance
  const arrivalT = easeOutCubic(clamp01((localT - enterStart) / (enterEnd - enterStart)));

  let centerXFrac: number;
  let centerYFrac: number;
  let scaleMul: number;
  let stageWidthFrac: number;
  let stageHeightFrac: number;

  if (profile.isDesktop) {
    // Alternating desktop editorial composition matching each principle's approved alignment
    const sideSign = isTextLeft ? 1 : -1;
    const baseSideX = isSemesta ? (isTextLeft ? 0.7 : 0.3) : isTextLeft ? 0.72 : 0.28;
    const enterX = baseSideX + sideSign * 0.07;
    const readX = baseSideX + sideSign * 0.02;
    const exitX = isLast ? readX - sideSign * 0.018 : baseSideX - sideSign * 0.06;

    centerXFrac = lerp(enterX, baseSideX, arrivalT);
    centerXFrac = lerp(centerXFrac, readX, moveT);
    centerXFrac = lerp(centerXFrac, exitX, exitDriftT);

    const enterY = 0.56;
    const focusY = isSemesta ? 0.49 : 0.5;
    const readY = isSemesta ? 0.47 : 0.48;
    const exitY = isLast ? readY - 0.028 : 0.41;

    centerYFrac = lerp(enterY, focusY, arrivalT);
    centerYFrac = lerp(centerYFrac, readY, moveT);
    centerYFrac = lerp(centerYFrac, exitY, exitDriftT);

    stageWidthFrac = isSemesta ? 0.5 : 0.42;
    stageHeightFrac = isSemesta ? 0.5 : 0.52;

    scaleMul = lerp(0.86, 1.06, arrivalT);
    scaleMul = lerp(scaleMul, isSemesta ? 0.96 : 0.98, moveT);
    scaleMul = lerp(scaleMul, isLast ? 0.9 : 0.84, exitDriftT);
  } else if (profile.isLandscapePhone) {
    // Short landscape phone: clean 2-column side-by-side split
    const sideSign = isTextLeft ? 1 : -1;
    const baseX = isTextLeft ? 0.74 : 0.26;
    const readX = baseX + sideSign * 0.02;
    centerXFrac = lerp(baseX + sideSign * 0.05, baseX, arrivalT);
    centerXFrac = lerp(centerXFrac, readX, moveT);
    centerXFrac = lerp(centerXFrac, isLast ? readX - sideSign * 0.015 : baseX - sideSign * 0.04, exitDriftT);

    centerYFrac = lerp(0.55, 0.49, arrivalT);
    centerYFrac = lerp(centerYFrac, 0.47, moveT);
    centerYFrac = lerp(centerYFrac, isLast ? 0.445 : 0.4, exitDriftT);

    stageWidthFrac = 0.42;
    stageHeightFrac = 0.62;

    scaleMul = lerp(0.88, 1.0, arrivalT);
    scaleMul = lerp(scaleMul, 0.92, moveT);
    scaleMul = lerp(scaleMul, isLast ? 0.85 : 0.82, exitDriftT);
  } else if (profile.isTabletPortrait) {
    // Tablet portrait: generous vertical composition where sculpture glides above the full reflection
    centerXFrac = 0.5;
    const introY = 0.56;
    const readY = isSemesta ? 0.36 : 0.37;
    centerYFrac = lerp(introY + 0.05, introY, arrivalT);
    centerYFrac = lerp(centerYFrac, readY, moveT);
    centerYFrac = lerp(centerYFrac, readY - (isLast ? 0.032 : 0.07), exitDriftT);

    stageWidthFrac = isSemesta ? 0.78 : 0.54;
    stageHeightFrac = isSemesta ? 0.36 : 0.38;

    scaleMul = lerp(0.88, 1.06, arrivalT);
    scaleMul = lerp(scaleMul, isSemesta ? 0.84 : 0.82, moveT);
    scaleMul = lerp(scaleMul, isLast ? 0.75 : 0.74, exitDriftT);
  } else {
    // Smartphone portrait: dominant focal entrance that gracefully lifts & scales down
    // so the complete Reflection below stays spacious and 100% unobstructed
    centerXFrac = 0.5;
    const introY = 0.54;
    const readY = isSemesta ? 0.325 : 0.335;
    centerYFrac = lerp(introY + 0.06, introY, arrivalT);
    centerYFrac = lerp(centerYFrac, readY, moveT);
    centerYFrac = lerp(centerYFrac, readY - (isLast ? 0.03 : 0.06), exitDriftT);

    stageWidthFrac = isSemesta ? 0.9 : 0.68;
    stageHeightFrac = isSemesta ? 0.3 : 0.32;

    scaleMul = lerp(0.86, 1.04, arrivalT);
    scaleMul = lerp(scaleMul, isSemesta ? 0.78 : 0.74, moveT);
    scaleMul = lerp(scaleMul, isLast ? 0.68 : 0.68, exitDriftT);
  }

  // Sculptural scroll-driven rotation offsets (Philosophy3DScene preserves lockAxis on p01)
  const dir = index % 2 === 0 ? 1 : -1;
  const rotOffsetX = lerp(-0.18, 0.06, moveT) + exitDriftT * (isLast ? -0.06 : -0.14);
  const rotOffsetY = lerp(-0.42 * dir, 0.38 * dir, clamp01(localT)) + exitDriftT * (isLast ? 0.14 : 0.32) * dir;
  const rotOffsetZ = lerp(-0.08 * dir, 0.06 * dir, moveT);

  // Subtle depth breathing along Z for genuine cinematic parallax
  const zOffset = lerp(-1.15, 0.12, arrivalT) + moveT * -0.22 + exitDriftT * (isLast ? -0.65 : -1.15);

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
