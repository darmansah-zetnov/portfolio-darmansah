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
import { prefetchDrumlessCanonBytes } from '../audio/BackgroundSoundscape';
import { SoundInteractionManager } from '../audio/SoundInteractionManager';
import { resolvePortfolioRoute, type AmbientSceneState } from '../audio/types';
import { isDocumentVisible, subscribePageLifecycle } from '../utils/pageLifecycle';
import { useTheme } from './ThemeContext';

interface SoundContextValue {
  soundEnabled: boolean;
  toggleSound: () => void;
  setInteractionVelocity: (velocityNorm: number) => void;
  setSceneState: (patch: Partial<AmbientSceneState>) => void;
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
  const { theme } = useTheme();
  // Always start SOUND OFF on initial load (zero autoplay)
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundEnabledRef = useRef(false);
  const runtimeRef = useRef<SoundRuntime | null>(null);
  const lastPathnameRef = useRef<string | null>(null);
  const pendingSceneRef = useRef<Partial<AmbientSceneState>>({ theme });
  pendingSceneRef.current.theme = theme;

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
    const next = !soundEnabledRef.current;
    const runtime = getRuntime();

    if (next) {
      // Initialize Web Audio graph synchronously inside the explicit user gesture
      const ctx = runtime.engine.ensureInitialized();
      if (!ctx) {
        soundEnabledRef.current = false;
        setSoundEnabled(false);
        return;
      }
      soundEnabledRef.current = true;
      setSoundEnabled(true);

      // Apply current route & theme BEFORE first build so subpages start atmosphere-dominant immediately
      runtime.composition.setSceneState(pendingSceneRef.current);
      runtime.composition.build();
      runtime.interactions.attach();
      runtime.interactions.resetScrollState();
      runtime.composition.triggerPowerTransition(true);
      void runtime.engine.setEnabled(true).then((active) => {
        if (active && soundEnabledRef.current) {
          runtime.composition.triggerSoundToggleConfirm(0.28);
        }
      });
      return;
    }

    soundEnabledRef.current = false;
    setSoundEnabled(false);
    runtime.composition.triggerPowerTransition(false);
    void runtime.engine.setEnabled(false);
  }, [getRuntime]);

  const setSceneState = useCallback((patch: Partial<AmbientSceneState>) => {
    pendingSceneRef.current = { ...pendingSceneRef.current, ...patch };
    runtimeRef.current?.composition.setSceneState(patch);
  }, []);

  useEffect(() => {
    setSceneState({ theme });
  }, [theme, setSceneState]);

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
    const route = resolvePortfolioRoute(normalized);
    pendingSceneRef.current = { ...pendingSceneRef.current, route };
    const isInitialMount = lastPathnameRef.current === null;
    const didChange = lastPathnameRef.current !== normalized;
    lastPathnameRef.current = normalized;

    const runtime = runtimeRef.current;
    if (!runtime || !didChange) return;
    runtime.composition.setSceneState({ route });
    runtime.interactions.resetScrollState();
    // Skip initial mount; reuse transition glide only when no recent click played it (e.g. Back/Forward)
    if (!isInitialMount) {
      runtime.composition.handleNavigationChange();
    }
  }, []);

  // Warm compressed MP3 bytes gently during browser idle (zero autoplay, zero AudioContext)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let idleId: number | null = null;
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const timer = window.setTimeout(() => {
      if (typeof win.requestIdleCallback === 'function') {
        idleId = win.requestIdleCallback(() => prefetchDrumlessCanonBytes(), { timeout: 2500 });
      } else {
        prefetchDrumlessCanonBytes();
      }
    }, 1800);
    return () => {
      window.clearTimeout(timer);
      if (idleId !== null && typeof win.cancelIdleCallback === 'function') {
        win.cancelIdleCallback(idleId);
      }
    };
  }, []);

  // Suspend audio & interaction loop cleanly on hide/pagehide and resume safely on foreground/bfcache
  // (AudioEngine never enables or autoplays if the user has SOUND OFF).
  useEffect(() => {
    return subscribePageLifecycle({
      onHide: () => {
        runtimeRef.current?.engine.setTabHidden(true);
        runtimeRef.current?.interactions.setTabHidden(true);
      },
      onResume: () => {
        if (!isDocumentVisible()) return;
        runtimeRef.current?.engine.setTabHidden(false);
        runtimeRef.current?.interactions.setTabHidden(false);
      },
    });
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
      setSceneState,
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
      setSceneState,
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
