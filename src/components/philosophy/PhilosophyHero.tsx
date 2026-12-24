import { ArrowDown } from 'lucide-react';
import { PHILOSOPHY_HERO, type SculptureKey } from '../../data/philosophy';

interface PhilosophyHeroProps {
  registerAnchor: (key: SculptureKey, el: HTMLDivElement | null) => void;
  webglFallback: boolean;
}

export function PhilosophyHero({ registerAnchor, webglFallback }: PhilosophyHeroProps) {
  return (
    <section
      aria-label="The Philosophy cover"
      className="relative mx-auto flex min-h-[100svh] max-w-[1360px] snap-start flex-col justify-center border-b border-white/[0.08] px-5 pb-12 pt-14 sm:px-8 sm:pb-16 sm:pt-16 lg:px-12 lg:py-20"
    >
      <div className="grid items-center gap-8 sm:gap-10 lg:grid-cols-12 lg:gap-12">
        {/* Editorial Cover Typography matching attached reference */}
        <div className="relative z-10 order-2 lg:order-1 lg:col-span-7">
          <p className="mb-4 text-[12px] font-medium uppercase tracking-[0.22em] text-[#C7A2F2] sm:mb-6">
            {PHILOSOPHY_HERO.eyebrow}
          </p>

          <h1 className="text-[clamp(2.75rem,6.8vw,5.4rem)] font-light leading-[1.02] tracking-[-0.03em] text-[#F4F1F8]">
            {PHILOSOPHY_HERO.headlineLead}{' '}
            <span className="philosophy-subtitle block sm:inline">
              {PHILOSOPHY_HERO.headlineEmphasis}
            </span>
          </h1>

          <p className="mt-6 max-w-[52ch] text-[15px] leading-[1.78] text-[#A5A0AD] sm:mt-7 sm:text-[17px]">
            {PHILOSOPHY_HERO.tagline}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-6 border-t border-white/[0.08] pt-5 sm:mt-10 sm:pt-6">
            <span className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#A5A0AD]">
              {PHILOSOPHY_HERO.supportingLabel}
            </span>

            <a
              href="#preface"
              className="group inline-flex min-h-[38px] items-center gap-2 text-[12px] font-medium tracking-[0.12em] text-[#F4F1F8] transition-colors duration-200 hover:text-[#C7A2F2]"
            >
              <span>Continue reading</span>
              <ArrowDown
                className="h-3.5 w-3.5 text-[#C7A2F2] transition-transform duration-200 group-hover:translate-y-0.5"
                strokeWidth={1.6}
              />
            </a>
          </div>
        </div>

        {/* Seamless borderless 3D sculpture slot integrated into pure OLED black */}
        <div className="order-1 flex justify-center lg:order-2 lg:col-span-5 lg:justify-end">
          <div
            ref={(el) => registerAnchor('hero', el)}
            data-sculpture-anchor="hero"
            className="relative h-[290px] w-[290px] sm:h-[370px] sm:w-[370px] lg:h-[460px] lg:w-[460px]"
            aria-hidden="true"
          >
            {webglFallback && (
              <svg viewBox="0 0 240 240" className="h-full w-full" aria-hidden="true">
                <defs>
                  <radialGradient id="heroOrbFallback" cx="35%" cy="32%" r="68%">
                    <stop offset="0%" stopColor="#F0B28F" stopOpacity="0.9" />
                    <stop offset="35%" stopColor="#C13CEB" stopOpacity="0.88" />
                    <stop offset="70%" stopColor="#5223B5" stopOpacity="0.82" />
                    <stop offset="100%" stopColor="#140842" stopOpacity="0.9" />
                  </radialGradient>
                </defs>
                <circle cx="120" cy="120" r="78" fill="none" stroke="url(#heroOrbFallback)" strokeWidth="26" />
                <ellipse cx="120" cy="120" rx="88" ry="38" transform="rotate(-32 120 120)" fill="none" stroke="#C7A2F2" strokeOpacity="0.4" strokeWidth="1.5" />
              </svg>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
