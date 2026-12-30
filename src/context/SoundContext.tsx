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
import { PortfolioSoundEngine } from '../utils/soundEngine';

interface SoundContextValue {
  soundEnabled: boolean;
  toggleSound: () => void;
  setInteractionVelocity: (velocityNorm: number) => void;
  triggerCardClick: () => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [soundEnabled, setSoundEnabled] = useState(false);
  const engineRef = useRef<PortfolioSoundEngine | null>(null);

  const getEngine = useCallback(() => {
    if (!engineRef.current) {
      engineRef.current = new PortfolioSoundEngine();
    }
    return engineRef.current;
  }, []);

  const toggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      getEngine().setEnabled(next);
      return next;
    });
  }, [getEngine]);

  const setInteractionVelocity = useCallback((velocityNorm: number) => {
    engineRef.current?.setVelocity(velocityNorm);
  }, []);

  const triggerCardClick = useCallback(() => {
    engineRef.current?.triggerCardClick();
  }, []);

  // Suspend audio cleanly when tab is hidden and smoothly resume when visible again
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => {
      engineRef.current?.setTabHidden(document.visibilityState === 'hidden');
    };
    handleVisibility();
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Dispose AudioContext and oscillators on unmount
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const value = useMemo<SoundContextValue>(
    () => ({
      soundEnabled,
      toggleSound,
      setInteractionVelocity,
      triggerCardClick,
    }),
    [soundEnabled, toggleSound, setInteractionVelocity, triggerCardClick]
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
