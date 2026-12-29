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

export interface PrincipleCameraCue {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  lookOffsetX: number;
  lookOffsetY: number;
  rollZ: number;
}

export interface PrincipleTextPlaneCue {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  scale: number;
  blur: number;
  opacity: number;
}

export interface WorldCameraPose {
  posX: number;
  posY: number;
  posZ: number;
  lookX: number;
  lookY: number;
  lookZ: number;
  rollZ: number;
  /** True when camera is flying between stations or approaching a focal position */
  inTransit: boolean;
  /** Strict single-focal object isolation index [0..9], or null during dark clearance gap */
  activeIndex: number | null;
  /** True strictly during Phase A+B Directional Zoom-In Arrival (zero lag camera & travel rotation) */
  inEntrance: boolean;
  /** True strictly during the existing preserved comet-like exit flight */
  inExit: boolean;
  /** True during the brief dark clearance gap between outgoing comet exit and incoming arrival */
  inSwitchGap: boolean;
  /** Directional entrance world-space offset relative to station reading position (strictly 0 at hold & exit) */
  objOffsetX: number;
  objOffsetY: number;
  objOffsetZ: number;
  /** Directional entrance travel rotation delta (rad) easing smoothly to 0 at focal center */
  objRotX: number;
  objRotY: number;
  objRotZ: number;
}

