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

const MAX_ORB_ROT = Math.PI / 2; // ±90 degrees on both X and Y axes

// Continuous optical L->R focus-sweep constants per measured visual line
const LINE_STEP_RATIO = 0.56;
const EDGE_WIDTH_PCT = 18;
const P1_MUTED_OPACITY = 0.34;
const P1_MUTED_BLUR_PX = 4.2;
const P1_EDGE_BLUR_PX = 3.2;
const P1_LIFT_PX = 6.5;

const P2_MUTED_OPACITY = 0.3;
const P2_MUTED_BLUR_PX = 3.6;
const P2_EDGE_BLUR_PX = 2.8;
const P2_LIFT_PX = 0; // Secondary paragraph stays strictly stationary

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

function getClosingScrollDistance(): number {
  if (typeof window === 'undefined') return 1900;
  const vh = Math.max(window.innerHeight, 520);
  const vw = Math.max(window.innerWidth, 320);
  if (vw < 640) {
    return Math.round(clamp(vh * 2.05, 1250, 1950));
  }
  if (vw < 1024) {
    return Math.round(clamp(vh * 2.35, 1700, 2400));
  }
  return Math.round(clamp(vh * 2.5, 1800, 2500));
}

interface LayoutMetrics {
  stageH: number;
  p1H: number;
  gapH: number;
  p2H: number;
  totalH: number;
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
  const paragraphs = useMemo(() => PHILOSOPHY_CLOSING.paragraphs[language], [language]);
  const [linesByPara, setLinesByPara] = useState<string[][]>(() =>
    paragraphs.map((text) => [text])
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const copyColumnRef = useRef<HTMLDivElement | null>(null);
  const p1SlotRef = useRef<HTMLDivElement | null>(null);
  const gapSpacerRef = useRef<HTMLDivElement | null>(null);
  const p2SlotRef = useRef<HTMLDivElement | null>(null);
  const visualWrapRef = useRef<HTMLDivElement | null>(null);
  const orbContainerRef = useRef<HTMLDivElement | null>(null);
  const orbHandleRef = useRef<HTMLDivElement | null>(null);
  const paraRefs = useRef<ParagraphLineRefs[]>([emptyParagraphRefs(), emptyParagraphRefs()]);
  const layoutMetricsRef = useRef<LayoutMetrics>({
    stageH: 800,
    p1H: 160,
    gapH: 480,
    p2H: 160,
    totalH: 800,
  });
  const lastProgressRef = useRef(0);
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
    const p1El = p1SlotRef.current;
    const gapEl = gapSpacerRef.current;
    const p2El = p2SlotRef.current;
    if (!stageEl || !p1El || !gapEl || !p2El) return;

    const stageH = Math.max(stageEl.getBoundingClientRect().height, 420);
    const p1H = Math.max(p1El.getBoundingClientRect().height, 80);
    const gapH = Math.max(gapEl.getBoundingClientRect().height, 240);
    const p2H = Math.max(p2El.getBoundingClientRect().height, 80);
    layoutMetricsRef.current = {
      stageH,
      p1H,
      gapH,
      p2H,
      totalH: p1H + gapH + p2H,
    };
  }, []);

  const remeasureLines = useCallback(() => {
    setLinesByPara((prev) => {
      let changed = false;
      const next = paragraphs.map((text, idx) => {
        const el = paraRefs.current[idx]?.measure ?? null;
        const measured = measureRenderedLines(el, text);
        if (!prev[idx] || !linesEqual(prev[idx], measured)) {
          changed = true;
        }
        return measured;
      });
      return changed ? next : prev;
    });
  }, [paragraphs]);

  // Restored 4-stage synchronized pinned choreography with deliberate inter-paragraph 3D resting space:
  // 0.00 -> 0.28: 3D object emerges smoothly from behind the upper boundary downward toward the gap.
  // 0.16 -> 0.44: Paragraph 1 reveals L->R optical blur-to-focus (with 6.5px lift) as the object clears it.
  // 0.44 -> 0.62: Temporary resting hold — complete 3D object poised cleanly BETWEEN Paragraph 1 and Paragraph 2.
  // 0.62 -> 0.94: Paragraph 2 reveals L->R blur-to-focus (stationary) while the column glides smoothly up and
  //               the 3D object resumes a synchronized downward drift strictly inside the inter-paragraph gap.
  // 0.94 -> 1.00: Final balanced settle; scrolling upward reverses every phase naturally.
  const applyTimelineProgress = useCallback((rawProgress: number) => {
    const p = clamp01(rawProgress);
    lastProgressRef.current = p;

    const vw = typeof window !== 'undefined' ? Math.max(window.innerWidth, 320) : 1280;
    const m = getZoneMetrics(vw);
    const { stageH, p1H, gapH, totalH } = layoutMetricsRef.current;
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
        paraRefs.current[0],
        1,
        P1_MUTED_OPACITY,
        P1_MUTED_BLUR_PX,
        P1_EDGE_BLUR_PX,
        0,
        true
      );
      applyParagraphOpticalWipe(
        paraRefs.current[1],
        1,
        P2_MUTED_OPACITY,
        P2_MUTED_BLUR_PX,
        P2_EDGE_BLUR_PX,
        0,
        true
      );
      return;
    }

    // Compute exact live Y positions so Paragraph 1 frames cleanly at the top during Stages 01–03
    // and Paragraph 2 settles comfortably above the safe bottom area during Stage 04.
    const topPad = clamp(stageH * 0.072, 40, 74);
    const bottomPad = clamp(stageH * 0.085, 48, 82);
    const colStartY = topPad;
    const colEndY = Math.min(colStartY, stageH - totalH - bottomPad);

    // Column glides smoothly upward only during Stage 04 while Paragraph 2 reveals
    const shiftT = smootherstep(0.62, 0.94, p);
    const colY = lerp(colStartY, colEndY, shiftT);

    if (copyCol) {
      copyCol.style.transform = `translate3d(0, ${colY.toFixed(2)}px, 0)`;
      copyCol.style.willChange = shiftT > 0.001 && shiftT < 0.999 ? 'transform' : 'auto';
    }

    // Live vertical center of the inter-paragraph gap expressed as % of stage height from center
    const gapMidY = colY + p1H + gapH * 0.5;
    const gapCenterPct = ((gapMidY - stageH * 0.5) / stageH) * 100;

    // Safe drift bounds strictly inside the inter-paragraph gap (never touches Paragraph 1 or 2)
    const ribbonHeightPct = estimateRibbonHeightPct(vw, stageH, m.baseScale);
    const gapPct = (gapH / stageH) * 100;
    const maxSafeDriftPct = Math.max(0, (gapPct - ribbonHeightPct) * 0.5 - 1.2);

    // Stage 01 -> 02: Continuous downward emergence from upper boundary into the inter-paragraph gap
    const enterT = smootherstep(0.0, 0.44, p);
    const restStartY = gapCenterPct - maxSafeDriftPct * 0.32;
    const emergeStartY = -92;

    // Stage 03: Natural subtle settle at dead-center of the inter-paragraph resting space
    const holdDriftT = smootherstep(0.44, 0.62, p);
    // Stage 04: Synchronized downward trajectory continuation inside the open resting space
    const resumeDownT = smootherstep(0.62, 0.98, p);
    const inGapDriftPct = lerp(-maxSafeDriftPct * 0.32, 0, holdDriftT) + resumeDownT * (maxSafeDriftPct * 0.44);

    const targetYVh =
      p < 0.44 ? lerp(emergeStartY, restStartY, enterT) : gapCenterPct + inGapDriftPct;

    choreo.offsetYVh = targetYVh;
    choreo.offsetXVw = m.rightOffsetXVw; // Approved right-shifted horizontal alignment preserved
    choreo.scale = lerp(m.baseScale * 0.86, m.baseScale, enterT);

    // Soften brightness & optical focus briefly during upper-boundary emergence past P1,
    // locking at crisp full brightness (1.0) inside the resting space between both paragraphs.
    const clarityT = smootherstep(0.18, 0.42, p);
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

    // Stage 02: First paragraph L->R optical blur-to-focus reveal (with subtle 6.5px lift)
    const p1Prog = clamp01((p - 0.14) / 0.30);
    applyParagraphOpticalWipe(
      paraRefs.current[0],
      p1Prog,
      P1_MUTED_OPACITY,
      P1_MUTED_BLUR_PX,
      P1_EDGE_BLUR_PX,
      P1_LIFT_PX,
      false
    );

    // Stage 04: Second paragraph L->R optical blur-to-focus reveal (strictly stationary)
    const p2Prog = clamp01((p - 0.60) / 0.34);
    applyParagraphOpticalWipe(
      paraRefs.current[1],
      p2Prog,
      P2_MUTED_OPACITY,
      P2_MUTED_BLUR_PX,
      P2_EDGE_BLUR_PX,
      P2_LIFT_PX,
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
  }, [linesByPara, remeasureLayout, applyTimelineProgress]);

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

  // Restored pinned full-viewport GSAP ScrollTrigger — smooth, scrub-linked, fully reversible
  useLayoutEffect(() => {
    if (reducedMotion) {
      remeasureLayout();
      applyTimelineProgress(1);
      return;
    }

    const sectionEl = sectionRef.current;
    const stageEl = stageRef.current;
    if (!sectionEl || !stageEl) return;

    const ctx = gsap.context(() => {
      const trigger = ScrollTrigger.create({
        trigger: sectionEl,
        pin: stageEl,
        pinSpacing: true,
        start: 'top top',
        end: () => `+=${getClosingScrollDistance()}`,
        scrub: 0.75,
        invalidateOnRefresh: true,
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

      remeasureLayout();
      applyTimelineProgress(trigger.progress);
    }, sectionRef);

    return () => {
      ctx.revert();
    };
  }, [reducedMotion, remeasureLayout, applyTimelineProgress]);

  // Keep measured line breaks, inter-paragraph resting coordinates, and ScrollTrigger synced on resize
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    let rafId = 0;
    const schedule = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        remeasureLines();
        remeasureLayout();
        if (!reducedMotionRef.current) {
          ScrollTrigger.refresh();
        }
        applyTimelineProgress(lastProgressRef.current);
      });
    };

    const ro = new ResizeObserver(schedule);
    ro.observe(stageEl);

    let active = true;
    document.fonts?.ready.then(() => {
      if (active) schedule();
    });

    window.addEventListener('orientationchange', schedule);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('orientationchange', schedule);
    };
  }, [remeasureLines, remeasureLayout, applyTimelineProgress]);

  // Refresh after EN | ID language switch (line count may change)
  useEffect(() => {
    const raf = requestAnimationFrame(() => {
      remeasureLines();
      remeasureLayout();
      if (!reducedMotionRef.current) {
        ScrollTrigger.refresh();
      }
      applyTimelineProgress(lastProgressRef.current);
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

  const renderParagraph = (index: 0 | 1) => {
    const text = paragraphs[index];
    const isLead = index === 0;
    const lines = linesByPara[index] ?? [text];
    const refsEntry = paraRefs.current[index];
    if (refsEntry) {
      refsEntry.lineCount = lines.length;
      refsEntry.wraps.length = lines.length;
      refsEntry.muteds.length = lines.length;
      refsEntry.edges.length = lines.length;
      refsEntry.sharps.length = lines.length;
    }
    const typographyClass = isLead
      ? 'philosophy-italic closing-editorial-text max-w-[56ch] text-[clamp(1.125rem,0.22vw+1.06rem,1.25rem)] font-light leading-[1.52] tracking-[-0.018em] text-[#F4F1F8] sm:leading-[1.58]'
      : 'philosophy-italic closing-editorial-text max-w-[58ch] text-[clamp(1rem,0.22vw+0.935rem,1.125rem)] font-light leading-[1.54] tracking-[-0.018em] text-[#C8C5CE] sm:leading-[1.62]';

    return (
      <div className="pointer-events-auto relative">
        <p lang={language} className="sr-only">
          {text}
        </p>

        <p
          ref={(el) => {
            paraRefs.current[index].measure = el;
          }}
          lang={language}
          aria-hidden="true"
          className={`pointer-events-none invisible absolute left-0 top-0 m-0 w-full select-none ${typographyClass}`}
        >
          {text}
        </p>

        <div
          lang={language}
          aria-hidden="true"
          className={`m-0 ${typographyClass}`}
        >
          {lines.map((line, lineIdx) => {
            const isJustifiedLine =
              lineIdx < lines.length - 1 && line.trim().includes(' ');
            const alignClass = isJustifiedLine ? 'closing-editorial-line' : '';

            return (
              <span
                key={`closing-${language}-${index}-l-${lineIdx}`}
                ref={(el) => {
                  paraRefs.current[index].wraps[lineIdx] = el;
                }}
                className="relative block"
              >
                <span
                  ref={(el) => {
                    paraRefs.current[index].muteds[lineIdx] = el;
                  }}
                  style={{
                    opacity: reducedMotion
                      ? 0
                      : isLead
                        ? P1_MUTED_OPACITY
                        : P2_MUTED_OPACITY,
                    filter: `blur(${isLead ? P1_MUTED_BLUR_PX : P2_MUTED_BLUR_PX}px)`,
                  }}
                  className={`block ${alignClass}`}
                >
                  {line}
                </span>

                <span
                  ref={(el) => {
                    paraRefs.current[index].edges[lineIdx] = el;
                  }}
                  style={{
                    opacity: 0,
                    filter: `blur(${isLead ? P1_EDGE_BLUR_PX : P2_EDGE_BLUR_PX}px)`,
                  }}
                  className={`pointer-events-none absolute inset-0 block select-none ${alignClass}`}
                >
                  {line}
                </span>

                <span
                  ref={(el) => {
                    paraRefs.current[index].sharps[lineIdx] = el;
                  }}
                  style={{ opacity: reducedMotion ? 1 : 0 }}
                  className={`pointer-events-none absolute inset-0 block ${alignClass}`}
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

  // Reduced-motion calm static composition with the 3D ribbon centered in the inter-paragraph space
  if (reducedMotion) {
    return (
      <section
        ref={sectionRef}
        id="closing"
        aria-label="Closing Reflection"
        className="relative z-20 flex scroll-mt-0 flex-col bg-[#000000] pb-[max(clamp(4rem,10svh,7rem),calc(3rem+env(safe-area-inset-bottom,0px)))] pt-[clamp(4rem,10svh,7rem)]"
      >
        <div ref={stageRef} className="relative flex flex-col">
          <div ref={p1SlotRef} className="philosophy-container relative z-20">
            <div className="mx-auto w-full max-w-[60ch] text-left">{renderParagraph(0)}</div>
          </div>

          <div
            ref={gapSpacerRef}
            aria-hidden="true"
            className="relative h-[clamp(21.5rem,44svh,26rem)] w-full overflow-hidden sm:h-[clamp(26rem,58svh,38rem)] lg:h-[clamp(26rem,60svh,42rem)]"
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

          <div ref={p2SlotRef} className="philosophy-container relative z-20">
            <div className="mx-auto w-full max-w-[60ch] text-left">{renderParagraph(1)}</div>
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

        {/* Editorial typography column — pointer-events-none across the open resting gap so direct 3D touch/drag stays unobstructed */}
        <div
          ref={copyColumnRef}
          className="philosophy-container pointer-events-none absolute inset-x-0 top-0 z-20 will-change-transform"
        >
          <div className="mx-auto flex w-full max-w-[60ch] flex-col text-left">
            <div ref={p1SlotRef}>{renderParagraph(0)}</div>

            {/* Deliberate, proportionate vertical resting space sized for the complete 3D object */}
            <div
              ref={gapSpacerRef}
              aria-hidden="true"
              className="pointer-events-none h-[clamp(21.5rem,44svh,26rem)] w-full sm:h-[clamp(26rem,58svh,38rem)] lg:h-[clamp(26rem,60svh,42rem)]"
            />

            <div ref={p2SlotRef}>{renderParagraph(1)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
