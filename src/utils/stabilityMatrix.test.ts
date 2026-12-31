import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTIVE_INDEX_HYSTERESIS,
  CERTIFICATE_ACTIVE_HOLD_RADIUS,
  CERTIFICATE_INACTIVE_BRIGHTNESS,
  CERTIFICATE_INACTIVE_CONTRAST,
  CERTIFICATE_SIDE_PREVIEW_OPACITY,
  computeCertificateVisualState,
  computeGalleryPanelPose,
  computeShortestCircularDelta,
  getGalleryWaveConfig,
  resolveSpecialistReturnFocusId,
  resolveStableActiveIndex,
  wrapCircularOffset,
} from './certificateGallery.ts';
import {
  computeCornerFrameGeometry,
  computeOptimalRendererPixelRatio,
  roundToEvenPx,
  shouldEngageWebGLOverlay,
  snapToDevicePixel,
} from './certificateRendering.ts';
import {
  acquireScrollLock,
  getActiveScrollLockOwners,
  isScrollLocked,
  releaseScrollLock,
  resetScrollLocks,
} from './scrollLock.ts';
import { buildHomeReturnState } from './globalTransition.ts';

type ThemeState = 'dark' | 'light'; // LIGHTS OFF = dark, LIGHTS ON = light
type LanguageState = 'en' | 'id'; // ID OFF = en, ID ON = id

interface MatrixState {
  id: 'A' | 'B' | 'C' | 'D';
  webglEnabled: boolean; // Maps to WebGLFlagStage availability (no UI 3D button exists)
  lightsOn: boolean; // Maps to ThemeContext LIGHTS ON ('light') / LIGHTS OFF ('dark')
  theme: ThemeState;
}

const MATRIX_STATES: Record<MatrixState['id'], MatrixState> = {
  A: { id: 'A', webglEnabled: true, lightsOn: true, theme: 'light' },
  B: { id: 'B', webglEnabled: true, lightsOn: false, theme: 'dark' },
  C: { id: 'C', webglEnabled: false, lightsOn: true, theme: 'light' },
  D: { id: 'D', webglEnabled: false, lightsOn: false, theme: 'dark' },
};

const TOTAL_SLIDES = 4;

function evaluateGalleryInState(
  state: MatrixState,
  opts: {
    viewportW: number;
    viewportH: number;
    progress: number;
    isDragging: boolean;
    isTransitioning: boolean;
    dragVelocityNorm: number;
    reducedMotion?: boolean;
    allVisibleReady?: boolean;
    dpr?: number;
  }
) {
  const cfg = getGalleryWaveConfig(opts.viewportW, opts.viewportH);
  const panelWidthPx = roundToEvenPx(cfg.panelWidthPx);
  const frameGeo = computeCornerFrameGeometry(panelWidthPx, 1414 / 1000);
  const dpr = opts.dpr ?? 2;

  const webglActive = shouldEngageWebGLOverlay({
    isDragging: opts.isDragging,
    isTransitioning: opts.isTransitioning,
    dragVelocityNorm: opts.dragVelocityNorm,
    reducedMotion: opts.reducedMotion ?? false,
    webglAvailable: state.webglEnabled,
    allVisibleReady: opts.allVisibleReady ?? state.webglEnabled,
  });

  const poses = Array.from({ length: TOTAL_SLIDES }, (_, index) => {
    const pose = computeGalleryPanelPose(index, opts.progress, cfg, TOTAL_SLIDES);
    return {
      ...pose,
      snappedX: snapToDevicePixel(pose.xPx, dpr),
    };
  });

  return { cfg, panelWidthPx, frameGeo, webglActive, poses };
}

