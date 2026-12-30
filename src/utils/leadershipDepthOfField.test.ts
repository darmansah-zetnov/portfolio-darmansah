import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDepthOfFieldPose,
  computeSingleArtifactRackFocus,
  formatNeutralFocusFilter,
  mapScrollProgressToFocusIndex,
  resolveActiveFocusIndex,
  resolveDepthFocusTier,
} from './leadershipDepthOfField';

test('CENTER artifact stays razor sharp with zero blur, full opacity, scale 1, and brightness 1', () => {
  for (const isLightTheme of [false, true]) {
    for (const isMobile of [false, true]) {
      const center = computeDepthOfFieldPose(0, { isMobile, isLightTheme });
      assert.equal(center.tier, 'center');
      assert.equal(center.blurPx, 0);
      assert.equal(center.opacity, 1);
      assert.equal(center.scale, 1);
      assert.equal(center.brightness, 1);
      assert.equal(center.xPx, 0);
      assert.equal(formatNeutralFocusFilter(center.blurPx, center.brightness), 'none');
    }
  }
});

test('progressive bokeh falloff smoothly blurs and dims near-center, adjacent, and distant artifacts', () => {
  const near = computeDepthOfFieldPose(0.5, { isMobile: false, isLightTheme: false });
  const adj = computeDepthOfFieldPose(1, { isMobile: false, isLightTheme: false });
  const dist = computeDepthOfFieldPose(2.2, { isMobile: false, isLightTheme: false });

  assert.equal(resolveDepthFocusTier(0), 'center');
  assert.equal(resolveDepthFocusTier(0.45), 'near-center');
  assert.equal(resolveDepthFocusTier(1), 'adjacent');
  assert.equal(resolveDepthFocusTier(2.2), 'distant');

  assert.ok(near.blurPx >= 2 && near.blurPx <= 4);
  assert.ok(near.opacity >= 0.8 && near.opacity <= 0.9);
  assert.ok(near.scale >= 0.96 && near.scale <= 0.98);

  assert.ok(adj.blurPx >= 6 && adj.blurPx <= 12);
  assert.ok(adj.opacity >= 0.35 && adj.opacity <= 0.55);
  assert.ok(adj.scale >= 0.88 && adj.scale <= 0.94);
  assert.ok(adj.brightness >= 0.55 && adj.brightness <= 0.75);

  assert.ok(dist.blurPx > adj.blurPx);
  assert.ok(dist.opacity < adj.opacity);
  assert.ok(dist.scale < adj.scale);
  assert.ok(dist.zIndex < adj.zIndex && adj.zIndex < 50);
});

test('Light Theme keeps off-focus brightness lighter and airier than OLED Dark Theme', () => {
  const darkAdj = computeDepthOfFieldPose(1, { isMobile: false, isLightTheme: false });
  const lightAdj = computeDepthOfFieldPose(1, { isMobile: false, isLightTheme: true });
  assert.ok(lightAdj.brightness > darkAdj.brightness);
  assert.equal(darkAdj.blurPx, lightAdj.blurPx);
});

test('single-artifact rack focus pulls smoothly from soft blur into filter:none sharp center and releases gently', () => {
  const entering = computeSingleArtifactRackFocus(0, { isMobile: false, isLightTheme: false });
  const focused = computeSingleArtifactRackFocus(0.55, { isMobile: false, isLightTheme: false });
  const releasing = computeSingleArtifactRackFocus(1, { isMobile: false, isLightTheme: false });

  assert.ok(entering.blurPx > 0);
  assert.ok(entering.opacity < 1);
  assert.ok(entering.scale < 1);

  assert.equal(focused.tier, 'center');
  assert.equal(focused.blurPx, 0);
  assert.equal(focused.opacity, 1);
  assert.equal(focused.scale, 1);
  assert.equal(focused.brightness, 1);
  assert.equal(formatNeutralFocusFilter(focused.blurPx, focused.brightness), 'none');

  assert.ok(releasing.blurPx > 0 && releasing.blurPx < entering.blurPx);
  assert.ok(releasing.opacity > 0.75 && releasing.opacity < 1);
});

test('scroll progress maps cleanly forward and backward across multi-artifact focus rail', () => {
  assert.equal(mapScrollProgressToFocusIndex(0, 4), 0);
  assert.equal(mapScrollProgressToFocusIndex(0.5, 4), 1.5);
  assert.equal(mapScrollProgressToFocusIndex(1, 4), 3);
  assert.equal(resolveActiveFocusIndex(0.4, 4), 0);
  assert.equal(resolveActiveFocusIndex(0.6, 4), 1);
  assert.equal(resolveActiveFocusIndex(2.7, 4), 3);
  // Single-item stays locked at index 0
  assert.equal(mapScrollProgressToFocusIndex(0.8, 1), 0);
  assert.equal(resolveActiveFocusIndex(5, 1), 0);
});

test('reducedMotion removes all blur filters and stabilizes scale immediately', () => {
  const single = computeSingleArtifactRackFocus(0, {
    isMobile: false,
    isLightTheme: false,
    reducedMotion: true,
  });
  assert.equal(single.blurPx, 0);
  assert.equal(single.opacity, 1);
  assert.equal(single.scale, 1);

  const adj = computeDepthOfFieldPose(1, {
    isMobile: false,
    isLightTheme: false,
    reducedMotion: true,
  });
  assert.equal(adj.blurPx, 0);
});
