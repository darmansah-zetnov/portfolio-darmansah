import { ArrowUpRight } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { ROUTES, SITE_NAME, type RoutePath } from '../../data/routes';
import { useLanguage } from '../../context/LanguageContext';
import type { LanguageCode } from '../../data/philosophy';

interface ContactLinkConfig {
  id: 'linkedin' | 'github' | 'dealls' | 'email' | 'instagram' | 'x';
  label: string;
  href: string;
  external: boolean;
}

/**
 * Verified contact & social destinations in exact editorial order.
 * Keep unconfigured entries empty so they stay hidden without dead or invented links.
 * Email remains disabled until an official personal domain email is configured.
 */
const CONTACT_LINKS: ContactLinkConfig[] = [
  { id: 'linkedin', label: 'LinkedIn', href: '', external: true },
  { id: 'github', label: 'GitHub', href: '', external: true },
  { id: 'dealls', label: 'Dealls', href: '', external: true },
  { id: 'email', label: 'Email', href: '', external: false },
  { id: 'instagram', label: 'Instagram', href: '', external: true },
  { id: 'x', label: 'X', href: '', external: true },
];

function isValidContactHref(item: ContactLinkConfig): boolean {
  const value = item.href.trim();
  if (!value || value === '#') return false;
  if (item.id === 'email') {
    return /^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(value);
  }
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value);
}

interface FooterCopy {
  editionLabel: string;
  description: string;
  indexHeading: string;
  contactHeading: string;
  navAriaLabel: string;
  contactAriaLabel: string;
  externalLinkHint: string;
  copyright: string;
  routeLabels: Record<RoutePath, string>;
}

const FOOTER_COPY: Record<LanguageCode, FooterCopy> = {
  en: {
    editionLabel: 'PORTFOLIO 2026 EDITION',
    description:
      'A personal portfolio structured around leadership, engineering, innovation, and personal philosophy.',
    indexHeading: 'Index',
    contactHeading: 'Contact',
    navAriaLabel: 'Footer navigation',
    contactAriaLabel: 'Contact links',
    externalLinkHint: 'opens in a new tab',
    copyright: `© 2026 ${SITE_NAME}`,
    routeLabels: {
      '/': 'Home',
      '/leadership': 'Leadership',
      '/engineering': 'Engineering',
      '/innovation': 'Innovation',
      '/philosophy': 'Philosophy',
    },
  },
  id: {
    editionLabel: 'PORTFOLIO 2026 EDITION',
    description:
      'Portofolio pribadi yang disusun melalui kepemimpinan, rekayasa, inovasi, dan filosofi pribadi.',
    indexHeading: 'Indeks',
    contactHeading: 'Kontak',
    navAriaLabel: 'Navigasi catatan kaki',
    contactAriaLabel: 'Tautan kontak',
    externalLinkHint: 'terbuka di tab baru',
    copyright: `© 2026 ${SITE_NAME}`,
    routeLabels: {
      '/': 'Beranda',
      '/leadership': 'Kepemimpinan',
      '/engineering': 'Rekayasa',
      '/innovation': 'Inovasi',
      '/philosophy': 'Filosofi',
    },
  },
};

