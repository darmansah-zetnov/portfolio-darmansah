import { useEffect, useRef } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PLACEHOLDER_CONTENT, ROUTES, type RoutePath } from '../data/routes';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { ImmersivePortrait } from '../components/home/ImmersivePortrait';
import type { LanguageCode } from '../data/philosophy';

gsap.registerPlugin(ScrollTrigger);

interface HomeCopy {
  eyebrow: string;
  statement: string;
  supporting: string;
  primaryCta: string;
  secondaryCta: string;
  portraitAlt: string;
  dimensionsLabel: string;
  dimensionsHeading: string;
  dimensionsLead: string;
  cybersecurityNote: string;
  closingLabel: string;
  closingTitle: string;
  closingCta: string;
  dimensionDescriptions: Record<Exclude<RoutePath, '/'>, string>;
}

const HOME_COPY: Record<LanguageCode, HomeCopy> = {
  en: {
    eyebrow: PLACEHOLDER_CONTENT['/'].eyebrow,
    statement:
      'Leadership, engineering, and innovation—grounded in an evolving personal philosophy.',
    supporting:
      'A quiet digital identity built around thoughtful execution, systems clarity, and the thinking beneath meaningful work.',
    primaryCta: PLACEHOLDER_CONTENT['/'].primaryCtaLabel,
    secondaryCta: 'Explore dimensions',
    portraitAlt: 'Studio portrait of Jamaludin Darmansah',
    dimensionsLabel: 'FOUR DIMENSIONS',
    dimensionsHeading: 'One identity, viewed from four disciplines.',
    dimensionsLead: PLACEHOLDER_CONTENT['/'].summary,
    cybersecurityNote:
      'Within the ongoing engineering and innovation journey, independent learning also explores cybersecurity fundamentals through Hack The Box and TryHackMe.',
    closingLabel: 'ACTIVE CHAPTER',
    closingTitle: 'The Mind Behind the Work',
    closingCta: 'Enter Philosophy',
    dimensionDescriptions: {
      '/leadership': PLACEHOLDER_CONTENT['/'].focusAreas[0].description,
      '/engineering': PLACEHOLDER_CONTENT['/'].focusAreas[1].description,
      '/innovation': PLACEHOLDER_CONTENT['/'].focusAreas[2].description,
      '/philosophy': PLACEHOLDER_CONTENT['/'].focusAreas[3].description,
    },
  },
  id: {
    eyebrow: 'Portofolio Pribadi',
    statement:
      'Kepemimpinan, rekayasa, dan inovasi—yang berakar pada filosofi pribadi yang terus berkembang.',
    supporting:
      'Identitas digital yang dibangun secara tenang melalui eksekusi yang matang, kejernihan sistem, dan cara berpikir di balik karya yang bermakna.',
    primaryCta: 'Jelajahi Filosofi',
    secondaryCta: 'Lihat dimensi',
    portraitAlt: 'Potret studio Jamaludin Darmansah',
    dimensionsLabel: 'EMPAT DIMENSI',
    dimensionsHeading: 'Satu identitas, dilihat dari empat disiplin.',
    dimensionsLead:
      'Identitas digital yang tersusun melalui tiga dimensi profesional—kepemimpinan, rekayasa, dan inovasi—berdampingan dengan filosofi pribadi yang menjelaskan pemikiran di balik setiap pekerjaan.',
    cybersecurityNote:
      'Sebagai bagian dari perjalanan rekayasa dan inovasi yang terus berlangsung, proses belajar mandiri juga mencakup dasar-dasar keamanan siber melalui Hack The Box dan TryHackMe.',
    closingLabel: 'BAB AKTIF',
    closingTitle: 'Pemikiran di Balik Karya',
    closingCta: 'Masuk ke Filosofi',
    dimensionDescriptions: {
      '/leadership': 'Operasional toko, koordinasi tim, dan tanggung jawab operasional sehari-hari.',
      '/engineering': 'Cara berpikir teknis, perspektif sistem, dan pemecahan masalah terstruktur.',
      '/innovation': 'Mengeksplorasi kemungkinan, menyikapi perubahan, dan eksperimen yang terukur.',
      '/philosophy': 'Sepuluh prinsip yang terus berkembang dalam lima bab tematik.',
    },
  },
};

