import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMBIENT_BASE_TRIM_GAIN,
  AMBIENT_BED_TRIM_GAIN,
  AMBIENT_MIX_MULTIPLIER,
  GLOBAL_SONIC_PROFILE,
  INTERACTION_BASE_TRIM_GAIN,
  INTERACTION_PRESENCE_MULTIPLIER,
  INTERACTION_SFX_TRIM_GAIN,
  NAVIGATION_CLICK_DEDUP_MS,
  ROUTE_SONIC_PROFILES,
  clamp01,
  computeCarouselPanFromDirection,
  computeMonochromeFocus,
  computePanFromPointer,
  computeScrollModulation,
  computeZoomPitchScale,
  createIdleSnapshot,
  decayValue,
  isCooldownElapsed,
  normalizeScrollVelocity,
  resolvePortfolioRoute,
  shouldPlayRouteFallbackClick,
  type PortfolioRoute,
} from './types';

test('resolvePortfolioRoute maps all portfolio routes and unknown paths safely', () => {
  assert.equal(resolvePortfolioRoute('/'), 'home');
  assert.equal(resolvePortfolioRoute('/leadership'), 'leadership');
  assert.equal(resolvePortfolioRoute('/leadership/'), 'leadership');
  assert.equal(resolvePortfolioRoute('/engineering'), 'engineering');
  assert.equal(resolvePortfolioRoute('/innovation'), 'innovation');
  assert.equal(resolvePortfolioRoute('/philosophy'), 'philosophy');
  assert.equal(resolvePortfolioRoute('/PHILOSOPHY'), 'philosophy');
  assert.equal(resolvePortfolioRoute('/unknown-path'), 'home');
});

test('all routes share the EXACT same unified global sonic profile with zero divergence', () => {
  const routes: PortfolioRoute[] = [
    'home',
    'leadership',
    'engineering',
    'innovation',
    'philosophy',
  ];
  for (const route of routes) {
    assert.equal(ROUTE_SONIC_PROFILES[route], GLOBAL_SONIC_PROFILE);
  }
  assert.ok(GLOBAL_SONIC_PROFILE.foundationFreqs.every((hz) => hz >= 146 && hz < 400));
  assert.ok(GLOBAL_SONIC_PROFILE.padFilterHz >= 650 && GLOBAL_SONIC_PROFILE.padFilterHz < GLOBAL_SONIC_PROFILE.padFilterMaxHz);
  assert.ok(GLOBAL_SONIC_PROFILE.padFilterQ <= 0.9);
  assert.ok(GLOBAL_SONIC_PROFILE.textureFilterHz >= 1400);
});

test('navigation fallback click deduplicates clicked route transitions and handles Back/Forward', () => {
  // Menu link clicked at t=1000ms, route finishes navigating at t=1710ms -> NO duplicate sound
  assert.equal(shouldPlayRouteFallbackClick(1000, 1710, NAVIGATION_CLICK_DEDUP_MS), false);
  // Instant link clicked at t=1000ms, route navigates at t=1015ms -> NO duplicate sound
  assert.equal(shouldPlayRouteFallbackClick(1000, 1015, NAVIGATION_CLICK_DEDUP_MS), false);
  // Browser Back/Forward pressed long after any click -> plays shared click accent once
  assert.equal(shouldPlayRouteFallbackClick(1000, 5000, NAVIGATION_CLICK_DEDUP_MS), true);
  // First navigation with no prior click -> plays shared click accent once
  assert.equal(shouldPlayRouteFallbackClick(0, 500, NAVIGATION_CLICK_DEDUP_MS), true);
});

