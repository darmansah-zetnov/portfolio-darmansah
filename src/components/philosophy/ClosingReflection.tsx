import { PHILOSOPHY_CLOSING, type LanguageCode } from '../../data/philosophy';
import { SectionHeaderRow } from './SectionHeaderRow';

interface ClosingReflectionProps {
  language: LanguageCode;
}

export function ClosingReflection({ language }: ClosingReflectionProps) {
  const paragraphs = PHILOSOPHY_CLOSING.paragraphs[language];

  return (
    <section
      id="closing"
      aria-labelledby="closing-heading"
      className="relative z-20 flex min-h-[100svh] snap-start scroll-mt-0 flex-col border-t border-white/[0.09] bg-[#000000]"
    >
      <SectionHeaderRow>
        <h2
          id="closing-heading"
          className="philosophy-heading text-[clamp(1.45rem,3vw,2.35rem)] leading-[1.15] tracking-[-0.02em] text-[#F4F1F8]"
        >
          {PHILOSOPHY_CLOSING.heading}
        </h2>
      </SectionHeaderRow>

      <div className="philosophy-container flex flex-1 items-center pb-16 pt-6 sm:pb-24 sm:pt-8 lg:pb-28 lg:pt-10">
        <div className="mx-auto w-full max-w-[66ch] space-y-8 text-left">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#C7A2F2]">
              {PHILOSOPHY_CLOSING.eyebrow}
            </p>
          </div>

          <div className="space-y-6">
            {paragraphs.map((text, index) => (
              <p
                key={`closing-${language}-${index}`}
                className={
                  index === 0
                    ? 'philosophy-italic text-[clamp(1.3rem,2.4vw,1.72rem)] font-normal leading-[1.45] text-[#F4F1F8]'
                    : 'break-normal text-left text-[13.5px] font-light leading-[1.65] text-[#C8C5CE] sm:text-[14px] lg:text-[14.5px]'
                }
              >
                {text}
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
