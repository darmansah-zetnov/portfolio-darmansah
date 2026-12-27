import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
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
  const sectionRef = useRef<HTMLElement | null>(null);
  const pendingJumpIdRef = useRef<string | null>(null);

  useEffect(() => {
    onExpandedChange?.(expandedChapterId !== null);
  }, [expandedChapterId, onExpandedChange]);

  useEffect(() => {
    return () => {
      pendingJumpIdRef.current = null;
      onExpandedChange?.(false);
    };
  }, [onExpandedChange]);

  // Execute pending principle navigation strictly AFTER the accordion DOM has
  // collapsed synchronously so ScrollTrigger measures the final document offsets.
  useLayoutEffect(() => {
    if (expandedChapterId !== null || !pendingJumpIdRef.current) return;
    const principleId = pendingJumpIdRef.current;
    pendingJumpIdRef.current = null;

    // Force layout flush for the collapsed height before handing off to scroll navigation.
    if (sectionRef.current) {
      void sectionRef.current.offsetHeight;
    }

    onJumpToPrinciple(principleId);
    const rafId = window.requestAnimationFrame(() => {
      setInstantCollapse(false);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [expandedChapterId, onJumpToPrinciple]);

  const handleToggleChapter = (chapterId: string) => {
    pendingJumpIdRef.current = null;
    setInstantCollapse(false);
    setExpandedChapterId((prev) => (prev === chapterId ? null : chapterId));
  };

  const handlePrincipleLinkClick = (
    event: MouseEvent<HTMLAnchorElement>,
    principleId: string
  ) => {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      event.button !== 0
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (expandedChapterId !== null) {
      pendingJumpIdRef.current = principleId;
      setInstantCollapse(true);
      setExpandedChapterId(null);
      onExpandedChange?.(false);
    } else {
      onJumpToPrinciple(principleId);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="contents"
      aria-labelledby="contents-heading"
      data-contents-expanded={expandedChapterId !== null ? 'true' : 'false'}
      className="relative z-30 mt-0 flex min-h-[100svh] scroll-mt-0 flex-col overflow-x-clip bg-[#000000] pt-16 sm:pt-24 lg:pt-28"
    >
      <div className="philosophy-container mx-auto flex max-w-7xl flex-1 flex-col pb-24 sm:pb-28 lg:pb-36">
        {/* Heading Area: preserved copy grouped as a unified editorial header */}
        <header
          data-editorial-reveal=""
          style={{ '--reveal-delay': '0ms' } as React.CSSProperties}
          className="philosophy-type pr-12 sm:pr-14"
        >
          <h2 id="contents-heading" className="philo-subheading-1">
            Contents
          </h2>
          <p className="philo-tagline-1 mt-3.5 max-w-[44ch] sm:mt-4">
            Five thematic chapters encompassing ten principles.
          </p>
        </header>

        {/* Chapter Index: unified 3-column editorial grid on OLED black */}
        <nav
          aria-label="Chapter contents"
          className="philosophy-type mt-14 w-full sm:mt-16 lg:mt-20"
        >
          <ol className="divide-y divide-[var(--philo-divider-color)] border-y border-[var(--philo-divider-color)]">
            {PHILOSOPHY_CHAPTERS.map((chapter, chapterIdx) => {
              const isExpanded = expandedChapterId === chapter.id;
              const isActive = chapter.id === activeChapterId;
              const chapterPrinciples = getPrinciplesForChapter(chapter.id);
              const principleCount = chapterPrinciples.length;
              const countLabel =
                language === 'id'
                  ? `${principleCount} prinsip`
                  : `${principleCount} ${principleCount === 1 ? 'principle' : 'principles'}`;
              const triggerId = `contents-trigger-${chapter.id}`;
              const panelId = `contents-panel-${chapter.id}`;

              return (
                <li
                  key={chapter.id}
                  data-chapter-active={isActive ? 'true' : undefined}
                  data-editorial-reveal=""
                  style={{ '--reveal-delay': `${80 + chapterIdx * 75}ms` } as React.CSSProperties}
                >
                  <button
                    id={triggerId}
                    type="button"
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    onClick={() => handleToggleChapter(chapter.id)}
                    className="group grid w-full min-h-[84px] touch-manipulation grid-cols-[2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-4 py-6 text-left transition-colors duration-200 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:-outline-offset-2 focus-visible:outline-[#C7A2F2] sm:min-h-[98px] sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:py-7 lg:min-h-[112px] lg:grid-cols-[3.75rem_minmax(0,1fr)_auto] lg:gap-x-6 lg:py-8"
                  >
                    {/* Column 1: consistent Roman numeral column (36px / 48px / 60px) */}
                    <span
                      className={`font-[family-name:var(--font-serif)] shrink-0 whitespace-nowrap text-[clamp(1.55rem,2.4vw,2.25rem)] font-normal leading-none tracking-[0.02em] tabular-nums transition-colors duration-200 ${
                        isExpanded
                          ? 'text-[#D8B8FF]'
                          : 'text-[#B48AF5] [@media(hover:hover)_and_(pointer:fine)]:group-hover:text-[#D8B8FF] group-focus-visible:text-[#D8B8FF]'
                      }`}
                    >
                      {chapter.roman}
                    </span>

                    {/* Column 2: bilingual chapter title hierarchy */}
                    <span className="block min-w-0">
                      <span
                        className={`philosophy-heading block text-[clamp(1.2rem,2vw,1.8rem)] font-light leading-[1.2] tracking-[-0.022em] [text-wrap:balance] transition-colors duration-200 ${
                          isExpanded
                            ? 'text-[#FFFFFF]'
                            : 'text-[#F4F1F8] group-hover:text-[#FFFFFF]'
                        }`}
                      >
                        {chapter.title}
                      </span>
                      <span className="philosophy-italic mt-1.5 block text-[clamp(0.875rem,0.2vw+0.82rem,0.95rem)] font-light leading-[1.42] tracking-[0em] text-[#AEA8B8] transition-colors duration-200 group-hover:text-[#CBC5D4]">
                        {chapter.titleId}
                      </span>
                    </span>

                    {/* Column 3: subtle principle count + accordion chevron */}
                    <span className="flex shrink-0 items-center justify-end gap-2.5 self-center pl-2 sm:gap-5 sm:pl-4 lg:gap-6">
                      <span className="whitespace-nowrap text-[11px] font-light leading-none tracking-[0.06em] text-[#948E9F] tabular-nums transition-colors duration-200 group-hover:text-[#C5BECF] sm:text-[12px]">
                        <span aria-hidden="true">
                          {principleCount}
                          <span className="hidden min-[440px]:inline">
                            {language === 'id'
                              ? ' prinsip'
                              : principleCount === 1
                                ? ' principle'
                                : ' principles'}
                          </span>
                        </span>
                        <span className="sr-only">{countLabel}</span>
                      </span>

                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-[transform,color] duration-[280ms] ease-[cubic-bezier(0.25,0.1,0.25,1)] motion-reduce:!transition-none ${
                          isExpanded
                            ? 'rotate-180 text-[#C7A2F2]'
                            : 'text-[#948E9F] group-hover:text-[#F4F1F8]'
                        }`}
                        strokeWidth={1.35}
                        aria-hidden="true"
                      />
                    </span>
                  </button>

                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={triggerId}
                    aria-hidden={!isExpanded}
                    className={`grid ${
                      instantCollapse
                        ? 'transition-none'
                        : 'transition-[grid-template-rows,opacity] duration-[360ms] ease-[cubic-bezier(0.25,0.1,0.25,1)] motion-reduce:!transition-none'
                    } ${
                      isExpanded
                        ? 'grid-rows-[1fr] opacity-100'
                        : 'pointer-events-none grid-rows-[0fr] opacity-0'
                    }`}
                  >
                    <div className="overflow-hidden">
                      {/* Exact left-edge alignment with column 2 (Roman width + gap) across all breakpoints */}
                      <div className="pb-7 pl-[calc(2.25rem+1rem)] pt-1 sm:pb-9 sm:pl-[calc(3rem+1.25rem)] lg:pb-11 lg:pl-[calc(3.75rem+1.5rem)]">
                        {/* Left-aligned editorial chapter description without forced hyphenation */}
                        <p
                          lang={language}
                          className="max-w-[60ch] text-left text-[clamp(0.875rem,0.18vw+0.84rem,0.95rem)] font-light leading-[1.68] tracking-[0em] text-[#B8B4C0] [hyphens:none] [overflow-wrap:normal] [word-break:normal]"
                        >
                          {chapter.description[language]}
                        </p>

                        {/* Indexed principle rows aligned directly with chapter description and title */}
                        <ul className="mt-6 divide-y divide-white/[0.06] border-t border-white/[0.06] sm:mt-7 lg:mt-8">
                          {chapterPrinciples.map((principle) => {
                            const slug = getPrincipleSlug(principle);
                            const isCurrent = principle.id === activePrincipleId;
                            return (
                              <li
                                key={principle.id}
                                data-principle-active={isCurrent ? 'true' : undefined}
                              >
                                <a
                                  href={`#${slug}`}
                                  tabIndex={isExpanded ? 0 : -1}
                                  aria-current={isCurrent ? 'location' : undefined}
                                  onClick={(e) => handlePrincipleLinkClick(e, principle.id)}
                                  className="group/link grid min-h-[56px] w-full touch-manipulation grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-x-2 py-4 transition-colors duration-200 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:-outline-offset-2 focus-visible:outline-[#C7A2F2] sm:gap-x-3 sm:py-[18px] lg:py-5"
                                >
                                  {/* Column 1: fixed 40px principle number (uniform soft electric purple) */}
                                  <span className="philosophy-principle-numeral shrink-0 whitespace-nowrap text-[13px] tracking-[0.06em] text-[#C7A2F2] transition-colors duration-200 [@media(hover:hover)_and_(pointer:fine)]:group-hover/link:text-[#D8B8FF] sm:text-[13.5px]">
                                    {principle.number}
                                  </span>

                                  {/* Column 2: Indonesian title (uniform soft white) + English italic subtitle (uniform light grey) */}
                                  <span className="block min-w-0">
                                    <span className="philosophy-heading block text-[clamp(0.95rem,0.2vw+0.91rem,1.075rem)] font-light leading-[1.32] tracking-[-0.012em] text-[#F4F1F8] transition-colors duration-200 [@media(hover:hover)_and_(pointer:fine)]:group-hover/link:text-[#D8B8FF]">
                                      {principle.titleId}
                                    </span>
                                    <span className="philosophy-italic mt-1 block text-[clamp(0.8125rem,0.14vw+0.78rem,0.875rem)] font-light leading-[1.4] tracking-[0em] text-[#AEA8B8] transition-colors duration-200 [@media(hover:hover)_and_(pointer:fine)]:group-hover/link:text-[#CBC5D4]">
                                      {principle.subtitleEn}
                                    </span>
                                  </span>

                                  {/* Column 3: internal navigation chevron-right (uniform secondary grey) */}
                                  <ChevronRight
                                    className="h-4 w-4 shrink-0 self-center text-[#948E9F] transition-[transform,color] duration-200 ease-[cubic-bezier(0.25,0.1,0.25,1)] motion-reduce:!transition-none [@media(hover:hover)_and_(pointer:fine)]:group-hover/link:translate-x-0.5 [@media(hover:hover)_and_(pointer:fine)]:group-hover/link:text-[#D8B8FF]"
                                    strokeWidth={1.4}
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