const DIMENSION_ROUTES = ROUTES.filter(
  (route): route is (typeof ROUTES)[number] & { path: Exclude<RoutePath, '/'> } =>
    route.path !== '/'
);

export function HomePage() {
  const { language } = useLanguage();
  const { theme } = useTheme();
  const copy = HOME_COPY[language];
  const isLight = theme === 'light';

  const heroRef = useRef<HTMLElement | null>(null);
  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const dimensionsRef = useRef<HTMLElement | null>(null);

  // Subtle editorial entrance for typography & dimensions rows (respects reduced motion)
  useEffect(() => {
    const heroCopy = heroCopyRef.current;
    const dimensionsEl = dimensionsRef.current;
    if (!heroCopy) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const heroItems = heroCopy.querySelectorAll('[data-hero-reveal]');
      gsap.fromTo(
        heroItems,
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.85,
          stagger: 0.08,
          delay: 0.14,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );

      if (dimensionsEl) {
        const rows = dimensionsEl.querySelectorAll('[data-dimension-reveal]');
        gsap.fromTo(
          rows,
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            stagger: 0.07,
            ease: 'power3.out',
            clearProps: 'transform',
            scrollTrigger: {
              trigger: dimensionsEl,
              start: 'top 78%',
              once: true,
            },
          }
        );
      }
    });

    return () => {
      ctx.revert();
    };
  }, []);

  const surfaceClass = isLight
    ? 'bg-[#EFF4F8] text-[#0D0F14]'
    : 'bg-[#000000] text-[#F4F1F8]';
  const mutedClass = isLight ? 'text-[#4A5260]' : 'text-[#A5A0AD]';
  const subtleClass = isLight ? 'text-[#5C6472]' : 'text-[#8B8694]';
  const hairlineClass = isLight ? 'border-[#0D0F14]/12' : 'border-[#F4F1F8]/12';
  const accentTextClass = isLight
    ? 'text-[#0D0F14] hover:text-[#4A5260]'
    : 'text-[#F4F1F8] hover:text-[#C7A2F2]';
  const linkBorderClass = isLight
    ? 'border-[#0D0F14]/35 hover:border-[#0D0F14]'
    : 'border-[#F4F1F8]/35 hover:border-[#C7A2F2]';

  return (
    <div
      data-home-theme={theme}
      className={`philosophy-type min-h-screen w-full overflow-x-clip transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${surfaceClass}`}
    >
      {/* SECTION 01: Hero — Immersive Digital Identity */}
      <section
        ref={heroRef}
        aria-label={copy.eyebrow}
        className="relative flex min-h-[100svh] w-full flex-col justify-center pb-14 pt-[calc(5.25rem+env(safe-area-inset-top,0px))] sm:pb-20 lg:pb-16 lg:pt-[calc(4.5rem+env(safe-area-inset-top,0px))]"
      >
        <div className="philosophy-container mx-auto grid w-full max-w-[1440px] grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10 xl:gap-14">
          {/* Editorial Identity Hierarchy */}
          <div
            ref={heroCopyRef}
            className="order-1 flex flex-col items-start lg:order-1 lg:col-span-6 lg:pr-4 xl:col-span-5"
          >
            <p
              data-hero-reveal
              className={`inline-flex items-center gap-2.5 text-[11px] font-medium uppercase leading-none tracking-[0.16em] tabular-nums transition-colors duration-[620ms] ${subtleClass}`}
            >
              <span>00</span>
              <span aria-hidden="true" className="opacity-45">
                /
              </span>
              <span>{copy.eyebrow}</span>
            </p>

            <h1
              data-hero-reveal
              className="philosophy-heading mt-5 text-[clamp(3.1rem,8.4vw,6.15rem)] font-light leading-[0.93] tracking-[-0.04em] sm:mt-6"
            >
              <span className="block">{PLACEHOLDER_CONTENT['/'].heading}</span>
              <span className="block">{PLACEHOLDER_CONTENT['/'].headingEmphasis}</span>
            </h1>

            {/* Desktop supporting copy & CTAs (stacked below portrait on mobile for clean visual rhythm) */}
            <div className="hidden lg:block">
              <p
                data-hero-reveal
                className={`mt-8 max-w-[38ch] text-[clamp(1.0625rem,1.2vw,1.25rem)] font-light leading-[1.52] tracking-[-0.015em] transition-colors duration-[620ms] ${
                  isLight ? 'text-[#1D222B]' : 'text-[#E7E3EC]'
                }`}
              >
                {copy.statement}
              </p>

              <p
                data-hero-reveal
                className={`mt-4 max-w-[42ch] text-[15px] font-light leading-[1.68] tracking-[-0.005em] transition-colors duration-[620ms] ${mutedClass}`}
              >
                {copy.supporting}
              </p>

              <div data-hero-reveal className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-4">
                <Link
                  to="/philosophy"
                  className={`group inline-flex min-h-[44px] items-center gap-2.5 whitespace-nowrap border-b pb-1 text-[14.5px] font-normal tracking-[-0.01em] transition-[color,border-color] duration-200 ${accentTextClass} ${linkBorderClass}`}
                >
                  <span>{copy.primaryCta}</span>
                  <ArrowRight
                    aria-hidden="true"
                    strokeWidth={1.5}
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  />
                </Link>

                <a
                  href="#dimensions"
                  className={`group inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap text-[14px] font-light tracking-[-0.01em] transition-colors duration-200 ${mutedClass} ${
                    isLight ? 'hover:text-[#0D0F14]' : 'hover:text-[#F4F1F8]'
                  }`}
                >
                  <span>{copy.secondaryCta}</span>
                  <ArrowDownRight
                    aria-hidden="true"
                    strokeWidth={1.5}
                    className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-y-0.5 group-hover:translate-x-0.5"
                  />
                </a>
              </div>
            </div>
          </div>

          {/* Central Living Portrait Stage */}
          <div className="order-2 w-full lg:order-2 lg:col-span-6 xl:col-span-7">
            <ImmersivePortrait
              theme={theme}
              scrollTriggerRef={heroRef}
              alt={copy.portraitAlt}
            />
          </div>

          {/* Mobile/Tablet supporting copy & CTAs positioned cleanly below the portrait */}
          <div className="order-3 flex flex-col items-start lg:hidden">
            <p
              className={`max-w-[38ch] text-[clamp(1.0625rem,3vw,1.25rem)] font-light leading-[1.52] tracking-[-0.015em] transition-colors duration-[620ms] ${
                isLight ? 'text-[#1D222B]' : 'text-[#E7E3EC]'
              }`}
            >
              {copy.statement}
            </p>

            <p
              className={`mt-3.5 max-w-[44ch] text-[14.5px] font-light leading-[1.68] tracking-[-0.005em] transition-colors duration-[620ms] ${mutedClass}`}
            >
              {copy.supporting}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3">
              <Link
                to="/philosophy"
                className={`group inline-flex min-h-[44px] items-center gap-2.5 whitespace-nowrap border-b pb-1 text-[14.5px] font-normal tracking-[-0.01em] transition-[color,border-color] duration-200 ${accentTextClass} ${linkBorderClass}`}
              >
                <span>{copy.primaryCta}</span>
                <ArrowRight
                  aria-hidden="true"
                  strokeWidth={1.5}
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                />
              </Link>

              <a
                href="#dimensions"
                className={`group inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap text-[14px] font-light tracking-[-0.01em] transition-colors duration-200 ${mutedClass} ${
                  isLight ? 'hover:text-[#0D0F14]' : 'hover:text-[#F4F1F8]'
                }`}
              >
                <span>{copy.secondaryCta}</span>
                <ArrowDownRight
                  aria-hidden="true"
                  strokeWidth={1.5}
                  className="h-3.5 w-3.5"
                />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 02: Identity Statement & Four Dimensions */}
      <section
        id="dimensions"
        ref={dimensionsRef}
        aria-labelledby="dimensions-heading"
        className={`relative z-10 w-full border-t py-20 transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:py-28 lg:py-32 ${hairlineClass}`}
      >
        <div className="philosophy-container mx-auto max-w-[1440px]">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
            <div data-dimension-reveal className="lg:col-span-5">
              <p
                className={`text-[11px] font-medium uppercase leading-none tracking-[0.16em] tabular-nums transition-colors duration-[620ms] ${subtleClass}`}
              >
                {copy.dimensionsLabel}
              </p>
              <h2
                id="dimensions-heading"
                className="philosophy-heading mt-5 max-w-[18ch] text-[clamp(2rem,3.6vw,3.15rem)] font-light leading-[1.08] tracking-[-0.03em]"
              >
                {copy.dimensionsHeading}
              </h2>
            </div>

            <div data-dimension-reveal className="flex flex-col justify-end lg:col-span-7 lg:pl-8">
              <p
                className={`max-w-[54ch] text-[clamp(0.975rem,1.15vw,1.125rem)] font-light leading-[1.72] tracking-[-0.008em] transition-colors duration-[620ms] ${mutedClass}`}
              >
                {copy.dimensionsLead}
              </p>
              <p
                className={`mt-5 max-w-[54ch] text-[14px] font-light leading-[1.68] transition-colors duration-[620ms] ${subtleClass}`}
              >
                {copy.cybersecurityNote}
              </p>
            </div>
          </div>

          {/* Hairline-ruled editorial index rows — zero cards, zero pills */}
          <div className={`mt-14 border-t sm:mt-20 ${hairlineClass}`}>
            {DIMENSION_ROUTES.map((route) => {
              const isActiveChapter = route.status === 'active';
              return (
                <Link
                  key={route.path}
                  to={route.path}
                  data-dimension-reveal
                  className={`group grid grid-cols-1 gap-3 border-b py-7 transition-colors duration-200 sm:py-9 md:grid-cols-12 md:items-baseline md:gap-6 ${hairlineClass} ${
                    isLight ? 'hover:bg-[#0D0F14]/[0.025]' : 'hover:bg-[#F4F1F8]/[0.025]'
                  }`}
                >
                  <span
                    className={`font-numeral text-[13px] tracking-[0.08em] tabular-nums transition-colors duration-200 md:col-span-1 ${subtleClass}`}
                  >
                    {route.chapterIndex}
                  </span>

                  <span className="philosophy-heading flex items-baseline gap-3 text-[clamp(1.65rem,2.6vw,2.35rem)] font-light leading-[1.08] tracking-[-0.028em] md:col-span-4">
                    <span
                      className={`transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1.5 ${
                        isActiveChapter && !isLight ? 'text-[#F4F1F8]' : ''
                      }`}
                    >
                      {language === 'id'
                        ? route.path === '/leadership'
                          ? 'Kepemimpinan'
                          : route.path === '/engineering'
                            ? 'Rekayasa'
                            : route.path === '/innovation'
                              ? 'Inovasi'
                              : 'Filosofi'
                        : route.navLabel}
                    </span>
                  </span>

                  <span
                    className={`max-w-[46ch] text-[14.5px] font-light leading-[1.6] transition-colors duration-200 md:col-span-6 ${mutedClass}`}
                  >
                    {copy.dimensionDescriptions[route.path]}
                  </span>

                  <span className="flex items-center md:col-span-1 md:justify-end">
                    <ArrowUpRight
                      aria-hidden="true"
                      strokeWidth={1.5}
                      className={`h-4 w-4 transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${
                        isLight
                          ? 'text-[#5C6472] group-hover:text-[#0D0F14]'
                          : 'text-[#8B8694] group-hover:text-[#C7A2F2]'
                      }`}
                    />
                  </span>
                </Link>
              );
            })}
          </div>

          {/* Editorial step into the active Philosophy chapter */}
          <div
            data-dimension-reveal
            className="mt-16 flex flex-col items-start justify-between gap-6 sm:mt-24 sm:flex-row sm:items-end"
          >
            <div>
              <p
                className={`text-[11px] font-medium uppercase leading-none tracking-[0.16em] tabular-nums transition-colors duration-[620ms] ${subtleClass}`}
              >
                {copy.closingLabel}
              </p>
              <p className="philosophy-heading mt-3 text-[clamp(1.6rem,3vw,2.5rem)] font-light leading-[1.08] tracking-[-0.03em]">
                {copy.closingTitle}
              </p>
            </div>

            <Link
              to="/philosophy"
              className={`group inline-flex min-h-[44px] items-center gap-2.5 whitespace-nowrap border-b pb-1 text-[15px] font-normal tracking-[-0.01em] transition-[color,border-color] duration-200 ${accentTextClass} ${linkBorderClass}`}
            >
              <span>{copy.closingCta}</span>
              <ArrowRight
                aria-hidden="true"
                strokeWidth={1.5}
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
              />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
