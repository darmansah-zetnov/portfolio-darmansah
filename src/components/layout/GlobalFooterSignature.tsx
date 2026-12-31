import { useLocation } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { isSpecialistReturnRoute } from '../../utils/globalTransition';

/**
 * Single global persistent fixed footer signature shared across every route
 * (/, /leadership, /engineering, /innovation, /philosophy).
 *
 * Uses exact symmetrical edge tokens (--page-edge-bottom, --page-gutter-left,
 * --page-gutter-right) and mirrors SiteHeader's theme polarity so contrast
 * stays consistent without adding dividers, cards, or shadows.
 */
export function GlobalFooterSignature() {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const isHomeRoute = pathname === '/';
  const isSpecialistRoute = isSpecialistReturnRoute(pathname);
  const useLightInk = (isHomeRoute || isSpecialistRoute) && theme === 'light';

  const textClass = useLightInk
    ? isSpecialistRoute
      ? 'text-[#171717]'
      : 'text-[#09090B]'
    : 'text-[#FFFFFF]';

  return (
    <footer
      aria-label="Portfolio edition and attribution"
      data-global-footer="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-30 pb-[var(--page-edge-bottom)] pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]"
    >
      <div
        className={`type-nav flex w-full flex-row items-baseline justify-between gap-4 text-[10.5px] font-medium leading-none tracking-[0.06em] transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-[11px] ${textClass}`}
      >
        <span className="whitespace-nowrap">© 2027 EDITION</span>
        <span className="whitespace-nowrap">JAMALUDIN DARMANSAH</span>
      </div>
    </footer>
  );
}
