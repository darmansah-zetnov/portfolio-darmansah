import { PHILOSOPHY_CLOSING, type LanguageCode } from '../../data/philosophy';
import { LanguageSelector } from './LanguageSelector';

interface ClosingReflectionProps {
  language: LanguageCode;
  onChangeLanguage: (language: LanguageCode) => void;
}

export function ClosingReflection({ language, onChangeLanguage }: ClosingReflectionProps) {
  const paragraphs = PHILOSOPHY_CLOSING.paragraphs[language];

  return (
    <section
      id="closing"
      aria-labelledby="closing-heading"
      className="relative z-10 mx-auto flex min-h-[100svh] max-w-[1360px] snap-start items-center border-t border-white/[0.09] px-5 py-20 sm:px-8 sm:py-24 lg:px-12 lg:py-28"
    >
      <div className="mx-auto w-full max-w-[66ch] space-y-8 text-left">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-3">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#C7A2F2]">
              {PHILOSOPHY_CLOSING.eyebrow}
            </p>
            <h2
              id="closing-heading"
              className="text-[clamp(1.75rem,3.4vw,2.5rem)] font-light leading-[1.15] tracking-[-0.02em] text-[#F4F1F8]"
            >
              {PHILOSOPHY_CLOSING.heading}
            </h2>
          </div>
          <LanguageSelector
            language={language}
            onChange={onChangeLanguage}
            label="Closing reflection language"
          />
        </div>

        <div className="space-y-6">
          {paragraphs.map((text, index) => (
            <p
              key={`closing-${language}-${index}`}
              className={
                index === 0
                  ? 'philosophy-italic text-[clamp(1.3rem,2.4vw,1.72rem)] font-normal leading-[1.45] text-[#F4F1F8]'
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
