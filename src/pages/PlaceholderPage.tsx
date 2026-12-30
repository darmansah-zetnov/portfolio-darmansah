import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { PLACEHOLDER_CONTENT, ROUTES, type RoutePath } from '../data/routes';
import { useGlobalTransition } from '../context/GlobalTransitionContext';
import { buildHomeReturnState } from '../utils/globalTransition';

interface PlaceholderPageProps {
  routePath: Exclude<RoutePath, '/philosophy'>;
}

export function PlaceholderPage({ routePath }: PlaceholderPageProps) {
  const content = PLACEHOLDER_CONTENT[routePath];
  const isHome = routePath === '/';
  const { createLinkClickHandler, markDestinationReady } = useGlobalTransition();
  const homeReturnState = buildHomeReturnState(routePath);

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
    <section
      className="mx-auto flex min-h-[calc(100vh-14rem)] max-w-[1360px] flex-col justify-between px-5 pb-20 pt-16 sm:px-8 sm:pt-24 lg:px-12 lg:pt-28"
      data-page-status="phase-01-placeholder"
    >
      <div className="max-w-3xl">
        <div className="mb-8 flex items-center gap-3 text-[12px] text-[#A5A0AD]">
          <span className="type-meta text-[12px] tracking-[0.06em] text-[#F4F1F8]">
            {content.index}
          </span>
          <span aria-hidden="true">·</span>
          <span className="type-meta text-[11px] tracking-[0.08em]">{content.eyebrow}</span>
        </div>

        <h1 className="type-display text-[clamp(2.25rem,5.5vw,4.35rem)] font-normal leading-[1.04] tracking-[-0.024em] text-[#F4F1F8]">
          {content.heading}{' '}
          <span className="font-mono italic font-normal text-[#F4F1F8]">
            {content.headingEmphasis}
          </span>
        </h1>

        <p className="type-body mt-8 max-w-[60ch] text-[#A5A0AD]">
          {content.summary}
        </p>

        <div className="mt-10 flex flex-wrap items-center gap-6">
          <Link
            to={content.primaryCtaTo}
            onClick={createLinkClickHandler(content.primaryCtaTo)}
            className="type-control group inline-flex min-h-[44px] items-center gap-2.5 border border-white/[0.22] bg-[#0B0B0F] px-6 py-2.5 text-[11.5px] font-medium tracking-[0.06em] text-[#F4F1F8] transition-colors duration-200 hover:border-[#F4F1F8] hover:bg-white/[0.06]"
          >
            <span>{content.primaryCtaLabel}</span>
            <ArrowUpRight
              className="h-4 w-4 text-[#F4F1F8] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              strokeWidth={1.6}
            />
          </Link>

          {!isHome && (
            <Link
              to="/"
              state={homeReturnState}
              onClick={createLinkClickHandler('/', {
                state: homeReturnState,
                preserveExplicitState: true,
              })}
              className="type-control inline-flex min-h-[44px] items-center text-[11.5px] font-medium tracking-[0.06em] text-[#A5A0AD] transition-colors duration-200 hover:text-[#F4F1F8]"
            >
              Return Home
            </Link>
          )}
        </div>
      </div>

      <div className="mt-20 pt-2 lg:mt-28 lg:pt-4">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-start">
          <p className="type-body max-w-sm text-[13px] leading-[1.65] text-[#A5A0AD]/90 lg:col-span-4">
            {content.note}
          </p>

          <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:col-span-8">
            {isHome
              ? ROUTES.filter((route) => route.path !== '/').map((route) => {
                  const area = content.focusAreas.find(
                    (item) => item.label.toLowerCase() === route.navLabel.toLowerCase()
                  );
                  return (
                    <Link
                      key={route.path}
                      to={route.path}
                      onClick={createLinkClickHandler(route.path)}
                      className="group flex flex-col gap-1.5 border-b border-white/[0.12] pb-5 transition-colors duration-200 hover:border-white/[0.4]"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-[15px] font-medium text-[#F4F1F8] transition-colors duration-200 group-hover:text-white">
                          {route.navLabel}
                        </span>
                        <span className="type-meta text-[11px] text-[#A5A0AD]">
                          {route.chapterIndex}
                          {route.status === 'active' ? ' · Open' : ''}
                        </span>
                      </div>
                      <p className="text-[13px] leading-relaxed text-[#A5A0AD]">
                        {area?.description ?? route.pageLabel}
                      </p>
                    </Link>
                  );
                })
              : content.focusAreas.map((area) => (
                  <div
                    key={area.label}
                    className="flex flex-col gap-1.5 border-b border-white/[0.08] pb-5"
                  >
                    <h2 className="text-[15px] font-medium text-[#F4F1F8]">{area.label}</h2>
                    <p className="text-[13px] leading-relaxed text-[#A5A0AD]">
                      {area.description}
                    </p>
                  </div>
                ))}
          </div>
        </div>
      </div>
    </section>
  );
}