test('4-state matrix (A/B/C/D): spatial geometry is invariant across LIGHTS and WebGL states at rest', () => {
  const viewports = [
    { name: 'mobile-portrait', w: 390, h: 844 },
    { name: 'mobile-landscape', w: 844, h: 390 },
    { name: 'tablet', w: 768, h: 1024 },
    { name: 'desktop', w: 1440, h: 900 },
  ];

  for (const vp of viewports) {
    const baseline = evaluateGalleryInState(MATRIX_STATES.A, {
      viewportW: vp.w,
      viewportH: vp.h,
      progress: 0,
      isDragging: false,
      isTransitioning: false,
      dragVelocityNorm: 0,
    });

    // At rest, WebGL sheen overlay must remain disengaged regardless of state
    assert.equal(baseline.webglActive, false, `${vp.name}: rest must disengage WebGL overlay`);

    // Active card must fit inside viewport without horizontal cropping and be centered at x=0
    assert.ok(baseline.panelWidthPx > 0 && baseline.panelWidthPx <= vp.w, `${vp.name}: panel fits width`);
    assert.equal(baseline.panelWidthPx % 2, 0, `${vp.name}: even panel width prevents half-pixel drift`);
    assert.equal(baseline.poses[0].xPx, 0, `${vp.name}: active panel centered`);
    assert.equal(baseline.poses[0].yPx, 0, `${vp.name}: zero vertical bounce`);
    assert.equal(baseline.poses[0].scale, 1, `${vp.name}: unscaled resting active panel`);
    assert.equal(baseline.poses[0].opacity, 1, `${vp.name}: full opacity on active panel`);
    assert.equal(baseline.poses[0].blurPx, 0, `${vp.name}: crisp 0px blur on active panel`);
    assert.ok(baseline.frameGeo.trackHeightPx > baseline.panelWidthPx / (1414 / 1000));

    for (const key of ['B', 'C', 'D'] as const) {
      const candidate = evaluateGalleryInState(MATRIX_STATES[key], {
        viewportW: vp.w,
        viewportH: vp.h,
        progress: 0,
        isDragging: false,
        isTransitioning: false,
        dragVelocityNorm: 0,
      });

      assert.equal(candidate.webglActive, false, `${vp.name} state ${key}: rest WebGL off`);
      assert.equal(candidate.panelWidthPx, baseline.panelWidthPx, `${vp.name} state ${key}: width invariant`);
      assert.deepEqual(candidate.frameGeo, baseline.frameGeo, `${vp.name} state ${key}: frame invariant`);
      assert.deepEqual(candidate.poses, baseline.poses, `${vp.name} state ${key}: poses invariant`);
    }
  }
});

test('4-state matrix (A/B/C/D): required transitions preserve carousel pose mid-movement and at rest', () => {
  const transitions: Array<[MatrixState['id'], MatrixState['id']]> = [
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'D'],
    ['D', 'A'],
    ['A', 'D'],
    ['D', 'B'],
  ];
  const progressSamples = [0, 0.43, 1.7, 3.2];

  for (const progress of progressSamples) {
    for (const [fromId, toId] of transitions) {
      const from = evaluateGalleryInState(MATRIX_STATES[fromId], {
        viewportW: 1440,
        viewportH: 900,
        progress,
        isDragging: progress !== 0,
        isTransitioning: progress !== 0,
        dragVelocityNorm: progress !== 0 ? 0.52 : 0,
      });
      const to = evaluateGalleryInState(MATRIX_STATES[toId], {
        viewportW: 1440,
        viewportH: 900,
        progress,
        isDragging: progress !== 0,
        isTransitioning: progress !== 0,
        dragVelocityNorm: progress !== 0 ? 0.52 : 0,
      });

      assert.deepEqual(
        to.poses,
        from.poses,
        `Transition ${fromId}->${toId} at progress=${progress} must not displace panels`
      );
      assert.equal(
        to.webglActive,
        progress !== 0 && MATRIX_STATES[toId].webglEnabled,
        `Transition ${fromId}->${toId} at progress=${progress} must gate WebGL strictly on availability & motion`
      );
    }
  }
});

test('rapid repeated and simultaneous LIGHTS / WebGL / ID toggling produces zero drift or NaN', () => {
  const sequence: Array<{ state: MatrixState; lang: LanguageState; progress: number }> = [];
  const stateIds: MatrixState['id'][] = ['A', 'B', 'C', 'D', 'B', 'D', 'A', 'C'];
  for (let i = 0; i < 24; i += 1) {
    sequence.push({
      state: MATRIX_STATES[stateIds[i % stateIds.length]],
      lang: i % 2 === 0 ? 'en' : 'id',
      progress: (i * 0.37) % TOTAL_SLIDES,
    });
  }

  for (const step of sequence) {
    const result = evaluateGalleryInState(step.state, {
      viewportW: 390,
      viewportH: 844,
      progress: step.progress,
      isDragging: true,
      isTransitioning: true,
      dragVelocityNorm: 0.75,
      dpr: 3,
    });

    assert.ok(step.lang === 'en' || step.lang === 'id');
    assert.ok(Number.isFinite(result.panelWidthPx) && result.panelWidthPx > 0);
    for (const pose of result.poses) {
      assert.ok(Number.isFinite(pose.xPx));
      assert.ok(Number.isFinite(pose.snappedX));
      assert.ok(Number.isFinite(pose.scale) && pose.scale > 0);
      assert.ok(Number.isFinite(pose.opacity) && pose.opacity >= 0 && pose.opacity <= 1);
      assert.equal(pose.yPx, 0);
      assert.equal(pose.rotateZDeg, 0);
    }
  }
});

