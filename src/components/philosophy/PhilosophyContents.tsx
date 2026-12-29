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
  const headerRef = useRef<HTMLElement | null>(null);
  const taglineRef = useRef<HTMLParagraphElement | null>(null);
  const chapterItemRefs = useRef<Array<HTMLLIElement | null>>([]);
  const pendingJumpIdRef = useRef<string | null>(null);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof window === 'undefined') return;

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;

    const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
    const smootherstep = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

    const applyEmergence = () => {
      const header = headerRef.current;
      const tagline = taglineRef.current;
      const items = chapterItemRefs.current;

      if (mq.matches) {
        if (header) {
          header.style.opacity = '1';
          header.style.filter = 'none';
          header.style.transform = 'none';
          header.style.willChange = 'auto';
        }
        if (tagline) {
          tagline.style.opacity = '1';
          tagline.style.filter = 'none';
          tagline.style.transform = 'none';
          tagline.style.willChange = 'auto';
        }
        for (const li of items) {
          if (!li) continue;
          li.style.opacity = '1';
          li.style.transform = 'none';
          li.style.willChange = 'auto';
        }
        return;
      }

      const vh = Math.max(window.innerHeight, 480);
      const vw = Math.max(window.innerWidth, 320);
      const isCompact = vw < 768 || vh < 560;
      const rect = section.getBoundingClientRect();
      // 0 when #contents enters bottom of viewport, 1 once comfortably settled at top
      const p = clamp01((vh * 0.96 - rect.top) / (vh * 0.88));

      if (header) {
        const hT = smootherstep(clamp01(p / 0.62));
        const maxTilt = isCompact ? 3.2 : 5.5;
        const opacity = 0.18 + 0.82 * hT;
        const scale = 0.94 + 0.06 * hT;
        const blur = (1 - hT) * 4.0;
        const rotX = (1 - hT) * maxTilt;
        const shiftY = (1 - hT) * (isCompact ? 16 : 24);
        if (hT >= 0.998) {
          header.style.opacity = '1';
          header.style.filter = 'none';
          header.style.transform = 'none';
          header.style.willChange = 'auto';
        } else {
          header.style.opacity = opacity.toFixed(3);
          header.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : 'none';
          header.style.transform = `perspective(960px) translate3d(0, ${shiftY.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotateX(${rotX.toFixed(2)}deg)`;
          header.style.willChange = 'transform, opacity, filter';
        }
      }

      if (tagline) {
        const tT = smootherstep(clamp01((p - 0.12) / 0.56));
        if (tT >= 0.998) {
          tagline.style.opacity = '1';
          tagline.style.filter = 'none';
          tagline.style.transform = 'none';
          tagline.style.willChange = 'auto';
        } else {
          const blur = (1 - tT) * 2.4;
          const shiftY = (1 - tT) * 12;
          tagline.style.opacity = (0.12 + 0.88 * tT).toFixed(3);
          tagline.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : 'none';
          tagline.style.transform = `translate3d(0, ${shiftY.toFixed(2)}px, 0)`;
          tagline.style.willChange = 'transform, opacity, filter';
        }
      }

      // Chapter list stays strictly flat (zero perspective tilt), cascading cleanly in order
      for (let i = 0; i < items.length; i += 1) {
        const li = items[i];
        if (!li) continue;
        const start = 0.28 + i * 0.085;
        const cT = smootherstep(clamp01((p - start) / 0.34));
        if (cT >= 0.998) {
          li.style.opacity = '1';
          li.style.transform = 'none';
          li.style.willChange = 'auto';
        } else {
          const shiftY = (1 - cT) * 14;
          li.style.opacity = cT.toFixed(3);
          li.style.transform = `translate3d(0, ${shiftY.toFixed(2)}px, 0)`;
          li.style.willChange = 'transform, opacity';
        }
      }
    };

    const schedule = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        applyEmergence();
      });
    };

    applyEmergence();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    window.addEventListener('orientationchange', schedule, { passive: true });
    mq.addEventListener?.('change', schedule);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('orientationchange', schedule);
      mq.removeEventListener?.('change', schedule);
    };
  }, [language]);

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
        {/* Heading Area: preserved copy emerging gently from depth with slight perspective tilt returning flat */}
        <header
          ref={headerRef}
          className="philosophy-type origin-top-left pr-12 sm:pr-14"
        >
          <h2 id="contents-heading" className="philo-subheading-1">
            Contents
          </h2>
          <p ref={taglineRef} className="philo-tagline-1 mt-3.5 max-w-[44ch] sm:mt-4">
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
                  ref={(el) => {
                    chapterItemRefs.current[chapterIdx] = el;
                  }}
                  data-chapter-active={isActive ? 'true' : undefined}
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
