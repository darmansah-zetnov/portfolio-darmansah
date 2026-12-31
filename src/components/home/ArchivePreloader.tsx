import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import type { ThemeMode } from '../../context/ThemeContext';
import { subscribePageLifecycle } from '../../utils/pageLifecycle';
import {
  CENTER_GLITCH_SLITS,
  clampProgress01,
  computeBarcodeEchoOffset,
  computeBarcodeGlitchBands,
  computeBarcodeScanDistortion,
  computeCenterSlitBridgeOpacity,
  computeCenterSlitShutterScale,
  computeFullRowGlitch,
  computeGlitchBurstEnergy,
  computeProgressClipPath,
} from '../../utils/barcodeProgress';
import {
  BARCODE_VIEWBOX_WIDTH,
  BarcodeProgressBar,
  type BarcodeProgressDomRefs,
} from './BarcodeProgressBar';

interface ArchivePreloaderProps {
  assetUrls: string[];
  theme: ThemeMode;
  anchorRef?: RefObject<HTMLDivElement | null>;
  onStageReveal: () => void;
  onComplete: () => void;
}

/** Module-level guard so navigating back to / never replays the intro sequence. */
let hasCompletedArchivePreload = false;

export function hasArchivePreloadCompleted(): boolean {
  return hasCompletedArchivePreload;
}

const PRELOAD_SAFETY_TIMEOUT_MS = 10000;
const INITIAL_SWEEP_SEC = 1.65;
const FINISH_SWEEP_SEC = 0.28;
const COMPLETE_HOLD_MS = 580;
const BACKDROP_DISSOLVE_MS = 560;
const READY_THRESHOLD = 0.995;

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    const decodeAndFinish = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };

    img.onload = decodeAndFinish;
    img.onerror = finish;
    img.decoding = 'sync';
    img.src = src;

    if (img.complete && img.naturalWidth > 0) {
      decodeAndFinish();
    }
  });
}

function formatPercent(progress: number): string {
  return `${String(Math.round(clampProgress01(progress) * 100)).padStart(2, '0')}%`;
}

function getStageLabel(progress: number): string {
  if (progress >= READY_THRESHOLD) return 'READY';
  if (progress >= 0.52) return 'CALIBRATING';
  return 'LOADING';
}

/**
 * Editorial barcode glitch preloader anchored to personal-branding typography.
 * Reuses BarcodeProgressBar directly so the opening intro and homepage index share
 * one unified, controlled, non-shaking visual language.
 */
