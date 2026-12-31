import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  CONTACT_EMAIL,
  CONTACT_EMAIL_MAILTO_ACTIVE,
  NAV_SOCIAL_LINKS,
  ROUTES,
  isValidExternalUrl,
} from '../../data/routes';
import { useLanguage } from '../../context/LanguageContext';
import { useSound } from '../../context/SoundContext';
import { useTheme } from '../../context/ThemeContext';
import { useGlobalTransition } from '../../context/GlobalTransitionContext';
import { isSpecialistReturnRoute } from '../../utils/globalTransition';
import { LanguageSelector } from '../philosophy/LanguageSelector';
import {
  MENU_CLOSE_DURATION_MS,
  MENU_LINK_STAGGER_MS,
  MENU_OPEN_DURATION_MS,
  computeAutoHideVisibility,
  computeRadialRevealGeometry,
  type RadialRevealGeometry,
} from '../../utils/navigation';
import { acquireScrollLock, releaseScrollLock } from '../../utils/scrollLock';

type MenuPhase = 'closed' | 'opening' | 'open' | 'closing';

function supportsRadialClipPath(): boolean {
  if (typeof CSS === 'undefined' || typeof CSS.supports !== 'function') return true;
  return CSS.supports('clip-path', 'circle(0px at 0px 0px)');
}

/**
 * Minimal frameless navigation:
 * - Clean Inter Light "Menu" text label at top-right (zero icons, zero container, zero border, zero divider).
 * - Touch target >= 44x44px (invisible).
 * - Smoothly auto-hides on scroll down and reveals on scroll up with threshold hysteresis.
 * - Cross-fades smoothly to "Close" and opens a pure OLED-black Inter Light editorial overlay with zero purple accents.
 */
