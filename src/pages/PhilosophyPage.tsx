import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  PHILOSOPHY_CHAPTERS,
  PHILOSOPHY_PRINCIPLES,
  type SculptureKey,
} from '../data/philosophy';
import { useLanguage } from '../context/LanguageContext';
import {
  getChapterByPrinciple,
  getPrincipleBySlug,
  getPrincipleSlug,
  getPrinciplesForChapter,
} from '../utils/philosophyState';
import { PhilosophyHero } from '../components/philosophy/PhilosophyHero';
import { PhilosophyContents } from '../components/philosophy/PhilosophyContents';
import { PhilosophyChapter } from '../components/philosophy/PhilosophyChapter';
import { ClosingReflection } from '../components/philosophy/ClosingReflection';

// Lazy-load the single shared Three.js scene so written editorial content paints instantly
const LazyPhilosophy3DScene = lazy(() =>
  import('../components/philosophy/Philosophy3DScene').then((mod) => ({
    default: mod.Philosophy3DScene,
  }))
);

export function PhilosophyPage() {
  const { language } = useLanguage();
  const [activeChapterId, setActiveChapterId] = useState<string>(PHILOSOPHY_CHAPTERS[0].id);
  const [activePrincipleId, setActivePrincipleId] = useState<string>(PHILOSOPHY_PRINCIPLES[0].id);
  const [webglFallback, setWebglFallback] = useState(false);
  const [isContentsExpanded, setIsContentsExpanded] = useState(false);

  const anchorRefs = useRef<Partial<Record<SculptureKey, HTMLDivElement | null>>>({});
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({});

  const registerAnchor = useCallback((key: SculptureKey, el: HTMLDivElement | null) => {
    anchorRefs.current[key] = el;
  }, []);

  const setChapterRef = useCallback((chapterId: string, el: HTMLElement | null) => {
    chapterRefs.current[chapterId] = el;
  }, []);

  const handleContentsExpandedChange = useCallback((expanded: boolean) => {
    setIsContentsExpanded(expanded);
  }, []);

  const activePrinciple =
    PHILOSOPHY_PRINCIPLES.find((item) => item.id === activePrincipleId) ?? PHILOSOPHY_PRINCIPLES[0];

  const handleSelectPrinciple = useCallback((principleId: string) => {
    setActivePrincipleId(principleId);
    const owner = getChapterByPrinciple(principleId);
    setActiveChapterId(owner.id);
  }, []);

  const handleNavigatePrinciple = useCallback((principleId: string) => {
    const target = PHILOSOPHY_PRINCIPLES.find((item) => item.id === principleId);
    if (!target) return;
    setActivePrincipleId(target.id);
    setActiveChapterId(target.chapterId);
    const slug = getPrincipleSlug(target);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${slug}`);
    }
    const el = document.getElementById(slug);
    if (el) {
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({
        behavior: prefersReducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  }, []);

  // Always start strictly at the top (Hero Section) on initial load, navigation, or refresh
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    const hasPrincipleHash = Boolean(
      window.location.hash && getPrincipleBySlug(window.location.hash)
    );
    if (!hasPrincipleHash) {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, []);

  // Honor deep-link URL fragment (e.g. /philosophy#manusia) or reinforce top reset post-paint
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.location.hash) {
      const match = getPrincipleBySlug(window.location.hash);
      if (match) {
        setActivePrincipleId(match.id);
        setActiveChapterId(match.chapterId);
        const el = document.getElementById(getPrincipleSlug(match));
        if (el) {
          requestAnimationFrame(() => el.scrollIntoView({ behavior: 'auto', block: 'start' }));
          return;
        }
      }
    }
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Enable touch-only digital-book scroll snapping exclusively on /philosophy
  useEffect(() => {
    document.documentElement.setAttribute('data-book-scroll', 'true');
    return () => {
      document.documentElement.removeAttribute('data-book-scroll');
      document.documentElement.removeAttribute('data-contents-expanded');
    };
  }, []);

  // Relax scroll snapping while a Contents accordion is expanded so expanded content is never trapped
  useEffect(() => {
    if (isContentsExpanded) {
      document.documentElement.setAttribute('data-contents-expanded', 'true');
    } else {
      document.documentElement.removeAttribute('data-contents-expanded');
    }
  }, [isContentsExpanded]);

  // Scroll-aware active principle tracking (never opens accordions or hijacks scrolling)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('article[data-principle-id]'));
    if (nodes.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible.length > 0) {
          const pId = visible[0].target.getAttribute('data-principle-id');
          if (pId) {
            setActivePrincipleId(pId);
            const owner = getChapterByPrinciple(pId);
            setActiveChapterId(owner.id);
          }
        }
      },
      {
        rootMargin: '-25% 0px -25% 0px',
        threshold: [0.15, 0.35, 0.6],
      }
    );

    nodes.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="philosophy-type relative min-h-screen bg-[#000000] text-[#F4F1F8]">
      {/* Single shared WebGL context floating all iridescent sculptures directly on #000000 */}
      <Suspense fallback={null}>
        <LazyPhilosophy3DScene
          activeSculptureKey={activePrinciple.sculptureKey}
          anchorRefs={anchorRefs}
          onWebglFallback={setWebglFallback}
        />
      </Suspense>

      <div className="relative">
        <PhilosophyHero language={language} />

        <PhilosophyContents
          activeChapterId={activeChapterId}
          activePrincipleId={activePrincipleId}
          language={language}
          onJumpToPrinciple={handleNavigatePrinciple}
          onExpandedChange={handleContentsExpandedChange}
        />

        {PHILOSOPHY_CHAPTERS.map((chapter) => (
          <PhilosophyChapter
            key={chapter.id}
            chapter={chapter}
            principles={getPrinciplesForChapter(chapter.id)}
            language={language}
            activePrincipleId={activePrincipleId}
            onNavigatePrinciple={handleNavigatePrinciple}
            onSelectPrinciple={handleSelectPrinciple}
            registerAnchor={registerAnchor}
            webglFallback={webglFallback}
            setChapterRef={setChapterRef}
          />
        ))}

        <ClosingReflection language={language} />
      </div>
    </div>
  );
}
