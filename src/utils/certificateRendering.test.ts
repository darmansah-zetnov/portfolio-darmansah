import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCornerFrameGeometry,
  computeEditorialCanvasDimensions,
  computeOptimalRendererPixelRatio,
  computeTextureFidelityMetrics,
  roundToEvenPx,
  shouldEngageWebGLOverlay,
  snapToDevicePixel,
} from './certificateRendering';

test('computeOptimalRendererPixelRatio enforces mobile <= 2, desktop <= 3, software <= 1', () => {
  assert.equal(
    computeOptimalRendererPixelRatio({ devicePixelRatio: 3, isSoftwareGl: false, isMobile: true }),
    2
  );
  assert.equal(
    computeOptimalRendererPixelRatio({ devicePixelRatio: 2, isSoftwareGl: false, isMobile: true }),
    2
  );
  assert.equal(
    computeOptimalRendererPixelRatio({ devicePixelRatio: 3, isSoftwareGl: false, isMobile: false }),
    3
  );
  assert.equal(
    computeOptimalRendererPixelRatio({ devicePixelRatio: 4, isSoftwareGl: false, isMobile: false }),
    3
  );
  assert.equal(
    computeOptimalRendererPixelRatio({ devicePixelRatio: 2, isSoftwareGl: true, isMobile: false }),
    1
  );
  assert.equal(
    computeOptimalRendererPixelRatio({ devicePixelRatio: 0, isSoftwareGl: false, isMobile: false }),
    1
  );
});

test('snapToDevicePixel aligns sub-pixel offsets to physical display pixels', () => {
  assert.equal(snapToDevicePixel(41.578125, 1), 42);
  assert.equal(snapToDevicePixel(41.578125, 2), 41.5);
  assert.equal(snapToDevicePixel(-0.00001, 2), 0);
  assert.equal(snapToDevicePixel(330.33, 3), 330 + 1 / 3);
  assert.equal(roundToEvenPx(661), 662);
  assert.equal(roundToEvenPx(660), 660);
});

test('computeTextureFidelityMetrics accurately reports coverage ratio and mip LOD', () => {
  const highResDesktop = computeTextureFidelityMetrics({
    naturalWidth: 1755,
    naturalHeight: 1241,
    displayCssWidth: 662,
    displayCssHeight: 468,
    devicePixelRatio: 1,
  });
  assert.equal(highResDesktop.isUpscaled, false);
  assert.ok(highResDesktop.coverageRatioX > 2.6);
  assert.ok(highResDesktop.estimatedMipLod > 1.3);

  const highResRetina = computeTextureFidelityMetrics({
    naturalWidth: 1755,
    naturalHeight: 1241,
    displayCssWidth: 662,
    displayCssHeight: 468,
    devicePixelRatio: 2,
  });
  assert.equal(highResRetina.isUpscaled, false);
  assert.ok(highResRetina.coverageRatioX > 1.3);

  const jclRetina = computeTextureFidelityMetrics({
    naturalWidth: 1223,
    naturalHeight: 865,
    displayCssWidth: 662,
    displayCssHeight: 468,
    devicePixelRatio: 2,
  });
  // 1223 < 1324 physical px at 2x DPR -> genuinely flags slight source upscaling
  assert.equal(jclRetina.isUpscaled, true);
  assert.ok(jclRetina.coverageRatioX > 0.9 && jclRetina.coverageRatioX < 0.95);
});

test('computeEditorialCanvasDimensions scales smoothly for HiDPI within GPU limits', () => {
  const dpr1 = computeEditorialCanvasDimensions(1414, 1000, 1, 8192);
  assert.equal(dpr1.width, 1414);
  assert.equal(dpr1.height, 1000);

  const dpr2 = computeEditorialCanvasDimensions(1414, 1000, 2, 8192);
  assert.equal(dpr2.width, 2828);
  assert.equal(dpr2.height, 2000);

  const clamped = computeEditorialCanvasDimensions(1414, 1000, 2, 2048);
  assert.ok(clamped.width <= 2048 && clamped.height <= 2048);
});

test('shouldEngageWebGLOverlay keeps native HTML surface active at rest', () => {
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: false,
      isTransitioning: false,
      dragVelocityNorm: 0,
      reducedMotion: false,
      webglAvailable: true,
      allVisibleReady: true,
    }),
    false
  );
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: true,
      isTransitioning: false,
      dragVelocityNorm: 0,
      reducedMotion: false,
      webglAvailable: true,
      allVisibleReady: true,
    }),
    true
  );
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: false,
      isTransitioning: true,
      dragVelocityNorm: 0,
      reducedMotion: true,
      webglAvailable: true,
      allVisibleReady: true,
    }),
    false
  );
  assert.equal(
    shouldEngageWebGLOverlay({
      isDragging: false,
      isTransitioning: true,
      dragVelocityNorm: 0.4,
      reducedMotion: false,
      webglAvailable: true,
      allVisibleReady: false,
    }),
    false
  );
});

test('computeCornerFrameGeometry scales offset, arm length, and clearance proportionally with certificate size', () => {
  const mobileLandscape = computeCornerFrameGeometry(260, 1414 / 1000);
  const mobilePortrait = computeCornerFrameGeometry(320, 1755 / 1241);
  const desktop = computeCornerFrameGeometry(662, 1223 / 865);
  const widescreen = computeCornerFrameGeometry(780, 1755 / 1240);

  assert.ok(mobileLandscape.offsetPx < desktop.offsetPx);
  assert.ok(desktop.offsetPx < widescreen.offsetPx);
  assert.ok(mobileLandscape.armPx < desktop.armPx);
  assert.ok(desktop.armPx < widescreen.armPx);

  for (const g of [mobileLandscape, mobilePortrait, desktop, widescreen]) {
    const contentH = g.widthPx / g.aspectRatio;
    assert.ok(g.trackHeightPx >= contentH + g.offsetPx * 2 + 6);
    assert.equal(g.trackHeightPx % 2, 0);
  }
});
