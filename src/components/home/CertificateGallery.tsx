import {
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGlobalTransition } from '../../context/GlobalTransitionContext';
import {
  ACHIEVEMENT_ITEMS,
  HOMEPAGE_SHOWCASE_COPY,
  HOMEPAGE_TELKOM_CERTIFICATE_COPY,
  getAchievementText,
  type AchievementItem,
  type LocalizedText,
} from '../../data/achievements';
import {
  computeCertificateVisualState,
  computeGalleryPanelPose,
  computeShortestCircularDelta,
  getGalleryWaveConfig,
  resolveAchievementSlideIndex,
  resolveStableActiveIndex,
  wrapCircularOffset,
} from '../../utils/certificateGallery';
import {
  CAROUSEL_PHYSICS,
  applyMomentumFriction,
  computeReleaseVelocitySlidesPerSec,
  computeVerticalConveyorPose,
  computeWaveVelocityNorm,
  computeWeightedDragProgress,
  consumeWheelStep,
  createWheelAccumulatorState,
  getDesktopConveyorCardWidth,
  normalizeWheelDeltaPx,
  predictMagneticSnapTarget,
  stepCriticallyDampedDetent,
} from '../../utils/carouselPhysics';
import {
  computeCornerFrameGeometry,
  roundToEvenPx,
  shouldEngageWebGLOverlay,
  snapToDevicePixel,
} from '../../utils/certificateRendering';
import {
  CENTER_GLITCH_SLITS,
  clampProgress01,
  computeBarcodeEchoOffset,
  computeBarcodeGlitchBands,
  computeBarcodeScanDistortion,
  computeCenterSlitBridgeOpacity,
  computeCenterSlitShutterScale,
  computeFullRowGlitch,
  computeGlitchBurstEnergy,
  computeProgressClipPath,
  computeRightClipInsetPercent,
} from '../../utils/barcodeProgress';
import { useLanguage } from '../../context/LanguageContext';
import { useSound } from '../../context/SoundContext';
import { useTheme } from '../../context/ThemeContext';
import {
  clampRecoveredDwellMs,
  isDocumentVisible,
  shouldCancelCarouselMotion,
  shouldPauseCarouselDwell,
  subscribePageLifecycle,
} from '../../utils/pageLifecycle';
import { CertificatePlate, StationaryCornerFrame } from './CertificatePlate';
import {
  WebGLFlagStage,
  type WebGLFlagStageHandle,
  type WebGLPanelPose,
} from './WebGLFlagStage';
import {
  BARCODE_VIEWBOX_WIDTH,
  BarcodeProgressBar,
  type BarcodeProgressDomRefs,
} from './BarcodeProgressBar';

interface IndexCategory {
  id: string;
  indexLabel: LocalizedText;
  indexMeta: string;
  route: Exclude<AchievementItem['route'], never>;
  ctaLabel: LocalizedText;
  firstSlideIndex: number;
}

interface ShowcaseEntry {
  id: string;
  categoryIndex: number;
  indexLabel: LocalizedText;
  indexMeta: string;
  marqueeLabel: string;
  outerMetaTopLeft: LocalizedText;
  outerMetaBottomRight: LocalizedText;
  item: AchievementItem;
  title: LocalizedText;
  description: LocalizedText;
}

/**
 * Curated 4-slide showcase grouped into the 3 Editorial Index rows.
 * Derived strictly by stable achievement ID from ACHIEVEMENT_ITEMS and localized
 * homepage summary copy from HOMEPAGE_SHOWCASE_COPY (single source of truth).
 */
function buildShowcaseEntries(): ShowcaseEntry[] {
  const specs: Array<{
    id: string;
    achievementId: string;
    categoryIndex: number;
    copyKey: keyof typeof HOMEPAGE_SHOWCASE_COPY;
    marqueeLabel: string;
    outerMetaTopLeft: LocalizedText;
    outerMetaBottomRight: LocalizedText;
    captionOverride?: {
      title: LocalizedText;
      description: LocalizedText;
    };
  }> = [
    {
      id: 'leadership',
      achievementId: 'jcl-best-outlet-head',
      categoryIndex: 0,
      copyKey: 'leadership',
      marqueeLabel: 'LEADERSHIP',
      outerMetaTopLeft: { en: 'OPERATIONAL LEAD', id: 'PEMIMPIN OPERASI' },
      outerMetaBottomRight: { en: 'STORE MANAGEMENT', id: 'MANAJEMEN TOKO' },
    },
    {
      id: 'innovation-finalist',
      achievementId: 'ai-talent-hub-finalist',
      categoryIndex: 1,
      copyKey: 'innovation',
      marqueeLabel: 'INNOVATION',
      outerMetaTopLeft: { en: 'AI TALENT HUB', id: 'AI TALENT HUB' },
      outerMetaBottomRight: { en: 'PROTOTYPE & VR', id: 'PROTOTIPE & VR' },
    },
    {
      id: 'innovation-telkom',
      achievementId: 'telkom-ai-talent-hub',
      categoryIndex: 1,
      copyKey: 'innovation',
      marqueeLabel: 'TALENT HUB',
      outerMetaTopLeft: { en: 'AI TALENT HUB', id: 'AI TALENT HUB' },
      outerMetaBottomRight: { en: 'AI DEVELOPMENT', id: 'PENGEMBANGAN AI' },
      captionOverride: HOMEPAGE_TELKOM_CERTIFICATE_COPY,
    },
    {
      id: 'engineering',
      achievementId: 'engineering-systems-structure',
      categoryIndex: 2,
      copyKey: 'engineering',
      marqueeLabel: 'ENGINEERING',
      outerMetaTopLeft: { en: 'CYBERSECURITY TRACK', id: 'JALUR CYBERSECURITY' },
      outerMetaBottomRight: { en: 'SYSTEMS & SECURITY', id: 'SISTEM & KEAMANAN' },
    },
  ];

  const resolved: ShowcaseEntry[] = [];
  for (const spec of specs) {
    const item = ACHIEVEMENT_ITEMS.find((candidate) => candidate.id === spec.achievementId);
    if (!item) continue;
    const copy = HOMEPAGE_SHOWCASE_COPY[spec.copyKey];
    resolved.push({
      id: spec.id,
      categoryIndex: spec.categoryIndex,
      indexLabel: copy.indexLabel,
      indexMeta: copy.indexMeta,
      marqueeLabel: spec.marqueeLabel,
      outerMetaTopLeft: spec.outerMetaTopLeft,
      outerMetaBottomRight: spec.outerMetaBottomRight,
      item,
      title: spec.captionOverride?.title ?? copy.title,
      description: spec.captionOverride?.description ?? copy.description,
    });
  }
  return resolved;
}

const SHOWCASE_ENTRIES: ShowcaseEntry[] = buildShowcaseEntries();
const DESKTOP_MARQUEE_WORDS: readonly string[] = SHOWCASE_ENTRIES.map((entry) => entry.marqueeLabel);

function findFirstSlideIndexForCategory(categoryIndex: number): number {
  const idx = SHOWCASE_ENTRIES.findIndex((entry) => entry.categoryIndex === categoryIndex);
  return idx >= 0 ? idx : 0;
}

/**
 * Strictly three bottom Editorial Index rows:
 * LEADERSHIP (2026) -> 1× 4s bar
 * INNOVATION (2025) -> 2× 4s bars
 * ENGINEERING (IN PROGRESS) -> 1× 4s bar
 */
const INDEX_CATEGORIES: IndexCategory[] = [
  {
    id: 'leadership',
    indexLabel: HOMEPAGE_SHOWCASE_COPY.leadership.indexLabel,
    indexMeta: HOMEPAGE_SHOWCASE_COPY.leadership.indexMeta,
    route: '/leadership',
    ctaLabel: { en: 'Explore Leadership', id: 'Jelajahi Leadership' },
    firstSlideIndex: findFirstSlideIndexForCategory(0),
  },
  {
    id: 'innovation',
    indexLabel: HOMEPAGE_SHOWCASE_COPY.innovation.indexLabel,
    indexMeta: HOMEPAGE_SHOWCASE_COPY.innovation.indexMeta,
    route: '/innovation',
    ctaLabel: { en: 'Explore Innovation', id: 'Jelajahi Innovation' },
    firstSlideIndex: findFirstSlideIndexForCategory(1),
  },
  {
    id: 'engineering',
    indexLabel: HOMEPAGE_SHOWCASE_COPY.engineering.indexLabel,
    indexMeta: HOMEPAGE_SHOWCASE_COPY.engineering.indexMeta,
    route: '/engineering',
    ctaLabel: { en: 'Explore Engineering', id: 'Jelajahi Engineering' },
    firstSlideIndex: findFirstSlideIndexForCategory(2),
  },
];

const TOTAL_SLIDES = SHOWCASE_ENTRIES.length;
const TOTAL_CATEGORIES = INDEX_CATEGORIES.length;
const SHOWCASE_ITEMS: AchievementItem[] = SHOWCASE_ENTRIES.map((entry) => entry.item);
const SIDE_PREVIEW_SCALE = 0.88;

function getCategoryRowIndex(slideIndex: number): number {
  const normalized = ((Math.round(slideIndex) % TOTAL_SLIDES) + TOTAL_SLIDES) % TOTAL_SLIDES;
  return SHOWCASE_ENTRIES[normalized]?.categoryIndex ?? 0;
}
/** Exact 4-second auto-rotation dwell per certificate slide. */
const DWELL_DURATION_MS = 4000;
/** Smooth flat horizontal carousel transitions. */
const AUTO_TRANSITION_SEC = 0.88;
const MANUAL_TRANSITION_SEC = 0.68;

