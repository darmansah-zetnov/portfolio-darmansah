import { useEffect, useRef, useState, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import portraitDark from '../../assets/images/portrait_dark_theme_1798535209692.jpg';
import portraitLight from '../../assets/images/portrait_light_theme_1798535211730.jpg';
import type { ThemeMode } from '../../context/ThemeContext';

gsap.registerPlugin(ScrollTrigger);

interface ImmersivePortraitProps {
  theme: ThemeMode;
  scrollTriggerRef: RefObject<HTMLElement | null>;
  alt: string;
  variant?: 'hero' | 'editorial';
}

interface GlitchSlice {
  id: string;
  top: number;
  bottom: number;
  initialX: number;
  delay: number;
  duration: number;
}

/**
 * Controlled horizontal displacement strips used exclusively during the
 * one-shot Initial Reveal phase so the portrait resolves cleanly into focus.
 */
const REVEAL_SLICES: GlitchSlice[] = [
  { id: 'slice-1', top: 18, bottom: 75, initialX: -22, delay: 0.04, duration: 0.72 },
  { id: 'slice-2', top: 26, bottom: 67, initialX: 28, delay: 0.08, duration: 0.68 },
  { id: 'slice-3', top: 34, bottom: 58, initialX: -18, delay: 0.12, duration: 0.74 },
  { id: 'slice-4', top: 44, bottom: 47, initialX: 24, delay: 0.06, duration: 0.76 },
  { id: 'slice-5', top: 56, bottom: 34, initialX: -26, delay: 0.1, duration: 0.7 },
  { id: 'slice-6', top: 69, bottom: 21, initialX: 16, delay: 0.14, duration: 0.66 },
];

export function ImmersivePortrait({
  theme,
  scrollTriggerRef,
  alt,
  variant = 'hero',
}: ImmersivePortraitProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const scrollLayerRef = useRef<HTMLDivElement | null>(null);
  const tiltLayerRef = useRef<HTMLDivElement | null>(null);
  const breatheLayerRef = useRef<HTMLDivElement | null>(null);
  const revealLayerRef = useRef<HTMLDivElement | null>(null);
  const sliceRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [revealDone, setRevealDone] = useState(false);

  // Phase A (Initial Reveal) + Phase B (subtle breathing) + Phase C (Scroll Immersion)
  useEffect(() => {
    const stage = stageRef.current;
    const scrollLayer = scrollLayerRef.current;
    const breatheLayer = breatheLayerRef.current;
    const revealLayer = revealLayerRef.current;
    if (!stage || !scrollLayer || !breatheLayer) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setRevealDone(true);
      gsap.set([scrollLayer, breatheLayer, revealLayer], { clearProps: 'transform,opacity,filter' });
      return;
    }

    const ctx = gsap.context(() => {
      // Phase A: one-shot controlled focus + horizontal slice convergence
      if (revealLayer) {
        const revealTl = gsap.timeline({
          onComplete: () => {
            setRevealDone(true);
          },
        });

        revealTl.fromTo(
          revealLayer,
          { opacity: 0.65, scale: 1.03, filter: 'blur(9px)' },
          {
            opacity: 1,
            scale: 1,
            filter: 'blur(0px)',
            duration: 1.05,
            ease: 'power3.out',
            clearProps: 'filter',
          },
          0
        );

        REVEAL_SLICES.forEach((slice, idx) => {
          const el = sliceRefs.current[idx];
          if (!el) return;
          revealTl.fromTo(
            el,
            { x: slice.initialX, opacity: 0.72 },
            {
              x: 0,
              opacity: 0,
              duration: slice.duration,
              delay: slice.delay,
              ease: 'expo.out',
            },
            0
          );
        });
      }

      // Phase B: ultra-subtle ambient breathing scale (single compositor tween)
      gsap.to(breatheLayer, {
        scale: 1.014,
        duration: 4.8,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });

      // Phase C: native scroll-linked subtle perspective zoom & editorial transition
      const triggerEl = scrollTriggerRef.current;
      if (triggerEl) {
        gsap.fromTo(
          scrollLayer,
          { yPercent: 0, scale: 1, opacity: variant === 'editorial' ? 0.92 : 1 },
          {
            yPercent: variant === 'editorial' ? -3 : 7,
            scale: variant === 'editorial' ? 1.035 : 1.065,
            opacity: variant === 'editorial' ? 1 : 0.42,
            ease: 'none',
            scrollTrigger: {
              trigger: triggerEl,
              start: variant === 'editorial' ? 'top bottom' : 'top top',
              end: variant === 'editorial' ? 'bottom top' : 'bottom top',
              scrub: 0.65,
              invalidateOnRefresh: true,
            },
          }
        );
      }
    }, stage);

    return () => {
      ctx.revert();
    };
  }, [scrollTriggerRef, variant]);

  // Phase B (desktop only): damped pointer parallax & perspective tilt via gsap.quickTo
  useEffect(() => {
    const tiltLayer = tiltLayerRef.current;
    const triggerEl = scrollTriggerRef.current;
    if (!tiltLayer || !triggerEl || typeof window === 'undefined') return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isFinePointer = window.matchMedia('(pointer: fine)').matches;
    if (prefersReducedMotion || !isFinePointer) return;

    gsap.set(tiltLayer, { transformPerspective: 1100, transformOrigin: '50% 42%' });

    const xTo = gsap.quickTo(tiltLayer, 'x', { duration: 0.9, ease: 'power3.out' });
    const yTo = gsap.quickTo(tiltLayer, 'y', { duration: 0.9, ease: 'power3.out' });
    const rxTo = gsap.quickTo(tiltLayer, 'rotationX', { duration: 0.9, ease: 'power3.out' });
    const ryTo = gsap.quickTo(tiltLayer, 'rotationY', { duration: 0.9, ease: 'power3.out' });

    const handlePointerMove = (event: PointerEvent) => {
      const rect = triggerEl.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = (event.clientX - rect.left) / rect.width - 0.5;
      const ny = (event.clientY - rect.top) / rect.height - 0.5;
      const clampedX = Math.max(-0.5, Math.min(0.5, nx));
      const clampedY = Math.max(-0.5, Math.min(0.5, ny));

      xTo(clampedX * 14);
      yTo(clampedY * 10);
      ryTo(clampedX * 4.5);
      rxTo(clampedY * -3.5);
    };

    const handlePointerLeave = () => {
      xTo(0);
      yTo(0);
      rxTo(0);
      ryTo(0);
    };

    triggerEl.addEventListener('pointermove', handlePointerMove, { passive: true });
    triggerEl.addEventListener('pointerleave', handlePointerLeave);

    return () => {
      triggerEl.removeEventListener('pointermove', handlePointerMove);
      triggerEl.removeEventListener('pointerleave', handlePointerLeave);
    };
  }, [scrollTriggerRef]);

  const activeSrc = theme === 'dark' ? portraitDark : portraitLight;
  const sizingClass =
    variant === 'editorial'
      ? 'mx-auto aspect-[3/4] w-full max-w-[340px] sm:max-w-[390px] lg:mx-0 lg:max-w-[420px]'
      : 'mx-auto aspect-[3/4] w-full max-w-[340px] sm:max-w-[420px] md:max-w-[460px] lg:mx-0 lg:ml-auto lg:h-[min(82svh,760px)] lg:w-auto lg:max-w-full';

  return (
    <div ref={stageRef} className={`relative select-none overflow-hidden ${sizingClass}`}>
      <div ref={scrollLayerRef} className="relative h-full w-full will-change-transform">
        <div ref={tiltLayerRef} className="relative h-full w-full will-change-transform">
          <div ref={breatheLayerRef} className="relative h-full w-full will-change-transform">
            <div ref={revealLayerRef} className="relative h-full w-full">
              {/* Light theme portrait (original cool-white studio background, black hoodie) */}
              <img
                src={portraitLight}
                alt={theme === 'light' ? alt : ''}
                aria-hidden={theme !== 'light'}
                draggable={false}
                decoding="async"
                fetchPriority="high"
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  theme === 'light' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* Dark theme portrait (OLED black background, white hoodie) */}
              <img
                src={portraitDark}
                alt={theme === 'dark' ? alt : ''}
                aria-hidden={theme !== 'dark'}
                draggable={false}
                decoding="async"
                fetchPriority="high"
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-top transition-opacity duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  theme === 'dark' ? 'opacity-100' : 'opacity-0'
                }`}
              />

              {/* One-shot horizontal slice convergence overlay (unmounts after reveal) */}
              {!revealDone && (
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                  {REVEAL_SLICES.map((slice, idx) => (
                    <div
                      key={slice.id}
                      ref={(el) => {
                        sliceRefs.current[idx] = el;
                      }}
                      className="absolute inset-0 will-change-transform"
                      style={{
                        clipPath: `inset(${slice.top}% 0% ${slice.bottom}% 0%)`,
                      }}
                    >
                      <img
                        src={activeSrc}
                        alt=""
                        draggable={false}
                        className={`h-full w-full object-cover object-top ${
                          theme === 'dark'
                            ? 'brightness-[1.06] contrast-[1.08] drop-shadow-[3px_0_0_rgba(242,242,242,0.22)]'
                            : 'brightness-[0.98] contrast-[1.04]'
                        }`}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Seamless edge dissolve synced via opacity crossfade so zero card seam appears in either theme */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          theme === 'dark' ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-[14%] bg-gradient-to-b from-[#000000] to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[20%] bg-gradient-to-t from-[#000000] to-transparent" />
        <div className="absolute inset-y-0 left-0 w-[12%] bg-gradient-to-r from-[#000000] to-transparent" />
        <div className="absolute inset-y-0 right-0 w-[12%] bg-gradient-to-l from-[#000000] to-transparent" />
      </div>
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          theme === 'light' ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-[14%] bg-gradient-to-b from-[#BFBFBF] to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-[20%] bg-gradient-to-t from-[#BFBFBF] to-transparent" />
        <div className="absolute inset-y-0 left-0 w-[12%] bg-gradient-to-r from-[#BFBFBF] to-transparent" />
        <div className="absolute inset-y-0 right-0 w-[12%] bg-gradient-to-l from-[#BFBFBF] to-transparent" />
      </div>
    </div>
  );
}
