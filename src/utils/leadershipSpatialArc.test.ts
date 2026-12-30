import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifySpatialFocusState,
  computeArcPointerTilt,
  computeSpatialArcPose,
  getSpatialArcConfig,
  resolveNearestArcIndex,
  stepArcMomentum,
} from './leadershipSpatialArc';

test('getSpatialArcConfig enforces near-frontal shallow perspective across desktop, tablet, and mobile', () => {
  const desktop = getSpatialArcConfig(1440, 880);
  assert.equal(desktop.isMobile, false);
  assert.ok(desktop.perspectivePx >= 1500 && desktop.perspectivePx <= 1800);
  assert.ok(desktop.maxGlobalRotateXDeg <= 5);
  assert.ok(desktop.maxPanelRotateYDeg <= 5);
  assert.ok(desktop.maxDepthPx <= 30);

  const tablet = getSpatialArcConfig(768, 680);
  assert.ok(tablet.perspectivePx >= 1500 && tablet.perspectivePx <= 1900);
  assert.ok(tablet.maxGlobalRotateXDeg <= desktop.maxGlobalRotateXDeg);
  assert.ok(tablet.maxPanelRotateYDeg <= 5);

  const mobile = getSpatialArcConfig(390, 342);
  assert.equal(mobile.isMobile, true);
  assert.ok(mobile.perspectivePx >= 2000);
  assert.equal(mobile.maxGlobalRotateXDeg, 0);
  assert.equal(mobile.maxGlobalRotateYDeg, 0);
  assert.ok(mobile.maxPanelRotateYDeg < desktop.maxPanelRotateYDeg);
  assert.ok(mobile.maxDepthPx < desktop.maxDepthPx);
});

test('CENTER panel is strictly frontal with zero yaw, zero Z recession, zero Y offset, and full scale/opacity', () => {
  const cfg = getSpatialArcConfig(1440, 840);
  const center = computeSpatialArcPose(0, cfg);
  assert.equal(center.focusState, 'center');
  assert.equal(center.xPx, 0);
  assert.equal(center.yPx, 0);
  assert.equal(center.zPx, 0);
  assert.equal(center.rotateYDeg, 0);
  assert.equal(center.scale, 1);
  assert.equal(center.opacity, 1);
});

test('ADJACENT and DISTANT panels follow a shallow horizontal arc without dome distortion', () => {
  const cfg = getSpatialArcConfig(1440, 840);
  const left = computeSpatialArcPose(-1, cfg);
  const right = computeSpatialArcPose(1, cfg);
  const farRight = computeSpatialArcPose(2.5, cfg);

  assert.equal(left.focusState, 'adjacent');
  assert.equal(right.focusState, 'adjacent');
  assert.equal(farRight.focusState, 'distant');

  // Strict zero vertical curvature
  assert.equal(left.yPx, 0);
  assert.equal(right.yPx, 0);
  assert.equal(farRight.yPx, 0);

  // Subtle inward symmetry (left rotates +Y toward viewer, right rotates -Y toward viewer)
  assert.ok(left.rotateYDeg > 0 && left.rotateYDeg <= 5);
  assert.ok(right.rotateYDeg < 0 && right.rotateYDeg >= -5);
  assert.equal(left.rotateYDeg, -right.rotateYDeg);
  assert.equal(left.zPx, right.zPx);
  assert.ok(right.zPx < 0 && right.zPx >= -30);

  // Distant panels stay strictly clamped within 5 deg yaw and 30 px Z recession
  assert.ok(Math.abs(farRight.rotateYDeg) <= 5);
  assert.ok(farRight.zPx < right.zPx && farRight.zPx >= -30);
  assert.ok(farRight.opacity < right.opacity && right.opacity < 1);
  assert.ok(farRight.scale < right.scale && right.scale < 1);
  assert.ok(farRight.zIndex < right.zIndex);
});

test('classifySpatialFocusState accurately distinguishes center, adjacent, and distant', () => {
  assert.equal(classifySpatialFocusState(0), 'center');
  assert.equal(classifySpatialFocusState(0.25), 'center');
  assert.equal(classifySpatialFocusState(-0.9), 'adjacent');
  assert.equal(classifySpatialFocusState(1.2), 'adjacent');
  assert.equal(classifySpatialFocusState(1.8), 'distant');
  assert.equal(classifySpatialFocusState(-3), 'distant');
});

test('computeArcPointerTilt stays restrained on desktop and returns strictly zero on mobile or reduced motion', () => {
  const desktop = getSpatialArcConfig(1440, 840);
  const mobile = getSpatialArcConfig(390, 340);

  const corner = computeArcPointerTilt(1, -1, desktop, false);
  assert.ok(corner.rotateXDeg > 0 && corner.rotateXDeg <= 3.5);
  assert.ok(corner.rotateYDeg > 0 && corner.rotateYDeg <= 3.0);

  assert.deepEqual(computeArcPointerTilt(1, 1, desktop, true), {
    rotateXDeg: 0,
    rotateYDeg: 0,
  });
  assert.deepEqual(computeArcPointerTilt(1, 1, mobile, false), {
    rotateXDeg: 0,
    rotateYDeg: 0,
  });
});

test('stepArcMomentum applies controlled friction, clamps velocity, and stops at boundaries', () => {
  const cfg = getSpatialArcConfig(1440, 840);

  // Single-item archive remains locked at index 0
  assert.deepEqual(stepArcMomentum(0, 5, 1, 0.016, cfg), {
    position: 0,
    velocity: 0,
    settled: true,
  });

  // Huge velocity gets clamped safely and decelerates
  const step1 = stepArcMomentum(1, 99, 4, 0.016, cfg);
  assert.ok(step1.position > 1 && step1.position < 4);
  assert.ok(step1.velocity < cfg.maxVelocityIdxPerSec);

  // Boundary stops velocity cleanly
  const edge = stepArcMomentum(3, 2, 4, 0.05, cfg);
  assert.equal(edge.position, 3);
  assert.equal(edge.velocity, 0);
  assert.equal(edge.settled, true);

  assert.equal(resolveNearestArcIndex(1.4, 4), 1);
  assert.equal(resolveNearestArcIndex(1.6, 4), 2);
  assert.equal(resolveNearestArcIndex(-2, 4), 0);
  assert.equal(resolveNearestArcIndex(9, 4), 3);
});
