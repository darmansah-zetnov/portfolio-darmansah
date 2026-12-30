import { useCallback, useId, useMemo, useState } from 'react';
import { ArrowDownRight } from 'lucide-react';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';

interface SemestaEditorialReflectionProps {
  paragraphs: string[];
  language: LanguageCode;
  reflectionLabel: string;
}

const ACTION_COPY: Record<LanguageCode, { expandLabel: string; collapseLabel: string }> = {
  en: {
    expandLabel: 'Read full reflection',
    collapseLabel: 'Show less',
  },
  id: {
    expandLabel: 'Baca gagasan utuh',
    collapseLabel: 'Tampilkan lebih sedikit',
  },
};

function splitIntoSentences(text: string): string[] {
  const matches = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g);
  return (matches ?? [text]).map((s) => s.trim()).filter(Boolean);
}

/**
 * Splits Semesta's manuscript cleanly after the opening two sentences so the
 * collapsed view shows a complete two-sentence excerpt and the expanded view
 * reveals both full paragraphs with every word and punctuation mark preserved.
 */
function splitSemestaParagraphs(paragraphs: string[]) {
  const firstParagraph = paragraphs[0] ?? '';
  const sentences = splitIntoSentences(firstParagraph);
  const previewCount = Math.min(2, sentences.length);
  const excerptParagraph = sentences.slice(0, previewCount).join(' ');
  const continuation = sentences.slice(previewCount).join(' ');

  const extraParagraphs = [
    ...(continuation ? [continuation] : []),
    ...paragraphs.slice(1),
  ];

  return {
    excerptParagraph,
    extraParagraphs,
    hasMore: extraParagraphs.length > 0,
  };
}

/**
 * Unboxed inline reflection exclusively for Principle 01 — Semesta.
 * Renders directly on pure OLED #000000 without any glass, card, border, or blur.
 */
export function SemestaEditorialReflection({
  paragraphs,
  language,
  reflectionLabel,
}: SemestaEditorialReflectionProps) {
  const { triggerPanelSound } = useSound();
  const [isExpanded, setIsExpanded] = useState(false);
  const expansionId = useId();

  const { excerptParagraph, extraParagraphs, hasMore } = useMemo(
    () => splitSemestaParagraphs(paragraphs),
    [paragraphs]
  );

  const copy = ACTION_COPY[language];

  const handleToggle = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsExpanded((prev) => {
      const next = !prev;
      triggerPanelSound(next, 0);
      return next;
    });
  }, [triggerPanelSound]);

  return (
    <div
      data-expanded={isExpanded ? 'true' : 'false'}
      className="w-full max-w-none max-[1024px]:md:max-w-2xl min-[1025px]:max-w-[52ch]"
    >
      <p className="type-meta mb-2 text-[10.5px] font-normal tracking-[0.1em] text-[#A5A0AD] min-[1025px]:mb-2.5 min-[1025px]:text-[11px]">
        {reflectionLabel}
      </p>

      <div
        key={`semesta-body-${language}`}
        lang={language}
        className="philosophy-body-justify overflow-visible text-[clamp(0.875rem,0.16vw+0.84rem,0.96rem)] font-normal leading-[1.6] text-[#D4D4D8] min-[1025px]:text-[15px] min-[1025px]:leading-[1.68] min-[1025px]:text-[#D4D4D8]"
      >
        <p className="m-0">
          <span className="reflection-gradient-text">{excerptParagraph}</span>
          {hasMore && !isExpanded && (
            <>
              {' '}
              <button
                type="button"
                data-sound-custom="true"
                aria-expanded={isExpanded}
                aria-controls={expansionId}
                onClick={handleToggle}
                className="inline cursor-pointer border-0 bg-transparent p-0 font-medium text-[#F4F1F8] underline decoration-[#F4F1F8]/40 underline-offset-4 transition-colors duration-200 hover:text-[#FFFFFF] hover:decoration-[#FFFFFF] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1F8]"
              >
                <span>{copy.expandLabel}</span>
                <ArrowDownRight
                  className="ml-0.5 inline h-[0.95em] w-[0.95em] align-[-0.1em]"
                  strokeWidth={1.6}
                  aria-hidden="true"
                />
              </button>
            </>
          )}
        </p>

        {hasMore && (
          <div
            id={expansionId}
            aria-hidden={!isExpanded}
            className={`grid transition-[grid-template-rows,opacity] duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
              isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
            }`}
          >
            <div className="overflow-hidden">
              <div className="space-y-3 pt-3">
                {extraParagraphs.map((paragraph, index) => {
                  const isLast = index === extraParagraphs.length - 1;
                  return (
                    <p key={`${language}-extra-${index}`} className="m-0">
                      <span className="reflection-gradient-text">{paragraph}</span>
                      {isLast && (
                        <>
                          {' '}
                          <button
                            type="button"
                            data-sound-custom="true"
                            aria-expanded={isExpanded}
                            aria-controls={expansionId}
                            tabIndex={isExpanded ? 0 : -1}
                            onClick={handleToggle}
                            className="inline cursor-pointer border-0 bg-transparent p-0 font-medium text-[#F4F1F8] underline decoration-[#F4F1F8]/40 underline-offset-4 transition-colors duration-200 hover:text-[#FFFFFF] hover:decoration-[#FFFFFF] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1F8]"
                          >
                            {copy.collapseLabel}
                          </button>
                        </>
                      )}
                    </p>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
