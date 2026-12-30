import { useCallback, useEffect, useRef, useState } from 'react';
import { useSound } from '../../context/SoundContext';
import { useTheme } from '../../context/ThemeContext';
import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipArtifact } from '../../data/leadership';
import {
  computeDepthOfFieldPose,
  computeSingleArtifactRackFocus,
  formatNeutralFocusFilter,
  mapScrollProgressToFocusIndex,
  resolveActiveFocusIndex,
} from '../../utils/leadershipDepthOfField';
import {
  computeStickyRunwayProgress,
  evaluateLeadershipScrollStory,
  type LeadershipScrollStoryFrame,
} from '../../utils/leadershipScrollStory';

interface LeadershipDepthOfFieldGalleryProps {
  artifacts: readonly LeadershipArtifact[];
  activeIndex: number;
  language: LanguageCode;
  onActiveIndexChange: (nextIndex: number) => void;
  onRegisterImage: (index: number, node: HTMLImageElement | null) => void;
  onInspect: (index: number, triggerEl: HTMLElement | null) => void;
  /** Optional imperative callback inside rAF for coordinating hero fade & scroll cue. */
  onHeroProgressFrame?: (frame: LeadershipScrollStoryFrame) => void;
}

/**
 * Scroll-driven Depth of Field & Center-Focus Artifact Experience for /leadership (V6).
 *
 * - Single-artifact state (current genuine state): performs a calm camera-lens rack focus
 *   from soft entrance blur into razor-sharp `filter: none` center focus, with zero fake side panels.
 * - Multi-artifact state (activates automatically at >=2 real items): vertical scrolling continuously
 *   advances center focus across real artifacts with progressive neutral bokeh blur on adjacent items.
 * - Reverse scrolling restores prior focus seamlessly with zero React re-renders per scroll frame.
 */
