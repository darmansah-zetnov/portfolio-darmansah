import { useState } from 'react';
import { ArrowDownRight, ChevronDown } from 'lucide-react';
import { PHILOSOPHY_CHAPTERS, type LanguageCode } from '../../data/philosophy';
import {
  formatPrincipleCode,
  getPrincipleSlug,
  getPrinciplesForChapter,
} from '../../utils/philosophyState';

interface PhilosophyContentsProps {
  activeChapterId: string;
  activePrincipleId: string;
  language: LanguageCode;
  onJumpToPrinciple: (principleId: string) => void;
}

export function PhilosophyContents({
  activeChapterId,
  activePrincipleId,
  language,
  onJumpToPrinciple,
}: PhilosophyContentsProps) {
  // Single-open editorial accordion; Chapter I begins expanded so structure & links are immediately discoverable
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(
    PHILOSOPHY_CHAPTERS[0]?.id ?? null
  );

  const handleToggleChapter = (chapterId: string) => {
    setExpandedChapterId((prev) => (prev === chapterId ? null : chapterId));
  };

  return (
    <section
      id="contents"
      aria-labelledby="contents-heading"
      className="relative z-10 mx-auto flex min-h-[100svh] max-w-[1360px] snap-start items-center border-b border-white/[0.08] px-5 py-16 sm:px-8 sm:py-20 lg:px-12 lg:py-24"
    >
      <div className="grid w-full gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="space-y-4 lg:col-span-4">
          <h2
            id="contents-heading"
            className="text-[clamp(1.75rem,3vw,2.35rem)] font-medium tracking-[-0.025em] text-[#F4F1F8]"
          >
            Contents
          </h2>
          <p className="max-w-[32ch] text-[14px] font-normal leading-[1.7] text-[#A5A0AD]">
            Five thematic chapters encompassing ten principles.
          </p>
        </div>

        <nav aria-label="Chapter contents" className="lg:col-span-8">
          <ol className="divide-y divide-white/[0.09] border-y border-white/[0.09]">
            {PHILOSOPHY_CHAPTERS.map((chapter) => {
              const isExpanded = expandedChapterId === chapter.id;
              const isActive = chapter.id === activeChapterId;
              const chapterPrinciples = getPrinciplesForChapter(chapter.id);
              const triggerId = `contents-trigger-${chapter.id}`;
              const panelId = `contents-panel-${chapter.id}`;

              return (
                <li key={chapter.id} data-chapter-active={isActive ? 'true' : undefined}>
                  <button
                    id={triggerId}
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => handleToggleChapter(chapter.id)}
                    className="group grid w-full min-h-[68px] grid-cols-[1.85rem_minmax(0,1fr)_auto] items-baseline gap-x-2.5 py-5 text-left transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#D8B8FF] sm:grid-cols-[2.15rem_minmax(0,1fr)_auto] sm:gap-x-3 lg:grid-cols-[2.3rem_minmax(0,1fr)_auto] lg:gap-x-3.5"
                  >
                    <span className="philosophy-numeral whitespace-nowrap text-[16px] tracking-[0.04em] text-[#C7A2F2] transition-colors duration-200 group-hover:text-[#D8B8FF] group-focus-visible:text-[#D8B8FF] sm:text-[18px]">
                      {chapter.roman}.
                    </span>

                    <div className="min-w-0 space-y-0.5">
                      <span
                        className={`block text-[16px] font-medium leading-[1.3] tracking-[-0.015em] transition-colors duration-200 sm:text-[18px] ${
                          isExpanded
                            ? 'text-[#F4F1F8]'
                            : 'text-[#F4F1F8]/90 group-hover:text-[#D8B8FF]'
                        }`}
                      >
                        {chapter.title}
                      </span>
                      <span className="philosophy-subtitle block text-[13px] leading-[1.4] opacity-90 sm:text-[14px]">
                        {chapter.titleId}
                      </span>
                    </div>

                    <ChevronDown
                      className={`h-4 w-4 shrink-0 self-center text-[#D8B8FF] transition-transform duration-300 ease-out ${
                        isExpanded ? 'rotate-180 opacity-100' : 'opacity-65 group-hover:opacity-100'
                      }`}
                      strokeWidth={1.6}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${
                      isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      <div className="pb-6 pl-[calc(1.85rem+0.625rem)] pr-2 sm:pl-[calc(2.15rem+0.75rem)] lg:pl-[calc(2.3rem+0.875rem)]">
                        <p className="max-w-[60ch] text-[12.5px] font-normal leading-[1.6] text-[#B5B0BE] sm:text-[13px] lg:text-[13.5px]">
                          {chapter.description[language]}
                        </p>

                        <ul className="mt-5 divide-y divide-white/[0.06] border-t border-white/[0.06]">
                          {chapterPrinciples.map((principle) => {
                            const slug = getPrincipleSlug(principle);
                            const isCurrent = principle.id === activePrincipleId;
                            return (
                              <li key={principle.id}>
                                <a
                                  href={`#${slug}`}
                                  aria-current={isCurrent ? 'location' : undefined}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    onJumpToPrinciple(principle.id);
                                  }}
                                  className="group/link flex items-center justify-between gap-4 py-3.5 transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#D8B8FF]"
                                >
                                  <div className="flex min-w-0 items-baseline gap-5 sm:gap-[22px] lg:gap-6">
                                    <span className="philosophy-numeral shrink-0 whitespace-nowrap text-[13px] tracking-[0.04em] text-[#C7A2F2] transition-colors duration-200 group-hover/link:text-[#D8B8FF] group-focus-visible/link:text-[#D8B8FF]">
                                      {formatPrincipleCode(principle)}
                                    </span>
                                    <div className="min-w-0 space-y-0.5">
                                      <span className="block text-[15px] font-medium leading-[1.3] tracking-[-0.01em] text-[#F4F1F8] transition-colors duration-200 group-hover/link:text-[#D8B8FF]">
                                        {principle.titleId}
                                      </span>
                                      <span className="philosophy-subtitle block text-[13px] leading-[1.38] opacity-85">
                                        {principle.subtitleEn}
                                      </span>
                                    </div>
                                  </div>

                                  <ArrowDownRight
                                    className="h-3.5 w-3.5 shrink-0 text-[#D8B8FF] opacity-55 transition-transform duration-200 group-hover/link:translate-x-0.5 group-hover/link:translate-y-0.5 group-hover/link:opacity-100"
                                    strokeWidth={1.6}
                                    aria-hidden="true"
                                  />
                                </a>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </section>
  );
}
