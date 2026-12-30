import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStickyRunwayProgress,
  evaluateLeadershipScrollStory,
  resolveScrollStoryPhase,
} from './leadershipScrollStory';

test('computeStickyRunwayProgress maps section rect cleanly into clamped [0, 1]', () => {
  assert.equal(computeStickyRunwayProgress(300, 1800, 900), 0);
  assert.equal(computeStickyRunwayProgress(0, 1800, 900), 0);
  assert.equal(computeStickyRunwayProgress(-450, 1800, 900), 0.5);
  assert.equal(computeStickyRunwayProgress(-900, 1800, 900), 1);
  assert.equal(computeStickyRunwayProgress(-1400, 1800, 900), 1);
  // Zero/negative travel never produces NaN
  assert.equal(computeStickyRunwayProgress(-20, 800, 900), 1);
  // With leadInPx, progress responds immediately as section enters viewport above y=0
  assert.equal(computeStickyRunwayProgress(500, 1800, 900, 500), 0);
  assert.ok(computeStickyRunwayProgress(250, 1800, 900, 500) > 0);
  assert.equal(computeStickyRunwayProgress(-900, 1800, 900, 500), 1);
});

test('resolveScrollStoryPhase advances strictly entering -> settling -> focused -> releasing', () => {
  assert.equal(resolveScrollStoryPhase(0), 'entering');
  assert.equal(resolveScrollStoryPhase(0.25), 'entering');
  assert.equal(resolveScrollStoryPhase(0.3), 'settling');
  assert.equal(resolveScrollStoryPhase(0.6), 'focused');
  assert.equal(resolveScrollStoryPhase(0.75), 'focused');
  assert.equal(resolveScrollStoryPhase(0.85), 'releasing');
  assert.equal(resolveScrollStoryPhase(1), 'releasing');
});

test('evaluateLeadershipScrollStory smoothly reveals artifact and staggers editorial info into stable focus', () => {
  const start = evaluateLeadershipScrollStory(0, { isMobile: false });
  const mid = evaluateLeadershipScrollStory(0.4, { isMobile: false });
  const focused = evaluateLeadershipScrollStory(0.68, { isMobile: false });
  const end = evaluateLeadershipScrollStory(1, { isMobile: false });

  // Hero visible at start and softly receded later
  assert.equal(start.hero.opacity, 1);
  assert.equal(start.cueOpacity, 1);
  assert.ok(focused.hero.opacity < start.hero.opacity);
  assert.equal(focused.cueOpacity, 0);

  // Artifact starts gently scaled down & offset, reaches exact crisp flat state when focused
  assert.ok(start.artifact.opacity > 0 && start.artifact.opacity < 1);
  assert.ok(start.artifact.translateYPx > 0);
  assert.ok(start.artifact.scale < 1);

  assert.equal(focused.artifact.opacity, 1);
  assert.equal(focused.artifact.translateYPx, 0);
  assert.equal(focused.artifact.scale, 1);
  assert.equal(focused.haloOpacity, 1);

  // Staggered editorial info order: title leads issuer leads metadata leads action
  assert.ok(mid.title.opacity > mid.issuer.opacity);
  assert.ok(mid.issuer.opacity > mid.metadata.opacity);
  assert.ok(mid.metadata.opacity > mid.action.opacity);

  // At focused reading state, all info layers are fully legible and settled flat
  assert.equal(focused.title.opacity, 1);
  assert.equal(focused.title.translateYPx, 0);
  assert.equal(focused.issuer.opacity, 1);
  assert.equal(focused.metadata.opacity, 1);
  assert.equal(focused.action.opacity, 1);

  // Graceful release keeps content subtly visible instead of abruptly vanishing
  assert.ok(end.artifact.opacity > 0.7 && end.artifact.opacity < 1);
  assert.ok(end.artifact.translateYPx < 0);
  assert.equal(end.hairlineScaleX, 1);
});

test('mobile choreography uses gentler travel distances than desktop', () => {
  const desktopStart = evaluateLeadershipScrollStory(0, { isMobile: false });
  const mobileStart = evaluateLeadershipScrollStory(0, { isMobile: true });
  assert.ok(mobileStart.artifact.translateYPx < desktopStart.artifact.translateYPx);
  assert.ok(mobileStart.artifact.scale > desktopStart.artifact.scale);
});

test('reducedMotion returns fully focused, motionless state immediately', () => {
  const frame = evaluateLeadershipScrollStory(0, { isMobile: false, reducedMotion: true });
  assert.equal(frame.phase, 'focused');
  assert.equal(frame.artifact.opacity, 1);
  assert.equal(frame.artifact.translateYPx, 0);
  assert.equal(frame.artifact.scale, 1);
  assert.equal(frame.title.opacity, 1);
  assert.equal(frame.issuer.opacity, 1);
  assert.equal(frame.metadata.opacity, 1);
  assert.equal(frame.action.opacity, 1);
  assert.equal(frame.cueOpacity, 0);
});