export interface PrinciplesTimelineState {
  active: boolean;
  activeIndex: number;
  progress: number;
  /** Enables true continuous fixed-world-space 3D scene graph and camera fly-through */
  worldMode?: boolean;
  /** Scroll-linked [0..1] optical blur-and-fade progress during Principle 10's closing transition */
  closingExit?: number;
  /** Deterministic spatial camera offset synced with the active principle scene (legacy/fallback) */
  camera?: PrincipleCameraCue;
  /** True world-space camera position, lookAt target, and bank angle */
  cameraPose?: WorldCameraPose;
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
    // Land cleanly inside the razor-sharp Reading Checkpoint after focal arrival AND Phase D reveal
    const readLocal = index === 0 ? 0.6 : index === principles.length - 1 ? 0.46 : 0.55;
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
 * Strict non-overlapping Sequential Cinematic Depth Handoff timing windows (localT in [0, 1]).
 * Across every boundary i -> i+1:
 *  - Phase A (Object Exit):       i: [0.860, 0.985] (span 0.125 ≈ 43.1% of transition)
 *  - Phase B (Central Handoff):   i: (0.985, 1.000] + i+1: [0.000, 0.025) (span 0.040 ≈ 13.8%)
 *  - Phase C (Object Emergence):  i+1: [0.025, 0.150] (span 0.125 ≈ 43.1% of transition)
 */
export const HANDOFF_TIMING = {
  firstEnterStart: 0.34,
  firstEnterEnd: 0.5,
  enterStart: 0.025,
  enterEnd: 0.15,
  exitStart: 0.86,
  exitEnd: 0.985,
  lastExitStart: 0.63,
  lastExitEnd: 0.78,
  minDepthScale: 0.88,
  maxDepthRecessZ: -0.85,
} as const;

export interface PrincipleSpatialWaypoint {
  /** Sculpture arrival offset from settled anchor (normalized viewport fractions & world Z) */
  sculptArriveX: number;
  sculptArriveY: number;
  sculptArriveZ: number;
  sculptArriveRotX: number;
  sculptArriveRotY: number;
  sculptArriveRotZ: number;
  /** Sculpture departure offset from settled anchor (normalized viewport fractions & world Z) */
  sculptDepartX: number;
  sculptDepartY: number;
  sculptDepartZ: number;
  sculptDepartRotX: number;
  sculptDepartRotY: number;
  sculptDepartRotZ: number;
  /** Subtle camera arrival & departure offsets (world units / radians) */
  camArriveX: number;
  camArriveY: number;
  camArriveZ: number;
  camArriveRoll: number;
  camDepartX: number;
  camDepartY: number;
  camDepartZ: number;
  camDepartRoll: number;
  /** Floating editorial typography plane arrival & departure offsets (px / deg) */
  textArriveX: number;
  textArriveY: number;
  textArriveZ: number;
  textArriveRotX: number;
  textArriveRotY: number;
  textDepartX: number;
  textDepartY: number;
  textDepartZ: number;
  textDepartRotX: number;
  textDepartRotY: number;
}

/**
 * Deterministic spatial editorial blueprint for all 10 principles.
 * Combines horizontal, diagonal, axial depth, vertical gravity, and gentle orbital
 * arcs so the journey feels like traversing one living 3D space rather than a slideshow.
 */
export const PRINCIPLE_SPATIAL_WAYPOINTS: readonly PrincipleSpatialWaypoint[] = [
  // 01 Semesta — deep central emergence -> upper-left exhale
  {
    sculptArriveX: 0.0,
    sculptArriveY: 0.022,
    sculptArriveZ: -1.45,
    sculptArriveRotX: -0.07,
    sculptArriveRotY: -0.18,
    sculptArriveRotZ: -0.03,
    sculptDepartX: -0.042,
    sculptDepartY: -0.024,
    sculptDepartZ: -1.05,
    sculptDepartRotX: 0.05,
    sculptDepartRotY: 0.16,
    sculptDepartRotZ: 0.035,
    camArriveX: 0.0,
    camArriveY: 0.1,
    camArriveZ: 0.52,
    camArriveRoll: -0.008,
    camDepartX: -0.16,
    camDepartY: 0.1,
    camDepartZ: -0.28,
    camDepartRoll: 0.006,
    textArriveX: 0,
    textArriveY: 18,
    textArriveZ: -26,
    textArriveRotX: 3.6,
    textArriveRotY: 0,
    textDepartX: -14,
    textDepartY: -16,
    textDepartZ: -18,
    textDepartRotX: -1.8,
    textDepartRotY: -2.4,
  },
  // 02 Kehidupan — right diagonal sweep -> lower-left drift
  {
    sculptArriveX: 0.068,
    sculptArriveY: 0.032,
    sculptArriveZ: -1.12,
    sculptArriveRotX: 0.06,
    sculptArriveRotY: 0.22,
    sculptArriveRotZ: 0.045,
    sculptDepartX: -0.056,
    sculptDepartY: -0.028,
    sculptDepartZ: -0.96,
    sculptDepartRotX: -0.06,
    sculptDepartRotY: -0.2,
    sculptDepartRotZ: -0.04,
    camArriveX: 0.26,
    camArriveY: -0.06,
    camArriveZ: 0.24,
    camArriveRoll: 0.01,
    camDepartX: -0.22,
    camDepartY: -0.08,
    camDepartZ: -0.2,
    camDepartRoll: -0.009,
    textArriveX: -26,
    textArriveY: 12,
    textArriveZ: -22,
    textArriveRotX: 1.5,
    textArriveRotY: 3.8,
    textDepartX: 16,
    textDepartY: -14,
    textDepartZ: -16,
    textDepartRotX: -1.2,
    textDepartRotY: -2.6,
  },
  // 03 Kefanaan — upper-right descent -> deep downward drift
  {
    sculptArriveX: 0.05,
    sculptArriveY: -0.05,
    sculptArriveZ: -1.32,
    sculptArriveRotX: -0.09,
    sculptArriveRotY: -0.18,
    sculptArriveRotZ: 0.03,
    sculptDepartX: 0.018,
    sculptDepartY: 0.042,
    sculptDepartZ: -1.22,
    sculptDepartRotX: 0.08,
    sculptDepartRotY: 0.14,
    sculptDepartRotZ: -0.035,
    camArriveX: 0.1,
    camArriveY: 0.22,
    camArriveZ: 0.34,
    camArriveRoll: -0.007,
    camDepartX: 0.06,
    camDepartY: -0.18,
    camDepartZ: -0.26,
    camDepartRoll: 0.007,
    textArriveX: -18,
    textArriveY: -14,
    textArriveZ: -28,
    textArriveRotX: -3.2,
    textArriveRotY: 1.8,
    textDepartX: 0,
    textDepartY: 16,
    textDepartZ: -20,
    textDepartRotX: 2.4,
    textDepartRotY: 0,
  },
  // 04 Harapan — rising left arc -> forward-right lift
  {
    sculptArriveX: -0.062,
    sculptArriveY: 0.05,
    sculptArriveZ: -1.22,
    sculptArriveRotX: 0.08,
    sculptArriveRotY: -0.24,
    sculptArriveRotZ: -0.045,
    sculptDepartX: 0.055,
    sculptDepartY: -0.038,
    sculptDepartZ: -0.92,
    sculptDepartRotX: -0.07,
    sculptDepartRotY: 0.2,
    sculptDepartRotZ: 0.04,
    camArriveX: -0.24,
    camArriveY: -0.18,
    camArriveZ: 0.28,
    camArriveRoll: -0.011,
    camDepartX: 0.2,
    camDepartY: 0.16,
    camDepartZ: -0.24,
    camDepartRoll: 0.01,
    textArriveX: -22,
    textArriveY: 20,
    textArriveZ: -24,
    textArriveRotX: 3.4,
    textArriveRotY: 2.2,
    textDepartX: 18,
    textDepartY: -14,
    textDepartZ: -16,
    textDepartRotX: -1.6,
    textDepartRotY: -2.5,
  },
  // 05 Keteguhan — horizontal right anchor -> calm axial recede
  {
    sculptArriveX: 0.078,
    sculptArriveY: 0.0,
    sculptArriveZ: -1.08,
    sculptArriveRotX: 0.02,
    sculptArriveRotY: 0.2,
    sculptArriveRotZ: 0.02,
    sculptDepartX: 0.0,
    sculptDepartY: -0.016,
    sculptDepartZ: -1.3,
    sculptDepartRotX: -0.03,
    sculptDepartRotY: -0.12,
    sculptDepartRotZ: -0.02,
    camArriveX: 0.18,
    camArriveY: 0.0,
    camArriveZ: 0.48,
    camArriveRoll: 0.004,
    camDepartX: 0.0,
    camDepartY: 0.04,
    camDepartZ: -0.32,
    camDepartRoll: -0.004,
    textArriveX: -28,
    textArriveY: 6,
    textArriveZ: -20,
    textArriveRotX: 0.8,
    textArriveRotY: 3.4,
    textDepartX: 0,
    textDepartY: -10,
    textDepartZ: -22,
    textDepartRotX: 2.0,
    textDepartRotY: 0,
  },
  // 06 Manusia — left-front diagonal -> right orbital glide
  {
    sculptArriveX: -0.056,
    sculptArriveY: -0.036,
    sculptArriveZ: -1.16,
    sculptArriveRotX: -0.06,
    sculptArriveRotY: -0.2,
    sculptArriveRotZ: 0.04,
    sculptDepartX: 0.065,
    sculptDepartY: 0.024,
    sculptDepartZ: -1.04,
    sculptDepartRotX: 0.05,
    sculptDepartRotY: 0.22,
    sculptDepartRotZ: -0.038,
    camArriveX: -0.26,
    camArriveY: 0.14,
    camArriveZ: 0.22,
    camArriveRoll: 0.009,
    camDepartX: 0.22,
    camDepartY: -0.1,
    camDepartZ: -0.22,
    camDepartRoll: -0.009,
    textArriveX: 22,
    textArriveY: 14,
    textArriveZ: -24,
    textArriveRotX: 1.8,
    textArriveRotY: -3.6,
    textDepartX: -18,
    textDepartY: -12,
    textDepartZ: -16,
    textDepartRotX: -1.2,
    textDepartRotY: 2.6,
  },
  // 07 Tanggung Jawab — top-right gravity drop -> left-back settle
  {
    sculptArriveX: 0.038,
    sculptArriveY: -0.058,
    sculptArriveZ: -1.16,
    sculptArriveRotX: -0.08,
    sculptArriveRotY: 0.16,
    sculptArriveRotZ: -0.032,
    sculptDepartX: -0.05,
    sculptDepartY: 0.028,
    sculptDepartZ: -1.2,
    sculptDepartRotX: 0.07,
    sculptDepartRotY: -0.18,
    sculptDepartRotZ: 0.032,
    camArriveX: 0.08,
    camArriveY: -0.2,
    camArriveZ: 0.28,
    camArriveRoll: -0.006,
    camDepartX: -0.16,
    camDepartY: 0.14,
    camDepartZ: -0.24,
    camDepartRoll: 0.006,
    textArriveX: -12,
    textArriveY: -18,
    textArriveZ: -26,
    textArriveRotX: -3.4,
    textArriveRotY: 1.4,
    textDepartX: -16,
    textDepartY: 14,
    textDepartZ: -18,
    textDepartRotX: 2.0,
    textDepartRotY: 1.8,
  },
  // 08 Kebijaksanaan — deep serene orbit -> upper-right exhale
  {
    sculptArriveX: -0.048,
    sculptArriveY: 0.036,
    sculptArriveZ: -1.38,
    sculptArriveRotX: 0.05,
    sculptArriveRotY: -0.22,
    sculptArriveRotZ: -0.03,
    sculptDepartX: 0.056,
    sculptDepartY: -0.032,
    sculptDepartZ: -1.1,
    sculptDepartRotX: -0.05,
    sculptDepartRotY: 0.2,
    sculptDepartRotZ: 0.03,
    camArriveX: 0.2,
    camArriveY: 0.16,
    camArriveZ: 0.4,
    camArriveRoll: 0.008,
    camDepartX: -0.18,
    camDepartY: -0.14,
    camDepartZ: -0.26,
    camDepartRoll: -0.008,
    textArriveX: 20,
    textArriveY: 16,
    textArriveZ: -28,
    textArriveRotX: 2.2,
    textArriveRotY: -3.2,
    textDepartX: 0,
    textDepartY: -16,
    textDepartZ: -18,
    textDepartRotX: -2.0,
    textDepartRotY: 0,
  },
  // 09 Pemecahan Masalah — lower-right diagonal -> forward-left resolve
  {
    sculptArriveX: 0.072,
    sculptArriveY: 0.045,
    sculptArriveZ: -1.06,
    sculptArriveRotX: 0.07,
    sculptArriveRotY: 0.24,
    sculptArriveRotZ: 0.042,
    sculptDepartX: -0.048,
    sculptDepartY: -0.04,
    sculptDepartZ: -1.14,
    sculptDepartRotX: -0.06,
    sculptDepartRotY: -0.2,
    sculptDepartRotZ: -0.038,
    camArriveX: 0.24,
    camArriveY: -0.16,
    camArriveZ: 0.22,
    camArriveRoll: -0.01,
    camDepartX: -0.2,
    camDepartY: 0.14,
    camDepartZ: -0.22,
    camDepartRoll: 0.009,
    textArriveX: -24,
    textArriveY: 16,
    textArriveZ: -22,
    textArriveRotX: 2.0,
    textArriveRotY: 3.6,
    textDepartX: 20,
    textDepartY: -14,
    textDepartZ: -16,
    textDepartRotX: -1.4,
    textDepartRotY: -2.6,
  },
  // 10 Warisan — deep central ascent -> serene recede into OLED black
  {
    sculptArriveX: 0.0,
    sculptArriveY: 0.032,
    sculptArriveZ: -1.48,
    sculptArriveRotX: 0.06,
    sculptArriveRotY: -0.14,
    sculptArriveRotZ: 0.02,
    sculptDepartX: 0.0,
    sculptDepartY: -0.02,
    sculptDepartZ: -1.32,
    sculptDepartRotX: -0.05,
    sculptDepartRotY: 0.1,
    sculptDepartRotZ: -0.015,
    camArriveX: 0.0,
    camArriveY: -0.08,
    camArriveZ: 0.56,
    camArriveRoll: 0.0,
    camDepartX: 0.0,
    camDepartY: 0.1,
    camDepartZ: -0.42,
    camDepartRoll: 0.0,
    textArriveX: 0,
    textArriveY: 20,
    textArriveZ: -28,
    textArriveRotX: 3.8,
    textArriveRotY: 0,
    textDepartX: 0,
    textDepartY: -14,
    textDepartZ: -22,
    textDepartRotX: -2.0,
    textDepartRotY: 0,
  },
];

function getWaypoint(index: number): PrincipleSpatialWaypoint {
  const safeIdx = Math.max(0, Math.min(PRINCIPLE_SPATIAL_WAYPOINTS.length - 1, index));
  return PRINCIPLE_SPATIAL_WAYPOINTS[safeIdx];
}

function getResponsiveTravelFactor(profile: LayoutProfile): {
  sculptXY: number;
  cam: number;
  textXY: number;
  textTilt: number;
} {
  if (profile.isDesktop) {
    return { sculptXY: 1.0, cam: 1.0, textXY: 1.0, textTilt: 1.0 };
  }
  if (profile.isLandscapePhone) {
    return { sculptXY: 0.58, cam: 0.52, textXY: 0.52, textTilt: 0.55 };
  }
  if (profile.isTabletPortrait) {
    return { sculptXY: 0.62, cam: 0.64, textXY: 0.65, textTilt: 0.65 };
  }
  return { sculptXY: 0.36, cam: 0.38, textXY: 0.38, textTilt: 0.42 };
}

/**
 * Computes deterministic, smoothly reversible 3D sculpture choreography cue for one principle
 * given its normalized local timeline progress `t`. Guarantees mathematically zero overlap
 * between adjacent principles so at most ONE sculpture is ever visible on any frame,
 * and settles strictly at the canonical reading anchor (zOffset = 0, scaleMul = 1) during hold.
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
  const wp = getWaypoint(index);
  const scaleFactor = getResponsiveTravelFactor(profile);

  const enterStart = isFirst ? HANDOFF_TIMING.firstEnterStart : HANDOFF_TIMING.enterStart;
  const enterEnd = isFirst ? HANDOFF_TIMING.firstEnterEnd : HANDOFF_TIMING.enterEnd;
  const exitStart = isLast ? HANDOFF_TIMING.lastExitStart : HANDOFF_TIMING.exitStart;
  const exitEnd = isLast ? HANDOFF_TIMING.lastExitEnd : HANDOFF_TIMING.exitEnd;

  // Hard zero outside [enterStart, exitEnd] so Phase B central handoff is always strictly opacity 0
  let opacity = 0;
  let depthPresence = 0;
  let enterAlpha = 0;
  let exitAlpha = 0;
  if (localT > enterStart && localT < exitEnd) {
    enterAlpha = smootherstep(enterStart, enterEnd, localT);
    exitAlpha = smootherstep(exitStart, exitEnd, localT);
    // Principle 10 keeps container-level optical dissolve sync while depth scale still recedes cleanly
    const opacityExit = isLast ? 0 : exitAlpha;
    opacity = clamp01(enterAlpha * (1 - opacityExit));
    depthPresence = clamp01(enterAlpha * (1 - exitAlpha));
  } else if (localT >= exitEnd) {
    enterAlpha = 1;
    exitAlpha = 1;
  }

  // Arrival displacement settles smoothly to 0 by enterEnd; departure starts cleanly at exitStart.
  const arriveInv = 1 - enterAlpha;
  const depart = exitAlpha;

  // Subtle calm progress curve strictly for ambient scroll-linked tilt during hold/reading;
  // saturates smoothly to 0 derivative before exit completes so rotation decelerates with zero snap.
  const moveT = isFirst
    ? smootherstep(0.4, 0.86, localT)
    : isLast
      ? smootherstep(0.06, 0.48, localT)
      : smootherstep(0.08, 0.86, localT);

  let baseCenterXFrac: number;
  let baseCenterYFrac: number;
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
    baseCenterXFrac = rightColCenterPx / Math.max(profile.width, 1);
    baseCenterYFrac = 0.5;
    stageWidthFrac = clamp(rightColWidthPx / Math.max(profile.width, 1), 0.28, 0.48);
    stageHeightFrac = clamp(desktopStageH / Math.max(profile.height, 1), 0.54, 0.78);
    settledScale = 1.0;
  } else if (profile.isLandscapePhone) {
    baseCenterXFrac = 0.73;
    baseCenterYFrac = 0.5;
    stageWidthFrac = 0.44;
    stageHeightFrac = 0.68;
    settledScale = 1.0;
  } else if (profile.isTabletPortrait) {
    // Tablet (768px - 1024px): bounded 340px..420px stage zone
    const tabletStageH = clamp(profile.height * 0.38, 340, 420);
    baseCenterXFrac = 0.5;
    baseCenterYFrac = 0.42;
    stageWidthFrac = 0.88;
    stageHeightFrac = clamp(tabletStageH / Math.max(profile.height, 1), 0.32, 0.44);
    settledScale = 1.0;
  } else {
    // Mobile (< 768px): bounded 230px..300px stage zone
    const mobileStageH = clamp(profile.height * 0.33, 230, 300);
    baseCenterXFrac = 0.5;
    baseCenterYFrac = 0.42;
    stageWidthFrac = 0.9;
    stageHeightFrac = clamp(mobileStageH / Math.max(profile.height, 1), 0.28, 0.38);
    settledScale = 1.0;
  }

  // Unique spatial arrival/departure translation that settles to EXACT 0 during Reading State
  const offsetX = (wp.sculptArriveX * arriveInv + wp.sculptDepartX * depart) * scaleFactor.sculptXY;
  const offsetY = (wp.sculptArriveY * arriveInv + wp.sculptDepartY * depart) * scaleFactor.sculptXY;
  const centerXFrac = baseCenterXFrac + offsetX;
  const centerYFrac = baseCenterYFrac + offsetY;

  // Sequential Depth Handoff scale: 0.88x -> 1.00x -> 0.88x (restrained, zero overshoot)
  const scaleMul = settledScale * lerp(HANDOFF_TIMING.minDepthScale, 1.0, depthPresence);

  // Subtle deterministic scroll-linked rotation & viewpoint shift + unique waypoint arrival/departure angles
  const dir = index % 2 === 0 ? 1 : -1;
  const baseRotX = isSemesta ? lerp(-0.1, 0.1, moveT) : lerp(-0.08, 0.08, moveT);
  const baseRotY = isSemesta
    ? lerp(-0.26, 0.26, moveT)
    : lerp(-0.24 * dir, 0.24 * dir, moveT);
  const baseRotZ = isSemesta ? lerp(-0.06, 0.06, moveT) : lerp(-0.055 * dir, 0.055 * dir, moveT);

  const rotOffsetX = baseRotX + wp.sculptArriveRotX * arriveInv + wp.sculptDepartRotX * depart;
  const rotOffsetY = baseRotY + wp.sculptArriveRotY * arriveInv + wp.sculptDepartRotY * depart;
  const rotOffsetZ = baseRotZ + wp.sculptArriveRotZ * arriveInv + wp.sculptDepartRotZ * depart;

  // Z-axis depth trajectory: enters from waypoint depth -> strictly 0 at Reading -> departs into depth
  const arriveZ = lerp(wp.sculptArriveZ, HANDOFF_TIMING.maxDepthRecessZ, 0.25);
  const departZ = lerp(wp.sculptDepartZ, HANDOFF_TIMING.maxDepthRecessZ, 0.25);
  const zOffset =
    depthPresence >= 0.9999
      ? 0
      : arriveZ * arriveInv + departZ * depart;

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

/**
 * Deterministic spatial camera trajectory for the active principle scene.
 * Glides gently from each principle's arrival vantage to neutral (0,0,0) during Reading,
 * then drifts out along the scene's departure vector. Zero dizziness, zero clipping.
 */
export function computePrincipleCameraCue(
  index: number,
  total: number,
  localT: number,
  profile: LayoutProfile
): PrincipleCameraCue {
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const wp = getWaypoint(index);
  const scaleFactor = getResponsiveTravelFactor(profile);

  const enterStart = isFirst ? 0.0 : 0.0;
  const enterEnd = isFirst ? 0.46 : 0.22;
  const exitStart = isLast ? 0.62 : 0.84;
  const exitEnd = isLast ? 0.92 : 1.0;

  const arriveInv = 1 - smootherstep(enterStart, enterEnd, localT);
  const depart = smootherstep(exitStart, exitEnd, localT);

  const offsetX = (wp.camArriveX * arriveInv + wp.camDepartX * depart) * scaleFactor.cam || 0;
  const offsetY = (wp.camArriveY * arriveInv + wp.camDepartY * depart) * scaleFactor.cam || 0;
  const offsetZ = (wp.camArriveZ * arriveInv + wp.camDepartZ * depart) * scaleFactor.cam || 0;
  const rollZ = (wp.camArriveRoll * arriveInv + wp.camDepartRoll * depart) * scaleFactor.cam || 0;

  return {
    offsetX,
    offsetY,
    offsetZ,
    lookOffsetX: -offsetX * 0.22 || 0,
    lookOffsetY: -offsetY * 0.22 || 0,
    rollZ,
  };
}

/**
 * Floating editorial typography plane transform cue for each principle scene.
 * Strictly guarantees Reading State stability: (0, 0, 0) offset, 0° tilt, scale 1, blur 0, opacity 1.
 */
export function computePrincipleTextPlaneCue(
  index: number,
  total: number,
  localT: number,
  profile: LayoutProfile
): PrincipleTextPlaneCue {
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const wp = getWaypoint(index);
  const scaleFactor = getResponsiveTravelFactor(profile);

  const enterStart = isFirst ? 0.01 : 0.01;
  const enterEnd = isFirst ? 0.24 : 0.2;
  const exitStart = isLast ? 1.1 : 0.865;
  const exitEnd = isLast ? 1.2 : 0.985;

  const enterT = smootherstep(enterStart, enterEnd, localT);
  const exitT = isLast ? 0 : smootherstep(exitStart, exitEnd, localT);
  const arriveInv = 1 - enterT;

  const x = (wp.textArriveX * arriveInv + wp.textDepartX * exitT) * scaleFactor.textXY || 0;
  const y = (wp.textArriveY * arriveInv + wp.textDepartY * exitT) * scaleFactor.textXY || 0;
  const z = (wp.textArriveZ * arriveInv + wp.textDepartZ * exitT) * scaleFactor.textXY || 0;
  const rotX = (wp.textArriveRotX * arriveInv + wp.textDepartRotX * exitT) * scaleFactor.textTilt || 0;
  const rotY = (wp.textArriveRotY * arriveInv + wp.textDepartRotY * exitT) * scaleFactor.textTilt || 0;
  const scale = 1 - arriveInv * 0.035 - exitT * 0.025;
  const blur = (arriveInv * 4.2 + exitT * 3.6) * (profile.isDesktop ? 1.0 : 0.65);
  const opacity = clamp01(enterT * (1 - exitT));

  return { x, y, z, rotX, rotY, scale, blur, opacity };
}

/* ============================================================================
 * TRUE CONTINUOUS CAMERA-DRIVEN 3D WORLD (ALL 10 STATIONS PERMANENT IN SPACE)
 * ============================================================================ */

export interface PrincipleWorldStation {
  x: number;
  y: number;
  z: number;
  /** Subtle banking angle (rad) as the camera banks into this station */
  bankRad: number;
  /** Entry plane depth/tilt vector matching the camera approach direction */
  planeEnterX: number;
  planeEnterY: number;
  planeEnterZ: number;
  planeEnterRotX: number;
  planeEnterRotY: number;
}

/**
 * Permanent 3D world-space coordinates for all 10 principles spanning 180 world units along -Z.
 * Sculptures NEVER teleport to (0,0,0) or swap via opacity slideshow; the PerspectiveCamera
 * physically flies past each sculpture along a continuous curved spatial corridor.
 */
export const PRINCIPLE_WORLD_STATIONS: readonly PrincipleWorldStation[] = [
  // 01 Semesta — Monumental central axial opening
  { x: 0.0, y: 0.0, z: 0.0, bankRad: -0.018, planeEnterX: 0, planeEnterY: 28, planeEnterZ: -260, planeEnterRotX: 11, planeEnterRotY: 0 },
  // 02 Kehidupan — Sweeping upper-left gallery
  { x: -6.2, y: 2.0, z: -20.0, bankRad: 0.034, planeEnterX: -95, planeEnterY: 22, planeEnterZ: -240, planeEnterRotX: 5, planeEnterRotY: 16 },
  // 03 Kefanaan — Diagonal plunge to lower-right
  { x: 6.8, y: -2.2, z: -40.0, bankRad: -0.036, planeEnterX: 90, planeEnterY: -36, planeEnterZ: -260, planeEnterRotX: -9, planeEnterRotY: -15 },
  // 04 Harapan — Ascending curved left arc
  { x: -5.4, y: 2.8, z: -60.0, bankRad: 0.032, planeEnterX: -85, planeEnterY: 42, planeEnterZ: -230, planeEnterRotX: 10, planeEnterRotY: 14 },
  // 05 Keteguhan — Grounded axial corridor ahead
  { x: 1.6, y: -0.4, z: -80.0, bankRad: -0.016, planeEnterX: -60, planeEnterY: 10, planeEnterZ: -220, planeEnterRotX: 4, planeEnterRotY: 12 },
  // 06 Manusia — Wide orbital right sweep
  { x: 7.2, y: 1.8, z: -100.0, bankRad: -0.035, planeEnterX: 92, planeEnterY: 24, planeEnterZ: -245, planeEnterRotX: 6, planeEnterRotY: -16 },
  // 07 Tanggung Jawab — Deliberate descent left-forward
  { x: -6.8, y: -2.4, z: -120.0, bankRad: 0.034, planeEnterX: -72, planeEnterY: -34, planeEnterZ: -240, planeEnterRotX: -9, planeEnterRotY: 13 },
  // 08 Kebijaksanaan — Serene upper-right elevation
  { x: 5.8, y: 2.6, z: -140.0, bankRad: -0.03, planeEnterX: 80, planeEnterY: 36, planeEnterZ: -255, planeEnterRotX: 8, planeEnterRotY: -14 },
  // 09 Pemecahan Masalah — Crisp diagonal cross-left
  { x: -5.6, y: 0.2, z: -160.0, bankRad: 0.032, planeEnterX: -90, planeEnterY: 20, planeEnterZ: -235, planeEnterRotX: 5, planeEnterRotY: 15 },
  // 10 Warisan — Final central summit in OLED space
  { x: 0.0, y: 1.0, z: -180.0, bankRad: 0.0, planeEnterX: 0, planeEnterY: 32, planeEnterZ: -270, planeEnterRotX: 11, planeEnterRotY: 0 },
];

export const WORLD_CAMERA_FOV_DEG = 34;
export const WORLD_BASE_CAMERA_Z = 8.4;

export function getWorldCameraBaseZ(profile: LayoutProfile): number {
  const aspect = Math.max(profile.width / Math.max(profile.height, 1), 0.35);
  const narrowPull = aspect < 0.5 ? (0.5 - aspect) * 3.8 : 0;
  return WORLD_BASE_CAMERA_Z + narrowPull;
}

/**
 * Returns the permanent world-space coordinates for sculpture `index`,
 * smoothly scaled laterally/vertically for smaller mobile/tablet corridors
 * while keeping full longitudinal Z depth intact.
 */
export function getWorldStationPosition(
  index: number,
  profile: LayoutProfile
): { x: number; y: number; z: number } {
  const safeIdx = Math.max(0, Math.min(PRINCIPLE_WORLD_STATIONS.length - 1, index));
  const st = PRINCIPLE_WORLD_STATIONS[safeIdx];
  const xScale = profile.isDesktop
    ? 1.0
    : profile.isLandscapePhone
      ? 0.52
      : profile.isTabletPortrait
        ? 0.48
        : 0.26;
  const yScale = profile.isDesktop
    ? 1.0
    : profile.isLandscapePhone
      ? 0.42
      : profile.isTabletPortrait
        ? 0.52
        : 0.36;
  return {
    x: st.x * xScale,
    y: st.y * yScale,
    z: st.z,
  };
}

/**
 * Exact camera position & lookAt target so sculpture `index` rests cleanly at its
 * canonical viewport framing zone (right half on desktop/landscape, centered upper gap on portrait).
 */
export function getWorldReadingFraming(
  index: number,
  profile: LayoutProfile
): { posX: number; posY: number; posZ: number; lookX: number; lookY: number; lookZ: number; dist: number } {
  const station = getWorldStationPosition(index, profile);
  const dist = getWorldCameraBaseZ(profile);
  const halfTan = Math.tan((WORLD_CAMERA_FOV_DEG * 0.5 * Math.PI) / 180);
  const worldH = 2 * dist * halfTan;
  const aspect = Math.max(profile.width / Math.max(profile.height, 1), 0.35);
  const worldW = worldH * aspect;

  let offsetX = 0;
  let offsetY = 0;

  if (profile.isDesktop) {
    const containerW = Math.min(profile.width, 1280);
    const innerLeft = (profile.width - containerW) * 0.5 + 80;
    const innerW = Math.max(containerW - 160, 480);
    const targetFracX = (innerLeft + innerW * 0.74) / Math.max(profile.width, 1);
    offsetX = -(targetFracX - 0.5) * worldW;
  } else if (profile.isLandscapePhone) {
    offsetX = -(0.73 - 0.5) * worldW;
  } else {
    // Portrait mobile/tablet: shift camera slightly down so object centers at y ≈ 0.42 viewport height
    offsetY = (0.42 - 0.5) * worldH;
  }

  return {
    posX: station.x + offsetX,
    posY: station.y + offsetY,
    posZ: station.z + dist,
    lookX: station.x + offsetX,
    lookY: station.y + offsetY,
    lookZ: station.z,
    dist,
  };
}

export interface WorldEntranceTiming {
  /** Start of Horizontal Spatial Arrival (after brief dark clearance gap on 02–10) */
  enterStart: number;
  /** End of Horizontal Spatial Arrival: object locked precisely at focal center */
  holdStart: number;
  /** Phase D sequential reveal timing (strictly >= holdStart) */
  numeralStart: number;
  numeralEnd: number;
  titleStart: number;
  titleEnd: number;
  subtitleStart: number;
  subtitleEnd: number;
  eyebrowStart: number;
  eyebrowEnd: number;
  wipeStart: number;
  wipeEnd: number;
  /** End of Phase D reveal / start of calm razor-sharp Reading State */
  readStart: number;
  /** Typography-First Departure windows (strictly reverse order: Reflection -> Label -> Tagline -> Title -> Numeral, ALL finished BEFORE holdEnd!) */
  reflectionExitStart: number;
  reflectionExitEnd: number;
  eyebrowExitStart: number;
  eyebrowExitEnd: number;
  subtitleExitStart: number;
  subtitleExitEnd: number;
  titleExitStart: number;
  titleExitEnd: number;
  numeralExitStart: number;
  numeralExitEnd: number;
  /** 3D comet-like departure trigger (strictly after ALL typography has cleared!) */
  holdEnd: number;
}

/**
 * Single authoritative entrance, Phase D reveal, and Typography-First Departure timing table.
 * Exit trigger `holdEnd` strictly preserves the existing comet-like departure timing for 01–09:
 * - 01: 0.85   •   02–09: 0.80   •   10: 0.73 (closing exhale waits until all typography clears at 0.725).
 */
export function getWorldEntranceTiming(index: number, total: number): WorldEntranceTiming {
  if (index === 0) {
    return {
      enterStart: 0.0,
      holdStart: 0.24,
      numeralStart: 0.24,
      numeralEnd: 0.29,
      titleStart: 0.275,
      titleEnd: 0.325,
      subtitleStart: 0.31,
      subtitleEnd: 0.36,
      eyebrowStart: 0.345,
      eyebrowEnd: 0.39,
      wipeStart: 0.36,
      wipeEnd: 0.5,
      readStart: 0.5,
      reflectionExitStart: 0.7,
      reflectionExitEnd: 0.765,
      eyebrowExitStart: 0.74,
      eyebrowExitEnd: 0.79,
      subtitleExitStart: 0.765,
      subtitleExitEnd: 0.81,
      titleExitStart: 0.785,
      titleExitEnd: 0.83,
      numeralExitStart: 0.8,
      numeralExitEnd: 0.845,
      holdEnd: 0.85,
    };
  }
  if (index === total - 1) {
    return {
      enterStart: 0.02,
      holdStart: 0.17,
      numeralStart: 0.17,
      numeralEnd: 0.205,
      titleStart: 0.195,
      titleEnd: 0.23,
      subtitleStart: 0.22,
      subtitleEnd: 0.255,
      eyebrowStart: 0.245,
      eyebrowEnd: 0.28,
      wipeStart: 0.26,
      wipeEnd: 0.36,
      readStart: 0.36,
      reflectionExitStart: 0.56,
      reflectionExitEnd: 0.64,
      eyebrowExitStart: 0.615,
      eyebrowExitEnd: 0.665,
      subtitleExitStart: 0.64,
      subtitleExitEnd: 0.685,
      titleExitStart: 0.66,
      titleExitEnd: 0.705,
      numeralExitStart: 0.68,
      numeralExitEnd: 0.725,
      holdEnd: 0.73,
    };
  }
  return {
    enterStart: 0.02,
    holdStart: 0.2,
    numeralStart: 0.2,
    numeralEnd: 0.245,
    titleStart: 0.23,
    titleEnd: 0.275,
    subtitleStart: 0.26,
    subtitleEnd: 0.305,
    eyebrowStart: 0.29,
    eyebrowEnd: 0.33,
    wipeStart: 0.305,
    wipeEnd: 0.44,
    readStart: 0.44,
    reflectionExitStart: 0.65,
    reflectionExitEnd: 0.715,
    eyebrowExitStart: 0.69,
    eyebrowExitEnd: 0.74,
    subtitleExitStart: 0.715,
    subtitleExitEnd: 0.76,
    titleExitStart: 0.735,
    titleExitEnd: 0.78,
    numeralExitStart: 0.75,
    numeralExitEnd: 0.795,
    holdEnd: 0.8,
  };
}

interface DirectionalEntryVector {
  /** Desired initial SCREEN-space NDC center X (<= -1.18 or >= 1.18 means off-frame horizontally) */
  screenNdcX: number;
  /** Desired initial SCREEN-space NDC center Y (strictly 0 for pure horizontal arrival) */
  screenNdcY: number;
  /** Initial portrait SCREEN-space NDC X override */
  portraitNdcX: number;
  /** Initial portrait SCREEN-space NDC Y override (strictly 0 for pure horizontal arrival) */
  portraitNdcY: number;
  /** Real world-space distant depth pulled back behind station.z (positive magnitude, e.g. 26 => z = station.z - 26) */
  entryDepth: number;
  /** Organic horizontal curve easing during approach (in screen NDC fractions) */
  curveBendX: number;
  /** Vertical curve bend (strictly 0 for pure horizontal arrival) */
  curveBendY: number;
  /** Subtle camera dolly pull-back on approach (world units) */
  camPullZ: number;
  /** Travel rotation delta (rad) matched to horizontal direction of arrival, easing strictly to 0 at focal center */
  entryRotX: number;
  entryRotY: number;
  entryRotZ: number;
}

/**
 * Deterministic HORIZONTAL-ONLY Spatial Arrival vectors (alternating RIGHT <-> LEFT):
 * 01 Right • 02 Left • 03 Right • 04 Left • 05 Right
 * 06 Left • 07 Right • 08 Left • 09 Right • 10 Left.
 * Zero vertical, top, bottom, or diagonal falling entries.
 */
export const PRINCIPLE_ENTRY_VECTORS: readonly DirectionalEntryVector[] = [
  // 01 Semesta — RIGHT -> CENTER
  {
    screenNdcX: 1.34, screenNdcY: 0,
    portraitNdcX: 1.34, portraitNdcY: 0,
    entryDepth: 26, curveBendX: 0.08, curveBendY: 0, camPullZ: 2.6,
    entryRotX: 0, entryRotY: 0.58, entryRotZ: -0.07,
  },
  // 02 Kehidupan — LEFT -> CENTER
  {
    screenNdcX: -1.34, screenNdcY: 0,
    portraitNdcX: -1.36, portraitNdcY: 0,
    entryDepth: 24, curveBendX: -0.06, curveBendY: 0, camPullZ: 2.2,
    entryRotX: 0, entryRotY: -0.58, entryRotZ: 0.07,
  },
  // 03 Kefanaan — RIGHT -> CENTER
  {
    screenNdcX: 1.36, screenNdcY: 0,
    portraitNdcX: 1.34, portraitNdcY: 0,
    entryDepth: 25, curveBendX: 0.06, curveBendY: 0, camPullZ: 2.4,
    entryRotX: 0, entryRotY: 0.62, entryRotZ: -0.08,
  },
  // 04 Harapan — LEFT -> CENTER
  {
    screenNdcX: -1.32, screenNdcY: 0,
    portraitNdcX: -1.34, portraitNdcY: 0,
    entryDepth: 24, curveBendX: -0.08, curveBendY: 0, camPullZ: 2.2,
    entryRotX: 0, entryRotY: -0.54, entryRotZ: 0.06,
  },
  // 05 Keteguhan — RIGHT -> CENTER
  {
    screenNdcX: 1.34, screenNdcY: 0,
    portraitNdcX: 1.36, portraitNdcY: 0,
    entryDepth: 27, curveBendX: 0.08, curveBendY: 0, camPullZ: 2.7,
    entryRotX: 0, entryRotY: 0.52, entryRotZ: -0.06,
  },
  // 06 Manusia — LEFT -> CENTER
  {
    screenNdcX: -1.34, screenNdcY: 0,
    portraitNdcX: -1.34, portraitNdcY: 0,
    entryDepth: 25, curveBendX: -0.06, curveBendY: 0, camPullZ: 2.4,
    entryRotX: 0, entryRotY: -0.56, entryRotZ: 0.07,
  },
  // 07 Tanggung Jawab — RIGHT -> CENTER
  {
    screenNdcX: 1.32, screenNdcY: 0,
    portraitNdcX: 1.34, portraitNdcY: 0,
    entryDepth: 25, curveBendX: 0.07, curveBendY: 0, camPullZ: 2.4,
    entryRotX: 0, entryRotY: 0.54, entryRotZ: -0.06,
  },
  // 08 Kebijaksanaan — LEFT -> CENTER
  {
    screenNdcX: -1.36, screenNdcY: 0,
    portraitNdcX: -1.36, portraitNdcY: 0,
    entryDepth: 26, curveBendX: -0.06, curveBendY: 0, camPullZ: 2.5,
    entryRotX: 0, entryRotY: -0.64, entryRotZ: 0.07,
  },
  // 09 Pemecahan Masalah — RIGHT -> CENTER
  {
    screenNdcX: 1.38, screenNdcY: 0,
    portraitNdcX: 1.38, portraitNdcY: 0,
    entryDepth: 26.5, curveBendX: 0.09, curveBendY: 0, camPullZ: 2.5,
    entryRotX: 0, entryRotY: 0.6, entryRotZ: -0.075,
  },
  // 10 Warisan — LEFT -> CENTER
  {
    screenNdcX: -1.34, screenNdcY: 0,
    portraitNdcX: -1.36, portraitNdcY: 0,
    entryDepth: 29, curveBendX: -0.08, curveBendY: 0, camPullZ: 2.9,
    entryRotX: 0, entryRotY: -0.48, entryRotZ: 0.05,
  },
];

function getWorldHoldBounds(index: number, total: number): { holdStart: number; holdEnd: number } {
  const t = getWorldEntranceTiming(index, total);
  return { holdStart: t.holdStart, holdEnd: t.holdEnd };
}

/**
 * Computes exact off-frame -> curved approach -> centered focal arrival pose for station `index`.
 * Guarantees:
 * - Object starts outside viewport bounds (|screenNDC| >= 1.18 on at least one axis) at real -Z depth.
 * - Perceived scale grows strictly through perspective projection (dist_focal / dist_start ≈ 0.21–0.26).
 * - Zero overshoot, zero bounce, zero lag; settles bit-exact at station reading center when amt === 0.
 */
function computeDirectionalEntryPose(
  index: number,
  profile: LayoutProfile,
  amt: number
): WorldCameraPose {
  const safeIdx = Math.max(0, Math.min(PRINCIPLE_ENTRY_VECTORS.length - 1, index));
  const vec = PRINCIPLE_ENTRY_VECTORS[safeIdx];
  const st = PRINCIPLE_WORLD_STATIONS[safeIdx];
  const stWorld = getWorldStationPosition(safeIdx, profile);
  const rest = getWorldReadingFraming(safeIdx, profile);
  const a = clamp01(amt);

  const depthPull = vec.entryDepth * a;
  const camDollyZ = vec.camPullZ * a * (profile.isDesktop ? 1.0 : 0.72);
  const totalDistFromCam = rest.dist + camDollyZ + depthPull;

  const halfTan = Math.tan((WORLD_CAMERA_FOV_DEG * 0.5 * Math.PI) / 180);
  const halfHAtDepth = totalDistFromCam * halfTan;
  const aspect = Math.max(profile.width / Math.max(profile.height, 1), 0.35);
  const halfWAtDepth = halfHAtDepth * aspect;

  const isPortrait = !profile.isDesktop && !profile.isLandscapePhone;
  const targetScreenNdcX = isPortrait ? vec.portraitNdcX : vec.screenNdcX;
  const targetScreenNdcY = isPortrait ? vec.portraitNdcY : vec.screenNdcY;

  // Exact horizontal-only world-space offset from station (stWorld.x, stWorld.y) so at depth `totalDistFromCam`
  // the sculpture starts strictly off-frame on the LEFT or RIGHT at the focal vertical level (zero vertical drop!).
  const baseOffsetX = targetScreenNdcX * halfWAtDepth - (stWorld.x - rest.posX);

  // Smooth parallel camera tracking (keeps optical axis straight down -Z so yaw/pitch never shrinks NDC)
  const track = profile.isDesktop ? 0.08 : 0.04;
  const effTrackScale = 1 / (1 - track * a);
  const arcEnv = Math.sin(a * Math.PI);

  const objOffsetX =
    baseOffsetX * effTrackScale * a +
    vec.curveBendX * arcEnv * (profile.isDesktop ? 0.85 : 0.55) * halfWAtDepth;
  const objOffsetY = 0;
  const objOffsetZ = -depthPull;

  const camTrackX = objOffsetX * track * a;
  const camTrackY = 0;
  const snap0 = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);

