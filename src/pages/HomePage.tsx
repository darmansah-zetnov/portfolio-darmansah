import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ACHIEVEMENT_ITEMS } from '../data/achievements';
import { useTheme } from '../context/ThemeContext';
import { useGlobalTransition } from '../context/GlobalTransitionContext';
import { resolveSpecialistReturnFocusId } from '../utils/certificateGallery';
import {
  ArchivePreloader,
  hasArchivePreloadCompleted,
} from '../components/home/ArchivePreloader';
import { CertificateGallery } from '../components/home/CertificateGallery';

type IntroStage = 'black-intro' | 'homepage-reveal' | 'cert-entering' | 'complete';

export function HomePage() {
  const { theme } = useTheme();
  const { markDestinationReady } = useGlobalTransition();
  const location = useLocation();
  const navigate = useNavigate();
  const frameAnchorRef = useRef<HTMLDivElement | null>(null);

  const returnFocusAchievementId = useMemo(
    () => resolveSpecialistReturnFocusId(location.state),
    [location.state]
  );

  // Capture the temporary return-home focus request once so clearing router
  // state does not disturb the already-mounted gallery.
  const [pendingFocusId, setPendingFocusId] = useState<string | null>(
    () => returnFocusAchievementId
  );

  useEffect(() => {
    if (returnFocusAchievementId) {
      setPendingFocusId(returnFocusAchievementId);
    }
  }, [returnFocusAchievementId]);

  const [introStage, setIntroStage] = useState<IntroStage>(() =>
    hasArchivePreloadCompleted() || Boolean(returnFocusAchievementId)
      ? 'complete'
      : 'black-intro'
  );

  useEffect(() => {
    if (returnFocusAchievementId) {
      setIntroStage('complete');
    }
  }, [returnFocusAchievementId]);

  // When returning to "/" without a specialist focus target (e.g. from /philosophy),
  // signal destination ready cleanly once initial frames paint.
  useEffect(() => {
    if (pendingFocusId || returnFocusAchievementId) return;
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        markDestinationReady('/');
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
    };
  }, [markDestinationReady, pendingFocusId, returnFocusAchievementId]);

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

  const handleFocusAchievementConsumed = useCallback(() => {
    setPendingFocusId(null);
    markDestinationReady('/');
    if (resolveSpecialistReturnFocusId(location.state)) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, markDestinationReady, navigate]);

  const introVisible = introStage === 'black-intro' || introStage === 'homepage-reveal';
  const stageRevealed = introStage === 'cert-entering' || introStage === 'complete';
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
      className={`philosophy-type relative flex w-full flex-1 flex-col overflow-x-clip overscroll-y-none transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        theme === 'light' ? 'bg-[#BFBFBF] text-[#111111]' : 'bg-[#000000] text-[#F2F2F2]'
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
        focusAchievementId={pendingFocusId}
        onFocusAchievementConsumed={handleFocusAchievementConsumed}
        onCertEntranceComplete={handleCertEntranceComplete}
        externalFrameAnchorRef={frameAnchorRef}
      />
    </div>
  );
}
