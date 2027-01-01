import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AMBIENT_BASE_TRIM_GAIN,
  AMBIENT_BED_TRIM_GAIN,
  AMBIENT_MIX_MULTIPLIER,
  DRUMLESS_CANON_ASSET_URL,
  DRUMLESS_CANON_CROSSFADE_SEC,
  GLOBAL_SONIC_PROFILE,
  INTERACTION_BASE_TRIM_GAIN,
  INTERACTION_PRESENCE_MULTIPLIER,
  INTERACTION_SFX_TRIM_GAIN,
  MENU_CLICK_BODY_GAIN,
  MENU_CLICK_REFERENCE_PEAK,
  NAVIGATION_CLICK_DEDUP_MS,
  ROTARY_DETENT_SPEC,
  ROUTE_SONIC_PROFILES,
  clamp01,
  computeAmbientSceneModifiers,
  computeAtmosphericTrackMix,
  computeCarouselPanFromDirection,
  computeMonochromeFocus,
  computePanFromPointer,
  computeScrollModulation,
  computeSeamlessLoopWindow,
  computeZoomPitchScale,
  createDefaultAmbientSceneState,
  createIdleSnapshot,
  decayValue,
  isCooldownElapsed,
  normalizeScrollVelocity,
  resolvePortfolioRoute,
  shouldPlayRouteFallbackClick,
  type PortfolioRoute,
} from './types';
import {
  CANON_BAR_SEC,
  CANON_BEAT_SEC,
  CANON_CHORD_BARS,
  CANON_CHORD_COUNT,
  CANON_TOTAL_BARS,
  getCanonBarScore,
} from './canonComposition';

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