  return {
    posX: snap0(rest.posX + camTrackX),
    posY: snap0(rest.posY + camTrackY),
    posZ: snap0(rest.posZ + camDollyZ),
    lookX: snap0(rest.lookX + camTrackX),
    lookY: snap0(rest.lookY + camTrackY),
    lookZ: snap0(rest.lookZ),
    rollZ: snap0(a * st.bankRad * (profile.isDesktop ? 0.6 : 0.25)),
    inTransit: a > 1e-6,
    activeIndex: safeIdx,
    inEntrance: a > 1e-6,
    inExit: false,
    inSwitchGap: false,
    objOffsetX: snap0(objOffsetX),
    objOffsetY: snap0(objOffsetY),
    objOffsetZ: snap0(objOffsetZ),
    objRotX: snap0(vec.entryRotX * a),
    objRotY: snap0(vec.entryRotY * a),
    objRotZ: snap0(vec.entryRotZ * a),
  };
}

/**
 * Deterministic camera & focal-object pose across the entire ten-principle journey:
 * - ENTRANCE (`enterStart → holdStart`): New **Directional Zoom-In Arrival** from outside the frame.
 * - READING (`holdStart → holdEnd`): Bit-exact centered resting pose with sole active focal object.
 * - EXIT (`holdEnd → seg.end`): **100% PRESERVED** existing comet-like curved exit past the lens.
 * - GAP (`0.00 → enterStart` on 02–10): Brief dark OLED visual clearance (`activeIndex = null`).
 */
