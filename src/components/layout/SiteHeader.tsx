import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  CONTACT_EMAIL,
  CONTACT_EMAIL_MAILTO_ACTIVE,
  NAV_SOCIAL_LINKS,
  ROUTES,
  isValidExternalUrl,
} from '../../data/routes';
import { useLanguage } from '../../context/LanguageContext';
import { LanguageSelector } from '../philosophy/LanguageSelector';
import { computeAutoHideVisibility } from '../../utils/navigation';
import { PHILOSOPHY_HERO } from '../../data/philosophy';

interface NavRipple {
  id: number;
  path: string;
  x: number;
  y: number;
  size: number;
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
  const [visible, setVisible] = useState(true);
  const [isAtTop, setIsAtTop] = useState(true);
  const [ripples, setRipples] = useState<NavRipple[]>([]);
  const [pressedPath, setPressedPath] = useState<string | null>(null);
  const [emailCopied, setEmailCopied] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const isPhilosophyRoute = location.pathname === '/philosophy';
  const navVisible = visible || menuOpen;
  const labelVisible = isPhilosophyRoute && isAtTop && !menuOpen;
  const { language, setLanguage } = useLanguage();

  const lastScrollYRef = useRef(0);
  const visibleRef = useRef(true);
  const isAtTopRef = useRef(true);
  const menuOpenRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const rippleSeqRef = useRef(0);
  const rippleTimersRef = useRef<number[]>([]);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const openMenu = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsClosing(false);
    setMenuOpen(true);
  };

  const closeMenu = (navigateTo?: string) => {
    if (!menuOpenRef.current) {
      if (navigateTo) navigate(navigateTo);
      return;
    }
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setIsClosing(true);
    setMenuOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    if (prefersReducedMotion && navigateTo) {
      closeTimerRef.current = null;
      setIsClosing(false);
      navigate(navigateTo);
      return;
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsClosing(false);
      if (navigateTo) {
        navigate(navigateTo);
      }
    }, 710);
  };

  const spawnRipple = (
    element: HTMLAnchorElement,
    targetPath: string,
    clientX: number,
    clientY: number
  ) => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const rect = element.getBoundingClientRect();
    const hasPointerCoords = clientX !== 0 || clientY !== 0;
    const x = hasPointerCoords ? clientX - rect.left : rect.width * 0.5;
    const y = hasPointerCoords ? clientY - rect.top : rect.height * 0.5;
    const maxDistX = Math.max(x, rect.width - x);
    const maxDistY = Math.max(y, rect.height - y);
    const size = Math.ceil(Math.hypot(maxDistX, maxDistY) * 1.85);
    const id = (rippleSeqRef.current += 1);

    setRipples((prev) => [...prev, { id, path: targetPath, x, y, size }]);
    const timer = window.setTimeout(() => {
      setRipples((prev) => prev.filter((item) => item.id !== id));
      rippleTimersRef.current = rippleTimersRef.current.filter((t) => t !== timer);
    }, 560);
    rippleTimersRef.current.push(timer);
  };

  const handleNavPointerDown = (
    event: PointerEvent<HTMLAnchorElement>,
    targetPath: string
  ) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    setPressedPath(targetPath);
    spawnRipple(event.currentTarget, targetPath, event.clientX, event.clientY);
  };

  const clearPressedState = () => {
    setPressedPath(null);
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
    // Spawn centered ripple for keyboard activation (Enter) where pointerDown didn't fire
    if (event.detail === 0) {
      spawnRipple(event.currentTarget, targetPath, 0, 0);
    }
    setPressedPath(null);
    if (targetPath === location.pathname) {
      closeMenu();
      return;
    }
    closeMenu(targetPath);
  };

  const handleCopyEmail = async () => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(CONTACT_EMAIL);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied && typeof document !== 'undefined') {
      try {
        const temp = document.createElement('textarea');
        temp.value = CONTACT_EMAIL;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        temp.style.pointerEvents = 'none';
        document.body.appendChild(temp);
        temp.select();
        copied = document.execCommand('copy');
        document.body.removeChild(temp);
      } catch {
        copied = false;
      }
    }
    if (!copied) return;
    setEmailCopied(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      copyTimerRef.current = null;
      setEmailCopied(false);
    }, 1800);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      for (const timer of rippleTimersRef.current) {
        window.clearTimeout(timer);
      }
      rippleTimersRef.current = [];
    };
  }, []);

  useEffect(() => {
    menuOpenRef.current = menuOpen;
    if (menuOpen) {
      visibleRef.current = true;
      setVisible(true);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [menuOpen]);

  // Close menu and reset header visibility whenever route changes
  useEffect(() => {
    closeMenu();
    const safeScroll = Math.max(window.scrollY, 0);
    const nextAtTop = safeScroll <= 3;
    visibleRef.current = true;
    setVisible(true);
    isAtTopRef.current = nextAtTop;
    setIsAtTop(nextAtTop);
    lastScrollYRef.current = safeScroll;
  }, [location.pathname]);

  // Escape key closes overlay and returns focus to hamburger trigger
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeMenu();
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  // Single passive rAF-throttled scroll listener:
  // - Hamburger button: global scroll-direction auto-hide with threshold hysteresis
  // - Philosophy label: strict absolute-top visibility (hide > 8px, show only <= 3px)
  useEffect(() => {
    let rafId = 0;
    const LABEL_HIDE_Y = 8;
    const LABEL_SHOW_Y = 3;

    const syncScroll = () => {
      const safeScroll = Math.max(window.scrollY, 0);

      const nextAtTop = isAtTopRef.current
        ? safeScroll <= LABEL_HIDE_Y
        : safeScroll <= LABEL_SHOW_Y;
      if (nextAtTop !== isAtTopRef.current) {
        isAtTopRef.current = nextAtTop;
        setIsAtTop(nextAtTop);
      }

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
  }, []);

  return (
    <>
      <div
        data-nav-visible={navVisible ? 'true' : 'false'}
        className="pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] sm:px-7 sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))]"
      >
        {isPhilosophyRoute ? (
          <span
            aria-hidden={!labelVisible}
            data-label-visible={labelVisible ? 'true' : 'false'}
            className={`philosophy-heading text-[17px] font-light leading-none tracking-[-0.01em] text-[#FFFFFF] transition-[transform,opacity] duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:text-[18px] ${
              !isAtTop
                ? '-translate-y-full opacity-0'
                : menuOpen
                  ? 'translate-y-0 opacity-0'
                  : 'translate-y-0 opacity-100'
            }`}
          >
            {PHILOSOPHY_HERO.eyebrow}
          </span>
        ) : (
          <span aria-hidden="true" />
        )}

        <button
          ref={triggerRef}
          type="button"
          onClick={() => (menuOpen ? closeMenu() : openMenu())}
          onFocus={() => {
            visibleRef.current = true;
            setVisible(true);
          }}
          aria-expanded={menuOpen}
          aria-controls="site-navigation-overlay"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          data-nav-visible={navVisible ? 'true' : 'false'}
          className={`site-nav-trigger philosophy-type inline-grid min-h-[44px] min-w-[44px] cursor-pointer items-center justify-items-end bg-transparent px-1 text-[16px] font-light leading-none tracking-[-0.04em] text-[#F0EEF2] transition-[transform,opacity,color] duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] hover:text-[#AAA7AF] motion-reduce:!transform-none motion-reduce:!transition-opacity motion-reduce:!duration-150 ${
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
            Menu
          </span>
          <span
            aria-hidden={!menuOpen}
            className={`col-start-1 row-start-1 whitespace-nowrap transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transform-none motion-reduce:!duration-150 ${
              menuOpen ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
            }`}
          >
            Close
          </span>
        </button>
      </div>

      {/* Full-screen minimal OLED editorial navigation overlay with vertical curtain transition */}
      <div
        id="site-navigation-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        aria-hidden={!menuOpen}
        style={{
          clipPath: menuOpen ? 'inset(0% 0% 0% 0%)' : 'inset(0% 0% 100% 0%)',
          transition: menuOpen
            ? 'clip-path 700ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 0ms'
            : 'clip-path 560ms cubic-bezier(0.65, 0, 0.35, 1) 80ms, opacity 220ms cubic-bezier(0.4, 0, 0.2, 1) 460ms, visibility 0ms linear 680ms',
          willChange: menuOpen || isClosing ? 'clip-path, opacity' : 'auto',
        }}
        className={`fixed inset-0 z-40 overflow-x-clip overflow-y-auto bg-[#000000] motion-reduce:![clip-path:none] motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms] ${
          menuOpen ? 'visible opacity-100' : 'invisible pointer-events-none opacity-0'
        }`}
      >
        <div className="philosophy-container flex min-h-full flex-col pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] pt-[calc(1rem+env(safe-area-inset-top,0px))] sm:pb-[calc(2rem+env(safe-area-inset-bottom,0px))] sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))]">
          {/* Single top utility row: EN ID aligned left (no underline, no divider), Close clearance aligned right */}
          <div
            style={{
              opacity: menuOpen ? 1 : 0,
              transform: menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, -8px, 0)',
              filter: menuOpen ? 'blur(0px)' : 'blur(5px)',
              transition: menuOpen
                ? 'transform 540ms cubic-bezier(0.22, 1, 0.36, 1) 30ms, opacity 480ms cubic-bezier(0.22, 1, 0.36, 1) 30ms, filter 560ms cubic-bezier(0.22, 1, 0.36, 1) 30ms'
                : isClosing
                  ? 'transform 320ms cubic-bezier(0.4, 0, 0.2, 1) 200ms, opacity 280ms cubic-bezier(0.4, 0, 0.2, 1) 200ms, filter 300ms cubic-bezier(0.4, 0, 0.2, 1) 200ms'
                  : 'none',
              willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
            }}
            className={`philosophy-type flex min-h-[44px] w-full shrink-0 items-center justify-between gap-4 motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms] ${
              menuOpen ? '' : 'pointer-events-none'
            }`}
          >
            <LanguageSelector
              language={language}
              onChange={setLanguage}
              label="Site reading language"
              tabIndex={menuOpen ? 0 : -1}
              showDivider={false}
              showUnderline={false}
              neutral={true}
            />
            {/* Structural clearance slot aligned with the fixed Close text control */}
            <div className="h-11 w-14 shrink-0" aria-hidden="true" />
          </div>

          {/* Primary editorial navigation — pure Inter Light 300 neutral typography, balanced slightly upward via Flexbox */}
          <nav
            aria-label="Primary navigation"
            className="philosophy-type mt-[clamp(2rem,8.5svh,5.75rem)] w-full shrink-0 pb-[clamp(1.75rem,4svh,3rem)]"
          >
            <ul className="flex flex-col items-start gap-[clamp(0.2rem,1.15svh,0.7rem)]">
              {ROUTES.map((route, idx) => {
                const openDelayMs = 40 + idx * 56;
                const closeDelayMs = (ROUTES.length - 1 - idx) * 44;
                const itemRipples = ripples.filter((item) => item.path === route.path);
                const isPressed = pressedPath === route.path;

                return (
                  <li
                    key={route.path}
                    style={{
                      opacity: menuOpen ? 1 : 0,
                      transform: menuOpen
                        ? 'translate3d(0, 0, 0)'
                        : isClosing
                          ? 'translate3d(0, -12px, 0)'
                          : 'translate3d(0, -16px, 0)',
                      filter: menuOpen ? 'blur(0px)' : isClosing ? 'blur(7px)' : 'blur(10px)',
                      transition: menuOpen
                        ? `transform 660ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms, opacity 580ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms, filter 660ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms`
                        : isClosing
                          ? `transform 400ms cubic-bezier(0.4, 0, 0.2, 1) ${closeDelayMs}ms, opacity 340ms cubic-bezier(0.4, 0, 0.2, 1) ${closeDelayMs}ms, filter 380ms cubic-bezier(0.4, 0, 0.2, 1) ${closeDelayMs}ms`
                          : 'none',
                      willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
                    }}
                    className="max-w-full motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms]"
                  >
                    <NavLink
                      to={route.path}
                      end={route.path === '/'}
                      tabIndex={menuOpen ? 0 : -1}
                      onPointerDown={(event) => handleNavPointerDown(event, route.path)}
                      onPointerUp={clearPressedState}
                      onPointerCancel={clearPressedState}
                      onPointerLeave={clearPressedState}
                      onClick={(event) => handleNavItemClick(event, route.path)}
                      className={({ isActive }) =>
                        `site-nav-link relative -ml-3 inline-flex max-w-full touch-manipulation items-center overflow-hidden rounded-[8px] py-1.5 pl-3 pr-5 text-left text-[#F0EEF2] transition-opacity duration-200 ease-out ${
                          isActive ? 'opacity-100' : 'opacity-[0.82] hover:opacity-100'
                        }`
                      }
                    >
                      {itemRipples.map((ripple) => (
                        <span
                          key={ripple.id}
                          aria-hidden="true"
                          className="site-nav-ripple"
                          style={{
                            left: `${ripple.x}px`,
                            top: `${ripple.y}px`,
                            width: `${ripple.size}px`,
                            height: `${ripple.size}px`,
                          }}
                        />
                      ))}
                      <span
                        className="relative z-10 inline-block origin-left transition-transform duration-200 ease-out motion-reduce:!transform-none"
                        style={{
                          transform: isPressed ? 'scale(0.985)' : 'scale(1)',
                        }}
                      >
                        {route.navLabel}
                      </span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Bottom-left editorial footer: social channels stacked on mobile (horizontal on desktop), email anchored at bottom-left */}
          <div
            style={{
              opacity: menuOpen ? 1 : 0,
              transform: menuOpen ? 'translate3d(0, 0, 0)' : 'translate3d(0, 8px, 0)',
              filter: menuOpen ? 'blur(0px)' : 'blur(4px)',
              transition: menuOpen
                ? `transform 580ms cubic-bezier(0.22, 1, 0.36, 1) ${40 + ROUTES.length * 56}ms, opacity 520ms cubic-bezier(0.22, 1, 0.36, 1) ${40 + ROUTES.length * 56}ms, filter 580ms cubic-bezier(0.22, 1, 0.36, 1) ${40 + ROUTES.length * 56}ms`
                : isClosing
                  ? 'transform 260ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, opacity 220ms cubic-bezier(0.4, 0, 0.2, 1) 0ms, filter 240ms cubic-bezier(0.4, 0, 0.2, 1) 0ms'
                  : 'none',
              willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
            }}
            className="philosophy-type mt-auto flex shrink-0 flex-col items-start pt-6 motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150 motion-reduce:![transition-delay:0ms]"
          >
            <nav aria-label="Social links" className="w-full">
              <ul className="flex flex-col items-start gap-y-0.5 md:flex-row md:items-center md:gap-x-7 md:gap-y-0">
                {NAV_SOCIAL_LINKS.map((item) => {
                  const hasValidUrl = isValidExternalUrl(item.href);
                  return (
                    <li key={item.id}>
                      {hasValidUrl ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          tabIndex={menuOpen ? 0 : -1}
                          className="inline-flex min-h-[44px] touch-manipulation items-center font-light text-[15px] leading-none tracking-[-0.01em] text-[#AAA7AF] transition-[color] duration-200 hover:text-[#F0EEF2]"
                        >
                          {item.label}
                        </a>
                      ) : (
                        <span
                          aria-disabled="true"
                          className="inline-flex min-h-[40px] select-none items-center font-light text-[15px] leading-none tracking-[-0.01em] text-[#AAA7AF]"
                        >
                          {item.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>

            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 md:mt-3">
              {CONTACT_EMAIL_MAILTO_ACTIVE ? (
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  tabIndex={menuOpen ? 0 : -1}
                  className="inline-flex min-h-[44px] items-center font-light text-[14px] tracking-[0.01em] text-[#77747C] transition-[color] duration-200 hover:text-[#F0EEF2] sm:text-[15px]"
                >
                  {CONTACT_EMAIL}
                </a>
              ) : (
                <button
                  type="button"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={handleCopyEmail}
                  aria-label={
                    language === 'id'
                      ? `Salin email ${CONTACT_EMAIL}`
                      : `Copy email ${CONTACT_EMAIL}`
                  }
                  className="inline-flex min-h-[44px] cursor-pointer touch-manipulation items-center bg-transparent p-0 text-left font-light text-[14px] tracking-[0.01em] text-[#77747C] transition-[color] duration-200 hover:text-[#F0EEF2] active:text-[#F0EEF2] sm:text-[15px]"
                >
                  {CONTACT_EMAIL}
                </button>
              )}

              <span
                role="status"
                aria-live="polite"
                className={`font-light text-[12px] tracking-[0.02em] text-[#77747C] transition-opacity duration-200 ${
                  emailCopied ? 'opacity-100' : 'pointer-events-none opacity-0'
                }`}
              >
                {emailCopied ? (language === 'id' ? 'Disalin' : 'Copied') : ''}
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
