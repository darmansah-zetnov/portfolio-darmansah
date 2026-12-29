import {
  forwardRef,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  MANUSCRIPT_PENDING_COPY,
  type LanguageCode,
  type PrincipleEntry,
  type SculptureKey,
} from '../../data/philosophy';
import { getPrincipleSlug } from '../../utils/philosophyState';
import {
  buildPrincipleTimelineSegments,
  clamp01,
  computePrincipleSculptureCue,
  computeTimelineScrollDistancePx,
  getLayoutProfile,
  lerp,
  smootherstep,
  type PrinciplesTimelineState,
} from '../../utils/principlesTimeline';
import { PrincipleSection } from './PrincipleSection';

// Lazy-load the single shared WebGL scene strictly inside the Ten Principles boundary
const LazyPhilosophy3DScene = lazy(() =>
  import('./Philosophy3DScene').then((mod) => ({
    default: mod.Philosophy3DScene,
  }))
);

gsap.registerPlugin(ScrollTrigger);
if (typeof window !== 'undefined') {
  ScrollTrigger.config({ ignoreMobileResize: true });
}

export interface PrinciplesCinematicStageHandle {
  scrollToPrinciple: (principleId: string, instant?: boolean) => boolean;
}

interface PrinciplesCinematicStageProps {
  principles: PrincipleEntry[];
  language: LanguageCode;
  activePrincipleId: string;
  activeSculptureKey: SculptureKey;
  timelineStateRef: React.MutableRefObject<PrinciplesTimelineState | null>;
  anchorRefs: React.MutableRefObject<Partial<Record<SculptureKey, HTMLDivElement | null>>>;
  registerAnchor: (key: SculptureKey, el: HTMLDivElement | null) => void;
  webglFallback: boolean;
  onWebglFallback: (unavailable: boolean) => void;
  onActivePrincipleChange: (principleId: string, chapterId: string) => void;
  onNavigatePrinciple: (principleId: string) => void;
  onSelectPrinciple: (principleId: string) => void;
}

// Continuous left-to-right feathered masked wipe constants matching PhilosophyHero Stage 02
const WIPE_EDGE_BLUR_PX = 4.2;
const WIPE_EDGE_WIDTH_PCT = 16;
const WIPE_LINE_LIFT_PX = 8.5;
const WIPE_LINE_STEP_RATIO = 0.56;

interface PrincipleDomRefs {
  root: HTMLElement | null;
  header: HTMLDivElement | null;
  numeral: HTMLParagraphElement | null;
  title: HTMLHeadingElement | null;
  subtitle: HTMLParagraphElement | null;
  eyebrow: HTMLParagraphElement | null;
  reflectionWrap: HTMLDivElement | null;
  fallback: HTMLDivElement | null;
  measure: HTMLParagraphElement | null;
  lineCount: number;
  lineWraps: Array<HTMLSpanElement | null>;
  lineSharps: Array<HTMLSpanElement | null>;
  lineEdges: Array<HTMLSpanElement | null>;
}

function emptyDomRefs(): PrincipleDomRefs {
  return {
    root: null,
    header: null,
    numeral: null,
    title: null,
    subtitle: null,
    eyebrow: null,
    reflectionWrap: null,
    fallback: null,
    measure: null,
    lineCount: 0,
    lineWraps: [],
    lineSharps: [],
    lineEdges: [],
  };
}

function applyRevealElement(
  el: HTMLElement | null,
  progress: number,
  maxBlurPx: number,
  liftPx: number
) {
  if (!el) return;
  const p = clamp01(progress);
  if (p <= 0.002) {
    el.style.opacity = '0';
    el.style.transform = `translate3d(0, ${liftPx}px, 0)`;
    el.style.filter = `blur(${maxBlurPx}px)`;
    el.style.willChange = 'auto';
    return;
  }
  if (p >= 0.998) {
    el.style.opacity = '1';
    el.style.transform = 'none';
    el.style.filter = 'none';
    el.style.willChange = 'auto';
    return;
  }
  const blur = (1 - p) * maxBlurPx;
  const y = (1 - p) * liftPx;
  el.style.opacity = p.toFixed(3);
  el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
  el.style.filter = blur < 0.08 ? 'none' : `blur(${blur.toFixed(2)}px)`;
  el.style.willChange = 'transform, opacity, filter';
}

function applyExitElement(
  el: HTMLElement | null,
  exitProgress: number,
  maxBlurPx: number,
  liftPx: number
) {
  if (!el) return;
  const p = clamp01(exitProgress);
  if (p <= 0.002) {
    el.style.opacity = '1';
    el.style.transform = 'none';
    el.style.filter = 'none';
    el.style.willChange = 'auto';
    return;
  }
  if (p >= 0.998) {
    el.style.opacity = '0';
    el.style.transform = `translate3d(0, ${-liftPx}px, 0)`;
    el.style.filter = `blur(${maxBlurPx}px)`;
    el.style.willChange = 'auto';
    return;
  }
  const blur = p * maxBlurPx;
  const y = -p * liftPx;
  el.style.opacity = (1 - p).toFixed(3);
  el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
  el.style.filter = blur < 0.08 ? 'none' : `blur(${blur.toFixed(2)}px)`;
  el.style.willChange = 'transform, opacity, filter';
}

const EXIT_LINE_STEP_RATIO = 0.42;
const EXIT_LINE_MAX_BLUR_PX = 9.5;
const EXIT_LINE_LIFT_PX = 9;

/**
 * Progressive top-to-bottom focus-to-blur disappearance across measured visual lines.
 * Line 0 (top) dissolves first, advancing sequentially down to the final line so the
 * paragraph fades naturally with downward scroll direction and reverses bottom-to-top.
 */