export function computeWorldCameraPose(
  segments: PrincipleTimelineSegment[],
  progress: number,
  profile: LayoutProfile
): WorldCameraPose {
  const count = segments.length;
  if (count === 0) {
    return {
      posX: 0,
      posY: 0,
      posZ: WORLD_BASE_CAMERA_Z,
      lookX: 0,
      lookY: 0,
      lookZ: 0,
      rollZ: 0,
      inTransit: false,
      activeIndex: null,
      inEntrance: false,
      inExit: false,
      inSwitchGap: true,
      objOffsetX: 0,
      objOffsetY: 0,
      objOffsetZ: 0,
      objRotX: 0,
      objRotY: 0,
      objRotZ: 0,
    };
  }

  const p = clamp01(progress);
  const f = (idx: number) => getWorldReadingFraming(idx, profile);

  // Build normalized global checkpoint intervals matching the exact preserved exit timings
  const holds = segments.map((seg, i) => {
    const b = getWorldHoldBounds(i, count);
    return {
      enterStart: seg.start + seg.span * getWorldEntranceTiming(i, count).enterStart,
      start: seg.start + seg.span * b.holdStart,
      end: seg.start + seg.span * b.holdEnd,
    };
  });

  // Preserve the EXACT original exit denominator (holds[i].end -> seg[i+1].start + seg[i+1].span * 0.22)
  // so exit speed, easing, curve, distance, and timing NEVER change!
  const originalExitEndG = (i: number) => {
    if (i >= count - 1) return 1;
    return segments[i + 1].start + segments[i + 1].span * 0.22;
  };

  // Determine owning segment index
  let activeSegIdx = count - 1;
  for (let i = 0; i < count; i += 1) {
    if (p < segments[i].end) {
      activeSegIdx = i;
      break;
    }
  }

  const rest = f(activeSegIdx);
  const isLast = activeSegIdx === count - 1;

  // Brief dark visual clearance gap between outgoing comet exit and incoming directional zoom-in arrival
  if (activeSegIdx > 0 && p <= holds[activeSegIdx].enterStart) {
    return {
      posX: rest.posX || 0,
      posY: rest.posY || 0,
      posZ: rest.posZ || 0,
      lookX: rest.lookX || 0,
      lookY: rest.lookY || 0,
      lookZ: rest.lookZ || 0,
      rollZ: 0,
      inTransit: true,
      activeIndex: null,
      inEntrance: false,
      inExit: false,
      inSwitchGap: true,
      objOffsetX: 0,
      objOffsetY: 0,
      objOffsetZ: 0,
      objRotX: 0,
      objRotY: 0,
      objRotZ: 0,
    };
  }

  // Phase A+B: Directional Zoom-In Arrival (off-frame small distant -> curved zoom -> focal center)
  if (p < holds[activeSegIdx].start) {
    const rawT = clamp01(
      (p - holds[activeSegIdx].enterStart) /
        Math.max(holds[activeSegIdx].start - holds[activeSegIdx].enterStart, 1e-5)
    );
    const amt = 1 - smootherstep(0, 1, rawT);
    const pose = computeDirectionalEntryPose(activeSegIdx, profile, amt);
    if (activeSegIdx > 0 && rawT < 0.03) {
      pose.inSwitchGap = true;
    }
    return pose;
  }

  // Phase C + D + Reading State: Exact stationary focal hold
  if (p <= holds[activeSegIdx].end) {
    return {
      posX: rest.posX || 0,
      posY: rest.posY || 0,
      posZ: rest.posZ || 0,
      lookX: rest.lookX || 0,
      lookY: rest.lookY || 0,
      lookZ: rest.lookZ || 0,
      rollZ: 0,
      inTransit: false,
      activeIndex: activeSegIdx,
      inEntrance: false,
      inExit: false,
      inSwitchGap: false,
      objOffsetX: 0,
      objOffsetY: 0,
      objOffsetZ: 0,
      objRotX: 0,
      objRotY: 0,
      objRotZ: 0,
    };
  }

  // Closing exhale past Station 10 (100% preserved verbatim)
  if (isLast) {
    const exitRaw = clamp01((p - holds[activeSegIdx].end) / Math.max(1 - holds[activeSegIdx].end, 1e-5));
    const exitT = smootherstep(0, 1, exitRaw);
    return {
      posX: rest.posX || 0,
      posY: lerp(rest.posY, rest.posY + 0.6, exitT) || 0,
      posZ: lerp(rest.posZ, rest.posZ - 4.2, exitT) || 0,
      lookX: rest.lookX || 0,
      lookY: lerp(rest.lookY, rest.lookY + 0.4, exitT) || 0,
      lookZ: lerp(rest.lookZ, rest.lookZ - 8.0, exitT) || 0,
      rollZ: 0,
      inTransit: true,
      activeIndex: activeSegIdx,
      inEntrance: false,
      inExit: true,
      inSwitchGap: false,
      objOffsetX: 0,
      objOffsetY: 0,
      objOffsetZ: 0,
      objRotX: 0,
      objRotY: 0,
      objRotZ: 0,
    };
  }

  // PRESERVED EXISTING COMET-LIKE EXIT FLIGHT (100% verbatim curve, speed, easing, distance & timing)
  const i = activeSegIdx;
  const origEnd = originalExitEndG(i);
  const rawT = clamp01((p - holds[i].end) / Math.max(origEnd - holds[i].end, 1e-5));
  const t = smootherstep(0, 1, rawT);
  const from = f(i);
  const to = f(i + 1);
  const stNext = PRINCIPLE_WORLD_STATIONS[Math.min(i + 1, PRINCIPLE_WORLD_STATIONS.length - 1)];

  const stCurr = getWorldStationPosition(i, profile);
  const tPass = clamp01((from.posZ - stCurr.z) / Math.max(from.posZ - to.posZ, 1e-5));
  const chordXAtPass = lerp(from.posX, to.posX, tPass);
  const chordYAtPass = lerp(from.posY, to.posY, tPass);
  const passDx = chordXAtPass - stCurr.x;
  const passDy = chordYAtPass - stCurr.y;
  const sideDir = Math.abs(passDx) > 0.15 ? Math.sign(passDx) : i % 2 === 0 ? -1 : 1;

  const minClear = profile.isDesktop
    ? 4.2
    : profile.isTabletPortrait
      ? 3.4
      : profile.isLandscapePhone
        ? 3.2
        : 2.8;
  const baseArcX = profile.isDesktop ? 2.6 : profile.isTabletPortrait ? 1.8 : profile.isLandscapePhone ? 1.6 : 1.4;
  const passEnv = Math.max(Math.sin(tPass * Math.PI), 0.72);
  const currentDistAtPass = Math.hypot(passDx, passDy);
  const extraClear = Math.max(0, minClear - currentDistAtPass) / passEnv;
  const arcAmpX = Math.max(baseArcX, extraClear);

  const arcEnv = Math.sin(t * Math.PI);
  const arcX = arcEnv * sideDir * arcAmpX;
  const arcY = arcEnv * (profile.isDesktop ? 0.9 : 0.45);
  const bankAmp = profile.isDesktop ? 1.0 : profile.isTabletPortrait ? 0.55 : 0.32;

  return {
    posX: lerp(from.posX, to.posX, t) + arcX || 0,
    posY: lerp(from.posY, to.posY, t) + arcY || 0,
    posZ: lerp(from.posZ, to.posZ, t) || 0,
    lookX: lerp(from.lookX, to.lookX, smootherstep(0.08, 0.82, rawT)) || 0,
    lookY: lerp(from.lookY, to.lookY, smootherstep(0.08, 0.82, rawT)) || 0,
    lookZ: lerp(from.lookZ, to.lookZ, smootherstep(0.05, 0.92, rawT)) || 0,
    rollZ: arcEnv * stNext.bankRad * bankAmp * Math.sign(sideDir) || 0,
    inTransit: true,
    activeIndex: i,
    inEntrance: false,
    inExit: true,
    inSwitchGap: false,
    objOffsetX: 0,
    objOffsetY: 0,
    objOffsetZ: 0,
    objRotX: 0,
    objRotY: 0,
    objRotZ: 0,
  };
}

