import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CAROUSEL_PHYSICS,
  applyMomentumFriction,
  computeReleaseVelocitySlidesPerSec,
  computeVelocityTiltRad,
  computeVerticalConveyorPose,
  computeWaveVelocityNorm,
  computeWeightedDragProgress,
  consumeWheelStep,
  createWheelAccumulatorState,
  getDesktopConveyorCardWidth,
  normalizeWheelDeltaPx,
  predictMagneticSnapTarget,
  stepCriticallyDampedDetent,
  stepWaveInertiaPendulum,
} from './carouselPhysics';

test('weighted drag sensitivity applies tactile resistance between 0.55 and 0.65', () => {
  assert.ok(CAROUSEL_PHYSICS.dragSensitivity >= 0.55 && CAROUSEL_PHYSICS.dragSensitivity <= 0.65);
  assert.equal(CAROUSEL_PHYSICS.momentumFriction, 0.88);
  assert.equal(CAROUSEL_PHYSICS.springMass, 1);
  assert.equal(CAROUSEL_PHYSICS.springStiffness, 140);
  assert.equal(CAROUSEL_PHYSICS.springDamping, 22);

  const unweighted = 100 / (600 * 0.85);
  const weightedLeft = computeWeightedDragProgress(0, -100, 600);
  const weightedRight = computeWeightedDragProgress(1, 100, 600);

  assert.ok(Math.abs(weightedLeft - unweighted * CAROUSEL_PHYSICS.dragSensitivity) < 1e-6);
  assert.ok(weightedLeft > 0 && weightedLeft < unweighted);
  assert.ok(weightedRight < 1 && weightedRight > 1 - unweighted);
});

test('release velocity clamps wild swipes and zeroes when finger pauses before lifting', () => {
  const fastLeft = computeReleaseVelocitySlidesPerSec({
    pointerVelocityXPxPerMs: -8,
    smoothedSlideVelocity: 9,
    panelWidthPx: 320,
    msSinceLastMove: 10,
  });
  assert.equal(fastLeft, CAROUSEL_PHYSICS.maxReleaseVelocity);

  const fastRight = computeReleaseVelocitySlidesPerSec({
    pointerVelocityXPxPerMs: 8,
    smoothedSlideVelocity: -9,
    panelWidthPx: 320,
    msSinceLastMove: 10,
  });
  assert.equal(fastRight, -CAROUSEL_PHYSICS.maxReleaseVelocity);

  const pausedRelease = computeReleaseVelocitySlidesPerSec({
    pointerVelocityXPxPerMs: -3,
    smoothedSlideVelocity: 2,
    panelWidthPx: 320,
    msSinceLastMove: 150,
  });
  assert.equal(pausedRelease, 0);
});

test('magnetic detent prediction advances gracefully by at most 1 card on a swipe', () => {
  // Small nudge with low speed stays on origin card
  assert.equal(
    predictMagneticSnapTarget({
      currentProgress: 0.08,
      dragStartIndex: 0,
      releaseVelocitySlidesPerSec: 0.6,
    }),
    0
  );

  // Firm flick left clears detent and advances strictly 1 card
  assert.equal(
    predictMagneticSnapTarget({
      currentProgress: 0.22,
      dragStartIndex: 0,
      releaseVelocitySlidesPerSec: 2.4,
    }),
    1
  );

  // Extreme flick velocity still caps cleanly to 1 card from origin
  assert.equal(
    predictMagneticSnapTarget({
      currentProgress: 0.45,
      dragStartIndex: 0,
      releaseVelocitySlidesPerSec: 20,
    }),
    1
  );

  // Reverse flick moves strictly -1 card
  assert.equal(
    predictMagneticSnapTarget({
      currentProgress: 1.78,
      dragStartIndex: 2,
      releaseVelocitySlidesPerSec: -2.4,
    }),
    1
  );
});

test('critically damped magnetic detent settles smoothly with zero overshoot bounce', () => {
  let pos = 0.2;
  let vel = 2.6;
  const target = 1;
  let settled = false;

  for (let i = 0; i < 180; i += 1) {
    const next = stepCriticallyDampedDetent(pos, target, vel, 1 / 60);
    assert.ok(next.position <= target + 1e-6, `Overshot target at frame ${i}: ${next.position}`);
    assert.ok(next.position >= pos - 1e-6, `Reversed direction at frame ${i}: ${next.position}`);
    pos = next.position;
    vel = next.velocity;
    if (next.settled) {
      settled = true;
      break;
    }
  }

  assert.equal(settled, true);
  assert.equal(pos, target);
  assert.equal(vel, 0);
});

test('momentum friction applies frame-rate-independent 0.88 retention per 60fps frame', () => {
  const oneFrame = applyMomentumFriction(10, 1 / 60);
  const twoHalfFrames = applyMomentumFriction(applyMomentumFriction(10, 1 / 120), 1 / 120);
  assert.ok(Math.abs(oneFrame - 8.8) < 1e-6);
  assert.ok(Math.abs(twoHalfFrames - oneFrame) < 1e-6);
});

