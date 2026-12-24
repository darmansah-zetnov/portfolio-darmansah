import {
  MANUSCRIPT_PENDING_COPY,
  type LanguageCode,
  type PrincipleEntry,
  type SculptureKey,
} from '../../data/philosophy';
import { formatPrincipleParts, getPrincipleSlug } from '../../utils/philosophyState';
import { LanguageSelector } from './LanguageSelector';
import { PrincipleNavigation } from './PrincipleNavigation';

interface PrincipleSectionProps {
  principle: PrincipleEntry;
  language: LanguageCode;
  isActive: boolean;
  onChangeLanguage: (language: LanguageCode) => void;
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
  onChangeLanguage,
  onNavigatePrinciple,
  onSelectPrinciple,
  registerAnchor,
  webglFallback,
}: PrincipleSectionProps) {
  const pendingCopy = MANUSCRIPT_PENDING_COPY[language];
  const paragraphs = principle.reflection[language];
  const isTextLeft = principle.desktopAlign === 'text-left';
  const indexNum = parseInt(principle.number, 10) - 1;
  const { roman, number } = formatPrincipleParts(principle);
  const slug = getPrincipleSlug(principle);

  const headingTitle = principle.titleId ?? `Principle ${principle.number}`;
  const headingSubtitle = principle.subtitleEn ?? pendingCopy.subtitlePending;

  return (
    <article
      id={slug}
      data-principle-id={principle.id}
      data-principle-active={isActive ? 'true' : 'false'}
      onClick={() => onSelectPrinciple(principle.id)}
      className={`relative z-10 mx-auto flex min-h-[100svh] scroll-mt-12 snap-start flex-col justify-center border-t border-white/[0.08] px-5 py-12 sm:px-8 sm:py-16 lg:scroll-mt-4 ${
        principle.sculptureKey === 'p01'
          ? 'max-w-[1360px] lg:px-8 lg:py-16 xl:max-w-[1440px] xl:px-10 xl:py-20 2xl:max-w-[1660px] 2xl:px-12'
          : 'max-w-[1360px] lg:px-12 lg:py-20'
      }`}
    >
      {/* Mobile & Tablet Portrait: single-column exact reading order
          (Large Combined Numeral -> Title -> Subtitle -> 3D Object -> Reflection -> EN|ID -> Prev|Next)
          Tablet Landscape & Desktop: clean alternating 2-column editorial layout */}
      <div
        className={`grid grid-cols-1 gap-4 sm:gap-6 lg:items-center ${
          principle.sculptureKey === 'p01'
            ? 'lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.18fr)] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)] xl:gap-12 2xl:grid-cols-[minmax(0,0.98fr)_minmax(0,1.04fr)] 2xl:gap-14'
            : 'lg:grid-cols-12 lg:gap-12'
        }`}
      >
        {/* Column: Living 3D Sculpture slot (seamless OLED black, zero frame, zero container) */}
        <div
          className={`order-2 my-3 flex justify-center sm:my-4 lg:my-0 ${
            principle.sculptureKey === 'p01' ? 'lg:col-span-1' : 'lg:col-span-6'
          } ${isTextLeft ? 'lg:order-2' : 'lg:order-1'}`}
        >
          <div
            ref={(el) => registerAnchor(principle.sculptureKey, el)}
            data-sculpture-anchor={principle.sculptureKey}
            className={
              principle.sculptureKey === 'p01'
                ? 'relative h-[188px] w-full max-w-[360px] sm:h-[260px] sm:max-w-[704px] [@media(min-width:640px)_and_(max-width:1023px)_and_(min-height:600px)]:h-[296px] lg:h-[340px] lg:max-w-none xl:h-[380px] 2xl:h-[410px]'
                : 'relative h-[228px] w-[228px] sm:h-[320px] sm:w-[320px] lg:h-[360px] lg:w-[360px]'
            }
            aria-hidden="true"
          >
            {webglFallback && (
              <SculptureFallbackSvg index={indexNum} accentHex={principle.accentHex} />
            )}
          </div>
        </div>

        {/* Column: Independent Principle Heading (Large I. 01 -> Indonesian Title -> Bright Lavender Italic Subtitle) + Reflection + Controls */}
        <div
          className={`contents lg:block ${
            principle.sculptureKey === 'p01' ? 'lg:col-span-1' : 'lg:col-span-6'
          } ${isTextLeft ? 'lg:order-1' : 'lg:order-2'}`}
        >
          {/* Minimal 3-element heading block: Order 1 on mobile/tablet portrait, top of text column on desktop */}
          <div className="order-1 space-y-2.5 sm:space-y-3 lg:space-y-3.5">
            <p
              aria-label={`${roman}. ${number}`}
              className={`philosophy-display-numeral inline-flex items-baseline gap-[0.12em] whitespace-nowrap text-[clamp(3.625rem,15.6vw,4rem)] tracking-[0.01em] transition-colors duration-300 sm:gap-[0.125em] sm:text-[clamp(4.125rem,9.1vw,4.625rem)] lg:gap-[0.13em] lg:text-[clamp(4.75rem,5.95vw,5.375rem)] ${
                isActive ? 'text-[#F4F1F8]' : 'text-[#F4F1F8]/84'
              }`}
            >
              <span className="text-[1em] font-light tracking-[0.02em] opacity-72">{roman}.</span>
              <span className="text-[1em] font-normal tracking-[0.01em]">{number}</span>
            </p>

            <h3 className="text-[clamp(2rem,4.6vw,3.1rem)] font-medium leading-[1.08] tracking-[-0.025em] text-[#F4F1F8]">
              {headingTitle}
            </h3>

            <p className="philosophy-subtitle text-[clamp(1.06rem,2.1vw,1.3rem)] leading-[1.35] tracking-[-0.005em]">
              {headingSubtitle}
            </p>
          </div>

          {/* Reflection + Controls block: Order 3 on mobile/tablet portrait, directly below heading on desktop */}
          <div className="order-3 mt-1 sm:mt-2 lg:mt-8">
            <div className="space-y-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#A5A0AD]">
                {pendingCopy.reflectionLabel}
              </p>

              {paragraphs ? (
                <p
                  key={`${principle.id}-${language}`}
                  className="max-w-[58ch] text-[15.5px] font-normal leading-[1.72] tracking-[-0.005em] text-[#DFDAE6] lg:max-w-[56ch] lg:text-[16px] lg:leading-[1.76]"
                >
                  {paragraphs.join(' ')}
                </p>
              ) : (
                <p className="max-w-[52ch] text-[15.5px] font-normal leading-[1.72] tracking-[-0.005em] text-[#A5A0AD] lg:text-[16px]">
                  {pendingCopy.reflectionPending}
                </p>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-4 sm:mt-7 sm:gap-5">
              <div>
                <LanguageSelector
                  language={language}
                  onChange={onChangeLanguage}
                  label={`Language for principle ${principle.number}`}
                />
              </div>

              <PrincipleNavigation
                currentPrincipleId={principle.id}
                language={language}
                onNavigate={onNavigatePrinciple}
              />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
