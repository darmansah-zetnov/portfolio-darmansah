import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import {
  getNextViewerZoom,
  wrapArtifactIndex,
  type LeadershipArtifact,
} from '../../data/leadership';

interface LeadershipMediaViewerProps {
  artifacts: readonly LeadershipArtifact[];
  activeIndex: number;
  isOpen: boolean;
  language: LanguageCode;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
  restoreFocusEl: HTMLElement | null;
  getSourceRect: () => DOMRect | null;
}

const SWIPE_THRESHOLD_PX = 56;
const MAX_PAN_RATIO = 0.5;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const TRANSITION_MS = 300;

function computeFlipTransform(source: DOMRect, target: DOMRect): string | null {
  if (source.width <= 0 || source.height <= 0 || target.width <= 0 || target.height <= 0) {
    return null;
  }
  const sourceCx = source.left + source.width / 2;
  const sourceCy = source.top + source.height / 2;
  const targetCx = target.left + target.width / 2;
  const targetCy = target.top + target.height / 2;
  const dx = sourceCx - targetCx;
  const dy = sourceCy - targetCy;
  const scale = Math.min(source.width / target.width, source.height / target.height);
  return `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${Math.max(0.15, scale).toFixed(4)})`;
}

function getTouchDistance(touches: React.TouchList): number {
  const dx = touches[0].clientX - touches[1].clientX;
  const dy = touches[0].clientY - touches[1].clientY;
  return Math.hypot(dx, dy);
}

/**
 * Independent fullscreen monochromatic media inspection viewer for /leadership artifacts.
 * Animates naturally from the active artifact's on-screen bounds (FLIP) into centered
 * high-resolution native <img> inspection without touching GlobalTransitionContext.
 */