export function ArchivePreloader({
  assetUrls,
  theme,
  onStageReveal,
  onComplete,
}: ArchivePreloaderProps) {
  const [isDissolving, setIsDissolving] = useState(false);
  const [reducedMotion] = useState<boolean>(prefersReducedMotionNow);
  const [isReady, setIsReady] = useState<boolean>(prefersReducedMotionNow);

  const barcodeDomRef = useRef<BarcodeProgressDomRefs | null>(null);
  const percentTextRef = useRef<HTMLSpanElement | null>(null);
  const statusTextRef = useRef<HTMLSpanElement | null>(null);
  const progressRef = useRef(0);
  const isReadyRef = useRef(reducedMotion);
  const onStageRevealRef = useRef(onStageReveal);
  const onCompleteRef = useRef(onComplete);
  const themeRef = useRef(theme);
  onStageRevealRef.current = onStageReveal;
  onCompleteRef.current = onComplete;
  themeRef.current = theme;

  const paintProgress = useCallback((rawProgress: number, allowGlitch: boolean) => {
    const clamped = clampProgress01(rawProgress);
    progressRef.current = clamped;

    const readyNow = clamped >= READY_THRESHOLD;
    if (readyNow !== isReadyRef.current) {
      isReadyRef.current = readyNow;
      setIsReady(readyNow);
    }

    if (percentTextRef.current) {
      percentTextRef.current.textContent = formatPercent(clamped);
    }
    if (statusTextRef.current) {
      statusTextRef.current.textContent = getStageLabel(clamped);
    }

    const dom = barcodeDomRef.current;
    if (!dom) return;

    const rowGlitch = allowGlitch ? computeFullRowGlitch(clamped) : null;
    const isGlitchActive = Boolean(rowGlitch?.active);
    const hasChromatic = isGlitchActive && rowGlitch!.chromaticOpacity > 0.01;
    const cyanRgb = themeRef.current === 'light' ? '23,23,23' : '242,242,242';
    const magentaRgb = themeRef.current === 'light' ? '102,102,102' : '163,163,163';

    if (dom.rootEl) {
      dom.rootEl.style.transform = 'translate3d(0, 0px, 0)';
      dom.rootEl.style.filter = hasChromatic
        ? `drop-shadow(${rowGlitch!.chromaticOffsetPx.toFixed(2)}px 0 0 rgba(${cyanRgb},${(rowGlitch!.chromaticOpacity * 0.85).toFixed(3)})) drop-shadow(${(-rowGlitch!.chromaticOffsetPx).toFixed(2)}px 0 0 rgba(${magentaRgb},${(rowGlitch!.chromaticOpacity * 0.78).toFixed(3)}))`
        : 'none';
      dom.rootEl.style.opacity = isGlitchActive ? rowGlitch!.barOpacity.toFixed(3) : '1';
      dom.rootEl.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
    }
    if (dom.tearLineEl) {
      if (isGlitchActive && rowGlitch!.tearLineOpacity > 0.01) {
        dom.tearLineEl.style.top = `${rowGlitch!.tearLineTopPct}%`;
        dom.tearLineEl.style.height = `${rowGlitch!.tearLineHeightPx}px`;
        dom.tearLineEl.style.opacity = rowGlitch!.tearLineOpacity.toFixed(3);
      } else {
        dom.tearLineEl.style.opacity = '0';
      }
    }
    if (dom.tearLineSecondaryEl) {
      if (isGlitchActive && rowGlitch!.secondaryTearOpacity > 0.01) {
        dom.tearLineSecondaryEl.style.top = `${rowGlitch!.secondaryTearTopPct}%`;
        dom.tearLineSecondaryEl.style.opacity = rowGlitch!.secondaryTearOpacity.toFixed(3);
      } else {
        dom.tearLineSecondaryEl.style.opacity = '0';
      }
    }
    if (dom.clipLayerEl) {
      dom.clipLayerEl.style.clipPath = computeProgressClipPath(clamped);
    }
    if (dom.leftCapEl) {
      dom.leftCapEl.style.width = '0px';
    }
    if (dom.rightCapEl) {
      dom.rightCapEl.style.width = '0px';
    }

    const burstEnergy = allowGlitch ? computeGlitchBurstEnergy(clamped) : 0;

    if (dom.baseSlabsEl) {
      const baseOpacity = burstEnergy > 0.02 ? Math.max(0.72, 1 - burstEnergy * 0.28) : 1;
      dom.baseSlabsEl.setAttribute('opacity', baseOpacity.toFixed(3));
    }

    if (dom.echoGroupEl) {
      if (allowGlitch) {
        const echo = computeBarcodeEchoOffset(clamped);
        dom.echoGroupEl.setAttribute('transform', `translate(${echo.xShiftUnits.toFixed(2)} 0)`);
        dom.echoGroupEl.setAttribute('opacity', echo.opacity.toFixed(3));
      } else {
        dom.echoGroupEl.setAttribute('transform', 'translate(0 0)');
        dom.echoGroupEl.setAttribute('opacity', '0');
      }
    }

    const bands = allowGlitch ? computeBarcodeGlitchBands(clamped) : null;
    for (let b = 0; b < dom.glitchBandEls.length; b += 1) {
      const bandEl = dom.glitchBandEls[b];
      if (!bandEl) continue;
      const bandState = bands ? bands[b] : null;
      if (bandState && bandState.opacity > 0.001) {
        bandEl.setAttribute('transform', `translate(${bandState.xShiftUnits.toFixed(2)} 0)`);
        bandEl.setAttribute('opacity', bandState.opacity.toFixed(3));
      } else {
        bandEl.setAttribute('transform', 'translate(0 0)');
        bandEl.setAttribute('opacity', '0');
      }
    }

    if (dom.scanSliceEl) {
      if (allowGlitch) {
        const scan = computeBarcodeScanDistortion(clamped);
        const xUnits = Math.max(
          0,
          Math.min(
            BARCODE_VIEWBOX_WIDTH * (1 - scan.widthNorm),
            scan.xNorm * BARCODE_VIEWBOX_WIDTH + scan.xShiftUnits
          )
        );
        dom.scanSliceEl.setAttribute('x', xUnits.toFixed(2));
        dom.scanSliceEl.setAttribute('width', (scan.widthNorm * BARCODE_VIEWBOX_WIDTH).toFixed(2));
        dom.scanSliceEl.setAttribute('opacity', scan.opacity.toFixed(3));
      } else {
        dom.scanSliceEl.setAttribute('opacity', '0');
      }
    }

    for (let i = 0; i < CENTER_GLITCH_SLITS.length; i += 1) {
      const bridgeEl = dom.slitBridgeEls[i];
      if (!bridgeEl) continue;
      if (allowGlitch) {
        const opacity = computeCenterSlitBridgeOpacity(i, clamped);
        const scaleY = computeCenterSlitShutterScale(i, clamped);
        bridgeEl.setAttribute('opacity', opacity.toFixed(3));
        bridgeEl.style.transform = `scaleY(${scaleY.toFixed(3)})`;
      } else {
        bridgeEl.setAttribute('opacity', '0');
        bridgeEl.style.transform = 'scaleY(1)';
      }
    }
  }, []);

  const handleRegisterBarcodeDom = useCallback(
    (refs: BarcodeProgressDomRefs | null) => {
      barcodeDomRef.current = refs;
      if (!refs) return;
      paintProgress(reducedMotion ? 1 : progressRef.current, !reducedMotion);
    },
    [paintProgress, reducedMotion]
  );

  useEffect(() => {
    if (hasCompletedArchivePreload) {
      onStageRevealRef.current();
      onCompleteRef.current();
      return;
    }

    let cancelled = false;
    const timeouts: number[] = [];
    const activeTweens: gsap.core.Animation[] = [];

    const trackTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timeouts.push(id);
      return id;
    };

    // Preload homepage certificate assets & web fonts quietly in background
    const uniqueUrls = Array.from(new Set(assetUrls.filter(Boolean)));
    const preloadAll = Promise.race([
      Promise.all([
        typeof document !== 'undefined' && document.fonts?.ready
          ? document.fonts.ready.catch(() => {})
          : Promise.resolve(),
        ...uniqueUrls.map((url) => preloadImage(url)),
      ]),
      new Promise<void>((resolve) => {
        trackTimeout(resolve, PRELOAD_SAFETY_TIMEOUT_MS);
      }),
    ]);

    const revealActualHomepage = () => {
      if (cancelled) return;
      hasCompletedArchivePreload = true;
      onStageRevealRef.current();
      setIsDissolving(true);

      trackTimeout(
        () => {
          onCompleteRef.current();
        },
        reducedMotion ? 160 : BACKDROP_DISSOLVE_MS
      );
    };

    if (reducedMotion) {
      paintProgress(1, false);
      void preloadAll.then(() => {
        if (cancelled) return;
        trackTimeout(revealActualHomepage, 180);
      });

      return () => {
        cancelled = true;
        activeTweens.forEach((t) => t.kill());
        timeouts.forEach((id) => window.clearTimeout(id));
      };
    }

    paintProgress(0, false);

    const proxy = { p: 0 };
    const startedAtMs = performance.now();
    let revealStarted = false;
    let resolveInitialSweep: (() => void) | null = null;

    const initialSweepDone = new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      resolveInitialSweep = done;
      const tween = gsap.to(proxy, {
        p: 0.92,
        duration: INITIAL_SWEEP_SEC,
        ease: 'power2.inOut',
        onUpdate: () => {
          paintProgress(proxy.p, true);
        },
        onComplete: done,
      });
      activeTweens.push(tween);
      // Fallback in case background throttling delays rAF completion
      trackTimeout(done, Math.round(INITIAL_SWEEP_SEC * 1000) + 1200);
    });

    const beginFinishSequence = () => {
      if (cancelled || revealStarted) return;
      revealStarted = true;
      const finishTween = gsap.to(proxy, {
        p: 1,
        duration: FINISH_SWEEP_SEC,
        ease: 'power2.out',
        onUpdate: () => {
          paintProgress(proxy.p, false);
        },
        onComplete: () => {
          paintProgress(1, false);
          trackTimeout(revealActualHomepage, COMPLETE_HOLD_MS);
        },
      });
      activeTweens.push(finishTween);
      // Guarantee preloader never hangs on READY/LOADING if tab is backgrounded during finish sweep
      trackTimeout(() => {
        paintProgress(1, false);
        revealActualHomepage();
      }, Math.round(FINISH_SWEEP_SEC * 1000) + COMPLETE_HOLD_MS + 900);
    };

    void Promise.all([initialSweepDone, preloadAll]).then(beginFinishSequence);

    const unsubscribeLifecycle = subscribePageLifecycle({
      listenFocus: true,
      onResume: () => {
        gsap.ticker.wake?.();
        if (performance.now() - startedAtMs >= INITIAL_SWEEP_SEC * 1000) {
          resolveInitialSweep?.();
        }
      },
    });

    return () => {
      cancelled = true;
      unsubscribeLifecycle();
      activeTweens.forEach((t) => t.kill());
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [assetUrls, paintProgress, reducedMotion]);

  const isLight = theme === 'light';
  const surfaceClass = isLight ? 'bg-[#BFBFBF] text-[#080808]' : 'bg-[#000000] text-[#F2F2F2]';
  const primaryInkClass = isLight ? 'text-[#080808]' : 'text-[#F2F2F2]';
  const mutedInkClass = isLight ? 'text-[#454545]' : 'text-[#A3A3A3]';
  const trackBgClass = isLight ? 'bg-[#080808]/[0.10]' : 'bg-[#F2F2F2]/[0.06]';

  const preloaderNode = (
    <div
      role="status"
      aria-live="polite"
      aria-label={isDissolving ? undefined : 'Initializing archive'}
      className={`fixed inset-0 z-[100] flex items-center justify-center px-6 transition-opacity duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-[160ms] ${surfaceClass} ${
        isDissolving ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="font-mono w-full max-w-[440px]">
        {/* Top editorial status header */}
        <div className="mb-2.5 flex items-baseline justify-between gap-4">
          <span
            className={`type-nav text-[11px] font-medium uppercase leading-none tracking-[0.06em] sm:text-[11.5px] ${primaryInkClass}`}
          >
            INITIALIZING ARCHIVE
          </span>
          <span
            ref={percentTextRef}
            className={`type-meta text-[11.5px] font-normal leading-none tracking-[0.06em] tabular-nums sm:text-[12px] ${primaryInkClass}`}
          >
            {reducedMotion ? '100%' : '00%'}
          </span>
        </div>

        {/* Structured barcode glitch loading bar (full-indicator classic digital glitch) */}
        <div className={`relative h-[15px] w-full overflow-visible sm:h-[16px] ${trackBgClass}`}>
          <BarcodeProgressBar
            theme={theme}
            staticSolid={reducedMotion}
            ariaLabel="Portfolio loading progress"
            onRegisterDom={handleRegisterBarcodeDom}
          />
        </div>

        {/* Bottom personal-branding signature row */}
        <div className="mt-2.5 flex items-center justify-between gap-4">
          <span
            className={`type-nav relative inline-grid overflow-hidden py-[2px] -my-[2px] text-left text-[10.5px] font-medium uppercase leading-none tracking-[0.06em] sm:text-[11px] ${mutedInkClass}`}
          >
            <span
              aria-hidden={isReady}
              className={`col-start-1 row-start-1 justify-self-start whitespace-nowrap transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isReady ? '-translate-y-[125%] opacity-0' : 'translate-y-0 opacity-100'
              }`}
            >
              JAMALUDIN DARMANSAH
            </span>
            <span
              aria-hidden={!isReady}
              className={`col-start-1 row-start-1 justify-self-start whitespace-nowrap transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isReady ? 'translate-y-0 opacity-100' : 'translate-y-[125%] opacity-0'
              }`}
            >
              PORTFOLIO
            </span>
          </span>
          <span
            ref={statusTextRef}
            className={`type-nav shrink-0 text-[10.5px] font-medium uppercase leading-none tracking-[0.06em] sm:text-[11px] ${mutedInkClass}`}
          >
            {reducedMotion ? 'READY' : 'LOADING'}
          </span>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(preloaderNode, document.body) : preloaderNode;
}
