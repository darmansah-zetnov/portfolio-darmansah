import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ACHIEVEMENT_ITEMS } from '../data/achievements';
import { useTheme } from '../context/ThemeContext';
import {
  ArchivePreloader,
  hasArchivePreloadCompleted,
} from '../components/home/ArchivePreloader';
import { CertificateGallery } from '../components/home/CertificateGallery';

type IntroStage = 'black-intro' | 'homepage-reveal' | 'cert-entering' | 'complete';

export function HomePage() {
  const { theme } = useTheme();
  const frameAnchorRef = useRef<HTMLDivElement | null>(null);

  const [introStage, setIntroStage] = useState<IntroStage>(() =>
    hasArchivePreloadCompleted() ? 'complete' : 'black-intro'
  );

  const preloadAssets = useMemo(
    () =>
      ACHIEVEMENT_ITEMS.map((item) => item.imageSrc).filter(
        (src): src is string => typeof src === 'string' && src.length > 0
      ),
    []
  );

  const handleStageReveal = useCallback(() => {
    setIntroStage((prev) => (prev === 'black-intro' ? 'homepage-reveal' : prev));
  }, []);

  const handleBlackIntroComplete = useCallback(() => {
    setIntroStage((prev) =>
      prev === 'black-intro' || prev === 'homepage-reveal' ? 'cert-entering' : prev
    );
  }, []);

  const handleCertEntranceComplete = useCallback(() => {
    setIntroStage('complete');
  }, []);

  const introVisible = introStage === 'black-intro' || introStage === 'homepage-reveal';
  const stageRevealed = introStage !== 'black-intro';
  const certIntroPhase =
    introStage === 'black-intro' || introStage === 'homepage-reveal'
      ? 'hidden'
      : introStage === 'cert-entering'
        ? 'entering'
        : 'done';
  const ready = introStage === 'complete';

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-home-lock', 'true');
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    return () => {
      root.removeAttribute('data-home-lock');
    };
  }, []);

  return (
    <div
      data-home-theme={theme}
      className={`philosophy-type fixed inset-0 h-full w-full overflow-hidden overscroll-none transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        theme === 'light' ? 'bg-[#F2F4F7] text-[#0D0F14]' : 'bg-[#000000] text-[#F4F1F8]'
      }`}
    >
      {introVisible ? (
        <ArchivePreloader
          assetUrls={preloadAssets}
          theme={theme}
          anchorRef={frameAnchorRef}
          onStageReveal={handleStageReveal}
          onComplete={handleBlackIntroComplete}
        />
      ) : null}
      <CertificateGallery
        ready={ready}
        stageRevealed={stageRevealed}
        frameOverlayActive={introVisible}
        certIntroPhase={certIntroPhase}
        onCertEntranceComplete={handleCertEntranceComplete}
        externalFrameAnchorRef={frameAnchorRef}
      />
    </div>
  );
}
