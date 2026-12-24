import { PHILOSOPHY_PREFACE, type LanguageCode } from '../../data/philosophy';
import { LanguageSelector } from './LanguageSelector';

interface PhilosophyIntroductionProps {
  language: LanguageCode;
  onChangeLanguage: (language: LanguageCode) => void;
}

export function PhilosophyIntroduction({
  language,
  onChangeLanguage,
}: PhilosophyIntroductionProps) {
  const paragraphs = PHILOSOPHY_PREFACE.paragraphs[language];

  return (
    <section
      id="preface"
      aria-labelledby="preface-heading"
      className="relative z-10 mx-auto flex min-h-[100svh] max-w-[1360px] snap-start items-center border-b border-white/[0.08] px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24"
    >
      <div className="grid w-full gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col justify-between gap-6 lg:col-span-4">
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[#C7A2F2]">
              {PHILOSOPHY_PREFACE.eyebrow}
            </p>
            <h2
              id="preface-heading"
              className="text-[clamp(1.75rem,3vw,2.35rem)] font-light leading-[1.15] tracking-[-0.02em] text-[#F4F1F8]"
            >
              {PHILOSOPHY_PREFACE.heading}
            </h2>
          </div>

          <LanguageSelector
            language={language}
            onChange={onChangeLanguage}
            label="Preface language"
          />
        </div>

        <div className="max-w-[62ch] space-y-6 lg:col-span-8">
          {paragraphs.map((text, index) => (
            <p
              key={`${language}-${index}`}
              className={
                index === 0
                  ? 'philosophy-italic text-[clamp(1.25rem,2.2vw,1.6rem)] font-normal leading-[1.42] text-[#F4F1F8]'
                  : 'text-[15px] leading-[1.82] text-[#A5A0AD] sm:text-[16px]'
              }
            >
              {text}
            </p>
          ))}
        </div>
      </div>
    </section>
  );
}
