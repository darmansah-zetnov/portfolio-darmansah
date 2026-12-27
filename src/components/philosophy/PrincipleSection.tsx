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
          className={`philosophy-display-numeral whitespace-nowrap text-[clamp(3.5rem,11vw,5.25rem)] leading-[0.92] tracking-[0.02em] transition-colors duration-300 min-[1025px]:text-[clamp(4.85rem,6.2vw,5.75rem)] min-[1025px]:leading-[0.84] ${
            isActive ? 'text-[#F4F1F8]' : 'text-[#F4F1F8]/84'
          }`}
        >
          {number}
        </p>
      </SectionHeaderRow>

      {/* Body area pulls title closer to the display numeral on mobile/tablet and centers cleanly on desktop */}
      <div className="mx-auto flex h-auto w-full flex-1 flex-col justify-start overflow-visible px-6 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] pt-[max(1.25rem,env(safe-area-inset-top,0px))] max-[1024px]:md:max-w-2xl max-[1024px]:md:px-10 max-[1024px]:md:pb-[max(2rem,env(safe-area-inset-bottom,0px))] max-[1024px]:md:pt-[max(2.25rem,env(safe-area-inset-top,0px))] min-[1025px]:max-w-7xl min-[1025px]:justify-center min-[1025px]:px-20 min-[1025px]:py-8">
        {/* Mobile & Tablet Portrait: unified 3-part stack (Heading -> flexible 3D Visual Stage -> Reflection),
            Desktop (> 1024px): clean alternating 2-column editorial layout */}
        <div className="flex flex-1 flex-col justify-start overflow-visible min-[1025px]:grid min-[1025px]:flex-none min-[1025px]:grid-cols-12 min-[1025px]:items-center min-[1025px]:gap-12">
          {/* Part 2: Living 3D Sculpture slot (seamless OLED black, zero frame, zero container) */}
          <div
            data-visual-stage=""
            className="order-2 my-2 flex min-h-[100px] w-full flex-1 items-center justify-center md:my-4 md:min-h-[180px] min-[1025px]:order-2 min-[1025px]:col-span-6 min-[1025px]:my-0 min-[1025px]:min-h-0"
          >
            <div
              ref={(el) => registerAnchor(principle.sculptureKey, el)}
              data-sculpture-anchor={principle.sculptureKey}
              className="relative h-full min-h-[100px] w-full max-w-[320px] max-[1024px]:md:min-h-[180px] max-[1024px]:md:max-w-[440px] min-[1025px]:h-[62vh] min-[1025px]:min-h-[560px] min-[1025px]:w-full min-[1025px]:max-w-[580px]"
              aria-hidden="true"
            >
              {webglFallback && (
                <SculptureFallbackSvg index={indexNum} accentHex={principle.accentHex} />
              )}
            </div>
          </div>

          {/* Column: Indonesian Title -> Bright Lavender Italic Subtitle + Reflection + Controls */}
          <div className="contents min-[1025px]:order-1 min-[1025px]:col-span-6 min-[1025px]:block min-[1025px]:max-w-[520px]">
            <div data-heading-area="" className="order-1 flex-none space-y-1 md:space-y-1.5">
              <h3
                data-editorial-reveal=""
                style={{ '--reveal-delay': '80ms' } as React.CSSProperties}
                className={
                  isSemesta
                    ? 'philosophy-heading mt-[0.4rem] text-[clamp(1.85rem,6vw,2.75rem)] font-normal leading-[1.08] tracking-tight text-white min-[1025px]:mt-0 min-[1025px]:text-4xl min-[1025px]:font-light'
                    : 'philosophy-heading mt-[0.4rem] text-[clamp(1.85rem,6vw,2.75rem)] font-normal leading-[1.08] tracking-[-0.025em] text-[#F4F1F8] min-[1025px]:mt-0 min-[1025px]:text-[clamp(2rem,4.6vw,3.1rem)] min-[1025px]:font-light'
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

            {/* Part 3: Reflection block anchored naturally after flexible 3D Visual Stage */}
            <div
              data-reflection-block=""
              data-editorial-reveal=""
              style={{ '--reveal-delay': '220ms' } as React.CSSProperties}
              className="order-3 flex-none overflow-visible min-[1025px]:mt-8"
            >
              <div className="overflow-visible">
                {!isSemesta && (
                  <p className="mb-2 text-[0.75rem] font-medium uppercase tracking-[0.18em] text-[#A5A0AD] min-[1025px]:mb-3 min-[1025px]:text-[11px]">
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
                      className="philosophy-body-justify max-w-none overflow-visible text-[clamp(0.84rem,0.8rem+0.2vw,0.98rem)] font-light leading-[1.54] text-[#D4D4D8] min-[1025px]:max-w-[52ch] min-[1025px]:text-[14.5px] min-[1025px]:leading-[1.68] min-[1025px]:text-[#C8C5CE]"
                    >
                      {paragraphs.join(' ')}
                    </p>
                  )
                ) : (
                  <p
                    lang={language}
                    className="philosophy-body-justify max-w-none overflow-visible text-[clamp(0.84rem,0.8rem+0.2vw,0.98rem)] font-light leading-[1.54] text-[#D4D4D8]/80 min-[1025px]:max-w-[52ch] min-[1025px]:text-[14.5px] min-[1025px]:leading-[1.68] min-[1025px]:text-[#C8C5CE]/80"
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