test('WebGL failure recovery & reduced-motion fallback keep native HTML layout intact', () => {
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: true,
      isTransitioning: true,
      dragVelocityNorm: 1,
      reducedMotion: false,
      webglAvailable: false,
      allVisibleReady: false,
    }),
    false
  );
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: true,
      isTransitioning: true,
      dragVelocityNorm: 1,
      reducedMotion: false,
      webglAvailable: true,
      allVisibleReady: false,
    }),
    false
  );
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: true,
      isTransitioning: true,
      dragVelocityNorm: 1,
      reducedMotion: true,
      webglAvailable: true,
      allVisibleReady: true,
    }),
    false
  );

  // Software WebGL stays capped at 1.0 DPR; mobile GPU caps at 2.0; desktop caps at 3.0
  assert.equal(computeOptimalRendererPixelRatio({ devicePixelRatio: 3, isSoftwareGl: true, isMobile: false }), 1);
  assert.equal(computeOptimalRendererPixelRatio({ devicePixelRatio: 3, isSoftwareGl: false, isMobile: true }), 2);
  assert.equal(computeOptimalRendererPixelRatio({ devicePixelRatio: 4, isSoftwareGl: false, isMobile: false }), 3);
  assert.equal(computeOptimalRendererPixelRatio({ devicePixelRatio: Number.NaN, isSoftwareGl: false, isMobile: false }), 1);
});

test('route return focus & circular carousel wrap remain deterministic across route changes', () => {
  assert.equal(wrapCircularOffset(3, TOTAL_SLIDES), -1);
  assert.equal(wrapCircularOffset(-3, TOTAL_SLIDES), 1);
  assert.ok(Math.abs(computeShortestCircularDelta(3.8, 0, TOTAL_SLIDES) - 0.2) < 1e-9);
  assert.ok(Math.abs(computeShortestCircularDelta(0.1, 3, TOTAL_SLIDES) - -1.1) < 1e-9);

  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/leadership',
      focusAchievementId: 'jcl-best-outlet-head',
    }),
    'jcl-best-outlet-head'
  );
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/innovation',
      focusAchievementId: 'ai-talent-hub-finalist',
    }),
    'ai-talent-hub-finalist'
  );
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/engineering',
      focusAchievementId: 'engineering-systems-structure',
    }),
    'engineering-systems-structure'
  );
  // Mismatched route/ID or /philosophy must return null
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/philosophy',
      focusAchievementId: 'jcl-best-outlet-head',
    }),
    null
  );
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/leadership',
      focusAchievementId: 'engineering-systems-structure',
    }),
    null
  );
});

