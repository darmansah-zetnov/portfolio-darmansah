import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ROUTES } from '../../data/routes';
import { useLanguage } from '../../context/LanguageContext';
import { LanguageSelector } from '../philosophy/LanguageSelector';
import { computeAutoHideVisibility } from '../../utils/navigation';
import { PHILOSOPHY_HERO } from '../../data/philosophy';

/**
 * Minimal frameless navigation:
 * - Only three crisp horizontal lines at top-right (zero brand text, zero container, zero border, zero divider).
 * - Touch target >= 44x44px (invisible).
 * - Smoothly auto-hides on scroll down and reveals on scroll up with threshold hysteresis.
 * - Animates cleanly into an elegant X symbol and opens an OLED-black full-screen editorial overlay.
 */
export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [visible, setVisible] = useState(true);
  const location = useLocation();
  const isPhilosophyRoute = location.pathname === '/philosophy';
  const navVisible = visible || menuOpen;
  const { language, setLanguage } = useLanguage();

  const lastScrollYRef = useRef(0);
  const visibleRef = useRef(true);
  const menuOpenRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const openMenu = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setIsClosing(false);
    setMenuOpen(true);
  };

  const closeMenu = () => {
    if (!menuOpenRef.current) return;
    setIsClosing(true);
    setMenuOpen(false);
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      setIsClosing(false);
    }, 680);
  };

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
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

  // Close menu and reveal hamburger whenever route changes
  useEffect(() => {
    closeMenu();
    visibleRef.current = true;
    setVisible(true);
    lastScrollYRef.current = 0;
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

  // Smart scroll-direction auto-hide with rAF throttling (never hijacks scrolling)
  useEffect(() => {
    let rafId = 0;

    const handleScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        const result = computeAutoHideVisibility({
          scrollY: window.scrollY,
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
      });
    };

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
        className={`pointer-events-none fixed inset-x-0 top-0 z-50 flex items-center justify-between px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] transition-[transform,opacity] duration-[440ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-7 sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))] ${
          navVisible ? 'translate-y-0 opacity-100' : '-translate-y-full opacity-0'
        }`}
      >
        {isPhilosophyRoute ? (
          <span
            aria-hidden={menuOpen}
            className={`philosophy-heading text-[17px] font-light leading-none tracking-[-0.01em] text-[#FFFFFF] transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-[18px] ${
              menuOpen ? 'opacity-0' : 'opacity-100'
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
          className={`flex h-11 w-11 items-center justify-center bg-transparent ${
            navVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          <span className="relative block h-[14px] w-[24px]" aria-hidden="true">
            <span
              className={`absolute left-0 block h-[1.5px] w-full bg-[#F4F1F8] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                menuOpen ? 'top-[6.25px] rotate-45 bg-[#C7A2F2]' : 'top-0 rotate-0'
              }`}
            />
            <span
              className={`absolute left-0 top-[6.25px] block h-[1.5px] w-full bg-[#F4F1F8] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                menuOpen ? 'scale-x-0 opacity-0' : 'scale-x-100 opacity-100'
              }`}
            />
            <span
              className={`absolute left-0 block h-[1.5px] w-full bg-[#F4F1F8] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                menuOpen ? 'top-[6.25px] -rotate-45 bg-[#C7A2F2]' : 'top-[12.5px] rotate-0'
              }`}
            />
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
            ? 'clip-path 580ms cubic-bezier(0.22, 1, 0.36, 1), opacity 300ms cubic-bezier(0.22, 1, 0.36, 1), visibility 0ms linear 0ms'
            : 'clip-path 520ms cubic-bezier(0.65, 0, 0.35, 1) 120ms, opacity 220ms cubic-bezier(0.4, 0, 0.2, 1) 420ms, visibility 0ms linear 640ms',
          willChange: menuOpen || isClosing ? 'clip-path, opacity' : 'auto',
        }}
        className={`philosophy-container fixed inset-0 z-40 flex flex-col justify-start overflow-y-auto bg-[#000000] pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(2rem+env(safe-area-inset-bottom,0px))] motion-reduce:![clip-path:none] motion-reduce:!transition-opacity motion-reduce:!duration-150 sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))] sm:pb-[calc(3rem+env(safe-area-inset-bottom,0px))] ${
          menuOpen ? 'visible opacity-100' : 'invisible pointer-events-none opacity-0'
        }`}
      >
        {/* Single top utility row: EN | ID aligned to left grid edge, X close slot aligned to right grid edge */}
        <div
          className={`philosophy-type flex min-h-[44px] w-full shrink-0 items-center justify-between gap-4 transition-opacity ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!duration-150 ${
            menuOpen
              ? 'opacity-100 duration-[360ms] delay-[80ms]'
              : 'pointer-events-none opacity-0 duration-200 delay-0'
          }`}
        >
          <LanguageSelector
            language={language}
            onChange={setLanguage}
            label="Site reading language"
            tabIndex={menuOpen ? 0 : -1}
          />
          {/* Structural clearance slot aligned pixel-for-pixel with the fixed X close control */}
          <div className="h-11 w-11 shrink-0" aria-hidden="true" />
        </div>

        <nav
          aria-label="Primary navigation"
          className="philosophy-type mt-[clamp(1.75rem,4.5svh,3.25rem)] w-full shrink-0"
        >
          <ul className="divide-y divide-[rgba(180,180,190,0.10)] border-y border-[rgba(180,180,190,0.10)]">
            {ROUTES.map((route, idx) => {
              // Opening staggers smoothly from bottom item upward; closing lifts gently top-to-bottom into the curtain
              const openDelayMs = 80 + (ROUTES.length - 1 - idx) * 55;
              const closeDelayMs = idx * 42;

              return (
                <li
                  key={route.path}
                  style={{
                    opacity: menuOpen ? 1 : 0,
                    transform: menuOpen
                      ? 'translate3d(0, 0, 0)'
                      : isClosing
                        ? 'translate3d(0, -16px, 0)'
                        : 'translate3d(0, 18px, 0)',
                    filter: menuOpen ? 'blur(0px)' : isClosing ? 'blur(7px)' : 'blur(8px)',
                    transition: menuOpen
                      ? `transform 620ms cubic-bezier(0.16, 1, 0.3, 1) ${openDelayMs}ms, opacity 540ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms, filter 600ms cubic-bezier(0.22, 1, 0.36, 1) ${openDelayMs}ms`
                      : isClosing
                        ? `transform 380ms cubic-bezier(0.32, 0, 0.2, 1) ${closeDelayMs}ms, opacity 320ms cubic-bezier(0.32, 0, 0.2, 1) ${closeDelayMs}ms, filter 340ms cubic-bezier(0.32, 0, 0.2, 1) ${closeDelayMs}ms`
                        : 'none',
                    willChange: menuOpen || isClosing ? 'transform, opacity, filter' : 'auto',
                  }}
                  className="motion-reduce:!transform-none motion-reduce:!filter-none motion-reduce:!transition-opacity motion-reduce:!duration-150"
                >
                  <NavLink
                    to={route.path}
                    end={route.path === '/'}
                    tabIndex={menuOpen ? 0 : -1}
                    onClick={() => closeMenu()}
                    className={({ isActive }) =>
                      `group flex min-h-[68px] touch-manipulation items-baseline justify-between gap-6 py-4 pr-[10px] transition-colors duration-200 sm:min-h-[82px] sm:py-5 ${
                        isActive ? 'text-[#C7A2F2]' : 'text-[#F4F1F8] hover:text-[#C7A2F2]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span
                          className={`text-[clamp(1.75rem,4.8vw,3.35rem)] font-light leading-none tracking-[-0.025em] ${
                            isActive ? 'font-editorial font-normal' : ''
                          }`}
                        >
                          {route.navLabel}
                        </span>
                        <span className="font-numeral shrink-0 text-right text-[15px] tracking-[0.08em] text-[#A5A0AD] transition-colors duration-200 group-hover:text-[#C7A2F2]">
                          {route.chapterIndex}
                        </span>
                      </>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </>
  );
}