export function SiteFooter() {
  const { language } = useLanguage();
  const copy = FOOTER_COPY[language];
  const visibleContacts = CONTACT_LINKS.filter(
    (item) => item.id !== 'email' || isValidContactHref(item)
  );

  return (
    <footer className="philosophy-type relative z-20 bg-[#000000] text-[#F4F1F8]">
      <div className="philosophy-container mx-auto max-w-[1440px] pb-[max(clamp(2.5rem,5svh,3.5rem),calc(2rem+env(safe-area-inset-bottom,0px)))] pt-[clamp(3.5rem,7svh,5.5rem)]">
        {/* Top editorial metadata line */}
        <p className="whitespace-nowrap text-[11px] font-medium leading-none tracking-[0.14em] text-[#A5A0AD] tabular-nums">
          {copy.editionLabel}
        </p>

        {/* Preserved personal identity area */}
        <div className="mt-6 sm:mt-7 md:mt-8">
          <p className="philosophy-heading text-[clamp(2.5rem,5.2vw,4.5rem)] font-light leading-[0.98] tracking-[-0.035em] text-[#F4F1F8]">
            <span className="block">Jamaludin</span>
            <span className="block">Darmansah</span>
          </p>
          <p className="mt-5 max-w-[42ch] text-[clamp(0.875rem,0.16vw+0.84rem,0.9375rem)] font-light leading-[1.65] tracking-[-0.006em] text-[#A5A0AD] sm:mt-6">
            {copy.description}
          </p>
        </div>

        {/* Two-column editorial layout directly beneath personal identity */}
        <div className="mt-12 grid grid-cols-1 gap-y-10 min-[400px]:grid-cols-2 min-[400px]:gap-x-6 sm:mt-14 sm:gap-x-12 md:mt-16 md:grid-cols-12 md:items-start md:gap-x-12 lg:gap-x-16">
          {/* Left column: vertical publication Index */}
          <div className="md:col-span-6 lg:col-span-5">
            <p className="philosophy-heading text-[clamp(1.25rem,1.2vw,1.5rem)] font-light leading-[1.15] tracking-[-0.02em] text-[#F4F1F8]">
              {copy.indexHeading}
            </p>

            <nav aria-label={copy.navAriaLabel} className="mt-5 sm:mt-6">
              <ul className="flex flex-col gap-y-2">
                {ROUTES.map((route) => {
                  const label = copy.routeLabels[route.path];
                  return (
                    <li key={route.path}>
                      <NavLink
                        to={route.path}
                        end={route.path === '/'}
                        aria-label={`${route.chapterIndex} ${label}`}
                        className={({ isActive }) =>
                          `group inline-grid min-h-[36px] touch-manipulation grid-cols-[1.5rem_auto] items-baseline gap-x-3.5 py-1 transition-colors duration-200 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[#C7A2F2] sm:grid-cols-[1.75rem_auto] sm:gap-x-4 ${
                            isActive
                              ? 'text-[#C7A2F2]'
                              : 'text-[#F4F1F8] hover:text-[#C7A2F2] active:text-[#7027E8]'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span
                              className={`font-numeral text-[12px] leading-none tracking-[0.06em] transition-colors duration-200 ${
                                isActive
                                  ? 'text-[#C7A2F2]/90'
                                  : 'text-[#A5A0AD]/75 group-hover:text-[#C7A2F2]/90 group-active:text-[#7027E8]'
                              }`}
                            >
                              {route.chapterIndex}
                            </span>
                            <span className="whitespace-nowrap text-[clamp(0.9375rem,0.18vw+0.88rem,1.0625rem)] font-light leading-[1.3] tracking-[-0.012em]">
                              {label}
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

          {/* Right column: editorial Contact list */}
          <div className="md:col-span-6 lg:col-span-5">
            <p className="philosophy-heading text-[clamp(1.25rem,1.2vw,1.5rem)] font-light leading-[1.15] tracking-[-0.02em] text-[#F4F1F8]">
              {copy.contactHeading}
            </p>

            <nav aria-label={copy.contactAriaLabel} className="mt-5 sm:mt-6">
              <ul className="flex flex-col gap-y-2">
                {visibleContacts.map((item) => {
                  const isActiveLink = isValidContactHref(item);
                  return (
                    <li key={item.id}>
                      {isActiveLink ? (
                        <a
                          href={item.href}
                          target={item.external ? '_blank' : undefined}
                          rel={item.external ? 'noopener noreferrer' : undefined}
                          aria-label={
                            item.external ? `${item.label} (${copy.externalLinkHint})` : item.label
                          }
                          className="group inline-flex min-h-[36px] touch-manipulation items-center gap-1.5 py-1 text-[clamp(0.9375rem,0.18vw+0.88rem,1.0625rem)] font-light leading-[1.3] tracking-[-0.012em] text-[#B8B8B8] opacity-100 transition-colors duration-200 hover:text-[#C7A2F2] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[#C7A2F2] active:text-[#7027E8]"
                        >
                          <span className="whitespace-nowrap">{item.label}</span>
                          <ArrowUpRight
                            aria-hidden="true"
                            strokeWidth={1.5}
                            className="h-3.5 w-3.5 shrink-0 text-[#B8B8B8] opacity-100 transition-colors duration-200 group-hover:text-[#C7A2F2] group-active:text-[#7027E8]"
                          />
                        </a>
                      ) : (
                        <span
                          aria-disabled="true"
                          className="inline-flex min-h-[36px] select-none items-center py-1 text-[clamp(0.9375rem,0.18vw+0.88rem,1.0625rem)] font-light leading-[1.3] tracking-[-0.012em] text-[#B8B8B8] opacity-100"
                        >
                          {item.label}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </nav>
          </div>
        </div>

        {/* Bottom colophon copyright */}
        <p className="mt-12 text-[12px] font-light leading-none tracking-[0.01em] text-[#A5A0AD]/75 sm:mt-14 md:mt-16 lg:mt-20">
          {copy.copyright}
        </p>
      </div>
    </footer>
  );
}
