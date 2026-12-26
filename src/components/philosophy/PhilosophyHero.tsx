import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PHILOSOPHY_HERO,
  PHILOSOPHY_PREFACE,
  type LanguageCode,
} from '../../data/philosophy';
import { SectionHeaderRow } from './SectionHeaderRow';
import {
  ElectricObsidianCanvas,
  type OrbDragState,
} from './hero/ElectricObsidianCanvas';

interface PhilosophyHeroProps {
  language: LanguageCode;
}

interface StageStyle {
  opacity: number;
  translateY: number;
  blurPx: number;
  visible: boolean;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Computes mutually separated opacity, optical blur-to-focus, and subtle vertical
 * displacement from ONE shared normalized scroll-progress value so the 3D sculpture
 * and typography move as a single deterministic, reversible sequence.
 */
function computeStageStyle(
  progress: number,
  enterStart: number,
  enterEnd: number,
  exitStart: number,
  exitEnd: number,
  isFirst = false,
  isLast = false
): StageStyle {
  const fadeIn = isFirst ? 1 : smootherstep(enterStart, enterEnd, progress);
  const fadeOut = isLast ? 1 : 1 - smootherstep(exitStart, exitEnd, progress);
  const opacity = fadeIn * fadeOut;

  // Blur resolves smoothly slightly ahead of full opacity so text reads crisply right away
  const enterFocus = isFirst ? 1 : smootherstep(0, 0.85, fadeIn);
  const exitSoftness = isLast ? 0 : 1 - fadeOut;
  const enterBlur = isFirst ? 0 : (1 - enterFocus) * 6;
  const exitBlur = isLast ? 0 : exitSoftness * 4.5;
  const blurPx = enterBlur + exitBlur;

  const enterLift = isFirst ? 0 : (1 - fadeIn) * 20;
  const exitLift = isLast ? 0 : -exitSoftness * 14;

  return {
    opacity,
    translateY: enterLift + exitLift,
    blurPx,
    visible: opacity > 0.008,
  };
}

const WORD_BLUR_MAX_PX = 4.5;
const WORD_BASE_OPACITY = 0.14;
const WORD_REDUCED_BASE_OPACITY = 0.2;

/**
 * Splits text strictly on whitespace so every word animates independently while
 * preserving exact approved punctuation, spacing (e.g. `activities :`), copy-paste,
 * and natural browser line wrapping.
 */
function splitWords(text: string): string[] {
  return text.trim().split(/\s+/);
}

/**
 * Applies a continuous, reversible left-to-right optical focus wave across the
 * word spans of a single narrative stage.
 * - Words behind the reading head are crisp (`blur: 0px`, `opacity: 1`).
 * - Words at the reading head smoothly melt into focus across a soft window.
 * - Words ahead stay faintly visible and softly blurred (`blur: 4.5px`, `opacity: 0.14`).
 */
function applyWordWaveToDom(
  words: Array<HTMLSpanElement | null>,
  progress: number,
  revealStart: number,
  revealEnd: number,
  reducedMotion: boolean
) {
  const count = words.length;
  if (count === 0) return;

  const span = Math.max(revealEnd - revealStart, 0.0001);
  // Fractional overlap so ~4-5 adjacent words sit in the focus gradient at once
  const wordWindow = Math.max(0.11, Math.min(0.24, 3.6 / count));
  const globalT = (progress - revealStart) / span;
  const maxStart = 1 - wordWindow;
  const baseOpacity = reducedMotion ? WORD_REDUCED_BASE_OPACITY : WORD_BASE_OPACITY;

  for (let i = 0; i < count; i += 1) {
    const el = words[i];
    if (!el) continue;

    const wStart = count === 1 ? 0 : (i / (count - 1)) * maxStart;
    const raw = clamp01((globalT - wStart) / wordWindow);
    const eased = smootherstep(0, 1, raw);

    const opacity = baseOpacity + (1 - baseOpacity) * eased;
    el.style.opacity = opacity.toFixed(3);

    if (reducedMotion) {
      if (el.style.filter !== 'none') el.style.filter = 'none';
    } else {
      const blurPx = (1 - eased) * WORD_BLUR_MAX_PX;
      const nextFilter = blurPx > 0.06 ? `blur(${blurPx.toFixed(2)}px)` : 'none';
      if (el.style.filter !== nextFilter) el.style.filter = nextFilter;
    }
  }
}

function applyStageToDom(
  el: HTMLElement | null,
  stage: StageStyle,
  isActiveForReduced: boolean,
  reducedMotion: boolean
) {
  if (!el) return;

  if (reducedMotion) {
    el.style.opacity = isActiveForReduced ? '1' : '0';
    el.style.visibility = isActiveForReduced ? 'visible' : 'hidden';
    el.style.transform = 'none';
    el.style.filter = 'none';
    el.style.pointerEvents = isActiveForReduced ? 'auto' : 'none';
    return;
  }

  el.style.opacity = stage.opacity.toFixed(4);
  el.style.visibility = stage.visible ? 'visible' : 'hidden';
  el.style.transform =
    Math.abs(stage.translateY) > 0.05
      ? `translate3d(0, ${stage.translateY.toFixed(2)}px, 0)`
      : 'translate3d(0, 0, 0)';
  el.style.filter = stage.blurPx > 0.06 ? `blur(${stage.blurPx.toFixed(2)}px)` : 'none';
  el.style.pointerEvents = stage.opacity > 0.35 ? 'auto' : 'none';
}

const MAX_ORB_ROT = Math.PI / 2; // ±90 degrees on both X and Y axes

export function PhilosophyHero({ language }: PhilosophyHeroProps) {
  const trackRef = useRef<HTMLElement | null>(null);
  const progressRef = useRef(0);
  const orbTravelVhRef = useRef(0);
  const isOrbHiddenRef = useRef(false);
  const isVisibleRef = useRef(true);
  const orbContainerRef = useRef<HTMLDivElement | null>(null);
  const orbHandleRef = useRef<HTMLDivElement | null>(null);
  const heroTitleRef = useRef<HTMLDivElement | null>(null);
  const stage1Ref = useRef<HTMLDivElement | null>(null);
  const stage2Ref = useRef<HTMLDivElement | null>(null);
  const stage3Ref = useRef<HTMLDivElement | null>(null);
  const stage1WordsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const stage2WordsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const stage3WordsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const reducedMotionRef = useRef(false);
  const lastStageIdxRef = useRef(0);
  const usingFallbackSyncRef = useRef(false);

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
  const paragraphs = PHILOSOPHY_PREFACE.paragraphs[language];
  const stageWords = useMemo(
    () => [
      splitWords(paragraphs[0]),
      splitWords(paragraphs[1]),
      splitWords(paragraphs[2]),
    ],
    [paragraphs]
  );

  // Single deterministic synchronization callback driven by ElectricObsidianCanvas's smoothedProgress
  const syncTypographyToProgress = useCallback((p: number) => {
    const stageIdx = p < 0.15 ? 0 : p < 0.43 ? 1 : p < 0.73 ? 2 : 3;
    const reduced = reducedMotionRef.current;

    // Non-overlapping scroll windows keeping The Preface strictly below the fold on initial entry (p = 0):
    // Title: 0.00 -> 0.14 | silence: 0.14 -> 0.16
    // Stage 01 ("Work shows what..."): 0.16 -> 0.42 | silence: 0.42 -> 0.44
    // Stage 02 ("In daily life..."): 0.44 -> 0.72 | silence: 0.72 -> 0.74
    // Stage 03 ("These are personal reflections..."): 0.74 -> 1.00
    const titleStage = computeStageStyle(p, 0, 0.01, 0.06, 0.14, true, false);
    const s1 = computeStageStyle(p, 0.16, 0.22, 0.36, 0.42, false, false);
    const s2 = computeStageStyle(p, 0.44, 0.49, 0.66, 0.72, false, false);
    const s3 = computeStageStyle(p, 0.74, 0.79, 1.0, 1.0, false, true);

    applyStageToDom(heroTitleRef.current, titleStage, stageIdx === 0, reduced);
    applyStageToDom(stage1Ref.current, s1, stageIdx === 1, reduced);
    applyStageToDom(stage2Ref.current, s2, stageIdx === 2, reduced);
    applyStageToDom(stage3Ref.current, s3, stageIdx === 3, reduced);

    // Per-word sequential blur-to-sharp reveal (strictly tied to the exact same progress value)
    if (s1.visible || reduced) {
      applyWordWaveToDom(stage1WordsRef.current, p, 0.16, 0.34, reduced);
    }
    if (s2.visible || reduced) {
      applyWordWaveToDom(stage2WordsRef.current, p, 0.44, 0.64, reduced);
    }
    if (s3.visible || reduced) {
      applyWordWaveToDom(stage3WordsRef.current, p, 0.74, 0.93, reduced);
    }

    // Fallback orb parallax sync when WebGL context is unavailable (0vh -> +88vh, no shrink/fade)
    if (usingFallbackSyncRef.current && orbContainerRef.current) {
      const travelVh = Math.max(0, Math.min(88, orbTravelVhRef.current));
      orbContainerRef.current.style.transform = `translate3d(0, ${travelVh.toFixed(2)}vh, 0)`;
      orbContainerRef.current.style.opacity = '1';
      orbContainerRef.current.style.visibility = isOrbHiddenRef.current ? 'hidden' : 'visible';
    }

    if (stageIdx !== lastStageIdxRef.current) {
      lastStageIdxRef.current = stageIdx;
      setActiveStageIndex(stageIdx);
    }
  }, []);

  // Re-sync word spans immediately when switching EN <-> ID
  useEffect(() => {
    stage1WordsRef.current.length = stageWords[0].length;
    stage2WordsRef.current.length = stageWords[1].length;
    stage3WordsRef.current.length = stageWords[2].length;
    syncTypographyToProgress(progressRef.current);
  }, [language, stageWords, syncTypographyToProgress]);

  const handleCanvasFallback = useCallback(() => {
    usingFallbackSyncRef.current = true;
    syncTypographyToProgress(progressRef.current);
  }, [syncTypographyToProgress]);

  // Respect OS reduced-motion setting
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    syncTypographyToProgress(progressRef.current);

    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      syncTypographyToProgress(progressRef.current);
    };
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, [syncTypographyToProgress]);

  // Track hero visibility to pause WebGL loop when scrolled past AND relax touch snapping inside hero
  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const setHeroActive = (active: boolean) => {
      if (active) {
        document.documentElement.setAttribute('data-hero-active', 'true');
      } else {
        document.documentElement.removeAttribute('data-hero-active');
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const isIntersecting = entries.some((entry) => entry.isIntersecting);
        setHeroActive(isIntersecting);
      },
      { threshold: 0.02 }
    );

    observer.observe(track);
    setHeroActive(true);

    return () => {
      observer.disconnect();
      document.documentElement.removeAttribute('data-hero-active');
    };
  }, []);

  // Continuous, deterministic, reversible scroll progress mapped 0 -> 1 across the hero track
  useEffect(() => {
    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const track = trackRef.current;
      if (!track) return;

      const rect = track.getBoundingClientRect();
      const trackTop = rect.top + window.scrollY;
      const scrollable = Math.max(track.offsetHeight - window.innerHeight, 1);
      const scrolled = Math.max(0, -rect.top);
      const nextProgress = clamp01(scrolled / scrollable);
      progressRef.current = nextProgress;

      // Extended orb scroll range: 0px -> Contents.offsetTop + 300px (0vh -> 58vh Preface end -> 88vh full occlusion)
      const contentsEl = document.getElementById('contents');
      const contentsRect = contentsEl?.getBoundingClientRect();
      const contentsTop = contentsRect
        ? contentsRect.top + window.scrollY
        : trackTop + track.offsetHeight;
      const extendedEnd = Math.max(contentsTop + 300 - trackTop, scrollable + 300);

      const targetTravelVh =
        scrolled <= scrollable
          ? (scrolled / scrollable) * 58
          : 58 + clamp01((scrolled - scrollable) / Math.max(extendedEnd - scrollable, 1)) * 30;
      orbTravelVhRef.current = targetTravelVh;

      // Hide strictly once Contents covers the viewport top (or scrolled past extended range)
      // so zero pixels of the fixed orb ever appear over Principles 01–10.
      const occludedByContents = contentsRect ? contentsRect.top <= 0 : false;
      const orbHidden = occludedByContents || rect.bottom <= -320;
      isOrbHiddenRef.current = orbHidden;

      // Keep WebGL running smoothly through Contents entry, pausing only when fully occluded
      const inView = !orbHidden && rect.top < window.innerHeight;
      isVisibleRef.current = inView;

      // Apply visibility eagerly on scroll so rapid scroll-backs reveal the orb with zero lag
      if (orbContainerRef.current) {
        orbContainerRef.current.style.visibility = orbHidden ? 'hidden' : 'visible';
      }
      if (orbHandleRef.current) {
        orbHandleRef.current.style.pointerEvents = orbHidden ? 'none' : 'auto';
      }

      // If WebGL fell back to static SVG, sync typography and orb directly from scroll progress
      if (usingFallbackSyncRef.current) {
        syncTypographyToProgress(nextProgress);
      }
    };

    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updateProgress);
    };

    updateProgress();
    syncTypographyToProgress(progressRef.current);
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [syncTypographyToProgress]);

  // Direct ±90° X/Y rotation exclusively when dragging inside the circular orb hit-handle
  // (touching anywhere outside the orb preserves 100% native vertical page scrolling).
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

    orbDragRef.current.rotY = Math.max(
      -MAX_ORB_ROT,
      Math.min(MAX_ORB_ROT, orbDragRef.current.rotY + dRotY)
    );
    orbDragRef.current.rotX = Math.max(
      -MAX_ORB_ROT,
      Math.min(MAX_ORB_ROT, orbDragRef.current.rotX + dRotX)
    );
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
      ref={trackRef}
      id="philosophy-hero"
      aria-label="The Philosophy — Electric Obsidian"
      data-hero-stage={activeStageIndex + 1}
      className="hero-scroll-track relative z-[1] min-h-[100svh] border-b border-white/[0.08] bg-[#000000]"
    >
      {/* Fixed dead-center 3D Architectural Obsidian Prism layer (z-[1]) descending 0vh -> 88vh behind Contents (z-30) */}
      <div className="pointer-events-none fixed inset-0 z-[1] flex items-center justify-center">
        <div
          ref={orbContainerRef}
          className="relative flex h-full w-full items-center justify-center will-change-transform"
        >
          <ElectricObsidianCanvas
            progressRef={progressRef}
            orbTravelVhRef={orbTravelVhRef}
            isOrbHiddenRef={isOrbHiddenRef}
            orbDragRef={orbDragRef}
            orbContainerRef={orbContainerRef}
            orbHandleRef={orbHandleRef}
            isVisibleRef={isVisibleRef}
            onProgressFrame={syncTypographyToProgress}
            onFallback={handleCanvasFallback}
          />

          {/* Direct-drag hit zone centered strictly on the prism (vertical scroll stays native outside it) */}
          <div
            ref={orbHandleRef}
            onPointerDown={handleOrbPointerDown}
            onPointerMove={handleOrbPointerMove}
            onPointerUp={handleOrbPointerUp}
            onPointerCancel={handleOrbPointerUp}
            role="presentation"
            className="pointer-events-auto absolute h-[48svh] max-h-[480px] w-[70vw] max-w-[380px] cursor-grab rounded-[36%] [touch-action:none] active:cursor-grabbing"
          />
        </div>
      </div>

      {/* Single sticky full-viewport stage spanning Hero through Preface end (transparent so centered z-[1] prism commands the frame) */}
      <div className="hero-sticky-stage pointer-events-none sticky top-0 z-20 flex w-full flex-col overflow-hidden bg-transparent select-none">
        {/* Top eyebrow row preserving global navbar horizontal alignment */}
        <div className="pointer-events-none relative z-20 shrink-0">
          <SectionHeaderRow>
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#C7A2F2] sm:text-[12px]">
              {PHILOSOPHY_HERO.eyebrow}
            </p>
          </SectionHeaderRow>
        </div>

        {/* Opening Hero Title Frame — lower-left luxury lockup (bottom: 11svh, left: 24px, z-20) lightly overlapping the bottom tip of the centered prism */}
        <div
          ref={heroTitleRef}
          aria-hidden={activeStageIndex !== 0}
          className="pointer-events-none absolute inset-x-0 bottom-[11svh] z-20 px-6 will-change-[transform,opacity,filter] sm:px-10 md:px-12 lg:px-14 xl:px-16"
        >
          <div className="mx-auto w-full max-w-[1380px]">
            <h1 className="w-full max-w-full text-left drop-shadow-[0_8px_32px_rgba(0,0,0,0.92)]">
              <span className="philosophy-hero-lead block whitespace-nowrap text-[clamp(3.4rem,13.5vw,6.2rem)]">
                {PHILOSOPHY_HERO.headlineLead}
              </span>
              <span className="philosophy-hero-emphasis block whitespace-nowrap text-[clamp(2.2rem,8.5vw,3.8rem)]">
                {PHILOSOPHY_HERO.headlineEmphasis}
              </span>
            </h1>
          </div>
        </div>

        {/* Preface editorial region (Stages 01–03) — strictly above the z-[1] prism at z-20, revealed cleanly on scroll down */}
        <div className="pointer-events-none relative z-20 mx-auto flex min-h-0 w-full max-w-[1380px] flex-1 flex-col justify-end px-6 pb-[calc(11svh+env(safe-area-inset-bottom,0px))] min-[400px]:px-7 sm:px-10 sm:pb-[12svh] md:px-12 lg:px-14 lg:pb-[14svh] xl:px-16">
          <div className="relative w-full drop-shadow-[0_4px_24px_rgba(0,0,0,0.92)]">
            {/* Stage 01 — Opening Preface Statement ("Work shows what...") revealed cleanly on scroll down */}
            <div
              ref={stage1Ref}
              aria-hidden={activeStageIndex !== 1}
              style={{ opacity: 0, visibility: 'hidden' }}
              className="absolute inset-x-0 bottom-0 w-full will-change-[transform,opacity,filter]"
            >
              <p className="w-full max-w-full text-left text-[clamp(1.22rem,5.2vw,1.62rem)] font-light leading-[1.24] tracking-[-0.02em] text-[#EDEAF4] sm:max-w-[560px] sm:text-[clamp(1.55rem,3.3vw,2.05rem)] sm:leading-[1.2] md:max-w-[610px] lg:max-w-[760px] lg:text-[clamp(1.6rem,min(2.45vw,3.9vh),2.45rem)] lg:leading-[1.18] xl:max-w-[860px]">
                {stageWords[0].map((word, idx) => (
                  <Fragment key={`${language}-s1-${idx}`}>
                    <span
                      ref={(el) => {
                        stage1WordsRef.current[idx] = el;
                      }}
                      data-reveal-word="true"
                      className="inline-block"
                      style={{ opacity: WORD_BASE_OPACITY, filter: `blur(${WORD_BLUR_MAX_PX}px)` }}
                    >
                      {word}
                    </span>
                    {idx < stageWords[0].length - 1 ? ' ' : null}
                  </Fragment>
                ))}
              </p>
            </div>

            {/* Stage 02 — Full-Scale Editorial Statement (same gutter & strict non-overlapping zone) */}
            <div
              ref={stage2Ref}
              aria-hidden={activeStageIndex !== 2}
              style={{ opacity: 0, visibility: 'hidden' }}
              className="absolute inset-x-0 bottom-0 w-full will-change-[transform,opacity,filter]"
            >
              <p className="w-full max-w-full text-left text-[clamp(1.18rem,4.9vw,1.56rem)] font-light leading-[1.23] tracking-[-0.02em] text-[#EDEAF4] sm:max-w-[600px] sm:text-[clamp(1.5rem,3.1vw,1.95rem)] sm:leading-[1.2] md:max-w-[650px] lg:max-w-[880px] lg:text-[clamp(1.55rem,min(2.35vw,3.8vh),2.35rem)] lg:leading-[1.18] xl:max-w-[960px]">
                {stageWords[1].map((word, idx) => (
                  <Fragment key={`${language}-s2-${idx}`}>
                    <span
                      ref={(el) => {
                        stage2WordsRef.current[idx] = el;
                      }}
                      data-reveal-word="true"
                      className="inline-block"
                      style={{ opacity: WORD_BASE_OPACITY, filter: `blur(${WORD_BLUR_MAX_PX}px)` }}
                    >
                      {word}
                    </span>
                    {idx < stageWords[1].length - 1 ? ' ' : null}
                  </Fragment>
                ))}
              </p>
            </div>

            {/* Stage 03 — Final Reflection */}
            <div
              ref={stage3Ref}
              aria-hidden={activeStageIndex !== 3}
              style={{ opacity: 0, visibility: 'hidden' }}
              className="absolute inset-x-0 bottom-0 w-full will-change-[transform,opacity,filter]"
            >
              <p className="w-full max-w-full text-left text-[clamp(1.22rem,5.2vw,1.62rem)] font-light leading-[1.24] tracking-[-0.02em] text-[#EDEAF4] sm:max-w-[560px] sm:text-[clamp(1.55rem,3.3vw,2.05rem)] sm:leading-[1.2] md:max-w-[610px] lg:max-w-[780px] lg:text-[clamp(1.6rem,min(2.45vw,3.9vh),2.45rem)] lg:leading-[1.18] xl:max-w-[860px]">
                {stageWords[2].map((word, idx) => (
                  <Fragment key={`${language}-s3-${idx}`}>
                    <span
                      ref={(el) => {
                        stage3WordsRef.current[idx] = el;
                      }}
                      data-reveal-word="true"
                      className="inline-block"
                      style={{ opacity: WORD_BASE_OPACITY, filter: `blur(${WORD_BLUR_MAX_PX}px)` }}
                    >
                      {word}
                    </span>
                    {idx < stageWords[2].length - 1 ? ' ' : null}
                  </Fragment>
                ))}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
