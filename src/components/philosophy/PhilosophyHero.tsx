import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  PHILOSOPHY_HERO,
  PHILOSOPHY_PREFACE,
  type LanguageCode,
} from '../../data/philosophy';
import { SectionHeaderRow } from './SectionHeaderRow';
import {
  ElectricObsidianCanvas,
  type HeroChoreographyState,
  type OrbDragState,
} from './hero/ElectricObsidianCanvas';

interface PhilosophyHeroProps {
  language: LanguageCode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

// Stage 02 ONLY: continuous left-to-right masked wipe with moving edge blur + gentle rise
const STAGE2_EDGE_BLUR_PX = 4.2;
const STAGE2_EDGE_WIDTH_PCT = 16;
const STAGE2_LINE_LIFT_PX = 10;
const STAGE2_LINE_STEP_RATIO = 0.78; // next line softly begins as current line reaches ~78%

// Stages 03 & 04: smooth scroll-synchronized word-by-word blur-to-focus wave (unified tokens)
const STAGE3_WORD_BLUR_MAX_PX = 4.5;
const STAGE3_WORD_BLUR_MOBILE_PX = 4.0;
const STAGE3_WORD_BASE_OPACITY = 0.44;
const STAGE3_WORD_OVERLAP = 5.5; // ~5–6 adjacent words blend continuously across the focus front

// Scroll-driven paragraph focus-zoom & vertical settle (Stages 02–04)
const TEXT_ENTER_SCALE = 0.97;
const TEXT_ENTER_LIFT_PX = 12;
const TEXT_EXIT_DRIFT_PX = -12;
const TEXT_EXIT_BLUR_PX = 2.8;
const TEXT_EXIT_BLUR_MOBILE_PX = 2.2;

const MAX_ORB_ROT = Math.PI / 2; // ±90 degrees on both X and Y axes
const HALF_FOV_TAN = Math.tan((18 * Math.PI) / 180);

/**
 * Splits a rendered paragraph into exact visual lines using Range.getClientRects(),
 * preserving native responsive wrapping without any forced <br> tags.
 */
function measureRenderedLines(el: HTMLElement | null, text: string): string[] {
  if (!el || typeof document === 'undefined') return [text];
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return [text];

  const range = document.createRange();
  const wordMatches = Array.from(text.matchAll(/\S+/g));
  if (wordMatches.length === 0) return [text];

  const style = window.getComputedStyle(el);
  const lineH = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.24 || 28;
  const lines: string[] = [];
  let currentWords: string[] = [];
  let currentTop = -Infinity;

  for (const match of wordMatches) {
    const word = match[0];
    const start = match.index ?? 0;
    const end = start + word.length;
    range.setStart(node, start);
    range.setEnd(node, end);
    const rects = range.getClientRects();
    const top = rects.length > 0 ? rects[0].top : currentTop;

    if (currentWords.length === 0) {
      currentTop = top;
      currentWords.push(word);
    } else if (Math.abs(top - currentTop) > lineH * 0.45) {
      lines.push(currentWords.join(' '));
      currentTop = top;
      currentWords = [word];
    } else {
      currentWords.push(word);
    }
  }

  if (currentWords.length > 0) {
    lines.push(currentWords.join(' '));
  }

  return lines.length > 0 ? lines : [text];
}

/**
 * Exact projected bounding-box height fraction (0..1 of viewport height) of the
 * Obsidian Möbius Ribbon at scale = 1.0, matching ElectricObsidianCanvas.
 */
function getRibbonHeightFrac(width: number, height: number): number {
  const aspect = Math.max(width / Math.max(height, 1), 0.35);
  const fitHeightZ = 2.55 / (HALF_FOV_TAN * 0.58);
  const fitWidthZ = 2.55 / (HALF_FOV_TAN * aspect * 0.84);
  const camDist = Math.max(fitHeightZ, fitWidthZ, 12.2);
  return 8.95 / camDist;
}

/**
 * Consistent prominent sculpture scale per breakpoint so the ONE persistent
 * 3D object never collapses into a small decorative element while moving.
 */
function getDockScale(width: number, height: number): number {
  const aspect = width / Math.max(height, 1);
  if (aspect < 0.72) {
    // Smartphone portrait: keep bold & large (~37–39% viewport height)
    return aspect < 0.58 && height < 720 ? 0.72 : 0.82;
  }
  if (aspect < 1.15) {
    // Tablet
    return 0.68;
  }
  // Desktop / Laptop
  return 0.66;
}

/**
 * Continuous Umbra-style left-to-right reveal per dynamically measured line.
 * - Ahead of boundary: 100% hidden (zero ghost text, zero blurred paragraph).
 * - At boundary: restrained moving blur (4.2px) in a narrow soft bandpass mask.
 * - Behind boundary: 100% razor-sharp revealed text.
 * - Subtle bottom-to-top emergence (+10px -> 0) with gentle organic sway.
 */
function applyStage2LineWipe(
  wraps: Array<HTMLSpanElement | null>,
  sharps: Array<HTMLSpanElement | null>,
  edges: Array<HTMLSpanElement | null>,
  progress: number,
  reducedMotion: boolean
) {
  const count = wraps.length;
  if (count === 0) return;

  const slotDur = 1 / (1 + (count - 1) * STAGE2_LINE_STEP_RATIO);
  const slotStep = slotDur * STAGE2_LINE_STEP_RATIO;

  for (let i = 0; i < count; i += 1) {
    const wrap = wraps[i];
    const sharp = sharps[i];
    const edge = edges[i];
    if (!wrap || !sharp || !edge) continue;

    if (reducedMotion) {
      wrap.style.transform = 'none';
      wrap.style.willChange = 'auto';
      sharp.style.opacity = '1';
      sharp.style.webkitMaskImage = 'none';
      sharp.style.maskImage = 'none';
      edge.style.opacity = '0';
      edge.style.webkitMaskImage = 'none';
      edge.style.maskImage = 'none';
      continue;
    }

    const raw = clamp01((progress - i * slotStep) / slotDur);

    if (raw <= 0.002) {
      // Strictly hidden ahead of reveal — zero ghost text or blur
      wrap.style.transform = `translate3d(0, ${STAGE2_LINE_LIFT_PX}px, 0)`;
      wrap.style.willChange = 'auto';
      sharp.style.opacity = '0';
      sharp.style.webkitMaskImage = 'none';
      sharp.style.maskImage = 'none';
      edge.style.opacity = '0';
      edge.style.webkitMaskImage = 'none';
      edge.style.maskImage = 'none';
      continue;
    }

    if (raw >= 0.998) {
      // Permanently locked razor sharp once passed
      wrap.style.transform = 'none';
      wrap.style.willChange = 'auto';
      sharp.style.opacity = '1';
      sharp.style.webkitMaskImage = 'none';
      sharp.style.maskImage = 'none';
      edge.style.opacity = '0';
      edge.style.webkitMaskImage = 'none';
      edge.style.maskImage = 'none';
      continue;
    }

    // Subtle bottom-to-top emergence with gentle organic easing sway (zero bounce)
    const riseT = smootherstep(0, 0.72, raw);
    const sway = -Math.sin(raw * Math.PI) * 1.4;
    const liftY = (1 - riseT) * STAGE2_LINE_LIFT_PX + sway;
    wrap.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0)`;
    wrap.style.willChange = 'transform';

    // Traveling horizontal boundary sweeping cleanly left -> right
    const sharpEnd = lerp(-STAGE2_EDGE_WIDTH_PCT, 108, raw);
    const edgeEnd = sharpEnd + STAGE2_EDGE_WIDTH_PCT;

    const sharpMask = `linear-gradient(90deg, #000000 0%, #000000 ${sharpEnd.toFixed(1)}%, transparent ${edgeEnd.toFixed(1)}%)`;
    sharp.style.opacity = '1';
    sharp.style.webkitMaskImage = sharpMask;
    sharp.style.maskImage = sharpMask;

    // Narrow soft blur strictly along the moving leading edge
    const b0 = sharpEnd - 6;
    const b1 = sharpEnd + 4;
    const b2 = edgeEnd - 2;
    const b3 = edgeEnd + 9;
    const edgeFade = Math.sin(raw * Math.PI);
    const edgeMask = `linear-gradient(90deg, transparent ${b0.toFixed(1)}%, #000000 ${b1.toFixed(1)}%, #000000 ${b2.toFixed(1)}%, transparent ${b3.toFixed(1)}%)`;
    edge.style.opacity = (0.95 * edgeFade + 0.05).toFixed(3);
    edge.style.webkitMaskImage = edgeMask;
    edge.style.maskImage = edgeMask;
  }
}

/**
 * Scroll-synchronized word-by-word blur-to-focus wave for Stage 03 lower narrative.
 * Overlapping smoothstep envelopes connect adjacent words into one continuous cinematic focus front.
 */
function applyStage3WordReveal(
  words: Array<HTMLSpanElement | null>,
  progress: number,
  reducedMotion: boolean,
  maxBlurPx: number
) {
  const count = words.length;
  if (count === 0) return;

  const slotDur = 1 / (1 + (count - 1) / STAGE3_WORD_OVERLAP);
  const slotStep = slotDur / STAGE3_WORD_OVERLAP;

  for (let i = 0; i < count; i += 1) {
    const el = words[i];
    if (!el) continue;

    if (reducedMotion) {
      el.style.opacity = '1';
      if (el.style.filter !== 'none') el.style.filter = 'none';
      el.style.willChange = 'auto';
      continue;
    }

    const t = smootherstep(0, 1, clamp01((progress - i * slotStep) / slotDur));
    if (t <= 0.002) {
      el.style.opacity = STAGE3_WORD_BASE_OPACITY.toFixed(3);
      el.style.filter = `blur(${maxBlurPx}px)`;
      el.style.willChange = 'auto';
      continue;
    }

    if (t >= 0.998) {
      el.style.opacity = '1';
      if (el.style.filter !== 'none') el.style.filter = 'none';
      el.style.willChange = 'auto';
      continue;
    }

    const opacity = STAGE3_WORD_BASE_OPACITY + (1 - STAGE3_WORD_BASE_OPACITY) * t;
    const blurPx = (1 - t) * maxBlurPx;
    el.style.opacity = opacity.toFixed(3);
    el.style.filter = `blur(${blurPx.toFixed(2)}px)`;
    el.style.willChange = 'opacity, filter';
  }
}

/**
 * Applies smooth continuous focus-zoom (0.97 -> 1.0, +12px -> 0) on entry
 * and restrained blur/drift handoff on exit, fully reversible on scroll up.
 */
function applyParagraphMotion(
  el: HTMLElement | null,
  enterProg: number,
  exitProg: number,
  reducedMotion: boolean,
  exitBlurMaxPx: number,
  exitOpacityFloor = 0.2
) {
  if (!el) return;
  if (reducedMotion) {
    el.style.transform = 'none';
    el.style.filter = 'none';
    el.style.opacity = '1';
    el.style.willChange = 'auto';
    return;
  }

  const enterT = smootherstep(0, 1, clamp01(enterProg));
  const exitT = smootherstep(0, 1, clamp01(exitProg));

  const scale = lerp(TEXT_ENTER_SCALE, 1, enterT) + exitT * 0.014;
  const y = lerp(TEXT_ENTER_LIFT_PX, 0, enterT) + exitT * TEXT_EXIT_DRIFT_PX;
  const opacity = lerp(1, exitOpacityFloor, exitT);
  const blurPx = exitT * exitBlurMaxPx;

  const isResting = enterT >= 0.998 && exitT <= 0.002;
  if (isResting) {
    el.style.transform = 'none';
    el.style.filter = 'none';
    el.style.opacity = '1';
    el.style.willChange = 'auto';
    return;
  }

  el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)})`;
  el.style.filter = blurPx > 0.08 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
  el.style.opacity = opacity.toFixed(3);
  el.style.willChange = exitT > 0.002 ? 'transform, opacity, filter' : 'transform';
}

export function PhilosophyHero({ language }: PhilosophyHeroProps) {
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const heroPinTrackRef = useRef<HTMLDivElement | null>(null);
  const heroHeaderRef = useRef<HTMLElement | null>(null);
  const headlineLeadRef = useRef<HTMLSpanElement | null>(null);
  const headlineEmphasisRef = useRef<HTMLSpanElement | null>(null);
  const taglineRef = useRef<HTMLParagraphElement | null>(null);
  const stage2PinTrackRef = useRef<HTMLDivElement | null>(null);
  const stage2BlockRef = useRef<HTMLDivElement | null>(null);
  const stage2TextRef = useRef<HTMLParagraphElement | null>(null);
  const stage2LineWrapRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stage2LineSharpRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stage2LineEdgeRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stage3BandRef = useRef<HTMLDivElement | null>(null);
  const stage3TextRef = useRef<HTMLParagraphElement | null>(null);
  const stage3WordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const stage4BandRef = useRef<HTMLDivElement | null>(null);
  const stage4TextRef = useRef<HTMLParagraphElement | null>(null);
  const stage4WordRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const portalTrackRef = useRef<HTMLDivElement | null>(null);

  const orbContainerRef = useRef<HTMLDivElement | null>(null);
  const orbHandleRef = useRef<HTMLDivElement | null>(null);
  const isOrbHiddenRef = useRef(false);
  const isVisibleRef = useRef(true);
  const reducedMotionRef = useRef(false);
  const lowPerfRef = useRef(false);
  const usingFallbackRef = useRef(false);
  const lastStageIdxRef = useRef(0);

  // Single shared continuous choreography target read by ElectricObsidianCanvas every frame
  const choreoRef = useRef<HeroChoreographyState>({
    offsetYVh: 0,
    offsetXVw: 0,
    scale: 1,
    brightness: 1,
    camAzDeltaDeg: 0,
    camElDeltaDeg: 0,
    scrollTurn: 0,
    scrollRollZ: 0,
    portalProgress: 0,
  });

  const orbDragRef = useRef<OrbDragState>({
    rotX: 0,
    rotY: 0,
    velX: 0,
    velY: 0,
    dragging: false,
  });

  const gestureRef = useRef<{
    active: boolean;
    pointerId: number;
    lastX: number;
    lastY: number;
    lastTime: number;
  }>({
    active: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
  });

  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [taglineEntered, setTaglineEntered] = useState(false);
  const paragraphs = PHILOSOPHY_PREFACE.paragraphs[language];
  const [stage2Lines, setStage2Lines] = useState<string[]>(() => [paragraphs[0]]);
  const stage3Words = useMemo(() => paragraphs[1].split(' '), [paragraphs]);
  const stage4Words = useMemo(() => paragraphs[2].split(' '), [paragraphs]);

  /**
   * Deterministic scroll-linked choreography driven directly by the real DOM document positions
   * of Stage 02, Stage 03, and Stage 04:
   *  - Stage 01 (Main Headline): natural document flow at the very start — rendered ONCE,
   *    completely outside the scroll animation timeline, scrolls away cleanly as you descend.
   *  - Stage 02: sculpture stays prominently ABOVE the text while words sharpen progressively;
   *    only once all words are sharp (s2Top <= 0.50) does it glide downward past Stage 02.
   *  - Stage 03: same persistent sculpture arrives in the vertical space directly between
   *    completed Stage 02 and incoming Stage 03, holds above Stage 03 while it subtly focuses in,
   *    then glides downward past Stage 03.
   *  - Stage 04: same persistent sculpture rests cleanly above the final narrative as it subtly
   *    focuses in; Contents then slides naturally over the hero with zero duplicated headline or CTA.
   */
  const syncFromScroll = useCallback(() => {
    const hero = heroSectionRef.current;
    const p2 = stage2TextRef.current;
    const p3 = stage3TextRef.current;
    const p4 = stage4TextRef.current;
    if (!hero || !p2 || !p3 || !p4) return;

    const vw = Math.max(window.innerWidth, 320);
    const vh = Math.max(window.innerHeight, 480);
    const aspect = vw / vh;
    const isNarrow = aspect < 0.72;
    const reduced = reducedMotionRef.current;

    const s2Rect = p2.getBoundingClientRect();
    // Measure Stage 03 & Stage 04 from untransformed outer bands so zoom/lift never feeds back into scroll math
    const s3Rect = (stage3BandRef.current ?? p3).getBoundingClientRect();
    const s4Rect = (stage4BandRef.current ?? p4).getBoundingClientRect();
    const heroRect = hero.getBoundingClientRect();
    const isLightMotion = isNarrow || lowPerfRef.current;
    const wordBlurMax = isLightMotion ? STAGE3_WORD_BLUR_MOBILE_PX : STAGE3_WORD_BLUR_MAX_PX;
    const exitBlurMax = isLightMotion ? TEXT_EXIT_BLUR_MOBILE_PX : TEXT_EXIT_BLUR_PX;
    const rollAmp = isLightMotion ? 0.72 : 1.0;

    // Normalized top/bottom edges of actual untransformed paragraph text (immune to padding & scale)
    const s2T = s2Rect.top / vh;
    const s3TextTop = s3Rect.top + p3.offsetTop;
    const s3TextBottom = s3TextTop + p3.offsetHeight;
    const s4TextTop = s4Rect.top + p4.offsetTop;
    const s3T = s3TextTop / vh;
    const s4T = s4TextTop / vh;
    const s3B = s3TextBottom / vh;

    // ── Pinned headline exit choreography (deterministic, reversible, independent lines) ──
    const pinTrackEl = heroPinTrackRef.current;
    const headerEl = heroHeaderRef.current;
    const leadEl = headlineLeadRef.current;
    const emphEl = headlineEmphasisRef.current;
    const taglineEl = taglineRef.current;
    let hProg = 0;
    if (pinTrackEl && headerEl && leadEl && emphEl) {
      const pinRect = pinTrackEl.getBoundingClientRect();
      const pinRange = Math.max(pinRect.height - vh, 1);
      hProg = clamp01(-pinRect.top / pinRange);

      if (reduced) {
        const simpleOpacity = clamp01(1 - hProg * 1.15);
        leadEl.style.opacity = simpleOpacity.toFixed(3);
        leadEl.style.filter = 'none';
        leadEl.style.transform = 'none';
        leadEl.style.willChange = 'auto';
        emphEl.style.opacity = simpleOpacity.toFixed(3);
        emphEl.style.filter = 'none';
        emphEl.style.transform = 'none';
        emphEl.style.willChange = 'auto';
        if (taglineEl) {
          taglineEl.style.opacity = simpleOpacity.toFixed(3);
          taglineEl.style.filter = 'none';
          taglineEl.style.transform = 'none';
          taglineEl.style.willChange = 'auto';
        }
      } else {
        // Synchronized editorial separation: same timing, easing, opacity fade, and blur intensity
        const exitT = smootherstep(0.1, 0.8, hProg);
        const exitOpacity = (1 - exitT).toFixed(3);
        const exitBlur = exitT * 9.5;
        const exitFilter = exitBlur > 0.08 ? `blur(${exitBlur.toFixed(2)}px)` : 'none';
        const exitWillChange = hProg > 0.08 && hProg < 0.84 ? 'transform, opacity, filter' : 'auto';
        const driftX = exitT * (isNarrow ? 48 : 84);
        const driftY = exitT * (isNarrow ? 38 : 64);

        // Line 1 — "The Mind Behind": gentle diagonal drift toward upper-left
        leadEl.style.opacity = exitOpacity;
        leadEl.style.filter = exitFilter;
        leadEl.style.transform = `translate3d(-${driftX.toFixed(1)}px, -${driftY.toFixed(1)}px, 0)`;
        leadEl.style.willChange = exitWillChange;

        // Line 2 — "the Work": mirrored diagonal drift toward lower-right
        emphEl.style.opacity = exitOpacity;
        emphEl.style.filter = exitFilter;
        emphEl.style.transform = `translate3d(${driftX.toFixed(1)}px, ${driftY.toFixed(1)}px, 0)`;
        emphEl.style.willChange = exitWillChange;

        // Tagline: synchronized downward drift, fade, and blur with a subtle trailing beat
        if (taglineEl) {
          const tagExitT = smootherstep(0.12, 0.8, hProg);
          const tagOpacity = (1 - tagExitT).toFixed(3);
          const tagBlur = tagExitT * 8.5;
          const tagFilter = tagBlur > 0.08 ? `blur(${tagBlur.toFixed(2)}px)` : 'none';
          const tagDriftY = tagExitT * (isNarrow ? 30 : 48);
          taglineEl.style.opacity = tagOpacity;
          taglineEl.style.filter = tagFilter;
          taglineEl.style.transform = `translate3d(0, ${tagDriftY.toFixed(1)}px, 0)`;
          taglineEl.style.willChange = exitWillChange;
        }
      }

      headerEl.style.visibility = hProg >= 0.998 ? 'hidden' : 'visible';
    }

    // ── Stage 02 pinned reading timeline (hidden -> continuous L->R wipe with edge blur -> hold -> resume) ──
    const s2PinEl = stage2PinTrackRef.current;
    const s2PinRect = s2PinEl ? s2PinEl.getBoundingClientRect() : s2Rect;
    const s2PinRange = Math.max(s2PinRect.height - vh, 1);
    const s2PinTopFrac = s2PinRect.top / vh;
    const s2Pin = clamp01(-s2PinRect.top / s2PinRange);
    const s2RevealingDone = s2Pin >= 0.74;

    if (s2PinRect.top > 0 || s2Pin < 0.04) {
      // Strictly invisible before the 3D object finishes docking and reveal activates
      applyStage2LineWipe(
        stage2LineWrapRefs.current,
        stage2LineSharpRefs.current,
        stage2LineEdgeRefs.current,
        0,
        reduced
      );
    } else if (reduced) {
      applyStage2LineWipe(
        stage2LineWrapRefs.current,
        stage2LineSharpRefs.current,
        stage2LineEdgeRefs.current,
        1,
        true
      );
    } else {
      // Direct deterministic scroll-linked L->R progression (zero timer lag when scroll stops)
      const targetProg = clamp01((s2Pin - 0.04) / 0.7);
      applyStage2LineWipe(
        stage2LineWrapRefs.current,
        stage2LineSharpRefs.current,
        stage2LineEdgeRefs.current,
        targetProg,
        false
      );
    }

    // Stage 02: gentle entry zoom locked to the same reveal coordinate; stays 100% sharp (exitProg = 0)
    const s2EnterProg = s2PinRect.top > 0 ? 0 : clamp01((s2Pin - 0.04) / 0.42);
    applyParagraphMotion(
      stage2BlockRef.current,
      s2EnterProg,
      0,
      reduced,
      exitBlurMax,
      1
    );

    // ── ONE sequential focus handoff chain: Stage 02 -> Stage 03 -> Stage 04 ──
    // Stage 03 begins only once Stage 02 finishes revealing, and completes across a consistent 0.48vh reading span.
    const focusSpanPx = 0.48 * vh;
    const s3DistToStart = 0.88 * vh - s3TextTop;
    const s3RevealProg = s2RevealingDone ? clamp01(s3DistToStart / focusSpanPx) : 0;
    const gapAfterS3 = s3DistToStart - focusSpanPx;

    // Stage 04 waits until Stage 03 is 100% sharp, then progresses continuously on the identical reading span.
    const s4DistToStart = 0.88 * vh - s4TextTop;
    const s4RevealProg =
      s3RevealProg < 1 ? 0 : clamp01(Math.min(s4DistToStart, gapAfterS3) / focusSpanPx);

    // Stage 03 stays 100% sharp throughout the entire reading area; subtle exit begins only once 94%+ left top edge.
    const s3ExitProg = clamp01((0.06 - s3B) / 0.18);
    applyStage3WordReveal(stage3WordRefs.current, s3RevealProg, reduced, wordBlurMax);
    applyParagraphMotion(
      p3,
      clamp01(s3RevealProg / 0.65),
      s3ExitProg,
      reduced,
      exitBlurMax,
      0.55
    );

    // Stage 04 remains 100% sharp until #contents solidly covers it (zero premature blur).
    applyStage3WordReveal(stage4WordRefs.current, s4RevealProg, reduced, wordBlurMax);
    applyParagraphMotion(
      p4,
      clamp01(s4RevealProg / 0.65),
      0,
      reduced,
      exitBlurMax,
      1
    );

    // ── Prominent persistent sculpture framing ──
    const dockScale = getDockScale(vw, vh);
    const halfH = getRibbonHeightFrac(vw, vh) * dockScale * 0.5;
    const gap = 0.045; // generous breathing room between sculpture and slightly higher Stage 02
    // Stage 02 moved slightly upward (pt-[56svh] sm:pt-[57svh])
    const stage2TopAnchor = isNarrow ? 0.56 : 0.57;
    const dockCenterFrac = clamp(stage2TopAnchor - gap - halfH, 0.29, 0.36);
    const s2ExitCenterFrac = 0.4; // C1 handoff height entering the continuous downward journey
    const finalEndCenterFrac = 0.66; // continuous downward completion through Stage 04
    const driftX = isNarrow ? 0 : aspect < 1.15 ? 8 : 11;

    // Single continuous monotonic scroll progress from s2Pin === 1.0 through Stage 04 reveal end
    // (constant scroll span — never resets, stalls, or reverses between Stage 03 and Stage 04)
    const s3StartY = s2PinRect.bottom - vh;
    const s4DoneY = s4Rect.top - 0.22 * vh;
    const postS2Span = Math.max(s4DoneY - s3StartY, vh * 1.4);
    const postS2Prog = clamp01(-s3StartY / postS2Span);

    // Occlusion guard & spatial portal progress (runs strictly between Stage 04 exit and contentsTop === 1.0vh)
    const contentsEl = document.getElementById('contents');
    const contentsTop = contentsEl ? contentsEl.getBoundingClientRect().top : heroRect.bottom;
    const portalEl = portalTrackRef.current;
    const portalRect = portalEl ? portalEl.getBoundingClientRect() : null;
    const portalSpan = portalRect ? Math.max(portalRect.height - vh, vh * 0.85) : vh;
    const portalProg = portalRect ? clamp01(-portalRect.top / portalSpan) : 0;

    // Smooth readability dimming based on live vertical overlap with Stage 03 / Stage 04 text
    const dimForRect = (rect: DOMRect, centerY: number) => {
      const dist = Math.max(rect.top - centerY, centerY - rect.bottom, 0);
      const pad = vh * 0.16;
      return smootherstep(pad, 0, dist);
    };

    // Convert viewport Y fraction (0..1) into % offset relative to viewport center (0.5)
    const toOffsetYPct = (centerFrac: number) => (centerFrac - 0.5) * 100;

    let centerFrac = 0.5;
    let offsetXVw = 0;
    let scale = 1;
    let brightness = 1;
    let camAzDeltaDeg = 0;
    let camElDeltaDeg = 0;
    let scrollTurn = 0;
    let scrollRollZ = 0;
    let activeIdx = 0;

    // Subtle responsive upward framing for the hero 3D sculpture while keeping its lower arc touching "The Mind Behind"
    const heroCenterFrac = isNarrow ? 0.465 : aspect < 1.15 ? 0.455 : 0.445;
    const postExitCenterFrac = heroCenterFrac - 0.03;
    const heroEmphasisScale = isNarrow ? 1.05 : 1.07; // restrained <= 1.08 emphasis zoom

    // Continuous cinematic scroll-zoom & 3D depth-roll choreography linked to real DOM positions (fully reversible!)
    if (hProg < 0.84) {
      // Stage 01 opening -> headline parting: Möbius approaches subtly from 1.00 to ~1.07 with gentle Y/Z roll
      const zoomT = reduced ? 0 : smootherstep(0.02, 0.78, hProg);
      centerFrac = heroCenterFrac;
      scale = lerp(1.0, heroEmphasisScale, zoomT);
      camAzDeltaDeg = lerp(0, -5, zoomT);
      camElDeltaDeg = lerp(0, 2.5, zoomT);
      scrollTurn = lerp(0, 0.14, zoomT);
      scrollRollZ = lerp(0, -0.095, zoomT) * rollAmp;
      activeIdx = 0;
    } else if (hProg < 1) {
      // Headline completely parted: smooth pull into depth (0.85 * dockScale) ready for Stage 02 approach
      const t = smootherstep(0.84, 1, hProg);
      centerFrac = lerp(heroCenterFrac, postExitCenterFrac, t);
      scale = reduced ? lerp(1, dockScale, t) : lerp(heroEmphasisScale, dockScale * 0.85, t);
      camAzDeltaDeg = lerp(-5, -6, t);
      camElDeltaDeg = lerp(2.5, 3, t);
      scrollTurn = lerp(0.14, 0.1, t);
      scrollRollZ = lerp(-0.095, -0.12, t) * rollAmp;
      activeIdx = 0;
    } else if (s2PinRect.top > 0) {
      // Phase 1 — Cinematic Entry Zoom from Depth (0.85 -> 1.00 of approved dockScale) with smooth deceleration
      const t = smootherstep(1, 0, s2PinTopFrac);
      centerFrac = lerp(postExitCenterFrac, dockCenterFrac, t);
      scale = reduced ? dockScale : lerp(dockScale * 0.85, dockScale, t);
      camAzDeltaDeg = lerp(-6, -10, t);
      camElDeltaDeg = lerp(3, 5, t);
      scrollTurn = lerp(0.1, 0.22, t);
      scrollRollZ = lerp(-0.12, 0, t) * rollAmp;
      activeIdx = t > 0.65 ? 1 : 0;
    } else if (s2Pin < 0.8) {
      // Phases 2, 3 & 4 — Composed Stage 02 Hold: rock-steady vertical anchor, whisper-subtle depth evolution while reading
      const readT = reduced ? 0 : smootherstep(0, 0.8, s2Pin);
      centerFrac = dockCenterFrac;
      scale = reduced ? dockScale : lerp(dockScale, dockScale * 1.03, readT);
      camAzDeltaDeg = lerp(-10, -12, readT);
      camElDeltaDeg = lerp(5, 5.5, readT);
      scrollTurn = lerp(0.22, 0.28, readT);
      scrollRollZ = lerp(0, 0.045, readT) * rollAmp;
      activeIdx = 1;
    } else if (s2Pin < 1) {
      // Phase 5 — Smooth accelerating launch out of Stage 02 hold (continuous C1 velocity into Stage 03 -> 04)
      const u = clamp01((s2Pin - 0.8) / 0.2);
      const t = u * u;
      centerFrac = lerp(dockCenterFrac, s2ExitCenterFrac, t);
      offsetXVw = 0;
      scale = reduced ? dockScale : lerp(dockScale * 1.03, dockScale * 1.06, t);
      const activeCenterY = centerFrac * vh;
      brightness = lerp(1, isNarrow ? 0.38 : 0.48, dimForRect(s3Rect, activeCenterY));
      camAzDeltaDeg = lerp(-12, -18, t);
      camElDeltaDeg = lerp(5.5, 7.5, t);
      scrollTurn = lerp(0.28, 0.42, t);
      scrollRollZ = lerp(0.045, 0.105, t) * rollAmp;
      activeIdx = s2RevealingDone ? 1 : 0;
    } else {
      // ONE uninterrupted continuous downward depth journey across Stage 03 -> Stage 04 -> Enter the Möbius portal
      const baseCenterFrac = lerp(s2ExitCenterFrac, finalEndCenterFrac, postS2Prog);
      const baseOffsetXVw = driftX * Math.sin(postS2Prog * Math.PI);
      const settleT = smootherstep(0, 0.45, postS2Prog);
      const journeyScale = reduced ? dockScale : lerp(dockScale * 1.06, dockScale, settleT);

      // During portalProg (0 -> 1): smoothly center the Möbius, raise scale to wide aperture clearance,
      // restore full metallic brightness before the camera flies through its empty center.
      const centerPortalT = smootherstep(0, 0.34, portalProg);
      const portalTargetScale = isNarrow ? 0.94 : 1.02;
      const portalApproachScale = reduced
        ? dockScale
        : lerp(journeyScale, portalTargetScale, smootherstep(0.06, 0.46, portalProg));

      centerFrac = lerp(baseCenterFrac, 0.5, centerPortalT);
      offsetXVw = lerp(baseOffsetXVw, 0, centerPortalT);
      scale = portalProg > 0 ? portalApproachScale : journeyScale;

      const activeCenterY = centerFrac * vh;
      const textOverlap = Math.max(
        dimForRect(s3Rect, activeCenterY),
        dimForRect(s4Rect, activeCenterY)
      );
      const baseBrightness = lerp(1, isNarrow ? 0.38 : 0.48, textOverlap);
      brightness = lerp(baseBrightness, 1, smootherstep(0, 0.28, portalProg));
      camAzDeltaDeg = lerp(-18, -36, postS2Prog);
      camElDeltaDeg = lerp(7.5, 10.5, postS2Prog);
      scrollTurn = lerp(0.42, 1.02, postS2Prog) * lerp(1, 0.72, centerPortalT);
      const portalRoll = reduced
        ? 0
        : lerp(-0.09, 0.08, smootherstep(0.1, 0.55, portalProg)) *
          (1 - smootherstep(0.55, 0.85, portalProg));
      scrollRollZ = (portalProg > 0 ? portalRoll : lerp(0.105, -0.09, postS2Prog)) * rollAmp;
      activeIdx = s4T < 0.72 ? 3 : 2;
    }

    if (activeIdx !== lastStageIdxRef.current) {
      lastStageIdxRef.current = activeIdx;
      setActiveStageIndex(activeIdx);
    }

    const offsetYVh = toOffsetYPct(centerFrac);
    const choreo = choreoRef.current;
    choreo.offsetYVh = offsetYVh;
    choreo.offsetXVw = offsetXVw;
    choreo.scale = scale;
    choreo.brightness = brightness;
    choreo.camAzDeltaDeg = camAzDeltaDeg;
    choreo.camElDeltaDeg = camElDeltaDeg;
    choreo.scrollTurn = scrollTurn;
    choreo.scrollRollZ = reduced ? 0 : scrollRollZ;
    choreo.portalProgress = portalProg;

    // Hide sculpture once dark spatial exit finishes or solid #000000 Contents covers viewport
    const orbHidden = contentsTop <= 0 || portalProg >= 0.995 || heroRect.bottom <= -40;
    isOrbHiddenRef.current = orbHidden;
    isVisibleRef.current = !orbHidden && heroRect.top < vh;

    if (orbContainerRef.current) {
      orbContainerRef.current.style.visibility = orbHidden ? 'hidden' : 'visible';
      if (usingFallbackRef.current) {
        orbContainerRef.current.style.transform = `translate3d(${offsetXVw.toFixed(2)}vw, ${offsetYVh.toFixed(2)}%, 0) scale(${scale.toFixed(3)})`;
      }
    }
    if (orbHandleRef.current) {
      orbHandleRef.current.style.pointerEvents = orbHidden ? 'none' : 'auto';
    }
  }, []);

  // Measure real responsive wrapped lines for Stage 02 (no forced <br> line breaks)
  useLayoutEffect(() => {
    const measureEl = stage2TextRef.current;
    if (!measureEl) return;

    const updateLines = () => {
      const next = measureRenderedLines(measureEl, paragraphs[0]);
      setStage2Lines((prev) =>
        prev.length === next.length && prev.every((line, i) => line === next[i]) ? prev : next
      );
    };

    updateLines();
    const ro = new ResizeObserver(updateLines);
    ro.observe(measureEl);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(updateLines);
    }
    return () => ro.disconnect();
  }, [paragraphs]);

  // Re-sync Stage 02 line mask refs & Stage 03/04 word refs whenever lines or language update
  useEffect(() => {
    stage2LineWrapRefs.current.length = stage2Lines.length;
    stage2LineSharpRefs.current.length = stage2Lines.length;
    stage2LineEdgeRefs.current.length = stage2Lines.length;
    stage3WordRefs.current.length = stage3Words.length;
    stage4WordRefs.current.length = stage4Words.length;
    syncFromScroll();
  }, [stage2Lines, stage3Words, stage4Words, syncFromScroll]);

  // Keep Stage 03 & Stage 04 word-by-word spans aligned to one continuous vertical gradient
  useLayoutEffect(() => {
    const syncWordGradients = () => {
      const pairs: Array<[HTMLParagraphElement | null, Array<HTMLSpanElement | null>]> = [
        [stage3TextRef.current, stage3WordRefs.current],
        [stage4TextRef.current, stage4WordRefs.current],
      ];
      for (const [paragraphEl, wordEls] of pairs) {
        if (!paragraphEl) continue;
        // Use offsetHeight/offsetTop so gradient slices remain immune to CSS transform: scale()
        const totalH = Math.max(paragraphEl.offsetHeight, 1);
        for (const wordEl of wordEls) {
          if (!wordEl) continue;
          const relTop = wordEl.offsetTop;
          wordEl.style.backgroundSize = `100% ${totalH}px`;
          wordEl.style.backgroundPosition = `0px ${-relTop}px`;
        }
      }
    };

    syncWordGradients();
    const ro = new ResizeObserver(syncWordGradients);
    if (stage3TextRef.current) ro.observe(stage3TextRef.current);
    if (stage4TextRef.current) ro.observe(stage4TextRef.current);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(syncWordGradients);
    }
    return () => ro.disconnect();
  }, [stage3Words, stage4Words]);

  const handleCanvasFallback = useCallback(() => {
    usingFallbackRef.current = true;
    syncFromScroll();
  }, [syncFromScroll]);

  // Respect OS reduced-motion setting
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const navWithMem = navigator as Navigator & { deviceMemory?: number };
    lowPerfRef.current = typeof navWithMem.deviceMemory === 'number' && navWithMem.deviceMemory <= 4;
    syncFromScroll();

    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      syncFromScroll();
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [syncFromScroll]);

  // Subtle delayed entrance reveal for the hero tagline after the headline settles
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTaglineEntered(true);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      setTaglineEntered(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Keep choreography synchronized with scroll & resize
  useEffect(() => {
    let rafId = 0;
    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncFromScroll();
      });
    };

    syncFromScroll();
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    window.addEventListener('orientationchange', onScrollOrResize, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('orientationchange', onScrollOrResize);
    };
  }, [syncFromScroll]);

  // Direct ±90° X/Y drag rotation exclusively inside the sculpture hit-handle
  const handleOrbPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    g.active = true;
    g.pointerId = event.pointerId;
    g.lastX = event.clientX;
    g.lastY = event.clientY;
    g.lastTime = performance.now();
    orbDragRef.current.dragging = true;
    orbDragRef.current.velX = 0;
    orbDragRef.current.velY = 0;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
    }
  }, []);

  const handleOrbPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || event.pointerId !== g.pointerId) return;

    const now = performance.now();
    const dt = Math.max((now - g.lastTime) / 1000, 0.008);
    const dx = event.clientX - g.lastX;
    const dy = event.clientY - g.lastY;
    const sensitivity = event.pointerType === 'touch' ? 0.0095 : 0.0075;

    const dRotY = dx * sensitivity;
    const dRotX = dy * sensitivity;

    orbDragRef.current.rotY = clamp(orbDragRef.current.rotY + dRotY, -MAX_ORB_ROT, MAX_ORB_ROT);
    orbDragRef.current.rotX = clamp(orbDragRef.current.rotX + dRotX, -MAX_ORB_ROT, MAX_ORB_ROT);
    orbDragRef.current.velY = dRotY / dt;
    orbDragRef.current.velX = dRotX / dt;

    g.lastX = event.clientX;
    g.lastY = event.clientY;
    g.lastTime = now;
  }, []);

  const handleOrbPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.active || event.pointerId !== g.pointerId) return;
    g.active = false;
    orbDragRef.current.dragging = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if capture was already released
    }
  }, []);

  return (
    <section
      ref={heroSectionRef}
      id="philosophy-hero"
      aria-label="The Philosophy — Electric Obsidian"
      data-hero-stage={activeStageIndex + 1}
      className="relative z-[1] bg-[#000000]"
    >
      {/* ONE persistent 3D WebGL scene traveling smoothly down through the real editorial document */}
      <div className="pointer-events-none fixed inset-0 z-[1] flex items-center justify-center overflow-hidden">
        <div
          ref={orbContainerRef}
          className="relative flex h-full w-full items-center justify-center will-change-transform"
        >
          <ElectricObsidianCanvas
            choreoRef={choreoRef}
            isOrbHiddenRef={isOrbHiddenRef}
            orbDragRef={orbDragRef}
            orbContainerRef={orbContainerRef}
            orbHandleRef={orbHandleRef}
            isVisibleRef={isVisibleRef}
            onFrame={syncFromScroll}
            onFallback={handleCanvasFallback}
          />

          <div
            ref={orbHandleRef}
            onPointerDown={handleOrbPointerDown}
            onPointerMove={handleOrbPointerMove}
            onPointerUp={handleOrbPointerUp}
            onPointerCancel={handleOrbPointerUp}
            role="presentation"
            className="pointer-events-auto absolute h-[38%] max-h-[380px] w-[66vw] max-w-[340px] cursor-grab rounded-[36%] [touch-action:none] active:cursor-grabbing"
          />
        </div>
      </div>

      {/* 1. STAGE 01 — PINNED HEADLINE EXIT (left-aligned editorial lockup: "The Mind Behind" / inset "the Work") */}
      <div ref={heroPinTrackRef} className="relative h-[195svh]">
        <header
          ref={heroHeaderRef}
          data-stage-band="1"
          className="pointer-events-none sticky top-0 z-20 flex h-[100svh] flex-col justify-between overflow-x-clip"
        >
          <div className="shrink-0" aria-hidden="true">
            <SectionHeaderRow>
              <span />
            </SectionHeaderRow>
          </div>

          <div className="mx-auto w-full max-w-7xl px-6 pb-[7.5svh] sm:pb-[7svh] md:px-12 lg:px-20 lg:pb-[6svh]">
            <h1 className="flex w-full flex-col items-start drop-shadow-[0_8px_32px_rgba(0,0,0,0.92)]">
              <span
                ref={headlineLeadRef}
                className="philosophy-hero-lead block self-start whitespace-nowrap text-left text-[clamp(2rem,8.5vw,6.8rem)]"
              >
                {PHILOSOPHY_HERO.headlineLead}
              </span>
              <span
                ref={headlineEmphasisRef}
                className="philosophy-hero-emphasis mt-[0.04em] block self-start whitespace-nowrap pl-[0.15em] text-left text-[clamp(1.75rem,7.2vw,5.6rem)]"
              >
                {PHILOSOPHY_HERO.headlineEmphasis}
              </span>
            </h1>
            <p
              ref={taglineRef}
              className="philosophy-type mt-[clamp(1.1rem,2.2svh,1.75rem)] max-md:mt-[calc(clamp(1.1rem,2.2svh,1.75rem)+10px)] max-w-[54ch] text-left text-[clamp(0.9375rem,0.3vw+0.86rem,1.0625rem)] font-normal not-italic leading-[1.58] text-[#F4F1F8]/[0.84] drop-shadow-[0_4px_18px_rgba(0,0,0,0.92)]"
            >
              <span
                style={{
                  opacity: taglineEntered ? 1 : 0,
                  filter: taglineEntered ? 'blur(0px)' : 'blur(6px)',
                  transform: taglineEntered ? 'translate3d(0, 0, 0)' : 'translate3d(0, 6px, 0)',
                  transition:
                    'opacity 760ms cubic-bezier(0.22, 1, 0.36, 1) 260ms, filter 780ms cubic-bezier(0.22, 1, 0.36, 1) 260ms, transform 760ms cubic-bezier(0.22, 1, 0.36, 1) 260ms',
                }}
                className="block motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!opacity-100 motion-reduce:!transition-none"
              >
                {PHILOSOPHY_HERO.tagline[language]}
              </span>
            </p>
          </div>
        </header>
      </div>

      {/* 2. STAGE 02 — PINNED FIRST NARRATIVE (continuous L->R feathered reveal with moving edge blur) */}
      <div
        ref={stage2PinTrackRef}
        data-stage-band="2"
        className="relative h-[225svh]"
      >
        <div className="pointer-events-none sticky top-0 z-20 flex h-[100svh] w-full flex-col justify-start pt-[56svh] sm:pt-[57svh]">
          <div className="mx-auto w-full max-w-7xl px-6 md:px-12 lg:px-20">
            <div
              ref={stage2BlockRef}
              className="relative w-full max-w-full origin-left sm:max-w-[560px] md:max-w-[640px] lg:max-w-[740px] xl:max-w-[820px]"
            >
              {/* Invisible layout & accessible paragraph matching exact native wrapping */}
              <p
                ref={stage2TextRef}
                className="w-full text-left text-[clamp(1.05rem,4.1vw,1.38rem)] font-normal leading-[1.36] tracking-[-0.02em] text-transparent select-none [font-family:var(--font-sans)] sm:text-[clamp(1.3rem,2.6vw,1.72rem)] sm:leading-[1.32] lg:text-[clamp(1.35rem,min(2vw,3.3vh),2rem)] lg:leading-[1.3]"
              >
                {paragraphs[0]}
              </p>

              {/* Dynamic real-line layers: strictly hidden ahead, soft 4.2px blur at edge, razor sharp behind */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 w-full text-left text-[clamp(1.05rem,4.1vw,1.38rem)] font-normal leading-[1.36] tracking-[-0.02em] text-[#EDEAF4] [font-family:var(--font-sans)] sm:text-[clamp(1.3rem,2.6vw,1.72rem)] sm:leading-[1.32] lg:text-[clamp(1.35rem,min(2vw,3.3vh),2rem)] lg:leading-[1.3]"
              >
                {stage2Lines.map((line, idx) => {
                  const gradientSliceStyle = {
                    backgroundSize: `100% ${stage2Lines.length * 100}%`,
                    backgroundPosition: `0% ${
                      stage2Lines.length > 1 ? (idx / (stage2Lines.length - 1)) * 100 : 0
                    }%`,
                  };
                  return (
                    <span
                      key={`${language}-l2-${idx}`}
                      ref={(el) => {
                        stage2LineWrapRefs.current[idx] = el;
                      }}
                      className="relative block whitespace-nowrap"
                      style={{ transform: `translate3d(0, ${STAGE2_LINE_LIFT_PX}px, 0)` }}
                    >
                      <span
                        ref={(el) => {
                          stage2LineSharpRefs.current[idx] = el;
                        }}
                        className="reflection-gradient-text block"
                        style={{ opacity: 0, ...gradientSliceStyle }}
                      >
                        {line}
                      </span>
                      <span
                        ref={(el) => {
                          stage2LineEdgeRefs.current[idx] = el;
                        }}
                        className="reflection-gradient-text pointer-events-none absolute inset-0 block"
                        style={{
                          opacity: 0,
                          filter: `blur(${STAGE2_EDGE_BLUR_PX}px)`,
                          ...gradientSliceStyle,
                        }}
                      >
                        {line}
                      </span>
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 3. STAGE 03 — SECOND NARRATIVE (scroll-synchronized word-by-word blur-to-focus as 3D object passes through) */}
      <div
        ref={stage3BandRef}
        data-stage-band="3"
        className="pointer-events-none relative z-20 mx-auto w-full max-w-7xl px-6 pt-[22svh] pb-[48svh] sm:pt-[24svh] sm:pb-[52svh] md:px-12 lg:px-20"
      >
        <p
          ref={stage3TextRef}
          className="relative w-full max-w-full origin-left text-left text-[clamp(1.02rem,3.9vw,1.34rem)] font-normal leading-[1.36] tracking-[-0.02em] text-[#EDEAF4] [font-family:var(--font-sans)] sm:max-w-[600px] sm:text-[clamp(1.28rem,2.5vw,1.68rem)] sm:leading-[1.32] md:max-w-[660px] lg:max-w-[780px] lg:text-[clamp(1.32rem,min(1.95vw,3.2vh),1.92rem)] lg:leading-[1.3] xl:max-w-[840px]"
        >
          {stage3Words.map((word, idx) => (
            <span key={`${language}-s3w-${idx}`}>
              <span
                ref={(el) => {
                  stage3WordRefs.current[idx] = el;
                }}
                className="reflection-gradient-text inline-block"
                style={{
                  opacity: STAGE3_WORD_BASE_OPACITY,
                  filter: `blur(${STAGE3_WORD_BLUR_MAX_PX}px)`,
                }}
              >
                {word}
              </span>
              {idx < stage3Words.length - 1 ? ' ' : null}
            </span>
          ))}
        </p>
      </div>

      {/* 4. STAGE 04 — FINAL NARRATIVE (same scroll-synchronized word-by-word blur-to-focus as 3D object passes through) */}
      <div
        ref={stage4BandRef}
        data-stage-band="4"
        className="pointer-events-none relative z-20 mx-auto w-full max-w-7xl px-6 pb-[22svh] sm:pb-[24svh] md:px-12 lg:px-20"
      >
        <p
          ref={stage4TextRef}
          className="relative w-full max-w-full origin-left text-left text-[clamp(1.05rem,4.1vw,1.38rem)] font-normal leading-[1.36] tracking-[-0.02em] text-[#EDEAF4] [font-family:var(--font-sans)] sm:max-w-[560px] sm:text-[clamp(1.3rem,2.6vw,1.72rem)] sm:leading-[1.32] md:max-w-[640px] lg:max-w-[740px] lg:text-[clamp(1.35rem,min(2vw,3.3vh),2rem)] lg:leading-[1.3] xl:max-w-[820px]"
        >
          {stage4Words.map((word, idx) => (
            <span key={`${language}-s4w-${idx}`}>
              <span
                ref={(el) => {
                  stage4WordRefs.current[idx] = el;
                }}
                className="reflection-gradient-text inline-block"
                style={{
                  opacity: STAGE3_WORD_BASE_OPACITY,
                  filter: `blur(${STAGE3_WORD_BLUR_MAX_PX}px)`,
                }}
              >
                {word}
              </span>
              {idx < stage4Words.length - 1 ? ' ' : null}
            </span>
          ))}
        </p>
      </div>

      {/* 5. ENTER THE MÖBIUS — Native scroll spatial runway carrying the camera through the central aperture into #contents */}
      <div
        ref={portalTrackRef}
        data-portal-track="true"
        aria-hidden="true"
        className="pointer-events-none relative h-[235svh] w-full sm:h-[265svh]"
      />
    </section>
  );
}
