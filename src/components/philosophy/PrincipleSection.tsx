import {
  MANUSCRIPT_PENDING_COPY,
  type LanguageCode,
  type PrincipleEntry,
  type SculptureKey,
} from '../../data/philosophy';
import { getPrincipleSlug } from '../../utils/philosophyState';
import { PrincipleNavigation } from './PrincipleNavigation';
import { SectionHeaderRow } from './SectionHeaderRow';
import { SemestaEditorialReflection } from './SemestaEditorialReflection';

interface PrincipleSectionProps {
  principle: PrincipleEntry;
  language: LanguageCode;
  isActive: boolean;
  onNavigatePrinciple: (principleId: string) => void;
  onSelectPrinciple: (principleId: string) => void;
  registerAnchor: (key: SculptureKey, el: HTMLDivElement | null) => void;
  webglFallback: boolean;
}

function SculptureFallbackSvg({ index, accentHex }: { index: number; accentHex: string }) {
  const isPyramid = index % 2 === 1;
  return (
    <svg viewBox="0 0 220 220" className="h-full w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`grad-${index}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1B0A50" />
          <stop offset="45%" stopColor={accentHex} />
          <stop offset="85%" stopColor="#C13CEB" />
          <stop offset="100%" stopColor="#F0B28F" />
        </linearGradient>
      </defs>
      {isPyramid ? (
        <polygon
          points="110,28 192,168 38,148"
          fill={`url(#grad-${index})`}
          fillOpacity="0.92"
        />
      ) : (
        <circle cx="110" cy="110" r="76" fill={`url(#grad-${index})`} fillOpacity="0.92" />
      )}
    </svg>
  );
}

export function PrincipleSection({
  principle,
  language,
  isActive,
  onNavigatePrinciple,
  onSelectPrinciple,
  registerAnchor,
  webglFallback,
}: PrincipleSectionProps) {
  const pendingCopy = MANUSCRIPT_PENDING_COPY[language];
  const paragraphs = principle.reflection[language];
  const indexNum = parseInt(principle.number, 10) - 1;
  const number = principle.number;
  const slug = getPrincipleSlug(principle);

  const headingTitle = principle.titleId ?? `Principle ${principle.number}`;
  const headingSubtitle = principle.subtitleEn ?? pendingCopy.subtitlePending;

  const isSemesta = principle.id === 'p-01';

  return (
    <article
      id={slug}
      data-principle-id={principle.id}
      data-principle-active={isActive ? 'true' : 'false'}
      onClick={() => onSelectPrinciple(principle.id)}
      className="principle-page-section relative z-10 flex scroll-mt-0 flex-col"
    >
      {/* Shared horizontal header row: tall thin Arabic principle numeral on the left, hamburger slot on the right */}
      <SectionHeaderRow topPadding={isSemesta ? 'pt-5 sm:pt-6' : 'pt-4 sm:pt-6'}>
        <p
          aria-label={number}
          data-editorial-reveal=""
          style={{ '--reveal-delay': '0ms' } as React.CSSProperties}
          className={`philosophy-display-numeral whitespace-nowrap text-[clamp(3.75rem,16vw,4.5rem)] tracking-[0.02em] transition-colors duration-300 sm:text-[clamp(4.25rem,9.5vw,5rem)] lg:text-[clamp(4.85rem,6.2vw,5.75rem)] ${
            isActive ? 'text-[#F4F1F8]' : 'text-[#F4F1F8]/84'
          }`}
        >
          {number}
        </p>
      </SectionHeaderRow>

      {/* Body area pulls title closer to the display numeral on mobile/tablet and centers cleanly on desktop */}
      <div className="philosophy-container flex flex-1 flex-col justify-start pt-2 sm:pt-3 lg:justify-center lg:py-8">
        {/* Mobile & Tablet Portrait: single-column reading order
            (Title -> Subtitle -> 3D Object -> Reflection) beneath the header numeral,
            with PrincipleNavigation anchored at the true bottom edge of the section.
            Tablet Landscape & Desktop: clean alternating 2-column editorial layout */}
        <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-12 lg:items-center lg:gap-12">
          {/* Column: Living 3D Sculpture slot (seamless OLED black, zero frame, zero container) */}
          <div className="order-2 my-3 flex justify-center sm:my-5 lg:order-2 lg:col-span-6 lg:my-0">
            <div
              ref={(el) => registerAnchor(principle.sculptureKey, el)}
              data-sculpture-anchor={principle.sculptureKey}
              className="relative h-[330px] max-h-[40vh] w-full max-w-[340px] md:h-[430px] md:max-h-[44vh] md:max-w-[500px] lg:h-[62vh] lg:min-h-[560px] lg:max-h-none lg:w-full lg:max-w-[580px]"
              aria-hidden="true"
            >
              {webglFallback && (
                <SculptureFallbackSvg index={indexNum} accentHex={principle.accentHex} />
              )}
            </div>
          </div>

          {/* Column: Indonesian Title -> Bright Lavender Italic Subtitle + Reflection + Controls */}
          <div className="contents lg:order-1 lg:col-span-6 lg:block lg:max-w-[520px]">
            <div className="order-1 space-y-1 sm:space-y-1.5">
              <h3
                data-editorial-reveal=""
                style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
                className={
                  isSemesta
                    ? 'philosophy-heading text-3xl tracking-tight text-white sm:text-4xl'
                    : 'philosophy-heading text-[clamp(2rem,4.6vw,3.1rem)] leading-[1.08] tracking-[-0.025em] text-[#F4F1F8]'
                }
              >
                {headingTitle}
              </h3>

              <p
                data-editorial-reveal=""
                style={{ '--reveal-delay': '150ms' } as React.CSSProperties}
                className="philosophy-subtitle"
              >
                <span className="philosophy-subtitle-text">{headingSubtitle}</span>
              </p>
            </div>

            {/* Reflection block: Order 3 on mobile/tablet portrait, directly below heading on desktop */}
            <div
              data-editorial-reveal=""
              style={{ '--reveal-delay': '220ms' } as React.CSSProperties}
              className="order-3 mt-1 sm:mt-2 lg:mt-8"
            >
              <div className={isSemesta ? '' : 'space-y-3'}>
                {!isSemesta && (
                  <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#A5A0AD]">
                    {pendingCopy.reflectionLabel}
                  </p>
                )}

                {paragraphs ? (
                  isSemesta ? (
                    <SemestaEditorialReflection
                      paragraphs={paragraphs}
                      language={language}
                      reflectionLabel={pendingCopy.reflectionLabel}
                    />
                  ) : (
                    <p
                      key={`${principle.id}-${language}`}
                      lang={language}
                      className="philosophy-body-justify max-w-[40ch] text-[13.5px] font-light leading-[1.68] text-[#C8C5CE] sm:max-w-[46ch] sm:text-[14px] lg:max-w-[52ch] lg:text-[14.5px]"
                    >
                      {paragraphs.join(' ')}
                    </p>
                  )
                ) : (
                  <p
                    lang={language}
                    className="philosophy-body-justify max-w-[40ch] text-[13.5px] font-light leading-[1.68] text-[#C8C5CE]/80 sm:max-w-[46ch] sm:text-[14px] lg:max-w-[52ch] lg:text-[14.5px]"
                  >
                    {pendingCopy.reflectionPending}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Book-page footer anchored at the true bottom of each principle section */}
      <footer className="philosophy-container principle-page-footer mt-auto pt-7 sm:pt-9 lg:pt-8">
        <PrincipleNavigation
          currentPrincipleId={principle.id}
          onNavigate={onNavigatePrinciple}
        />
      </footer>
    </article>
  );
}
