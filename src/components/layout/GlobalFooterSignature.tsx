import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { isSpecialistReturnRoute } from '../../utils/globalTransition';

/**
 * Single global persistent fixed footer signature shared across every route
 * (/, /leadership, /engineering, /innovation, /philosophy).
 *
 * Uses exact symmetrical edge tokens (--global-footer-bottom-inset,
 * --page-gutter-left, --page-gutter-right), mirrors SiteHeader's exact
 * .type-nav typography and theme polarity, and measures its inner text row
 * height into --global-footer-height (without double-counting safe-area padding)
 * so scrollable content always reserves exact clearance above the fixed footer.
 */
export function GlobalFooterSignature() {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const isHomeRoute = pathname === '/';
  const isSpecialistRoute = isSpecialistReturnRoute(pathname);
  const useLightInk = (isHomeRoute || isSpecialistRoute) && theme === 'light';

  const textClass = useLightInk
    ? isSpecialistRoute
      ? 'text-[#171717]'
      : 'text-[#09090B]'
    : 'text-[#FFFFFF]';

  useEffect(() => {
    const el = contentRef.current;
    if (!el || typeof document === 'undefined') return;
    const root = document.documentElement;

    const applyHeight = (rawHeight: number) => {
      if (!Number.isFinite(rawHeight) || rawHeight <= 0) return;
      root.style.setProperty('--global-footer-height', `${Math.ceil(rawHeight)}px`);
    };

    const measure = () => {
      applyHeight(el.getBoundingClientRect().height);
    };

    measure();

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry) {
          measure();
          return;
        }
        const blockHeight = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
        applyHeight(blockHeight);
      });
      ro.observe(el);
    }

    const onResize = () => measure();
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('orientationchange', onResize, { passive: true });

    let disposed = false;
    const fonts = document.fonts;
    if (fonts?.ready) {
      fonts.ready
        .then(() => {
          if (!disposed) measure();
        })
        .catch(() => {});
    }

    return () => {
      disposed = true;
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      root.style.removeProperty('--global-footer-height');
    };
  }, []);

  return (
    <footer
      aria-label="Portfolio edition and attribution"
      data-global-footer="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 pb-[var(--global-footer-bottom-inset)] pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]"
    >
      <div
        ref={contentRef}
        className={`type-nav flex w-full flex-row items-baseline justify-between gap-4 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-[11px] ${textClass}`}
      >
        <span className="whitespace-nowrap">© 2027 EDITION</span>
        <span className="whitespace-nowrap">JAMALUDIN DARMANSAH</span>
      </div>
    </footer>
  );
}