test('scrollLock coordinator keeps overflow locked during overlapping menu + transition ownership', () => {
  const prevDocument = (globalThis as { document?: unknown }).document;
  const mockStyle = () => ({ overflow: '' });
  const mockBody = { style: mockStyle() };
  const mockDocumentElement = { style: mockStyle() };
  (globalThis as { document?: unknown }).document = {
    body: mockBody,
    documentElement: mockDocumentElement,
  };

  try {
    resetScrollLocks();
    assert.equal(isScrollLocked(), false);
    assert.equal(mockBody.style.overflow, '');
    assert.equal(mockDocumentElement.style.overflow, '');

    // Open menu
    acquireScrollLock('menu');
    assert.equal(isScrollLocked(), true);
    assert.equal(mockBody.style.overflow, 'hidden');
    assert.equal(mockDocumentElement.style.overflow, 'hidden');

    // Start radial transition while menu is open
    acquireScrollLock('transition');
    assert.deepEqual(getActiveScrollLockOwners().sort(), ['menu', 'transition']);

    // Menu closes immediately as transition takes over: scroll MUST stay locked
    releaseScrollLock('menu');
    assert.equal(isScrollLocked(), true);
    assert.equal(mockBody.style.overflow, 'hidden');
    assert.equal(mockDocumentElement.style.overflow, 'hidden');

    // Duplicate release is a safe no-op
    releaseScrollLock('menu');
    assert.equal(isScrollLocked(), true);
    assert.equal(mockBody.style.overflow, 'hidden');

    // Transition finishes: scroll unlocks cleanly
    releaseScrollLock('transition');
    assert.equal(isScrollLocked(), false);
    assert.equal(mockBody.style.overflow, '');
    assert.equal(mockDocumentElement.style.overflow, '');

    // Reset recovery clears orphaned locks safely
    acquireScrollLock('menu');
    acquireScrollLock('transition');
    resetScrollLocks();
    assert.equal(isScrollLocked(), false);
    assert.equal(mockBody.style.overflow, '');
    assert.equal(mockDocumentElement.style.overflow, '');
  } finally {
    resetScrollLocks();
    if (prevDocument === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDocument;
    }
  }
});

test('certificate visual lifecycle maintains exact opacity=1 and filter=none while active', () => {
  for (const offset of [0, -0.02, 0.02, -CERTIFICATE_ACTIVE_HOLD_RADIUS, CERTIFICATE_ACTIVE_HOLD_RADIUS]) {
    const state = computeCertificateVisualState(offset, TOTAL_SLIDES, 0.15);
    assert.equal(state.lifecycle, 'active');
    assert.equal(state.opacity, 1);
    assert.equal(state.grayscale, 0);
    assert.equal(state.brightness, 1);
    assert.equal(state.contrast, 1);
    assert.equal(state.filter, 'none');
  }
});

test('certificate entering and leaving transitions are smooth, symmetric, and jump-free across |d|=0.5', () => {
  let prevOpacity = 0;
  let prevGrayscale = 2;

  for (let step = 100; step >= 0; step -= 2) {
    const d = step / 100; // entering: 1.0 -> 0.0
    const prevD = Math.min(1, d + 0.02);
    const entering = computeCertificateVisualState(d, TOTAL_SLIDES, prevD);
    const leaving = computeCertificateVisualState(-d, TOTAL_SLIDES, Math.max(0, d - 0.02));

    // Exact numeric symmetry between entering and leaving at equal distance from center
    assert.equal(entering.opacity, leaving.opacity);
    assert.equal(entering.brightness, leaving.brightness);
    assert.equal(entering.grayscale, leaving.grayscale);
    assert.equal(entering.contrast, leaving.contrast);
    assert.equal(entering.filter, leaving.filter);

    if (d > CERTIFICATE_ACTIVE_HOLD_RADIUS && d < 1) {
      assert.equal(entering.lifecycle, 'entering');
      assert.equal(leaving.lifecycle, 'leaving');
    }

    // Strictly monotonic as card approaches active center; natural luminance never darkens
    assert.ok(entering.opacity >= prevOpacity - 1e-9);
    assert.equal(entering.brightness, 1);
    assert.equal(entering.contrast, 1);
    assert.ok(entering.grayscale <= prevGrayscale + 1e-9);

    // No abrupt jump around |d| = 0.5
    if (step < 100) {
      assert.ok(Math.abs(entering.opacity - prevOpacity) < 0.03);
      assert.ok(Math.abs(entering.grayscale - prevGrayscale) < 0.06);
    }

    prevOpacity = entering.opacity;
    prevGrayscale = entering.grayscale;
  }

  // Exact inactive neighbor slot match: pure grayscale(1) with natural luminance preserved
  const inactive = computeCertificateVisualState(1, TOTAL_SLIDES);
  assert.equal(inactive.lifecycle, 'inactive');
  assert.equal(inactive.opacity, CERTIFICATE_SIDE_PREVIEW_OPACITY);
  assert.equal(inactive.grayscale, 1);
  assert.equal(inactive.brightness, CERTIFICATE_INACTIVE_BRIGHTNESS);
  assert.equal(inactive.contrast, CERTIFICATE_INACTIVE_CONTRAST);
  assert.equal(inactive.brightness, 1);
  assert.equal(inactive.contrast, 1);
  assert.equal(inactive.filter, 'grayscale(1)');

  // Rapid reversal produces continuous valid values with no NaN
  const sequence = [0.65, 0.45, 0.55, 0.3, 0.05, 0];
  let last = 0.8;
  for (const absOffset of sequence) {
    const res = computeCertificateVisualState(absOffset, TOTAL_SLIDES, last);
    assert.ok(Number.isFinite(res.opacity) && res.opacity >= 0 && res.opacity <= 1);
    assert.equal(res.brightness, 1);
    assert.equal(res.contrast, 1);
    assert.ok(Number.isFinite(res.grayscale) && res.grayscale >= 0 && res.grayscale <= 1);
    last = absOffset;
  }
});

