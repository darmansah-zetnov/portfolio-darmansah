import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AmbientComposition } from '../audio/AmbientComposition';
import { AudioEngine } from '../audio/AudioEngine';
import { SoundInteractionManager } from '../audio/SoundInteractionManager';

interface SoundContextValue {
  soundEnabled: boolean;
  toggleSound: () => void;
  setInteractionVelocity: (velocityNorm: number) => void;
  triggerCardClick: (targetIndex?: number, direction?: number) => void;
  triggerInteractionSound: (pointerXNorm?: number) => void;
  triggerMenuSound: (opening: boolean) => void;
  triggerLightsSound: (lightsOn: boolean) => void;
  triggerLanguageSound: (isIndonesian: boolean) => void;
  triggerNavigationSound: (pointerXNorm?: number) => void;
  triggerPanelSound: (expanded: boolean, pointerXNorm?: number) => void;
  triggerViewerSound: (opening: boolean, pointerXNorm?: number) => void;
  triggerZoomSound: (zoomLevel: number) => void;
  triggerStepSound: (direction?: number, pointerXNorm?: number) => void;
  notifyRouteChange: (pathname: string) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

interface SoundRuntime {
  engine: AudioEngine;
  composition: AmbientComposition;
  interactions: SoundInteractionManager;
}

export function SoundProvider({ children }: { children: ReactNode }) {
  // Always start SOUND OFF on initial load (zero autoplay)
  const [soundEnabled, setSoundEnabled] = useState(false);
  const runtimeRef = useRef<SoundRuntime | null>(null);
  const lastPathnameRef = useRef<string | null>(null);

  const getRuntime = useCallback((): SoundRuntime => {
    if (!runtimeRef.current) {
      const engine = new AudioEngine();
      const composition = new AmbientComposition(engine);
      const interactions = new SoundInteractionManager(engine, composition);
      runtimeRef.current = { engine, composition, interactions };
    }
    return runtimeRef.current;
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      const runtime = getRuntime();
      if (next) {
        // Initialize Web Audio graph synchronously inside the explicit user gesture
        const ctx = runtime.engine.ensureInitialized();
        if (!ctx) {
          return false;
        }
        runtime.composition.build();
        runtime.interactions.attach();
        runtime.interactions.resetScrollState();
        void runtime.engine.setEnabled(true).then((active) => {
          if (active) {
            runtime.composition.triggerSoundToggleConfirm(0.28);
          }
        });
      } else {
        void runtime.engine.setEnabled(false);
      }
      return next;
    });
  }, [getRuntime]);

  const setInteractionVelocity = useCallback((velocityNorm: number) => {
    runtimeRef.current?.interactions.setDragVelocity(velocityNorm);
  }, []);

  const triggerCardClick = useCallback((targetIndex = 0, direction = 1) => {
    runtimeRef.current?.composition.triggerCertificateTransition(1, targetIndex, direction);
  }, []);

  const triggerInteractionSound = useCallback((pointerXNorm = 0) => {
    runtimeRef.current?.composition.triggerClickAccent(pointerXNorm);
  }, []);

  const triggerMenuSound = useCallback((opening: boolean) => {
    runtimeRef.current?.composition.triggerMenuToggle(opening, 0.36);
  }, []);

  const triggerLightsSound = useCallback((lightsOn: boolean) => {
    runtimeRef.current?.composition.triggerLightsToggle(lightsOn, -0.36);
  }, []);

  const triggerLanguageSound = useCallback((isIndonesian: boolean) => {
    runtimeRef.current?.composition.triggerLanguageToggle(isIndonesian, -0.36);
  }, []);

  const triggerNavigationSound = useCallback((pointerXNorm = 0) => {
    runtimeRef.current?.composition.triggerNavigationTransition(pointerXNorm);
  }, []);

  const triggerPanelSound = useCallback((expanded: boolean, pointerXNorm = 0) => {
    runtimeRef.current?.composition.triggerPanelToggle(expanded, pointerXNorm);
  }, []);

  const triggerViewerSound = useCallback((opening: boolean, pointerXNorm = 0) => {
    runtimeRef.current?.composition.triggerViewerToggle(opening, pointerXNorm);
  }, []);

  const triggerZoomSound = useCallback((zoomLevel: number) => {
    runtimeRef.current?.composition.triggerViewerZoom(zoomLevel);
  }, []);

  const triggerStepSound = useCallback((direction = 1, pointerXNorm = 0) => {
    runtimeRef.current?.composition.triggerSelectionStep(direction, pointerXNorm);
  }, []);

  const notifyRouteChange = useCallback((pathname: string) => {
    const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';
    const isInitialMount = lastPathnameRef.current === null;
    const didChange = lastPathnameRef.current !== normalized;
    lastPathnameRef.current = normalized;

    const runtime = runtimeRef.current;
    if (!runtime || !didChange) return;
    runtime.interactions.resetScrollState();
    // Skip initial mount; reuse existing triggerClickAccent only when no recent click played it (e.g. Back/Forward)
    if (!isInitialMount) {
      runtime.composition.handleNavigationChange();
    }
  }, []);

  // Suspend audio cleanly when tab is hidden and smoothly resume when visible again
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      runtimeRef.current?.engine.setTabHidden(document.visibilityState === 'hidden');
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Dispose singleton AudioContext, oscillators, timers, and listeners on unmount
  useEffect(() => {
    return () => {
      const runtime = runtimeRef.current;
      runtimeRef.current = null;
      if (!runtime) return;
      runtime.interactions.dispose();
      runtime.composition.dispose();
      runtime.engine.dispose();
    };
  }, []);

  const value = useMemo<SoundContextValue>(
    () => ({
      soundEnabled,
      toggleSound,
      setInteractionVelocity,
      triggerCardClick,
      triggerInteractionSound,
      triggerMenuSound,
      triggerLightsSound,
      triggerLanguageSound,
      triggerNavigationSound,
      triggerPanelSound,
      triggerViewerSound,
      triggerZoomSound,
      triggerStepSound,
      notifyRouteChange,
    }),
    [
      soundEnabled,
      toggleSound,
      setInteractionVelocity,
      triggerCardClick,
      triggerInteractionSound,
      triggerMenuSound,
      triggerLightsSound,
      triggerLanguageSound,
      triggerNavigationSound,
      triggerPanelSound,
      triggerViewerSound,
      triggerZoomSound,
      triggerStepSound,
      notifyRouteChange,
    ]
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    throw new Error('useSound must be used inside SoundProvider');
  }
  return ctx;
}
