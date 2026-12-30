import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipArtifact } from '../../data/leadership';
import {
  computeArcPointerTilt,
  computeSpatialArcPose,
  getSpatialArcConfig,
  resolveNearestArcIndex,
  stepArcMomentum,
} from '../../utils/leadershipSpatialArc';

interface LeadershipSpatialArcCanvasProps {
  artifacts: readonly LeadershipArtifact[];
  activeIndex: number;
  language: LanguageCode;
  activeImageRef: MutableRefObject<HTMLImageElement | null>;
  onChangeIndex: (nextIndex: number) => void;
  onInspect: (triggerEl: HTMLElement | null) => void;
}

const DRAG_ACTIVATION_PX = 8;

/**
 * Shallow Spatial Arc Gallery for /leadership.
 *
 * Models a gently curved digital exhibition wall viewed almost straight-on:
 * - Perspective: 1700px desktop / 1800px tablet / 2100px mobile portrait.
 * - Zero dome/spherical mapping and zero vertical camera elevation or orbit.
 * - Flat rectangular native HTML <img> planes preserving natural aspect ratio and clarity.
 * - Subtle pointer parallax strictly on desktop fine pointers, returning flat when idle.
 * - Smooth horizontal drag with controlled inertia & vertical-scroll safety when multiple real assets exist.
 */