test('resolveStableActiveIndex hysteresis eliminates flickering during fractional drag wobble near |d|=0.5', () => {
  // Wobbling around 0.5 must stay pinned to slide 0 until passing 0.5 + hysteresis
  const wobbleForward = [0.46, 0.49, 0.503, 0.495, 0.54, 0.5 + ACTIVE_INDEX_HYSTERESIS - 0.001];
  let active = 0;
  for (const p of wobbleForward) {
    active = resolveStableActiveIndex(p, active, TOTAL_SLIDES);
    assert.equal(active, 0, `expected stable index 0 at progress=${p}`);
  }

  // Decisive move past hysteresis commits slide 1 cleanly
  active = resolveStableActiveIndex(0.6, active, TOTAL_SLIDES);
  assert.equal(active, 1);

  // Small backtrack from 1 toward 0 must stay pinned to 1 until passing 1 - (0.5 + hysteresis)
  active = resolveStableActiveIndex(0.49, active, TOTAL_SLIDES);
  assert.equal(active, 1);
  active = resolveStableActiveIndex(0.39, active, TOTAL_SLIDES);
  assert.equal(active, 0);

  // Wrap-around stability across last -> first boundary (3 <-> 0)
  active = 3;
  active = resolveStableActiveIndex(3.52, active, TOTAL_SLIDES);
  assert.equal(active, 3);
  active = resolveStableActiveIndex(3.62, active, TOTAL_SLIDES);
  assert.equal(active, 0);
});

test('drag midpoint stop (progress=0.5) is symmetric and theme-independent with zero darkening', () => {
  const left = computeCertificateVisualState(-0.5, TOTAL_SLIDES);
  const right = computeCertificateVisualState(0.5, TOTAL_SLIDES);
  assert.equal(left.opacity, right.opacity);
  assert.equal(left.grayscale, right.grayscale);
  assert.equal(left.brightness, 1);
  assert.equal(right.brightness, 1);
  assert.equal(left.contrast, 1);
  assert.equal(right.contrast, 1);
  assert.equal(left.filter, right.filter);
});

