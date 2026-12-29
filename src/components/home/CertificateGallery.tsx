import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  ACHIEVEMENT_ITEMS,
  ARCHIVE_CATEGORY_NAV,
  getAchievementText,
} from '../../data/achievements';
import {
  computeGalleryPanelPose,
  computeShortestCircularDelta,
  getGalleryWaveConfig,
} from '../../utils/certificateGallery';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { CertificatePlate } from './CertificatePlate';

const TOTAL_SLIDES = ACHIEVEMENT_ITEMS.length;
/** Autoplay dwell time after a certificate finishes arriving and settles in center focus. */
const DWELL_DURATION_MS = 6500;
/** Calm delay before autoplay resumes after manual swipe, drag, or category jump. */
const MANUAL_RESUME_COOLDOWN_MS = 2200;
/** Fluid cinematic Spatial Wave transition durations. */
const AUTO_TRANSITION_SEC = 1.18;
const MANUAL_TRANSITION_SEC = 0.92;

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function modIndex(value: number, total: number): number {
  return ((Math.round(value) % total) + total) % total;
}

interface CertificateGalleryProps {
  ready?: boolean;
}

export function CertificateGallery({ ready = true }: CertificateGalleryProps) {
  const { language } = useLanguage();
  const { theme } = useTheme();
  const isLight = theme === 'light';

  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tiltRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Single unified carousel progress controller (zero conflicting animation loops)
  const progressRef = useRef(0);
  const activeIndexRef = useRef(0);
  const transitionTweenRef = useRef<gsap.core.Tween | null>(null);
  const isTransitioningRef = useRef(false);
  const dwellElapsedRef = useRef(0);
  const resumeAtRef = useRef(0);
  const isTabVisibleRef = useRef(true);
  const isKeyboardFocusedRef = useRef(false);
  const isHoveringActiveRef = useRef(false);

  // Pointer drag and touch swipe state
  const pointerDownRef = useRef(false);
  const dragLockedAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartProgressRef = useRef(0);
  const lastMoveXRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const velocityXRef = useRef(0);

  const [activeIndex, setActiveIndex] = useState(0);
  const [panelWidthPx, setPanelWidthPx] = useState<number>(() =>
    typeof window !== 'undefined'
      ? getGalleryWaveConfig(window.innerWidth, window.innerHeight).panelWidthPx
      : 680
  );
  const [reducedMotion, setReducedMotion] = useState<boolean>(prefersReducedMotionNow);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const renderWave = useCallback((continuousProgress: number) => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const height = typeof window !== 'undefined' ? window.innerHeight : 900;
    const config = getGalleryWaveConfig(width, height);

    for (let i = 0; i < TOTAL_SLIDES; i += 1) {
      const el = panelRefs.current[i];
      if (!el) continue;
      const pose = computeGalleryPanelPose(i, continuousProgress, config, TOTAL_SLIDES);

      el.style.transform = `translate3d(-50%, -50%, 0) translate3d(${pose.xPx.toFixed(2)}px, ${pose.yPx.toFixed(2)}px, ${pose.zPx.toFixed(1)}px) rotateY(${pose.rotateYDeg.toFixed(2)}deg) rotateZ(${pose.rotateZDeg.toFixed(2)}deg) scale(${pose.scale.toFixed(4)})`;
      el.style.opacity = pose.opacity.toFixed(3);
      el.style.zIndex = String(pose.zIndex);
      el.style.filter = pose.blurPx > 0.05 ? `blur(${pose.blurPx.toFixed(2)}px)` : 'none';
      el.style.pointerEvents = pose.opacity > 0.2 ? 'auto' : 'none';
    }

    const nearest = modIndex(continuousProgress, TOTAL_SLIDES);
    if (nearest !== activeIndexRef.current) {
      activeIndexRef.current = nearest;
      setActiveIndex(nearest);
    }
  }, []);

  const animateToProgress = useCallback(
    (
      targetContinuousProgress: number,
      options?: { duration?: number; ease?: string; isManual?: boolean }
    ) => {
      if (transitionTweenRef.current) {
        transitionTweenRef.current.kill();
        transitionTweenRef.current = null;
      }

      dwellElapsedRef.current = 0;

      if (options?.isManual) {
        resumeAtRef.current = performance.now() + MANUAL_RESUME_COOLDOWN_MS;
      }

      if (reducedMotion) {
        progressRef.current = modIndex(targetContinuousProgress, TOTAL_SLIDES);
        activeIndexRef.current = progressRef.current;
        setActiveIndex(progressRef.current);
        isTransitioningRef.current = false;
        return;
      }

      const proxy = { value: progressRef.current };
      isTransitioningRef.current = true;

      transitionTweenRef.current = gsap.to(proxy, {
        value: targetContinuousProgress,
        duration: options?.duration ?? AUTO_TRANSITION_SEC,
        ease: options?.ease ?? 'power3.inOut',
        onUpdate: () => {
          progressRef.current = proxy.value;
          renderWave(proxy.value);
        },
        onComplete: () => {
          const normalized = modIndex(targetContinuousProgress, TOTAL_SLIDES);
          progressRef.current = normalized;
          renderWave(normalized);
          transitionTweenRef.current = null;
          isTransitioningRef.current = false;
          dwellElapsedRef.current = 0;
        },
      });
    },
    [reducedMotion, renderWave]
  );

  const navigateToIndex = useCallback(
    (targetIndex: number, options?: { duration?: number; ease?: string; isManual?: boolean }) => {
      const normalizedTarget = modIndex(targetIndex, TOTAL_SLIDES);
      const delta = computeShortestCircularDelta(progressRef.current, normalizedTarget, TOTAL_SLIDES);
      if (Math.abs(delta) < 0.001 && !isTransitioningRef.current) {
        if (options?.isManual) {
          dwellElapsedRef.current = 0;
          resumeAtRef.current = performance.now() + MANUAL_RESUME_COOLDOWN_MS;
        }
        return;
      }
      animateToProgress(progressRef.current + delta, options);
    },
    [animateToProgress]
  );

  // Initial spatial wave layout and responsive viewport resize sync
  useEffect(() => {
    const syncLayout = () => {
      if (typeof window === 'undefined') return;
      const cfg = getGalleryWaveConfig(window.innerWidth, window.innerHeight);
      setPanelWidthPx(cfg.panelWidthPx);
      if (!reducedMotion) {
        renderWave(progressRef.current);
      }
    };
    syncLayout();
    window.addEventListener('resize', syncLayout, { passive: true });
    return () => {
      window.removeEventListener('resize', syncLayout);
      transitionTweenRef.current?.kill();
    };
  }, [reducedMotion, renderWave]);

  // Single autoplay dwell scheduler honoring tab visibility, manual interactions, and reduced motion
  useEffect(() => {
    if (reducedMotion || !ready || TOTAL_SLIDES <= 1) return;

    const handleVisibility = () => {
      isTabVisibleRef.current = document.visibilityState === 'visible';
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);

    let rafId = 0;
    let lastTimestamp = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(100, Math.max(0, now - lastTimestamp));
      lastTimestamp = now;

      const paused =
        !isTabVisibleRef.current ||
        isDraggingRef.current ||
        isTransitioningRef.current ||
        isKeyboardFocusedRef.current ||
        isHoveringActiveRef.current ||
        now < resumeAtRef.current;

      if (!paused) {
        dwellElapsedRef.current += dt;
        if (dwellElapsedRef.current >= DWELL_DURATION_MS) {
          dwellElapsedRef.current = 0;
          const next = (activeIndexRef.current + 1) % TOTAL_SLIDES;
          navigateToIndex(next, {
            duration: AUTO_TRANSITION_SEC,
            ease: 'power3.inOut',
            isManual: false,
          });
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [navigateToIndex, ready, reducedMotion]);

  // Subtle damped desktop pointer perspective strictly on the active certificate
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const stage = stageRef.current;
    if (!stage) return;
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (!isFinePointer) return;

    const resetAll = () => {
      tiltRefs.current.forEach((el) => {
        if (!el) return;
        gsap.to(el, {
          rotationX: 0,
          rotationY: 0,
          duration: 0.7,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      });
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (isDraggingRef.current) {
        resetAll();
        return;
      }
      const idx = activeIndexRef.current;
      const target = tiltRefs.current[idx];
      if (!target) return;

      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = Math.max(-0.5, Math.min(0.5, (event.clientX - rect.left) / rect.width - 0.5));
      const ny = Math.max(-0.5, Math.min(0.5, (event.clientY - rect.top) / rect.height - 0.5));

      gsap.to(target, {
        rotationY: nx * 3.4,
        rotationX: ny * -2.6,
        transformPerspective: 1300,
        duration: 0.65,
        ease: 'power3.out',
        overwrite: 'auto',
      });

      tiltRefs.current.forEach((el, i) => {
        if (i !== idx && el) {
          gsap.to(el, {
            rotationX: 0,
            rotationY: 0,
            duration: 0.45,
            ease: 'power3.out',
            overwrite: 'auto',
          });
        }
      });
    };

    stage.addEventListener('pointermove', handlePointerMove, { passive: true });
    stage.addEventListener('pointerleave', resetAll);

    return () => {
      stage.removeEventListener('pointermove', handlePointerMove);
      stage.removeEventListener('pointerleave', resetAll);
    };
  }, [reducedMotion]);

  // Pointer drag and touch swipe with directional lock so vertical scrolling stays native
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion || event.button !== 0) return;
    pointerDownRef.current = true;
    dragLockedAxisRef.current = 'none';
    isDraggingRef.current = false;
    didDragRef.current = false;
    dragStartXRef.current = event.clientX;
    dragStartYRef.current = event.clientY;
    lastMoveXRef.current = event.clientX;
    lastMoveTimeRef.current = performance.now();
    velocityXRef.current = 0;
    dragStartProgressRef.current = progressRef.current;
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current || reducedMotion) return;

    const dx = event.clientX - dragStartXRef.current;
    const dy = event.clientY - dragStartYRef.current;

    if (dragLockedAxisRef.current === 'none') {
      if (Math.hypot(dx, dy) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        dragLockedAxisRef.current = 'y';
        pointerDownRef.current = false;
        return;
      }
      dragLockedAxisRef.current = 'x';
      isDraggingRef.current = true;
      didDragRef.current = true;
      dwellElapsedRef.current = 0;
      if (transitionTweenRef.current) {
        transitionTweenRef.current.kill();
        transitionTweenRef.current = null;
        isTransitioningRef.current = false;
      }
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }

    if (dragLockedAxisRef.current !== 'x') return;

    const now = performance.now();
    const dt = Math.max(1, now - lastMoveTimeRef.current);
    velocityXRef.current = (event.clientX - lastMoveXRef.current) / dt;
    lastMoveXRef.current = event.clientX;
    lastMoveTimeRef.current = now;

    const dragUnitPx = Math.max(210, panelWidthPx * 0.88);
    const nextProgress = dragStartProgressRef.current - dx / dragUnitPx;
    progressRef.current = nextProgress;
    renderWave(nextProgress);
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;

    if (!isDraggingRef.current) {
      dragLockedAxisRef.current = 'none';
      return;
    }

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    isDraggingRef.current = false;
    dragLockedAxisRef.current = 'none';

    const velocityBoost = Math.max(-0.45, Math.min(0.45, -velocityXRef.current * 0.28));
    const snapTarget = Math.round(progressRef.current + velocityBoost);

    animateToProgress(snapTarget, {
      duration: 0.82,
      ease: 'power3.out',
      isManual: true,
    });

    window.setTimeout(() => {
      didDragRef.current = false;
    }, 60);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      navigateToIndex(activeIndexRef.current + 1, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
        isManual: true,
      });
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      navigateToIndex(activeIndexRef.current - 1, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
        isManual: true,
      });
    }
  };

  const activeItem = ACHIEVEMENT_ITEMS[activeIndex] ?? ACHIEVEMENT_ITEMS[0];
  const counterLabel = `${String(activeIndex + 1).padStart(2, '0')} of ${String(TOTAL_SLIDES).padStart(2, '0')}`;

  const primaryText = isLight ? 'text-[#0D0F14]' : 'text-[#F4F1F8]';
  const mutedText = isLight ? 'text-[#4A5260]' : 'text-[#A5A0AD]';
  const subtleText = isLight ? 'text-[#5C6472]' : 'text-[#8B8694]';

  // Simplified accessible carousel when prefers-reduced-motion is enabled
  if (reducedMotion) {
    return (
      <section
        aria-label={language === 'id' ? 'Arsip Sertifikat' : 'Certificate Archive'}
        onKeyDown={handleKeyDown}
        className="flex min-h-[100svh] w-full flex-col justify-between pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-[calc(4.75rem+env(safe-area-inset-top,0px))]"
      >
        <div className="my-auto flex w-full flex-col items-center px-5 sm:px-8">
          <div style={{ width: `${Math.round(panelWidthPx)}px` }} className="max-w-full">
            <Link to={activeItem.route} className="block">
              <CertificatePlate
                item={activeItem}
                language={language}
                theme={theme}
                isActive={true}
              />
            </Link>
          </div>

          <div className="mt-8 w-full max-w-[640px] text-center">
            <p className={`text-[10.5px] font-light uppercase tracking-[0.2em] ${subtleText}`}>
              {getAchievementText(activeItem.categoryLabel, language)}
            </p>
            <p className={`mt-1 text-[11px] font-light tabular-nums ${subtleText}`}>
              {activeItem.yearLabel}
            </p>
            <h1 className={`philosophy-heading mt-3 text-[clamp(1.3rem,2.3vw,1.9rem)] font-light tracking-[-0.028em] ${primaryText}`}>
              {getAchievementText(activeItem.title, language)}
            </h1>
            <p className={`mt-1.5 text-[13.5px] font-light ${mutedText}`}>
              {getAchievementText(activeItem.institution, language)}
            </p>
            <Link
              to={activeItem.route}
              className={`mt-4 inline-flex min-h-[40px] items-center text-[13px] font-light transition-opacity duration-200 hover:opacity-70 ${primaryText}`}
            >
              {getAchievementText(activeItem.ctaLabel, language)}
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-6 flex w-full max-w-[1440px] flex-col items-center gap-3 px-4">
          <p className={`text-[11px] font-light tracking-[0.08em] tabular-nums ${subtleText}`}>
            {counterLabel}
          </p>
          <nav
            aria-label={language === 'id' ? 'Kategori sertifikat' : 'Certificate categories'}
            className="flex items-center justify-center gap-7 sm:gap-10"
          >
            {ARCHIVE_CATEGORY_NAV.map((cat) => {
              const isCurrent = activeItem.category === cat.category;
              return (
                <button
                  key={cat.category}
                  type="button"
                  onClick={() => navigateToIndex(cat.targetIndex, { isManual: true })}
                  aria-current={isCurrent ? 'true' : undefined}
                  className={`min-h-[36px] cursor-pointer whitespace-nowrap bg-transparent px-0.5 text-[12.5px] font-light transition-colors sm:text-[13px] ${
                    isCurrent
                      ? primaryText
                      : isLight
                        ? 'text-[#0D0F14]/38 hover:text-[#0D0F14]/75'
                        : 'text-[#F4F1F8]/38 hover:text-[#F4F1F8]/75'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </nav>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={stageRef}
      aria-roledescription="carousel"
      aria-label={language === 'id' ? 'Showcase Sertifikat' : 'Certificate Showcase'}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      onFocusCapture={() => {
        isKeyboardFocusedRef.current = true;
      }}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          isKeyboardFocusedRef.current = false;
        }
      }}
      className={`relative flex min-h-[100svh] w-full flex-col justify-between overflow-x-clip pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] pt-[calc(4.25rem+env(safe-area-inset-top,0px))] transition-opacity duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none sm:pb-8 sm:pt-[calc(4.75rem+env(safe-area-inset-top,0px))] ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* 3D Spatial Wave Stage */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="relative my-auto flex w-full flex-1 cursor-grab select-none items-center justify-center overflow-x-clip active:cursor-grabbing"
        style={{ perspective: '1320px', touchAction: 'pan-y' }}
      >
        <div
          className="relative h-full w-full"
          style={{
            transformStyle: 'preserve-3d',
            minHeight: `${Math.round(panelWidthPx / 1.414) + 52}px`,
          }}
        >
          {ACHIEVEMENT_ITEMS.map((item, idx) => {
            const isActive = idx === activeIndex;
            return (
              <div
                key={item.id}
                ref={(el) => {
                  panelRefs.current[idx] = el;
                }}
                className="absolute left-1/2 top-1/2 will-change-[transform,opacity,filter]"
                style={{
                  width: `${Math.round(panelWidthPx)}px`,
                  transform: 'translate3d(-50%, -50%, 0)',
                  transformStyle: 'preserve-3d',
                }}
              >
                <div
                  ref={(el) => {
                    tiltRefs.current[idx] = el;
                  }}
                  className="w-full will-change-transform"
                  onPointerEnter={() => {
                    if (isActive) isHoveringActiveRef.current = true;
                  }}
                  onPointerLeave={() => {
                    if (isActive) isHoveringActiveRef.current = false;
                  }}
                >
                  {isActive ? (
                    <Link
                      to={item.route}
                      draggable={false}
                      onClick={(event) => {
                        if (didDragRef.current) {
                          event.preventDefault();
                        }
                      }}
                      aria-label={`${getAchievementText(item.title, language)} ${getAchievementText(item.ctaLabel, language)}`}
                      className="block cursor-pointer focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 focus-visible:outline-[#C7A2F2]"
                    >
                      <CertificatePlate
                        item={item}
                        language={language}
                        theme={theme}
                        isActive={true}
                      />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (didDragRef.current) return;
                        navigateToIndex(idx, {
                          duration: MANUAL_TRANSITION_SEC,
                          ease: 'power3.out',
                          isManual: true,
                        });
                      }}
                      aria-label={getAchievementText(item.title, language)}
                      className="block w-full cursor-pointer border-0 bg-transparent p-0 text-left focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 focus-visible:outline-[#C7A2F2]"
                    >
                      <CertificatePlate
                        item={item}
                        language={language}
                        theme={theme}
                        isActive={false}
                      />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pure typographic presentation with zero decorative characters or separator lines */}
      <div className="relative z-20 mx-auto w-full max-w-[680px] shrink-0 px-5 text-center sm:px-8">
        <div key={activeItem.id}>
          <p
            className={`text-[10px] font-light uppercase leading-none tracking-[0.22em] transition-colors duration-500 sm:text-[10.5px] ${subtleText}`}
          >
            {getAchievementText(activeItem.categoryLabel, language)}
          </p>

          <p
            className={`mt-1.5 text-[11px] font-light leading-none tracking-[0.06em] tabular-nums transition-colors duration-500 ${subtleText}`}
          >
            {activeItem.yearLabel}
          </p>

          <h1
            className={`philosophy-heading mt-3 text-[clamp(1.25rem,2.3vw,1.85rem)] font-light leading-[1.15] tracking-[-0.028em] transition-colors duration-500 ${primaryText}`}
          >
            {getAchievementText(activeItem.title, language)}
          </h1>

          <p
            className={`mt-1.5 text-[12.5px] font-light leading-[1.5] transition-colors duration-500 sm:text-[13.5px] ${mutedText}`}
          >
            {getAchievementText(activeItem.institution, language)}
          </p>

          <Link
            to={activeItem.route}
            className={`mt-3 inline-flex min-h-[36px] items-center whitespace-nowrap text-[12.5px] font-light tracking-[-0.01em] underline decoration-current/30 underline-offset-[5px] transition-[opacity,text-decoration-color] duration-200 hover:decoration-current hover:opacity-80 sm:text-[13px] ${primaryText}`}
          >
            {getAchievementText(activeItem.ctaLabel, language)}
          </Link>
        </div>
      </div>

      {/* Minimal plain-text position indicator and auto-derived category navigation */}
      <div className="relative z-20 mx-auto mt-4 flex w-full max-w-[1440px] shrink-0 flex-col items-center gap-2 px-4 sm:mt-5 sm:gap-2.5">
        <p
          aria-live="polite"
          className={`text-[11px] font-light leading-none tracking-[0.08em] tabular-nums transition-colors duration-500 ${subtleText}`}
        >
          {counterLabel}
        </p>

        <nav
          aria-label={language === 'id' ? 'Kategori sertifikat' : 'Certificate categories'}
          className="flex items-center justify-center gap-7 sm:gap-10"
        >
          {ARCHIVE_CATEGORY_NAV.map((cat) => {
            const isCurrent = activeItem.category === cat.category;
            return (
              <button
                key={cat.category}
                type="button"
                onClick={() =>
                  navigateToIndex(cat.targetIndex, {
                    duration: MANUAL_TRANSITION_SEC,
                    ease: 'power3.out',
                    isManual: true,
                  })
                }
                aria-current={isCurrent ? 'true' : undefined}
                className={`min-h-[36px] shrink-0 cursor-pointer whitespace-nowrap bg-transparent px-0.5 text-[12px] font-light leading-none tracking-[-0.01em] transition-colors duration-300 sm:text-[13px] ${
                  isCurrent
                    ? isLight
                      ? 'text-[#0D0F14]'
                      : 'text-[#F4F1F8]'
                    : isLight
                      ? 'text-[#0D0F14]/38 hover:text-[#0D0F14]/75'
                      : 'text-[#F4F1F8]/38 hover:text-[#F4F1F8]/75'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
