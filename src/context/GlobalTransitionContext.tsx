import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useSound } from './SoundContext';
import { useTheme } from './ThemeContext';
import {
  RADIAL_COVER_DURATION_MS,
  RADIAL_REDUCED_DURATION_MS,
  RADIAL_REVEAL_DURATION_MS,
  type RadialRevealGeometry,
} from '../utils/navigation';
import { acquireScrollLock, releaseScrollLock } from '../utils/scrollLock';
import { subscribePageLifecycle } from '../utils/pageLifecycle';
import {
  buildHomeReturnState,
  canStartTransition,
  computeSafeOriginGeometry,
  isInternalRouteHref,
  isPlainLeftClick,
  normalizeRoutePath,
  resolveTransitionOverlaySurface,
  shouldInterceptBrowserPop,
  transitionPhaseNext,
  type RectLike,
  type TransitionPhase,
  type TransitionSource,
} from '../utils/globalTransition';

export interface NavigateWithTransitionOptions {
  originEl?: Element | null;
  originRect?: RectLike | null;
  state?: unknown;
  replace?: boolean;
  source?: TransitionSource;
  fromMenu?: boolean;
  /** If true, bypass auto-building return-home specialist context state. */
  preserveExplicitState?: boolean;
  /** Optional explicit destination theme when transitioning concurrently with a theme change. */
  targetTheme?: 'dark' | 'light';
}

interface GlobalTransitionContextValue {
  phase: TransitionPhase;
  isTransitioning: boolean;
  navigateWithTransition: (to: string, options?: NavigateWithTransitionOptions) => void;
  createLinkClickHandler: (
    to: string,
    options?: Omit<NavigateWithTransitionOptions, 'originEl' | 'originRect'> & {
      onBeforeNavigate?: (event: MouseEvent<HTMLAnchorElement>) => boolean | void;
    }
  ) => (event: MouseEvent<HTMLAnchorElement>) => void;
  markDestinationReady: (pathname?: string) => void;
  registerMenuCloser: (closer: (() => void) | null) => void;
  resetTransition: () => void;
}

const GlobalTransitionContext = createContext<GlobalTransitionContextValue | null>(null);

function supportsRadialClipPath(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return true;
  return CSS.supports('clip-path', 'circle(0px at 0px 0px)');
}

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

const DESTINATION_READY_TIMEOUT_MS = 950;
const WATCHDOG_TIMEOUT_MS = 3600;