/**
 * Typography plane cue synchronized with Phase D reveal and Typography-First Departure.
 * Keeps text strictly anchored (zero rushing through the 3D sculpture) so every element
 * clears cleanly via blur-to-out + opacity + gentle lift BEFORE the 3D comet departure starts.
 */
export function computeWorldTextPlaneCue(
  index: number,
  total: number,
  localT: number,
  profile: LayoutProfile
): PrincipleTextPlaneCue {
  const timing = getWorldEntranceTiming(index, total);
  const xyScale = profile.isDesktop ? 1.0 : profile.isLandscapePhone ? 0.48 : profile.isTabletPortrait ? 0.56 : 0.3;

  // Strictly hidden until sculpture reaches exact central focal position (`holdStart`)
  const enterStart = timing.holdStart;
  const enterEnd = timing.subtitleEnd;
  // Entire typography exits strictly BEFORE the 3D object begins departing (`holdEnd`)
  const exitStart = timing.reflectionExitStart;
  const exitEnd = timing.numeralExitEnd;

  const rawEnterT = smootherstep(enterStart, enterEnd, localT);
  const rawExitT = smootherstep(exitStart, exitEnd, localT);
  const enterT = rawEnterT > 1 - 1e-9 ? 1 : rawEnterT < 1e-9 ? 0 : rawEnterT;
  const exitT = rawExitT < 1e-9 ? 0 : rawExitT > 1 - 1e-9 ? 1 : rawExitT;
  const arriveInv = 1 - enterT;

  const snap0 = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  const x = 0;
  const y = snap0((8 * arriveInv - 10 * exitT) * xyScale);
  const z = 0;
  const rotX = 0;
  const rotY = 0;
  const scale = 1 - arriveInv * 0.015;
  const blur = snap0((arriveInv * 3.0 + exitT * 4.0) * (profile.isDesktop ? 1.0 : 0.62));
  const opacity = clamp01(enterT * (1 - exitT));

  return { x, y, z, rotX, rotY, scale, blur, opacity };
}