export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [menuPhase, setMenuPhase] = useState<MenuPhase>('closed');
  const [radialState, setRadialState] = useState<RadialRevealGeometry & { expanded: boolean }>({
    originX: 1396,
    originY: 30,
    radius: 1700,
    expanded: false,
  });
  const [visible, setVisible] = useState(true);
  const location = useLocation();
  const isHomeRoute = location.pathname === '/';
  const isSpecialistRoute = isSpecialistReturnRoute(location.pathname);
  const supportsThemeToggle = isHomeRoute || isSpecialistRoute;
  const navVisible = visible || menuOpen;
  const { language, setLanguage } = useLanguage();
  const {
    soundEnabled,
    toggleSound,
    triggerInteractionSound,
    triggerMenuSound,
    triggerLightsSound,
    triggerLanguageSound,
    triggerNavigationSound,
    setSceneState,
  } = useSound();
  const { theme, toggleTheme } = useTheme();
  const { isTransitioning, navigateWithTransition, registerMenuCloser } = useGlobalTransition();
  const useLightOverlay = supportsThemeToggle && theme === 'light';
  const useLightHeaderInk = useLightOverlay;
  const hasRadialClipSupport = useRef<boolean>(supportsRadialClipPath()).current;

  const [settledOverlayTheme, setSettledOverlayTheme] = useState<'dark' | 'light'>(theme);
  const [themeWave, setThemeWave] = useState<{
    id: number;
    targetTheme: 'dark' | 'light';
    x: number;
    y: number;
    radius: number;
    expanded: boolean;
  } | null>(null);

  const lastScrollYRef = useRef(0);
  const savedScrollYRef = useRef(0);
  const visibleRef = useRef(true);
  const menuOpenRef = useRef(false);
  const menuPhaseRef = useRef<MenuPhase>('closed');
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const radialRafRef = useRef<number | null>(null);
  const radialRaf2Ref = useRef<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const lightsButtonRef = useRef<HTMLButtonElement | null>(null);
  const waveIdRef = useRef(0);
  const waveTimerRef = useRef<number | null>(null);
  const waveRafRef = useRef<number | null>(null);
  const waveRaf2Ref = useRef<number | null>(null);

  const clearMenuTimers = () => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (radialRafRef.current !== null) {
      window.cancelAnimationFrame(radialRafRef.current);
      radialRafRef.current = null;
    }
    if (radialRaf2Ref.current !== null) {
      window.cancelAnimationFrame(radialRaf2Ref.current);
      radialRaf2Ref.current = null;
    }
  };

  const measureTriggerGeometry = (): RadialRevealGeometry => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
    return computeRadialRevealGeometry(triggerRef.current?.getBoundingClientRect(), vw, vh);
  };

  const openMenu = () => {
    if (menuPhaseRef.current === 'opening' || menuPhaseRef.current === 'closing') return;
    if (menuPhaseRef.current === 'open') return;
    clearMenuTimers();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const geo = measureTriggerGeometry();
    savedScrollYRef.current = Math.max(0, window.scrollY || 0);

    menuPhaseRef.current = prefersReducedMotion ? 'open' : 'opening';
    setMenuPhase(menuPhaseRef.current);
    setIsClosing(false);
    setRadialState({
      ...geo,
      expanded: prefersReducedMotion || !hasRadialClipSupport,
    });
    setMenuOpen(true);
    triggerMenuSound(true);

    if (prefersReducedMotion || !hasRadialClipSupport) {
      return;
    }

    // Double-rAF guarantees the browser paints circle(0px at x y) before expanding outward
    radialRafRef.current = window.requestAnimationFrame(() => {
      radialRafRef.current = null;
      radialRaf2Ref.current = window.requestAnimationFrame(() => {
        radialRaf2Ref.current = null;
        if (menuPhaseRef.current !== 'opening') return;
        setRadialState((prev) => ({ ...prev, expanded: true }));
      });
    });

    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null;
      if (menuPhaseRef.current !== 'opening') return;
      menuPhaseRef.current = 'open';
      setMenuPhase('open');
    }, MENU_OPEN_DURATION_MS + 40);
  };

  const instantCloseMenu = useCallback(() => {
    clearMenuTimers();
    const geo = measureTriggerGeometry();
    menuPhaseRef.current = 'closed';
    menuOpenRef.current = false;
    setMenuPhase('closed');
    setIsClosing(false);
    setMenuOpen(false);
    setRadialState({ ...geo, expanded: false });
  }, []);

  useEffect(() => {
    registerMenuCloser(instantCloseMenu);
    return () => registerMenuCloser(null);
  }, [instantCloseMenu, registerMenuCloser]);

  const closeMenu = (options?: { force?: boolean }) => {
    if (!options?.force && (menuPhaseRef.current === 'closing' || menuPhaseRef.current === 'closed')) {
      return;
    }
    if (!menuOpenRef.current && !options?.force) {
      return;
    }
    clearMenuTimers();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const geo = measureTriggerGeometry();
    triggerMenuSound(false);

    if (prefersReducedMotion || !hasRadialClipSupport) {
      menuPhaseRef.current = 'closed';
      setMenuPhase('closed');
      setIsClosing(false);
      setMenuOpen(false);
      setRadialState({ ...geo, expanded: false });
      if (Math.abs((window.scrollY || 0) - savedScrollYRef.current) > 1) {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' });
      }
      return;
    }

    menuPhaseRef.current = 'closing';
    setMenuPhase('closing');
    setIsClosing(true);
    setMenuOpen(false);
    // Contract cleanly toward the current CLOSE button center
    setRadialState({ ...geo, expanded: false });

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      menuPhaseRef.current = 'closed';
      setMenuPhase('closed');
      setIsClosing(false);
      if (Math.abs((window.scrollY || 0) - savedScrollYRef.current) > 1) {
        window.scrollTo({ top: savedScrollYRef.current, behavior: 'instant' });
      }
    }, MENU_CLOSE_DURATION_MS);
  };

  const handleMenuTriggerClick = () => {
    if (menuPhaseRef.current === 'opening' || menuPhaseRef.current === 'closing') return;
    if (isTransitioning) return;
    if (menuOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  const handleNavItemClick = (event: MouseEvent<HTMLAnchorElement>, targetPath: string) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    if (targetPath === location.pathname) {
      closeMenu();
      return;
    }
    const vw = typeof window !== 'undefined' ? Math.max(1, window.innerWidth) : 1024;
    const xNorm = (event.clientX / vw) * 2 - 1;
    triggerNavigationSound(xNorm);
    navigateWithTransition(targetPath, {
      originEl: event.currentTarget,
      fromMenu: true,
      source: 'menu',
    });
  };

  const handleLightsToggle = () => {
    const nextTheme: 'dark' | 'light' = theme === 'light' ? 'dark' : 'light';
    triggerLightsSound(nextTheme === 'light');
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (waveTimerRef.current !== null) {
      window.clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (waveRafRef.current !== null) {
      window.cancelAnimationFrame(waveRafRef.current);
      waveRafRef.current = null;
    }
    if (waveRaf2Ref.current !== null) {
      window.cancelAnimationFrame(waveRaf2Ref.current);
      waveRaf2Ref.current = null;
    }

    if (prefersReducedMotion || !menuOpen || !supportsThemeToggle) {
      setThemeWave(null);
      setSettledOverlayTheme(nextTheme);
      toggleTheme();
      return;
    }

    const buttonRect = lightsButtonRef.current?.getBoundingClientRect();
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const originX = buttonRect ? buttonRect.left + buttonRect.width / 2 : 48;
    const originY = buttonRect ? buttonRect.top + buttonRect.height / 2 : vh - 96;
    const maxRadius = Math.ceil(
      Math.hypot(Math.max(originX, vw - originX), Math.max(originY, vh - originY)) + 32
    );

    const waveId = waveIdRef.current + 1;
    waveIdRef.current = waveId;

    // Keep base overlay at the current color while the new color expands outward from the button
    setSettledOverlayTheme(theme);
    setThemeWave({
      id: waveId,
      targetTheme: nextTheme,
      x: originX,
      y: originY,
      radius: maxRadius,
      expanded: false,
    });
    toggleTheme();

    waveRafRef.current = window.requestAnimationFrame(() => {
      waveRafRef.current = null;
      waveRaf2Ref.current = window.requestAnimationFrame(() => {
        waveRaf2Ref.current = null;
        if (waveIdRef.current !== waveId) return;
        setThemeWave((prev) => (prev && prev.id === waveId ? { ...prev, expanded: true } : prev));
      });
    });

    waveTimerRef.current = window.setTimeout(() => {
      waveTimerRef.current = null;
      if (waveIdRef.current !== waveId) return;
      setSettledOverlayTheme(nextTheme);
      setThemeWave(null);
    }, 840);
  };

  const clearThemeWaveTimers = useCallback(() => {
    if (waveTimerRef.current !== null) {
      window.clearTimeout(waveTimerRef.current);
      waveTimerRef.current = null;
    }
    if (waveRafRef.current !== null) {
      window.cancelAnimationFrame(waveRafRef.current);
      waveRafRef.current = null;
    }
    if (waveRaf2Ref.current !== null) {
      window.cancelAnimationFrame(waveRaf2Ref.current);
      waveRaf2Ref.current = null;
    }
  }, []);

  useEffect(() => {
    if (!themeWave) {
      setSettledOverlayTheme(theme);
    }
  }, [theme, themeWave]);

  // Clear orphaned theme-wave overlays if the menu closes or the route disables LIGHTS
  useEffect(() => {
    if (!supportsThemeToggle || !menuOpen) {
      clearThemeWaveTimers();
      setThemeWave(null);
      setSettledOverlayTheme(theme);
    }
  }, [clearThemeWaveTimers, menuOpen, supportsThemeToggle, theme]);

  useEffect(() => {
    return () => {
      clearMenuTimers();
      clearThemeWaveTimers();
      releaseScrollLock('menu');
    };
  }, [clearThemeWaveTimers]);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
    setSceneState({ menuOpen });
    if (menuOpen || isClosing) {
      visibleRef.current = true;
      setVisible(true);
      acquireScrollLock('menu');
    } else {
      releaseScrollLock('menu');
    }
    return () => {
      releaseScrollLock('menu');
    };
  }, [menuOpen, isClosing, setSceneState]);

  useEffect(() => {
    return () => {
      setSceneState({ menuOpen: false });
    };
  }, [setSceneState]);

  // Close menu and reset header visibility whenever route changes (e.g. browser Back/Forward)
  useEffect(() => {
    if (menuOpenRef.current || menuPhaseRef.current === 'opening') {
      instantCloseMenu();
    }
    const safeScroll = Math.max(window.scrollY, 0);
    visibleRef.current = true;
    setVisible(true);
    lastScrollYRef.current = safeScroll;
  }, [instantCloseMenu, location.pathname]);

  // Escape key contracts menu radially (playing the smooth close aperture sound) and returns focus
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu({ force: true });
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  // Single passive rAF-throttled scroll listener for global scroll-direction auto-hide with threshold hysteresis
  useEffect(() => {
    if (isHomeRoute) {
      visibleRef.current = true;
      setVisible(true);
      lastScrollYRef.current = 0;
      return;
    }

    let rafId = 0;

    const syncScroll = () => {
      const safeScroll = Math.max(window.scrollY, 0);

      const result = computeAutoHideVisibility({
        scrollY: safeScroll,
        lastScrollY: lastScrollYRef.current,
        currentlyVisible: visibleRef.current,
        isMenuOpen: menuOpenRef.current,
        topSafeZone: 48,
        threshold: 18,
      });
      lastScrollYRef.current = result.nextLastScrollY;
      if (result.visible !== visibleRef.current) {
        visibleRef.current = result.visible;
        setVisible(result.visible);
      }
    };

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        syncScroll();
      });
    };

    syncScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleScroll);
    };
  }, [isHomeRoute]);

  return (
    <>
      <div
        data-nav-visible={navVisible ? 'true' : 'false'}
        className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)] pt-[var(--nav-top-pad)]"
      >
        {isHomeRoute ? (
          <button
            type="button"
            tabIndex={navVisible ? 0 : -1}
            data-sound-custom="true"
            onClick={() => {
              if (menuOpen) {
                closeMenu();
              } else {
                triggerInteractionSound(-0.35);
              }
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className={`type-nav inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap bg-transparent px-0 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-[transform,opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:text-[11px] ${
              themeWave ? 'delay-[140ms]' : ''
            } ${
              useLightHeaderInk
                ? 'text-[#09090B] hover:text-[#27272A]'
                : 'text-[#FFFFFF] hover:text-[#D4D4D8]'
            } ${
              navVisible
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-full opacity-0'
            }`}
          >
            JAMALUDIN DARMANSAH
          </button>
        ) : (
          <div className="inline-grid items-center justify-items-start">
            <button
              type="button"
              aria-label="Back to Home"
              aria-hidden={menuOpen}
              tabIndex={navVisible && !menuOpen ? 0 : -1}
              data-sound-custom="true"
              data-back-to-home="true"
              onFocus={() => {
                visibleRef.current = true;
                setVisible(true);
              }}
              onClick={(event) => {
                triggerNavigationSound(-0.35);
                navigateWithTransition('/', {
                  originEl: event.currentTarget,
                  fromMenu: false,
                  source: 'control',
                });
              }}
              className={`type-nav col-start-1 row-start-1 inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap bg-transparent px-0 py-0 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-[transform,opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:text-[11px] ${
                themeWave ? 'delay-[140ms]' : ''
              } ${
                useLightHeaderInk
                  ? isSpecialistRoute
                    ? 'text-[#171717] hover:text-[#525252]'
                    : 'text-[#09090B] hover:text-[#27272A]'
                  : 'text-[#FFFFFF] hover:text-[#D4D4D8]'
              } ${
                navVisible && !menuOpen
                  ? 'pointer-events-auto translate-y-0 opacity-100'
                  : menuOpen
                    ? 'pointer-events-none translate-y-0 opacity-0'
                    : 'pointer-events-none -translate-y-full opacity-0'
              }`}
            >
              BACK TO HOME
            </button>
            <button
              type="button"
              aria-hidden={!menuOpen}
              tabIndex={menuOpen ? 0 : -1}
              data-sound-custom="true"
              onClick={(event) => {
                triggerNavigationSound(-0.35);
                navigateWithTransition('/', {
                  originEl: event.currentTarget,
                  fromMenu: true,
                  source: 'menu',
                });
              }}
              className={`type-nav col-start-1 row-start-1 inline-flex min-h-[44px] cursor-pointer items-center whitespace-nowrap bg-transparent px-0 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-[transform,opacity,color] duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:text-[11px] ${
                themeWave ? 'delay-[140ms]' : ''
              } ${
                useLightHeaderInk
                  ? isSpecialistRoute
                    ? 'text-[#171717] hover:text-[#525252]'
                    : 'text-[#09090B] hover:text-[#27272A]'
                  : 'text-[#FFFFFF] hover:text-[#D4D4D8]'
              } ${
                menuOpen
                  ? 'pointer-events-auto translate-y-0 opacity-100'
                  : 'pointer-events-none translate-y-1 opacity-0'
              }`}
            >
              JAMALUDIN DARMANSAH
            </button>
          </div>
        )}

        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={toggleSound}
            onFocus={() => {
              visibleRef.current = true;
              setVisible(true);
            }}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute ambient sound' : 'Enable ambient sound'}
            data-sound-enabled={soundEnabled ? 'true' : 'false'}
            className={`type-nav inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 whitespace-nowrap bg-transparent px-0 py-0 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-[transform,opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:text-[11px] ${
              themeWave ? 'delay-[140ms]' : ''
            } ${
              useLightHeaderInk
                ? isSpecialistRoute
                  ? 'text-[#171717] hover:text-[#525252]'
                  : 'text-[#09090B] hover:text-[#27272A]'
                : 'text-[#FFFFFF] hover:text-[#D4D4D8]'
            } ${
              navVisible
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-full opacity-0'
            }`}
          >
            <span aria-hidden="true" className="inline-flex h-[10px] items-end gap-[2px]">
              {[0, 1, 2, 3].map((barIdx) => (
                <span
                  key={barIdx}
                  className={`sound-eq-bar block h-[10px] w-[1.5px] bg-current ${
                    soundEnabled ? `sound-eq-bar-active-${barIdx + 1}` : 'scale-y-[0.2]'
                  }`}
                />
              ))}
            </span>
            <span className="whitespace-nowrap">{soundEnabled ? 'SOUND ON' : 'SOUND OFF'}</span>
          </button>

          <button
            ref={triggerRef}
            type="button"
            data-sound-custom="true"
            onClick={handleMenuTriggerClick}
            onFocus={() => {
              visibleRef.current = true;
              setVisible(true);
            }}
            aria-expanded={menuOpen}
            aria-controls="site-navigation-overlay"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            data-nav-visible={navVisible ? 'true' : 'false'}
            className={`site-nav-trigger type-nav inline-grid min-h-[44px] min-w-0 cursor-pointer items-center justify-items-end bg-transparent px-0 py-0 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-[transform,opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:text-[11px] ${
              themeWave ? 'delay-[140ms]' : ''
            } ${
              useLightHeaderInk
                ? isSpecialistRoute
                  ? 'text-[#171717] hover:text-[#525252]'
                  : 'text-[#09090B] hover:text-[#27272A]'
                : 'text-[#FFFFFF] hover:text-[#D4D4D8]'
            } ${
              navVisible
                ? 'pointer-events-auto translate-y-0 opacity-100'
                : 'pointer-events-none -translate-y-full opacity-0'
            }`}
          >
            <span
              aria-hidden={menuOpen}
              className={`col-start-1 row-start-1 whitespace-nowrap transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!duration-150 ${
                menuOpen ? '-translate-y-1 opacity-0' : 'translate-y-0 opacity-100'
              }`}
            >
              MENU
            </span>
            <span
              aria-hidden={!menuOpen}
              className={`col-start-1 row-start-1 whitespace-nowrap transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!duration-150 ${
                menuOpen ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
              }`}
            >
              CLOSE
            </span>
          </button>
        </div>
      </div>

      {/* Full-screen minimal editorial navigation overlay with circular radial aperture reveal */}
      <div
        id="site-navigation-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        aria-hidden={!menuOpen}
        data-overlay-theme={useLightOverlay ? 'light' : 'dark'}
        data-menu-phase={menuPhase}
        data-radial-origin={`${radialState.originX},${radialState.originY}`}
        data-radial-radius={radialState.radius}
        data-radial-expanded={radialState.expanded ? 'true' : 'false'}
        style={{
          clipPath: hasRadialClipSupport
            ? `circle(${radialState.expanded ? radialState.radius : 0}px at ${radialState.originX}px ${radialState.originY}px)`
            : undefined,
          transition: hasRadialClipSupport
            ? menuPhase === 'opening' && !radialState.expanded
              ? 'none'
              : menuPhase === 'opening' || menuPhase === 'open'
                ? `clip-path ${MENU_OPEN_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 0ms`
                : menuPhase === 'closing'
                  ? `clip-path ${MENU_CLOSE_DURATION_MS}ms cubic-bezier(0.65, 0, 0.35, 1), visibility 0ms linear ${MENU_CLOSE_DURATION_MS}ms`
                  : 'none'
            : 'opacity 320ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 0ms',
          willChange: menuPhase === 'opening' || menuPhase === 'closing' ? 'clip-path' : 'auto',
        }}
        className={`fixed inset-0 z-40 overflow-x-clip overflow-y-auto motion-reduce:![clip-path:none] motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms] ${
          supportsThemeToggle && settledOverlayTheme === 'light'
            ? isSpecialistRoute
              ? 'bg-[#F4F4F6]'
              : 'bg-[#F2F4F7]'
            : 'bg-[#000000]'
        } ${
          hasRadialClipSupport
            ? menuPhase !== 'closed'
              ? 'visible opacity-100'
              : 'invisible pointer-events-none opacity-0'
            : menuOpen
              ? 'visible opacity-100'
              : 'invisible pointer-events-none opacity-0'
        }`}
      >
        {supportsThemeToggle && themeWave && (
          <div
            key={themeWave.id}
            aria-hidden="true"
            style={{
              clipPath: themeWave.expanded
                ? `circle(${themeWave.radius}px at ${themeWave.x}px ${themeWave.y}px)`
                : `circle(0px at ${themeWave.x}px ${themeWave.y}px)`,
              transition: 'clip-path 780ms cubic-bezier(0.22, 1, 0.36, 1)',
              willChange: 'clip-path',
            }}
            className={`pointer-events-none fixed inset-0 z-0 motion-reduce:hidden ${
              themeWave.targetTheme === 'light'
                ? isSpecialistRoute
                  ? 'bg-[#F4F4F6]'
                  : 'bg-[#F2F4F7]'
                : 'bg-[#000000]'
            }`}
          />
        )}

        <div className="relative z-10 flex min-h-full w-full flex-col pb-[var(--page-edge-bottom)] pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)] pt-[var(--nav-top-pad)]">
          {/* Top utility row: structural clearance aligned with fixed JAMALUDIN DARMANSAH and CLOSE controls */}
          <div
            className="flex min-h-[44px] w-full shrink-0 items-center justify-between"
            aria-hidden="true"
          >
            <div className="h-11 w-40 shrink-0" />
            <div className="h-11 w-14 shrink-0" />
          </div>

          {/* Primary editorial navigation — aligned strictly on the global --page-gutter rail */}
          <nav
            aria-label="Primary navigation"
            className="font-sans mt-[clamp(1.75rem,5svh,4rem)] w-full shrink-0"
          >
            <p
              style={{
                opacity: menuOpen ? 1 : 0,
                transform: menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
                transition: menuOpen
                  ? 'transform 460ms cubic-bezier(0.22, 1, 0.36, 1) 80ms, opacity 400ms cubic-bezier(0.22, 1, 0.36, 1) 80ms, color 480ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : isClosing
                    ? 'transform 200ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, opacity 160ms cubic-bezier(0.4, 0, 0.2, 1) 0ms'
                    : 'none',
                willChange: menuOpen || isClosing ? 'transform, opacity' : 'auto',
              }}
              className={`type-nav mb-3 text-[10.5px] font-medium uppercase leading-none tracking-[0.06em] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:mb-4 sm:text-[11px] ${
                themeWave ? 'delay-[100ms]' : ''
              } ${useLightOverlay ? 'text-[#5A6270]' : 'text-[#8F8B99]'}`}
            >
              MENU
            </p>
            <ul className="flex flex-col items-start gap-y-0.5 sm:gap-y-1 lg:gap-y-1.5">
              {ROUTES.map((route, idx) => {
                const openDelayMs = 110 + idx * MENU_LINK_STAGGER_MS;
                const closeDelayMs = (ROUTES.length - 1 - idx) * 32;

                return (
                  <li
                    key={route.path}
                    style={{
                      opacity: menuOpen ? 1 : 0,
                      transform: menuOpen
                        ? 'translate3d(0, 0, 0)'
                        : isClosing
                          ? 'translate3d(0, -10px, 0)'
                          : 'translate3d(0, 14px, 0)',
                      filter: menuOpen ? 'blur(0px)' : isClosing ? 'blur(5px)' : 'blur(6px)',
                      transition: menuOpen
                        ? `transform 580ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms, opacity 500ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms, filter 560ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms`
                        : isClosing
                          ? `transform 260ms cubic-bezier(0.4, 0, 0.2, 1) ${closeDelayMs}ms, opacity 220ms cubic-bezier(0.4, 0, 0.2, 1) ${closeDelayMs}ms, filter 240ms cubic-bezier(0.4, 0, 0.2, 1) ${closeDelayMs}ms`
                          : 'none',
                      willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
                    }}
                    className="max-w-full motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms]"
                  >
                    <NavLink
                      to={route.path}
                      end={route.path === '/'}
                      tabIndex={menuOpen ? 0 : -1}
                      data-sound-custom="true"
                      onClick={(event) => handleNavItemClick(event, route.path)}
                      className={({ isActive }) =>
                        `site-nav-link relative inline-flex min-h-[44px] max-w-full touch-manipulation items-center px-0 pb-[0.06em] pt-0 text-left transition-[opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          themeWave ? 'delay-[75ms]' : ''
                        } ${
                          useLightOverlay ? 'text-[#0D0F14]' : 'text-[#F0EEF2]'
                        } ${
                          isActive ? 'opacity-100' : 'opacity-[0.62] hover:opacity-100'
                        }`
                      }
                    >
                      <span className="relative z-10 inline-block whitespace-nowrap">
                        {route.navLabel}
                      </span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Contact channels lifted closer to primary navigation for balanced editorial rhythm */}
          <div
            style={{
              opacity: menuOpen ? 1 : 0,
              transform: menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
              filter: menuOpen ? 'blur(0px)' : 'blur(4px)',
              transition: menuOpen
                ? `transform 520ms cubic-bezier(0.22, 1, 0.36, 1) ${110 + ROUTES.length * MENU_LINK_STAGGER_MS}ms, opacity 460ms cubic-bezier(0.22, 1, 0.36, 1) ${110 + ROUTES.length * MENU_LINK_STAGGER_MS}ms, filter 500ms cubic-bezier(0.22, 1, 0.36, 1) ${110 + ROUTES.length * MENU_LINK_STAGGER_MS}ms`
                : isClosing
                  ? 'transform 220ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, opacity 180ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, filter 200ms cubic-bezier(0.4, 0, 0.2, 1) 0ms'
                  : 'none',
              willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
            }}
            className="font-sans mt-[clamp(2rem,5svh,3.5rem)] w-full shrink-0 motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms]"
          >
            <p
              className={`type-nav mb-3 text-[10.5px] font-medium uppercase leading-none tracking-[0.06em] transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:mb-4 sm:text-[11px] ${
                themeWave ? 'delay-[100ms]' : ''
              } ${useLightOverlay ? 'text-[#5A6270]' : 'text-[#8F8B99]'}`}
            >
              CONTACT
            </p>
            <nav aria-label="Social links" className="w-full">
              <ul className="flex flex-col items-start gap-y-2 md:flex-row md:flex-wrap md:items-center md:gap-x-7 md:gap-y-2">
                {NAV_SOCIAL_LINKS.map((item) => {
                  const hasValidUrl = isValidExternalUrl(item.href);
                  return (
                    <li key={item.id} className="m-0 p-0 leading-none">
                      {hasValidUrl ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          tabIndex={menuOpen ? 0 : -1}
                          className={`inline-flex touch-manipulation items-center px-0 text-[14.5px] font-normal leading-[1.35] tracking-[-0.006em] opacity-[0.84] transition-[opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 md:text-[15px] ${
                            useLightOverlay ? 'text-[#0D0F14]' : 'text-[#F0EEF2]'
                          }`}
                        >
                          {item.label}
                        </a>
                      ) : (
                        <span
                          aria-disabled="true"
                          className={`inline-flex select-none items-center px-0 text-[14.5px] font-normal leading-[1.35] tracking-[-0.006em] opacity-[0.84] transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] md:text-[15px] ${
                            useLightOverlay ? 'text-[#0D0F14]' : 'text-[#F0EEF2]'
                          }`}
                        >
                          {item.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>

          {/* Bottom-left editorial utility & email anchor pinned strictly on the same left rail */}
          <div
            style={{
              opacity: menuOpen ? 1 : 0,
              transform: menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
              filter: menuOpen ? 'blur(0px)' : 'blur(4px)',
              transition: menuOpen
                ? `transform 520ms cubic-bezier(0.22, 1, 0.36, 1) ${110 + (ROUTES.length + 1) * MENU_LINK_STAGGER_MS}ms, opacity 460ms cubic-bezier(0.22, 1, 0.36, 1) ${110 + (ROUTES.length + 1) * MENU_LINK_STAGGER_MS}ms, filter 500ms cubic-bezier(0.22, 1, 0.36, 1) ${110 + (ROUTES.length + 1) * MENU_LINK_STAGGER_MS}ms`
                : isClosing
                  ? 'transform 220ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, opacity 180ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, filter 200ms cubic-bezier(0.4, 0, 0.2, 1) 0ms'
                  : 'none',
              willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
            }}
            className="mt-auto flex w-full shrink-0 flex-col items-start pt-[clamp(1.75rem,4svh,3rem)] motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms]"
          >
            <div className="flex flex-col items-start gap-1 whitespace-nowrap">
              <LanguageSelector
                language={language}
                onChange={(nextLang) => {
                  triggerLanguageSound(nextLang === 'id');
                  setLanguage(nextLang);
                }}
                label="Site reading language"
                tabIndex={menuOpen ? 0 : -1}
                showDivider={false}
                showUnderline={false}
                neutral={true}
                light={useLightOverlay}
              />
              {supportsThemeToggle && (
                <button
                  ref={lightsButtonRef}
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  data-sound-custom="true"
                  onClick={handleLightsToggle}
                  aria-pressed={theme === 'light'}
                  aria-label={
                    theme === 'light'
                      ? 'Lights on (light theme). Turn lights off for dark theme.'
                      : 'Lights off (dark theme). Turn lights on for light theme.'
                  }
                  className="type-nav group inline-flex cursor-pointer items-center gap-2 bg-transparent px-0 py-1 text-[10.5px] font-medium uppercase leading-none tracking-[0.06em] transition-colors duration-300 sm:text-[11px]"
                >
                  <span
                    className={`transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      useLightOverlay
                        ? 'text-[#0D0F14]/75 group-hover:text-[#0D0F14]'
                        : 'text-[#F0EEF2]/78 group-hover:text-[#F0EEF2]'
                    }`}
                  >
                    LIGHTS
                  </span>
                  <span
                    className={`inline-block min-w-[2.25em] text-left transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      useLightOverlay
                        ? 'text-[#0D0F14]'
                        : theme === 'light'
                          ? 'text-[#F0EEF2]'
                          : 'text-[#77747C] group-hover:text-[#AAA7AF]'
                    }`}
                  >
                    {theme === 'light' ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}
            </div>

            <div className="mt-4 flex items-center">
              {CONTACT_EMAIL_MAILTO_ACTIVE ? (
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  tabIndex={menuOpen ? 0 : -1}
                  className={`inline-flex min-h-[44px] touch-manipulation items-center px-0 font-sans text-[14.5px] font-normal tracking-[-0.008em] opacity-[0.86] transition-[opacity,color] duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:opacity-100 sm:text-[15.5px] ${
                    useLightOverlay ? 'text-[#0D0F14]' : 'text-[#F0EEF2]'
                  }`}
                >
                  <span className="underline decoration-current decoration-[0.6px] underline-offset-[3px]">
                    {CONTACT_EMAIL}
                  </span>
                </a>
              ) : (
                <span
                  className={`inline-flex min-h-[44px] items-center px-0 font-sans text-[14.5px] font-normal tracking-[-0.008em] opacity-[0.86] transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-[15.5px] ${
                    useLightOverlay ? 'text-[#0D0F14]' : 'text-[#F0EEF2]'
                  }`}
                >
                  {CONTACT_EMAIL}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