export function GlobalTransitionProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const { theme } = useTheme();
  const { triggerNavigationSound, setSceneState } = useSound();

  const hasRadialClipSupport = useRef<boolean>(supportsRadialClipPath()).current;

  const [phase, setPhase] = useState<TransitionPhase>('idle');
  const [expanded, setExpanded] = useState(false);
  const [surfaceSnapshot, setSurfaceSnapshot] = useState<string | null>(null);
  const [geometry, setGeometry] = useState<RadialRevealGeometry>({
    originX: 720,
    originY: 450,
    radius: 1700,
  });
  const [targetPath, setTargetPath] = useState<string>('');
  const [source, setSource] = useState<TransitionSource>('control');
  const [useReduced, setUseReduced] = useState(false);

  const phaseRef = useRef<TransitionPhase>('idle');
  const targetPathRef = useRef<string | null>(null);
  const pendingStateRef = useRef<unknown>(undefined);
  const pendingReplaceRef = useRef<boolean>(false);
  const pendingFromMenuRef = useRef<boolean>(false);
  const locationPathRef = useRef<string>(normalizeRoutePath(location.pathname));
  const menuCloserRef = useRef<(() => void) | null>(null);
  const scrollLockedByTransitionRef = useRef(false);
  const lastProgrammaticPathRef = useRef<string | null>(null);
  const themeRef = useRef<'dark' | 'light'>(theme);
  const surfaceSnapshotRef = useRef<string | null>(null);

  const coverTimerRef = useRef<number | null>(null);
  const readyTimeoutRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  const completeTimerRef = useRef<number | null>(null);
  const watchdogTimerRef = useRef<number | null>(null);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);

  locationPathRef.current = normalizeRoutePath(location.pathname);
  themeRef.current = theme;

  const clearAllTimers = useCallback(() => {
    if (coverTimerRef.current !== null) {
      window.clearTimeout(coverTimerRef.current);
      coverTimerRef.current = null;
    }
    if (readyTimeoutRef.current !== null) {
      window.clearTimeout(readyTimeoutRef.current);
      readyTimeoutRef.current = null;
    }
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (completeTimerRef.current !== null) {
      window.clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    if (watchdogTimerRef.current !== null) {
      window.clearTimeout(watchdogTimerRef.current);
      watchdogTimerRef.current = null;
    }
    if (raf1Ref.current !== null) {
      window.cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      window.cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
  }, []);

  const setScrollLock = useCallback((locked: boolean) => {
    if (locked) {
      scrollLockedByTransitionRef.current = true;
      acquireScrollLock('transition');
    } else if (scrollLockedByTransitionRef.current) {
      scrollLockedByTransitionRef.current = false;
      releaseScrollLock('transition');
    }
  }, []);

  const commitPhase = useCallback((next: TransitionPhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const resetTransition = useCallback(() => {
    clearAllTimers();
    targetPathRef.current = null;
    pendingStateRef.current = undefined;
    pendingReplaceRef.current = false;
    pendingFromMenuRef.current = false;
    setExpanded(false);
    setTargetPath('');
    surfaceSnapshotRef.current = null;
    setSurfaceSnapshot(null);
    setScrollLock(false);
    commitPhase('idle');
  }, [clearAllTimers, commitPhase, setScrollLock]);

  const startRevealPhase = useCallback(() => {
    if (
      phaseRef.current !== 'navigating' &&
      phaseRef.current !== 'destination-ready'
    ) {
      return;
    }

    if (readyTimeoutRef.current !== null) {
      window.clearTimeout(readyTimeoutRef.current);
      readyTimeoutRef.current = null;
    }

    commitPhase(transitionPhaseNext(phaseRef.current, 'DESTINATION_READY'));
    if (phaseRef.current === 'destination-ready') {
      commitPhase(transitionPhaseNext(phaseRef.current, 'DESTINATION_READY'));
    }

    const reduced = prefersReducedMotionNow();
    setUseReduced(reduced);

    // Double-rAF guarantees the destination page paints at least one settled frame behind the veil before revealing
    raf1Ref.current = window.requestAnimationFrame(() => {
      raf1Ref.current = null;
      raf2Ref.current = window.requestAnimationFrame(() => {
        raf2Ref.current = null;
        if (phaseRef.current !== 'revealing') return;
        setExpanded(false);

        const revealMs = reduced || !hasRadialClipSupport
          ? RADIAL_REDUCED_DURATION_MS
          : RADIAL_REVEAL_DURATION_MS;

        revealTimerRef.current = window.setTimeout(() => {
          revealTimerRef.current = null;
          if (phaseRef.current !== 'revealing') return;
          commitPhase(transitionPhaseNext(phaseRef.current, 'REVEAL_COMPLETE'));
          setScrollLock(false);
          targetPathRef.current = null;
          pendingStateRef.current = undefined;
          pendingReplaceRef.current = false;
          pendingFromMenuRef.current = false;
          lastProgrammaticPathRef.current = null;

          // Transition cleanly back to idle on the next tick
          completeTimerRef.current = window.setTimeout(() => {
            completeTimerRef.current = null;
            if (phaseRef.current === 'completed') {
              commitPhase('idle');
              setTargetPath('');
              surfaceSnapshotRef.current = null;
              setSurfaceSnapshot(null);
            }
          }, 32);
        }, revealMs + 24);
      });
    });
  }, [commitPhase, hasRadialClipSupport, setScrollLock]);

  const markDestinationReady = useCallback(
    (readyPathname?: string) => {
      const currentPhase = phaseRef.current;
      if (currentPhase !== 'navigating') return;
      const expectedTarget = targetPathRef.current;
      if (!expectedTarget) return;
      const normalizedReady = readyPathname
        ? normalizeRoutePath(readyPathname)
        : locationPathRef.current;
      if (normalizedReady !== expectedTarget) return;
      startRevealPhase();
    },
    [startRevealPhase]
  );

  const registerMenuCloser = useCallback((closer: (() => void) | null) => {
    menuCloserRef.current = closer;
  }, []);

  const executeRouteSwap = useCallback(() => {
    const dest = targetPathRef.current;
    if (!dest) {
      resetTransition();
      return;
    }

    try {
      commitPhase(transitionPhaseNext(phaseRef.current, 'COVER_COMPLETE'));
      // If triggered from the open full-screen menu, silently close the menu while covered
      if (pendingFromMenuRef.current) {
        pendingFromMenuRef.current = false;
        menuCloserRef.current?.();
      }
      lastProgrammaticPathRef.current = dest;
      navigate(dest, {
        replace: pendingReplaceRef.current,
        state: pendingStateRef.current,
      });

      // Fallback readiness guarantee in case a destination route fails to signal promptly
      readyTimeoutRef.current = window.setTimeout(() => {
        readyTimeoutRef.current = null;
        if (phaseRef.current === 'navigating') {
          startRevealPhase();
        }
      }, DESTINATION_READY_TIMEOUT_MS);
    } catch {
      commitPhase('error');
      window.setTimeout(resetTransition, 120);
    }
  }, [commitPhase, navigate, resetTransition, startRevealPhase]);

  const navigateWithTransition = useCallback(
    (to: string, options?: NavigateWithTransitionOptions) => {
      if (!isInternalRouteHref(to)) {
        if (typeof window !== 'undefined' && to.trim()) {
          window.location.assign(to);
        }
        return;
      }

      const normalizedTo = normalizeRoutePath(to);
      const currentPath = locationPathRef.current;

      // Same-route click closes the menu cleanly instead of running a redundant page wipe
      if (normalizedTo === currentPath && !options?.state) {
        if (options?.fromMenu) {
          menuCloserRef.current?.();
        }
        return;
      }

      // Block rapid duplicate navigation clicks during an active radial transition
      if (!canStartTransition(phaseRef.current)) {
        return;
      }

      clearAllTimers();

      const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
      const rect = options?.originRect ?? options?.originEl?.getBoundingClientRect() ?? null;
      const geo = computeSafeOriginGeometry(rect, vw, vh);
      const reduced = prefersReducedMotionNow();
      const fromMenu = Boolean(options?.fromMenu);

      // Compute normalized stereo pan from the transition origin so the portal glide follows the click
      if (!fromMenu) {
        const originPan = Math.max(-1, Math.min(1, (geo.originX / Math.max(1, vw)) * 2 - 1));
        triggerNavigationSound(originPan);
      }

      // Compute context-aware return-home payload when returning to "/" from any specialist route
      const computedState =
        options?.preserveExplicitState || options?.state !== undefined
          ? options.state
          : normalizedTo === '/'
            ? buildHomeReturnState(currentPath)
            : undefined;

      targetPathRef.current = normalizedTo;
      pendingStateRef.current = computedState;
      pendingReplaceRef.current = Boolean(options?.replace);
      pendingFromMenuRef.current = fromMenu;

      const resolvedTargetTheme = options?.targetTheme ?? themeRef.current;
      const resolvedSurface = resolveTransitionOverlaySurface({
        fromPath: currentPath,
        toPath: normalizedTo,
        theme: resolvedTargetTheme,
      });
      surfaceSnapshotRef.current = resolvedSurface;
      setSurfaceSnapshot(resolvedSurface);
      setGeometry(geo);
      setTargetPath(normalizedTo);
      setSource(options?.source ?? (fromMenu ? 'menu' : 'control'));
      setUseReduced(reduced);
      setScrollLock(true);
      commitPhase(transitionPhaseNext(phaseRef.current, 'START'));

      // Absolute watchdog ensures the site can NEVER stay locked on an unexpected error
      watchdogTimerRef.current = window.setTimeout(() => {
        watchdogTimerRef.current = null;
        if (phaseRef.current !== 'idle') {
          resetTransition();
        }
      }, WATCHDOG_TIMEOUT_MS);

      if (fromMenu || reduced || !hasRadialClipSupport) {
        // When navigating from the already-opaque full-screen menu overlay, cover immediately
        // with zero flash, then silently close the menu underneath and swap routes.
        setExpanded(true);
        const holdMs = fromMenu ? 36 : RADIAL_REDUCED_DURATION_MS;
        coverTimerRef.current = window.setTimeout(() => {
          coverTimerRef.current = null;
          executeRouteSwap();
        }, holdMs);
        return;
      }

      // Double-rAF guarantees browser paints circle(0px at x y) before expanding outward
      setExpanded(false);
      raf1Ref.current = window.requestAnimationFrame(() => {
        raf1Ref.current = null;
        raf2Ref.current = window.requestAnimationFrame(() => {
          raf2Ref.current = null;
          if (phaseRef.current !== 'covering') return;
          setExpanded(true);
        });
      });

      coverTimerRef.current = window.setTimeout(() => {
        coverTimerRef.current = null;
        if (phaseRef.current !== 'covering') return;
        executeRouteSwap();
      }, RADIAL_COVER_DURATION_MS + 20);
    },
    [
      clearAllTimers,
      commitPhase,
      executeRouteSwap,
      hasRadialClipSupport,
      resetTransition,
      setScrollLock,
      triggerNavigationSound,
    ]
  );

  const createLinkClickHandler = useCallback(
    (
      to: string,
      options?: Omit<NavigateWithTransitionOptions, 'originEl' | 'originRect'> & {
        onBeforeNavigate?: (event: MouseEvent<HTMLAnchorElement>) => boolean | void;
      }
    ) =>
      (event: MouseEvent<HTMLAnchorElement>) => {
        if (!isPlainLeftClick(event)) return;
        if (options?.onBeforeNavigate?.(event) === false) return;
        if (!isInternalRouteHref(to)) return;
        event.preventDefault();
        navigateWithTransition(to, {
          ...options,
          originEl: event.currentTarget,
        });
      },
    [navigateWithTransition]
  );

  // Handle browser Back/Forward (POP) safely without duplicate transitions or stuck overlays
  useEffect(() => {
    const normalized = normalizeRoutePath(location.pathname);
    if (
      shouldInterceptBrowserPop({
        navigationType,
        activeTransitionTarget: targetPathRef.current,
        pathname: normalized,
      })
    ) {
      if (phaseRef.current !== 'idle') {
        resetTransition();
      } else {
        setScrollLock(false);
      }
      menuCloserRef.current?.();
      lastProgrammaticPathRef.current = null;
      return;
    }

    if (
      lastProgrammaticPathRef.current === normalized &&
      phaseRef.current === 'navigating'
    ) {
      commitPhase(transitionPhaseNext(phaseRef.current, 'ROUTE_COMMITTED'));
    }
  }, [commitPhase, location.pathname, navigationType, resetTransition, setScrollLock]);

  // Recover from stalled route transition overlay or scroll lock after background/bfcache restore
  useEffect(() => {
    return subscribePageLifecycle({
      onResume: ({ persisted }) => {
        if (persisted || phaseRef.current !== 'idle') {
          if (phaseRef.current !== 'idle') {
            resetTransition();
          } else {
            setScrollLock(false);
          }
        }
      },
    });
  }, [resetTransition, setScrollLock]);

  // Safety fallback cleanup on unmount
  useEffect(() => {
    return () => {
      clearAllTimers();
      if (scrollLockedByTransitionRef.current) {
        scrollLockedByTransitionRef.current = false;
        releaseScrollLock('transition');
      }
    };
  }, [clearAllTimers]);

  const contextValue = useMemo<GlobalTransitionContextValue>(
    () => ({
      phase,
      isTransitioning: phase !== 'idle' && phase !== 'completed' && phase !== 'error',
      navigateWithTransition,
      createLinkClickHandler,
      markDestinationReady,
      registerMenuCloser,
      resetTransition,
    }),
    [
      createLinkClickHandler,
      markDestinationReady,
      navigateWithTransition,
      phase,
      registerMenuCloser,
      resetTransition,
    ]
  );

  const isOverlayActive =
    phase === 'covering' ||
    phase === 'navigating' ||
    phase === 'destination-ready' ||
    phase === 'revealing';

  const transitionStage =
    phase === 'covering' || phase === 'navigating'
      ? 'covering'
      : phase === 'destination-ready' || phase === 'revealing'
        ? 'revealing'
        : 'idle';

  useEffect(() => {
    setSceneState({ transitioning: isOverlayActive, transitionStage });
  }, [isOverlayActive, transitionStage, setSceneState]);

  useEffect(() => {
    return () => {
      setSceneState({ transitioning: false, transitionStage: 'idle' });
    };
  }, [setSceneState]);

  const clipTransition = useMemo(() => {
    if (useReduced || !hasRadialClipSupport) {
      return `opacity ${RADIAL_REDUCED_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    }
    if (phase === 'covering' && !expanded) {
      return 'none';
    }
    if (phase === 'covering') {
      return `clip-path ${RADIAL_COVER_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
    }
    if (phase === 'revealing') {
      return `clip-path ${RADIAL_REVEAL_DURATION_MS}ms cubic-bezier(0.65, 0, 0.35, 1)`;
    }
    return 'none';
  }, [expanded, hasRadialClipSupport, phase, useReduced]);

  const overlayStyle: CSSProperties & { '--transition-surface'?: string } = {
    backgroundColor: 'var(--transition-surface)',
    clipPath:
      hasRadialClipSupport && !useReduced
        ? `circle(${expanded ? geometry.radius : 0}px at ${geometry.originX}px ${geometry.originY}px)`
        : undefined,
    opacity:
      !hasRadialClipSupport || useReduced ? (expanded ? 1 : 0) : isOverlayActive ? 1 : 0,
    transition: clipTransition,
    willChange: phase === 'covering' || phase === 'revealing' ? 'clip-path' : 'auto',
  };
  if (surfaceSnapshot !== null) {
    overlayStyle['--transition-surface'] = surfaceSnapshot;
  }

  return (
    <GlobalTransitionContext.Provider value={contextValue}>
      {children}
      <div
        id="global-radial-transition-overlay"
        aria-hidden="true"
        data-transition-phase={phase}
        data-transition-origin={`${geometry.originX},${geometry.originY}`}
        data-transition-radius={geometry.radius}
        data-transition-target={targetPath}
        data-transition-expanded={expanded ? 'true' : 'false'}
        data-transition-source={source}
        data-transition-surface={surfaceSnapshot ?? ''}
        style={overlayStyle}
        className={`fixed inset-0 z-[60] ${
          isOverlayActive ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
      />
    </GlobalTransitionContext.Provider>
  );
}

export function useGlobalTransition(): GlobalTransitionContextValue {
  const ctx = useContext(GlobalTransitionContext);
  if (!ctx) {
    throw new Error('useGlobalTransition must be used inside GlobalTransitionProvider');
  }
  return ctx;
}
