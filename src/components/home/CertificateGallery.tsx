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
  getAchievementText,
  type AchievementItem,
  type LocalizedText,
} from '../../data/achievements';
import {
  computeGalleryPanelPose,
  computeShortestCircularDelta,
  getGalleryWaveConfig,
} from '../../utils/certificateGallery';
import {
  CENTER_GLITCH_SLITS,
  clampProgress01,
  computeCenterSlitBridgeOpacity,
  computeCenterSlitShutterScale,
  computeProgressClipPath,
} from '../../utils/barcodeProgress';
import { useLanguage } from '../../context/LanguageContext';
import { useTheme } from '../../context/ThemeContext';
import { CertificatePlate, StationaryCornerFrame } from './CertificatePlate';
import {
  BarcodeProgressBar,
  type BarcodeProgressDomRefs,
} from './BarcodeProgressBar';

interface ShowcaseEntry {
  id: string;
  indexLabel: string;
  indexMeta: string;
  item: AchievementItem;
  description: LocalizedText;
}

/**
 * Curated 3-category Editorial Index cycling strictly:
 * LEADERSHIP (2026) -> INNOVATION (2025) -> ENGINEERING (EXPERIENCE) -> repeat.
 * Maps to authentic verified assets in ACHIEVEMENT_ITEMS without fabricating certificates or years.
 */
const SHOWCASE_ENTRIES: ShowcaseEntry[] = [
  {
    id: 'leadership',
    indexLabel: 'LEADERSHIP',
    indexMeta: '2026',
    item: ACHIEVEMENT_ITEMS.find((a) => a.id === 'jcl-best-outlet-head') ?? ACHIEVEMENT_ITEMS[0],
    description: {
      en: 'Best Outlet Head KPI achievement at Jakarta Coin Laundry, June 2026.',
      id: 'Pencapaian KPI Kepala Outlet terbaik di Jakarta Coin Laundry, Juni 2026.',
    },
  },
  {
    id: 'innovation',
    indexLabel: 'INNOVATION',
    indexMeta: '2025',
    item: ACHIEVEMENT_ITEMS.find((a) => a.id === 'ai-talent-hub-finalist') ?? ACHIEVEMENT_ITEMS[1],
    description: {
      en: 'Finalist in the AI Talent Hub 2025 program by Universitas Indonesia and PT Pertamina.',
      id: 'Finalis program AI Talent Hub 2025 oleh Universitas Indonesia dan PT Pertamina.',
    },
  },
  {
    id: 'engineering',
    indexLabel: 'ENGINEERING',
    indexMeta: 'EXPERIENCE',
    item:
      ACHIEVEMENT_ITEMS.find((a) => a.id === 'engineering-systems-structure') ??
      ACHIEVEMENT_ITEMS[3],
    description: {
      en: 'Technical thinking, systems perspective, and structured problem solving.',
      id: 'Pemikiran teknis, perspektif sistem, dan pemecahan masalah terstruktur.',
    },
  },
];

