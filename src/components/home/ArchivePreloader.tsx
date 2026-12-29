import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import type { ThemeMode } from '../../context/ThemeContext';
import { getGalleryWaveConfig } from '../../utils/certificateGallery';

interface ArchivePreloaderProps {
  assetUrls: string[];
  theme: ThemeMode;
  anchorRef: RefObject<HTMLDivElement | null>;
  onStageReveal: () => void;
  onComplete: () => void;
}

interface FrameRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Module-level guard so navigating back to / never replays the intro sequence. */
let hasCompletedArchivePreload = false;

export function hasArchivePreloadCompleted(): boolean {
  return hasCompletedArchivePreload;
}

const PRELOAD_SAFETY_TIMEOUT_MS = 10000;
const INITIAL_HOLD_SEC = 0.22;
const EXPANSION_DURATION_SEC = 1.35;
const EMPTY_FRAME_HOLD_SEC = 0.24;
const BACKDROP_DISSOLVE_MS = 560;

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getFallbackFrameRect(): FrameRect {
  if (typeof window === 'undefined') {
    return { left: 320, top: 200, width: 640, height: Math.round(640 / 1.414) };
  }
  const { innerWidth, innerHeight } = window;
  const width = Math.round(getGalleryWaveConfig(innerWidth, innerHeight).panelWidthPx);
  const height = Math.round(width / 1.414);
  return {
    left: Math.round((innerWidth - width) / 2),
    top: Math.round((innerHeight - height) / 2),
    width,
    height,
  };
}

function measureAnchorRect(el: HTMLDivElement | null): FrameRect {
  if (el) {
    const r = el.getBoundingClientRect();
    if (r.width > 10 && r.height > 10) {
      return {
        left: r.left,
        top: r.top,
        width: r.width,
        height: r.height,
      };
    }
  }
  return getFallbackFrameRect();
}

function getFrameBracketMetrics(): { insetPx: number; armPx: number } {
  const isSm = typeof window !== 'undefined' && window.innerWidth >= 640;
  return {
    insetPx: isSm ? 12 : 8, // matches StationaryCornerFrame: -inset-2 sm:-inset-3
    armPx: isSm ? 16 : 14, // matches StationaryCornerFrame: h-3.5 w-3.5 sm:h-4 sm:w-4
  };
}

/**
 * Computes the miniature compressed start scale while preserving exact landscape ratio
 * and ensuring all 4 crisp 1px L-brackets remain clearly distinct without overlapping.
 */
function computeStartScale(outerW: number, outerH: number, armPx: number): number {
  const minOuterH = armPx * 2 + 10;
  const safeH = Math.max(1, outerH);
  const ratioSafeScale = minOuterH / safeH;
  return Math.min(0.45, Math.max(0.085, ratioSafeScale));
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
    img.decoding = 'async';
    img.src = src;

    if (img.complete && img.naturalWidth > 0) {
      decodeAndFinish();
    }
  });
}

function applyCornerExpansion(
  corners: (HTMLSpanElement | null)[],
  rect: FrameRect,
  progress: number
): void {
  const { insetPx, armPx } = getFrameBracketMetrics();
  const outerW = rect.width + insetPx * 2;
  const outerH = rect.height + insetPx * 2;
  const startScale = computeStartScale(outerW, outerH, armPx);
  const scale = startScale + (1 - startScale) * progress;

  const shiftX = (outerW * (1 - scale)) / 2;
  const shiftY = (outerH * (1 - scale)) / 2;

  const transforms = [
    `translate3d(${shiftX.toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`,
    `translate3d(${(-shiftX).toFixed(2)}px, ${shiftY.toFixed(2)}px, 0)`,
    `translate3d(${(-shiftX).toFixed(2)}px, ${(-shiftY).toFixed(2)}px, 0)`,
    `translate3d(${shiftX.toFixed(2)}px, ${(-shiftY).toFixed(2)}px, 0)`,
  ];

  for (let i = 0; i < 4; i += 1) {
    const el = corners[i];
    if (el) {
      el.style.transform = transforms[i];
    }
  }
}

/**
 * PHASE ONE ONLY — Pure OLED black intro with center-outward empty 4-corner frame expansion.
 * Strictly zero certificates, images, placeholders, or text inside the frame.
 * Once expanded and assets are preloaded, dissolves smoothly to reveal the actual homepage FIRST.
 */
