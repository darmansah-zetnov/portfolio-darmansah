import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { applyRouteMeta } from '../../utils/seo';
import { useTheme } from '../../context/ThemeContext';
import { isSpecialistReturnRoute } from '../../utils/globalTransition';
import { SiteHeader } from './SiteHeader';
import { GlobalFooterSignature } from './GlobalFooterSignature';

interface SiteLayoutProps {
  children: ReactNode;
}

export function SiteLayout({ children }: SiteLayoutProps) {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const isHomeRoute = pathname === '/';
  const isSpecialistRoute = isSpecialistReturnRoute(pathname);
  const isHomeLight = isHomeRoute && theme === 'light';

  useEffect(() => {
    applyRouteMeta(pathname);
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    if (!window.location.hash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [pathname]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (isSpecialistRoute) {
      root.setAttribute('data-specialist-route', 'true');
    } else {
      root.removeAttribute('data-specialist-route');
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute(
        'content',
        theme === 'light'
          ? isSpecialistRoute
            ? '#F4F4F6'
            : isHomeRoute
              ? '#F2F4F7'
              : '#000000'
          : '#000000'
      );
    }
  }, [isHomeRoute, isSpecialistRoute, theme]);

  const shellSurface = isSpecialistRoute
    ? 'specialist-theme bg-[var(--spec-bg)] text-[var(--spec-text-primary)]'
    : isHomeLight
      ? 'bg-[#F2F4F7] text-[#0D0F14]'
      : 'bg-[#000000] text-[#F4F1F8]';

  const skipLinkClass = isSpecialistRoute
    ? 'sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[var(--spec-surface)] focus:px-4 focus:py-2 focus:text-sm focus:text-[var(--spec-text-primary)] focus:outline focus:outline-1 focus:outline-[var(--spec-focus)]'
    : 'sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#0B0B0F] focus:px-4 focus:py-2 focus:text-sm focus:text-[#F4F1F8] focus:outline focus:outline-1 focus:outline-[#F4F1F8]';

  return (
    <div
      className={`flex flex-col transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isHomeRoute
          ? 'min-h-screen min-h-[100svh] overflow-x-clip overscroll-y-none'
          : 'min-h-screen'
      } ${shellSurface}`}
    >
      <a href="#main-content" className={skipLinkClass}>
        Skip to content
      </a>
      <SiteHeader />
      <main
        id="main-content"
        className={
          isHomeRoute
            ? 'flex flex-1 flex-col overflow-x-clip'
            : 'flex-1 pb-[var(--footer-clearance)]'
        }
      >
        {children}
      </main>
      <GlobalFooterSignature />
    </div>
  );
}
