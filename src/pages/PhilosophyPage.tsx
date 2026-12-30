import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  PHILOSOPHY_CHAPTERS,
  PHILOSOPHY_PRINCIPLES,
  type SculptureKey,
} from '../data/philosophy';
import { useLanguage } from '../context/LanguageContext';
import { useGlobalTransition } from '../context/GlobalTransitionContext';
import {
  getChapterByPrinciple,
  getPrincipleBySlug,
  getPrincipleSlug,
} from '../utils/philosophyState';
import type { PrinciplesTimelineState } from '../utils/principlesTimeline';
import { PhilosophyHero } from '../components/philosophy/PhilosophyHero';
import { PhilosophyContents } from '../components/philosophy/PhilosophyContents';
import {
  PrinciplesCinematicStage,
  type PrinciplesCinematicStageHandle,
} from '../components/philosophy/PrinciplesCinematicStage';
import { ClosingReflection } from '../components/philosophy/ClosingReflection';
import { ReadingProgressHairline } from '../components/philosophy/ReadingProgressHairline';

export function PhilosophyPage() {
  const { language } = useLanguage();
  const { markDestinationReady } = useGlobalTransition();
  const [activeChapterId, setActiveChapterId] = useState<string>(PHILOSOPHY_CHAPTERS[0].id);
  const [activePrincipleId, setActivePrincipleId] = useState<string>(PHILOSOPHY_PRINCIPLES[0].id);
  const [webglFallback, setWebglFallback] = useState(false);

  const anchorRefs = useRef<Partial<Record<SculptureKey, HTMLDivElement | null>>>({});
  const stageNavRef = useRef<PrinciplesCinematicStageHandle | null>(null);
  const timelineStateRef = useRef<PrinciplesTimelineState | null>({
    active: false,
    activeIndex: 0,
    progress: 0,
    cues: {},
  });

  const registerAnchor = useCallback((key: SculptureKey, el: HTMLDivElement | null) => {
    anchorRefs.current[key] = el;
  }, []);

  const activePrinciple =
    PHILOSOPHY_PRINCIPLES.find((item) => item.id === activePrincipleId) ?? PHILOSOPHY_PRINCIPLES[0];

  const handleActivePrincipleChange = useCallback((principleId: string, chapterId: string) => {
    setActivePrincipleId(principleId);
    setActiveChapterId(chapterId);
  }, []);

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
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (stageNavRef.current?.scrollToPrinciple(target.id, prefersReducedMotion)) {
      return;
    }

    const el = document.getElementById(slug);
    if (el) {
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
        // Wait two frames so the unified ScrollTrigger has finished computing pin offsets
        let raf2 = 0;
        const raf1 = window.requestAnimationFrame(() => {
          raf2 = window.requestAnimationFrame(() => {
            if (!stageNavRef.current?.scrollToPrinciple(match.id, true)) {
              const el = document.getElementById(getPrincipleSlug(match));
              el?.scrollIntoView({ behavior: 'auto', block: 'start' });
            }
          });
        });
        return () => {
          window.cancelAnimationFrame(raf1);
          window.cancelAnimationFrame(raf2);
        };
      }
    }
    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Signal destination readiness to the global radial transition overlay once painted
  useEffect(() => {
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        markDestinationReady('/philosophy');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [markDestinationReady]);

  // Enable subtle purple scrollbar styling exclusively on /philosophy
  useEffect(() => {
    document.documentElement.setAttribute('data-book-scroll', 'true');
    return () => {
      document.documentElement.removeAttribute('data-book-scroll');
    };
  }, []);

  // Reduced-motion fallback active-principle tracking (cinematic mode emits directly from timeline)
  useEffect(() => {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (!mq.matches) return;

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

  // One-time choreographed editorial scroll-reveal for [data-editorial-reveal] typography elements
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targets = Array.from(document.querySelectorAll<HTMLElement>('[data-editorial-reveal]'));
    if (targets.length === 0) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || typeof IntersectionObserver === 'undefined') {
      targets.forEach((el) => el.setAttribute('data-editorial-reveal', 'visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i += 1) {
          const entry = entries[i];
          if (entry.isIntersecting) {
            entry.target.setAttribute('data-editorial-reveal', 'visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.08 }
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [language]);

  return (
    <div className="philosophy-type relative min-h-screen bg-[#000000] text-[#F4F1F8]">
      <ReadingProgressHairline />

      <div className="relative">
        <PhilosophyHero language={language} />

        <PhilosophyContents
          activeChapterId={activeChapterId}
          activePrincipleId={activePrincipleId}
          language={language}
          onJumpToPrinciple={handleNavigatePrinciple}
        />

        <PrinciplesCinematicStage
          ref={stageNavRef}
          principles={PHILOSOPHY_PRINCIPLES}
          language={language}
          activePrincipleId={activePrincipleId}
          activeSculptureKey={activePrinciple.sculptureKey}
          timelineStateRef={timelineStateRef}
          anchorRefs={anchorRefs}
          registerAnchor={registerAnchor}
          webglFallback={webglFallback}
          onWebglFallback={setWebglFallback}
          onActivePrincipleChange={handleActivePrincipleChange}
          onNavigatePrinciple={handleNavigatePrinciple}
          onSelectPrinciple={handleSelectPrinciple}
        />

        <ClosingReflection language={language} />
      </div>
    </div>
  );
}
