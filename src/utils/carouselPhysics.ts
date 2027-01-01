/**
 * Calibrated physical lens-ring drag, momentum friction, critically damped
 * magnetic detent snapping, and normalized 1-step wheel/trackpad physics
 * for the WebGL certificate carousel.
 */

export const CAROUSEL_PHYSICS = {
  /** Weighted tactile drag factor (0.55–0.65): deliberate camera-ring resistance. */
  dragSensitivity: 0.6,
  /** Base drag travel distance multiplier relative to active panel width. */
  dragUnitFactor: 0.85,
  /** Minimum pixel span for 1 slide unit on narrow mobile viewports. */
  minDragUnitPx: 200,
  /** Inertial friction retained per 60fps frame after release (0.88). */
  momentumFriction: 0.88,
  /** Maximum release speed in slides/sec so a swipe never rockets across all cards. */
  maxReleaseVelocity: 2.6,
  /** Responsive tracking rate while finger/pointer stays on screen. */
  dragFollowRate: 24.0,
  /** Physical spring parameters for silky ease-out card transitions (manual & auto). */
  springMass: 1,
  springStiffness: 140,
  springDamping: 22,
  /** Backward-compatible frequency derived from sqrt(stiffness / mass). */
  detentOmega: Math.sqrt(140),
  /** Lagging pendulum spring for bottom-edge follow-through (~300ms residual sway). */
  waveInertiaStiffness: 72,
  waveInertiaDamping: 10.2,
  /** Maximum subtle Z-axis velocity tilt in degrees (1.5 deg). */
  maxTiltDeg: 1.5,
  /** Multiplier converting continuous slide velocity into normalized shader wave input. */
  waveVelocityGain: 0.48,
  /** Minimum accumulated normalized wheel delta (px) to trigger one card step. */
  wheelStepThreshold: 48,
  /** Cooldown (ms) after each wheel step so trackpad inertia never skips multiple cards. */
  wheelStepCooldownMs: 520,
  /** Quiet pause (ms) that clears partial wheel delta before the next gesture. */
  wheelIdleResetMs: 180,
  /** Stale pointer move age (ms) after which release velocity decays cleanly to zero. */
  pointerStaleMs: 90,
  /** Momentum multiplier used to convert remaining clamped speed into detent prediction. */
  snapCoastFactor: 1.35,
  /** Hard cap on velocity-based detent prediction distance (slides). */
  maxCoastPredictSlides: 0.58,
  /** Subtle impulse velocity (slides/sec) injected on discrete wheel steps. */
  wheelStepImpulseVelocity: 1.35,
} as const;

export interface WheelAccumulatorState {
  accumulatedDelta: number;
  lastEventMs: number;
  cooldownUntilMs: number;
  lastStepDir: -1 | 0 | 1;
}