test('ambient bed stays controlled while interaction SFX bus keeps a strong presence lead', () => {
  // Ambient background music remains unchanged at 0.783 (-10% vs prior 0.87)
  assert.equal(AMBIENT_BASE_TRIM_GAIN, 0.87);
  assert.equal(AMBIENT_MIX_MULTIPLIER, 0.9);
  assert.equal(AMBIENT_BED_TRIM_GAIN, 0.783);
  const ambientRelDb = 20 * Math.log10(AMBIENT_BED_TRIM_GAIN / AMBIENT_BASE_TRIM_GAIN);
  assert.ok(ambientRelDb <= -0.8 && ambientRelDb >= -1.0);

  // User interaction SFX boosted by +3.05 dB relative to prior 1.08 level so it leads clearly
  assert.equal(INTERACTION_BASE_TRIM_GAIN, 1.08);
  assert.equal(INTERACTION_PRESENCE_MULTIPLIER, 1.42);
  assert.equal(INTERACTION_SFX_TRIM_GAIN, 1.5336);
  const interactionBoostDb = 20 * Math.log10(INTERACTION_SFX_TRIM_GAIN / INTERACTION_BASE_TRIM_GAIN);
  assert.ok(interactionBoostDb >= 2.8 && interactionBoostDb <= 3.3);

  // Safe non-clipping peak headroom against MASTER_GAIN_ACTIVE (0.42)
  const peakDetentWithMaster = 0.16 * 1.15 * INTERACTION_SFX_TRIM_GAIN * 0.42;
  assert.ok(peakDetentWithMaster < 0.14);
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

test('computeAmbientSceneModifiers ducks smoothly behind overlays and blooms on theme/transition', () => {
  const baseDark = computeAmbientSceneModifiers(createDefaultAmbientSceneState());
  const lightMode = computeAmbientSceneModifiers({
    ...createDefaultAmbientSceneState(),
    theme: 'light',
  });
  const menuOpen = computeAmbientSceneModifiers({
    ...createDefaultAmbientSceneState(),
    menuOpen: true,
  });
  const viewerOpen = computeAmbientSceneModifiers({
    ...createDefaultAmbientSceneState(),
    route: 'leadership',
    viewerOpen: true,
  });
  const transitioning = computeAmbientSceneModifiers({
    ...createDefaultAmbientSceneState(),
    transitioning: true,
  });
  const philosophy = computeAmbientSceneModifiers({
    ...createDefaultAmbientSceneState(),
    route: 'philosophy',
  });

  // Light mode brightens filter & air while easing sub weight
  assert.ok(lightMode.filterCutoffScale > baseDark.filterCutoffScale);
  assert.ok(lightMode.subPresence < baseDark.subPresence);

  // Frosted-glass ducking on MENU and FLIP viewer lowers cutoff & gain cleanly
  assert.ok(menuOpen.filterCutoffScale < baseDark.filterCutoffScale);
  assert.ok(menuOpen.gainScale < baseDark.gainScale);
  assert.ok(viewerOpen.filterCutoffScale < baseDark.filterCutoffScale);
  assert.ok(viewerOpen.gainScale < baseDark.gainScale);

  // Radial transition blooms filter, air texture, and reverb
  assert.ok(transitioning.filterCutoffScale > baseDark.filterCutoffScale);
  assert.ok(transitioning.texturePresence > baseDark.texturePresence);
  assert.ok(transitioning.reverbBoost > baseDark.reverbBoost);

  // Philosophy deepens sub warmth and architectural reverb
  assert.ok(philosophy.subPresence > baseDark.subPresence);
  assert.ok(philosophy.reverbBoost > baseDark.reverbBoost);
});

test('canonComposition defines authentic 8-bar Canon in D harmony with safe frequencies', () => {
  assert.equal(CANON_CHORD_BARS.length, CANON_CHORD_COUNT);
  assert.equal(CANON_TOTAL_BARS, 32);
  assert.ok(CANON_BEAT_SEC > 1.0 && CANON_BAR_SEC > 4.0);

  // Iconic Canon bass progression starts on D, drops to A->B, rises F#->G, returns D->G->A
  const symbols = CANON_CHORD_BARS.map((c) => c.symbol);
  assert.deepEqual(symbols, [
    'Dmaj9',
    'Aadd9',
    'Bm9',
    'F#m7',
    'Gmaj9',
    'Dadd9',
    'Gmaj9',
    'Aadd9',
  ]);

  for (const chord of CANON_CHORD_BARS) {
    assert.ok(chord.bassHz >= 50 && chord.bassHz <= 120);
    assert.ok(Math.abs(chord.bassOctaveHz - chord.bassHz * 2) < 0.2);
    assert.ok(chord.padFreqs.every((hz) => hz >= 130 && hz <= 400));
    assert.ok(chord.arpFreqs.every((hz) => hz >= 180 && hz <= 700));
  }
});

test('getCanonBarScore evolves across 4 movements and wraps seamlessly with iconic lead', () => {
  const m0 = getCanonBarScore(0);
  const m1 = getCanonBarScore(8);
  const m2 = getCanonBarScore(16);
  const m3 = getCanonBarScore(24);
  const wrap = getCanonBarScore(32);

  assert.equal(m0.movementId, 'horizon');
  assert.equal(m1.movementId, 'signal');
  assert.equal(m2.movementId, 'architecture');
  assert.equal(m3.movementId, 'stillness');
  assert.equal(wrap.barNumber, 0);
  assert.equal(wrap.movementId, 'horizon');

  // Movement 1 plays Pachelbel's iconic F#5 -> E5 -> D5 descending lead
  assert.ok(m1.leadEvents[0].freqHz > 730 && m1.leadEvents[0].freqHz < 750);
  assert.ok(getCanonBarScore(9).leadEvents[0].freqHz < m1.leadEvents[0].freqHz);
  assert.ok(getCanonBarScore(10).leadEvents[0].freqHz < getCanonBarScore(9).leadEvents[0].freqHz);

  // Movement 2 climax has fuller arpeggio density and higher filter lift than Horizon
  assert.ok(m2.arpEvents.length > m0.arpEvents.length);
  assert.ok(m2.filterLift > m0.filterLift);

  // Safety guard for negative / NaN bar input
  assert.equal(getCanonBarScore(-3).barNumber, 0);
  assert.equal(getCanonBarScore(Number.NaN).barNumber, 0);
});

test('drumless Canon loop window crossfades seamlessly into harmonic reentry point', () => {
  assert.equal(DRUMLESS_CANON_ASSET_URL, '/assets/audio/canon-ambient-infinite.mp3');
  // Pass 1 plays full opening intro from 0s -> triggers overlap at 149.0s -> re-enters at 21.0s
  const firstPass = computeSeamlessLoopWindow(156.238, 0);
  assert.equal(firstPass.fadeSec, DRUMLESS_CANON_CROSSFADE_SEC);
  assert.equal(firstPass.triggerOffsetSec, 149.0);
  assert.equal(firstPass.loopStartSec, 21.0);
  assert.ok(firstPass.triggerOffsetSec + firstPass.fadeSec < 156.238);

  // Pass 2+ runs exact 40-bar (128.0s) chord-locked loop from 21.0s -> 149.0s infinitely
  const loopPass = computeSeamlessLoopWindow(156.238, firstPass.loopStartSec);
  assert.equal(loopPass.triggerOffsetSec, 128.0);
  assert.equal(loopPass.loopStartSec, 21.0);
  assert.ok(firstPass.loopStartSec + loopPass.triggerOffsetSec + loopPass.fadeSec < 156.238);

  const shortWin = computeSeamlessLoopWindow(8);
  assert.ok(shortWin.triggerOffsetSec >= 2 && shortWin.fadeSec > 0 && shortWin.loopStartSec === 0);
});

test('computeAtmosphericTrackMix scales atmosphere with live music energy and ducks behind overlays', () => {
  const idleMod = computeScrollModulation(GLOBAL_SONIC_PROFILE, createIdleSnapshot());
  const quiet = computeAtmosphericTrackMix(createDefaultAmbientSceneState(), idleMod, 0.1);
  const swell = computeAtmosphericTrackMix(createDefaultAmbientSceneState(), idleMod, 0.9);
  const light = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), theme: 'light' },
    idleMod,
    0.4
  );
  const dark = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), theme: 'dark' },
    idleMod,
    0.4
  );
  const menuOpen = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), menuOpen: true },
    idleMod,
    0.5
  );
  const transitioning = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), transitioning: true },
    idleMod,
    0.5
  );

  // Atmospheric halo, shimmer, and reverb follow live track dynamics organically
  assert.ok(swell.haloBaseGain > quiet.haloBaseGain);
  assert.ok(swell.shimmerGain > quiet.shimmerGain);
  assert.ok(swell.spaceReverbBoost > quiet.spaceReverbBoost);
  assert.ok(swell.trackLowpassHz > quiet.trackLowpassHz);

  // LIGHT opens crystalline top-end; DARK deepens halo space
  assert.ok(light.trackLowpassHz > dark.trackLowpassHz);
  assert.ok(light.shimmerGain > dark.shimmerGain);
  assert.ok(dark.haloBaseGain > light.haloBaseGain);

  // MENU ducks cleanly behind frosted glass
  assert.ok(menuOpen.trackGain < dark.trackGain);
  assert.ok(menuOpen.trackLowpassHz < dark.trackLowpassHz);

  // Radial page transition opens shimmer and reverb bloom
  assert.ok(transitioning.trackWetSend > dark.trackWetSend);
  assert.ok(transitioning.spaceReverbBoost > dark.spaceReverbBoost);

  // User interaction activity smoothly widens halo, mid-atmosphere & hall reverb
  const idleUser = computeAtmosphericTrackMix(createDefaultAmbientSceneState(), idleMod, 0.35, 0);
  const activeUser = computeAtmosphericTrackMix(createDefaultAmbientSceneState(), idleMod, 0.35, 0.85);
  assert.ok(activeUser.haloBaseGain > idleUser.haloBaseGain);
  assert.ok(activeUser.shimmerGain > idleUser.shimmerGain);
  assert.ok(activeUser.trackWetSend > idleUser.trackWetSend);
  assert.ok(activeUser.spaceReverbBoost > idleUser.spaceReverbBoost);
  assert.ok(activeUser.trackGain < 0.6);

  // Two-stage radial wipe breath: 'covering' tucks warmly, 'revealing' blooms open
  const covering = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), transitioning: true, transitionStage: 'covering' },
    idleMod,
    0.35,
    0.1
  );
  const revealing = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), transitioning: true, transitionStage: 'revealing' },
    idleMod,
    0.35,
    0.1
  );
  assert.ok(covering.trackLowpassHz < idleUser.trackLowpassHz);
  assert.ok(covering.trackGain < idleUser.trackGain);
  assert.ok(covering.spaceReverbBoost > idleUser.spaceReverbBoost);
  assert.ok(revealing.trackLowpassHz > covering.trackLowpassHz);
  assert.ok(revealing.shimmerGain > covering.shimmerGain);

  // Subpages (leadership, engineering, innovation, philosophy) are smoothly atmosphere-dominant vs Home
  const home = computeAtmosphericTrackMix(
    { ...createDefaultAmbientSceneState(), route: 'home' },
    idleMod,
    0.35,
    0.1
  );
  for (const route of ['leadership', 'engineering', 'innovation', 'philosophy'] as const) {
    const sub = computeAtmosphericTrackMix(
      { ...createDefaultAmbientSceneState(), route },
      idleMod,
      0.35,
      0.1
    );
    assert.ok(sub.trackGain < home.trackGain * 0.65, `${route} trackGain should recede beneath atmosphere`);
    assert.ok(sub.trackLowpassHz < home.trackLowpassHz, `${route} trackLowpassHz should soften`);
    assert.ok(sub.haloBaseGain > home.haloBaseGain * 1.25, `${route} halo should dominate`);
    assert.ok(sub.shimmerGain > home.shimmerGain * 1.2, `${route} mid-atmosphere should dominate`);
    assert.ok(sub.trackWetSend > home.trackWetSend, `${route} track should blend deeper into room`);
    assert.ok(sub.spaceReverbBoost > home.spaceReverbBoost, `${route} should bloom warmer reverb`);
  }

  // Rhythmic beatPulse visibly lifts atmosphere, filter, and room reverb without clipping
  const calmBeat = computeAtmosphericTrackMix(createDefaultAmbientSceneState(), idleMod, 0.4, 0.1, 0);
  const peakBeat = computeAtmosphericTrackMix(createDefaultAmbientSceneState(), idleMod, 0.4, 0.1, 0.85);
  assert.ok(peakBeat.haloBaseGain > calmBeat.haloBaseGain);
  assert.ok(peakBeat.shimmerGain > calmBeat.shimmerGain);
  assert.ok(peakBeat.trackLowpassHz > calmBeat.trackLowpassHz);
  assert.ok(peakBeat.trackWetSend > calmBeat.trackWetSend);
  assert.ok(peakBeat.spaceReverbBoost > calmBeat.spaceReverbBoost);
  assert.ok(peakBeat.haloBaseGain <= 0.21 && peakBeat.shimmerGain <= 0.16);
});

