import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  PHILOSOPHY_CHAPTERS,
  PHILOSOPHY_PRINCIPLES,
  type LanguageCode,
  type SculptureKey,
} from '../data/philosophy';
import {
  getChapterByPrinciple,
  getPrincipleBySlug,
  getPrincipleSlug,
  getPrinciplesForChapter,
} from '../utils/philosophyState';
import { PhilosophyHero } from '../components/philosophy/PhilosophyHero';
import { PhilosophyIntroduction } from '../components/philosophy/PhilosophyIntroduction';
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
  const [language, setLanguage] = useState<LanguageCode>('en');
  const [activeChapterId, setActiveChapterId] = useState<string>(PHILOSOPHY_CHAPTERS[0].id);
  const [activePrincipleId, setActivePrincipleId] = useState<string>(PHILOSOPHY_PRINCIPLES[0].id);
  const [webglFallback, setWebglFallback] = useState(false);

  const anchorRefs = useRef<Partial<Record<SculptureKey, HTMLDivElement | null>>>({});
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({});

  const registerAnchor = useCallback((key: SculptureKey, el: HTMLDivElement | null) => {
    anchorRefs.current[key] = el;
  }, []);

  const setChapterRef = useCallback((chapterId: string, el: HTMLElement | null) => {
    chapterRefs.current[chapterId] = el;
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
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // Honor deep-link URL fragment (e.g. /philosophy#manusia) on initial load
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const match = getPrincipleBySlug(window.location.hash);
    if (!match) return;
    setActivePrincipleId(match.id);
    setActiveChapterId(match.chapterId);
    const el = document.getElementById(getPrincipleSlug(match));
    if (el) {
      requestAnimationFrame(() => el.scrollIntoView({ behavior: 'auto', block: 'start' }));
    }
  }, []);

  // Enable subtle vertical scroll-snap proximity exclusively on /philosophy
  useEffect(() => {
    document.documentElement.setAttribute('data-book-scroll', 'true');
    return () => {
      document.documentElement.removeAttribute('data-book-scroll');
    };
  }, []);

  // Scroll-aware active principle tracking (never hijacks scrolling)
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

      <div className="relative z-10">
        <PhilosophyHero registerAnchor={registerAnchor} webglFallback={webglFallback} />

        <PhilosophyIntroduction language={language} onChangeLanguage={setLanguage} />

        <PhilosophyContents
          activeChapterId={activeChapterId}
          activePrincipleId={activePrincipleId}
          language={language}
          onJumpToPrinciple={handleNavigatePrinciple}
        />

        {PHILOSOPHY_CHAPTERS.map((chapter) => (
          <PhilosophyChapter
            key={chapter.id}
            chapter={chapter}
            principles={getPrinciplesForChapter(chapter.id)}
            language={language}
            activePrincipleId={activePrincipleId}
            onChangeLanguage={setLanguage}
            onNavigatePrinciple={handleNavigatePrinciple}
            onSelectPrinciple={handleSelectPrinciple}
            registerAnchor={registerAnchor}
            webglFallback={webglFallback}
            setChapterRef={setChapterRef}
          />
        ))}

        <ClosingReflection language={language} onChangeLanguage={setLanguage} />
      </div>
    </div>
  );
}
