import { Link } from 'react-router-dom';
import { ROUTES, SITE_NAME } from '../../data/routes';

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative z-20 snap-end border-t border-white/[0.08] bg-[#000000]">
      <div className="mx-auto flex max-w-[1360px] flex-col gap-8 px-5 py-12 sm:px-8 md:flex-row md:items-end md:justify-between lg:px-12">
        <div className="space-y-2">
          <p className="text-[15px] font-medium tracking-[-0.01em] text-[#F4F1F8]">
            {SITE_NAME}
          </p>
          <p className="max-w-md text-[13px] leading-relaxed text-[#A5A0AD]">
            A personal portfolio structured around leadership, engineering, innovation, and personal philosophy.
          </p>
        </div>

        <div className="flex flex-col gap-5 md:items-end">
          <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-6 gap-y-2">
            {ROUTES.map((route) => (
              <Link
                key={route.path}
                to={route.path}
                className="whitespace-nowrap text-[12px] uppercase tracking-[0.12em] text-[#A5A0AD] transition-colors duration-200 hover:text-[#F4F1F8]"
              >
                {route.navLabel}
              </Link>
            ))}
          </nav>
          <p className="text-[12px] text-[#A5A0AD]/80">
            © {year} {SITE_NAME}
          </p>
        </div>
      </div>
    </footer>
  );
}
