import { useEffect, useRef, useState } from 'react';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipArtifact } from '../../data/leadership';
import {
  computeStickyRunwayProgress,
  evaluateLeadershipScrollStory,
  type LeadershipScrollStoryFrame,
} from '../../utils/leadershipScrollStory';

interface LeadershipScrollArtifactProps {
  artifact: LeadershipArtifact;
  artifactIndex: number;
  totalArtifacts: number;
  language: LanguageCode;
  onRegisterImage: (index: number, node: HTMLImageElement | null) => void;
  onInspect: (index: number, triggerEl: HTMLElement | null) => void;
  /** Optional imperative callback fired inside rAF for coordinating the opening hero fade/cue. */
  onHeroProgressFrame?: (frame: LeadershipScrollStoryFrame) => void;
}

/**
 * Scroll-driven editorial artifact stage for /leadership (V5).
 *
 * Uses native vertical scrolling inside a restrained sticky runway (zero scroll hijacking)
 * mapped through pure GPU transforms (translate3d, scale, opacity). Every document remains
 * a completely flat, undistorted high-resolution native HTML <img> plane.
 * Respects prefers-reduced-motion with an instant focused fallback and zero sticky travel.
 */
export function LeadershipScrollArtifact({
  artifact,
  artifactIndex,
  totalArtifacts,
  language,
  onRegisterImage,
  onInspect,
  onHeroProgressFrame,
}: LeadershipScrollArtifactProps) {
  const { triggerViewerSound } = useSound();
  const runwayRef = useRef<HTMLDivElement | null>(null);
  const artifactWrapRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLDivElement | null>(null);
  const issuerRef = useRef<HTMLParagraphElement | null>(null);
  const metaRef = useRef<HTMLDListElement | null>(null);
  const actionRef = useRef<HTMLDivElement | null>(null);
  const hairlineRef = useRef<HTMLDivElement | null>(null);
  const heroCallbackRef = useRef(onHeroProgressFrame);
  heroCallbackRef.current = onHeroProgressFrame;

  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const applyFrame = (frame: LeadershipScrollStoryFrame) => {
      const aEl = artifactWrapRef.current;
      if (aEl) {
        aEl.style.opacity = frame.artifact.opacity.toFixed(3);
        aEl.style.transform = `translate3d(0px, ${frame.artifact.translateYPx.toFixed(2)}px, 0px) scale(${frame.artifact.scale.toFixed(4)})`;
      }
      if (haloRef.current) {
        haloRef.current.style.opacity = frame.haloOpacity.toFixed(3);
      }
      if (titleRef.current) {
        titleRef.current.style.opacity = frame.title.opacity.toFixed(3);
        titleRef.current.style.transform = `translate3d(0px, ${frame.title.translateYPx.toFixed(2)}px, 0px)`;
      }
      if (issuerRef.current) {
        issuerRef.current.style.opacity = frame.issuer.opacity.toFixed(3);
        issuerRef.current.style.transform = `translate3d(0px, ${frame.issuer.translateYPx.toFixed(2)}px, 0px)`;
      }
      if (metaRef.current) {
        metaRef.current.style.opacity = frame.metadata.opacity.toFixed(3);
        metaRef.current.style.transform = `translate3d(0px, ${frame.metadata.translateYPx.toFixed(2)}px, 0px)`;
      }
      if (actionRef.current) {
        actionRef.current.style.opacity = frame.action.opacity.toFixed(3);
        actionRef.current.style.transform = `translate3d(0px, ${frame.action.translateYPx.toFixed(2)}px, 0px)`;
      }
      if (hairlineRef.current) {
        hairlineRef.current.style.transform = `scaleX(${frame.hairlineScaleX.toFixed(4)})`;
      }
      heroCallbackRef.current?.(frame);
    };

    if (reducedMotion) {
      applyFrame(evaluateLeadershipScrollStory(1, { reducedMotion: true }));
      return;
    }

    let rafId: number | null = null;
    let currentProgress = -1;
    let targetProgress = 0;

    const measureTarget = () => {
      const el = runwayRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const leadInPx = artifactIndex === 0 ? window.innerHeight * 0.58 : window.innerHeight * 0.25;
      return computeStickyRunwayProgress(rect.top, rect.height, window.innerHeight, leadInPx);
    };

    const tick = () => {
      const isMobile = window.innerWidth < 1024;
      if (currentProgress < 0) {
        currentProgress = targetProgress;
      } else {
        const diff = targetProgress - currentProgress;
        if (Math.abs(diff) < 0.0008) {
          currentProgress = targetProgress;
          applyFrame(evaluateLeadershipScrollStory(currentProgress, { isMobile }));
          rafId = null;
          return;
        }
        // Subtle smoothing toward exact native scroll target without lag
        currentProgress += diff * 0.22;
      }

      applyFrame(evaluateLeadershipScrollStory(currentProgress, { isMobile }));
      rafId = window.requestAnimationFrame(tick);
    };

    const scheduleUpdate = () => {
      targetProgress = measureTarget();
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    // Initial synchronous paint frame
    targetProgress = measureTarget();
    currentProgress = targetProgress;
    applyFrame(evaluateLeadershipScrollStory(currentProgress, { isMobile: window.innerWidth < 1024 }));

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [artifactIndex, reducedMotion]);

  const title = artifact.title[language]?.trim();
  const issuer = artifact.issuer?.[language]?.trim();
  const description = artifact.description?.[language]?.trim();
  const metadata = (artifact.metadata ?? []).filter(
    (field) => field.label.trim().length > 0 && field.value.trim().length > 0
  );

  const inspectLabel = language === 'id' ? 'Periksa' : 'Inspect';
  const inspectAriaLabel =
    language === 'id'
      ? `Buka tampilan layar penuh untuk ${title ?? 'arsip'}`
      : `Open fullscreen viewer for ${title ?? 'artifact'}`;
  const indexLabel =
    totalArtifacts > 1
      ? `${String(artifactIndex + 1).padStart(2, '0')} / ${String(totalArtifacts).padStart(2, '0')}`
      : undefined;

  return (
    <section
      ref={runwayRef}
      aria-label={title ?? (language === 'id' ? 'Arsip kepemimpinan' : 'Leadership artifact')}
      className={reducedMotion ? 'relative w-full py-10 sm:py-14' : 'relative w-full min-h-[146svh] lg:min-h-[192svh]'}
    >
      <div
        className={
          reducedMotion
            ? 'relative flex w-full items-center'
            : 'sticky top-0 flex min-h-[100svh] w-full flex-col justify-center py-[calc(5.25rem+env(safe-area-inset-top,0px))] pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))]'
        }
      >
        <div className="grid w-full grid-cols-1 gap-7 sm:gap-9 lg:grid-cols-[minmax(0,2.15fr)_minmax(260px,1fr)] lg:items-center lg:gap-x-12 xl:gap-x-16">
          {/* Dominant flat artifact visual stage */}
          <div className="relative flex w-full flex-col items-start lg:items-center">
            <div
              ref={haloRef}
              aria-hidden="true"
              className="leadership-pedestal-tone pointer-events-none absolute -inset-x-6 -inset-y-8 will-change-[opacity] sm:-inset-x-10 sm:-inset-y-10"
            />

            <div
              ref={artifactWrapRef}
              className="relative z-10 flex w-full justify-start will-change-[transform,opacity] lg:justify-center"
            >
              <button
                type="button"
                data-sound-custom="true"
                onClick={(event) => {
                  triggerViewerSound(true, 0);
                  onInspect(artifactIndex, event.currentTarget);
                }}
                aria-label={inspectAriaLabel}
                className="leadership-artifact-frame block w-full max-w-full cursor-zoom-in overflow-hidden bg-white focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)] lg:w-fit"
              >
                <img
                  ref={(node) => onRegisterImage(artifactIndex, node)}
                  src={artifact.src}
                  alt={artifact.alt[language]}
                  width={artifact.naturalWidth}
                  height={artifact.naturalHeight}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  fetchPriority={artifactIndex === 0 ? 'high' : 'auto'}
                  className="block h-auto w-full max-h-[54svh] max-w-full object-contain select-none lg:max-h-[70svh] lg:w-auto"
                  style={{
                    aspectRatio: `${artifact.aspectRatio}`,
                    maxWidth: artifact.aspectRatio >= 1 ? 'min(100%, 840px)' : 'min(100%, 480px)',
                  }}
                  draggable={false}
                />
              </button>
            </div>
          </div>

          {/* Scroll-synchronized editorial context column */}
          <aside className="flex flex-col gap-5 sm:gap-6">
            {indexLabel ? (
              <span className="type-meta text-[10.5px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
                {indexLabel}
              </span>
            ) : null}

            <div className="flex flex-col gap-2">
              {title ? (
                <div ref={titleRef} className="will-change-[transform,opacity]">
                  <h2 className="type-heading text-[clamp(1.45rem,2.1vw,1.95rem)] font-medium leading-[1.16] tracking-[-0.025em] text-[var(--spec-text-primary)]">
                    {title}
                  </h2>
                </div>
              ) : null}

              {issuer ? (
                <p
                  ref={issuerRef}
                  className="text-[14.5px] font-normal leading-[1.5] text-[var(--spec-text-secondary)] will-change-[transform,opacity]"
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
                className="grid grid-cols-2 gap-x-6 gap-y-4 will-change-[transform,opacity]"
              >
                {metadata.map((field) => (
                  <div key={`${artifact.id}-${field.label}`} className="flex min-w-0 flex-col gap-1">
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

            <div ref={actionRef} className="pt-1 will-change-[transform,opacity]">
              <button
                type="button"
                data-sound-custom="true"
                onClick={(event) => {
                  triggerViewerSound(true, 0);
                  onInspect(artifactIndex, event.currentTarget);
                }}
                aria-label={inspectAriaLabel}
                className="leadership-inspect-btn type-control inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center px-7 text-[11px] font-medium tracking-[0.06em] sm:w-auto focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
              >
                {inspectLabel}
              </button>
            </div>
          </aside>
        </div>

        {/* Minimal monochromatic scroll progress hairline */}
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