export function LeadershipDepthOfFieldGallery({
  artifacts,
  activeIndex,
  language,
  onActiveIndexChange,
  onRegisterImage,
  onInspect,
  onHeroProgressFrame,
}: LeadershipDepthOfFieldGalleryProps) {
  const { theme } = useTheme();
  const { triggerViewerSound, triggerStepSound } = useSound();
  const isLightTheme = theme === 'light';
  const count = artifacts.length;
  const isSingle = count === 1;

  const runwayRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLDivElement | null>(null);
  const issuerRef = useRef<HTMLParagraphElement | null>(null);
  const metaRef = useRef<HTMLDListElement | null>(null);
  const actionRef = useRef<HTMLDivElement | null>(null);
  const hairlineRef = useRef<HTMLDivElement | null>(null);

  const heroCallbackRef = useRef(onHeroProgressFrame);
  heroCallbackRef.current = onHeroProgressFrame;
  const onActiveIndexRef = useRef(onActiveIndexChange);
  onActiveIndexRef.current = onActiveIndexChange;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const isLightRef = useRef(isLightTheme);
  isLightRef.current = isLightTheme;

  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const applySingleFrame = useCallback((progress: number, isMobile: boolean, reduced: boolean) => {
    const story = evaluateLeadershipScrollStory(progress, { isMobile, reducedMotion: reduced });
    const focus = computeSingleArtifactRackFocus(progress, {
      isMobile,
      isLightTheme: isLightRef.current,
      reducedMotion: reduced,
    });

    const panel = panelRefs.current[0];
    if (panel) {
      panel.style.opacity = focus.opacity.toFixed(3);
      panel.style.transform = `translate3d(0px, ${focus.yPx.toFixed(2)}px, 0px) scale(${focus.scale.toFixed(4)})`;
      panel.style.filter = formatNeutralFocusFilter(focus.blurPx, focus.brightness);
      panel.dataset.focusTier = focus.tier;
    }

    if (haloRef.current) {
      haloRef.current.style.opacity = story.haloOpacity.toFixed(3);
    }
    if (titleRef.current) {
      titleRef.current.style.opacity = story.title.opacity.toFixed(3);
      titleRef.current.style.transform = `translate3d(0px, ${story.title.translateYPx.toFixed(2)}px, 0px)`;
    }
    if (issuerRef.current) {
      issuerRef.current.style.opacity = story.issuer.opacity.toFixed(3);
      issuerRef.current.style.transform = `translate3d(0px, ${story.issuer.translateYPx.toFixed(2)}px, 0px)`;
    }
    if (metaRef.current) {
      metaRef.current.style.opacity = story.metadata.opacity.toFixed(3);
      metaRef.current.style.transform = `translate3d(0px, ${story.metadata.translateYPx.toFixed(2)}px, 0px)`;
    }
    if (actionRef.current) {
      actionRef.current.style.opacity = story.action.opacity.toFixed(3);
      actionRef.current.style.transform = `translate3d(0px, ${story.action.translateYPx.toFixed(2)}px, 0px)`;
    }
    if (hairlineRef.current) {
      hairlineRef.current.style.transform = `scaleX(${story.hairlineScaleX.toFixed(4)})`;
    }

    heroCallbackRef.current?.(story);
  }, []);

  const applyMultiFrame = useCallback(
    (progress: number, isMobile: boolean, reduced: boolean) => {
      const heroStory = evaluateLeadershipScrollStory(progress, { isMobile, reducedMotion: reduced });
      const focusPosition = reduced
        ? activeIndexRef.current
        : mapScrollProgressToFocusIndex(progress, count);
      const spacingPx = isMobile
        ? Math.round(window.innerWidth * 0.78)
        : Math.round(Math.min(window.innerWidth * 0.46, 620));

      for (let i = 0; i < count; i += 1) {
        const el = panelRefs.current[i];
        if (!el) continue;
        const pose = computeDepthOfFieldPose(i - focusPosition, {
          isMobile,
          isLightTheme: isLightRef.current,
          reducedMotion: reduced,
          spacingPx,
        });
        el.style.opacity = pose.opacity.toFixed(3);
        el.style.transform = `translate3d(${pose.xPx.toFixed(2)}px, 0px, 0px) scale(${pose.scale.toFixed(4)})`;
        el.style.filter = formatNeutralFocusFilter(pose.blurPx, pose.brightness);
        el.style.zIndex = String(pose.zIndex);
        el.dataset.focusTier = pose.tier;
      }

      if (hairlineRef.current) {
        hairlineRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
      }
      if (!reduced) {
        const resolved = resolveActiveFocusIndex(focusPosition, count);
        if (resolved !== activeIndexRef.current) {
          activeIndexRef.current = resolved;
          onActiveIndexRef.current(resolved);
        }
      }
      heroCallbackRef.current?.(heroStory);
    },
    [count]
  );

  // Scroll-linked rAF loop with smooth reversible damping & clean listener teardown
  useEffect(() => {
    if (typeof window === 'undefined' || count === 0) return;

    if (reducedMotion) {
      if (isSingle) {
        applySingleFrame(1, window.innerWidth < 1024, true);
      } else {
        applyMultiFrame(
          count > 1 ? activeIndexRef.current / (count - 1) : 0,
          window.innerWidth < 1024,
          true
        );
      }
      return;
    }

    let rafId: number | null = null;
    let currentProgress = -1;
    let targetProgress = 0;

    const measure = () => {
      const el = runwayRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const leadInPx = isSingle ? window.innerHeight * 0.58 : window.innerHeight * 0.35;
      return computeStickyRunwayProgress(rect.top, rect.height, window.innerHeight, leadInPx);
    };

    const paint = (p: number) => {
      const isMobile = window.innerWidth < 1024;
      if (isSingle) {
        applySingleFrame(p, isMobile, false);
      } else {
        applyMultiFrame(p, isMobile, false);
      }
    };

    const tick = () => {
      if (currentProgress < 0) {
        currentProgress = targetProgress;
      } else {
        const diff = targetProgress - currentProgress;
        if (Math.abs(diff) < 0.0008) {
          currentProgress = targetProgress;
          paint(currentProgress);
          rafId = null;
          return;
        }
        currentProgress += diff * 0.2;
      }
      paint(currentProgress);
      rafId = window.requestAnimationFrame(tick);
    };

    const schedule = () => {
      targetProgress = measure();
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    targetProgress = measure();
    currentProgress = targetProgress;
    paint(currentProgress);

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [applyMultiFrame, applySingleFrame, count, isSingle, isLightTheme, reducedMotion]);

  // Helper to scroll smoothly to a specific real artifact inside multi-item focus mode
  const scrollToArtifactIndex = useCallback(
    (targetIdx: number) => {
      if (typeof window === 'undefined' || isSingle || count <= 1) return;
      const el = runwayRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const leadInPx = window.innerHeight * 0.35;
      const travel = Math.max(1, rect.height - window.innerHeight + leadInPx);
      const targetProgress = targetIdx / (count - 1);
      const desiredTop = leadInPx - targetProgress * travel;
      const targetScrollY = window.scrollY + (rect.top - desiredTop);
      window.scrollTo({
        top: Math.max(0, targetScrollY),
        behavior: reducedMotion ? 'instant' : 'smooth',
      });
    },
    [count, isSingle, reducedMotion]
  );

  if (!count) return null;

  const activeArtifact = artifacts[Math.min(count - 1, Math.max(0, activeIndex))] ?? artifacts[0];
  const title = activeArtifact.title[language]?.trim();
  const issuer = activeArtifact.issuer?.[language]?.trim();
  const description = activeArtifact.description?.[language]?.trim();
  const metadata = (activeArtifact.metadata ?? []).filter(
    (field) => field.label.trim().length > 0 && field.value.trim().length > 0
  );

  const inspectLabel = language === 'id' ? 'Periksa' : 'Inspect';
  const inspectAriaLabel =
    language === 'id'
      ? `Buka tampilan layar penuh untuk ${title ?? 'arsip'}`
      : `Open fullscreen viewer for ${title ?? 'artifact'}`;
  const indexLabel =
    count > 1 ? `${String(activeIndex + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}` : undefined;

  const runwayHeightClass = reducedMotion
    ? 'relative w-full py-10 sm:py-14'
    : isSingle
      ? 'relative w-full min-h-[148svh] lg:min-h-[192svh]'
      : 'relative w-full';

  const multiHeightStyle =
    !reducedMotion && !isSingle
      ? { minHeight: `${Math.round(100 + count * 82)}svh` }
      : undefined;

  return (
    <section
      ref={runwayRef}
      aria-label={language === 'id' ? 'Galeri fokus kepemimpinan' : 'Leadership depth of field gallery'}
      className={runwayHeightClass}
      style={multiHeightStyle}
    >
      <div
        className={
          reducedMotion
            ? 'relative flex w-full flex-col justify-center'
            : 'sticky top-0 flex min-h-[100svh] w-full flex-col justify-center py-[calc(5.25rem+env(safe-area-inset-top,0px))] pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]'
        }
      >
        {isSingle ? (
          <div className="grid w-full grid-cols-1 gap-7 sm:gap-9 lg:grid-cols-[minmax(0,2.15fr)_minmax(260px,1fr)] lg:items-center lg:gap-x-12 xl:gap-x-16">
            {/* Single genuine artifact with smooth rack-focus pull */}
            <div className="relative flex w-full flex-col items-start lg:items-center">
              <div
                ref={haloRef}
                aria-hidden="true"
                className="leadership-pedestal-tone pointer-events-none absolute -inset-x-6 -inset-y-8 sm:-inset-x-10 sm:-inset-y-10"
              />

              <div
                ref={(el) => {
                  panelRefs.current[0] = el;
                }}
                data-focus-tier="center"
                className={`relative z-10 flex w-full justify-start lg:justify-center ${
                  reducedMotion ? '' : 'will-change-[transform,opacity,filter]'
                }`}
              >
                <button
                  type="button"
                  data-sound-custom="true"
                  onClick={(event) => {
                    triggerViewerSound(true, 0);
                    onInspect(0, event.currentTarget);
                  }}
                  aria-label={inspectAriaLabel}
                  className="leadership-artifact-frame block w-full max-w-full cursor-zoom-in overflow-hidden bg-white focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)] lg:w-fit"
                >
                  <img
                    ref={(node) => onRegisterImage(0, node)}
                    src={activeArtifact.src}
                    alt={activeArtifact.alt[language]}
                    width={activeArtifact.naturalWidth}
                    height={activeArtifact.naturalHeight}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    fetchPriority="high"
                    className="block h-auto w-full max-h-[54svh] max-w-full object-contain select-none lg:max-h-[70svh] lg:w-auto"
                    style={{
                      aspectRatio: `${activeArtifact.aspectRatio}`,
                      maxWidth: activeArtifact.aspectRatio >= 1 ? 'min(100%, 840px)' : 'min(100%, 480px)',
                    }}
                    draggable={false}
                  />
                </button>
              </div>
            </div>

            {/* Coordinated editorial context reveal */}
            <aside className="flex flex-col gap-5 sm:gap-6">
              <div className="flex flex-col gap-2">
                {title ? (
                  <div ref={titleRef} className={reducedMotion ? '' : 'will-change-[transform,opacity]'}>
                    <h2 className="type-heading text-[clamp(1.45rem,2.1vw,1.95rem)] font-medium leading-[1.16] tracking-[-0.025em] text-[var(--spec-text-primary)]">
                      {title}
                    </h2>
                  </div>
                ) : null}

                {issuer ? (
                  <p
                    ref={issuerRef}
                    className={`text-[14.5px] font-normal leading-[1.5] text-[var(--spec-text-secondary)] ${
                      reducedMotion ? '' : 'will-change-[transform,opacity]'
                    }`}
                  >
                    {issuer}
                  </p>
                ) : null}

                {description ? (
                  <p className="type-body mt-1.5 max-w-[44ch] text-[var(--spec-text-secondary)]">
                    {description}
                  </p>
                ) : null}
              </div>

              {metadata.length > 0 ? (
                <dl
                  ref={metaRef}
                  className={`grid grid-cols-2 gap-x-6 gap-y-4 ${
                    reducedMotion ? '' : 'will-change-[transform,opacity]'
                  }`}
                >
                  {metadata.map((field) => (
                    <div key={`${activeArtifact.id}-${field.label}`} className="flex min-w-0 flex-col gap-1">
                      <dt className="type-meta text-[10px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
                        {field.label}
                      </dt>
                      <dd className="type-meta break-words text-[11.5px] font-normal normal-case leading-[1.4] tracking-[0.02em] text-[var(--spec-text-primary)]">
                        {field.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              <div ref={actionRef} className={reducedMotion ? 'pt-1' : 'pt-1 will-change-[transform,opacity]'}>
                <button
                  type="button"
                  data-sound-custom="true"
                  onClick={(event) => {
                    triggerViewerSound(true, 0);
                    onInspect(0, event.currentTarget);
                  }}
                  aria-label={inspectAriaLabel}
                  className="leadership-inspect-btn type-control inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center px-7 text-[11px] font-medium tracking-[0.06em] sm:w-auto focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
                >
                  {inspectLabel}
                </button>
              </div>
            </aside>
          </div>
        ) : (
          /* Multi-artifact center-focus depth-of-field rail (auto-activates at >=2 genuine assets) */
          <div className="flex w-full flex-col gap-8">
            <div className="relative flex min-h-[54svh] w-full items-center justify-center overflow-x-clip lg:min-h-[62svh]">
              {artifacts.map((artifact, idx) => {
                const isFocused = idx === activeIndex;
                return (
                  <div
                    key={artifact.id}
                    ref={(el) => {
                      panelRefs.current[idx] = el;
                    }}
                    data-focus-tier={isFocused ? 'center' : 'adjacent'}
                    className={`absolute flex items-center justify-center ${
                      reducedMotion ? '' : 'will-change-[transform,opacity,filter]'
                    }`}
                  >
                    <button
                      type="button"
                      data-sound-custom="true"
                      onClick={(event) => {
                        if (isFocused) {
                          triggerViewerSound(true, 0);
                          onInspect(idx, event.currentTarget);
                        } else {
                          triggerStepSound(idx > activeIndex ? 1 : -1, idx > activeIndex ? 0.3 : -0.3);
                          scrollToArtifactIndex(idx);
                        }
                      }}
                      aria-current={isFocused ? 'true' : undefined}
                      aria-label={
                        isFocused
                          ? language === 'id'
                            ? `Periksa ${artifact.title[language]}`
                            : `Inspect ${artifact.title[language]}`
                          : language === 'id'
                            ? `Fokuskan ${artifact.title[language]}`
                            : `Focus ${artifact.title[language]}`
                      }
                      className={`leadership-artifact-frame block overflow-hidden bg-white focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)] ${
                        isFocused ? 'cursor-zoom-in' : 'cursor-pointer'
                      }`}
                    >
                      <img
                        ref={(node) => onRegisterImage(idx, node)}
                        src={artifact.src}
                        alt={artifact.alt[language]}
                        width={artifact.naturalWidth}
                        height={artifact.naturalHeight}
                        referrerPolicy="no-referrer"
                        decoding="async"
                        fetchPriority={isFocused ? 'high' : 'low'}
                        className="block h-auto w-auto max-h-[50svh] max-w-[82vw] object-contain select-none lg:max-h-[60svh] lg:max-w-[min(62vw,760px)]"
                        style={{ aspectRatio: `${artifact.aspectRatio}` }}
                        draggable={false}
                      />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Synchronized active artifact details beneath the focus lens */}
            <div className="flex flex-wrap items-end justify-between gap-6 border-t border-[var(--spec-border-subtle)] pt-5">
              <div className="flex flex-col gap-1.5">
                {indexLabel ? (
                  <span className="type-meta text-[10.5px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
                    {indexLabel}
                  </span>
                ) : null}
                {title ? (
                  <h2 className="type-heading text-[clamp(1.3rem,1.9vw,1.7rem)] font-medium leading-[1.18] tracking-[-0.022em] text-[var(--spec-text-primary)]">
                    {title}
                  </h2>
                ) : null}
                {issuer ? (
                  <p className="text-[14px] font-normal text-[var(--spec-text-secondary)]">
                    {issuer}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-6">
                {metadata.length > 0 ? (
                  <dl className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                    {metadata.map((field) => (
                      <div key={`${activeArtifact.id}-${field.label}`} className="flex flex-col gap-0.5">
                        <dt className="type-meta text-[9.5px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
                          {field.label}
                        </dt>
                        <dd className="type-meta text-[11px] font-normal normal-case tracking-[0.02em] text-[var(--spec-text-primary)]">
                          {field.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : null}

                <button
                  type="button"
                  data-sound-custom="true"
                  onClick={(event) => {
                    triggerViewerSound(true, 0);
                    onInspect(activeIndex, event.currentTarget);
                  }}
                  aria-label={inspectAriaLabel}
                  className="leadership-inspect-btn type-control inline-flex min-h-[44px] cursor-pointer items-center justify-center px-6 text-[11px] font-medium tracking-[0.06em] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
                >
                  {inspectLabel}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Quiet monochromatic focus progress hairline */}
        {!reducedMotion ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] h-[1px] w-full bg-[var(--spec-border-subtle)]"
          >
            <div
              ref={hairlineRef}
              className="h-full w-full origin-left bg-[var(--spec-text-primary)] opacity-55 will-change-transform"
              style={{ transform: 'scaleX(0)' }}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