function applyReflectionLineExit(refs: PrincipleDomRefs, exitProgress: number) {
  const count = refs.lineCount;
  if (count === 0) return;

  const pTotal = clamp01(exitProgress);
  if (pTotal <= 0.002) {
    for (let i = 0; i < count; i += 1) {
      const wrap = refs.lineWraps[i];
      if (!wrap) continue;
      if (wrap.style.opacity !== '' && wrap.style.opacity !== '1') {
        wrap.style.opacity = '1';
      }
      if (wrap.style.filter !== '' && wrap.style.filter !== 'none') {
        wrap.style.filter = 'none';
      }
      if (wrap.style.transform !== '' && wrap.style.transform !== 'none') {
        wrap.style.transform = 'none';
      }
      if (wrap.style.willChange !== '' && wrap.style.willChange !== 'auto') {
        wrap.style.willChange = 'auto';
      }
    }
    return;
  }

  const slotDur = 1 / (1 + (count - 1) * EXIT_LINE_STEP_RATIO);
  const slotStep = slotDur * EXIT_LINE_STEP_RATIO;

  for (let i = 0; i < count; i += 1) {
    const wrap = refs.lineWraps[i];
    if (!wrap) continue;

    const raw = clamp01((pTotal - i * slotStep) / slotDur);
    if (raw <= 0.002) {
      wrap.style.opacity = '1';
      wrap.style.filter = 'none';
      wrap.style.transform = 'none';
      wrap.style.willChange = 'auto';
      continue;
    }
    if (raw >= 0.998) {
      wrap.style.opacity = '0';
      wrap.style.filter = `blur(${EXIT_LINE_MAX_BLUR_PX}px)`;
      wrap.style.transform = `translate3d(0, ${-EXIT_LINE_LIFT_PX}px, 0)`;
      wrap.style.willChange = 'auto';
      continue;
    }
    const p = smootherstep(0, 1, raw);
    const blur = p * EXIT_LINE_MAX_BLUR_PX;
    const y = -p * EXIT_LINE_LIFT_PX;
    wrap.style.opacity = (1 - p).toFixed(3);
    wrap.style.filter = blur < 0.08 ? 'none' : `blur(${blur.toFixed(2)}px)`;
    wrap.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    wrap.style.willChange = 'transform, opacity, filter';
  }
}

/**
 * Splits a rendered paragraph into exact visual lines using Range.getClientRects(),
 * preserving native responsive wrapping and browser hyphenation without forced <br> tags.
 */
function measureRenderedLines(el: HTMLElement | null, text: string): string[] {
  if (!el || typeof document === 'undefined') return [text];
  const node = el.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE) return [text];

  const range = document.createRange();
  const wordMatches = Array.from(text.matchAll(/\S+/g));
  if (wordMatches.length === 0) return [text];

  const style = window.getComputedStyle(el);
  const lineH = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.55 || 22;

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

    if (rects.length > 1) {
      // Word was broken across lines by browser hyphenation or compound hyphen
      let segStart = start;
      let segTop = top;
      for (let c = start + 1; c <= end; c += 1) {
        if (c === end) {
          const piece = text.slice(segStart, c);
          if (currentWords.length === 0) {
            currentTop = segTop;
          } else if (Math.abs(segTop - currentTop) > lineH * 0.45) {
            pushLine();
            currentTop = segTop;
          }
          currentWords.push(piece);
          break;
        }
        range.setStart(node, c);
        range.setEnd(node, c + 1);
        const charRects = range.getClientRects();
        const charTop = charRects.length > 0 ? charRects[0].top : segTop;
        if (Math.abs(charTop - segTop) > lineH * 0.45) {
          const rawPrefix = text.slice(segStart, c);
          const prefix = rawPrefix.endsWith('-') ? rawPrefix : `${rawPrefix}-`;
          if (currentWords.length === 0) {
            currentTop = segTop;
          } else if (Math.abs(segTop - currentTop) > lineH * 0.45) {
            pushLine();
            currentTop = segTop;
          }
          currentWords.push(prefix);
          pushLine();
          segStart = c;
          segTop = charTop;
          currentTop = charTop;
        }
      }
      continue;
    }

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

/**
 * Continuous Umbra-style left-to-right feathered blur-to-sharp reveal per measured line.
 * - Ahead of boundary: strictly hidden (zero ghost text, zero pre-blurred wall).
 * - Along boundary: narrow moving soft blur bandpass (4.2px).
 * - Behind boundary: permanently locked razor sharp.
 */
