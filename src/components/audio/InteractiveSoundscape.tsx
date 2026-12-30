import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSound } from '../../context/SoundContext';

/**
 * Headless router-aware bridge that notifies the singleton generative soundscape
 * whenever the active portfolio route changes so harmonic mood, texture, and
 * spatial depth morph seamlessly without ever restarting the AudioContext.
 */
export function InteractiveSoundscape() {
  const { pathname } = useLocation();
  const { notifyRouteChange } = useSound();

  useEffect(() => {
    notifyRouteChange(pathname);
  }, [pathname, notifyRouteChange]);

  return null;
}
