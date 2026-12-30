import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import {
  SPATIAL_ARCHIVE_THRESHOLD,
  type LeadershipArtifact,
} from '../../data/leadership';
import {
  computeMosaicTilePose,
  computeSpatialMosaicLayout,
} from '../../utils/leadershipMosaic';
import { getSpatialArcConfig } from '../../utils/leadershipSpatialArc';

interface LeadershipSpatialMosaicProps {
  artifacts: readonly LeadershipArtifact[];
  activeIndex: number;
  language: LanguageCode;
  activeImageRef: MutableRefObject<HTMLImageElement | null>;
  threshold?: number;
  onChangeIndex: (nextIndex: number) => void;
  onInspect: (triggerEl: HTMLElement | null) => void;
}

const DRAG_ACTIVATION_PX = 8;

/**
 * State B — Adaptive Spatial Mosaic Archive for /leadership.
 * Automatically activates when `artifacts.length >= threshold` (default 4).
 * Never renders placeholder tiles or duplicated assets when fewer real items exist.
 */
export function LeadershipSpatialMosaic({
  artifacts,
  activeIndex,
  language,
  activeImageRef,
  threshold = SPATIAL_ARCHIVE_THRESHOLD,
  onChangeIndex,
  onInspect,
}: LeadershipSpatialMosaicProps) {
  const { triggerViewerSound, triggerStepSound } = useSound();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const tileRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const imgRefs = useRef<Array<HTMLImageElement | null>>([]);

  const [dims, setDims] = useState({ width: 1120, viewportWidth: 1280 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isDraggingUI, setIsDraggingUI] = useState(false);

  const layout = useMemo(
    () => computeSpatialMosaicLayout(artifacts, dims.viewportWidth, threshold),
    [artifacts, dims.viewportWidth, threshold]
  );

  const arcConfig = useMemo(
    () => getSpatialArcConfig(dims.viewportWidth, dims.width),
    [dims.viewportWidth, dims.width]
  );

  const scrollXRef = useRef(0);
  const targetScrollXRef = useRef(0);
  const velocityXRef = useRef(0);
  const modeRef = useRef<'idle' | 'drag' | 'momentum' | 'snap'>('idle');
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef(0);
  const suppressClickRef = useRef(false);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startScrollX: number;
    lastX: number;
    lastTime: number;
    lockedHorizontal: boolean;
  } | null>(null);

  const dimsRef = useRef(dims);
  dimsRef.current = dims;
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  const maxScrollX = Math.max(0, layout.totalWidthPx - dims.width);

  // Responsive container measurement
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const measure = () => {
      const width = viewportRef.current?.clientWidth || window.innerWidth;
      setDims({ width, viewportWidth: window.innerWidth });
    };
    measure();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && viewportRef.current) {
      ro = new ResizeObserver(measure);
      ro.observe(viewportRef.current);
    }
    window.addEventListener('resize', measure);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(q.matches);
    sync();
    q.addEventListener('change', sync);
    return () => q.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    activeImageRef.current = imgRefs.current[activeIndex] ?? null;
  }, [activeImageRef, activeIndex, artifacts.length]);

  const applyFrame = useCallback((scrollX: number) => {
    const track = trackRef.current;
    if (track) {
      track.style.transform = `translate3d(${(-scrollX).toFixed(2)}px, 0px, 0px)`;
    }
    const { width, viewportWidth } = dimsRef.current;
    const centerX = scrollX + width / 2;
    for (const tile of layoutRef.current.tiles) {
      const el = tileRefs.current[tile.index];
      if (!el) continue;
      const pose = computeMosaicTilePose(tile, centerX, viewportWidth, width);
      el.style.transform =
        `translate3d(0px, 0px, ${pose.zPx.toFixed(2)}px) ` +
        `rotateY(${pose.rotateYDeg.toFixed(3)}deg) scale(${pose.scale.toFixed(4)})`;
      el.style.opacity = pose.opacity.toFixed(3);
      el.style.zIndex = String(pose.zIndex);
    }
  }, []);

  const stopLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastTimeRef.current = 0;
  }, []);

  const startLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimeRef.current) / 1000));
      lastTimeRef.current = now;
      const maxX = Math.max(0, layoutRef.current.totalWidthPx - dimsRef.current.width);

      if (modeRef.current === 'momentum') {
        const nextX = Math.max(0, Math.min(maxX, scrollXRef.current + velocityXRef.current * dt));
        const atEdge = nextX === 0 || nextX === maxX;
        const decay = Math.pow(0.9, dt * 60);
        scrollXRef.current = nextX;
        velocityXRef.current = atEdge ? 0 : velocityXRef.current * decay;
        applyFrame(nextX);

        if (Math.abs(velocityXRef.current) < 18) {
          velocityXRef.current = 0;
          modeRef.current = 'idle';
          stopLoop();
          return;
        }
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      if (modeRef.current === 'snap') {
        const diff = targetScrollXRef.current - scrollXRef.current;
        if (Math.abs(diff) < 0.75) {
          scrollXRef.current = targetScrollXRef.current;
          modeRef.current = 'idle';
          applyFrame(scrollXRef.current);
          stopLoop();
          return;
        }
        const alpha = 1 - Math.exp(-9.5 * dt);
        scrollXRef.current += diff * alpha;
        applyFrame(scrollXRef.current);
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      stopLoop();
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyFrame, stopLoop]);

  // Center the active artifact smoothly whenever selection changes externally or via click
  useEffect(() => {
    if (!layout.tiles.length) return;
    const tile = layout.tiles.find((t) => t.index === activeIndex);
    if (!tile) return;
    const desired = Math.max(0, Math.min(maxScrollX, tile.centerXPx - dims.width / 2));
    targetScrollXRef.current = desired;

    if (modeRef.current === 'drag') return;
    if (reducedMotion || Math.abs(desired - scrollXRef.current) < 1) {
      scrollXRef.current = desired;
      applyFrame(desired);
      stopLoop();
    } else {
      modeRef.current = 'snap';
      startLoop();
    }
  }, [activeIndex, applyFrame, dims.width, layout.tiles, maxScrollX, reducedMotion, startLoop, stopLoop]);

  useEffect(() => stopLoop, [stopLoop]);

  const handlePointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || maxScrollX <= 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startScrollX: scrollXRef.current,
      lastX: event.clientX,
      lastTime: performance.now(),
      lockedHorizontal: false,
    };
  }, [maxScrollX]);

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;

      if (!drag.lockedHorizontal && Math.hypot(dx, dy) > DRAG_ACTIVATION_PX) {
        if (Math.abs(dx) >= Math.abs(dy) * 1.15) {
          drag.lockedHorizontal = true;
          suppressClickRef.current = true;
          modeRef.current = 'drag';
          setIsDraggingUI(true);
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Ignore synthetic capture failures safely.
          }
          stopLoop();
        } else {
          dragRef.current = null;
          return;
        }
      }

      if (drag.lockedHorizontal) {
        const now = performance.now();
        const dt = Math.max(0.008, (now - drag.lastTime) / 1000);
        const clamped = Math.max(0, Math.min(maxScrollX, drag.startScrollX - dx));
        const instVel = -(event.clientX - drag.lastX) / dt;
        velocityXRef.current = Math.max(-1800, Math.min(1800, velocityXRef.current * 0.4 + instVel * 0.6));
        scrollXRef.current = clamped;
        drag.lastX = event.clientX;
        drag.lastTime = now;
        applyFrame(clamped);
      }
    },
    [applyFrame, maxScrollX, stopLoop]
  );

  const endDrag = useCallback(() => {
    const drag = dragRef.current;
    if (!drag) return;
    const moved = drag.lockedHorizontal;
    dragRef.current = null;
    setIsDraggingUI(false);

    if (!moved) {
      suppressClickRef.current = false;
      return;
    }

    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);

    if (!reducedMotion && Math.abs(velocityXRef.current) > 60) {
      modeRef.current = 'momentum';
      startLoop();
    } else {
      modeRef.current = 'idle';
    }
  }, [reducedMotion, startLoop]);

  const handleWheel = useCallback(
    (event: React.WheelEvent<HTMLDivElement>) => {
      if (maxScrollX <= 0) return;
      // Only translate clear horizontal intent or shift-wheel so vertical page scroll stays smooth
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.shiftKey ? event.deltaY : 0;
      if (!delta) return;
      event.preventDefault();
      stopLoop();
      const next = Math.max(0, Math.min(maxScrollX, scrollXRef.current + delta));
      scrollXRef.current = next;
      applyFrame(next);
    },
    [applyFrame, maxScrollX, stopLoop]
  );

  if (!layout.tiles.length) return null;

  const dragHint = language === 'id' ? 'Geser untuk menjelajah' : 'Drag to explore';
  const indexReadout = `${String(activeIndex + 1).padStart(2, '0')} / ${String(artifacts.length).padStart(2, '0')}`;

  return (
    <div className="flex flex-col gap-5">
      <div
        ref={viewportRef}
        role="region"
        aria-label={language === 'id' ? 'Dinding arsip spasial' : 'Spatial leadership archive wall'}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onPointerLeave={endDrag}
        onWheel={handleWheel}
        className={`relative w-full overflow-x-clip py-2 ${
          maxScrollX > 0 ? (isDraggingUI ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        style={{
          perspective: `${arcConfig.perspectivePx}px`,
          perspectiveOrigin: '50% 50%',
          touchAction: 'pan-y',
        }}
      >
        <div
          ref={trackRef}
          className="relative will-change-transform"
          style={{
            width: `${layout.totalWidthPx}px`,
            height: `${layout.totalHeightPx}px`,
            transformStyle: 'preserve-3d',
          }}
        >
          {layout.tiles.map((tile) => {
            const artifact = artifacts[tile.index];
            if (!artifact) return null;
            const isSelected = tile.index === activeIndex;
            return (
              <button
                key={artifact.id}
                ref={(el) => {
                  tileRefs.current[tile.index] = el;
                }}
                type="button"
                data-sound-custom="true"
                aria-current={isSelected ? 'true' : undefined}
                aria-label={
                  isSelected
                    ? language === 'id'
                      ? `Periksa ${artifact.title[language]}`
                      : `Inspect ${artifact.title[language]}`
                    : language === 'id'
                      ? `Pilih ${artifact.title[language]}`
                      : `Select ${artifact.title[language]}`
                }
                onClick={(event) => {
                  if (suppressClickRef.current) return;
                  if (isSelected) {
                    triggerViewerSound(true, 0);
                    onInspect(event.currentTarget);
                  } else {
                    triggerStepSound(
                      tile.index > activeIndex ? 1 : -1,
                      tile.index > activeIndex ? 0.3 : -0.3
                    );
                    onChangeIndex(tile.index);
                  }
                }}
                className={`absolute overflow-hidden border bg-white transition-[border-color] duration-300 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-3 focus-visible:outline-[var(--spec-focus)] ${
                  isSelected
                    ? 'border-[var(--spec-text-primary)] cursor-zoom-in'
                    : 'border-[var(--spec-border-subtle)] cursor-pointer hover:border-[var(--spec-border)]'
                }`}
                style={{
                  left: `${tile.xPx}px`,
                  top: `${tile.yPx}px`,
                  width: `${tile.widthPx}px`,
                  height: `${tile.heightPx}px`,
                  transformOrigin: 'center center',
                  boxShadow: 'var(--spec-artifact-shadow)',
                  willChange: 'transform, opacity',
                }}
              >
                <img
                  ref={(el) => {
                    imgRefs.current[tile.index] = el;
                    if (isSelected) {
                      activeImageRef.current = el;
                    }
                  }}
                  src={artifact.src}
                  alt={artifact.alt[language]}
                  width={artifact.naturalWidth}
                  height={artifact.naturalHeight}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  draggable={false}
                  className="block h-full w-full object-contain select-none"
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 text-[10.5px] font-normal uppercase tracking-[0.14em] text-[var(--spec-text-muted)]">
        <span className="tabular-nums">{indexReadout}</span>
        {maxScrollX > 0 ? <span>{dragHint}</span> : null}
      </div>
    </div>
  );
}