export function LeadershipSpatialArcCanvas({
  artifacts,
  activeIndex,
  language,
  activeImageRef,
  onChangeIndex,
  onInspect,
}: LeadershipSpatialArcCanvasProps) {
  const { triggerInteractionSound } = useSound();
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const stageTiltRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const imgRefs = useRef<Array<HTMLImageElement | null>>([]);

  const [dims, setDims] = useState({ width: 840, viewportWidth: 1280 });
  const [reducedMotion, setReducedMotion] = useState(false);
  const [isPointerFine, setIsPointerFine] = useState(false);
  const [isDraggingUI, setIsDraggingUI] = useState(false);

  const count = artifacts.length;
  const hasMultiple = count > 1;

  const config = useMemo(
    () => getSpatialArcConfig(dims.viewportWidth, dims.width),
    [dims.viewportWidth, dims.width]
  );

  // Imperative animation state (avoids React re-renders per frame)
  const configRef = useRef(config);
  configRef.current = config;
  const reducedMotionRef = useRef(reducedMotion);
  reducedMotionRef.current = reducedMotion;
  const countRef = useRef(count);
  countRef.current = count;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const positionRef = useRef(activeIndex);
  const targetIndexRef = useRef(activeIndex);
  const velocityRef = useRef(0);
  const modeRef = useRef<'idle' | 'drag' | 'momentum' | 'snap'>('idle');
  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);

  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPos: number;
    lastX: number;
    lastTime: number;
    lockedHorizontal: boolean;
    didMove: boolean;
  } | null>(null);

  const tiltTargetRef = useRef({ rx: 0, ry: 0 });
  const tiltCurrentRef = useRef({ rx: 0, ry: 0 });
  const tiltRafRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  // Sync exposed activeImageRef whenever activeIndex changes
  useEffect(() => {
    activeImageRef.current = imgRefs.current[activeIndex] ?? null;
  }, [activeImageRef, activeIndex, artifacts.length]);

  // Measure viewport and container responsively across desktop, tablet, and mobile orientations
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const updateDims = () => {
      const containerW = viewportRef.current?.clientWidth || window.innerWidth;
      setDims({ width: containerW, viewportWidth: window.innerWidth });
    };
    updateDims();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && viewportRef.current) {
      ro = new ResizeObserver(updateDims);
      ro.observe(viewportRef.current);
    }
    window.addEventListener('resize', updateDims);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', updateDims);
    };
  }, []);

  // Track reduced motion & fine-pointer capability
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const motionQ = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerQ = window.matchMedia('(hover: hover) and (pointer: fine)');
    const sync = () => {
      setReducedMotion(motionQ.matches);
      setIsPointerFine(pointerQ.matches);
      if (motionQ.matches || !pointerQ.matches) {
        tiltTargetRef.current = { rx: 0, ry: 0 };
        tiltCurrentRef.current = { rx: 0, ry: 0 };
        if (stageTiltRef.current) {
          stageTiltRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
        }
      }
    };
    sync();
    motionQ.addEventListener('change', sync);
    pointerQ.addEventListener('change', sync);
    return () => {
      motionQ.removeEventListener('change', sync);
      pointerQ.removeEventListener('change', sync);
    };
  }, []);

  const applyPanelTransforms = useCallback((pos: number) => {
    const cfg = configRef.current;
    const total = countRef.current;
    for (let i = 0; i < total; i += 1) {
      const el = panelRefs.current[i];
      if (!el) continue;
      const pose = computeSpatialArcPose(i - pos, cfg);
      el.style.transform =
        `translate3d(${pose.xPx.toFixed(2)}px, 0px, ${pose.zPx.toFixed(2)}px) ` +
        `rotateY(${pose.rotateYDeg.toFixed(3)}deg) scale(${pose.scale.toFixed(4)})`;
      el.style.opacity = pose.opacity.toFixed(3);
      el.style.zIndex = String(pose.zIndex);
      el.dataset.focusState = pose.focusState;
    }
  }, []);

  const stopMotionLoop = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastFrameRef.current = 0;
  }, []);

  const startMotionLoop = useCallback(() => {
    if (rafRef.current !== null) return;
    lastFrameRef.current = performance.now();

    const tick = (now: number) => {
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;
      const cfg = configRef.current;
      const total = countRef.current;

      if (modeRef.current === 'momentum') {
        const next = stepArcMomentum(positionRef.current, velocityRef.current, total, dtSec, cfg);
        positionRef.current = next.position;
        velocityRef.current = next.velocity;
        applyPanelTransforms(positionRef.current);

        if (next.settled) {
          const snapped = resolveNearestArcIndex(positionRef.current, total);
          targetIndexRef.current = snapped;
          modeRef.current = 'snap';
          if (snapped !== activeIndexRef.current) {
            onChangeIndex(snapped);
          }
        }
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      if (modeRef.current === 'snap') {
        const diff = targetIndexRef.current - positionRef.current;
        if (reducedMotionRef.current || Math.abs(diff) < 0.002) {
          positionRef.current = targetIndexRef.current;
          velocityRef.current = 0;
          modeRef.current = 'idle';
          applyPanelTransforms(positionRef.current);
          stopMotionLoop();
          return;
        }
        const alpha = 1 - Math.exp(-10.5 * dtSec);
        positionRef.current += diff * alpha;
        applyPanelTransforms(positionRef.current);
        rafRef.current = window.requestAnimationFrame(tick);
        return;
      }

      stopMotionLoop();
    };

    rafRef.current = window.requestAnimationFrame(tick);
  }, [applyPanelTransforms, onChangeIndex, stopMotionLoop]);

  // Smoothly animate toward external activeIndex changes (e.g. gallery rail / keyboard / viewer)
  useEffect(() => {
    targetIndexRef.current = activeIndex;
    if (modeRef.current === 'drag') return;
    if (reducedMotion || Math.abs(activeIndex - positionRef.current) < 0.002) {
      positionRef.current = activeIndex;
      modeRef.current = 'idle';
      applyPanelTransforms(activeIndex);
      stopMotionLoop();
    } else {
      modeRef.current = 'snap';
      startMotionLoop();
    }
  }, [activeIndex, applyPanelTransforms, config, reducedMotion, startMotionLoop, stopMotionLoop]);

  // Restrained desktop-only eye-level tilt interpolation (always returns strictly flat when idle)
  const flushTilt = useCallback(() => {
    if (tiltRafRef.current !== null) return;

    const tick = () => {
      const target = tiltTargetRef.current;
      const cur = tiltCurrentRef.current;
      const dx = target.rx - cur.rx;
      const dy = target.ry - cur.ry;

      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
        cur.rx = target.rx;
        cur.ry = target.ry;
        if (stageTiltRef.current) {
          stageTiltRef.current.style.transform = `rotateX(${cur.rx.toFixed(3)}deg) rotateY(${cur.ry.toFixed(3)}deg)`;
        }
        tiltRafRef.current = null;
        return;
      }

      cur.rx += dx * 0.14;
      cur.ry += dy * 0.14;
      if (stageTiltRef.current) {
        stageTiltRef.current.style.transform = `rotateX(${cur.rx.toFixed(3)}deg) rotateY(${cur.ry.toFixed(3)}deg)`;
      }
      tiltRafRef.current = window.requestAnimationFrame(tick);
    };

    tiltRafRef.current = window.requestAnimationFrame(tick);
  }, []);

  useEffect(() => {
    return () => {
      stopMotionLoop();
      if (tiltRafRef.current !== null) {
        window.cancelAnimationFrame(tiltRafRef.current);
      }
    };
  }, [stopMotionLoop]);

  const handleStagePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      // Handle active horizontal drag when multiple real artifacts exist
      const drag = dragRef.current;
      if (drag && drag.pointerId === event.pointerId && hasMultiple) {
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!drag.lockedHorizontal && Math.hypot(dx, dy) > DRAG_ACTIVATION_PX) {
          if (Math.abs(dx) >= Math.abs(dy) * 1.15) {
            drag.lockedHorizontal = true;
            drag.didMove = true;
            suppressClickRef.current = true;
            modeRef.current = 'drag';
            setIsDraggingUI(true);
            try {
              event.currentTarget.setPointerCapture(event.pointerId);
            } catch {
              // Pointer capture may fail on synthetic events; ignore safely.
            }
            stopMotionLoop();
          } else {
            // Vertical scroll intent: release drag cleanly so page scrolling stays natural
            dragRef.current = null;
            return;
          }
        }
        if (drag.lockedHorizontal) {
          const now = performance.now();
          const dtSec = Math.max(0.008, (now - drag.lastTime) / 1000);
          const deltaIdx = -dx / Math.max(180, configRef.current.spacingPx);
          const nextPos = Math.max(-0.22, Math.min(countRef.current - 0.78, drag.startPos + deltaIdx));
          const instVel = -(event.clientX - drag.lastX) / Math.max(180, configRef.current.spacingPx) / dtSec;
          velocityRef.current = velocityRef.current * 0.45 + instVel * 0.55;
          positionRef.current = nextPos;
          drag.lastX = event.clientX;
          drag.lastTime = now;
          applyPanelTransforms(nextPos);
        }
        return;
      }

      // Gentle desktop-only pointer parallax (disabled while dragging or on touch/reduced-motion)
      if (!isPointerFine || reducedMotion || config.isMobile || event.pointerType !== 'mouse') {
        return;
      }
      const el = viewportRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const normX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const normY = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      const tilt = computeArcPointerTilt(normX, normY, config, reducedMotion);
      tiltTargetRef.current = { rx: tilt.rotateXDeg, ry: tilt.rotateYDeg };
      flushTilt();
    },
    [applyPanelTransforms, config, flushTilt, hasMultiple, isPointerFine, reducedMotion, stopMotionLoop]
  );

  const handleStagePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!hasMultiple || event.button !== 0) return;
      tiltTargetRef.current = { rx: 0, ry: 0 };
      flushTilt();
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startPos: positionRef.current,
        lastX: event.clientX,
        lastTime: performance.now(),
        lockedHorizontal: false,
        didMove: false,
      };
    },
    [flushTilt, hasMultiple]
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

    if (Math.abs(velocityRef.current) > 0.25 && !reducedMotionRef.current) {
      modeRef.current = 'momentum';
      startMotionLoop();
    } else {
      const snapped = resolveNearestArcIndex(positionRef.current, countRef.current);
      targetIndexRef.current = snapped;
      modeRef.current = 'snap';
      if (snapped !== activeIndexRef.current) {
        triggerInteractionSound(0);
        onChangeIndex(snapped);
      }
      startMotionLoop();
    }
  }, [onChangeIndex, startMotionLoop, triggerInteractionSound]);

  const handleStagePointerLeave = useCallback(() => {
    tiltTargetRef.current = { rx: 0, ry: 0 };
    flushTilt();
    endDrag();
  }, [endDrag, flushTilt]);

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!hasMultiple) return;
      let next = -1;
      if (event.key === 'ArrowRight') next = Math.min(count - 1, activeIndex + 1);
      else if (event.key === 'ArrowLeft') next = Math.max(0, activeIndex - 1);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = count - 1;

      if (next >= 0 && next !== activeIndex) {
        event.preventDefault();
        triggerInteractionSound(next > activeIndex ? 0.35 : -0.35);
        onChangeIndex(next);
      }
    },
    [activeIndex, count, hasMultiple, onChangeIndex, triggerInteractionSound]
  );

  if (!count) return null;

  const activeArtifact = artifacts[activeIndex];
  const indexLabel = hasMultiple
    ? `${String(activeIndex + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`
    : undefined;

  return (
    <div
      ref={viewportRef}
      role="region"
      aria-label={language === 'id' ? 'Galeri arsip spasial' : 'Spatial leadership archive'}
      onKeyDown={handleKeyDown}
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onPointerLeave={handleStagePointerLeave}
      className={`relative flex w-full flex-col items-center justify-center ${
        hasMultiple ? (isDraggingUI ? 'cursor-grabbing' : 'cursor-grab') : ''
      }`}
      style={{
        perspective: `${config.perspectivePx}px`,
        perspectiveOrigin: '50% 50%',
        touchAction: hasMultiple ? 'pan-y' : 'auto',
      }}
    >
      {/* Subtle static ambient tonal separation behind the exhibition wall */}
      <div
        aria-hidden="true"
        className="leadership-pedestal-tone pointer-events-none absolute -inset-x-6 -inset-y-8 sm:-inset-x-10 sm:-inset-y-10"
      />

      {/* Near-frontal eye-level spatial tilt wrapper (returns strictly to 0deg when idle) */}
      <div
        ref={stageTiltRef}
        className="relative z-10 flex w-full items-center justify-center"
        style={{ transformStyle: 'preserve-3d' }}
      >
        {!hasMultiple && activeArtifact ? (
          <button
            ref={(el) => {
              panelRefs.current[0] = el;
            }}
            type="button"
            data-focus-state="center"
            onClick={(event) => {
              triggerInteractionSound(0);
              onInspect(event.currentTarget);
            }}
            aria-label={
              language === 'id'
                ? `Periksa tampilan layar penuh untuk ${activeArtifact.title[language]}`
                : `Inspect fullscreen view of ${activeArtifact.title[language]}`
            }
            className="leadership-artifact-enter leadership-artifact-frame block w-full max-w-full cursor-zoom-in overflow-hidden bg-white focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)] lg:w-fit"
          >
            <img
              ref={(el) => {
                imgRefs.current[0] = el;
                activeImageRef.current = el;
              }}
              src={activeArtifact.src}
              alt={activeArtifact.alt[language]}
              width={activeArtifact.naturalWidth}
              height={activeArtifact.naturalHeight}
              referrerPolicy="no-referrer"
              decoding="async"
              fetchPriority="high"
              className="block h-auto w-full max-h-[66svh] max-w-full object-contain select-none lg:w-auto"
              style={{
                aspectRatio: `${activeArtifact.aspectRatio}`,
                maxWidth: activeArtifact.aspectRatio >= 1 ? 'min(100%, 840px)' : 'min(100%, 480px)',
              }}
              draggable={false}
            />
          </button>
        ) : (
          <div
            className="relative flex w-full items-center justify-center overflow-x-clip py-2"
            style={{
              minHeight: config.isMobile ? 'min(52svh, 380px)' : 'min(64svh, 540px)',
              transformStyle: 'preserve-3d',
            }}
          >
            {artifacts.map((artifact, idx) => {
              const initialPose = computeSpatialArcPose(idx - activeIndex, config);
              const isCenter = idx === activeIndex;
              return (
                <button
                  key={artifact.id}
                  ref={(el) => {
                    panelRefs.current[idx] = el;
                  }}
                  type="button"
                  data-focus-state={initialPose.focusState}
                  onClick={(event) => {
                    if (suppressClickRef.current) return;
                    if (isCenter) {
                      triggerInteractionSound(0);
                      onInspect(event.currentTarget);
                    } else {
                      triggerInteractionSound(idx > activeIndex ? 0.3 : -0.3);
                      onChangeIndex(idx);
                    }
                  }}
                  aria-current={isCenter ? 'true' : undefined}
                  aria-label={
                    isCenter
                      ? language === 'id'
                        ? `Periksa ${artifact.title[language]}`
                        : `Inspect ${artifact.title[language]}`
                      : language === 'id'
                        ? `Fokuskan ${artifact.title[language]}`
                        : `Focus ${artifact.title[language]}`
                  }
                  className={`leadership-artifact-frame absolute block w-fit max-w-full overflow-hidden bg-white focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)] ${
                    isCenter ? 'cursor-zoom-in' : 'cursor-pointer'
                  }`}
                  style={{
                    transform:
                      `translate3d(${initialPose.xPx.toFixed(2)}px, 0px, ${initialPose.zPx.toFixed(2)}px) ` +
                      `rotateY(${initialPose.rotateYDeg.toFixed(3)}deg) scale(${initialPose.scale.toFixed(4)})`,
                    opacity: initialPose.opacity,
                    zIndex: initialPose.zIndex,
                    transformOrigin: 'center center',
                    willChange: 'transform, opacity',
                  }}
                >
                  <img
                    ref={(el) => {
                      imgRefs.current[idx] = el;
                      if (idx === activeIndex) {
                        activeImageRef.current = el;
                      }
                    }}
                    src={artifact.src}
                    alt={artifact.alt[language]}
                    width={artifact.naturalWidth}
                    height={artifact.naturalHeight}
                    referrerPolicy="no-referrer"
                    decoding="async"
                    fetchPriority={isCenter ? 'high' : 'low'}
                    className="block h-auto w-auto max-h-[64svh] max-w-full object-contain select-none"
                    style={{
                      aspectRatio: `${artifact.aspectRatio}`,
                      maxWidth:
                        artifact.aspectRatio >= 1
                          ? config.isMobile
                            ? '88vw'
                            : 'min(100%, 760px)'
                          : config.isMobile
                            ? '76vw'
                            : 'min(100%, 440px)',
                    }}
                    draggable={false}
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {indexLabel ? (
        <span className="relative z-10 mt-4 self-start text-[11px] font-normal uppercase tracking-[0.14em] text-[var(--spec-text-muted)] tabular-nums">
          {indexLabel}
        </span>
      ) : null}
    </div>
  );
}