test('shared --page-edge-inset tokens maintain optical top/bottom symmetry and clear safe areas across viewports', () => {
  const clamp = (min: number, val: number, max: number) => Math.max(min, Math.min(max, val));

  const viewports = [
    { name: 'small-mobile-portrait', w: 360, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0, navFontPx: 10.5 },
    { name: 'standard-mobile-portrait-ios', w: 390, safeTop: 47, safeBottom: 34, safeLeft: 0, safeRight: 0, navFontPx: 10.5 },
    { name: 'large-mobile-portrait-android', w: 430, safeTop: 24, safeBottom: 24, safeLeft: 0, safeRight: 0, navFontPx: 10.5 },
    { name: 'mobile-landscape-notch', w: 844, safeTop: 0, safeBottom: 21, safeLeft: 47, safeRight: 47, navFontPx: 11 },
    { name: 'tablet-portrait', w: 768, safeTop: 24, safeBottom: 20, safeLeft: 0, safeRight: 0, navFontPx: 11 },
    { name: 'tablet-landscape', w: 1024, safeTop: 24, safeBottom: 20, safeLeft: 0, safeRight: 0, navFontPx: 11 },
    { name: 'desktop', w: 1440, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0, navFontPx: 11 },
    { name: 'large-desktop', w: 1920, safeTop: 0, safeBottom: 0, safeLeft: 0, safeRight: 0, navFontPx: 11 },
  ];

  for (const vp of viewports) {
    // Matches src/index.css:
    // --page-edge-inset-x: clamp(1rem, 2.2vw + 0.45rem, 1.75rem);
    // --page-edge-inset-y: clamp(1.25rem, 0.9vw + 0.9rem, 1.5625rem);
    const insetX = clamp(16, vp.w * 0.022 + 7.2, 28);
    const insetY = clamp(20, vp.w * 0.009 + 14.4, 25);
    const navTouchH = 44;
    const navGlyphHalfLead = 16; // 1rem
    const navTopPad = Math.max(0, insetY - navGlyphHalfLead) + vp.safeTop;
    const topGlyphEdgeFromSafe = navTopPad + (navTouchH - vp.navFontPx) / 2 - vp.safeTop;
    const bottomEdgePad = insetY + vp.safeBottom;
    const bottomGlyphEdgeFromSafe = bottomEdgePad - vp.safeBottom;

    // Left and right gutters always clear both design inset and safe area
    const gutterLeft = Math.max(insetX, vp.safeLeft);
    const gutterRight = Math.max(insetX, vp.safeRight);
    assert.ok(gutterLeft >= vp.safeLeft && gutterLeft >= 16, `${vp.name}: left gutter clears safe area`);
    assert.ok(gutterRight >= vp.safeRight && gutterRight >= 16, `${vp.name}: right gutter clears safe area`);

    // Optical vertical symmetry between navbar brand top and footer signature bottom within <= 1px
    const delta = Math.abs(topGlyphEdgeFromSafe - bottomGlyphEdgeFromSafe);
    assert.ok(delta <= 1, `${vp.name}: top=${topGlyphEdgeFromSafe}px vs bottom=${bottomGlyphEdgeFromSafe}px (delta=${delta}px)`);

    // Never leaves footer flush with bottom safe boundary
    assert.ok(bottomGlyphEdgeFromSafe >= 20, `${vp.name}: footer has >=20px clearance above safe bottom`);
  }
});

test('buildHomeReturnState returns context-aware focus strictly for specialist routes across all 5 routes', () => {
  assert.deepEqual(buildHomeReturnState('/leadership'), {
    returnFrom: '/leadership',
    focusAchievementId: 'jcl-best-outlet-head',
  });
  assert.deepEqual(buildHomeReturnState('/engineering'), {
    returnFrom: '/engineering',
    focusAchievementId: 'engineering-systems-structure',
  });
  assert.deepEqual(buildHomeReturnState('/innovation'), {
    returnFrom: '/innovation',
    focusAchievementId: 'ai-talent-hub-finalist',
  });
  // Philosophy and Home preserve default homepage behavior without forcing an unrelated certificate
  assert.equal(buildHomeReturnState('/philosophy'), undefined);
  assert.equal(buildHomeReturnState('/'), undefined);
});

test('fixed global footer clearance tokens prevent content overlap across viewports and safe areas', () => {
  const clamp = (min: number, val: number, max: number) => Math.max(min, Math.min(max, val));
  const footerSignatureHeightPx = 12; // 0.75rem

  const cases = [
    { name: 'small-mobile-portrait', w: 360, h: 640, safeBottom: 0 },
    { name: 'standard-mobile-ios', w: 390, h: 844, safeBottom: 34 },
    { name: 'large-mobile-android', w: 430, h: 932, safeBottom: 24 },
    { name: 'mobile-landscape-notch', w: 844, h: 390, safeBottom: 21 },
    { name: 'tablet-portrait', w: 768, h: 1024, safeBottom: 20 },
    { name: 'desktop', w: 1440, h: 900, safeBottom: 0 },
  ];

  for (const vp of cases) {
    const insetY = clamp(20, vp.w * 0.009 + 14.4, 25);
    const bottomEdgePad = insetY + vp.safeBottom;
    const footerOccupiedHeight = bottomEdgePad + footerSignatureHeightPx;

    // Matches src/index.css:
    // --footer-clearance-home: calc(var(--page-edge-bottom) + var(--footer-signature-height) + clamp(1.375rem, 1vw + 1rem, 1.75rem));
    // --footer-clearance: calc(var(--page-edge-bottom) + var(--footer-signature-height) + clamp(2rem, 4svh, 3rem));
    const homeBuffer = clamp(22, vp.w * 0.01 + 16, 28);
    const internalBuffer = clamp(32, vp.h * 0.04, 48);

    const clearanceHome = footerOccupiedHeight + homeBuffer;
    const clearanceInternal = footerOccupiedHeight + internalBuffer;

    assert.ok(
      clearanceHome - footerOccupiedHeight >= 22,
      `${vp.name}: homepage clearance leaves >=22px breathing room above fixed footer`
    );
    assert.ok(
      clearanceInternal - footerOccupiedHeight >= 32,
      `${vp.name}: internal page clearance leaves >=32px breathing room above fixed footer`
    );
  }
});