function prefersReducedMotionNow(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function modIndex(value: number, total: number): number {
  return ((Math.round(value) % total) + total) % total;
}

interface CertificateGalleryProps {
  ready?: boolean;
  stageRevealed?: boolean;
  frameOverlayActive?: boolean;
  certIntroPhase?: 'hidden' | 'entering' | 'done';
  focusAchievementId?: string | null;
  onFocusAchievementConsumed?: () => void;
  onCertEntranceComplete?: () => void;
  externalFrameAnchorRef?: RefObject<HTMLDivElement | null>;
}

export function CertificateGallery({
  ready = true,
  stageRevealed,
  frameOverlayActive = false,
  certIntroPhase = 'done',
  focusAchievementId = null,
  onFocusAchievementConsumed,
  onCertEntranceComplete,
  externalFrameAnchorRef,
}: CertificateGalleryProps) {
  const initialFocusIndex = resolveAchievementSlideIndex(SHOWCASE_ENTRIES, focusAchievementId);
  const startSlideIndex = initialFocusIndex >= 0 ? initialFocusIndex : 0;

  const isStageVisible = stageRevealed ?? ready;
  const certIntroPhaseRef = useRef(certIntroPhase);
  certIntroPhaseRef.current = certIntroPhase;
  const onCertEntranceCompleteRef = useRef(onCertEntranceComplete);
  onCertEntranceCompleteRef.current = onCertEntranceComplete;
  const onFocusAchievementConsumedRef = useRef(onFocusAchievementConsumed);
  onFocusAchievementConsumedRef.current = onFocusAchievementConsumed;
  const { language } = useLanguage();
  const { setInteractionVelocity, triggerCardClick } = useSound();
  const { theme } = useTheme();
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const { createLinkClickHandler } = useGlobalTransition();
  const isLight = theme === 'light';

  const stageRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const panelRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scaleRefs = useRef<(HTMLDivElement | null)[]>([]);
  const visualRefs = useRef<(HTMLDivElement | null)[]>([]);
  const plateVisualRefs = useRef<(HTMLDivElement | null)[]>([]);
  const frameAnchorRef = useRef<HTMLDivElement | null>(null);
  const setFrameAnchorNode = useCallback(
    (el: HTMLDivElement | null) => {
      frameAnchorRef.current = el;
      if (externalFrameAnchorRef) {
        externalFrameAnchorRef.current = el;
      }
    },
    [externalFrameAnchorRef]
  );
  const barcodeDomRef = useRef<BarcodeProgressDomRefs | null>(null);
  const indexListRef = useRef<HTMLUListElement | null>(null);
  const rowRefs = useRef<(HTMLLIElement | null)[]>([]);
  const leftLabelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const rightLabelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const contrastOverlayRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const webglStageRef = useRef<WebGLFlagStageHandle | null>(null);

  // Single unified progress & auto-rotation state (zero duplicate timers)
  const progressRef = useRef(startSlideIndex);
  const prevAbsOffsetsRef = useRef<number[]>(
    SHOWCASE_ENTRIES.map((_, idx) => Math.abs(wrapCircularOffset(idx - startSlideIndex, TOTAL_SLIDES)))
  );
  const activeIndexRef = useRef(startSlideIndex);
  const activeItemIdRef = useRef<string>(SHOWCASE_ENTRIES[startSlideIndex]?.item.id ?? '');
  const intendedTargetIndexRef = useRef(startSlideIndex);
  const transitionTokenRef = useRef(0);
  const transitionTweenRef = useRef<gsap.core.Tween | null>(null);
  const indicatorTweenRef = useRef<gsap.core.Tween | null>(null);
  const indicatorTargetIndexRef = useRef(getCategoryRowIndex(startSlideIndex));
  const isIndicatorGlidingRef = useRef(false);
  const isSyncingReturnFocusRef = useRef(initialFocusIndex >= 0);
  const indicatorStateRef = useRef({
    initialized: false,
    yPx: 0,
    heightPx: 15,
    leftWidthPx: 0,
    rightWidthPx: 0,
    progress: 0,
  });
  const isTransitioningRef = useRef(false);
  const dwellElapsedRef = useRef(0);
  const isTabVisibleRef = useRef(true);

  // Pointer drag / touch swipe state
  const pointerDownRef = useRef(false);
  const dragLockedAxisRef = useRef<'none' | 'x' | 'y'>('none');
  const isDraggingRef = useRef(false);
  const didDragRef = useRef(false);
  const dragStartXRef = useRef(0);
  const dragStartYRef = useRef(0);
  const dragStartProgressRef = useRef(0);
  const dragStartIndexRef = useRef(startSlideIndex);
  const lastMoveXRef = useRef(0);
  const lastMoveTimeRef = useRef(0);
  const velocityXRef = useRef(0);
  const dragResetTimerRef = useRef<number | null>(null);
  // Calibrated lens-ring drag, critically damped magnetic detent & 1-step wheel state
  const targetProgressRef = useRef(startSlideIndex);
  const smoothVelRef = useRef(0);
  const detentVelocityRef = useRef(0);
  const isMomentumActiveRef = useRef(false);
  const isWheelUserMotionRef = useRef(false);
  const isManualDragMomentumRef = useRef(false);
  const wheelStateRef = useRef(createWheelAccumulatorState());
  const lastSoundSlideRef = useRef<number | null>(null);

  const [activeIndex, setActiveIndex] = useState(startSlideIndex);
  const [isSyncingReturnFocus, setIsSyncingReturnFocus] = useState(initialFocusIndex >= 0);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : false
  );
  const isDesktopRef = useRef(isDesktop);
  isDesktopRef.current = isDesktop;
  const [panelWidthPx, setPanelWidthPx] = useState<number>(() => {
    if (typeof window === 'undefined') return 520;
    if (window.innerWidth >= 1024) {
      return getDesktopConveyorCardWidth(window.innerWidth, window.innerHeight);
    }
    return roundToEvenPx(getGalleryWaveConfig(window.innerWidth, window.innerHeight).panelWidthPx);
  });
  const panelWidthPxRef = useRef(panelWidthPx);
  panelWidthPxRef.current = panelWidthPx;
  const [reducedMotion, setReducedMotion] = useState<boolean>(prefersReducedMotionNow);
  const webglAvailableRef = useRef(false);
  const webglAllReadyRef = useRef(false);
  const webglReadyByIndexRef = useRef<boolean[]>(SHOWCASE_ENTRIES.map(() => false));

  const handleWebGLStatusChange = useCallback(
    (readyByIndex: boolean[], available: boolean) => {
      webglAvailableRef.current = available;
      webglReadyByIndexRef.current = readyByIndex.slice();
      webglAllReadyRef.current = available && readyByIndex.length > 0 && readyByIndex.every(Boolean);

      const useWebGL =
        available &&
        !prefersReducedMotionNow() &&
        certIntroPhaseRef.current !== 'hidden';

      for (let i = 0; i < plateVisualRefs.current.length; i += 1) {
        const plateEl = plateVisualRefs.current[i];
        if (!plateEl) continue;
        plateEl.style.opacity = useWebGL && readyByIndex[i] ? '0' : '1';
      }

      if (!available) {
        webglStageRef.current?.setMotionActive(false);
      }
    },
    []
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);

    const desktopMq = window.matchMedia('(min-width: 1024px)');
    const onDesktopChange = () => {
      setIsDesktop(desktopMq.matches);
    };
    onDesktopChange();
    desktopMq.addEventListener('change', onDesktopChange);

    return () => {
      mq.removeEventListener('change', onChange);
      desktopMq.removeEventListener('change', onDesktopChange);
    };
  }, []);

  /**
   * Measures exact layout position & solid end cap widths for a category row directly
   * from the permanently mounted left/right typography elements (including horizontal padding).
   */
  const measureRowMetrics = useCallback((index: number) => {
    const rowEl = rowRefs.current[index];
    const leftEl = leftLabelRefs.current[index];
    const rightEl = rightLabelRefs.current[index];
    if (!rowEl || !leftEl || !rightEl) return null;
    const fontSizePx =
      typeof window !== 'undefined'
        ? parseFloat(window.getComputedStyle(leftEl).fontSize) || 11
        : 11;
    const heightPx = Math.min(rowEl.offsetHeight, Math.max(15, Math.round(fontSizePx) + 4));
    const topPx = rowEl.offsetTop + (rowEl.offsetHeight - heightPx) / 2;
    return {
      topPx,
      heightPx,
      leftWidthPx: leftEl.offsetWidth,
      rightWidthPx: rightEl.offsetWidth,
    };
  }, []);

  /**
   * Paints the single persistent full-width editorial glitch loading bar (clipped strictly
   * left -> right across left solid cap + center barcode + right solid cap) and keeps the
   * per-row inverted contrast text overlay clipped to the exact pixel intersection.
   */
  const paintIndicatorState = useCallback((allowGlitch: boolean) => {
    const dom = barcodeDomRef.current;
    const state = indicatorStateRef.current;
    const clamped = clampProgress01(state.progress);
    const rightInsetPct = computeRightClipInsetPercent(clamped);
    const clipPathValue = computeProgressClipPath(clamped);
    const rowWidthPx = dom?.clipLayerEl?.offsetWidth ?? 0;
    const boundaries =
      rowWidthPx > 0 && state.leftWidthPx > 0 && state.rightWidthPx > 0
        ? {
            leftBoundary: state.leftWidthPx / rowWidthPx,
            rightBoundary: 1 - state.rightWidthPx / rowWidthPx,
          }
        : undefined;
    const rowGlitch = allowGlitch ? computeFullRowGlitch(clamped, boundaries) : null;
    const isGlitchActive = Boolean(rowGlitch?.active);
    const rowTransform = `translate3d(0, ${state.yPx.toFixed(2)}px, 0)`;
    const overlayTransform = 'translate3d(0, 0px, 0)';
    const cyanRgb = themeRef.current === 'light' ? '23,23,23' : '242,242,242';
    const magentaRgb = themeRef.current === 'light' ? '85,85,85' : '163,163,163';
    const hasChromatic = isGlitchActive && rowGlitch!.chromaticOpacity > 0.01;
    // Glitch visual filter & opacity apply STRICTLY to the loading indicator bar, never typography
    const barGlitchFilter = hasChromatic
      ? `drop-shadow(${rowGlitch!.chromaticOffsetPx.toFixed(2)}px 0 0 rgba(${cyanRgb},${(rowGlitch!.chromaticOpacity * 0.85).toFixed(3)})) drop-shadow(${(-rowGlitch!.chromaticOffsetPx).toFixed(2)}px 0 0 rgba(${magentaRgb},${(rowGlitch!.chromaticOpacity * 0.78).toFixed(3)}))`
      : 'none';
    const barOpacity = isGlitchActive ? rowGlitch!.barOpacity : 1;

    if (dom) {
      if (dom.rootEl) {
        dom.rootEl.style.transform = rowTransform;
        dom.rootEl.style.filter = barGlitchFilter;
        dom.rootEl.style.opacity = barOpacity.toFixed(3);
        if (state.heightPx > 0) {
          dom.rootEl.style.height = `${state.heightPx.toFixed(2)}px`;
        }
        dom.rootEl.setAttribute('aria-valuenow', String(Math.round(clamped * 100)));
      }
      if (dom.clipLayerEl) {
        dom.clipLayerEl.style.clipPath = clipPathValue;
      }
      if (dom.leftCapEl && state.leftWidthPx > 0) {
        dom.leftCapEl.style.width = `${state.leftWidthPx.toFixed(2)}px`;
      }
      if (dom.rightCapEl && state.rightWidthPx > 0) {
        dom.rightCapEl.style.width = `${state.rightWidthPx.toFixed(2)}px`;
      }
      if (dom.tearLineEl) {
        if (isGlitchActive && rowGlitch!.tearLineOpacity > 0.01) {
          dom.tearLineEl.style.top = `${rowGlitch!.tearLineTopPct}%`;
          dom.tearLineEl.style.height = `${rowGlitch!.tearLineHeightPx}px`;
          dom.tearLineEl.style.opacity = rowGlitch!.tearLineOpacity.toFixed(3);
        } else {
          dom.tearLineEl.style.opacity = '0';
        }
      }
      if (dom.tearLineSecondaryEl) {
        if (isGlitchActive && rowGlitch!.secondaryTearOpacity > 0.01) {
          dom.tearLineSecondaryEl.style.top = `${rowGlitch!.secondaryTearTopPct}%`;
          dom.tearLineSecondaryEl.style.opacity = rowGlitch!.secondaryTearOpacity.toFixed(3);
        } else {
          dom.tearLineSecondaryEl.style.opacity = '0';
        }
      }

      const burstEnergy = allowGlitch ? computeGlitchBurstEnergy(clamped, boundaries) : 0;

      if (dom.baseSlabsEl) {
        const baseOpacity = burstEnergy > 0.02 ? Math.max(0.76, 1 - burstEnergy * 0.24) : 1;
        dom.baseSlabsEl.setAttribute('opacity', baseOpacity.toFixed(3));
      }

      if (dom.echoGroupEl) {
        if (allowGlitch) {
          const echo = computeBarcodeEchoOffset(clamped, boundaries);
          dom.echoGroupEl.setAttribute('transform', `translate(${echo.xShiftUnits.toFixed(2)} 0)`);
          dom.echoGroupEl.setAttribute('opacity', echo.opacity.toFixed(3));
        } else {
          dom.echoGroupEl.setAttribute('transform', 'translate(0 0)');
          dom.echoGroupEl.setAttribute('opacity', '0');
        }
      }

      const bands = allowGlitch ? computeBarcodeGlitchBands(clamped, boundaries) : null;
      for (let b = 0; b < dom.glitchBandEls.length; b += 1) {
        const bandEl = dom.glitchBandEls[b];
        if (!bandEl) continue;
        const bandState = bands ? bands[b] : null;
        if (bandState && bandState.opacity > 0.001) {
          bandEl.setAttribute('transform', `translate(${bandState.xShiftUnits.toFixed(2)} 0)`);
          bandEl.setAttribute('opacity', bandState.opacity.toFixed(3));
        } else {
          bandEl.setAttribute('transform', 'translate(0 0)');
          bandEl.setAttribute('opacity', '0');
        }
      }

      if (dom.scanSliceEl) {
        if (allowGlitch) {
          const scan = computeBarcodeScanDistortion(clamped, boundaries);
          const xUnits = Math.max(
            0,
            Math.min(
              BARCODE_VIEWBOX_WIDTH * (1 - scan.widthNorm),
              scan.xNorm * BARCODE_VIEWBOX_WIDTH + scan.xShiftUnits
            )
          );
          dom.scanSliceEl.setAttribute('x', xUnits.toFixed(2));
          dom.scanSliceEl.setAttribute(
            'width',
            (scan.widthNorm * BARCODE_VIEWBOX_WIDTH).toFixed(2)
          );
          dom.scanSliceEl.setAttribute('opacity', scan.opacity.toFixed(3));
        } else {
          dom.scanSliceEl.setAttribute('opacity', '0');
        }
      }

      for (let i = 0; i < CENTER_GLITCH_SLITS.length; i += 1) {
        const bridgeEl = dom.slitBridgeEls[i];
        if (!bridgeEl) continue;
        if (allowGlitch) {
          const opacity = computeCenterSlitBridgeOpacity(i, clamped, boundaries);
          const scaleY = computeCenterSlitShutterScale(i, clamped, boundaries);
          bridgeEl.setAttribute('opacity', opacity.toFixed(3));
          bridgeEl.style.transform = `scaleY(${scaleY.toFixed(3)})`;
        } else {
          bridgeEl.setAttribute('opacity', '0');
          bridgeEl.style.transform = 'scaleY(1)';
        }
      }
    }

    const barTop = state.yPx;
    const barBottom = state.yPx + state.heightPx;

    for (let i = 0; i < TOTAL_CATEGORIES; i += 1) {
      const leftEl = leftLabelRefs.current[i];
      const rightEl = rightLabelRefs.current[i];
      // Keep category and year/status typography strictly still, crisp, and free of any glitch or blink
      if (leftEl) {
        leftEl.style.transform = 'translate3d(0, 0px, 0)';
        leftEl.style.textShadow = 'none';
        leftEl.style.opacity = '1';
      }
      if (rightEl) {
        rightEl.style.transform = 'translate3d(0, 0px, 0)';
        rightEl.style.textShadow = 'none';
        rightEl.style.opacity = '1';
      }

      const rowEl = rowRefs.current[i];
      const overlayEl = contrastOverlayRefs.current[i];
      if (!rowEl || !overlayEl) continue;

      const rowTop = rowEl.offsetTop;
      const rowHeight = rowEl.offsetHeight;
      const rowBottom = rowTop + rowHeight;
      const overlapTop = Math.max(rowTop, barTop);
      const overlapBottom = Math.min(rowBottom, barBottom);

      if (clamped <= 0.0005 || overlapBottom <= overlapTop) {
        overlayEl.style.clipPath = 'inset(0 100% 0 0)';
        overlayEl.style.transform = overlayTransform;
        overlayEl.style.textShadow = 'none';
        overlayEl.style.opacity = '1';
      } else {
        const topInset = Math.max(0, overlapTop - rowTop);
        const bottomInset = Math.max(0, rowBottom - overlapBottom);
        overlayEl.style.clipPath = `inset(${topInset.toFixed(2)}px ${rightInsetPct.toFixed(3)}% ${bottomInset.toFixed(2)}px 0)`;
        overlayEl.style.transform = overlayTransform;
        overlayEl.style.textShadow = 'none';
        overlayEl.style.opacity = '1';
      }
    }
  }, []);

  // Repaint barcode glitch tint strictly on theme switch without tearing down carousel or indicator state
  useEffect(() => {
    paintIndicatorState(false);
  }, [theme, paintIndicatorState]);

  /**
   * Drives the single barcode strip strictly left -> right during active category dwell.
   */
  const renderIndicatorDom = useCallback(
    (progressRatio: number) => {
      indicatorStateRef.current.progress = clampProgress01(progressRatio);
      paintIndicatorState(!reducedMotion && !isIndicatorGlidingRef.current);
    },
    [paintIndicatorState, reducedMotion]
  );

  /**
   * Smoothly repositions the single persistent barcode indicator from its current
   * interpolated coordinates to the target row without unmounting or duplicating it.
   */
  const moveIndicatorToIndex = useCallback(
    (
      targetIndex: number,
      options?: { duration?: number; ease?: string; resetProgress?: boolean }
    ) => {
      const normalized = getCategoryRowIndex(targetIndex);
      const shouldResetProgress = options?.resetProgress ?? true;

      if (
        indicatorTweenRef.current?.isActive?.() &&
        indicatorTargetIndexRef.current === normalized &&
        shouldResetProgress
      ) {
        return;
      }

      const target = measureRowMetrics(normalized);
      if (!target) {
        indicatorTargetIndexRef.current = normalized;
        return;
      }

      const state = indicatorStateRef.current;

      // Never animate/rewind progress backwards from right to left when switching categories
      // or restarting dwell; jump cleanly to the target row at 0% and fill forward only.
      if (reducedMotion || !state.initialized || options?.duration === 0 || shouldResetProgress) {
        indicatorTweenRef.current?.kill();
        indicatorTweenRef.current = null;
        isIndicatorGlidingRef.current = false;
        indicatorTargetIndexRef.current = normalized;
        state.initialized = true;
        state.yPx = target.topPx;
        state.heightPx = target.heightPx;
        state.leftWidthPx = target.leftWidthPx;
        state.rightWidthPx = target.rightWidthPx;
        state.progress = reducedMotion
          ? 1
          : shouldResetProgress
            ? 0
            : clampProgress01(dwellElapsedRef.current / DWELL_DURATION_MS);
        paintIndicatorState(false);
        return;
      }

      const targetProgress = state.progress;
      const alreadySettled =
        Math.abs(state.yPx - target.topPx) < 0.5 &&
        Math.abs(state.heightPx - target.heightPx) < 0.5 &&
        Math.abs(state.leftWidthPx - target.leftWidthPx) < 0.5 &&
        Math.abs(state.rightWidthPx - target.rightWidthPx) < 0.5 &&
        Math.abs(state.progress - targetProgress) < 0.002;

      if (alreadySettled) {
        indicatorTweenRef.current?.kill();
        indicatorTweenRef.current = null;
        isIndicatorGlidingRef.current = false;
        indicatorTargetIndexRef.current = normalized;
        state.yPx = target.topPx;
        state.heightPx = target.heightPx;
        state.leftWidthPx = target.leftWidthPx;
        state.rightWidthPx = target.rightWidthPx;
        state.progress = targetProgress;
        paintIndicatorState(false);
        return;
      }

      indicatorTweenRef.current?.kill();
      indicatorTargetIndexRef.current = normalized;
      isIndicatorGlidingRef.current = true;

      indicatorTweenRef.current = gsap.to(state, {
        yPx: target.topPx,
        heightPx: target.heightPx,
        leftWidthPx: target.leftWidthPx,
        rightWidthPx: target.rightWidthPx,
        progress: targetProgress,
        duration: options?.duration ?? AUTO_TRANSITION_SEC,
        ease: options?.ease ?? 'power3.inOut',
        onUpdate: () => {
          paintIndicatorState(false);
        },
        onComplete: () => {
          state.yPx = target.topPx;
          state.heightPx = target.heightPx;
          state.leftWidthPx = target.leftWidthPx;
          state.rightWidthPx = target.rightWidthPx;
          state.progress = targetProgress;
          indicatorTweenRef.current = null;
          isIndicatorGlidingRef.current = false;
          paintIndicatorState(false);
        },
      });
    },
    [measureRowMetrics, paintIndicatorState, reducedMotion]
  );

  /**
   * Aligns the settled indicator cleanly after viewport resize or web font layout shifts.
   */
  const syncIndicatorToCurrentLayout = useCallback(() => {
    if (isIndicatorGlidingRef.current) return;
    const metrics = measureRowMetrics(indicatorTargetIndexRef.current);
    if (!metrics) return;
    const state = indicatorStateRef.current;
    state.initialized = true;
    state.yPx = metrics.topPx;
    state.heightPx = metrics.heightPx;
    state.leftWidthPx = metrics.leftWidthPx;
    state.rightWidthPx = metrics.rightWidthPx;
    if (reducedMotion) {
      state.progress = 1;
    }
    paintIndicatorState(false);
  }, [measureRowMetrics, paintIndicatorState, reducedMotion]);

  const measureContainerSize = useCallback(() => {
    const trackEl = trackRef.current;
    const stageEl = stageRef.current;
    const viewportW = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const viewportH = typeof window !== 'undefined' ? window.innerHeight : 900;
    const measuredW = trackEl?.clientWidth || stageEl?.clientWidth || viewportW;
    return { width: measuredW > 0 ? measuredW : viewportW, height: viewportH };
  }, []);

  /**
   * Calm horizontal circular depth rail with flanking neighbor previews (opacity: 0.45, scale: 0.88)
   * synced 1:1 with the Three.js WebGL flag-wave shader stage.
   */
  const renderCarousel = useCallback((continuousProgress: number, dragVelocityNorm = 0) => {
    const { width, height } = measureContainerSize();
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const config = getGalleryWaveConfig(width, height);
    const webglPoses: WebGLPanelPose[] = [];
    const motionActive = shouldEngageWebGLOverlay({
      isDragging: isDraggingRef.current || isMomentumActiveRef.current,
      isTransitioning: isTransitioningRef.current || certIntroPhaseRef.current === 'entering',
      dragVelocityNorm,
      reducedMotion,
      webglAvailable: webglAvailableRef.current,
      allVisibleReady: webglAllReadyRef.current || webglReadyByIndexRef.current.some(Boolean),
    });
    const hideHtmlForWebGL =
      webglAvailableRef.current &&
      !reducedMotion &&
      certIntroPhaseRef.current !== 'hidden';

    const desktopMode = isDesktopRef.current;
    const currentCardW = desktopMode ? panelWidthPxRef.current : config.panelWidthPx;
    const currentCardH = Math.max(180, currentCardW / (1414 / 1000));

    for (let i = 0; i < TOTAL_SLIDES; i += 1) {
      const posEl = panelRefs.current[i];
      const scaleEl = scaleRefs.current[i];
      const visualEl = visualRefs.current[i];
      const plateEl = plateVisualRefs.current[i];
      const d = wrapCircularOffset(i - continuousProgress, TOTAL_SLIDES);
      const absD = Math.abs(d);
      const nearT = Math.min(1, absD);
      const farT = Math.max(0, Math.min(1, (absD - 1) / Math.max(0.4, TOTAL_SLIDES * 0.5 - 1)));
      const prevAbsD = prevAbsOffsetsRef.current[i];
      const visual = computeCertificateVisualState(d, TOTAL_SLIDES, prevAbsD);
      prevAbsOffsetsRef.current[i] = absD;

      if (desktopMode) {
        const vPose = computeVerticalConveyorPose(d, currentCardH, TOTAL_SLIDES);
        const snappedY = snapToDevicePixel(vPose.yPx, dpr);

        if (posEl) {
          const ty = motionActive ? vPose.yPx.toFixed(2) : String(snappedY);
          posEl.style.transform = `translate3d(-50%, -50%, 0) translate3d(0px, ${ty}px, 0px)`;
          posEl.style.willChange = 'transform';
          posEl.style.zIndex = String(vPose.zIndex);
          posEl.style.pointerEvents = vPose.opacity > 0.25 ? 'auto' : 'none';
        }
        if (scaleEl) {
          scaleEl.style.transform = vPose.scale === 1 ? 'none' : `scale(${vPose.scale.toFixed(4)})`;
        }
        if (visualEl) {
          visualEl.style.opacity = absD < 0.01 ? '1' : vPose.opacity.toFixed(4);
          visualEl.style.filter = absD < 0.08 ? 'none' : 'grayscale(100%)';
          visualEl.setAttribute('data-visual-state', visual.lifecycle);
        }
        if (plateEl) {
          plateEl.style.opacity =
            hideHtmlForWebGL && webglReadyByIndexRef.current[i] ? '0' : '1';
        }

        webglPoses.push({
          xPx: 0,
          yPx: vPose.yPx,
          zOffsetPx: vPose.zOffsetPx,
          rotateXRad: vPose.rotateXRad,
          rotateZRad: vPose.rotateZRad,
          circularOffset: d,
          scale: vPose.scale,
          opacity: vPose.opacity,
          zIndex: vPose.zIndex,
        });
        continue;
      }

      const pose = computeGalleryPanelPose(i, continuousProgress, config, TOTAL_SLIDES);
      const displayScale =
        absD < 0.001
          ? 1
          : absD <= 1
            ? 1 - (1 - SIDE_PREVIEW_SCALE) * Math.pow(nearT, 0.9)
            : SIDE_PREVIEW_SCALE * (1 - 0.1 * farT);

      const snappedX = snapToDevicePixel(pose.xPx, dpr);

      // Layer 1: Movement wrapper owns ONLY horizontal translation, z-index, and pointer-events.
      if (posEl) {
        const tx = motionActive ? pose.xPx.toFixed(2) : String(snappedX);
        posEl.style.transform = `translate3d(-50%, -50%, 0) translate3d(${tx}px, 0px, 0px)`;
        posEl.style.willChange = 'transform';
        posEl.style.zIndex = String(pose.zIndex);
        posEl.style.pointerEvents = visual.opacity > 0.2 ? 'auto' : 'none';
      }

      // Layer 2: Scale wrapper owns ONLY controlled scale (exact 'none' when centered at rest).
      if (scaleEl) {
        scaleEl.style.transform = displayScale === 1 ? 'none' : `scale(${displayScale.toFixed(4)})`;
      }

      // Layer 3: Image appearance wrapper owns ONLY continuous opacity & pure grayscale filter.
      if (visualEl) {
        visualEl.style.opacity = visual.lifecycle === 'active' ? '1' : visual.opacity.toFixed(4);
        visualEl.style.filter = visual.filter;
        visualEl.setAttribute('data-visual-state', visual.lifecycle);
      }

      if (plateEl) {
        plateEl.style.opacity =
          hideHtmlForWebGL && webglReadyByIndexRef.current[i] ? '0' : '1';
      }

      webglPoses.push({
        xPx: pose.xPx,
        circularOffset: d,
        scale: displayScale,
        opacity: visual.opacity,
        zIndex: pose.zIndex,
      });
    }

    if (desktopMode) {
      webglStageRef.current?.syncContinuousProgress?.(continuousProgress);
    }

    webglStageRef.current?.setMotionActive(motionActive);
    webglStageRef.current?.syncPanelPoses(webglPoses, dragVelocityNorm);

    // Use circular hysteresis during motion/drag so fractional wobble near |d| = 0.5 never flickers activeIndex.
    const nextActiveIndex =
      isDraggingRef.current || isMomentumActiveRef.current || isTransitioningRef.current
        ? resolveStableActiveIndex(continuousProgress, activeIndexRef.current, TOTAL_SLIDES)
        : modIndex(continuousProgress, TOTAL_SLIDES);
    const nextItemId = SHOWCASE_ENTRIES[nextActiveIndex]?.item.id ?? '';
    if (nextActiveIndex !== activeIndexRef.current || nextItemId !== activeItemIdRef.current) {
      const prevIndex = activeIndexRef.current;
      const stepDelta = computeShortestCircularDelta(prevIndex, nextActiveIndex, TOTAL_SLIDES);
      const direction = stepDelta < 0 ? -1 : 1;
      activeIndexRef.current = nextActiveIndex;
      activeItemIdRef.current = nextItemId;
      startTransition(() => {
        setActiveIndex(nextActiveIndex);
      });
      if (
        (isDraggingRef.current || isWheelUserMotionRef.current || isManualDragMomentumRef.current) &&
        certIntroPhaseRef.current === 'done' &&
        lastSoundSlideRef.current !== nextActiveIndex
      ) {
        lastSoundSlideRef.current = nextActiveIndex;
        triggerCardClick(nextActiveIndex, direction);
      }
    }
  }, [measureContainerSize, reducedMotion, triggerCardClick]);

  const animateToProgress = useCallback(
    (
      targetContinuousProgress: number,
      options?: { duration?: number; ease?: string }
    ) => {
      transitionTokenRef.current += 1;

      if (transitionTweenRef.current) {
        transitionTweenRef.current.kill();
        transitionTweenRef.current = null;
      }

      // Smoothly glide the single barcode indicator to the target category (never unmount or blank)
      dwellElapsedRef.current = 0;
      const nextIndex = modIndex(targetContinuousProgress, TOTAL_SLIDES);
      intendedTargetIndexRef.current = nextIndex;
      const transitionDuration = options?.duration ?? AUTO_TRANSITION_SEC;
      const transitionEase = options?.ease ?? 'power3.inOut';
      moveIndicatorToIndex(nextIndex, {
        duration: transitionDuration,
        ease: transitionEase,
        resetProgress: true,
      });

      if (reducedMotion) {
        progressRef.current = nextIndex;
        activeIndexRef.current = nextIndex;
        activeItemIdRef.current = SHOWCASE_ENTRIES[nextIndex]?.item.id ?? '';
        setActiveIndex(nextIndex);
        isTransitioningRef.current = false;
        return;
      }

      const travelDelta = targetContinuousProgress - progressRef.current;
      isTransitioningRef.current = false;
      targetProgressRef.current = targetContinuousProgress;
      isMomentumActiveRef.current = true;
      isManualDragMomentumRef.current = false;
      isWheelUserMotionRef.current = false;

      if (Math.abs(travelDelta) > 0.05) {
        webglStageRef.current?.boostWave(
          Math.min(0.85, Math.max(0.45, Math.abs(travelDelta) * 0.7)),
          travelDelta >= 0 ? 1 : -1
        );
      }
      // Subtle initial push makes auto-rotation depart gracefully while preserving mid-flight velocity
      if (Math.abs(detentVelocityRef.current) < 0.05 && Math.abs(travelDelta) > 0.05) {
        detentVelocityRef.current = Math.sign(travelDelta) * 0.18;
      }
    },
    [moveIndicatorToIndex, reducedMotion]
  );

  const navigateToIndex = useCallback(
    (targetIndex: number, options?: { duration?: number; ease?: string }) => {
      const normalizedTarget = modIndex(targetIndex, TOTAL_SLIDES);
      const delta = computeShortestCircularDelta(progressRef.current, normalizedTarget, TOTAL_SLIDES);
      if (Math.abs(delta) < 0.001 && !isTransitioningRef.current) {
        dwellElapsedRef.current = 0;
        renderIndicatorDom(0);
        return;
      }
      animateToProgress(progressRef.current + delta, options);
    },
    [animateToProgress, renderIndicatorDom]
  );

  const cancelActiveDrag = useCallback(
    (options?: { settleCarousel?: boolean; forceSettleMotion?: boolean }) => {
      const wasDragging = isDraggingRef.current;
      const forceSettle = Boolean(options?.forceSettleMotion);
      const hasActiveTransition = Boolean(transitionTweenRef.current || isTransitioningRef.current);
      const hasActiveIndicatorTween = Boolean(indicatorTweenRef.current || isIndicatorGlidingRef.current);

      pointerDownRef.current = false;
      isDraggingRef.current = false;
      isMomentumActiveRef.current = false;
      isWheelUserMotionRef.current = false;
      isManualDragMomentumRef.current = false;
      dragLockedAxisRef.current = 'none';
      didDragRef.current = false;
      velocityXRef.current = 0;
      smoothVelRef.current = 0;
      detentVelocityRef.current = 0;
      wheelStateRef.current.accumulatedDelta = 0;
      wheelStateRef.current.cooldownUntilMs = 0;
      if (dragResetTimerRef.current !== null) {
        window.clearTimeout(dragResetTimerRef.current);
        dragResetTimerRef.current = null;
      }
      setInteractionVelocity(0);

      // Only bump transitionTokenRef & clear motion flags when actually cancelling an active drag
      // or force-settling on hide/pagehide; plain window.blur must NEVER orphan a running GSAP tween.
      if (
        !shouldCancelCarouselMotion({
          wasDragging,
          forceSettleMotion: forceSettle,
          hasActiveTransition,
          hasActiveIndicatorTween,
        })
      ) {
        return;
      }

      transitionTokenRef.current += 1;
      transitionTweenRef.current?.kill();
      transitionTweenRef.current = null;
      isTransitioningRef.current = false;

      indicatorTweenRef.current?.kill();
      indicatorTweenRef.current = null;
      isIndicatorGlidingRef.current = false;

      if (options?.settleCarousel) {
        const targetRaw =
          forceSettle && hasActiveTransition ? intendedTargetIndexRef.current : progressRef.current;
        const settled = modIndex(targetRaw, TOTAL_SLIDES);
        intendedTargetIndexRef.current = settled;
        progressRef.current = settled;
        targetProgressRef.current = settled;
        activeIndexRef.current = settled;
        activeItemIdRef.current = SHOWCASE_ENTRIES[settled]?.item.id ?? '';
        dwellElapsedRef.current = clampRecoveredDwellMs(dwellElapsedRef.current, DWELL_DURATION_MS);
        setActiveIndex(settled);
        if (!reducedMotion) {
          renderCarousel(settled, 0);
        }
        moveIndicatorToIndex(settled, { duration: 0, resetProgress: false });
        syncIndicatorToCurrentLayout();
      }
    },
    [moveIndicatorToIndex, reducedMotion, renderCarousel, setInteractionVelocity, syncIndicatorToCurrentLayout]
  );

  // Recover cleanly from interrupted gestures, backgrounding, screen lock, and bfcache restores
  useEffect(() => {
    return subscribePageLifecycle({
      listenFocus: true,
      onBlur: () => {
        // Cancel transient touch/drag gestures only; never orphan an in-flight auto/click transition.
        cancelActiveDrag({ settleCarousel: true, forceSettleMotion: false });
      },
      onHide: () => {
        isTabVisibleRef.current = false;
        cancelActiveDrag({ settleCarousel: true, forceSettleMotion: true });
      },
      onResume: ({ persisted }) => {
        isTabVisibleRef.current = isDocumentVisible();
        gsap.ticker.wake?.();

        // Clear any orphaned tween references or stuck motion flags after mobile suspend/bfcache
        const transitionActive = Boolean(transitionTweenRef.current?.isActive?.());
        if (!transitionActive) {
          transitionTweenRef.current = null;
          isTransitioningRef.current = false;
        }
        const indicatorActive = Boolean(indicatorTweenRef.current?.isActive?.());
        if (!indicatorActive) {
          indicatorTweenRef.current = null;
          isIndicatorGlidingRef.current = false;
        }

        pointerDownRef.current = false;
        isDraggingRef.current = false;
        dragLockedAxisRef.current = 'none';
        didDragRef.current = false;
        dwellElapsedRef.current = clampRecoveredDwellMs(dwellElapsedRef.current, DWELL_DURATION_MS);

        if (persisted || (!transitionActive && !isSyncingReturnFocusRef.current)) {
          const settled = modIndex(activeIndexRef.current, TOTAL_SLIDES);
          intendedTargetIndexRef.current = settled;
          progressRef.current = settled;
          targetProgressRef.current = settled;
          if (!reducedMotion) {
            renderCarousel(settled, 0);
          }
          syncIndicatorToCurrentLayout();
        }
      },
    });
  }, [cancelActiveDrag, reducedMotion, renderCarousel, syncIndicatorToCurrentLayout]);

  useEffect(() => {
    isTransitioningRef.current = false;
    isIndicatorGlidingRef.current = false;
    cancelActiveDrag({ settleCarousel: false });
  }, [reducedMotion, cancelActiveDrag]);

  // Keep panel transforms aligned to the committed width in the same frame React updates layout
  useLayoutEffect(() => {
    if (!reducedMotion) {
      renderCarousel(progressRef.current);
    }
    syncIndicatorToCurrentLayout();
  }, [isDesktop, panelWidthPx, reducedMotion, renderCarousel, syncIndicatorToCurrentLayout]);

  // Responsive layout & exact certificate width sync + cleanup on unmount
  useEffect(() => {
    const syncLayout = () => {
      if (typeof window === 'undefined') return;
      const { width, height } = measureContainerSize();
      const vw = typeof window !== 'undefined' ? window.innerWidth : width;
      const vh = typeof window !== 'undefined' ? window.innerHeight : height;
      const desktopNow = vw >= 1024;
      isDesktopRef.current = desktopNow;
      const nextWidth = desktopNow
        ? getDesktopConveyorCardWidth(vw, vh)
        : roundToEvenPx(getGalleryWaveConfig(width, height).panelWidthPx);
      panelWidthPxRef.current = nextWidth;
      setPanelWidthPx(nextWidth);
      if (!reducedMotion) {
        renderCarousel(progressRef.current);
      }
      syncIndicatorToCurrentLayout();
    };
    syncLayout();
    window.addEventListener('resize', syncLayout, { passive: true });
    window.addEventListener('orientationchange', syncLayout, { passive: true });
    const trackEl = trackRef.current;
    const trackObserver =
      trackEl && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncLayout) : null;
    if (trackEl && trackObserver) {
      trackObserver.observe(trackEl);
    }
    let fontsCancelled = false;
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (!fontsCancelled) {
          syncIndicatorToCurrentLayout();
        }
      });
    }
    return () => {
      fontsCancelled = true;
      window.removeEventListener('resize', syncLayout);
      window.removeEventListener('orientationchange', syncLayout);
      trackObserver?.disconnect();
      transitionTweenRef.current?.kill();
      transitionTweenRef.current = null;
      isTransitioningRef.current = false;
      indicatorTweenRef.current?.kill();
      indicatorTweenRef.current = null;
      isIndicatorGlidingRef.current = false;
      cancelActiveDrag({ settleCarousel: false });
    };
  }, [
    cancelActiveDrag,
    isDesktop,
    measureContainerSize,
    reducedMotion,
    renderCarousel,
    syncIndicatorToCurrentLayout,
  ]);

  // Keep single barcode indicator aligned whenever the index list resizes
  useEffect(() => {
    const listEl = indexListRef.current;
    if (!listEl || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      syncIndicatorToCurrentLayout();
    });
    observer.observe(listEl);
    return () => observer.disconnect();
  }, [isDesktop, reducedMotion, syncIndicatorToCurrentLayout]);

  // Reposition the single barcode indicator whenever activeIndex changes outside an active transition
  // (avoids overwriting animateToProgress's synchronized indicator glide mid-flight at |d| = 0.5)
  useEffect(() => {
    if (
      isTransitioningRef.current &&
      indicatorTargetIndexRef.current === getCategoryRowIndex(activeIndex)
    ) {
      return;
    }
    moveIndicatorToIndex(activeIndex, {
      duration: MANUAL_TRANSITION_SEC,
      ease: 'power3.out',
      resetProgress: !reducedMotion,
    });
  }, [activeIndex, moveIndicatorToIndex, reducedMotion]);

  // Keep frameAnchorRef sized cleanly with the active panel without adding any visible border or brackets

  // Calm curtain entry: hold the first certificate strictly centered at trackPosition = 0,
  // velocity = 0 while the preloader is visible, then gently fade the container in over 400ms
  // ease-out before unlocking interaction and idle wave motion.
  useEffect(() => {
    if (certIntroPhase === 'done') {
      renderCarousel(progressRef.current, 0);
      return;
    }

    // Hold strictly motionless at center (index 0 on fresh load) while preloader or curtain reveal runs
    const holdIndex = startSlideIndex;
    intendedTargetIndexRef.current = holdIndex;
    progressRef.current = holdIndex;
    targetProgressRef.current = holdIndex;
    smoothVelRef.current = 0;
    detentVelocityRef.current = 0;
    isMomentumActiveRef.current = false;
    isDraggingRef.current = false;
    dwellElapsedRef.current = 0;
    activeIndexRef.current = holdIndex;
    activeItemIdRef.current = SHOWCASE_ENTRIES[holdIndex]?.item.id ?? '';
    setActiveIndex(holdIndex);
    webglStageRef.current?.setMotionActive(false);
    renderCarousel(holdIndex, 0);
    renderIndicatorDom(0);

    if (certIntroPhase === 'hidden') {
      return;
    }

    // certIntroPhase === 'entering': wait for the 400ms ease-out curtain fade-in before activating idle & drag
    const revealDurationMs = reducedMotion ? 160 : 420;
    const doneTimer = window.setTimeout(() => {
      progressRef.current = holdIndex;
      targetProgressRef.current = holdIndex;
      smoothVelRef.current = 0;
      detentVelocityRef.current = 0;
      dwellElapsedRef.current = 0;
      renderCarousel(holdIndex, 0);
      renderIndicatorDom(0);
      onCertEntranceCompleteRef.current?.();
    }, revealDurationMs);

    return () => {
      window.clearTimeout(doneTimer);
    };
  }, [certIntroPhase, reducedMotion, renderCarousel, renderIndicatorDom, startSlideIndex]);

  // Deterministic Leadership return-home synchronization:
  // resolves target strictly by stable achievement ID, waits for mounted layout
  // & image decoding, centers with zero overshoot, aligns the active category
  // indicator, and only then consumes the temporary router state.
  useEffect(() => {
    if (!focusAchievementId) return;

    const targetIndex = resolveAchievementSlideIndex(SHOWCASE_ENTRIES, focusAchievementId);
    if (targetIndex < 0) {
      isSyncingReturnFocusRef.current = false;
      setIsSyncingReturnFocus(false);
      onFocusAchievementConsumedRef.current?.();
      return;
    }

    const targetEntry = SHOWCASE_ENTRIES[targetIndex];
    const targetCategoryRow = targetEntry.categoryIndex;
    const targetImageSrc = targetEntry.item.imageSrc;
    let cancelled = false;
    let rafId = 0;
    let settleTimerId: number | null = null;

    isSyncingReturnFocusRef.current = true;
    setIsSyncingReturnFocus(true);
    dwellElapsedRef.current = 0;
    transitionTweenRef.current?.kill();
    transitionTweenRef.current = null;
    indicatorTweenRef.current?.kill();
    indicatorTweenRef.current = null;
    isTransitioningRef.current = false;
    isIndicatorGlidingRef.current = false;

    const waitForImageReady = (): Promise<void> => {
      if (!targetImageSrc || typeof Image === 'undefined') {
        return Promise.resolve();
      }
      const mountedImg = panelRefs.current[targetIndex]?.querySelector('img');
      if (mountedImg && mountedImg.complete && mountedImg.naturalWidth > 0) {
        return Promise.resolve();
      }
      return new Promise((resolve) => {
        const img = new Image();
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.clearTimeout(timeoutId);
          resolve();
        };
        const timeoutId = window.setTimeout(finish, 900);
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(finish).catch(finish);
          } else {
            finish();
          }
        };
        img.onerror = finish;
        img.src = targetImageSrc;
        if (img.complete && img.naturalWidth > 0) {
          finish();
        }
      });
    };

    const waitForLayoutReady = (attempt = 0): Promise<void> =>
      new Promise((resolve) => {
        if (cancelled) {
          resolve();
          return;
        }
        const rowMetrics = measureRowMetrics(targetCategoryRow);
        const trackWidth = reducedMotion
          ? frameAnchorRef.current?.getBoundingClientRect().width ?? 0
          : trackRef.current?.getBoundingClientRect().width ?? 0;

        const layoutReady =
          trackWidth > 0 &&
          rowMetrics !== null &&
          rowMetrics.heightPx > 0 &&
          rowMetrics.leftWidthPx > 0;

        if (layoutReady || attempt >= 24) {
          resolve();
          return;
        }
        rafId = window.requestAnimationFrame(() => {
          void waitForLayoutReady(attempt + 1).then(resolve);
        });
      });

    const runSync = async () => {
      await Promise.all([waitForLayoutReady(), waitForImageReady()]);
      if (cancelled) return;

      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready.catch(() => {});
        if (cancelled) return;
      }

      const { width, height } = measureContainerSize();
      const vw = typeof window !== 'undefined' ? window.innerWidth : width;
      const vh = typeof window !== 'undefined' ? window.innerHeight : height;
      const nextWidth =
        vw >= 1024
          ? getDesktopConveyorCardWidth(vw, vh)
          : roundToEvenPx(getGalleryWaveConfig(width, height).panelWidthPx);
      panelWidthPxRef.current = nextWidth;
      setPanelWidthPx(nextWidth);

      const commitFinalState = () => {
        if (cancelled) return;
        intendedTargetIndexRef.current = targetIndex;
        progressRef.current = targetIndex;
        activeIndexRef.current = targetIndex;
        activeItemIdRef.current = targetEntry.item.id;
        setActiveIndex(targetIndex);
        dwellElapsedRef.current = 0;

        if (!reducedMotion) {
          renderCarousel(targetIndex, 0);
        }
        moveIndicatorToIndex(targetIndex, { duration: 0, resetProgress: true });
        syncIndicatorToCurrentLayout();

        rafId = window.requestAnimationFrame(() => {
          if (cancelled) return;
          if (!reducedMotion) {
            renderCarousel(targetIndex, 0);
          }
          syncIndicatorToCurrentLayout();
          isSyncingReturnFocusRef.current = false;
          setIsSyncingReturnFocus(false);
          dwellElapsedRef.current = 0;
          onFocusAchievementConsumedRef.current?.();
        });
      };

      const delta = computeShortestCircularDelta(progressRef.current, targetIndex, TOTAL_SLIDES);
      if (reducedMotion || Math.abs(delta) < 0.001) {
        commitFinalState();
        return;
      }

      // If gallery was already mounted on a different slide, glide smoothly with zero overshoot
      const startProgress = progressRef.current;
      const proxy = { value: startProgress };
      const targetProgress = startProgress + delta;
      isTransitioningRef.current = true;
      moveIndicatorToIndex(targetIndex, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
        resetProgress: true,
      });
      webglStageRef.current?.boostWave(
        Math.min(1.0, Math.max(0.65, Math.abs(delta) * 0.9)),
        delta >= 0 ? 1 : -1
      );

      transitionTweenRef.current = gsap.to(proxy, {
        value: targetProgress,
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
        onUpdate: () => {
          if (cancelled) return;
          progressRef.current = proxy.value;
          renderCarousel(proxy.value);
        },
        onComplete: () => {
          transitionTweenRef.current = null;
          isTransitioningRef.current = false;
          commitFinalState();
        },
      });

      settleTimerId = window.setTimeout(() => {
        if (!cancelled && isSyncingReturnFocusRef.current) {
          transitionTweenRef.current?.kill();
          transitionTweenRef.current = null;
          isTransitioningRef.current = false;
          commitFinalState();
        }
      }, Math.round(MANUAL_TRANSITION_SEC * 1000) + 300);
    };

    void runSync();

    return () => {
      cancelled = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (settleTimerId !== null) window.clearTimeout(settleTimerId);
    };
  }, [
    focusAchievementId,
    measureContainerSize,
    measureRowMetrics,
    moveIndicatorToIndex,
    reducedMotion,
    renderCarousel,
    syncIndicatorToCurrentLayout,
  ]);

  // Single unified 4-second auto-rotation loop synced directly to active category & indicator.
  // Pauses rAF cleanly in background and restarts a single guarded loop on foreground/bfcache resume.
  useEffect(() => {
    if (reducedMotion || !ready || TOTAL_SLIDES <= 1) return;

    let rafId = 0;
    let lastTimestamp = performance.now();
    let disposed = false;

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (disposed || !isTabVisibleRef.current) return;

      const dt = Math.min(33, Math.max(0, now - lastTimestamp));
      lastTimestamp = now;

      // Self-heal stale transition/indicator flags if a backgrounded tween dropped its completion
      if (isTransitioningRef.current && !transitionTweenRef.current?.isActive?.()) {
        transitionTweenRef.current = null;
        isTransitioningRef.current = false;
      }
      if (isIndicatorGlidingRef.current && !indicatorTweenRef.current?.isActive?.()) {
        indicatorTweenRef.current = null;
        isIndicatorGlidingRef.current = false;
      }

      const dtSec = Math.max(0.001, Math.min(0.033, dt / 1000));

      // Calibrated lens-ring drag tracking & critically damped zero-overshoot magnetic detent snap
      if (isMomentumActiveRef.current && !isTransitioningRef.current) {
        if (isDraggingRef.current) {
          const diff = targetProgressRef.current - progressRef.current;
          const lerpAlpha = 1 - Math.exp(-CAROUSEL_PHYSICS.dragFollowRate * dtSec);
          const step = diff * lerpAlpha;
          const nextProgress = progressRef.current + step;
          const instantVel = step / dtSec;
          const velAlpha = 1 - Math.exp(-16.0 * dtSec);
          smoothVelRef.current += (instantVel - smoothVelRef.current) * velAlpha;
          detentVelocityRef.current = smoothVelRef.current;
          const normVel = computeWaveVelocityNorm(smoothVelRef.current);

          progressRef.current = nextProgress;
          renderCarousel(nextProgress, normVel);
          setInteractionVelocity(Math.abs(normVel));
        } else {
          // Critically damped spring glides straight into the detent with zero overshoot bounce
          const spring = stepCriticallyDampedDetent(
            progressRef.current,
            targetProgressRef.current,
            detentVelocityRef.current,
            dtSec
          );
          const frictionHintVel = applyMomentumFriction(smoothVelRef.current, dtSec);
          detentVelocityRef.current = spring.velocity;
          smoothVelRef.current =
            spring.velocity * 0.72 + Math.sign(spring.velocity) * Math.min(Math.abs(spring.velocity), Math.abs(frictionHintVel)) * 0.28;
          const normVel = computeWaveVelocityNorm(smoothVelRef.current);

          progressRef.current = spring.position;
          renderCarousel(spring.position, normVel);
          setInteractionVelocity(Math.abs(normVel));

          if (spring.settled) {
            const settled = modIndex(targetProgressRef.current, TOTAL_SLIDES);
            progressRef.current = settled;
            targetProgressRef.current = settled;
            intendedTargetIndexRef.current = settled;
            smoothVelRef.current = 0;
            detentVelocityRef.current = 0;
            isMomentumActiveRef.current = false;
            isManualDragMomentumRef.current = false;
            isWheelUserMotionRef.current = false;
            lastSoundSlideRef.current = null;
            activeIndexRef.current = settled;
            activeItemIdRef.current = SHOWCASE_ENTRIES[settled]?.item.id ?? '';
            dwellElapsedRef.current = 0;
            startTransition(() => {
              setActiveIndex(settled);
            });
            renderCarousel(settled, 0);
            setInteractionVelocity(0);
            if (!isIndicatorGlidingRef.current) {
              renderIndicatorDom(0);
            }
          }
        }
      }

      const paused = shouldPauseCarouselDwell({
        tabVisible: isTabVisibleRef.current,
        syncingReturnFocus: isSyncingReturnFocusRef.current,
        dragging: isDraggingRef.current || isMomentumActiveRef.current,
        transitioning: isTransitioningRef.current,
        indicatorGliding: isIndicatorGlidingRef.current,
      });

      if (!paused) {
        dwellElapsedRef.current = Math.max(0, dwellElapsedRef.current + dt);
        const ratio = Math.min(1, dwellElapsedRef.current / DWELL_DURATION_MS);
        renderIndicatorDom(ratio);

        if (dwellElapsedRef.current >= DWELL_DURATION_MS) {
          dwellElapsedRef.current = 0;
          const next = (activeIndexRef.current + 1) % TOTAL_SLIDES;
          navigateToIndex(next, {
            duration: AUTO_TRANSITION_SEC,
            ease: 'power3.inOut',
          });
        }
      }

      if (!disposed && isTabVisibleRef.current && rafId === 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startLoop = () => {
      if (disposed || !isTabVisibleRef.current || rafId !== 0) return;
      lastTimestamp = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    isTabVisibleRef.current = isDocumentVisible();
    if (isTabVisibleRef.current) {
      startLoop();
    }

    const unsubscribeLifecycle = subscribePageLifecycle({
      listenFocus: true,
      onHide: () => {
        isTabVisibleRef.current = false;
        stopLoop();
      },
      onResume: () => {
        isTabVisibleRef.current = isDocumentVisible();
        gsap.ticker.wake?.();
        dwellElapsedRef.current = clampRecoveredDwellMs(dwellElapsedRef.current, DWELL_DURATION_MS);
        renderIndicatorDom(dwellElapsedRef.current / DWELL_DURATION_MS);
        startLoop();
      },
    });

    return () => {
      disposed = true;
      stopLoop();
      unsubscribeLifecycle();
    };
  }, [navigateToIndex, ready, reducedMotion, renderCarousel, renderIndicatorDom, setInteractionVelocity]);

  // Non-passive wheel/trackpad handler attached to entire stage on desktop (>=1024px)
  // so scrolling anywhere on screen glides the vertical 3D conveyor 1 card at a time.
  useEffect(() => {
    const wheelTarget = isDesktop ? stageRef.current : trackRef.current;
    if (!wheelTarget || reducedMotion) return;

    const handleWheel = (event: WheelEvent) => {
      if (isSyncingReturnFocusRef.current || certIntroPhaseRef.current !== 'done') return;
      const normalizedDelta = normalizeWheelDeltaPx(event.deltaX, event.deltaY, event.deltaMode);
      if (Math.abs(normalizedDelta) < 0.5) return;

      event.preventDefault();
      const stepDir = consumeWheelStep(wheelStateRef.current, normalizedDelta, performance.now());
      if (stepDir === 0) return;

      if (transitionTweenRef.current) {
        transitionTokenRef.current += 1;
        transitionTweenRef.current.kill();
        transitionTweenRef.current = null;
        isTransitioningRef.current = false;
      }

      const baseTarget = isMomentumActiveRef.current
        ? Math.round(targetProgressRef.current)
        : activeIndexRef.current;
      const snapTarget = baseTarget + stepDir;
      const snapIndex = modIndex(snapTarget, TOTAL_SLIDES);

      dwellElapsedRef.current = 0;
      isWheelUserMotionRef.current = true;
      isManualDragMomentumRef.current = false;
      isMomentumActiveRef.current = true;
      targetProgressRef.current = snapTarget;
      intendedTargetIndexRef.current = snapIndex;

      // Subtle directional impulse flexes the sheet wave gracefully on each detent notch
      detentVelocityRef.current = stepDir * CAROUSEL_PHYSICS.wheelStepImpulseVelocity;
      smoothVelRef.current = detentVelocityRef.current;
      webglStageRef.current?.boostWave(0.62, stepDir);

      if (snapIndex !== activeIndexRef.current && lastSoundSlideRef.current !== snapIndex) {
        lastSoundSlideRef.current = snapIndex;
        triggerCardClick(snapIndex, stepDir);
      }
    };

    wheelTarget.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      wheelTarget.removeEventListener('wheel', handleWheel);
    };
  }, [isDesktop, reducedMotion, triggerCardClick]);

  // Weighted pointer drag and touch swipe: vertical Y on desktop (>=1024px), horizontal X on mobile
  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion || certIntroPhaseRef.current !== 'done' || event.button !== 0) return;
    pointerDownRef.current = true;
    dragLockedAxisRef.current = 'none';
    isDraggingRef.current = false;
    didDragRef.current = false;
    dragStartXRef.current = event.clientX;
    dragStartYRef.current = event.clientY;
    lastMoveXRef.current = isDesktopRef.current ? event.clientY : event.clientX;
    lastMoveTimeRef.current = performance.now();
    velocityXRef.current = 0;
    lastSoundSlideRef.current = null;
    dragStartProgressRef.current = progressRef.current;
    dragStartIndexRef.current = Math.round(progressRef.current);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current || reducedMotion || certIntroPhaseRef.current !== 'done') return;

    const desktopMode = isDesktopRef.current;
    const dx = event.clientX - dragStartXRef.current;
    const dy = event.clientY - dragStartYRef.current;

    if (dragLockedAxisRef.current === 'none') {
      if (Math.hypot(dx, dy) < 8) return;
      if (desktopMode) {
        if (Math.abs(dx) > Math.abs(dy) * 1.4) {
          dragLockedAxisRef.current = 'x';
          pointerDownRef.current = false;
          return;
        }
        dragLockedAxisRef.current = 'y';
      } else {
        if (Math.abs(dy) > Math.abs(dx)) {
          dragLockedAxisRef.current = 'y';
          pointerDownRef.current = false;
          return;
        }
        dragLockedAxisRef.current = 'x';
      }
      isDraggingRef.current = true;
      isMomentumActiveRef.current = true;
      isManualDragMomentumRef.current = false;
      isWheelUserMotionRef.current = false;
      didDragRef.current = true;
      dwellElapsedRef.current = 0;
      transitionTokenRef.current += 1;
      if (transitionTweenRef.current) {
        transitionTweenRef.current.kill();
        transitionTweenRef.current = null;
        isTransitioningRef.current = false;
      }
      event.currentTarget.setPointerCapture?.(event.pointerId);
    }

    if (desktopMode ? dragLockedAxisRef.current !== 'y' : dragLockedAxisRef.current !== 'x') return;

    const now = performance.now();
    const dt = Math.max(4, now - lastMoveTimeRef.current);
    const axisCoord = desktopMode ? event.clientY : event.clientX;
    const instantVel = (axisCoord - lastMoveXRef.current) / dt;
    velocityXRef.current = velocityXRef.current * 0.35 + instantVel * 0.65;
    lastMoveXRef.current = axisCoord;
    lastMoveTimeRef.current = now;

    const dragSpanPx = desktopMode ? Math.max(220, panelWidthPx / (1414 / 1000)) : panelWidthPx;
    const deltaPx = desktopMode ? dy : dx;
    targetProgressRef.current = computeWeightedDragProgress(
      dragStartProgressRef.current,
      deltaPx,
      dragSpanPx
    );
    isMomentumActiveRef.current = true;
  };

  const finishDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointerDownRef.current) return;
    pointerDownRef.current = false;

    if (!isDraggingRef.current) {
      dragLockedAxisRef.current = 'none';
      return;
    }

    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    isDraggingRef.current = false;
    dragLockedAxisRef.current = 'none';

    const dragSpanPx = isDesktopRef.current
      ? Math.max(220, panelWidthPx / (1414 / 1000))
      : panelWidthPx;
    const releaseVel = computeReleaseVelocitySlidesPerSec({
      pointerVelocityXPxPerMs: velocityXRef.current,
      smoothedSlideVelocity: smoothVelRef.current,
      panelWidthPx: dragSpanPx,
      msSinceLastMove: performance.now() - lastMoveTimeRef.current,
    });
    const snapTarget = predictMagneticSnapTarget({
      currentProgress: progressRef.current,
      dragStartIndex: dragStartIndexRef.current,
      releaseVelocitySlidesPerSec: releaseVel,
    });
    const snapIndex = modIndex(snapTarget, TOTAL_SLIDES);

    if (
      certIntroPhaseRef.current === 'done' &&
      snapIndex !== activeIndexRef.current &&
      lastSoundSlideRef.current !== snapIndex
    ) {
      const stepDelta = computeShortestCircularDelta(
        activeIndexRef.current,
        snapIndex,
        TOTAL_SLIDES
      );
      lastSoundSlideRef.current = snapIndex;
      triggerCardClick(snapIndex, stepDelta < 0 ? -1 : 1);
    }

    intendedTargetIndexRef.current = snapIndex;
    targetProgressRef.current = snapTarget;
    detentVelocityRef.current = releaseVel;
    smoothVelRef.current = releaseVel;
    isManualDragMomentumRef.current = true;
    isWheelUserMotionRef.current = false;
    isMomentumActiveRef.current = true;
    dwellElapsedRef.current = 0;

    if (dragResetTimerRef.current !== null) {
      window.clearTimeout(dragResetTimerRef.current);
    }
    dragResetTimerRef.current = window.setTimeout(() => {
      didDragRef.current = false;
      dragResetTimerRef.current = null;
    }, 60);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      navigateToIndex(activeIndexRef.current + 1, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
      });
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      navigateToIndex(activeIndexRef.current - 1, {
        duration: MANUAL_TRANSITION_SEC,
        ease: 'power3.out',
      });
    }
  };

  const handleRegisterBarcodeDom = useCallback(
    (refs: BarcodeProgressDomRefs | null) => {
      barcodeDomRef.current = refs;
      if (!refs) return;
      syncIndicatorToCurrentLayout();
      if (reducedMotion) {
        indicatorStateRef.current.progress = 1;
        paintIndicatorState(false);
      } else {
        paintIndicatorState(!isIndicatorGlidingRef.current);
      }
    },
    [paintIndicatorState, reducedMotion, syncIndicatorToCurrentLayout]
  );

  const activeEntry = SHOWCASE_ENTRIES[activeIndex] ?? SHOWCASE_ENTRIES[0];
  const activeItem = activeEntry.item;
  const activeFrameGeo = computeCornerFrameGeometry(panelWidthPx, activeItem.aspectRatio);

  const primaryText = isLight ? 'text-[#111111]' : 'text-[#F2F2F2]';
  const mutedText = isLight ? 'text-[#080808]' : 'text-[#E5E5E5]';
  const inactiveIndexText = isLight ? 'text-[#454545]' : 'text-[#A3A3A3]';
  const hoverIndexText = isLight ? 'hover:text-[#080808]' : 'hover:text-[#F2F2F2]';

  /**
   * Reserves the height of the tallest showcase caption up front via a stacked grid
   * so transitioning between short and long entries (e.g. Telkom AI Talent Hub Program)
   * never resizes the layout or shifts the stationary certificate frame.
   */
  const renderCaption = (descriptionClassName: string) => {
    const descAnimClass = reducedMotion ? '' : 'caption-soft-rise';

    return (
      <div className="grid">
        {SHOWCASE_ENTRIES.map((entry) => {
          const isCurrent = entry.id === activeEntry.id;
          if (isCurrent) {
            return (
              <div key={`${entry.id}-${language}`} lang={language} className="col-start-1 row-start-1">
                <p className={`${descriptionClassName} ${descAnimClass}`}>
                  {getAchievementText(entry.description, language)}
                </p>
              </div>
            );
          }
          return (
            <div
              key={`${entry.id}-${language}`}
              aria-hidden="true"
              className="pointer-events-none invisible col-start-1 row-start-1 select-none"
            >
              <div className={descriptionClassName}>
                {getAchievementText(entry.description, language)}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderEditorialIndex = () => (
    <nav
      aria-label={language === 'id' ? 'Indeks Kategori Portfolio' : 'Portfolio Category Index'}
      className="w-full shrink-0"
    >
      <div className="relative -mx-1.5 sm:-mx-2">
        {/* Layer 0: Single persistent full-width editorial glitch loading bar */}
        <BarcodeProgressBar
          theme={theme}
          staticSolid={reducedMotion}
          ariaLabel={
            language === 'id'
              ? `Kemajuan kategori ${getAchievementText(activeEntry.indexLabel, language)}`
              : `${getAchievementText(activeEntry.indexLabel, language)} category progress`
          }
          onRegisterDom={handleRegisterBarcodeDom}
        />

        {/* Layer 1 (base always-visible typography) + Layer 2 (per-row contrast overlay) */}
        <ul
          ref={indexListRef}
          className="relative z-10 m-0 flex list-none flex-col gap-1.5 p-0 sm:gap-2"
        >
          {INDEX_CATEGORIES.map((category, rowIdx) => {
            const isActive = rowIdx === activeEntry.categoryIndex;
            const rowColor = isActive ? primaryText : `${inactiveIndexText} ${hoverIndexText}`;
            const invertedCapClass = isLight
              ? 'bg-[#171717] text-[#F2F2F2]'
              : 'bg-[#F2F2F2] text-[#080808]';
            const initialOverlayClip =
              reducedMotion && isActive ? 'inset(3px 0% 3px 0)' : 'inset(0 100% 0 0)';

            return (
              <li
                key={category.id}
                ref={(el) => {
                  rowRefs.current[rowIdx] = el;
                }}
                className="relative w-full"
              >
                <Link
                  to={category.route}
                  data-sound-custom="true"
                  aria-current={isActive ? 'true' : undefined}
                  aria-label={
                    isActive
                      ? `${getAchievementText(category.indexLabel, language)} ${category.indexMeta} — ${getAchievementText(category.ctaLabel, language)}`
                      : `${getAchievementText(category.indexLabel, language)} ${category.indexMeta}`
                  }
                  onClick={createLinkClickHandler(category.route, {
                    onBeforeNavigate: (event) => {
                      if (rowIdx !== activeEntry.categoryIndex) {
                        event.preventDefault();
                        const targetIndex = category.firstSlideIndex;
                        if (
                          certIntroPhaseRef.current === 'done' &&
                          targetIndex !== activeIndexRef.current
                        ) {
                          const stepDelta = computeShortestCircularDelta(
                            activeIndexRef.current,
                            targetIndex,
                            TOTAL_SLIDES
                          );
                          triggerCardClick(targetIndex, stepDelta < 0 ? -1 : 1);
                        }
                        navigateToIndex(targetIndex, {
                          duration: MANUAL_TRANSITION_SEC,
                          ease: 'power3.out',
                        });
                        return false;
                      }
                      return true;
                    },
                  })}
                  className={`relative z-10 flex h-[21px] w-full cursor-pointer items-center justify-between gap-2 no-underline transition-colors duration-300 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-2 ${isLight ? 'focus-visible:outline-[#111111]' : 'focus-visible:outline-[#F2F2F2]'} sm:h-[23px] ${rowColor}`}
                >
                  <span
                    ref={(el) => {
                      leftLabelRefs.current[rowIdx] = el;
                    }}
                    className="type-meta flex h-full items-center gap-1.5 whitespace-nowrap px-1.5 text-left text-[10.5px] font-normal leading-none tracking-[0.06em] will-change-transform sm:px-2 sm:text-[11px]"
                  >
                    <span>{getAchievementText(category.indexLabel, language)}</span>
                    {isDesktop && isActive && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-[9px] items-center gap-[1.5px] opacity-80"
                      >
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#171717]' : 'bg-[#F2F2F2]'}`} />
                        <span className={`h-full w-[2px] ${isLight ? 'bg-[#171717]' : 'bg-[#F2F2F2]'}`} />
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#171717]' : 'bg-[#F2F2F2]'}`} />
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#171717]' : 'bg-[#F2F2F2]'}`} />
                        <span className={`h-full w-[2.5px] ${isLight ? 'bg-[#171717]' : 'bg-[#F2F2F2]'}`} />
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#171717]' : 'bg-[#F2F2F2]'}`} />
                      </span>
                    )}
                  </span>

                  <span
                    ref={(el) => {
                      rightLabelRefs.current[rowIdx] = el;
                    }}
                    className="type-meta flex h-full items-center whitespace-nowrap px-1.5 text-right text-[10.5px] font-normal leading-none tracking-[0.06em] will-change-transform sm:px-2 sm:text-[11px]"
                  >
                    {category.indexMeta}
                  </span>
                </Link>

                <span
                  ref={(el) => {
                    contrastOverlayRefs.current[rowIdx] = el;
                    if (el && !el.style.clipPath) {
                      el.style.clipPath = initialOverlayClip;
                    }
                  }}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 flex h-full w-full items-center justify-between gap-2 will-change-transform"
                >
                  <span
                    className={`type-meta flex h-full items-center gap-1.5 whitespace-nowrap px-1.5 text-left text-[10.5px] font-normal leading-none tracking-[0.06em] sm:px-2 sm:text-[11px] ${invertedCapClass}`}
                  >
                    <span>{getAchievementText(category.indexLabel, language)}</span>
                    {isDesktop && isActive && (
                      <span
                        aria-hidden="true"
                        className="inline-flex h-[9px] items-center gap-[1.5px] opacity-90"
                      >
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#F2F2F2]' : 'bg-[#080808]'}`} />
                        <span className={`h-full w-[2px] ${isLight ? 'bg-[#F2F2F2]' : 'bg-[#080808]'}`} />
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#F2F2F2]' : 'bg-[#080808]'}`} />
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#F2F2F2]' : 'bg-[#080808]'}`} />
                        <span className={`h-full w-[2.5px] ${isLight ? 'bg-[#F2F2F2]' : 'bg-[#080808]'}`} />
                        <span className={`h-full w-[1px] ${isLight ? 'bg-[#F2F2F2]' : 'bg-[#080808]'}`} />
                      </span>
                    )}
                  </span>

                  <span
                    className={`type-meta flex h-full items-center whitespace-nowrap px-1.5 text-right text-[10.5px] font-normal leading-none tracking-[0.06em] sm:px-2 sm:text-[11px] ${invertedCapClass}`}
                  >
                    {category.indexMeta}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );

  // Calm static layout when prefers-reduced-motion is enabled
  if (reducedMotion) {
    return (
      <section
        aria-label={language === 'id' ? 'Showcase Pencapaian' : 'Achievement Showcase'}
        data-active-achievement-id={activeItem.id}
        data-active-category={activeItem.category}
        data-active-index={activeIndex}
        data-sync-state={isSyncingReturnFocus ? 'syncing' : 'settled'}
        onKeyDown={handleKeyDown}
        className={`relative isolate z-0 flex min-h-[100svh] w-full flex-1 flex-col justify-between overflow-x-clip overscroll-y-none pb-[var(--global-footer-clearance)] pt-[calc(var(--nav-top-pad)+var(--nav-touch-height)+0.25rem)] ${
          isStageVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="home-showcase-group relative z-10 flex w-full flex-1 flex-col justify-center">
          <div className="flex w-full flex-col items-center pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]">
            <div
              ref={setFrameAnchorNode}
              className="relative max-w-full"
              style={{ width: `${panelWidthPx}px` }}
            >
              <Link
                to={activeItem.route}
                onClick={createLinkClickHandler(activeItem.route)}
                aria-label={`${getAchievementText(activeEntry.indexLabel, language)} ${getAchievementText(activeEntry.title, language)}`}
                className={`block focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 ${isLight ? 'focus-visible:outline-[#111111]' : 'focus-visible:outline-[#F2F2F2]'} ${
                  certIntroPhase === 'hidden' ? 'invisible' : ''
                }`}
              >
                <div className="w-full scale-[0.945] transform-gpu">
                  <CertificatePlate
                    item={activeItem}
                    language={language}
                    theme={theme}
                    isActive={true}
                  />
                </div>
              </Link>
              <div className={frameOverlayActive ? 'invisible' : undefined}>
                <StationaryCornerFrame
                  theme={theme}
                  widthPx={panelWidthPx}
                  aspectRatio={activeItem.aspectRatio}
                  offsetPxOverride={panelWidthPx < 420 ? 2 : 3}
                />
              </div>
            </div>
          </div>

          <div className="home-caption-gap w-full shrink-0 pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]">
            <div className="w-full text-left">
              {renderCaption(`type-cert-desc max-w-[64ch] ${mutedText}`)}
            </div>
          </div>
        </div>

        <div className="relative z-20 w-full shrink-0 pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]">
          {renderEditorialIndex()}
        </div>
      </section>
    );
  }

  const desktopCounterLabel = `${String(activeIndex + 1).padStart(2, '0')} / ${String(TOTAL_SLIDES).padStart(2, '0')}`;
  const sideMetaColor = isLight ? 'text-[#454545]' : 'text-[#9A9A9A]';

  // Desktop (>= 1024px): Reference 3-column asymmetrical 100vh Vertical 3D Conveyor
  if (isDesktop) {
    return (
      <section
        key="vertical-desktop"
        ref={stageRef}
        aria-roledescription="carousel"
        aria-label={language === 'id' ? 'Showcase Pencapaian' : 'Achievement Showcase'}
        data-active-achievement-id={activeItem.id}
        data-active-category={activeItem.category}
        data-active-index={activeIndex}
        data-layout-mode="vertical-desktop"
        data-sync-state={isSyncingReturnFocus ? 'syncing' : 'settled'}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        className={`relative isolate z-0 h-screen max-h-[100dvh] w-full overflow-hidden overscroll-none focus:outline-none ${
          frameOverlayActive ? '' : 'transition-opacity duration-[400ms] ease-out'
        } ${isStageVisible ? 'opacity-100' : 'opacity-0'}`}
      >
        {/* Layer 1: Full-viewport Three.js WebGL 3D vertical archive conveyor + curved optical-blur marquee ribbon */}
        <WebGLFlagStage
          ref={webglStageRef}
          items={SHOWCASE_ITEMS}
          panelWidthPx={panelWidthPx}
          stageHeightPx={typeof window !== 'undefined' ? window.innerHeight : 900}
          theme={theme}
          visible={certIntroPhase !== 'hidden' && !reducedMotion}
          idleEnabled={certIntroPhase === 'done' && !reducedMotion}
          layoutMode="vertical"
          backgroundWords={DESKTOP_MARQUEE_WORDS}
          initialActiveIndex={startSlideIndex}
          onWebGLStatusChange={handleWebGLStatusChange}
          onVelocityChange={setInteractionVelocity}
        />

        {/* Layer 2: Center column vertical drag/click hit track & stationary 4-corner viewfinder brackets */}
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          data-curtain-phase={certIntroPhase}
          className={`fixed inset-y-0 left-1/2 z-20 flex w-[min(620px,50vw)] -translate-x-1/2 cursor-grab select-none items-center justify-center active:cursor-grabbing ${
            certIntroPhase !== 'done' ? 'pointer-events-none' : ''
          }`}
          style={{ touchAction: 'none' }}
        >
          <div className="relative h-full w-full">
            {SHOWCASE_ENTRIES.map((entry, idx) => {
              const { item } = entry;
              const isActive = idx === activeIndex;
              const ariaTitle = `${getAchievementText(entry.indexLabel, language)} ${entry.indexMeta} ${getAchievementText(entry.title, language)}`;
              const itemAspect =
                item.naturalWidth && item.naturalHeight
                  ? `${item.naturalWidth} / ${item.naturalHeight}`
                  : '1414 / 1000';
              return (
                <div
                  key={entry.id}
                  data-achievement-id={item.id}
                  ref={(el) => {
                    panelRefs.current[idx] = el;
                    if (el && !el.style.transform) {
                      el.style.transform = 'translate3d(-50%, -50%, 0)';
                    }
                  }}
                  className="absolute left-1/2 top-1/2"
                  style={{ width: `${panelWidthPx}px`, maxWidth: '100%' }}
                >
                  <div
                    ref={(el) => {
                      scaleRefs.current[idx] = el;
                    }}
                    className="relative w-full"
                    style={{ transformOrigin: 'center center' }}
                  >
                    <div
                      ref={(el) => {
                        visualRefs.current[idx] = el;
                      }}
                      className="relative w-full border-0 bg-transparent shadow-none outline-none"
                      style={{ aspectRatio: itemAspect }}
                    >
                      <div
                        ref={(el) => {
                          plateVisualRefs.current[idx] = el;
                        }}
                        className="w-full scale-[0.945] transform-gpu"
                      >
                        <CertificatePlate
                          item={item}
                          language={language}
                          theme={theme}
                          isActive={isActive}
                        />
                      </div>
                      {isActive ? (
                        <Link
                          to={item.route}
                          draggable={false}
                          onClick={createLinkClickHandler(item.route, {
                            onBeforeNavigate: (event) => {
                              if (didDragRef.current) {
                                event.preventDefault();
                                return false;
                              }
                              return true;
                            },
                          })}
                          aria-label={`${ariaTitle} ${getAchievementText(item.ctaLabel, language)}`}
                          className={`absolute inset-0 z-10 block cursor-pointer focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 ${isLight ? 'focus-visible:outline-[#111111]' : 'focus-visible:outline-[#F2F2F2]'}`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (didDragRef.current) return;
                            navigateToIndex(idx, {
                              duration: MANUAL_TRANSITION_SEC,
                              ease: 'power3.out',
                            });
                          }}
                          aria-label={ariaTitle}
                          className={`absolute inset-0 z-10 block w-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 ${isLight ? 'focus-visible:outline-[#111111]' : 'focus-visible:outline-[#F2F2F2]'}`}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Invisible measurement anchor matching center card width & aspect ratio */}
          <div
            ref={setFrameAnchorNode}
            aria-hidden="true"
            className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ width: `${panelWidthPx}px` }}
          >
            <div className="w-full" style={{ aspectRatio: `${activeFrameGeo.aspectRatio}` }} />
          </div>

          {/* Stationary 4-corner viewfinder brackets + subtle flanking index/year micro-labels */}
          <div
            className={`pointer-events-none fixed left-1/2 top-1/2 z-30 -translate-x-1/2 -translate-y-1/2 ${
              frameOverlayActive ? 'invisible' : ''
            }`}
            style={{ width: `${panelWidthPx}px`, aspectRatio: `${activeFrameGeo.aspectRatio}` }}
          >
            <StationaryCornerFrame
              theme={theme}
              widthPx={panelWidthPx}
              aspectRatio={activeItem.aspectRatio}
              offsetPxOverride={3}
            />
            {/* Outer Top-Left role/focus micro-label */}
            <span
              className={`type-meta pointer-events-none absolute right-[calc(100%+14px)] top-0 hidden whitespace-nowrap text-right font-mono text-[10px] font-normal uppercase leading-none tracking-[0.08em] lg:inline-block ${sideMetaColor}`}
            >
              {getAchievementText(activeEntry.outerMetaTopLeft, language)}
            </span>
            {/* Outer Bottom-Right field/domain micro-label */}
            <span
              className={`type-meta pointer-events-none absolute bottom-0 left-[calc(100%+14px)] hidden whitespace-nowrap text-left font-mono text-[10px] font-normal uppercase leading-none tracking-[0.08em] lg:inline-block ${sideMetaColor}`}
            >
              {getAchievementText(activeEntry.outerMetaBottomRight, language)}
            </span>
            {/* Mid-flank archive counter & year/status */}
            <span
              className={`type-meta pointer-events-none absolute right-[calc(100%+20px)] top-1/2 hidden -translate-y-1/2 whitespace-nowrap font-mono text-[10px] font-normal leading-none tracking-[0.08em] tabular-nums xl:right-[calc(100%+28px)] lg:inline-block ${isLight ? 'text-[#1F1F1F]' : 'text-[#D8D8D8]'}`}
            >
              {desktopCounterLabel}
            </span>
            <span
              className={`type-meta pointer-events-none absolute left-[calc(100%+20px)] top-1/2 hidden -translate-y-1/2 whitespace-nowrap text-left font-mono text-[10px] font-normal uppercase leading-none tracking-[0.08em] xl:left-[calc(100%+28px)] lg:inline-block ${isLight ? 'text-[#1F1F1F]' : 'text-[#D8D8D8]'}`}
            >
              {activeEntry.indexMeta}
            </span>
          </div>
        </div>

        {/* Layer 3A: Bottom-Left Category Index + Barcode Progress Bar */}
        <div
          className="fixed z-30 w-[225px] xl:w-[275px]"
          style={{
            left: 'var(--page-gutter-left)',
            bottom: 'var(--global-footer-clearance)',
          }}
        >
          {renderEditorialIndex()}
        </div>

        {/* Layer 3B: Bottom-Right Active Certificate Description (aligned vertically with bottom-left index) */}
        <div
          className="fixed z-30 w-[250px] text-left xl:w-[390px] 2xl:w-[420px]"
          style={{
            right: 'var(--page-gutter-right)',
            bottom: 'var(--global-footer-clearance)',
          }}
        >
          {renderCaption(`type-cert-desc max-w-full !text-[12px] !leading-[1.48] transition-colors duration-500 xl:!text-[13.5px] xl:!leading-[1.45] ${mutedText}`)}
          <div
            className={`type-meta mt-2.5 text-[10px] font-normal uppercase leading-none tracking-[0.08em] ${sideMetaColor}`}
          >
            {language === 'id' ? 'ARSIP PILIHAN.' : 'SELECTED ARCHIVE.'}
          </div>
        </div>
      </section>
    );
  }

  // Mobile & Tablet (< 1024px): existing horizontal layout preserved verbatim
  return (
    <section
      key="horizontal-mobile"
      ref={stageRef}
      aria-roledescription="carousel"
      aria-label={language === 'id' ? 'Showcase Pencapaian' : 'Achievement Showcase'}
      data-active-achievement-id={activeItem.id}
      data-active-category={activeItem.category}
      data-active-index={activeIndex}
      data-sync-state={isSyncingReturnFocus ? 'syncing' : 'settled'}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={`relative isolate z-0 flex min-h-[100svh] w-full flex-1 flex-col justify-between overflow-x-clip overscroll-y-none pb-[var(--global-footer-clearance)] pt-[calc(var(--nav-top-pad)+var(--nav-touch-height)+0.25rem)] focus:outline-none ${
        frameOverlayActive ? '' : 'transition-opacity duration-[400ms] ease-out'
      } ${isStageVisible ? 'opacity-100' : 'opacity-0'}`}
    >
      {/* Unified upper-center gallery group: certificate -> structured caption */}
      <div className="home-showcase-group relative z-10 flex w-full flex-1 flex-col justify-center">
        {/* Center Stage: stationary 4-corner bracket frame */}
        <div className="flex w-full flex-col items-center">
        <div
          ref={trackRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          data-curtain-phase={certIntroPhase}
          className={`relative flex w-full cursor-grab select-none items-center justify-center overflow-x-clip active:cursor-grabbing ${
            certIntroPhase !== 'done' ? 'pointer-events-none' : ''
          }`}
          style={{ touchAction: 'none' }}
        >
          <div
            className="relative w-full"
            style={{
              height: `${activeFrameGeo.trackHeightPx}px`,
            }}
          >
            {SHOWCASE_ENTRIES.map((entry, idx) => {
              const { item } = entry;
              const isActive = idx === activeIndex;
              const ariaTitle = `${getAchievementText(entry.indexLabel, language)} ${entry.indexMeta} ${getAchievementText(entry.title, language)}`;
              const itemAspect =
                item.naturalWidth && item.naturalHeight
                  ? `${item.naturalWidth} / ${item.naturalHeight}`
                  : '1414 / 1000';
              return (
                <div
                  key={entry.id}
                  data-achievement-id={item.id}
                  ref={(el) => {
                    panelRefs.current[idx] = el;
                    if (el && !el.style.transform) {
                      el.style.transform = 'translate3d(-50%, -50%, 0)';
                    }
                  }}
                  className="absolute left-1/2 top-1/2"
                  style={{
                    width: `${panelWidthPx}px`,
                    maxWidth: '100%',
                  }}
                >
                  {/* Layer 2: Scale wrapper (owns ONLY controlled scale, never translation or filters) */}
                  <div
                    ref={(el) => {
                      scaleRefs.current[idx] = el;
                    }}
                    className="relative w-full"
                    style={{ transformOrigin: 'center center' }}
                  >
                    {/* Layer 3: Image appearance wrapper (owns ONLY continuous opacity & pure grayscale filter) */}
                    <div
                      ref={(el) => {
                        visualRefs.current[idx] = el;
                        if (el && !el.style.filter) {
                          const initialVisual = computeCertificateVisualState(
                            wrapCircularOffset(idx - progressRef.current, TOTAL_SLIDES),
                            TOTAL_SLIDES
                          );
                          el.style.opacity =
                            initialVisual.lifecycle === 'active'
                              ? '1'
                              : initialVisual.opacity.toFixed(4);
                          el.style.filter = initialVisual.filter;
                          el.setAttribute('data-visual-state', initialVisual.lifecycle);
                        }
                      }}
                      className="relative w-full border-0 bg-transparent shadow-none outline-none"
                      style={{
                        aspectRatio: itemAspect,
                      }}
                    >
                      <div
                        ref={(el) => {
                          plateVisualRefs.current[idx] = el;
                        }}
                        className="w-full scale-[0.945] transform-gpu"
                      >
                        <CertificatePlate
                          item={item}
                          language={language}
                          theme={theme}
                          isActive={isActive}
                        />
                      </div>
                      {isActive ? (
                        <Link
                          to={item.route}
                          draggable={false}
                          onClick={createLinkClickHandler(item.route, {
                            onBeforeNavigate: (event) => {
                              if (didDragRef.current) {
                                event.preventDefault();
                                return false;
                              }
                              return true;
                            },
                          })}
                          aria-label={`${ariaTitle} ${getAchievementText(item.ctaLabel, language)}`}
                          className={`absolute inset-0 z-10 block cursor-pointer focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 ${isLight ? 'focus-visible:outline-[#111111]' : 'focus-visible:outline-[#F2F2F2]'}`}
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (didDragRef.current) return;
                            navigateToIndex(idx, {
                              duration: MANUAL_TRANSITION_SEC,
                              ease: 'power3.out',
                            });
                          }}
                          aria-label={ariaTitle}
                          className={`absolute inset-0 z-10 block w-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-8 ${isLight ? 'focus-visible:outline-[#111111]' : 'focus-visible:outline-[#F2F2F2]'}`}
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Single lightweight Three.js WebGL stage for kinetic cloth-wave motion strictly during active drag/transitions */}
          <WebGLFlagStage
            ref={webglStageRef}
            items={SHOWCASE_ITEMS}
            panelWidthPx={panelWidthPx}
            stageHeightPx={roundToEvenPx((panelWidthPx / 1.414) * 1.24)}
            theme={theme}
            visible={certIntroPhase !== 'hidden' && !reducedMotion}
            idleEnabled={certIntroPhase === 'done' && !reducedMotion}
            layoutMode="horizontal"
            initialActiveIndex={startSlideIndex}
            onWebGLStatusChange={handleWebGLStatusChange}
            onVelocityChange={setInteractionVelocity}
          />

          {/* Invisible measurement anchor matching displayed certificate width & ratio */}
          <div
            ref={setFrameAnchorNode}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ width: `${panelWidthPx}px`, maxWidth: '100%' }}
          >
            <div className="w-full" style={{ aspectRatio: `${activeFrameGeo.aspectRatio}` }} />
          </div>

          <div className={frameOverlayActive ? 'invisible' : undefined}>
            <StationaryCornerFrame
              theme={theme}
              widthPx={panelWidthPx}
              aspectRatio={activeItem.aspectRatio}
              offsetPxOverride={panelWidthPx < 420 ? 2 : 3}
            />
          </div>
        </div>
        </div>

        {/* Structured caption aligned with the shared global left gutter */}
        <div className="home-caption-gap relative z-20 w-full shrink-0 pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]">
          <div className="w-full text-left">
            {renderCaption(`type-cert-desc max-w-[64ch] transition-colors duration-500 ${mutedText}`)}
          </div>
        </div>
      </div>

      {/* Bottom Editorial Index aligned to global navbar above the fixed GlobalFooterSignature */}
      <div className="relative z-20 w-full shrink-0 pl-[var(--page-gutter-left)] pr-[var(--page-gutter-right)]">
        {renderEditorialIndex()}
      </div>
    </section>
  );
}