const TOTAL_SLIDES = SHOWCASE_ENTRIES.length;
/** Exact 6-second auto-rotation dwell per active category. */
const DWELL_DURATION_MS = 6000;
/** Smooth flat horizontal carousel transitions. */
const AUTO_TRANSITION_SEC = 0.88;
const MANUAL_TRANSITION_SEC = 0.68;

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
  const frameAnchorRef = useRef<HTMLDivElement | null>(null);
  const barcodeDomRef = useRef<BarcodeProgressDomRefs | null>(null);

  // Single unified progress & auto-rotation state (zero duplicate timers)
  const progressRef = useRef(0);
  const activeIndexRef = useRef(0);
  const transitionTweenRef = useRef<gsap.core.Tween | null>(null);
  const isTransitioningRef = useRef(false);
  const dwellElapsedRef = useRef(0);
  const isTabVisibleRef = useRef(true);
  const isKeyboardFocusedRef = useRef(false);
  const isHoveringActiveRef = useRef(false);

  // Pointer drag / touch swipe state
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
  const dragResetTimerRef = useRef<number | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const [panelWidthPx, setPanelWidthPx] = useState<number>(() =>
    typeof window !== 'undefined'
      ? Math.round(getGalleryWaveConfig(window.innerWidth, window.innerHeight).panelWidthPx)
      : 660
  );
  const [measuredCertWidthPx, setMeasuredCertWidthPx] = useState<number>(() =>
    typeof window !== 'undefined'
      ? Math.round(getGalleryWaveConfig(window.innerWidth, window.innerHeight).panelWidthPx)
      : 660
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

  /**
   * Drives the reused 12% / 76% / 12% segmented loading indicator strictly left -> right.
   * Glitch pulse runs exclusively inside the center segmented zone while progress traverses it.
   */
  const renderIndicatorDom = useCallback((progressRatio: number) => {
    const dom = barcodeDomRef.current;
    if (!dom) return;
    const clamped = clampProgress01(progressRatio);
    if (dom.clipLayerEl) {
      dom.clipLayerEl.style.clipPath = computeProgressClipPath(clamped);
    }
    if (dom.rootEl) {
      dom.rootEl.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
    }
    for (let i = 0; i < CENTER_GLITCH_SLITS.length; i += 1) {
      const bridgeEl = dom.slitBridgeEls[i];
      if (!bridgeEl) continue;
      const opacity = computeCenterSlitBridgeOpacity(i, clamped);
      const scaleY = computeCenterSlitShutterScale(i, clamped);
      bridgeEl.setAttribute('opacity', opacity.toFixed(3));
      bridgeEl.style.transform = `scaleY(${scaleY.toFixed(3)})`;
    }
  }, []);

  /**
   * Calm horizontal circular depth rail with flanking neighbor previews.
   * Zero distortion, zero wave bend, zero glitch on certificates or corner brackets.
   */
  const renderCarousel = useCallback((continuousProgress: number) => {
    const width = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const height = typeof window !== 'undefined' ? window.innerHeight : 900;
    const config = getGalleryWaveConfig(width, height);

    for (let i = 0; i < TOTAL_SLIDES; i += 1) {
      const el = panelRefs.current[i];
      if (!el) continue;
      const pose = computeGalleryPanelPose(i, continuousProgress, config, TOTAL_SLIDES);

      el.style.transform = `translate3d(-50%, -50%, 0) translate3d(${pose.xPx.toFixed(2)}px, 0px, 0px) scale(${pose.scale.toFixed(4)})`;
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
      options?: { duration?: number; ease?: string }
    ) => {
      if (transitionTweenRef.current) {
        transitionTweenRef.current.kill();
        transitionTweenRef.current = null;
      }

      // Reset progress strictly back to 0% for the target category
      dwellElapsedRef.current = 0;
      renderIndicatorDom(0);

      if (reducedMotion) {
        const nextIndex = modIndex(targetContinuousProgress, TOTAL_SLIDES);
        progressRef.current = nextIndex;
        activeIndexRef.current = nextIndex;
        setActiveIndex(nextIndex);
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
          renderCarousel(proxy.value);
        },
        onComplete: () => {
          const normalized = modIndex(targetContinuousProgress, TOTAL_SLIDES);
          progressRef.current = normalized;
          dwellElapsedRef.current = 0;
          renderCarousel(normalized);
          transitionTweenRef.current = null;
          isTransitioningRef.current = false;
          renderIndicatorDom(0);
        },
      });
    },
    [reducedMotion, renderCarousel, renderIndicatorDom]
  );

  const navigateToIndex = useCallback(
    (targetIndex: number, options?: { duration?: number; ease?: string }) => {
      const normalizedTarget = modIndex(targetIndex, TOTAL_SLIDES);
      const delta = computeShortestCircularDelta(progressRef.current, normalizedTarget, TOTAL_SLIDES);
      if (Math.abs(delta) < 0.001 && !isTransitioningRef.current) {
        dwellElapsedRef.current = 0;
        renderIndicatorDom(0);
        return;
      }
      animateToProgress(progressRef.current + delta, options);
    },
    [animateToProgress, renderIndicatorDom]
  );

  // Responsive layout & exact certificate width sync + cleanup on unmount
  useEffect(() => {
    const syncLayout = () => {
      if (typeof window === 'undefined') return;
      const cfg = getGalleryWaveConfig(window.innerWidth, window.innerHeight);
      const nextWidth = Math.round(cfg.panelWidthPx);
      setPanelWidthPx(nextWidth);
      setMeasuredCertWidthPx(nextWidth);
      if (!reducedMotion) {
        renderCarousel(progressRef.current);
      }
    };
    syncLayout();
    window.addEventListener('resize', syncLayout, { passive: true });
    return () => {
      window.removeEventListener('resize', syncLayout);
      transitionTweenRef.current?.kill();
      transitionTweenRef.current = null;
      if (dragResetTimerRef.current !== null) {
        window.clearTimeout(dragResetTimerRef.current);
        dragResetTimerRef.current = null;
      }
    };
  }, [reducedMotion, renderCarousel]);

  // Exact DOM width measurement on the stationary certificate box
  useEffect(() => {
    const anchor = frameAnchorRef.current;
    if (!anchor || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const actualWidth = Math.round(entry.contentRect.width);
      if (actualWidth > 0) {
        setMeasuredCertWidthPx((prev) => (Math.abs(prev - actualWidth) >= 1 ? actualWidth : prev));
      }
    });
    observer.observe(anchor);
    return () => observer.disconnect();
  }, [reducedMotion, panelWidthPx]);

  // Single unified 6-second auto-rotation loop synced directly to active category & indicator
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
        isHoveringActiveRef.current;

      if (!paused) {
        dwellElapsedRef.current += dt;
        const ratio = Math.min(1, dwellElapsedRef.current / DWELL_DURATION_MS);
        renderIndicatorDom(ratio);

        if (dwellElapsedRef.current >= DWELL_DURATION_MS) {
          dwellElapsedRef.current = 0;
          renderIndicatorDom(0);
          const next = (activeIndexRef.current + 1) % TOTAL_SLIDES;
          navigateToIndex(next, {
            duration: AUTO_TRANSITION_SEC,
            ease: 'power3.inOut',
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
  }, [navigateToIndex, ready, reducedMotion, renderIndicatorDom]);

  // Pointer drag and touch swipe with horizontal axis lock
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
      renderIndicatorDom(0);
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

    const dragUnitPx = Math.max(200, panelWidthPx * 0.85);
    const nextProgress = dragStartProgressRef.current - dx / dragUnitPx;
    progressRef.current = nextProgress;
    renderCarousel(nextProgress);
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
      duration: MANUAL_TRANSITION_SEC,
      ease: 'power3.out',
    });

    if (dragResetTimerRef.current !== null) {
      window.clearTimeout(dragResetTimerRef.current);
    }
    dragResetTimerRef.current = window.setTimeout(() => {
      didDragRef.current = false;
      dragResetTimerRef.current = null;
    }, 60);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      navigateToIndex(activeIndexRef.current + 1, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
      });
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      navigateToIndex(activeIndexRef.current - 1, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
      });
    }
  };

  const handleRegisterBarcodeDom = useCallback(
    (refs: BarcodeProgressDomRefs | null) => {
      barcodeDomRef.current = refs;
      if (refs && !reducedMotion) {
        renderIndicatorDom(dwellElapsedRef.current / DWELL_DURATION_MS);
      }
    },
    [reducedMotion, renderIndicatorDom]
  );

  const activeEntry = SHOWCASE_ENTRIES[activeIndex] ?? SHOWCASE_ENTRIES[0];
  const activeItem = activeEntry.item;

  const primaryText = isLight ? 'text-[#0D0F14]' : 'text-[#F4F1F8]';
  const mutedText = isLight ? 'text-[#4A5260]' : 'text-[#A5A0AD]';
  const inactiveIndexText = isLight ? 'text-[#6A717E]' : 'text-[#777380]';
  const hoverIndexText = isLight ? 'hover:text-[#0D0F14]' : 'hover:text-[#D9D4E2]';

  const renderEditorialIndex = () => (
    <nav
      aria-label={language === 'id' ? 'Indeks Kategori Portfolio' : 'Portfolio Category Index'}
      className="mx-auto w-full max-w-[920px] shrink-0 px-5 sm:px-8"
    >
      <ul className="m-0 flex list-none flex-col gap-1 p-0 sm:gap-1.5">
        {SHOWCASE_ENTRIES.map((entry, idx) => {
          const isActive = idx === activeIndex;
          const rowColor = isActive ? primaryText : `${inactiveIndexText} ${hoverIndexText}`;
          const activeBlendText = isLight
            ? 'text-[#F2F4F7] mix-blend-difference'
            : 'text-[#F4F1F8] mix-blend-difference';

          const rowInner = (
            <>
              {isActive && (
                <BarcodeProgressBar
                  key={entry.id}
                  theme={theme}
                  leftLabel={entry.indexLabel}
                  rightLabel={entry.indexMeta}
                  staticSolid={reducedMotion}
                  ariaLabel={
                    language === 'id'
                      ? `Kemajuan kategori ${entry.indexLabel}`
                      : `${entry.indexLabel} category progress`
                  }
                  onRegisterDom={reducedMotion ? undefined : handleRegisterBarcodeDom}
                />
              )}

              <span
                className={`relative z-10 flex h-full items-center whitespace-nowrap px-1.5 text-left text-[11px] font-normal uppercase leading-none tracking-[0.06em] transition-colors duration-300 sm:px-2 sm:text-[12px] ${
                  isActive ? activeBlendText : ''
                }`}
              >
                {entry.indexLabel}
              </span>

              <span
                className={`relative z-10 flex h-full items-center whitespace-nowrap px-1.5 text-right text-[11px] font-normal uppercase leading-none tracking-[0.06em] transition-colors duration-300 sm:px-2 sm:text-[12px] ${
                  isActive ? activeBlendText : ''
                }`}
              >
                {entry.indexMeta}
              </span>
            </>
          );

          const rowClass =
            'relative isolate flex h-[19px] w-full items-center justify-between gap-2 sm:h-[21px]';

          return (
            <li key={entry.id} className="w-full">
              {isActive ? (
                <Link
                  to={entry.item.route}
                  aria-current="true"
                  aria-label={`${entry.indexLabel} ${entry.indexMeta} — ${getAchievementText(entry.item.ctaLabel, language)}`}
                  className={`${rowClass} no-underline transition-colors duration-300 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-[#C7A2F2] ${rowColor}`}
                >
                  {rowInner}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    navigateToIndex(idx, {
                      duration: MANUAL_TRANSITION_SEC,
                      ease: 'power3.out',
                    });
                  }}
                  aria-label={`${entry.indexLabel} ${entry.indexMeta}`}
                  className={`${rowClass} cursor-pointer border-0 bg-transparent p-0 text-left transition-colors duration-300 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-[#C7A2F2] ${rowColor}`}
                >
                  {rowInner}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );

  // Calm static layout when prefers-reduced-motion is enabled
  if (reducedMotion) {
    return (
      <section
        aria-label={language === 'id' ? 'Showcase Pencapaian' : 'Achievement Showcase'}
        onKeyDown={handleKeyDown}
        className="flex min-h-[100svh] w-full flex-col justify-between pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-[calc(4.5rem+env(safe-area-inset-top,0px))] sm:pb-8 sm:pt-[calc(4.75rem+env(safe-area-inset-top,0px))]"
      >
        <div className="my-auto flex w-full flex-col items-center px-5 sm:px-8">
          <div
            ref={frameAnchorRef}
            className="relative max-w-full"
            style={{ width: `${panelWidthPx}px` }}
          >
            <Link
              to={activeItem.route}
              aria-label={`${activeEntry.indexLabel} ${getAchievementText(activeItem.title, language)}`}
              className="block focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 focus-visible:outline-[#C7A2F2]"
            >
              <CertificatePlate
                item={activeItem}
                language={language}
                theme={theme}
                isActive={true}
              />
            </Link>
            <StationaryCornerFrame theme={theme} widthPx={measuredCertWidthPx} />
          </div>

          <div
            className="mt-7 w-full max-w-full text-left sm:mt-8"
            style={{ width: `${panelWidthPx}px` }}
          >
            <h1
              className={`philosophy-heading text-[clamp(1.1rem,1.9vw,1.45rem)] font-light leading-[1.2] tracking-[-0.024em] ${primaryText}`}
            >
              {getAchievementText(activeItem.title, language)}
            </h1>
            <p className={`mt-2 max-w-[54ch] text-[13px] font-light leading-[1.55] sm:text-[14px] ${mutedText}`}>
              {getAchievementText(activeEntry.description, language)}
            </p>
          </div>
        </div>

        <div className="mt-8 w-full">{renderEditorialIndex()}</div>
      </section>
    );
  }

  return (
    <section
      ref={stageRef}
      aria-roledescription="carousel"
      aria-label={language === 'id' ? 'Showcase Pencapaian' : 'Achievement Showcase'}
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
      className={`relative flex min-h-[100svh] w-full flex-col justify-between overflow-x-clip pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] pt-[calc(4.25rem+env(safe-area-inset-top,0px))] transition-opacity duration-[700ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none sm:pb-9 sm:pt-[calc(4.75rem+env(safe-area-inset-top,0px))] ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Center Stage: stationary 4-corner bracket frame + smooth horizontal circular showcase */}
      <div className="my-auto flex w-full flex-col items-center">
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          className="relative flex w-full cursor-grab select-none items-center justify-center overflow-x-clip active:cursor-grabbing"
          style={{ touchAction: 'pan-y' }}
        >
          <div
            className="relative w-full"
            style={{
              height: `${Math.round(panelWidthPx / 1.414) + 34}px`,
            }}
          >
            {SHOWCASE_ENTRIES.map((entry, idx) => {
              const { item } = entry;
              const isActive = idx === activeIndex;
              const ariaTitle = `${entry.indexLabel} ${entry.indexMeta} ${getAchievementText(item.title, language)}`;
              return (
                <div
                  key={entry.id}
                  ref={(el) => {
                    panelRefs.current[idx] = el;
                  }}
                  className="absolute left-1/2 top-1/2 will-change-[transform,opacity,filter]"
                  style={{
                    width: `${panelWidthPx}px`,
                    maxWidth: '100%',
                    transform: 'translate3d(-50%, -50%, 0)',
                  }}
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
                      aria-label={`${ariaTitle} ${getAchievementText(item.ctaLabel, language)}`}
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
                        });
                      }}
                      aria-label={ariaTitle}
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
              );
            })}
          </div>

          {/* Exact measurement anchor matching displayed certificate width */}
          <div
            ref={frameAnchorRef}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ width: `${panelWidthPx}px`, maxWidth: '100%' }}
          >
            <div className="aspect-[1414/1000] w-full" />
          </div>

          <StationaryCornerFrame theme={theme} widthPx={measuredCertWidthPx} />
        </div>

        {/* Clean editorial caption aligned with certificate frame (no Explore button) */}
        <div
          className="relative z-20 mt-6 max-w-full sm:mt-7"
          style={{ width: `${measuredCertWidthPx}px` }}
        >
          <div key={activeEntry.id}>
            <h1
              className={`philosophy-heading text-[clamp(1.08rem,1.85vw,1.42rem)] font-light leading-[1.22] tracking-[-0.022em] transition-colors duration-500 ${primaryText}`}
            >
              {getAchievementText(activeItem.title, language)}
            </h1>
            <p
              className={`mt-1.5 max-w-[54ch] text-[12.5px] font-light leading-[1.52] transition-colors duration-500 sm:text-[13.5px] ${mutedText}`}
            >
              {getAchievementText(activeEntry.description, language)}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Editorial Index: two aligned columns + active-row segmented 6s progress indicator */}
      <div className="relative z-20 mt-8 w-full shrink-0 sm:mt-10">{renderEditorialIndex()}</div>
    </section>
  );
}