function applyReflectionLineWipe(refs: PrincipleDomRefs, progress: number) {
  const count = refs.lineCount;
  if (count === 0) return;

  const slotDur = 1 / (1 + (count - 1) * WIPE_LINE_STEP_RATIO);
  const slotStep = slotDur * WIPE_LINE_STEP_RATIO;

  for (let i = 0; i < count; i += 1) {
    const wrap = refs.lineWraps[i];
    const sharp = refs.lineSharps[i];
    const edge = refs.lineEdges[i];
    if (!wrap || !sharp || !edge) continue;

    const raw = clamp01((progress - i * slotStep) / slotDur);

    if (raw <= 0.002) {
      wrap.style.transform = `translate3d(0, ${WIPE_LINE_LIFT_PX}px, 0)`;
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

    const riseT = smootherstep(0, 0.74, raw);
    const sway = -Math.sin(raw * Math.PI) * 1.1;
    const liftY = (1 - riseT) * WIPE_LINE_LIFT_PX + sway;
    wrap.style.transform = `translate3d(0, ${liftY.toFixed(2)}px, 0)`;
    wrap.style.willChange = 'transform';

    const sharpEnd = lerp(-WIPE_EDGE_WIDTH_PCT, 108, raw);
    const edgeEnd = sharpEnd + WIPE_EDGE_WIDTH_PCT;

    const sharpMask = `linear-gradient(90deg, #000000 0%, #000000 ${sharpEnd.toFixed(1)}%, transparent ${edgeEnd.toFixed(1)}%)`;
    sharp.style.opacity = '1';
    sharp.style.webkitMaskImage = sharpMask;
    sharp.style.maskImage = sharpMask;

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

function SculptureFallbackSvg({ index, accentHex }: { index: number; accentHex: string }) {
  const isPyramid = index % 2 === 1;
  return (
    <svg viewBox="0 0 220 220" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`stage-grad-${index}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1B0A50" />
          <stop offset="45%" stopColor={accentHex} />
          <stop offset="85%" stopColor="#C13CEB" />
          <stop offset="100%" stopColor="#F0B28F" />
        </linearGradient>
      </defs>
      {isPyramid ? (
        <polygon
          points="110,28 192,168 38,148"
          fill={`url(#stage-grad-${index})`}
          fillOpacity="0.92"
        />
      ) : (
        <circle cx="110" cy="110" r="76" fill={`url(#stage-grad-${index})`} fillOpacity="0.92" />
      )}
    </svg>
  );
}

function linesEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export const PrinciplesCinematicStage = forwardRef<
  PrinciplesCinematicStageHandle,
  PrinciplesCinematicStageProps
>(function PrinciplesCinematicStage(
  {
    principles,
    language,
    activePrincipleId,
    activeSculptureKey,
    timelineStateRef,
    anchorRefs,
    registerAnchor,
    webglFallback,
    onWebglFallback,
    onActivePrincipleChange,
    onNavigatePrinciple,
    onSelectPrinciple,
  },
  ref
) {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const domRefs = useRef<PrincipleDomRefs[]>(principles.map(() => emptyDomRefs()));
  const scrollTriggerRef = useRef<ScrollTrigger | null>(null);
  const lastProgressRef = useRef(0);
  const lastActiveIndexRef = useRef(-1);
  const isSequenceActiveRef = useRef(false);
  const isProgrammaticJumpRef = useRef(false);

  const segments = useMemo(
    () => buildPrincipleTimelineSegments(principles, language),
    [principles, language]
  );
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;

  const fullTexts = useMemo(
    () => principles.map((p) => (p.reflection[language] ?? []).join(' ')),
    [principles, language]
  );

  const [linesByIndex, setLinesByIndex] = useState<string[][]>(() =>
    fullTexts.map((t) => [t])
  );

  // Re-measure wrapped lines cleanly whenever language, fonts, or viewport width changes
  const remeasureAllLines = useCallback(() => {
    if (reducedMotion) return;
    setLinesByIndex((prev) => {
      let changed = false;
      const next = fullTexts.map((text, idx) => {
        const measureEl = domRefs.current[idx]?.measure ?? null;
        const measured = measureRenderedLines(measureEl, text);
        if (!prev[idx] || !linesEqual(prev[idx], measured)) {
          changed = true;
        }
        return measured;
      });
      return changed ? next : prev;
    });
  }, [fullTexts, reducedMotion]);

  // Apply deterministic scroll choreography directly to DOM refs + WebGL timelineStateRef
  const applyTimelineProgress = useCallback(
    (rawProgress: number, isSequenceActive: boolean) => {
      const segs = segmentsRef.current;
      const count = segs.length;
      if (count === 0) return;

      const progress = clamp01(rawProgress);
      const profile = getLayoutProfile(
        typeof window !== 'undefined' ? window.innerWidth : 1280,
        typeof window !== 'undefined' ? window.innerHeight : 800
      );

      // Determine active principle index
      let activeIndex = count - 1;
      for (let i = 0; i < count; i += 1) {
        if (progress < segs[i].end) {
          activeIndex = i;
          break;
        }
      }

      const prevActiveIndex = lastActiveIndexRef.current;
      if (
        !isProgrammaticJumpRef.current &&
        activeIndex !== prevActiveIndex &&
        isSequenceActive
      ) {
        const boundary =
          prevActiveIndex >= 0 && prevActiveIndex < count
            ? activeIndex > prevActiveIndex
              ? segs[prevActiveIndex].end
              : segs[prevActiveIndex].start
            : null;
        const pastHysteresis =
          boundary === null || Math.abs(progress - boundary) > 0.004;
        if (pastHysteresis) {
          lastActiveIndexRef.current = activeIndex;
          const active = segs[activeIndex].principle;
          onActivePrincipleChange(active.id, active.chapterId);
        }
      }

      const firstSeg = segs[0];
      const firstLocalT = firstSeg ? (progress - firstSeg.start) / firstSeg.span : 1;
      const lastSeg = segs[count - 1];
      const lastLocalT = lastSeg ? (progress - lastSeg.start) / lastSeg.span : 0;
      // STAGE 02 — 3D Visual closing window strictly after Heading (Stage 01) dissolves
      const lastClosingExit = smootherstep(0.63, 0.78, lastLocalT);
      const isClosingFullyDone =
        isSequenceActive && activeIndex === count - 1 && lastClosingExit >= 0.998;

      // Guarantee mathematically zero 3D pixels during Contents, during Principle 01's
      // sequential typography reveal and hold (localT <= 0.34), and after Principle 10's
      // Stage 02 3D visual dissolve finishes.
      const is3DStageActive =
        isSequenceActive && (activeIndex > 0 || firstLocalT > 0.34) && !isClosingFullyDone;

      const tlState: PrinciplesTimelineState = timelineStateRef.current ?? {
        active: false,
        activeIndex: 0,
        progress: 0,
        closingExit: 0,
        cues: {},
      };
      tlState.active = is3DStageActive;
      tlState.activeIndex = activeIndex;
      tlState.progress = progress;
      tlState.closingExit = activeIndex === count - 1 ? lastClosingExit : 0;
      tlState.cues = {};

      for (let i = 0; i < count; i += 1) {
        const seg = segs[i];
        const refs = domRefs.current[i];
        if (!refs || !refs.root) continue;

        const isFirst = i === 0;
        const isLast = i === count - 1;
        const localT = (progress - seg.start) / seg.span;

        // Publish AT MOST ONE 3D sculpture cue (strictly activeIndex) when the 3D stage is active
        if (is3DStageActive && i === activeIndex) {
          const cue = computePrincipleSculptureCue(seg.principle, i, count, localT, profile);
          if (cue.opacity > 0.001) {
            tlState.cues[seg.principle.sculptureKey] = cue;
          }
        }

        // Strictly keep Principle 01 completely hidden while Contents is still in view
        if (isFirst && !isSequenceActive) {
          if (refs.root.style.visibility !== 'hidden') {
            refs.root.style.visibility = 'hidden';
            refs.root.style.opacity = '0';
            refs.root.style.pointerEvents = 'none';
          }
          applyRevealElement(refs.numeral, 0, 11, 16);
          applyRevealElement(refs.title, 0, 10, 14);
          applyRevealElement(refs.subtitle, 0, 9, 12);
          continue;
        }

        // Skip DOM mutations for principles well outside the active transition window
        const inDomWindow = localT >= -0.06 && localT <= (isLast ? 1.2 : 1.06);
        if (!inDomWindow) {
          if (refs.root.style.visibility !== 'hidden') {
            refs.root.style.visibility = 'hidden';
            refs.root.style.opacity = '0';
            refs.root.style.pointerEvents = 'none';
          }
          continue;
        }

        refs.root.style.visibility = 'visible';
        refs.root.style.opacity = '1';
        refs.root.style.pointerEvents =
          i === activeIndex && !(isLast && localT > 0.94) ? 'auto' : 'none';

        // Phase A: Header (Numeral + Indonesian title + English subtitle)
        if (isFirst) {
          // Strict sequence:
          // 01 (0.02->0.11) -> Semesta (0.09->0.18) -> Subtitle (0.16->0.25)
          // -> Typography Hold (0.25->0.34, zero 3D) -> 3D Entrance (0.34->0.48)
          const numP = smootherstep(0.02, 0.11, localT);
          const titleP = smootherstep(0.09, 0.18, localT);
          const subP = smootherstep(0.16, 0.25, localT);

          applyRevealElement(refs.numeral, numP, 11, 16);
          applyRevealElement(refs.title, titleP, 10, 14);
          applyRevealElement(refs.subtitle, subP, 9, 12);

          // Keep unified header container crisp during reveal/hold; only exit during Phase C
          const headerExit = smootherstep(0.87, 0.985, localT);
          if (refs.header) {
            const exitOpacity = clamp01(1 - headerExit);
            const exitBlur = headerExit * 8;
            const exitY = -headerExit * 16;
            refs.header.style.opacity = exitOpacity.toFixed(3);
            refs.header.style.transform =
              Math.abs(exitY) < 0.05 ? 'none' : `translate3d(0, ${exitY.toFixed(2)}px, 0)`;
            refs.header.style.filter =
              exitBlur < 0.08 ? 'none' : `blur(${exitBlur.toFixed(2)}px)`;
            refs.header.style.willChange =
              headerExit > 0.005 && headerExit < 0.995 ? 'transform, opacity, filter' : 'auto';
          }
        } else if (isLast) {
          // Enter cleanly as one header block (0.01->0.12), hold razor sharp (0.12->0.50),
          // then close strictly TOP-TO-BOTTOM:
          // STAGE 01: Number 10 (0.50->0.58) -> Warisan (0.535->0.615) -> Subtitle (0.57->0.65)
          const headerEnter = smootherstep(0.01, 0.12, localT);
          if (refs.header) {
            const headerBlur = (1 - headerEnter) * 9;
            const headerY = (1 - headerEnter) * 18;
            refs.header.style.opacity = headerEnter.toFixed(3);
            refs.header.style.transform =
              Math.abs(headerY) < 0.05 ? 'none' : `translate3d(0, ${headerY.toFixed(2)}px, 0)`;
            refs.header.style.filter =
              headerBlur < 0.08 ? 'none' : `blur(${headerBlur.toFixed(2)}px)`;
            refs.header.style.willChange =
              headerBlur >= 0.08 || Math.abs(headerY) >= 0.05 ? 'transform, opacity, filter' : 'auto';
          }

          const numExit = smootherstep(0.5, 0.58, localT);
          const titleExit = smootherstep(0.535, 0.615, localT);
          const subExit = smootherstep(0.57, 0.65, localT);

          applyExitElement(refs.numeral, numExit, 11.5, 14);
          applyExitElement(refs.title, titleExit, 10.5, 12);
          applyExitElement(refs.subtitle, subExit, 9.5, 10);
          // STAGE 02 fallback SVG mirrors 3D visual exit window (0.63->0.78)
          applyExitElement(refs.fallback, lastClosingExit, 12, 10);
        } else {
          const headerEnter = smootherstep(0.01, 0.21, localT);
          const headerExit = smootherstep(0.87, 0.985, localT);
          const headerOpacity = clamp01(headerEnter * (1 - headerExit));
          const headerBlur = (1 - headerEnter) * 9 + headerExit * 8;
          const headerY = (1 - headerEnter) * 18 - headerExit * 16;

          if (refs.header) {
            refs.header.style.opacity = headerOpacity.toFixed(3);
            refs.header.style.transform =
              Math.abs(headerY) < 0.05 ? 'none' : `translate3d(0, ${headerY.toFixed(2)}px, 0)`;
            refs.header.style.filter =
              headerBlur < 0.08 ? 'none' : `blur(${headerBlur.toFixed(2)}px)`;
            refs.header.style.willChange =
              headerBlur >= 0.08 || Math.abs(headerY) >= 0.05 ? 'transform, opacity, filter' : 'auto';
          }
        }

        // Phase B: Reflection eyebrow + continuous L→R feathered masked wipe
        // Principle 10 finishes entering at 0.42 so the visitor reads sharply before
        // STAGE 01 (heading) and STAGE 02 (3D) close, leaving STAGE 03 (reflection) strictly last.
        const eyebrowStart = isFirst ? 0.43 : isLast ? 0.11 : 0.2;
        const eyebrowEnd = isFirst ? 0.5 : isLast ? 0.17 : 0.3;
        const eyebrowEnter = smootherstep(eyebrowStart, eyebrowEnd, localT);
        const eyebrowExit = isLast
          ? smootherstep(0.77, 0.83, localT)
          : smootherstep(0.865, 0.985, localT);
        const eyebrowOpacity = clamp01(eyebrowEnter * (1 - eyebrowExit));
        const eyebrowBlur = isLast ? eyebrowExit * 9.5 : 0;
        const eyebrowY = (1 - eyebrowEnter) * 10 - eyebrowExit * (isLast ? 10 : 12);

        if (refs.eyebrow) {
          refs.eyebrow.style.opacity = eyebrowOpacity.toFixed(3);
          refs.eyebrow.style.transform =
            Math.abs(eyebrowY) < 0.05 ? 'none' : `translate3d(0, ${eyebrowY.toFixed(2)}px, 0)`;
          refs.eyebrow.style.filter =
            eyebrowBlur < 0.08 ? 'none' : `blur(${eyebrowBlur.toFixed(2)}px)`;
        }

        const wipeProgress = isFirst
          ? clamp01((localT - 0.46) / 0.35)
          : isLast
            ? clamp01((localT - 0.14) / 0.28)
            : clamp01((localT - 0.23) / 0.53);
        applyReflectionLineWipe(refs, wipeProgress);

        if (isLast) {
          // STAGE 03 — Paragraph dissolves progressively line 1 -> final line (0.80->0.97)
          const lineExitProgress = clamp01((localT - 0.8) / 0.17);
          applyReflectionLineExit(refs, lineExitProgress);
          if (refs.reflectionWrap) {
            refs.reflectionWrap.style.opacity = '1';
            refs.reflectionWrap.style.transform = 'none';
            refs.reflectionWrap.style.filter = 'none';
            refs.reflectionWrap.style.willChange = 'auto';
          }
        } else {
          const reflectionExit = smootherstep(0.865, 0.985, localT);
          if (refs.reflectionWrap) {
            const wrapOpacity = clamp01(1 - reflectionExit);
            const wrapBlur = reflectionExit * 7.5;
            const wrapY = -reflectionExit * 14;
            refs.reflectionWrap.style.opacity = wrapOpacity.toFixed(3);
            refs.reflectionWrap.style.transform =
              Math.abs(wrapY) < 0.05 ? 'none' : `translate3d(0, ${wrapY.toFixed(2)}px, 0)`;
            refs.reflectionWrap.style.filter =
              wrapBlur < 0.08 ? 'none' : `blur(${wrapBlur.toFixed(2)}px)`;
            refs.reflectionWrap.style.willChange =
              reflectionExit > 0.005 && reflectionExit < 0.995
                ? 'transform, opacity, filter'
                : 'auto';
          }
        }
      }

      timelineStateRef.current = tlState;
    },
    [onActivePrincipleChange, timelineStateRef]
  );

  // Re-apply current wipe & transforms right after line arrays update (language switch or resize)
  useLayoutEffect(() => {
    if (reducedMotion) return;
    applyTimelineProgress(lastProgressRef.current, isSequenceActiveRef.current);
  }, [linesByIndex, reducedMotion, applyTimelineProgress]);

  // Measure lines on mount, language change, fonts ready, and resize
  useLayoutEffect(() => {
    if (reducedMotion) return;
    remeasureAllLines();
  }, [fullTexts, reducedMotion, remeasureAllLines]);

  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const stageEl = stageRef.current;
    if (!stageEl) return;

    let rafId = 0;
    let lastObservedWidth = Math.round(stageEl.clientWidth);

    const scheduleMeasure = (forceRefresh = false) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const nextWidth = Math.round(stageEl.clientWidth);
        const widthChanged = Math.abs(nextWidth - lastObservedWidth) > 1;
        if (!forceRefresh && !widthChanged) {
          return;
        }
        lastObservedWidth = nextWidth;
        remeasureAllLines();
        ScrollTrigger.refresh();
      });
    };

    const ro = new ResizeObserver(() => scheduleMeasure(false));
    ro.observe(stageEl);

    let active = true;
    document.fonts?.ready.then(() => {
      if (active) scheduleMeasure(true);
    });

    const onOrientationChange = () => scheduleMeasure(true);
    window.addEventListener('orientationchange', onOrientationChange);
    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('orientationchange', onOrientationChange);
    };
  }, [reducedMotion, remeasureAllLines]);

  // Single master GSAP ScrollTrigger pinning the visual stage for all 10 principles
  useLayoutEffect(() => {
    if (reducedMotion) {
      // Ensure WebGL scene falls back to DOM anchorRefs in reduced-motion stacked layout
      if (timelineStateRef.current) {
        timelineStateRef.current.active = false;
        timelineStateRef.current.cues = {};
      }
      return;
    }

    const trackEl = trackRef.current;
    const stageEl = stageRef.current;
    if (!trackEl || !stageEl) return;

    const ctx = gsap.context(() => {
      // Single unified pinned timeline driving all 10 sequential principle states.
      // 3D visual activation is locked strictly to this ScrollTrigger's lifecycle (start: 'top top').
      const mainTrigger = ScrollTrigger.create({
        trigger: trackEl,
        start: 'top top',
        end: () => `+=${computeTimelineScrollDistancePx(segmentsRef.current, window.innerHeight)}`,
        pin: stageEl,
        pinSpacing: true,
        scrub: 0.95,
        invalidateOnRefresh: true,
        anticipatePin: 1,
        onEnter: (self) => {
          isSequenceActiveRef.current = true;
          lastProgressRef.current = self.progress;
          applyTimelineProgress(self.progress, true);
        },
        onEnterBack: (self) => {
          isSequenceActiveRef.current = true;
          lastProgressRef.current = self.progress;
          applyTimelineProgress(self.progress, true);
        },
        onLeave: () => {
          isSequenceActiveRef.current = false;
          lastProgressRef.current = 1;
          applyTimelineProgress(1, false);
        },
        onLeaveBack: () => {
          isSequenceActiveRef.current = false;
          lastProgressRef.current = 0;
          applyTimelineProgress(0, false);
        },
        onUpdate: (self) => {
          lastProgressRef.current = self.progress;
          isSequenceActiveRef.current = self.isActive;
          applyTimelineProgress(self.progress, self.isActive);
        },
      });

      scrollTriggerRef.current = mainTrigger;
      lastProgressRef.current = mainTrigger.progress;
      isSequenceActiveRef.current = mainTrigger.isActive;
      applyTimelineProgress(mainTrigger.progress, mainTrigger.isActive);
    }, trackRef);

    return () => {
      scrollTriggerRef.current = null;
      isSequenceActiveRef.current = false;
      if (timelineStateRef.current) {
        timelineStateRef.current.active = false;
        timelineStateRef.current.cues = {};
      }
      ctx.revert();
    };
  }, [reducedMotion, applyTimelineProgress, timelineStateRef]);

  // Refresh ScrollTrigger cleanly after switching EN | ID (reflection lengths alter segment weights)
  useEffect(() => {
    if (reducedMotion) return;
    const raf = requestAnimationFrame(() => {
      remeasureAllLines();
      ScrollTrigger.refresh();
    });
    return () => cancelAnimationFrame(raf);
  }, [language, reducedMotion, remeasureAllLines]);

  // Clean up any in-flight principle jump scroll animation
  const jumpScrollCleanupRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      jumpScrollCleanupRef.current?.();
      jumpScrollCleanupRef.current = null;
    };
  }, []);

  // Expose exact timeline jump target for Contents accordion & URL hash deep links
  useImperativeHandle(
    ref,
    () => ({
      scrollToPrinciple(principleId: string, instant = false) {
        const target = principles.find((p) => p.id === principleId);
        if (!target) return false;
        const slug = getPrincipleSlug(target);

        jumpScrollCleanupRef.current?.();
        jumpScrollCleanupRef.current = null;

        if (reducedMotion || !scrollTriggerRef.current) {
          const el = document.getElementById(slug);
          if (el) {
            el.scrollIntoView({ behavior: instant ? 'auto' : 'smooth', block: 'start' });
            return true;
          }
          return false;
        }

        const segIndex = segmentsRef.current.findIndex((s) => s.principle.id === principleId);
        const seg = segIndex >= 0 ? segmentsRef.current[segIndex] : undefined;
        if (!seg) return false;

        // Lock active indicator directly to destination during programmatic jump so it never flickers
        isProgrammaticJumpRef.current = true;
        lastActiveIndexRef.current = segIndex;
        onActivePrincipleChange(seg.principle.id, seg.principle.chapterId);

        const stBefore = scrollTriggerRef.current;
        const trackEl = trackRef.current;
        const measuredTop = trackEl
          ? Math.round(trackEl.getBoundingClientRect().top + window.scrollY)
          : stBefore.start;
        const needsRefresh = Math.abs(measuredTop - stBefore.start) > 2;

        let cancelled = false;
        let rafId = 0;

        const abortOnUserInput = () => {
          cancelled = true;
          cleanup();
        };

        const abortOnKey = (event: KeyboardEvent) => {
          if (
            event.key === 'ArrowUp' ||
            event.key === 'ArrowDown' ||
            event.key === 'PageUp' ||
            event.key === 'PageDown' ||
            event.key === 'Home' ||
            event.key === 'End' ||
            event.key === ' '
          ) {
            abortOnUserInput();
          }
        };

        const cleanup = () => {
          if (rafId) {
            window.cancelAnimationFrame(rafId);
            rafId = 0;
          }
          window.removeEventListener('wheel', abortOnUserInput);
          window.removeEventListener('touchstart', abortOnUserInput);
          window.removeEventListener('keydown', abortOnKey);
          isProgrammaticJumpRef.current = false;
          if (jumpScrollCleanupRef.current === cancel) {
            jumpScrollCleanupRef.current = null;
          }
        };

        const cancel = () => {
          cancelled = true;
          cleanup();
        };

        jumpScrollCleanupRef.current = cancel;

        const executeJump = () => {
          if (cancelled) return;
          const st = scrollTriggerRef.current;
          if (!st) {
            cleanup();
            return;
          }
          const total = Math.max(st.end - st.start, 1);
          const rawDestY = Math.round(st.start + seg.readProgress * total);
          const destY = Math.max(st.start, Math.min(st.end, rawDestY));

          if (instant) {
            window.scrollTo({ top: destY, left: 0, behavior: 'instant' });
            ScrollTrigger.update();
            isSequenceActiveRef.current = true;
            lastProgressRef.current = seg.readProgress;
            applyTimelineProgress(seg.readProgress, true);
            cleanup();
            return;
          }

          const startY = window.scrollY;
          const delta = destY - startY;
          if (Math.abs(delta) < 2) {
            window.scrollTo({ top: destY, left: 0, behavior: 'instant' });
            ScrollTrigger.update();
            cleanup();
            return;
          }

          // Natural C2-continuous smootherstep glide (zero launch jerk, zero landing bump,
          // strictly monotonic with no bounce/overshoot) scaled proportionally across 1.3s–1.8s.
          const absDelta = Math.abs(delta);
          const durationMs =
            absDelta < 800
              ? Math.max(550, (absDelta / 800) * 1300)
              : Math.min(1800, Math.max(1300, 1240 + ((absDelta - 800) / 15200) * 560));
          const startTime = performance.now();

          window.addEventListener('wheel', abortOnUserInput, { passive: true });
          window.addEventListener('touchstart', abortOnUserInput, { passive: true });
          window.addEventListener('keydown', abortOnKey);

          const tick = (now: number) => {
            if (cancelled) return;
            const t = clamp01((now - startTime) / durationMs);
            const eased = smootherstep(0, 1, t);
            const nextY = t >= 1 ? destY : startY + delta * eased;
            window.scrollTo({ top: nextY, left: 0, behavior: 'instant' });

            if (t >= 1) {
              ScrollTrigger.update();
              cleanup();
              return;
            }
            rafId = window.requestAnimationFrame(tick);
          };

          rafId = window.requestAnimationFrame(tick);
        };

        if (needsRefresh) {
          ScrollTrigger.refresh();
          // Run one frame after refresh so GSAP's internal scrollBehavior restoration finishes first.
          rafId = window.requestAnimationFrame(executeJump);
        } else {
          executeJump();
        }

        return true;
      },
    }),
    [principles, reducedMotion, applyTimelineProgress, onActivePrincipleChange]
  );

  // Accessible reduced-motion fallback: normal stacked vertical layout with full readability,
  // with the 3D layer strictly clipped to the Ten Principles section bounds.
  if (reducedMotion) {
    return (
      <section
        id="chapter-understanding-existence"
        aria-label="Ten Principles"
        className="relative mt-[clamp(7.5rem,14svh,11.5rem)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0"
          style={{ clipPath: 'inset(0)' }}
        >
          <Suspense fallback={null}>
            <LazyPhilosophy3DScene
              activeSculptureKey={activeSculptureKey}
              anchorRefs={anchorRefs}
              onWebglFallback={onWebglFallback}
            />
          </Suspense>
        </div>
        {principles.map((principle) => (
          <PrincipleSection
            key={principle.id}
            principle={principle}
            language={language}
            isActive={principle.id === activePrincipleId}
            onNavigatePrinciple={onNavigatePrinciple}
            onSelectPrinciple={onSelectPrinciple}
            registerAnchor={registerAnchor}
            webglFallback={webglFallback}
          />
        ))}
      </section>
    );
  }

  const pendingCopy = MANUSCRIPT_PENDING_COPY[language];

  return (
    <section
      id="chapter-understanding-existence"
      aria-label="Ten Principles"
      className="relative z-10 mt-[clamp(7.5rem,14svh,11.5rem)]"
    >
      {/* Unified scroll track driving one single pinned cinematic stage */}
      <div ref={trackRef} className="relative w-full">
        <div
          ref={stageRef}
          data-testid="principles-cinematic-stage"
          className="principle-viewport relative w-full overflow-x-clip bg-transparent"
        >
          {/* Single persistent WebGL scene kept mounted for continuous 60 FPS scrolling */}
          <Suspense fallback={null}>
            <LazyPhilosophy3DScene
              activeSculptureKey={activeSculptureKey}
              anchorRefs={anchorRefs}
              timelineStateRef={timelineStateRef}
              embedded
              onWebglFallback={onWebglFallback}
            />
          </Suspense>
          {principles.map((principle, idx) => {
            const isSemesta = principle.id === 'p-01';
            const slug = getPrincipleSlug(principle);
            const fullText = fullTexts[idx];
            const lines = linesByIndex[idx] ?? [fullText];
            // Sync exact current line count and trim stale refs after resize / language switch
            const refsEntry = domRefs.current[idx];
            if (refsEntry) {
              refsEntry.lineCount = lines.length;
              refsEntry.lineWraps.length = lines.length;
              refsEntry.lineSharps.length = lines.length;
              refsEntry.lineEdges.length = lines.length;
            }
            const headingTitle = principle.titleId ?? `Principle ${principle.number}`;
            const headingSubtitle = principle.subtitleEn ?? pendingCopy.subtitlePending;

            const reflectionTypographyClass =
              'reflection-text max-w-none overflow-visible text-[clamp(0.84rem,0.8rem+0.2vw,0.98rem)] font-light leading-[1.54] text-[#D4D4D8] min-[1025px]:max-w-[52ch] min-[1025px]:text-[14.5px] min-[1025px]:leading-[1.68] min-[1025px]:text-[#C8C5CE]';

            return (
              <article
                key={principle.id}
                id={slug}
                data-principle-id={principle.id}
                ref={(el) => {
                  domRefs.current[idx].root = el;
                }}
                style={{
                  visibility: 'hidden',
                  opacity: 0,
                  pointerEvents: 'none',
                }}
                className="principle-viewport absolute inset-0 z-10 flex w-full flex-col justify-start overflow-x-clip bg-transparent"
              >
                {/* WebGL-unavailable SVG fallback anchored proportionally per principle */}
                {webglFallback && (
                  <div
                    ref={(el) => {
                      domRefs.current[idx].fallback = el;
                    }}
                    aria-hidden="true"
                    className="principle-webgl-fallback pointer-events-none absolute left-1/2 top-[42%] h-[270px] max-h-[300px] min-h-[210px] w-[270px] max-w-[82vw] -translate-x-1/2 -translate-y-1/2 md:h-[380px] md:max-h-[420px] md:min-h-[280px] md:w-[380px] min-[1025px]:left-[72%] min-[1025px]:top-1/2 min-[1025px]:h-[62vh] min-[1025px]:min-h-[560px] min-[1025px]:max-h-none min-[1025px]:w-[540px] min-[1025px]:max-w-[44vw]"
                  >
                    <SculptureFallbackSvg index={idx} accentHex={principle.accentHex} />
                  </div>
                )}

                <div className="principle-layout-grid principle-viewport mx-auto flex w-full flex-col justify-start overflow-visible px-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] pt-[max(1.25rem,env(safe-area-inset-top,0px))] max-[1024px]:md:mx-auto max-[1024px]:md:max-w-2xl max-[1024px]:md:px-10 max-[1024px]:md:pb-[max(2rem,env(safe-area-inset-bottom,0px))] max-[1024px]:md:pt-[max(2.25rem,env(safe-area-inset-top,0px))] min-[1025px]:grid min-[1025px]:h-full min-[1025px]:min-h-0 min-[1025px]:max-w-7xl min-[1025px]:grid-cols-12 min-[1025px]:items-center min-[1025px]:gap-12 min-[1025px]:px-20 min-[1025px]:py-10">
                  {/* Text column: unified 3-part layout on mobile/tablet portrait
                      (Heading -> flexible 3D Visual Stage -> bottom Reflection),
                      clean left editorial column (max-width: 520px) on desktop (> 1024px) */}
                  <div className="principle-text-col flex flex-1 flex-col justify-start overflow-visible min-[1025px]:col-span-6 min-[1025px]:col-start-1 min-[1025px]:h-auto min-[1025px]:max-w-[520px] min-[1025px]:justify-center">
                    {/* Part 1: Heading Area (Numeral + Indonesian title + English tagline) */}
                    <div
                      ref={(el) => {
                        domRefs.current[idx].header = el;
                      }}
                      data-heading-area=""
                      className="principle-heading-area flex-none space-y-0 md:space-y-1 min-[1025px]:space-y-5"
                    >
                      <p
                        ref={(el) => {
                          domRefs.current[idx].numeral = el;
                        }}
                        aria-label={principle.number}
                        style={isSemesta ? { opacity: 0 } : undefined}
                        className="philosophy-display-numeral whitespace-nowrap text-[clamp(3.25rem,10.5vw,5rem)] font-light leading-[0.92] tracking-[0.02em] text-[#F4F1F8] min-[1025px]:text-[clamp(4.85rem,6.2vw,5.75rem)] min-[1025px]:leading-[0.84]"
                      >
                        {principle.number}
                      </p>

                      <div className="space-y-1 md:space-y-1.5">
                        <h3
                          ref={(el) => {
                            domRefs.current[idx].title = el;
                          }}
                          style={isSemesta ? { opacity: 0 } : undefined}
                          className="philosophy-heading mt-[0.35rem] text-[clamp(1.8rem,5.8vw,2.65rem)] font-normal leading-[1.08] tracking-[-0.025em] text-[#F4F1F8] min-[1025px]:mt-0 min-[1025px]:text-[clamp(2.25rem,3.4vw,3rem)] min-[1025px]:font-light"
                        >
                          {headingTitle}
                        </h3>

                        <p
                          ref={(el) => {
                            domRefs.current[idx].subtitle = el;
                          }}
                          style={isSemesta ? { opacity: 0 } : undefined}
                          className="philosophy-subtitle"
                        >
                          <span className="philosophy-subtitle-text">{headingSubtitle}</span>
                        </p>
                      </div>
                    </div>

                    {/* Part 2: Flexible 3D Visual Stage (absorbs extra vertical space when
                        Reflection is short or mobile toolbar hides, shrinks cleanly to min-height
                        when Reflection is long so Reflection stays anchored consistently at bottom) */}
                    <div
                      data-visual-stage=""
                      aria-hidden="true"
                      className="principle-visual-stage my-2 min-h-[100px] w-full flex-1 md:my-4 md:min-h-[180px] min-[1025px]:hidden"
                    />

                    {/* Part 3: Reflection Area (flex-none, always sits naturally after 3D Visual Stage) */}
                    <div data-reflection-block="" className="principle-reflection-block flex-none overflow-visible min-[1025px]:mt-8">
                      <p
                        ref={(el) => {
                          domRefs.current[idx].eyebrow = el;
                        }}
                        style={{ opacity: 0 }}
                        className="mb-2 text-[0.75rem] font-medium uppercase tracking-[0.18em] text-[#A79EC2] min-[1025px]:mb-2.5 min-[1025px]:text-[11px] min-[1025px]:tracking-[0.2em]"
                      >
                        {pendingCopy.reflectionLabel}
                      </p>

                      <div
                        ref={(el) => {
                          domRefs.current[idx].reflectionWrap = el;
                        }}
                        className="relative overflow-visible"
                      >
                        {/* Screen-reader canonical paragraph read once */}
                        <p lang={language} className="sr-only">
                          {fullText}
                        </p>

                        {/* Hidden native-wrap measurement node using identical typography & hyphenation */}
                        <p
                          ref={(el) => {
                            domRefs.current[idx].measure = el;
                          }}
                          lang={language}
                          aria-hidden="true"
                          className={`pointer-events-none invisible absolute left-0 top-0 m-0 w-full select-none ${reflectionTypographyClass}`}
                        >
                          {fullText}
                        </p>

                        {/* Animated visual lines: full-justified on non-final lines, left-aligned on final line */}
                        <div
                          lang={language}
                          aria-hidden="true"
                          className={`m-0 ${reflectionTypographyClass}`}
                        >
                          {lines.map((line, lineIdx) => {
                            const isLastLine = lineIdx === lines.length - 1;
                            const lineAlignClass = isLastLine
                              ? 'philosophy-body-justify-line-last'
                              : 'philosophy-body-justify-line';
                            const gradientSliceStyle = {
                              backgroundSize: `100% ${lines.length * 100}%`,
                              backgroundPosition: `0% ${
                                lines.length > 1 ? (lineIdx / (lines.length - 1)) * 100 : 0
                              }%`,
                            };

                            return (
                              <span
                                key={`${principle.id}-${language}-${lineIdx}`}
                                ref={(el) => {
                                  domRefs.current[idx].lineWraps[lineIdx] = el;
                                }}
                                className="relative block"
                              >
                                {/* Razor-sharp revealed layer clipped cleanly behind moving L→R mask */}
                                <span
                                  ref={(el) => {
                                    domRefs.current[idx].lineSharps[lineIdx] = el;
                                  }}
                                  style={{ opacity: 0, ...gradientSliceStyle }}
                                  className={`reflection-gradient-text block ${lineAlignClass}`}
                                >
                                  {line}
                                </span>

                                {/* Narrow soft blur strictly along the moving leading edge */}
                                <span
                                  ref={(el) => {
                                    domRefs.current[idx].lineEdges[lineIdx] = el;
                                  }}
                                  style={{
                                    opacity: 0,
                                    filter: `blur(${WIPE_EDGE_BLUR_PX}px)`,
                                    ...gradientSliceStyle,
                                  }}
                                  className={`reflection-gradient-text pointer-events-none absolute inset-0 block select-none ${lineAlignClass}`}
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
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
});