export function createWheelAccumulatorState(): WheelAccumulatorState {
  return {
    accumulatedDelta: 0,
    lastEventMs: 0,
    cooldownUntilMs: 0,
    lastStepDir: 0,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes weighted pointer/touch drag progress using tactile drag sensitivity.
 * Dragging left (dx < 0) advances progress forward (+).
 */
export function computeWeightedDragProgress(
  dragStartProgress: number,
  dxPx: number,
  panelWidthPx: number,
  sensitivity: number = CAROUSEL_PHYSICS.dragSensitivity
): number {
  const dragUnitPx = Math.max(
    CAROUSEL_PHYSICS.minDragUnitPx,
    panelWidthPx * CAROUSEL_PHYSICS.dragUnitFactor
  );
  return dragStartProgress - (dxPx * sensitivity) / dragUnitPx;
}

/**
 * Converts pointer horizontal velocity (px/ms) into clamped slide velocity (slides/sec),
 * decaying smoothly to zero if the user held still before lifting their finger.
 */
export function computeReleaseVelocitySlidesPerSec(params: {
  pointerVelocityXPxPerMs: number;
  smoothedSlideVelocity: number;
  panelWidthPx: number;
  msSinceLastMove: number;
  sensitivity?: number;
}): number {
  if (params.msSinceLastMove > CAROUSEL_PHYSICS.pointerStaleMs) {
    return 0;
  }

  const sensitivity = params.sensitivity ?? CAROUSEL_PHYSICS.dragSensitivity;
  const dragUnitPx = Math.max(
    CAROUSEL_PHYSICS.minDragUnitPx,
    params.panelWidthPx * CAROUSEL_PHYSICS.dragUnitFactor
  );
  // pointer px/ms -> slides/sec with tactile drag sensitivity & sign flip (left drag => +progress)
  const pointerSlidesPerSec = (-params.pointerVelocityXPxPerMs * 1000 * sensitivity) / dragUnitPx;
  const staleFade = clamp(
    1 - Math.max(0, params.msSinceLastMove - 28) / (CAROUSEL_PHYSICS.pointerStaleMs - 28),
    0,
    1
  );
  const blended =
    (pointerSlidesPerSec * 0.62 + params.smoothedSlideVelocity * 0.38) * staleFade;

  return clamp(
    blended,
    -CAROUSEL_PHYSICS.maxReleaseVelocity,
    CAROUSEL_PHYSICS.maxReleaseVelocity
  );
}

/**
 * Predicts the nearest magnetic detent target from remaining clamped velocity.
 * Enforces a hard 1-card cap per normal swipe so the carousel never shoots past all slides.
 */
export function predictMagneticSnapTarget(params: {
  currentProgress: number;
  dragStartIndex: number;
  releaseVelocitySlidesPerSec: number;
  frictionPerFrame?: number;
}): number {
  const friction = params.frictionPerFrame ?? CAROUSEL_PHYSICS.momentumFriction;
  const clampedVel = clamp(
    params.releaseVelocitySlidesPerSec,
    -CAROUSEL_PHYSICS.maxReleaseVelocity,
    CAROUSEL_PHYSICS.maxReleaseVelocity
  );
  const lambda = -Math.log(Math.max(0.01, Math.min(0.99, friction))) * 60;
  const coastDist = clamp(
    (clampedVel / lambda) * CAROUSEL_PHYSICS.snapCoastFactor,
    -CAROUSEL_PHYSICS.maxCoastPredictSlides,
    CAROUSEL_PHYSICS.maxCoastPredictSlides
  );
  const rawTarget = Math.round(params.currentProgress + coastDist);
  const currentNearest = Math.round(params.currentProgress);

  if (Math.abs(currentNearest - params.dragStartIndex) <= 1) {
    return clamp(rawTarget, params.dragStartIndex - 1, params.dragStartIndex + 1);
  }
  return clamp(rawTarget, currentNearest - 1, currentNearest + 1);
}

/**
 * Frame-rate-independent damped spring step (mass = 1, stiffness = 140, damping = 22)
 * integrated via substeps with a strict zero-overshoot guard for silky ease-out locking.
 */
export function stepCriticallyDampedDetent(
  current: number,
  target: number,
  velocity: number,
  dtSec: number,
  omegaOverride?: number
): { position: number; velocity: number; settled: boolean } {
  const dt = clamp(dtSec, 0.001, 0.05);
  const x0 = current - target;

  if (Math.abs(x0) < 0.0005 && Math.abs(velocity) < 0.005) {
    return { position: target, velocity: 0, settled: true };
  }

  const mass = CAROUSEL_PHYSICS.springMass;
  const stiffness = omegaOverride !== undefined ? omegaOverride * omegaOverride : CAROUSEL_PHYSICS.springStiffness;
  const damping = omegaOverride !== undefined ? 2 * omegaOverride : CAROUSEL_PHYSICS.springDamping;
  const effectiveOmega = Math.sqrt(stiffness / mass);

  // Softly bound extreme entry velocity toward target so the card glides in with zero rebound
  let vel = velocity;
  if (x0 !== 0 && Math.sign(vel) === -Math.sign(x0)) {
    const maxNoOvershootSpeed = Math.abs(x0) * effectiveOmega * 0.96;
    if (Math.abs(vel) > maxNoOvershootSpeed) {
      vel = Math.sign(vel) * maxNoOvershootSpeed;
    }
  }

  const substeps = 4;
  const subDt = dt / substeps;
  let pos = current;

  for (let s = 0; s < substeps; s += 1) {
    const force = (target - pos) * stiffness - vel * damping;
    const accel = force / mass;
    vel += accel * subDt;
    pos += vel * subDt;
  }

  const nextOffset = pos - target;

  // Hard zero-overshoot safety guard against sign flips across the detent center
  if (x0 !== 0 && Math.sign(nextOffset) !== 0 && Math.sign(nextOffset) !== Math.sign(x0)) {
    return { position: target, velocity: 0, settled: true };
  }

  const settled = Math.abs(nextOffset) < 0.0006 && Math.abs(vel) < 0.006;
  if (settled) {
    return { position: target, velocity: 0, settled: true };
  }

  return {
    position: pos,
    velocity: vel,
    settled: false,
  };
}

/**
 * Advances the decoupled bottom-edge wave inertia pendulum so the flexible paper hem
 * retains a gentle ~300ms follow-through sway after the top edge locks in place.
 */
export function stepWaveInertiaPendulum(
  waveInertia: number,
  waveInertiaVel: number,
  targetVelocity: number,
  dtSec: number
): { waveInertia: number; waveInertiaVel: number } {
  const dt = clamp(dtSec, 0.001, 0.05);
  const substeps = 2;
  const subDt = dt / substeps;
  let val = waveInertia;
  let vel = waveInertiaVel;

  for (let s = 0; s < substeps; s += 1) {
    const force =
      (targetVelocity - val) * CAROUSEL_PHYSICS.waveInertiaStiffness -
      vel * CAROUSEL_PHYSICS.waveInertiaDamping;
    vel += force * subDt;
    val += vel * subDt;
  }

  if (
    Math.abs(targetVelocity) < 0.0005 &&
    Math.abs(val) < 0.0008 &&
    Math.abs(vel) < 0.0025
  ) {
    return { waveInertia: 0, waveInertiaVel: 0 };
  }

  return { waveInertia: val, waveInertiaVel: vel };
}

/**
 * Computes subtle Z-axis tilt angle in radians (capped at ±1.5 deg) proportional
 * to normalized horizontal velocity. Matches hanging paper physics: dragging left
 * (negative shader velocity) leans the bottom slightly right (+Z rotation).
 */
export function computeVelocityTiltRad(velocityNorm: number): number {
  const clamped = clamp(velocityNorm, -1, 1);
  if (clamped === 0) return 0;
  const maxRad = (CAROUSEL_PHYSICS.maxTiltDeg * Math.PI) / 180;
  return -clamped * maxRad;
}

/**
 * Applies frame-rate-independent inertial friction (0.88 per 60fps frame).
 */
export function applyMomentumFriction(
  velocity: number,
  dtSec: number,
  frictionPerFrame: number = CAROUSEL_PHYSICS.momentumFriction
): number {
  const dt = clamp(dtSec, 0.001, 0.05);
  return velocity * Math.pow(frictionPerFrame, dt * 60);
}

/**
 * Normalizes WheelEvent delta across pixel/line/page modes and picks the dominant axis.
 */
export function normalizeWheelDeltaPx(
  deltaX: number,
  deltaY: number,
  deltaMode: number = 0
): number {
  const raw = Math.abs(deltaX) >= Math.abs(deltaY) ? deltaX : deltaY;
  const scale = deltaMode === 1 ? 32 : deltaMode === 2 ? 400 : 1;
  return clamp(raw * scale, -240, 240);
}

/**
 * Consumes normalized wheel/trackpad delta using threshold accumulation and cooldown
 * so each deliberate scroll moves strictly 1 card at a time.
 */
export function consumeWheelStep(
  state: WheelAccumulatorState,
  deltaPx: number,
  nowMs: number
): -1 | 0 | 1 {
  if (Math.abs(deltaPx) < 0.5) return 0;

  if (state.lastEventMs > 0 && nowMs - state.lastEventMs > CAROUSEL_PHYSICS.wheelIdleResetMs) {
    state.accumulatedDelta = 0;
  }
  state.lastEventMs = nowMs;

  const dir: -1 | 1 = deltaPx > 0 ? 1 : -1;

  // Ignore trailing inertia during cooldown unless user pauses and deliberately changes direction
  if (nowMs < state.cooldownUntilMs) {
    state.accumulatedDelta = 0;
    return 0;
  }

  // Flipping scroll direction clears stale opposing partial delta immediately
  if (state.accumulatedDelta !== 0 && Math.sign(state.accumulatedDelta) !== dir) {
    state.accumulatedDelta = 0;
  }

  state.accumulatedDelta += deltaPx;

  if (Math.abs(state.accumulatedDelta) >= CAROUSEL_PHYSICS.wheelStepThreshold) {
    state.accumulatedDelta = 0;
    state.cooldownUntilMs = nowMs + CAROUSEL_PHYSICS.wheelStepCooldownMs;
    state.lastStepDir = dir;
    return dir;
  }

  return 0;
}

/**
 * Converts continuous carousel slide velocity into normalized WebGL shader velocity
 * matching opposite flag-drag convention (dragging left => +slideVel => -shaderVel).
 */
export function computeWaveVelocityNorm(slideVelocity: number): number {
  return clamp(-slideVelocity * CAROUSEL_PHYSICS.waveVelocityGain, -1, 1);
}
