import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { ArrowDownRight } from 'lucide-react';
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
  const [isExpanded, setIsExpanded] = useState(false);
  const expansionId = useId();

  const { excerptParagraph, extraParagraphs, hasMore } = useMemo(
    () => splitSemestaParagraphs(paragraphs),
    [paragraphs]
  );

  const copy = ACTION_COPY[language];

  // Relax touch scroll snapping while expanded so readers never feel trapped on small screens
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isExpanded) {
      document.documentElement.setAttribute('data-semesta-expanded', 'true');
    } else {
      document.documentElement.removeAttribute('data-semesta-expanded');
    }
    return () => {
      document.documentElement.removeAttribute('data-semesta-expanded');
    };
  }, [isExpanded]);

  const handleToggle = useCallback((event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setIsExpanded((prev) => !prev);
  }, []);

  return (
    <div
      data-expanded={isExpanded ? 'true' : 'false'}
      className="w-full max-w-[40ch] sm:max-w-[46ch] lg:max-w-[52ch]"
    >
      <p className="mb-3 text-[10px] uppercase tracking-[0.25em] text-zinc-500">
        {reflectionLabel}
      </p>

      <div
        key={`semesta-body-${language}`}
        className="break-normal text-left text-[13.5px] font-light leading-[1.68] text-[#C8C5CE] sm:text-[14px] lg:text-[14.5px]"
      >
        <p className="m-0">
          <span>{excerptParagraph}</span>
          {hasMore && !isExpanded && (
            <>
              {' '}
              <button
                type="button"
                aria-expanded={isExpanded}
                aria-controls={expansionId}
                onClick={handleToggle}
                className="inline cursor-pointer border-0 bg-transparent p-0 font-normal text-[#C7A2F2] transition-colors duration-200 hover:text-[#DFC4FF] active:text-[#DFC4FF] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#D8B8FF]"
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
                      {paragraph}
                      {isLast && (
                        <>
                          {' '}
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            aria-controls={expansionId}
                            tabIndex={isExpanded ? 0 : -1}
                            onClick={handleToggle}
                            className="inline cursor-pointer border-0 bg-transparent p-0 font-normal text-[#C7A2F2] transition-colors duration-200 hover:text-[#DFC4FF] active:text-[#DFC4FF] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#D8B8FF]"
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