export function ArchivePreloader({
  assetUrls,
  theme,
  anchorRef,
  onStageReveal,
  onComplete,
}: ArchivePreloaderProps) {
  const [frameRect, setFrameRect] = useState<FrameRect>(() =>
    measureAnchorRect(anchorRef.current)
  );
  const [isDissolving, setIsDissolving] = useState(false);

  const frameRectRef = useRef<FrameRect>(frameRect);
  const progressRef = useRef(0);
  const onStageRevealRef = useRef(onStageReveal);
  const onCompleteRef = useRef(onComplete);
  onStageRevealRef.current = onStageReveal;
  onCompleteRef.current = onComplete;

  const cornerRefs = useRef<(HTMLSpanElement | null)[]>([]);

  // Continuously track the exact live DOM coordinates of CertificateGallery's frame anchor
  useLayoutEffect(() => {
    const syncRect = () => {
      const next = measureAnchorRect(anchorRef.current);
      frameRectRef.current = next;
      applyCornerExpansion(cornerRefs.current, next, progressRef.current);
      setFrameRect((prev) => {
        if (
          Math.abs(prev.left - next.left) < 0.25 &&
          Math.abs(prev.top - next.top) < 0.25 &&
          Math.abs(prev.width - next.width) < 0.25 &&
          Math.abs(prev.height - next.height) < 0.25
        ) {
          return prev;
        }
        return next;
      });
    };

    syncRect();
    window.addEventListener('resize', syncRect, { passive: true });
    window.addEventListener('scroll', syncRect, { passive: true });

    let observer: ResizeObserver | null = null;
    if (anchorRef.current && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(syncRect);
      observer.observe(anchorRef.current);
    }

    let fontsCancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!fontsCancelled) syncRect();
      });
    }

    const rafId = window.requestAnimationFrame(syncRect);

    return () => {
      fontsCancelled = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', syncRect);
      window.removeEventListener('scroll', syncRect);
      observer?.disconnect();
    };
  }, [anchorRef]);

  useEffect(() => {
    if (hasCompletedArchivePreload) {
      onStageRevealRef.current();
      onCompleteRef.current();
      return;
    }

    let cancelled = false;
    const timeouts: number[] = [];
    const activeTweens: gsap.core.Animation[] = [];
    const reduced = prefersReducedMotionNow();

    const trackTimeout = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms);
      timeouts.push(id);
      return id;
    };

    // Preload homepage assets & fonts quietly in background (never displayed during black intro)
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
      // Reveal actual homepage underneath (with Leadership certificate still hidden off-screen right)
      onStageRevealRef.current();
      setIsDissolving(true);

      trackTimeout(
        () => {
          onCompleteRef.current();
        },
        reduced ? 160 : BACKDROP_DISSOLVE_MS
      );
    };

    if (reduced) {
      progressRef.current = 1;
      applyCornerExpansion(cornerRefs.current, frameRectRef.current, 1);

      void preloadAll.then(() => {
        if (cancelled) return;
        trackTimeout(revealActualHomepage, 140);
      });

      return () => {
        cancelled = true;
        activeTweens.forEach((t) => t.kill());
        timeouts.forEach((id) => window.clearTimeout(id));
      };
    }

    // Seed miniature compressed empty frame immediately at center
    progressRef.current = 0;
    applyCornerExpansion(cornerRefs.current, frameRectRef.current, 0);

    const proxy = { p: 0 };
    const expansionDone = new Promise<void>((resolve) => {
      const tween = gsap.to(proxy, {
        p: 1,
        delay: INITIAL_HOLD_SEC,
        duration: EXPANSION_DURATION_SEC,
        ease: 'power3.inOut',
        onUpdate: () => {
          progressRef.current = proxy.p;
          applyCornerExpansion(cornerRefs.current, frameRectRef.current, proxy.p);
        },
        onComplete: () => {
          progressRef.current = 1;
          applyCornerExpansion(cornerRefs.current, frameRectRef.current, 1);
          trackTimeout(resolve, EMPTY_FRAME_HOLD_SEC * 1000);
        },
      });
      activeTweens.push(tween);
    });

    void Promise.all([expansionDone, preloadAll]).then(() => {
      if (cancelled) return;
      revealActualHomepage();
    });

    return () => {
      cancelled = true;
      activeTweens.forEach((t) => t.kill());
      timeouts.forEach((id) => window.clearTimeout(id));
    };
  }, [assetUrls]);

  const isLightTheme = theme === 'light';
  const borderColorClass =
    isDissolving && isLightTheme ? 'border-[#0D0F14]/55' : 'border-[#F4F1F8]/62';
  const cornerBaseClass = `pointer-events-none absolute h-3.5 w-3.5 will-change-transform transition-colors duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:h-4 sm:w-4 ${borderColorClass}`;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={isDissolving ? undefined : 'Loading'}
      className={isDissolving ? 'pointer-events-none' : undefined}
    >
      {/* Pure OLED black canvas — completely empty frame interior throughout intro */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-[70] bg-[#000000] transition-opacity duration-[560ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:duration-[160ms] ${
          isDissolving ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      />

      {/* Four thin L-shaped corners only — expand symmetrically from center and lock into place */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed z-[71]"
        style={{
          left: `${frameRect.left}px`,
          top: `${frameRect.top}px`,
          width: `${frameRect.width}px`,
          height: `${frameRect.height}px`,
        }}
      >
        <div className="pointer-events-none absolute -inset-2 sm:-inset-3">
          <span
            ref={(el) => {
              cornerRefs.current[0] = el;
            }}
            className={`${cornerBaseClass} left-0 top-0 border-l border-t`}
          />
          <span
            ref={(el) => {
              cornerRefs.current[1] = el;
            }}
            className={`${cornerBaseClass} right-0 top-0 border-r border-t`}
          />
          <span
            ref={(el) => {
              cornerRefs.current[2] = el;
            }}
            className={`${cornerBaseClass} bottom-0 right-0 border-b border-r`}
          />
          <span
            ref={(el) => {
              cornerRefs.current[3] = el;
            }}
            className={`${cornerBaseClass} bottom-0 left-0 border-b border-l`}
          />
        </div>
      </div>
    </div>
  );
}
