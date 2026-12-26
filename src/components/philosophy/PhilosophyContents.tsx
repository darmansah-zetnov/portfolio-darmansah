import { useEffect, useState, type MouseEvent } from 'react';
import { ArrowDownRight, ChevronDown } from 'lucide-react';
import { PHILOSOPHY_CHAPTERS, type LanguageCode } from '../../data/philosophy';
import {
  getPrincipleSlug,
  getPrinciplesForChapter,
} from '../../utils/philosophyState';

interface PhilosophyContentsProps {
  activeChapterId: string;
  activePrincipleId: string;
  language: LanguageCode;
  onJumpToPrinciple: (principleId: string) => void;
  onExpandedChange?: (expanded: boolean) => void;
}

export function PhilosophyContents({
  activeChapterId,
  activePrincipleId,
  language,
  onJumpToPrinciple,
  onExpandedChange,
}: PhilosophyContentsProps) {
  // Strict requirement: all five accordion chapters start CLOSED and open only on explicit click/tap.
  const [expandedChapterId, setExpandedChapterId] = useState<string | null>(null);
  const [instantCollapse, setInstantCollapse] = useState(false);

  useEffect(() => {
    onExpandedChange?.(expandedChapterId !== null);
  }, [expandedChapterId, onExpandedChange]);

  useEffect(() => {
    return () => {
      onExpandedChange?.(false);
    };
  }, [onExpandedChange]);

  const handleToggleChapter = (chapterId: string) => {
    setInstantCollapse(false);
    setExpandedChapterId((prev) => (prev === chapterId ? null : chapterId));
  };

  const handlePrincipleLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    principleId: string
  ) => {
    event.preventDefault();
    if (expandedChapterId !== null) {
      // Collapse synchronously without height-transition lag so the target principle's
      // final scroll offset is accurate before smooth scrolling begins.
      setInstantCollapse(true);
      setExpandedChapterId(null);
      onExpandedChange?.(false);
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          onJumpToPrinciple(principleId);
          setInstantCollapse(false);
        });
      });
    } else {
      onJumpToPrinciple(principleId);
    }
  };

  return (
    <section
      id="contents"
      aria-labelledby="contents-heading"
      data-contents-expanded={expandedChapterId !== null ? 'true' : 'false'}
      className="relative z-30 mt-0 flex min-h-[100svh] scroll-mt-0 flex-col overflow-x-clip bg-[#000000] pt-16 sm:pt-20 lg:pt-24"
    >
      <div className="philosophy-container flex flex-1 flex-col pb-20 sm:pb-28 lg:pb-32">
        {/* Heading Area: Subheading 1 + Tagline 1 grouped as one unified editorial unit */}
        <header className="philosophy-type pr-12 sm:pr-14">
          <h2 id="contents-heading" className="philo-subheading-1">
            Contents
          </h2>
          <p className="philo-tagline-1 mt-3 max-w-[38ch] sm:mt-3.5 sm:max-w-[44ch]">
            Five thematic chapters encompassing ten principles.
          </p>
        </header>

        {/* Chapter Index: generous vertical space before the first subtle hairline divider */}
        <nav
          aria-label="Chapter contents"
          className="philosophy-type mt-[clamp(2.5rem,7svh,4.5rem)] w-full"
        >
          <ol className="divide-y divide-[var(--philo-divider-color)] border-y border-[var(--philo-divider-color)]">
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
                    className="group grid w-full min-h-[82px] grid-cols-[2.1rem_minmax(0,1fr)_auto] items-baseline gap-x-3 py-5 text-left transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#D8B8FF] sm:min-h-[92px] sm:grid-cols-[2.5rem_minmax(0,1fr)_auto] sm:gap-x-4 sm:py-6 lg:min-h-[98px] lg:grid-cols-[2.75rem_minmax(0,1fr)_auto] lg:gap-x-5 lg:py-[26px]"
                  >
                    <span className="shrink-0 whitespace-nowrap text-[0.875rem] font-light tabular-nums leading-none tracking-[0.04em] text-[var(--philo-roman-color)] transition-colors duration-200 group-hover:text-[#D8B8FF] group-focus-visible:text-[#D8B8FF] sm:text-[0.9375rem]">
                      {chapter.roman}.
                    </span>

                    <div className="min-w-0 space-y-1">
                      <span
                        className={`philo-subheading-2 block transition-colors duration-200 ${
                          isExpanded
                            ? 'text-[#F4F1F8]'
                            : 'text-[#F4F1F8] group-hover:text-[#D8B8FF]'
                        }`}
                      >
                        {chapter.title}
                      </span>
                      <span className="philo-tagline-2 block transition-opacity duration-200 group-hover:opacity-100">
                        {chapter.titleId}
                      </span>
                    </div>

                    <ChevronDown
                      className={`h-4 w-4 shrink-0 self-center text-[#A5A0AD]/75 transition-[transform,color] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transition-none ${
                        isExpanded
                          ? 'rotate-180 text-[#D8B8FF]'
                          : 'group-hover:text-[#F4F1F8]'
                      }`}
                      strokeWidth={1.4}
                      aria-hidden="true"
                    />
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    aria-hidden={!isExpanded}
                    className={`grid ${
                      instantCollapse
                        ? 'transition-none'
                        : 'transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:!transition-none'
                    } ${isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                  >
                    <div className="overflow-hidden">
                      <div className="pb-6 pl-[calc(2.1rem+0.75rem)] pr-2 sm:pl-[calc(2.5rem+1rem)] lg:pb-7 lg:pl-[calc(2.75rem+1.25rem)]">
                        <p lang={language} className="philo-body-2 philosophy-body-justify max-w-[62ch]">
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
                                  tabIndex={isExpanded ? 0 : -1}
                                  aria-current={isCurrent ? 'location' : undefined}
                                  onClick={(e) => handlePrincipleLinkClick(e, principle.id)}
                                  className="group/link flex items-center justify-between gap-4 py-3.5 transition-colors duration-200 focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#D8B8FF]"
                                >
                                  <div className="flex min-w-0 items-baseline gap-5 sm:gap-[22px] lg:gap-6">
                                    <span className="philosophy-principle-numeral shrink-0 whitespace-nowrap text-[13px] tracking-[0.04em] text-[#C7A2F2] transition-colors duration-200 group-hover/link:text-[#D8B8FF] group-focus-visible/link:text-[#D8B8FF]">
                                      {principle.number}
                                    </span>
                                    <div className="min-w-0 space-y-0.5">
                                      <span className="philosophy-heading block text-[15px] leading-[1.3] tracking-[-0.01em] text-[#F4F1F8] transition-colors duration-200 group-hover/link:text-[#D8B8FF]">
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