test('ambient bed stays untouched while interaction SFX bus gains +1.8 dB independently', () => {
  // Ambient background music remains unchanged at 0.783 (-10% vs prior 0.87)
  assert.equal(AMBIENT_BASE_TRIM_GAIN, 0.87);
  assert.equal(AMBIENT_MIX_MULTIPLIER, 0.9);
  assert.equal(AMBIENT_BED_TRIM_GAIN, 0.783);
  const ambientRelDb = 20 * Math.log10(AMBIENT_BED_TRIM_GAIN / AMBIENT_BASE_TRIM_GAIN);
  assert.ok(ambientRelDb <= -0.8 && ambientRelDb >= -1.0);

  // User interaction SFX boosted by +1.8 dB relative to prior 1.08 level (within +1.5 to +2.0 dB)
  assert.equal(INTERACTION_BASE_TRIM_GAIN, 1.08);
  assert.equal(INTERACTION_PRESENCE_MULTIPLIER, 1.23);
  assert.equal(INTERACTION_SFX_TRIM_GAIN, 1.3284);
  const interactionBoostDb = 20 * Math.log10(INTERACTION_SFX_TRIM_GAIN / INTERACTION_BASE_TRIM_GAIN);
  assert.ok(interactionBoostDb >= 1.5 && interactionBoostDb <= 2.0);

  // Safe non-clipping peak headroom against MASTER_GAIN_ACTIVE (0.14)
  const peakDetentWithMaster = 0.16 * 1.15 * INTERACTION_SFX_TRIM_GAIN * 0.14;
  assert.ok(peakDetentWithMaster < 0.05);
});

test('computeScrollModulation smoothly brightens timbre with motion', () => {
  const idleMod = computeScrollModulation(GLOBAL_SONIC_PROFILE, createIdleSnapshot());
  const activeMod = computeScrollModulation(GLOBAL_SONIC_PROFILE, {
    scrollProgress: 0.75,
    scrollVelocity: 0.85,
    dragVelocity: 0,
    pointerX: 0.2,
    pointerY: -0.5,
    activity: 0.85,
  });

  assert.ok(activeMod.padFilterHz > idleMod.padFilterHz);
  assert.ok(activeMod.padFilterHz <= GLOBAL_SONIC_PROFILE.padFilterMaxHz + 0.01);
  assert.ok(activeMod.textureFilterHz > idleMod.textureFilterHz);
  assert.ok(activeMod.reverbSend >= 0.2 && activeMod.reverbSend <= 0.72);
});

test('computeMonochromeFocus preserves full color at center and pure monochrome at ±1', () => {
  const center = computeMonochromeFocus(0);
  const mid = computeMonochromeFocus(0.45);
  const adjacent = computeMonochromeFocus(1);
  assert.equal(center.focus, 1);
  assert.equal(center.grayscale, 0);
  assert.equal(center.brightness, 1);
  assert.ok(mid.focus > 0.1 && mid.focus < 0.9);
  assert.equal(adjacent.focus, 0);
  assert.equal(adjacent.grayscale, 1);
});

test('computePanFromPointer clamps cleanly to restrained stereo range', () => {
  assert.equal(computePanFromPointer(0, 0.6), 0);
  assert.ok(Math.abs(computePanFromPointer(5, 1)) <= 0.45);
  assert.ok(Math.abs(computePanFromPointer(-5, 1)) <= 0.45);
});

test('clamp01, normalizeScrollVelocity, decayValue, and cooldown behave deterministically', () => {
  assert.equal(clamp01(-1), 0);
  assert.equal(clamp01(2), 1);
  assert.equal(clamp01(Number.NaN), 0);

  assert.equal(normalizeScrollVelocity(0), 0);
  assert.equal(normalizeScrollVelocity(1200, 2400), 0.5);
  assert.equal(normalizeScrollVelocity(9000, 2400), 1);

  assert.equal(decayValue(1, 0.3, 0.3), 0.5);
  assert.equal(decayValue(0.001, 0.5, 0.2), 0);

  assert.equal(isCooldownElapsed(0, 100, 250), true);
  assert.equal(isCooldownElapsed(100, 250, 200), false);
  assert.equal(isCooldownElapsed(100, 350, 200), true);
});

test('computeZoomPitchScale and computeCarouselPanFromDirection stay smooth and clamped', () => {
  assert.equal(computeZoomPitchScale(1), 1);
  assert.ok(computeZoomPitchScale(2) > computeZoomPitchScale(1));
  assert.equal(computeZoomPitchScale(5), computeZoomPitchScale(3));
  assert.equal(computeZoomPitchScale(0.2), 1);

  assert.equal(computeCarouselPanFromDirection(1), 0.2);
  assert.equal(computeCarouselPanFromDirection(-1), -0.2);
  assert.equal(computeCarouselPanFromDirection(0), 0);
  assert.equal(computeCarouselPanFromDirection(Number.NaN), 0);
});
