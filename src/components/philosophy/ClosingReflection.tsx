import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PHILOSOPHY_CLOSING, type LanguageCode } from '../../data/philosophy';
import {
  ElectricObsidianCanvas,
  type HeroChoreographyState,
  type OrbDragState,
} from './hero/ElectricObsidianCanvas';

gsap.registerPlugin(ScrollTrigger);
if (typeof window !== 'undefined') {
  ScrollTrigger.config({ ignoreMobileResize: true });
}

interface ClosingReflectionProps {
  language: LanguageCode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** C1-continuous monotonic ease with zero velocity at both endpoints and zero overshoot. */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

const MAX_ORB_ROT = Math.PI / 2; // ±90 degrees on both X and Y axes

// Continuous optical L->R focus-sweep constants per measured visual line
const LINE_STEP_RATIO = 0.56;
const EDGE_WIDTH_PCT = 18;
const MUTED_OPACITY = 0.34;
const MUTED_BLUR_PX = 4.2;
const EDGE_BLUR_PX = 3.2;
const LIFT_PX = 6.5;

const UNIFIED_TYPOGRAPHY_CLASS =
  'philosophy-type closing-editorial-text w-full max-w-[58ch] text-[clamp(0.96875rem,0.16vw+0.92rem,1.0625rem)] font-normal leading-[1.62] tracking-[-0.008em] text-[#F4F1F8] sm:leading-[1.64]';

interface ZoneMetrics {
  baseScale: number;
  rightOffsetXVw: number;
}

function getZoneMetrics(vw: number): ZoneMetrics {
  if (vw < 640) {
    return { baseScale: 0.96, rightOffsetXVw: 6 };
  }
  if (vw < 1024) {
    return { baseScale: 0.98, rightOffsetXVw: 7.5 };
  }
  return { baseScale: 1.0, rightOffsetXVw: 9 };
}

/**
 * Matches ElectricObsidianCanvas.computeFittedCamZ projection math to estimate
 * the rendered Möbius ribbon height as a % of stage height for safe gap drift bounds.
 */
function estimateRibbonHeightPct(vw: number, vh: number, scale: number): number {
  const aspect = Math.max(vw / Math.max(vh, 1), 0.35);
  const fitHeightZ = 13.532; // 2.55 / (tan(18deg) * 0.58)
  const fitWidthZ = 2.55 / (Math.tan((18 * Math.PI) / 180) * aspect * 0.84);
  const dist = Math.max(fitHeightZ, fitWidthZ, 12.2);
  // Exact projected fraction of viewport height at fitHeightZ is 48.8%
  return (48.8 * (fitHeightZ / dist)) * scale;
}

function getClosingScrollDistance(colShiftPx = 0): number {
  if (typeof window === 'undefined') return 1900;
  const vh = Math.max(window.innerHeight, 520);
  const vw = Math.max(window.innerWidth, 320);
  const extraContentScroll = Math.round(colShiftPx * 1.15);
  if (vw < 640) {
    return Math.round(clamp(vh * 2.05, 1250, 1950)) + extraContentScroll;
  }
  if (vw < 1024) {
    return Math.round(clamp(vh * 2.35, 1700, 2400)) + extraContentScroll;
  }
  return Math.round(clamp(vh * 2.5, 1800, 2500)) + extraContentScroll;
}

interface ClosingLayout {
  stageH: number;
  textBlockH: number;
  colShiftPx: number;
  colStartY: number;
  colEndY: number;
  finalEndY: number;
  runwayPx: number;
}

/**
 * Single source of truth computing content-aware closing composition geometry
 * for both EN and ID so the complete text, full-size 3D object, and editorial
 * breathing runway before the footer fit naturally without clipping or shrinking.
 */
function computeClosingLayout(vw: number, stageH: number, textBlockH: number): ClosingLayout {
  const m = getZoneMetrics(vw);
  const topPad = clamp(stageH * 0.072, 42, 76);
  const textToObjectGap = clamp(stageH * 0.052, 34, 62);
  const objectToBottomPad = clamp(stageH * 0.092, 64, 96);

  // Full intended 3D object height — never artificially shrunk
  const ribbonHeightPx = (estimateRibbonHeightPct(vw, stageH, m.baseScale) / 100) * stageH;

  const neededCompositionH =
    topPad + textBlockH + textToObjectGap + ribbonHeightPx + objectToBottomPad;

  const colShiftPx = Math.max(0, neededCompositionH - stageH);
  const colStartY = topPad;
  const colEndY = colStartY - colShiftPx;

  const finalTextBottomY = colEndY + textBlockH;
  const minCenterY = finalTextBottomY + textToObjectGap + ribbonHeightPx * 0.5;
  const openBottomY = stageH - objectToBottomPad;
  const laneCenterY = (finalTextBottomY + textToObjectGap * 0.5 + openBottomY) * 0.5;
  const finalCenterY = colShiftPx > 0 ? minCenterY : Math.max(minCenterY, laneCenterY);
  const finalEndY = ((finalCenterY - stageH * 0.5) / stageH) * 100;

  // Dedicated OLED-black editorial breathing runway below the pinned stage before the footer
  const baseRunwayPx = clamp(stageH * 0.34, 240, 380);
  const runwayPx = Math.round(baseRunwayPx + clamp(colShiftPx * 0.18, 0, 64));

  return {
    stageH,
    textBlockH,
    colShiftPx,
    colStartY,
    colEndY,
    finalEndY,
    runwayPx,
  };
}

interface LayoutMetrics {
  stageH: number;
  textBlockH: number;
  colShiftPx: number;
  runwayPx: number;
}

interface ParagraphLineRefs {
  measure: HTMLParagraphElement | null;
  lineCount: number;
  wraps: Array<HTMLSpanElement | null>;
  muteds: Array<HTMLSpanElement | null>;
  edges: Array<HTMLSpanElement | null>;
  sharps: Array<HTMLSpanElement | null>;
}

function emptyParagraphRefs(): ParagraphLineRefs {
  return {
    measure: null,
    lineCount: 0,
    wraps: [],
    muteds: [],
    edges: [],
    sharps: [],
  };
}

/**
 * Splits a rendered paragraph into exact visual lines using Range.getClientRects(),
 * preserving native responsive wrapping without forced breaks or artificial hyphens.
 */
function measureRenderedLines(el: HTMLElement | null, text: string): string[] {
  if (!el || typeof document === 'undefined') return [text];
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return [text];

  const range = document.createRange();
  const wordMatches = Array.from(text.matchAll(/\S+/g));
  if (wordMatches.length === 0) return [text];

  const style = window.getComputedStyle(el);
  const lineH = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.6 || 24;

  const rawLines: string[] = [];
  let currentWords: string[] = [];
  let currentTop = -Infinity;

  const pushLine = () => {
    if (currentWords.length > 0) {
      rawLines.push(currentWords.join(' '));
      currentWords = [];
    }
  };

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
      pushLine();
      currentTop = top;
      currentWords.push(word);
    } else {
      currentWords.push(word);
    }
  }

  pushLine();
  return rawLines.length > 0 ? rawLines : [text];
}

function linesEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Continuous left-to-right optical blur-to-focus reveal across measured visual lines.
 * - Unrevealed portion: softly blurred & subdued charcoal contrast (structurally present).
 * - Moving front: narrow soft focus transition band.
 * - Revealed portion: locked razor-sharp and bright so earlier lines stay readable.
 */
function applyParagraphOpticalWipe(
  refs: ParagraphLineRefs,
  progress: number,
  mutedOpacity: number,
  mutedBlurPx: number,
  edgeBlurPx: number,
  liftPx: number,
  reducedMotion: boolean
) {
  const count = refs.lineCount;
  if (count === 0) return;

  const slotDur = 1 / (1 + (count - 1) * LINE_STEP_RATIO);
  const slotStep = slotDur * LINE_STEP_RATIO;

  for (let i = 0; i < count; i += 1) {
    const wrap = refs.wraps[i];
    const muted = refs.muteds[i];
    const edge = refs.edges[i];
    const sharp = refs.sharps[i];
    if (!wrap || !muted || !edge || !sharp) continue;

    if (reducedMotion) {
      wrap.style.transform = 'none';
      wrap.style.willChange = 'auto';
      muted.style.opacity = '0';
      muted.style.webkitMaskImage = 'none';
      muted.style.maskImage = 'none';
      edge.style.opacity = '0';
      edge.style.webkitMaskImage = 'none';
      edge.style.maskImage = 'none';
      sharp.style.opacity = '1';
      sharp.style.webkitMaskImage = 'none';
      sharp.style.maskImage = 'none';
      continue;
    }

    const raw = clamp01((progress - i * slotStep) / slotDur);

    if (raw <= 0.002) {
      wrap.style.transform = liftPx > 0 ? `translate3d(0, ${liftPx}px, 0)` : 'none';
      wrap.style.willChange = 'auto';
      muted.style.opacity = mutedOpacity.toFixed(3);
      muted.style.filter = `blur(${mutedBlurPx}px)`;
      muted.style.webkitMaskImage = 'none';
      muted.style.maskImage = 'none';
      edge.style.opacity = '0';
      edge.style.webkitMaskImage = 'none';
      edge.style.maskImage = 'none';
      sharp.style.opacity = '0';
      sharp.style.webkitMaskImage = 'none';
      sharp.style.maskImage = 'none';
      continue;
    }

    if (raw >= 0.998) {
      wrap.style.transform = 'none';
      wrap.style.willChange = 'auto';
      muted.style.opacity = '0';
      muted.style.webkitMaskImage = 'none';
      muted.style.maskImage = 'none';
      edge.style.opacity = '0';
      edge.style.webkitMaskImage = 'none';
      edge.style.maskImage = 'none';
      sharp.style.opacity = '1';
      sharp.style.webkitMaskImage = 'none';
      sharp.style.maskImage = 'none';
      continue;
    }

    if (liftPx > 0) {
      const riseT = smootherstep(0, 0.72, raw);
      const liftY = (1 - riseT) * liftPx;
      wrap.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0)`;
      wrap.style.willChange = 'transform';
    } else {
      wrap.style.transform = 'none';
      wrap.style.willChange = 'auto';
    }

    const sharpEnd = lerp(-EDGE_WIDTH_PCT, 108, raw);
    const edgeEnd = sharpEnd + EDGE_WIDTH_PCT;

    const sharpMask = `linear-gradient(90deg, #000000 0%, #000000 ${sharpEnd.toFixed(1)}%, transparent ${edgeEnd.toFixed(1)}%)`;
    sharp.style.opacity = '1';
    sharp.style.webkitMaskImage = sharpMask;
    sharp.style.maskImage = sharpMask;

    const mutedMask = `linear-gradient(90deg, transparent 0%, transparent ${(sharpEnd + 2).toFixed(1)}%, #000000 ${(edgeEnd + 4).toFixed(1)}%, #000000 100%)`;
    muted.style.opacity = mutedOpacity.toFixed(3);
    muted.style.filter = `blur(${mutedBlurPx}px)`;
    muted.style.webkitMaskImage = mutedMask;
    muted.style.maskImage = mutedMask;

    const b0 = sharpEnd - 6;
    const b1 = sharpEnd + 4;
    const b2 = edgeEnd - 2;
    const b3 = edgeEnd + 9;
    const edgeFade = Math.sin(raw * Math.PI);
    const edgeMask = `linear-gradient(90deg, transparent ${b0.toFixed(1)}%, #000000 ${b1.toFixed(1)}%, #000000 ${b2.toFixed(1)}%, transparent ${b3.toFixed(1)}%)`;
    edge.style.opacity = (0.9 * edgeFade + 0.06).toFixed(3);
    edge.style.filter = `blur(${edgeBlurPx}px)`;
    edge.style.webkitMaskImage = edgeMask;
    edge.style.maskImage = edgeMask;
  }
}

export function ClosingReflection({ language }: ClosingReflectionProps) {
  const combinedText = useMemo(
    () => PHILOSOPHY_CLOSING.paragraphs[language].join(' '),
    [language]
  );
  const [lines, setLines] = useState<string[]>(() => [combinedText]);
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const copyColumnRef = useRef<HTMLDivElement | null>(null);
  const textBlockRef = useRef<HTMLDivElement | null>(null);
  const gapSpacerRef = useRef<HTMLDivElement | null>(null);
  const footerRunwayRef = useRef<HTMLDivElement | null>(null);
  const visualWrapRef = useRef<HTMLDivElement | null>(null);
  const orbContainerRef = useRef<HTMLDivElement | null>(null);
  const orbHandleRef = useRef<HTMLDivElement | null>(null);
  const paraRef = useRef<ParagraphLineRefs>(emptyParagraphRefs());
  const layoutMetricsRef = useRef<LayoutMetrics>({
    stageH: 800,
    textBlockH: 280,
    colShiftPx: 0,
    runwayPx: 272,
  });
  const lastProgressRef = useRef(0);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const lastStageSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const isOrbHiddenRef = useRef(true);
  const isVisibleRef = useRef(false);
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;

  // Starts strictly above the upper section boundary before Stage 01 entrance
  const choreoRef = useRef<HeroChoreographyState>({
    offsetYVh: -90,
    offsetXVw: 9,
    scale: 0.86,
    brightness: 0.72,
    camAzDeltaDeg: -16,
    camElDeltaDeg: 8,
    scrollTurn: 0.3,
  });

  const orbDragRef = useRef<OrbDragState>({
    rotX: 0,
    rotY: 0,
    velX: 0,
    velY: 0,
    dragging: false,
  });

  const gestureRef = useRef<{
    dragging: boolean;
    hovering: boolean;
    pointerId: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    suppressHoverUntilReenter: boolean;
  }>({
    dragging: false,
    hovering: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    lastTime: 0,
    suppressHoverUntilReenter: false,
  });

  // Pre-warm the existing hero 3D renderer only when the visitor approaches the closing section
  const [mountCanvas, setMountCanvas] = useState(false);

  const remeasureLayout = useCallback(() => {
    const stageEl = stageRef.current;
    const textBlockEl = textBlockRef.current;
    if (!stageEl || !textBlockEl) return;

    const vw = typeof window !== 'undefined' ? Math.max(window.innerWidth, 320) : 1280;
    const stageH = Math.max(stageEl.getBoundingClientRect().height, 420);
    const textBlockH = Math.max(textBlockEl.getBoundingClientRect().height, 140);
    const layout = computeClosingLayout(vw, stageH, textBlockH);

    layoutMetricsRef.current = {
      stageH: layout.stageH,
      textBlockH: layout.textBlockH,
      colShiftPx: layout.colShiftPx,
      runwayPx: layout.runwayPx,
    };

    if (footerRunwayRef.current) {
      footerRunwayRef.current.style.height = `${layout.runwayPx}px`;
    }
  }, []);

  const remeasureLines = useCallback(() => {
    const measured = measureRenderedLines(paraRef.current.measure, combinedText);
    setLines((prev) => (linesEqual(prev, measured) ? prev : measured));
  }, [combinedText]);

  // Synchronized pinned choreography preserving the approved 3D emergence, hold, and downward exit
  // with ONE single continuous closing paragraph and one uninterrupted optical reveal:
  // 0.00 -> 0.28: 3D object emerges smoothly from behind the upper boundary downward toward its lane.
  // 0.14 -> 0.94: Continuous L->R optical blur-to-focus reveal across the entire unified paragraph.
  // 0.44 -> 0.62: Temporary resting hold — complete 3D object poised cleanly inside its reserved visual lane.
  // 0.62 -> 0.98: 3D object resumes its synchronized downward trajectory strictly below the paragraph.
  // 0.94 -> 1.00: Final balanced settle; scrolling upward reverses every phase naturally.
  const applyTimelineProgress = useCallback((rawProgress: number) => {
    // Strictly clamped, monotonic progress with clean endpoint locks to prevent overshoot or snap-back
    let p = clamp01(rawProgress);
    if (p <= 0.001) p = 0;
    else if (p >= 0.999) p = 1;
    lastProgressRef.current = p;

    const vw = typeof window !== 'undefined' ? Math.max(window.innerWidth, 320) : 1280;
    const m = getZoneMetrics(vw);
    const { stageH, textBlockH } = layoutMetricsRef.current;
    const choreo = choreoRef.current;
    const wrap = visualWrapRef.current;
    const copyCol = copyColumnRef.current;

    if (reducedMotionRef.current) {
      choreo.offsetYVh = 0;
      choreo.offsetXVw = m.rightOffsetXVw;
      choreo.scale = m.baseScale;
      choreo.brightness = 0.98;
      choreo.camAzDeltaDeg = 0;
      choreo.camElDeltaDeg = 0;
      choreo.scrollTurn = 0;
      isVisibleRef.current = true;
      isOrbHiddenRef.current = false;
      if (copyCol) {
        copyCol.style.transform = 'none';
        copyCol.style.willChange = 'auto';
      }
      if (wrap) {
        wrap.style.opacity = '1';
        wrap.style.filter = 'none';
        wrap.style.willChange = 'auto';
      }
      applyParagraphOpticalWipe(
        paraRef.current,
        1,
        MUTED_OPACITY,
        MUTED_BLUR_PX,
        EDGE_BLUR_PX,
        0,
        true
      );
      return;
    }

    // Keep the unified editorial reflection cleanly framed in the upper zone.
    // Content-aware vertical layout preserving the full intended 3D object size (never shrunk)
    const layout = computeClosingLayout(vw, stageH, textBlockH);
    const shiftT = smoothstep(0.52, 0.94, p);
    const colY =
      shiftT <= 0.001
        ? layout.colStartY
        : shiftT >= 0.999
          ? layout.colEndY
          : lerp(layout.colStartY, layout.colEndY, shiftT);

    if (copyCol) {
      copyCol.style.transform = `translate3d(0, ${colY.toFixed(2)}px, 0)`;
      copyCol.style.willChange =
        layout.colShiftPx > 0 && shiftT > 0.001 && shiftT < 0.999 ? 'transform' : 'auto';
    }

    // Single continuous typography reveal progress [0..1] (unchanged timing & curve)
    const textProg = clamp01((p - 0.14) / 0.80);

    // Preserved starting position, downward trajectory, and unobstructed final resting position
    const emergeStartY = -92;
    const finalEndY = layout.finalEndY;

    // Monotonic C1-continuous vertical journey across [0.00..1.00] with zero velocity at every stop:
    // - Pre-reveal (p 0.00->0.14): smooth emergence (0% -> 10%), decelerating cleanly to 0 velocity
    // - Phase 1 (p 0.14->0.492, textProg 0.00->0.44): gradual descent (10% -> 46%), stops softly at 0 velocity
    // - Hold (p 0.492->0.620, textProg 0.44->0.60): strictly stationary at 46% (no drift, no rebound)
    // - Phase 2 (p 0.620->1.000): one continuous deceleration curve (46% -> 100%), stopping smoothly at 0 velocity
    let travelU: number;
    if (p <= 0) {
      travelU = 0;
    } else if (p < 0.14) {
      travelU = smoothstep(0.0, 0.14, p) * 0.1;
    } else if (p < 0.492) {
      travelU = 0.1 + smootherstep(0.14, 0.492, p) * 0.36;
    } else if (p <= 0.62) {
      travelU = 0.46;
    } else if (p < 1) {
      travelU = 0.46 + smoothstep(0.62, 1.0, p) * 0.54;
    } else {
      travelU = 1;
    }

    const targetYVh = lerp(emergeStartY, finalEndY, travelU);

    // Preserve approved rotation progression smoothly with zero overshoot
    const enterT = smoothstep(0.0, 0.492, p);
    const holdDriftT = smoothstep(0.492, 0.62, p);
    const resumeDownT = smoothstep(0.62, 1.0, p);

    choreo.offsetYVh = targetYVh;
    choreo.offsetXVw = m.rightOffsetXVw; // Approved right-shifted horizontal alignment preserved
    choreo.scale = lerp(m.baseScale * 0.86, m.baseScale, smoothstep(0.0, 0.92, travelU));

    // Stay softly dimmed & diffused while gliding behind readable text,
    // locking at crisp full brightness (1.0) as the object enters the open lane below the paragraph.
    const clarityT = smoothstep(0.58, 0.9, p);
    choreo.brightness = lerp(0.7, 1.0, clarityT);
    choreo.camAzDeltaDeg = lerp(-16, 0, enterT) + holdDriftT * 4 + resumeDownT * 6;
    choreo.camElDeltaDeg = lerp(8, 0, enterT) - resumeDownT * 3;
    choreo.scrollTurn = lerp(0.32, 0, enterT) - holdDriftT * 0.06 - resumeDownT * 0.14;

    const wrapOpacity = smootherstep(0.0, 0.16, p);
    const wrapBlur = (1 - clarityT) * 4.5;
    const active = wrapOpacity > 0.002;
    isVisibleRef.current = active;
    isOrbHiddenRef.current = !active;

    if (wrap) {
      if (wrapOpacity <= 0.002) {
        wrap.style.opacity = '0';
        wrap.style.filter = 'none';
        wrap.style.willChange = 'auto';
      } else if (wrapOpacity >= 0.998 && wrapBlur < 0.08) {
        wrap.style.opacity = '1';
        wrap.style.filter = 'none';
        wrap.style.willChange = 'auto';
      } else {
        wrap.style.opacity = wrapOpacity.toFixed(3);
        wrap.style.filter = wrapBlur < 0.08 ? 'none' : `blur(${wrapBlur.toFixed(2)}px)`;
        wrap.style.willChange = 'opacity, filter';
      }
    }

    // Single continuous L->R optical blur-to-focus reveal across the entire merged paragraph (unchanged)
    applyParagraphOpticalWipe(
      paraRef.current,
      textProg,
      MUTED_OPACITY,
      MUTED_BLUR_PX,
      EDGE_BLUR_PX,
      LIFT_PX,
      false
    );
  }, []);

  // Re-measure lines and layout geometry immediately on mount / language switch
  useLayoutEffect(() => {
    remeasureLines();
  }, [remeasureLines]);

  useLayoutEffect(() => {
    remeasureLayout();
    applyTimelineProgress(lastProgressRef.current);
  }, [lines, remeasureLayout, applyTimelineProgress]);

  // Respect OS reduced-motion setting
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Pre-warm the existing hero 3D canvas quietly as the visitor nears the end of Ten Principles
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setMountCanvas(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setMountCanvas(true);
          observer.disconnect();
        }
      },
      { rootMargin: '900px 0px 200px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Pinned full-viewport GSAP ScrollTrigger — 1:1 monotonic scrub eliminates delayed catch-up,
  // overshoot, and backward snapping; 3D canvas applies restrained critically damped smoothing.
  useLayoutEffect(() => {
    if (reducedMotion) {
      triggerRef.current = null;
      remeasureLayout();
      applyTimelineProgress(1);
      return;
    }

    const sectionEl = sectionRef.current;
    const stageEl = stageRef.current;
    if (!sectionEl || !stageEl) return;

    const ctx = gsap.context(() => {
      const trigger = ScrollTrigger.create({
        trigger: stageEl,
        pin: stageEl,
        pinSpacing: true,
        start: 'top top',
        end: () => `+=${getClosingScrollDistance(layoutMetricsRef.current.colShiftPx)}`,
        scrub: true,
        onRefresh: (self) => {
          remeasureLayout();
          applyTimelineProgress(self.progress);
        },
        onEnter: (self) => applyTimelineProgress(self.progress),
        onEnterBack: (self) => applyTimelineProgress(self.progress),
        onLeave: () => applyTimelineProgress(1),
        onLeaveBack: () => applyTimelineProgress(0),
        onUpdate: (self) => applyTimelineProgress(self.progress),
      });

      triggerRef.current = trigger;
      remeasureLayout();
      applyTimelineProgress(trigger.progress);
    }, sectionRef);

    return () => {
      triggerRef.current = null;
      ctx.revert();
    };
  }, [reducedMotion, remeasureLayout, applyTimelineProgress]);

  // Keep measured line breaks, layout geometry, and ScrollTrigger synced on genuine size changes only
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    const initialRect = stageEl.getBoundingClientRect();
    lastStageSizeRef.current = {
      w: Math.round(initialRect.width),
      h: Math.round(initialRect.height),
    };

    let rafId = 0;
    const syncLayout = (force = false) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const rect = stageEl.getBoundingClientRect();
        const w = Math.round(rect.width);
        const h = Math.round(rect.height);
        const prev = lastStageSizeRef.current;
        if (!force && Math.abs(w - prev.w) < 2 && Math.abs(h - prev.h) < 2) {
          return;
        }
        lastStageSizeRef.current = { w, h };

        remeasureLines();
        remeasureLayout();
        if (!reducedMotionRef.current) {
          ScrollTrigger.refresh();
          const liveProgress = triggerRef.current?.progress ?? lastProgressRef.current;
          applyTimelineProgress(liveProgress);
        } else {
          applyTimelineProgress(1);
        }
      });
    };

    const ro = new ResizeObserver(() => syncLayout(false));
    ro.observe(stageEl);

    let active = true;
    document.fonts?.ready.then(() => {
      if (active) syncLayout(true);
    });

    const onOrientationChange = () => syncLayout(true);
    window.addEventListener('orientationchange', onOrientationChange);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('orientationchange', onOrientationChange);
    };
  }, [remeasureLines, remeasureLayout, applyTimelineProgress]);

  // Refresh after EN | ID language switch (line count and height may change)
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      remeasureLines();
      remeasureLayout();
      if (!reducedMotionRef.current) {
        ScrollTrigger.refresh();
        const liveProgress = triggerRef.current?.progress ?? lastProgressRef.current;
        applyTimelineProgress(liveProgress);
      } else {
        applyTimelineProgress(1);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [language, remeasureLines, remeasureLayout, applyTimelineProgress]);

  // Direct ±90° X/Y touch & click-drag rotation plus smooth desktop cursor tracking
  const handleOrbPointerEnter = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && !reducedMotionRef.current) {
      const g = gestureRef.current;
      g.hovering = true;
      g.suppressHoverUntilReenter = false;
    }
  }, []);

  const handleOrbPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    g.dragging = true;
    g.suppressHoverUntilReenter = false;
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
    const drag = orbDragRef.current;

    if (g.dragging && event.pointerId === g.pointerId) {
      const now = performance.now();
      const dt = Math.max((now - g.lastTime) / 1000, 0.008);
      const dx = event.clientX - g.lastX;
      const dy = event.clientY - g.lastY;
      const sensitivity = event.pointerType === 'touch' ? 0.0095 : 0.0075;

      const dRotY = dx * sensitivity;
      const dRotX = dy * sensitivity;

      drag.rotY = clamp(drag.rotY + dRotY, -MAX_ORB_ROT, MAX_ORB_ROT);
      drag.rotX = clamp(drag.rotX + dRotX, -MAX_ORB_ROT, MAX_ORB_ROT);

      if (reducedMotionRef.current) {
        drag.velY = 0;
        drag.velX = 0;
      } else {
        drag.velY = drag.velY * 0.35 + (dRotY / dt) * 0.65;
        drag.velX = drag.velX * 0.35 + (dRotX / dt) * 0.65;
      }

      g.lastX = event.clientX;
      g.lastY = event.clientY;
      g.lastTime = now;
      return;
    }

    if (
      event.pointerType === 'mouse' &&
      !g.dragging &&
      !g.suppressHoverUntilReenter &&
      !reducedMotionRef.current
    ) {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      g.hovering = true;
      const nx = clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      const ny = clamp(((event.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      drag.dragging = true;
      drag.velX = 0;
      drag.velY = 0;
      drag.rotY = nx * MAX_ORB_ROT;
      drag.rotX = ny * MAX_ORB_ROT;
    }
  }, []);

  const handleOrbPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const g = gestureRef.current;
    if (!g.dragging || event.pointerId !== g.pointerId) return;
    g.dragging = false;
    if (event.pointerType === 'mouse') {
      g.suppressHoverUntilReenter = true;
      g.hovering = false;
    }
    orbDragRef.current.dragging = false;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if capture was already released
    }
  }, []);

  const handleOrbPointerLeave = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const g = gestureRef.current;
    g.hovering = false;
    g.suppressHoverUntilReenter = false;
    if (!g.dragging) {
      orbDragRef.current.dragging = false;
      orbDragRef.current.velX = 0;
      orbDragRef.current.velY = 0;
    }
  }, []);

  const renderUnifiedParagraph = () => {
    const refsEntry = paraRef.current;
    refsEntry.lineCount = lines.length;
    refsEntry.wraps.length = lines.length;
    refsEntry.muteds.length = lines.length;
    refsEntry.edges.length = lines.length;
    refsEntry.sharps.length = lines.length;

    return (
      <div className="pointer-events-auto relative">
        <p lang={language} className="sr-only">
          {combinedText}
        </p>

        <p
          ref={(el) => {
            paraRef.current.measure = el;
          }}
          lang={language}
          aria-hidden="true"
          className={`pointer-events-none invisible absolute left-0 top-0 m-0 w-full select-none ${UNIFIED_TYPOGRAPHY_CLASS}`}
        >
          {combinedText}
        </p>

        <div
          lang={language}
          aria-hidden="true"
          className={`m-0 ${UNIFIED_TYPOGRAPHY_CLASS}`}
        >
          {lines.map((line, lineIdx) => {
            const isJustifiedLine =
              lineIdx < lines.length - 1 && line.trim().includes(' ');
            const alignClass = isJustifiedLine ? 'closing-editorial-line' : '';
            const gradientSliceStyle = {
              backgroundSize: `100% ${lines.length * 100}%`,
              backgroundPosition: `0% ${
                lines.length > 1 ? (lineIdx / (lines.length - 1)) * 100 : 0
              }%`,
            };

            return (
              <span
                key={`closing-${language}-l-${lineIdx}`}
                ref={(el) => {
                  paraRef.current.wraps[lineIdx] = el;
                }}
                className="relative block"
              >
                <span
                  ref={(el) => {
                    paraRef.current.muteds[lineIdx] = el;
                  }}
                  style={{
                    opacity: reducedMotion ? 0 : MUTED_OPACITY,
                    filter: `blur(${MUTED_BLUR_PX}px)`,
                    ...gradientSliceStyle,
                  }}
                  className={`reflection-gradient-text block ${alignClass}`}
                >
                  {line}
                </span>

                <span
                  ref={(el) => {
                    paraRef.current.edges[lineIdx] = el;
                  }}
                  style={{
                    opacity: 0,
                    filter: `blur(${EDGE_BLUR_PX}px)`,
                    ...gradientSliceStyle,
                  }}
                  className={`reflection-gradient-text pointer-events-none absolute inset-0 block select-none ${alignClass}`}
                >
                  {line}
                </span>

                <span
                  ref={(el) => {
                    paraRef.current.sharps[lineIdx] = el;
                  }}
                  style={{ opacity: reducedMotion ? 1 : 0, ...gradientSliceStyle }}
                  className={`reflection-gradient-text pointer-events-none absolute inset-0 block ${alignClass}`}
                >
                  {line}
                </span>
              </span>
            );
          })}
        </div>
      </div>
    );
  };

  // Reduced-motion calm static composition with one continuous paragraph above the reserved 3D visual lane
  if (reducedMotion) {
    return (
      <section
        ref={sectionRef}
        id="closing"
        aria-label="Closing Reflection"
        className="relative z-20 flex scroll-mt-0 flex-col bg-[#000000] pb-[max(clamp(7rem,18svh,14rem),calc(6rem+env(safe-area-inset-bottom,0px)))] pt-[clamp(4rem,10svh,7rem)]"
      >
        <div ref={stageRef} className="relative flex flex-col">
          <div className="philosophy-container relative z-20">
            <div
              ref={textBlockRef}
              data-editorial-reveal=""
              style={{ '--reveal-delay': '0ms' } as React.CSSProperties}
              className="mx-auto w-full max-w-[60ch] text-left"
            >
              {renderUnifiedParagraph()}
            </div>
          </div>

          <div
            ref={gapSpacerRef}
            aria-hidden="true"
            className="relative mt-[clamp(2.5rem,5svh,4rem)] h-[clamp(24rem,50svh,30rem)] w-full overflow-hidden sm:h-[clamp(28rem,56svh,36rem)] lg:h-[clamp(30rem,58svh,40rem)]"
          >
            <div ref={visualWrapRef} className="relative h-full w-full opacity-100">
              <div
                ref={orbContainerRef}
                className="relative flex h-full w-full items-center justify-center"
              >
                {mountCanvas && (
                  <ElectricObsidianCanvas
                    choreoRef={choreoRef}
                    isOrbHiddenRef={isOrbHiddenRef}
                    orbDragRef={orbDragRef}
                    orbContainerRef={orbContainerRef}
                    orbHandleRef={orbHandleRef}
                    isVisibleRef={isVisibleRef}
                  />
                )}
                <div
                  ref={orbHandleRef}
                  onPointerDown={handleOrbPointerDown}
                  onPointerMove={handleOrbPointerMove}
                  onPointerUp={handleOrbPointerUp}
                  onPointerCancel={handleOrbPointerUp}
                  role="presentation"
                  aria-hidden="true"
                  className="pointer-events-auto absolute h-[74%] max-h-[380px] w-[72vw] max-w-[440px] cursor-grab rounded-[38%] [touch-action:none] active:cursor-grabbing sm:w-[52vw] sm:max-w-[500px] lg:w-[44vw] lg:max-w-[540px]"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={sectionRef}
      id="closing"
      aria-label="Closing Reflection"
      className="relative z-20 scroll-mt-0 bg-[#000000]"
    >
      <div
        ref={stageRef}
        className="relative h-[100svh] w-full overflow-hidden bg-[#000000]"
      >
        {/* Full-viewport 3D Obsidian Möbius Ribbon layer — emerges from upper boundary & rests cleanly between paragraphs */}
        <div
          ref={visualWrapRef}
          style={{ opacity: 0 }}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 overflow-hidden"
        >
          <div
            ref={orbContainerRef}
            style={{ visibility: 'hidden' }}
            className="relative flex h-full w-full items-center justify-center will-change-transform"
          >
            {mountCanvas && (
              <ElectricObsidianCanvas
                choreoRef={choreoRef}
                isOrbHiddenRef={isOrbHiddenRef}
                orbDragRef={orbDragRef}
                orbContainerRef={orbContainerRef}
                orbHandleRef={orbHandleRef}
                isVisibleRef={isVisibleRef}
              />
            )}
            <div
              ref={orbHandleRef}
              onPointerEnter={handleOrbPointerEnter}
              onPointerDown={handleOrbPointerDown}
              onPointerMove={handleOrbPointerMove}
              onPointerUp={handleOrbPointerUp}
              onPointerCancel={handleOrbPointerUp}
              onPointerLeave={handleOrbPointerLeave}
              role="presentation"
              aria-hidden="true"
              className="pointer-events-auto absolute h-[42svh] max-h-[420px] w-[72vw] max-w-[460px] cursor-grab rounded-[38%] [touch-action:none] active:cursor-grabbing sm:w-[54vw] sm:max-w-[520px] lg:w-[44vw] lg:max-w-[560px]"
            />
          </div>
        </div>

        {/* Soft OLED-black upper & lower viewport feathers for seamless upper-boundary emergence */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[15] h-[10svh] bg-gradient-to-b from-[#000000] via-[#000000]/65 to-transparent" />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[15] h-[8svh] bg-gradient-to-t from-[#000000] via-[#000000]/55 to-transparent" />

        {/* One continuous closing paragraph — pointer-events-none below keeps 3D touch/drag unobstructed */}
        <div
          ref={copyColumnRef}
          className="philosophy-container pointer-events-none absolute inset-x-0 top-0 z-20 will-change-transform"
        >
          <div ref={textBlockRef} className="mx-auto w-full max-w-[60ch] text-left">
            {renderUnifiedParagraph()}
          </div>
        </div>
      </div>

      {/* Dedicated content-aware OLED-black editorial runway before the footer */}
      <div
        ref={footerRunwayRef}
        aria-hidden="true"
        className="pointer-events-none w-full bg-[#000000]"
        style={{ height: 'clamp(15rem, 34svh, 23.75rem)' }}
      />
    </section>
  );
}
