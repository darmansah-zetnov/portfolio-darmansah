import { useEffect, type ReactNode } from 'react';
import { useGlobalTransition } from '../../context/GlobalTransitionContext';
import type { SpecialistReturnRoute } from '../../utils/globalTransition';

interface SpecialistPageLayoutProps {
  routePath: SpecialistReturnRoute;
  align?: 'center' | 'top';
  children: ReactNode;
}

/**
 * Shared ultra-clean monochromatic editorial layout for /leadership, /engineering, and /innovation.
 * Uses the exact horizontal gutter rhythm of the portfolio and notifies GlobalTransitionProvider on mount.
 */
export function SpecialistPageLayout({
  routePath,
  align = 'center',
  children,
}: SpecialistPageLayoutProps) {
  const { markDestinationReady } = useGlobalTransition();

  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        markDestinationReady(routePath);
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [markDestinationReady, routePath]);

  return (
    <article
      data-specialist-page={routePath.slice(1)}
      className={`philosophy-type flex min-h-[calc(100svh-5.75rem)] w-full flex-col ${
        align === 'top' ? 'justify-start' : 'justify-center'
      } bg-[var(--spec-bg)] text-[var(--spec-text-primary)] transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)]`}
    >
      <div className="philosophy-container mx-auto w-full max-w-[1440px] pb-[clamp(3rem,8svh,5.5rem)] pt-[calc(6.5rem+env(safe-area-inset-top,0px))] sm:pt-[calc(7.5rem+env(safe-area-inset-top,0px))]">
        {children}
      </div>
    </article>
  );
}