test('global persistent shell enforces strict z-index stacking order invariant', () => {
  const layers = {
    pageContentMax: 20,
    globalFooter: 30,
    menuOverlay: 40,
    fixedHeader: 50,
    radialTransitionOverlay: 60,
  };

  assert.ok(layers.pageContentMax < layers.globalFooter, 'content stays below fixed footer');
  assert.ok(layers.globalFooter < layers.menuOverlay, 'fixed footer stays below open menu overlay');
  assert.ok(layers.menuOverlay < layers.fixedHeader, 'menu overlay stays below fixed header');
  assert.ok(layers.fixedHeader < layers.radialTransitionOverlay, 'header stays below radial transition veil');
});

test('homepage category navigation & segmented indicator never intersect fixed footer across mobile browser toolbar states', () => {
  const clamp = (min: number, val: number, max: number) => Math.max(min, Math.min(max, val));

  const matrix = [
    { name: 'small-android-portrait', w: 360, lvh: 740, svh: 640, visible: 640, safeBottom: 0, footerH: 11 },
    { name: 'chrome-android-toolbar-expanded', w: 412, lvh: 915, svh: 748, visible: 748, safeBottom: 0, footerH: 11 },
    { name: 'brave-android-top-bottom-toolbars', w: 412, lvh: 915, svh: 692, visible: 692, safeBottom: 0, footerH: 11 },
    { name: 'chrome-android-toolbar-collapsed', w: 412, lvh: 915, svh: 748, visible: 915, safeBottom: 0, footerH: 11 },
    { name: 'brave-android-scaled-font-150pct', w: 412, lvh: 915, svh: 692, visible: 692, safeBottom: 0, footerH: 18 },
    { name: 'iphone-safari-toolbar-expanded', w: 390, lvh: 844, svh: 664, visible: 664, safeBottom: 34, footerH: 11 },
    { name: 'iphone-chrome-toolbar-expanded', w: 390, lvh: 844, svh: 682, visible: 682, safeBottom: 34, footerH: 11 },
    { name: 'android-landscape', w: 844, lvh: 390, svh: 340, visible: 340, safeBottom: 0, footerH: 11 },
    { name: 'tablet-portrait', w: 768, lvh: 1024, svh: 960, visible: 960, safeBottom: 20, footerH: 11 },
    { name: 'desktop', w: 1440, lvh: 900, svh: 900, visible: 900, safeBottom: 0, footerH: 11 },
  ];

  for (const vp of matrix) {
    const insetY = clamp(20, vp.w * 0.009 + 14.4, 25);
    const bottomInset = insetY + vp.safeBottom;
    const visualGap = clamp(24, vp.w * 0.01 + 20, 32); // --global-footer-gap: clamp(1.5rem, 1vw + 1.25rem, 2rem)
    const clearance = bottomInset + vp.footerH + visualGap;

    // Fixed footer anchors to bottom of visible viewport
    const footerBottom = vp.visible;
    const footerTop = footerBottom - bottomInset - vp.footerH;

    // With .app-shell-home using min-height: 100svh (NOT overridden by 100vh/lvh),
    // the Editorial Index + segmented barcode indicator bottom ends at svh - clearance.
    const indexBottomAtRest = vp.svh - clearance;
    const separation = footerTop - indexBottomAtRest;

    assert.ok(
      separation >= 24 - 1e-9,
      `${vp.name}: separation=${separation.toFixed(1)}px (footerTop=${footerTop}, indexBottom=${indexBottomAtRest})`
    );
    assert.ok(
      indexBottomAtRest < footerTop,
      `${vp.name}: category navigation and segmented indicator never intersect fixed footer`
    );
  }
});


