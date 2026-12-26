import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ROUTES } from '../../data/routes';
import { useLanguage } from '../../context/LanguageContext';
import { LanguageSelector } from '../philosophy/LanguageSelector';
import { computeAutoHideVisibility } from '../../utils/navigation';

/**
 * Minimal frameless navigation:
 * - Only three crisp horizontal lines at top-right (zero brand text, zero container, zero border, zero divider).
 * - Touch target >= 44x44px (invisible).
 * - Smoothly auto-hides on scroll down and reveals on scroll up with threshold hysteresis.
 * - Animates cleanly into an elegant X symbol and opens an OLED-black full-screen editorial overlay.
 */
export function SiteHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [visible, setVisible] = useState(true);
  const location = useLocation();
  const { language, setLanguage } = useLanguage();

  const lastScrollYRef = useRef(0);
  const visibleRef = useRef(true);
  const menuOpenRef = useRef(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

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
    setMenuOpen(false);
    visibleRef.current = true;
    setVisible(true);
    lastScrollYRef.current = 0;
  }, [location.pathname]);

  // Escape key closes overlay and returns focus to hamburger trigger
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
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
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-controls="site-navigation-overlay"
        aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
        data-nav-visible={visible || menuOpen ? 'true' : 'false'}
        className={`fixed right-4 top-[calc(1rem+env(safe-area-inset-top,0px))] z-50 flex h-11 w-11 items-center justify-center bg-transparent transition-[transform,opacity] duration-[380ms] ease-[cubic-bezier(0.22,1,0.36,1)] focus:translate-y-0 focus:opacity-100 focus:pointer-events-auto sm:right-7 sm:top-[calc(1.5rem+env(safe-area-inset-top,0px))] ${
          visible || menuOpen
            ? 'translate-y-0 opacity-100 pointer-events-auto'
            : '-translate-y-4 opacity-0 pointer-events-none'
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

      {/* Full-screen minimal OLED editorial navigation overlay */}
      <div
        id="site-navigation-overlay"
        role="dialog"
        aria-modal="true"
        aria-label="Site navigation"
        aria-hidden={!menuOpen}
        className={`philosophy-container fixed inset-0 z-40 flex flex-col overflow-y-auto bg-[#000000] pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1.75rem+env(safe-area-inset-bottom,0px))] transition-[opacity,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:pt-[calc(1.5rem+env(safe-area-inset-top,0px))] sm:pb-[calc(2.5rem+env(safe-area-inset-bottom,0px))] ${
          menuOpen ? 'visible opacity-100' : 'invisible pointer-events-none opacity-0'
        }`}
      >
        {/* Single top utility row: LANGUAGE EN | ID on the left, fixed X close icon on the right */}
        <div className="philosophy-type flex min-h-[44px] w-full items-center justify-between gap-4">
          <div className="inline-flex items-center gap-3">
            <span className="text-[10.5px] font-light uppercase leading-none tracking-[0.22em] text-[#8C8794]">
              Language
            </span>
            <LanguageSelector
              language={language}
              onChange={setLanguage}
              label="Site reading language"
              tabIndex={menuOpen ? 0 : -1}
            />
          </div>
          {/* Structural clearance slot aligned pixel-for-pixel with the fixed X close control */}
          <div className="h-11 w-11 shrink-0" aria-hidden="true" />
        </div>

        <nav
          aria-label="Primary navigation"
          className="philosophy-type mt-8 w-full sm:mt-12 lg:my-auto lg:mx-auto lg:max-w-[960px] lg:py-8"
        >
          <ul className="divide-y divide-[rgba(180,180,190,0.10)] border-y border-[rgba(180,180,190,0.10)]">
            {ROUTES.map((route) => (
              <li key={route.path}>
                <NavLink
                  to={route.path}
                  end={route.path === '/'}
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `group flex min-h-[68px] items-baseline justify-between gap-6 py-4 transition-colors duration-200 sm:min-h-[82px] sm:py-5 ${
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
                      <span className="font-numeral text-[15px] tracking-[0.08em] text-[#A5A0AD] transition-colors duration-200 group-hover:text-[#C7A2F2]">
                        {route.chapterIndex}
                      </span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
