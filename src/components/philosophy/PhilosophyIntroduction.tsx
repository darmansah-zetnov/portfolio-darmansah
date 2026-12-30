import { PHILOSOPHY_PREFACE, type LanguageCode } from '../../data/philosophy';
import { SectionHeaderRow } from './SectionHeaderRow';

interface PhilosophyIntroductionProps {
  language: LanguageCode;
}

export function PhilosophyIntroduction({ language }: PhilosophyIntroductionProps) {
  const paragraphs = PHILOSOPHY_PREFACE.paragraphs[language];

  return (
    <section
      id="preface"
      aria-labelledby="preface-heading"
      className="relative z-10 flex min-h-[100svh] scroll-mt-0 flex-col"
    >
      <SectionHeaderRow>
        <h2
          id="preface-heading"
          data-editorial-reveal=""
          style={{ '--reveal-delay': '0ms' } as React.CSSProperties}
          className="philosophy-heading text-[clamp(1.65rem,3vw,2.35rem)] leading-[1.15] tracking-[-0.02em] text-[#F4F1F8]"
        >
          {PHILOSOPHY_PREFACE.heading}
        </h2>
      </SectionHeaderRow>

      <div className="philosophy-container flex flex-1 items-center pb-14 pt-6 sm:pb-20 sm:pt-8 lg:pb-24 lg:pt-10">
        <div className="grid w-full gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-4">
            <p
              data-editorial-reveal=""
              style={{ '--reveal-delay': '90ms' } as React.CSSProperties}
              className="type-meta text-[10.5px] font-normal tracking-[0.1em] text-[#A5A0AD]"
            >
              {PHILOSOPHY_PREFACE.eyebrow}
            </p>
          </div>

          <div className="max-w-[62ch] space-y-6 lg:col-span-8">
            {paragraphs.map((text, index) => (
              <p
                key={`${language}-${index}`}
                data-editorial-reveal=""
                style={{ '--reveal-delay': `${140 + index * 90}ms` } as React.CSSProperties}
                className={
                  index === 0
                    ? 'philosophy-italic text-[clamp(1.25rem,2.2vw,1.6rem)] font-normal leading-[1.42] text-[#F4F1F8]'
                    : 'break-normal text-justify text-[15px] font-normal leading-[1.62] tracking-[-0.006em] text-[#D4D4D8] sm:text-[15.5px] lg:text-[16px]'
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