test('wheel normalization & accumulator advance strictly 1 card per scroll gesture with cooldown', () => {
  assert.equal(normalizeWheelDeltaPx(0, 3, 1), 96);
  assert.equal(normalizeWheelDeltaPx(-80, 12, 0), -80);

  const state = createWheelAccumulatorState();
  // Small initial deltas accumulate until threshold
  assert.equal(consumeWheelStep(state, 20, 100), 0);
  assert.equal(consumeWheelStep(state, 20, 120), 0);
  assert.equal(consumeWheelStep(state, 15, 140), 1);

  // Rapid trailing trackpad inertia during cooldown is ignored
  assert.equal(consumeWheelStep(state, 120, 180), 0);
  assert.equal(consumeWheelStep(state, 120, 300), 0);
  assert.equal(consumeWheelStep(state, 120, 650), 0);

  // After cooldown expires, a fresh deliberate scroll steps strictly 1 card
  assert.equal(consumeWheelStep(state, -60, 700), -1);
  assert.equal(consumeWheelStep(state, -100, 740), 0);

  // Idle reset clears stale partial accumulation
  assert.equal(consumeWheelStep(state, 35, 1400), 0);
  assert.equal(consumeWheelStep(state, 25, 1700), 0);
  assert.equal(consumeWheelStep(state, 25, 1720), 1);
});

test('wave velocity norm preserves opposite swipe lag direction and clamps cleanly', () => {
  assert.ok(computeWaveVelocityNorm(1.5) < 0); // dragging left => +slideVel => negative shader vel => hem lags right
  assert.ok(computeWaveVelocityNorm(-1.5) > 0); // dragging right => -slideVel => positive shader vel => hem lags left
  assert.equal(computeWaveVelocityNorm(10), -1);
  assert.equal(computeWaveVelocityNorm(-10), 1);
});

test('wave inertia pendulum retains gentle follow-through sway after card stops and decays cleanly', () => {
  let state = { waveInertia: -0.8, waveInertiaVel: -0.2 };
  // After 10 frames (~166ms) with targetVelocity=0, residual sway is still alive
  for (let i = 0; i < 10; i += 1) {
    state = stepWaveInertiaPendulum(state.waveInertia, state.waveInertiaVel, 0, 1 / 60);
  }
  assert.ok(Math.abs(state.waveInertia) > 0.05);

  // After ~1.5s total decay, waveInertia settles cleanly back to 0
  for (let i = 0; i < 90; i += 1) {
    state = stepWaveInertiaPendulum(state.waveInertia, state.waveInertiaVel, 0, 1 / 60);
  }
  assert.equal(state.waveInertia, 0);
  assert.equal(state.waveInertiaVel, 0);
});

test('velocity tilt stays strictly within ±1.5 degrees and matches hanging lag direction', () => {
  const maxRad = (1.5 * Math.PI) / 180;
  assert.ok(Math.abs(computeVelocityTiltRad(-1) - maxRad) < 1e-6);
  assert.ok(Math.abs(computeVelocityTiltRad(1) + maxRad) < 1e-6);
  assert.equal(computeVelocityTiltRad(0), 0);
  assert.ok(Math.abs(computeVelocityTiltRad(-99)) <= maxRad + 1e-9);
});

test('desktop vertical conveyor sizing keeps upper and lower peeking cards visible inside 100vh', () => {
  const w1440 = getDesktopConveyorCardWidth(1440, 900);
  const h1440 = w1440 / (1414 / 1000);
  assert.ok(w1440 >= 420 && w1440 <= 560);
  assert.ok(h1440 <= 900 * 0.43);

  const w1024 = getDesktopConveyorCardWidth(1024, 720);
  assert.ok(w1024 >= 340 && w1024 <= 460);
  assert.equal(w1024 % 2, 0);
});

test('vertical 3D conveyor flows bottom-to-top with symmetric receding tilts and fades smoothly before wrap', () => {
  const cardH = 360;
  const center = computeVerticalConveyorPose(0, cardH, 4);
  assert.equal(center.yPx, 0);
  assert.equal(center.rotateXRad, 0);
  assert.equal(center.rotateZRad, 0);
  assert.equal(center.scale, 1);
  assert.equal(center.opacity, 1);

  const above = computeVerticalConveyorPose(-1, cardH, 4);
  const below = computeVerticalConveyorPose(1, cardH, 4);
  assert.ok(above.yPx < 0 && below.yPx > 0);
  assert.ok(Math.abs(above.yPx + below.yPx) < 1e-6);
  // Upper card tilts top away (+rotateX); lower card tilts bottom away (-rotateX)
  assert.ok(above.rotateXRad > 0 && below.rotateXRad < 0);
  assert.ok(above.opacity > 0.75 && below.opacity > 0.75);
  assert.ok(above.zIndex < center.zIndex && below.zIndex < center.zIndex);

  const far = computeVerticalConveyorPose(1.9, cardH, 4);
  assert.equal(far.opacity, 0);
});