export function LeadershipMediaViewer({
  artifacts,
  activeIndex,
  isOpen,
  language,
  onClose,
  onChangeIndex,
  restoreFocusEl,
  getSourceRect,
}: LeadershipMediaViewerProps) {
  const { triggerViewerSound, triggerZoomSound, triggerStepSound } = useSound();
  const [rendered, setRendered] = useState(isOpen);
  const [closing, setClosing] = useState(false);
  const [backdropVisible, setBackdropVisible] = useState(false);
  const [flipTransform, setFlipTransform] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const prevOverflowRef = useRef<string | null>(null);
  const didOpenRef = useRef(false);
  const pendingOpenFlipRef = useRef(false);

  const total = artifacts.length;
  const hasMultiple = total > 1;
  const safeIndex = wrapArtifactIndex(activeIndex, total);
  const artifact = artifacts[safeIndex];

  const prefersReducedMotion = useCallback(() => {
    return (
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    );
  }, []);

  const resetZoomPan = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDragging(false);
    dragStartRef.current = null;
    swipeStartRef.current = null;
    pinchStartRef.current = null;
  }, []);

  const releaseScrollLock = useCallback(() => {
    if (prevOverflowRef.current !== null && typeof document !== 'undefined') {
      document.body.style.overflow = prevOverflowRef.current;
      prevOverflowRef.current = null;
    }
  }, []);

  // Open/close lifecycle state transition & guaranteed scroll lock management
  useEffect(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }

    if (isOpen) {
      didOpenRef.current = true;
      pendingOpenFlipRef.current = true;
      setClosing(false);
      setBackdropVisible(false);
      setRendered(true);
      resetZoomPan();

      if (prevOverflowRef.current === null && typeof document !== 'undefined') {
        prevOverflowRef.current = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
      }
      return;
    }

    if (!rendered || !didOpenRef.current) {
      releaseScrollLock();
      return;
    }

    // Closing sequence: animate back to source artifact bounds
    pendingOpenFlipRef.current = false;
    setClosing(true);
    setBackdropVisible(false);
    resetZoomPan();

    const reduced = prefersReducedMotion();
    const sourceRect = getSourceRect();
    const targetRect = imgRef.current?.getBoundingClientRect() ?? null;
    const endTransform =
      !reduced && sourceRect && targetRect ? computeFlipTransform(sourceRect, targetRect) : null;

    if (endTransform) {
      setFlipTransform(endTransform);
    }

    const waitMs = reduced ? 0 : TRANSITION_MS - 60;
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setRendered(false);
      setClosing(false);
      setFlipTransform(null);
      releaseScrollLock();
      didOpenRef.current = false;
      restoreFocusEl?.focus?.();
    }, waitMs);

    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Run opening FLIP measurement only after the portal image node is committed
  useEffect(() => {
    if (!rendered || !isOpen || !pendingOpenFlipRef.current) return;
    pendingOpenFlipRef.current = false;

    const reduced = prefersReducedMotion();
    let raf1 = 0;
    let raf2 = 0;

    const sourceRect = getSourceRect();
    const targetRect = imgRef.current?.getBoundingClientRect() ?? null;

    if (!reduced && sourceRect && targetRect) {
      const startTransform = computeFlipTransform(sourceRect, targetRect);
      if (startTransform) {
        setFlipTransform(startTransform);
        raf1 = window.requestAnimationFrame(() => {
          raf2 = window.requestAnimationFrame(() => {
            setFlipTransform(null);
            setBackdropVisible(true);
          });
        });
      } else {
        setFlipTransform(null);
        setBackdropVisible(true);
      }
    } else {
      setFlipTransform(null);
      setBackdropVisible(true);
    }

    closeBtnRef.current?.focus();

    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [getSourceRect, isOpen, prefersReducedMotion, rendered]);

  // Safety cleanup on unmount so the document body can never stay scroll-locked
  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      releaseScrollLock();
    };
  }, [releaseScrollLock]);

  // Reset zoom/pan when changing active slide inside multi-item gallery
  useEffect(() => {
    resetZoomPan();
  }, [safeIndex, resetZoomPan]);

  const handleClose = useCallback(() => {
    if (closing) return;
    triggerViewerSound(false, 0);
    onClose();
  }, [closing, onClose, triggerViewerSound]);

  const handleStep = useCallback(
    (delta: number) => {
      if (!hasMultiple || closing) return;
      triggerStepSound(delta > 0 ? 1 : -1, delta > 0 ? 0.32 : -0.32);
      onChangeIndex(wrapArtifactIndex(safeIndex + delta, total));
    },
    [closing, hasMultiple, onChangeIndex, safeIndex, total, triggerStepSound]
  );

  const clampPan = useCallback((x: number, y: number, scale: number) => {
    if (scale <= 1) return { x: 0, y: 0 };
    const limitX = window.innerWidth * MAX_PAN_RATIO * (scale - 1);
    const limitY = window.innerHeight * MAX_PAN_RATIO * (scale - 1);
    return {
      x: Math.max(-limitX, Math.min(limitX, x)),
      y: Math.max(-limitY, Math.min(limitY, y)),
    };
  }, []);

  const handleCycleZoom = useCallback(() => {
    setZoom((current) => {
      const next = getNextViewerZoom(current);
      triggerZoomSound(next);
      if (next <= 1) {
        setPan({ x: 0, y: 0 });
      } else {
        setPan((prev) => clampPan(prev.x, prev.y, next));
      }
      return next;
    });
  }, [clampPan, triggerZoomSound]);

  const handleResetZoom = useCallback(() => {
    triggerZoomSound(1);
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [triggerZoomSound]);

  // Keyboard navigation
  useEffect(() => {
    if (!rendered || closing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        handleClose();
      } else if (event.key === 'ArrowRight' && hasMultiple) {
        event.preventDefault();
        handleStep(1);
      } else if (event.key === 'ArrowLeft' && hasMultiple) {
        event.preventDefault();
        handleStep(-1);
      } else if (event.key === '0' && zoom > 1) {
        event.preventDefault();
        handleResetZoom();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closing, handleClose, handleResetZoom, handleStep, hasMultiple, rendered, zoom]);

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (!event.deltaY) return;
      event.preventDefault();
      setZoom((prev) => {
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, prev + (event.deltaY < 0 ? 0.25 : -0.25)));
        if (next <= 1) {
          setPan({ x: 0, y: 0 });
        } else {
          setPan((currentPan) => clampPan(currentPan.x, currentPan.y, next));
        }
        return next;
      });
    },
    [clampPan]
  );

  // Two-finger touch pinch-to-zoom for mobile inspection
  const handleTouchStart = useCallback(
    (event: React.TouchEvent<HTMLDivElement>) => {
      if (event.touches.length === 2) {
        dragStartRef.current = null;
        swipeStartRef.current = null;
        setIsDragging(true);
        pinchStartRef.current = {
          dist: getTouchDistance(event.touches),
          zoom,
        };
      }
    },
    [zoom]
  );

  const handleTouchMove = useCallback(
    (event: React.TouchEvent<HTMLDivElement>) => {
      if (event.touches.length === 2 && pinchStartRef.current && pinchStartRef.current.dist > 0) {
        const ratio = getTouchDistance(event.touches) / pinchStartRef.current.dist;
        const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinchStartRef.current.zoom * ratio));
        setZoom(next);
        if (next <= 1) {
          setPan({ x: 0, y: 0 });
        } else {
          setPan((prev) => clampPan(prev.x, prev.y, next));
        }
      }
    },
    [clampPan]
  );

  const handleTouchEnd = useCallback(() => {
    if (pinchStartRef.current) {
      pinchStartRef.current = null;
      setIsDragging(false);
    }
  }, []);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (pinchStartRef.current) return;
      if (zoom > 1) {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragStartRef.current = {
          x: event.clientX,
          y: event.clientY,
          panX: pan.x,
          panY: pan.y,
        };
        setIsDragging(true);
      } else if (hasMultiple) {
        swipeStartRef.current = { x: event.clientX, y: event.clientY };
      }
    },
    [hasMultiple, pan.x, pan.y, zoom]
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (pinchStartRef.current || !dragStartRef.current || zoom <= 1) return;
      const dx = event.clientX - dragStartRef.current.x;
      const dy = event.clientY - dragStartRef.current.y;
      setPan(clampPan(dragStartRef.current.panX + dx, dragStartRef.current.panY + dy, zoom));
    },
    [clampPan, zoom]
  );

  const handlePointerUp = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (dragStartRef.current) {
        dragStartRef.current = null;
        setIsDragging(false);
        return;
      }

      if (swipeStartRef.current && hasMultiple && zoom <= 1) {
        const dx = event.clientX - swipeStartRef.current.x;
        const dy = event.clientY - swipeStartRef.current.y;
        swipeStartRef.current = null;
        if (Math.abs(dx) >= SWIPE_THRESHOLD_PX && Math.abs(dx) > Math.abs(dy) * 1.25) {
          handleStep(dx < 0 ? 1 : -1);
        }
      }
    },
    [handleStep, hasMultiple, zoom]
  );

  if (!rendered || !artifact || typeof document === 'undefined') return null;

  const closeLabel = language === 'id' ? 'Tutup' : 'Close';
  const prevLabel = language === 'id' ? 'Sebelumnya' : 'Previous';
  const nextLabel = language === 'id' ? 'Berikutnya' : 'Next';
  const resetLabel = language === 'id' ? 'Reset' : 'Reset';
  const zoomPercent = `${Math.round(zoom * 100)}%`;

  const issuerText = artifact.issuer?.[language]?.trim();
  const yearText = artifact.date?.trim();
  const imageTransform = flipTransform
    ? flipTransform
    : `translate3d(${pan.x.toFixed(1)}px, ${pan.y.toFixed(1)}px, 0) scale(${zoom.toFixed(3)})`;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={artifact.title[language]}
      className={`specialist-theme leadership-viewer-surface fixed inset-0 z-[120] flex flex-col justify-between text-[var(--spec-text-primary)] transition-opacity duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        backdropVisible ? 'opacity-100' : 'opacity-0'
      }`}
      style={{
        paddingTop: 'calc(1rem + env(safe-area-inset-top, 0px))',
        paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'calc(1.25rem + env(safe-area-inset-left, 0px))',
        paddingRight: 'calc(1.25rem + env(safe-area-inset-right, 0px))',
      }}
    >
      {/* Top minimal chrome */}
      <div className="relative z-10 flex items-center justify-between gap-6">
        <div className="flex min-w-0 items-baseline gap-4">
          {hasMultiple ? (
            <span className="type-meta shrink-0 text-[10.5px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
              {String(safeIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
          ) : null}
          <span className="type-heading truncate text-[13.5px] font-medium tracking-[-0.015em] text-[var(--spec-text-primary)]">
            {artifact.title[language]}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-5">
          {zoom > 1.02 ? (
            <button
              type="button"
              data-sound-custom="true"
              onClick={handleResetZoom}
              className="type-control cursor-pointer text-[10.5px] font-medium tracking-[0.06em] text-[var(--spec-text-muted)] transition-colors duration-200 hover:text-[var(--spec-text-primary)] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
            >
              {resetLabel}
            </button>
          ) : null}

          <button
            type="button"
            data-sound-custom="true"
            onClick={handleCycleZoom}
            aria-label={
              language === 'id'
                ? `Ubah pembesaran (${zoomPercent})`
                : `Change zoom (${zoomPercent})`
            }
            className="type-meta cursor-pointer text-[10.5px] font-normal tracking-[0.08em] text-[var(--spec-text-secondary)] transition-colors duration-200 hover:text-[var(--spec-text-primary)] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
          >
            {zoomPercent}
          </button>

          <button
            ref={closeBtnRef}
            type="button"
            data-sound-custom="true"
            onClick={handleClose}
            className="type-control cursor-pointer text-[10.5px] font-medium tracking-[0.06em] text-[var(--spec-text-primary)] transition-opacity duration-200 hover:opacity-65 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
          >
            {closeLabel}
          </button>
        </div>
      </div>

      {/* Main crisp native high-res media inspection viewport */}
      <div
        onClick={(event) => {
          if (event.target === event.currentTarget && zoom <= 1) {
            handleClose();
          }
        }}
        onWheel={handleWheel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden py-5 sm:py-7 ${
          zoom > 1 ? (isDragging ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-zoom-out'
        }`}
        style={{ touchAction: 'none' }}
      >
        <img
          ref={imgRef}
          src={artifact.src}
          alt={artifact.alt[language]}
          width={artifact.naturalWidth}
          height={artifact.naturalHeight}
          referrerPolicy="no-referrer"
          decoding="async"
          draggable={false}
          onDoubleClick={(event) => {
            event.stopPropagation();
            handleCycleZoom();
          }}
          onClick={(event) => event.stopPropagation()}
          className={`max-h-full max-w-full bg-white object-contain select-none ${
            isDragging ? '' : 'transition-transform duration-[300ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
          }`}
          style={{
            transform: imageTransform,
            transformOrigin: 'center center',
            boxShadow: 'var(--spec-artifact-shadow)',
            cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in',
          }}
        />
      </div>

      {/* Minimal footer caption & optional multi-item navigation */}
      <div className="relative z-10 flex flex-wrap items-baseline justify-between gap-4">
        <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[12px] font-normal text-[var(--spec-text-secondary)]">
          {issuerText ? <span>{issuerText}</span> : null}
          {yearText ? <span className="type-meta text-[10.5px] tracking-[0.06em] text-[var(--spec-text-muted)]">{yearText}</span> : null}
          {artifact.naturalWidth && artifact.naturalHeight ? (
            <span className="type-meta text-[10.5px] normal-case tracking-[0.04em] text-[var(--spec-text-muted)]">
              {artifact.naturalWidth} × {artifact.naturalHeight}
            </span>
          ) : null}
        </div>

        {hasMultiple ? (
          <div className="flex items-center gap-6">
            <button
              type="button"
              data-sound-custom="true"
              onClick={() => handleStep(-1)}
              className="type-control cursor-pointer text-[10.5px] font-medium tracking-[0.06em] text-[var(--spec-text-secondary)] transition-colors duration-200 hover:text-[var(--spec-text-primary)] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
            >
              {prevLabel}
            </button>
            <button
              type="button"
              data-sound-custom="true"
              onClick={() => handleStep(1)}
              className="type-control cursor-pointer text-[10.5px] font-medium tracking-[0.06em] text-[var(--spec-text-secondary)] transition-colors duration-200 hover:text-[var(--spec-text-primary)] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
            >
              {nextLabel}
            </button>
          </div>
        ) : null}
      </div>
    </div>,
    document.body
  );
}
