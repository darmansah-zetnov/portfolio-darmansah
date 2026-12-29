import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { applyRouteMeta } from '../../utils/seo';
import { useTheme } from '../../context/ThemeContext';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';

interface SiteLayoutProps {
  children: ReactNode;
}

export function SiteLayout({ children }: SiteLayoutProps) {
  const { pathname } = useLocation();
  const { theme } = useTheme();
  const isHomeRoute = pathname === '/';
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

  return (
    <div
      className={`flex flex-col transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isHomeRoute
          ? 'h-[100svh] max-h-[100svh] overflow-hidden overscroll-none'
          : 'min-h-screen'
      } ${
        isHomeLight ? 'bg-[#F2F4F7] text-[#0D0F14]' : 'bg-[#000000] text-[#F4F1F8]'
      }`}
    >
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-[#0B0B0F] focus:px-4 focus:py-2 focus:text-sm focus:text-[#F4F1F8] focus:outline focus:outline-1 focus:outline-[#C7A2F2]"
      >
        Skip to content
      </a>
      <SiteHeader />
      <main id="main-content" className={isHomeRoute ? 'h-full flex-1 overflow-hidden' : 'flex-1'}>
        {children}
      </main>
      {!isHomeRoute && <SiteFooter />}
    </div>
  );
}