test('ROTARY_DETENT_SPEC matches two-stage Soft Air Whoosh + Crisp Mechanical Detent spec at exact 1:1 menu button loudness', () => {
  // Cooldown >= 85ms
  assert.ok(ROTARY_DETENT_SPEC.cooldownMs >= 85);

  // Stage 1 — Soft Air Whoosh (95ms noise, bandpass Q=1.8, sweep 450 -> 1350 (55ms) -> 700 (95ms), fade-in 20ms)
  assert.equal(ROTARY_DETENT_SPEC.whooshDurationSec, 0.095);
  assert.equal(ROTARY_DETENT_SPEC.whooshBandpassQ, 1.8);
  assert.equal(ROTARY_DETENT_SPEC.whooshStartHz, 450);
  assert.equal(ROTARY_DETENT_SPEC.whooshPeakHz, 1350);
  assert.equal(ROTARY_DETENT_SPEC.whooshPeakFreqTimeSec, 0.055);
  assert.equal(ROTARY_DETENT_SPEC.whooshEndHz, 700);
  assert.equal(ROTARY_DETENT_SPEC.whooshFadeInSec, 0.02);
  assert.ok(ROTARY_DETENT_SPEC.whooshStopSec > ROTARY_DETENT_SPEC.whooshDurationSec);
  // Balanced whoosh stays below detent peak so it feels tactile and never overpowers the click
  assert.ok(ROTARY_DETENT_SPEC.whooshPeakRatioOfMaster > 0.5 && ROTARY_DETENT_SPEC.whooshPeakRatioOfMaster <= 1.0);

  // Stage 2 — Crisp Mechanical Detent (starts t=55ms, triangle D6 1174.66 -> D4 293.66 in 22ms, lowpass 2400 Hz, 2ms/28ms)
  assert.equal(ROTARY_DETENT_SPEC.detentDelaySec, 0.055);
  assert.equal(ROTARY_DETENT_SPEC.detentStartHz, 1174.66);
  assert.equal(ROTARY_DETENT_SPEC.detentEndHz, 293.66);
  assert.equal(ROTARY_DETENT_SPEC.detentPitchRampSec, 0.022);
  assert.equal(ROTARY_DETENT_SPEC.detentLowpassHz, 2400);
  assert.equal(ROTARY_DETENT_SPEC.detentAttackSec, 0.002);
  assert.equal(ROTARY_DETENT_SPEC.detentDecaySec, 0.028);
  assert.ok(ROTARY_DETENT_SPEC.detentStopSec > ROTARY_DETENT_SPEC.detentDecaySec);

  // Exact 1:1 volume parity with the existing menu button press (both pre-bus and at dryBus)
  assert.equal(ROTARY_DETENT_SPEC.volumeRatioToMenuClick, 1.0);
  assert.equal(ROTARY_DETENT_SPEC.detentInternalPeak, MENU_CLICK_BODY_GAIN);
  assert.equal(ROTARY_DETENT_SPEC.masterGain, MENU_CLICK_REFERENCE_PEAK);
  assert.equal(
    Number((ROTARY_DETENT_SPEC.detentInternalPeak * INTERACTION_SFX_TRIM_GAIN).toFixed(4)),
    MENU_CLICK_REFERENCE_PEAK
  );
  // Clean single swipe stays below safety compressor threshold (-12 dB = 0.251 linear)
  const compressorThresholdLinear = Math.pow(10, ROTARY_DETENT_SPEC.compressorThresholdDb / 20);
  assert.ok(ROTARY_DETENT_SPEC.detentInternalPeak < compressorThresholdLinear);
  // Safe peak headroom after engine.dryBus (0.92) * MASTER_GAIN_ACTIVE (0.42)
  assert.ok(ROTARY_DETENT_SPEC.masterGain * 0.92 * 0.42 < 0.14);
});

