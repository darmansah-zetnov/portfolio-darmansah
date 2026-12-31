import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LeadershipContentSection,
  LeadershipDepthOfFieldGallery,
  LeadershipMediaViewer,
} from '../components/leadership';
import {
  SpecialistHero,
  SpecialistPageHeader,
  SpecialistPageLayout,
} from '../components/specialist';
import { useLanguage } from '../context/LanguageContext';
import { useSound } from '../context/SoundContext';
import {
  LEADERSHIP_ARTIFACTS,
  LEADERSHIP_CONTENT_SECTIONS,
  wrapArtifactIndex,
} from '../data/leadership';
import { SPECIALIST_PAGES } from '../data/routes';
import type { LeadershipScrollStoryFrame } from '../utils/leadershipScrollStory';

/**
 * Scroll-driven Depth of Field & Center-Focus Artifact Experience for /leadership (V6).
 *
 * - Current single genuine artifact (`jcl-best-outlet-head`): calm rack-focus pull into
 *   razor-sharp 0px focus with zero fake side panels or duplicates.
 * - Multi-artifact state (automatic at >=2 real items): continuous reversible vertical
 *   scrolling shifts sharp focus from one artifact to the next with neutral bokeh blur on sides.
 * - Fullscreen viewer remains completely independent and filter-free for crisp document inspection.
 */
export function LeadershipPage() {
  const { language } = useLanguage();
  const { setSceneState } = useSound();
  const config = SPECIALIST_PAGES['/leadership'];

  const [viewerOpen, setViewerOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setSceneState({ viewerOpen });
  }, [viewerOpen, setSceneState]);

  useEffect(() => {
    return () => {
      setSceneState({ viewerOpen: false });
    };
  }, [setSceneState]);

  const heroWrapRef = useRef<HTMLDivElement | null>(null);
  const scrollCueRef = useRef<HTMLSpanElement | null>(null);
  const viewerTriggerRef = useRef<HTMLElement | null>(null);
  const imageRefs = useRef<Array<HTMLImageElement | null>>([]);
  const savedScrollYRef = useRef<number | null>(null);

  const hasArtifacts = LEADERSHIP_ARTIFACTS.length > 0;
  const populatedSections = LEADERSHIP_CONTENT_SECTIONS.filter(
    (section) => section.entries.length > 0
  );

  const handleHeroProgressFrame = useCallback((frame: LeadershipScrollStoryFrame) => {
    const heroEl = heroWrapRef.current;
    if (heroEl) {
      heroEl.style.opacity = frame.hero.opacity.toFixed(3);
      heroEl.style.transform = `translate3d(0px, ${frame.hero.translateYPx.toFixed(2)}px, 0px) scale(${frame.hero.scale.toFixed(4)})`;
    }
    const cueEl = scrollCueRef.current;
    if (cueEl) {
      cueEl.style.opacity = frame.cueOpacity.toFixed(3);
    }
  }, []);

  const handleInspect = useCallback((index: number, triggerEl: HTMLElement | null) => {
    if (typeof window !== 'undefined') {
      savedScrollYRef.current = window.scrollY;
    }
    setActiveIndex(wrapArtifactIndex(index, LEADERSHIP_ARTIFACTS.length));
    viewerTriggerRef.current = triggerEl;
    setViewerOpen(true);
  }, []);

  const handleCloseViewer = useCallback(() => {
    setViewerOpen(false);
    if (typeof window !== 'undefined' && savedScrollYRef.current !== null) {
      const targetY = savedScrollYRef.current;
      savedScrollYRef.current = null;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'instant' });
      });
    }
  }, []);

  const handleViewerIndexChange = useCallback((nextIndex: number) => {
    setActiveIndex(wrapArtifactIndex(nextIndex, LEADERSHIP_ARTIFACTS.length));
  }, []);

  const getSourceRect = useCallback((): DOMRect | null => {
    const el = imageRefs.current[activeIndex];
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return rect;
  }, [activeIndex]);

  const handleRegisterImage = useCallback((index: number, node: HTMLImageElement | null) => {
    imageRefs.current[index] = node;
  }, []);

  const scrollCueLabel = language === 'id' ? 'Gulir' : 'Scroll';

  return (
    <SpecialistPageLayout routePath="/leadership" align="top">
      {/* Opening Hero Beat */}
      <div
        ref={heroWrapRef}
        className="flex min-h-[calc(52svh-4rem)] flex-col justify-between gap-12 will-change-[transform,opacity] sm:min-h-[calc(58svh-4rem)] lg:min-h-[calc(64svh-4rem)]"
      >
        <div>
          <SpecialistPageHeader
            chapterIndex={config.chapterIndex}
            categoryLabel={config.categoryLabel}
          />
          <SpecialistHero
            title={config.title}
            subtitle={config.subtitle}
            description={config.description?.[language]}
          />
        </div>

        {hasArtifacts ? (
          <span
            ref={scrollCueRef}
            className="type-control self-start text-[11px] font-medium tracking-[0.08em] text-[var(--spec-text-secondary)] transition-opacity duration-300 will-change-[opacity]"
          >
            {scrollCueLabel}
          </span>
        ) : null}
      </div>

      {/* Scroll-driven Depth of Field & Center-Focus Gallery */}
      {hasArtifacts ? (
        <LeadershipDepthOfFieldGallery
          artifacts={LEADERSHIP_ARTIFACTS}
          activeIndex={activeIndex}
          language={language}
          onActiveIndexChange={handleViewerIndexChange}
          onRegisterImage={handleRegisterImage}
          onInspect={handleInspect}
          onHeroProgressFrame={handleHeroProgressFrame}
        />
      ) : null}

      {/* Future factual content modules remain hidden while empty */}
      {populatedSections.length > 0 ? (
        <div className="mt-[clamp(2rem,5svh,4rem)]">
          {populatedSections.map((section) => (
            <LeadershipContentSection key={section.id} section={section} language={language} />
          ))}
        </div>
      ) : null}

      {/* Independent filter-free fullscreen viewer */}
      {hasArtifacts ? (
        <LeadershipMediaViewer
          artifacts={LEADERSHIP_ARTIFACTS}
          activeIndex={activeIndex}
          isOpen={viewerOpen}
          language={language}
          onClose={handleCloseViewer}
          onChangeIndex={handleViewerIndexChange}
          restoreFocusEl={viewerTriggerRef.current}
          getSourceRect={getSourceRect}
        />
      ) : null}
    </SpecialistPageLayout>
  );
}
