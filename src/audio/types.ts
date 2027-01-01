/**
 * Pure types, single unified global ambient profile, and deterministic
 * interaction/visual mapping math for the Jamaludin Darmansah portfolio.
 *
 * All routes share the EXACT same continuous background music foundation and
 * interaction harmonic palette — zero route-specific presets, pitch changes,
 * filter overrides, or special /innovation audio effects.
 */

export type PortfolioRoute =
  | 'home'
  | 'leadership'
  | 'engineering'
  | 'innovation'
  | 'philosophy';

export interface RouteSonicProfile {
  id: PortfolioRoute;
  label: string;
  /** Layer A warm airy foundation frequencies (Hz) — identical on all routes */
  foundationFreqs: readonly [number, number, number, number];
  /** Layer B spacious ethereal upper harmonic tones (Hz) — identical on all routes */
  atmosphereFreqs: readonly [number, number, number];
  /** Layer D consonant harmonic scale (Hz) — identical on all routes */
  accentScaleHz: readonly number[];
  /** Resting lowpass cutoff for Layer A pad (Hz) */
  padFilterHz: number;
  /** Maximum lowpass cutoff when actively scrolling/dragging (Hz) */
  padFilterMaxHz: number;
  /** Smooth non-resonant filter Q */
  padFilterQ: number;
  /** Layer A gain weight */
  foundationLevel: number;
  /** Layer B gain weight */
  atmosphereLevel: number;
  /** Layer C subtle airy filtered texture gain weight */
  textureLevel: number;
  /** Layer C bandpass center frequency (Hz) */
  textureFilterHz: number;
  /** Layer C subtle breathing rate (Hz) */
  texturePulseHz: number;
  /** Layer C subtle modulation depth (0..1) */
  texturePulseDepth: number;
  /** Slow LFO breathing rate multiplier */
  lfoRateMultiplier: number;
  /** Reverb wet send mix (0..1) */
  reverbSend: number;
  /** Stereo delay send mix (0..1) */
  delaySend: number;
  /** Fixed stereo delay base time (seconds) — never warped on navigation */
  delayTimeSec: number;
  /** Stereo delay cross-feedback (0..0.6) */
  delayFeedback: number;
  /** Stereo drift width (0..1) */
  stereoWidth: number;
  /** Generative sparse Layer D accent interval window (seconds) */
  generativeIntervalMinSec: number;
  generativeIntervalMaxSec: number;
}

export interface InteractionSnapshot {
  scrollProgress: number;
  scrollVelocity: number;
  dragVelocity: number;
  pointerX: number;
  pointerY: number;
  activity: number;
}

export interface ScrollModulation {
  padFilterHz: number;
  atmosphereGainScale: number;
  textureGainScale: number;
  textureFilterHz: number;
  reverbSend: number;
  delaySend: number;
}

export interface MonochromeFocusState {
  focus: number;
  grayscale: number;
  brightness: number;
}

/**
 * Dedicated continuous background ambient bed gain controls (independent of
 * master gain and interaction SFX):
 * - AMBIENT_BASE_TRIM_GAIN preserves the previous -1.2 dB comfort trim (0.87).
 * - AMBIENT_MIX_MULTIPLIER reduces continuous background music by 10% (-0.92 dB)
 *   relative to that previous level without cumulative compounding.
 */
export const AMBIENT_BASE_TRIM_GAIN = 0.87;
export const AMBIENT_MIX_MULTIPLIER = 0.9;
export const AMBIENT_BED_TRIM_GAIN = Number(
  (AMBIENT_BASE_TRIM_GAIN * AMBIENT_MIX_MULTIPLIER).toFixed(4)
);

/**
 * Dedicated independent gain controls for user interaction sound effects
 * (hover, click, MENU/CLOSE, navigation, toggles, certificate transition click).
 * - INTERACTION_BASE_TRIM_GAIN preserves the previous 1.08 interaction level.
 * - INTERACTION_PRESENCE_MULTIPLIER boosts interaction presence by +3.05 dB
 *   so tactile cues always sit unmistakably ahead of the richer ambient bed.
 */
export const INTERACTION_BASE_TRIM_GAIN = 1.08;
export const INTERACTION_PRESENCE_MULTIPLIER = 1.42;
export const INTERACTION_SFX_TRIM_GAIN = Number(
  (INTERACTION_BASE_TRIM_GAIN * INTERACTION_PRESENCE_MULTIPLIER).toFixed(4)
);

/**
 * Window used to suppress duplicate navigation click sounds when a user clicks
 * a navigation link (e.g., menu overlay closes over ~710ms before route mounts).
 */
export const NAVIGATION_CLICK_DEDUP_MS = 1200;

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function clampRange(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function resolvePortfolioRoute(pathname: string): PortfolioRoute {
  const normalized = pathname.trim().toLowerCase().replace(/\/+$/, '') || '/';
  if (normalized === '/leadership') return 'leadership';
  if (normalized === '/engineering') return 'engineering';
  if (normalized === '/innovation') return 'innovation';
  if (normalized === '/philosophy') return 'philosophy';
  return 'home';
}

/**
 * One unified warm, airy, futuristic ambient profile shared verbatim by every
 * route (/, /leadership, /engineering, /innovation, /philosophy).
 */
export const GLOBAL_SONIC_PROFILE: RouteSonicProfile = {
  id: 'home',
  label: 'Unified Warm Futuristic Ambient',
  foundationFreqs: [146.83, 196.0, 246.94, 293.66], // D3, G3, B3, D4
  atmosphereFreqs: [369.99, 440.0, 587.33], // F#4, A4, D5
  accentScaleHz: [293.66, 329.63, 369.99, 392.0, 440.0, 493.88, 587.33],
  padFilterHz: 780,
  padFilterMaxHz: 1750,
  padFilterQ: 0.72,
  foundationLevel: 0.62,
  atmosphereLevel: 0.3,
  textureLevel: 0.056,
  textureFilterHz: 1650,
  texturePulseHz: 0.12,
  texturePulseDepth: 0.12,
  lfoRateMultiplier: 0.85,
  reverbSend: 0.42,
  delaySend: 0.24,
  delayTimeSec: 0.26,
  delayFeedback: 0.24,
  stereoWidth: 0.58,
  generativeIntervalMinSec: 6.5,
  generativeIntervalMaxSec: 12.5,
};

/**
 * Every route key intentionally references the exact same GLOBAL_SONIC_PROFILE
 * so no page can ever diverge in pitch, texture, filter, delay, or mood.
 */
export const ROUTE_SONIC_PROFILES: Record<PortfolioRoute, RouteSonicProfile> = {
  home: GLOBAL_SONIC_PROFILE,
  leadership: GLOBAL_SONIC_PROFILE,
  engineering: GLOBAL_SONIC_PROFILE,
  innovation: GLOBAL_SONIC_PROFILE,
  philosophy: GLOBAL_SONIC_PROFILE,
};

export function createIdleSnapshot(): InteractionSnapshot {
  return {
    scrollProgress: 0,
    scrollVelocity: 0,
    dragVelocity: 0,
    pointerX: 0,
    pointerY: 0,
    activity: 0,
  };
}

/**
 * Returns true when a route change should trigger the shared click accent
 * (e.g. browser Back/Forward with no recent click), and false when a recent
 * navigation click already played it so navigation never double-triggers.
 */
export function shouldPlayRouteFallbackClick(
  lastClickAtMs: number,
  nowMs: number,
  dedupWindowMs = NAVIGATION_CLICK_DEDUP_MS
): boolean {
  if (!Number.isFinite(nowMs)) return false;
  if (lastClickAtMs <= 0) return true;
  return nowMs - lastClickAtMs >= dedupWindowMs;
}

export function computeScrollModulation(
  profile: RouteSonicProfile,
  snapshot: InteractionSnapshot
): ScrollModulation {
  const scrollPos = clamp01(snapshot.scrollProgress);
  const motion = clamp01(Math.max(snapshot.scrollVelocity, snapshot.dragVelocity));
  const curvedMotion = Math.pow(motion, 0.8);
  const verticalLift = (clampRange(snapshot.pointerY, -1, 1) * -0.5 + 0.5) * 0.14;
  const energy = clamp01(curvedMotion * 0.72 + scrollPos * 0.28 + verticalLift * 0.45);

  const padFilterHz =
    profile.padFilterHz +
    (profile.padFilterMaxHz - profile.padFilterHz) *
      clamp01(curvedMotion * 0.7 + scrollPos * 0.26 + verticalLift * 0.28);

  const atmosphereGainScale = 0.94 + scrollPos * 0.2 + curvedMotion * 0.16;
  const textureGainScale = 0.9 + curvedMotion * 0.34 + scrollPos * 0.1;
  const textureFilterHz = profile.textureFilterHz * (0.94 + energy * 0.32);

  const reverbSend = clampRange(
    profile.reverbSend + scrollPos * 0.1 - curvedMotion * 0.03,
    0.2,
    0.72
  );
  const delaySend = clampRange(profile.delaySend + curvedMotion * 0.08, 0.14, 0.46);

  return {
    padFilterHz,
    atmosphereGainScale,
    textureGainScale,
    textureFilterHz,
    reverbSend,
    delaySend,
  };
}

export function computeMonochromeFocus(circularOffset: number): MonochromeFocusState {
  const absD = Number.isFinite(circularOffset) ? Math.abs(circularOffset) : 1;
  const t = clamp01((absD - 0.04) / 0.86);
  const smooth = 1 - t * t * (3 - 2 * t);
  const focus = clamp01(Math.pow(smooth, 1.35));
  const grayscale = clamp01(1 - focus);
  const brightness = 0.84 + focus * 0.16;

  return {
    focus,
    grayscale,
    brightness,
  };
}

export function computePanFromPointer(pointerXNorm: number, widthFactor: number): number {
  const safeX = clampRange(pointerXNorm, -1, 1);
  const safeWidth = clamp01(widthFactor);
  return safeX * 0.45 * safeWidth;
}

export function normalizeScrollVelocity(pxPerSecond: number, referenceMax = 2400): number {
  if (!Number.isFinite(pxPerSecond) || referenceMax <= 0) return 0;
  return clamp01(Math.abs(pxPerSecond) / referenceMax);
}

export function decayValue(current: number, dtSec: number, halfLifeSec: number): number {
  if (!Number.isFinite(current) || current <= 0) return 0;
  if (!Number.isFinite(dtSec) || dtSec <= 0 || halfLifeSec <= 0) return current;
  const next = current * Math.pow(0.5, dtSec / halfLifeSec);
  return next < 0.002 ? 0 : next;
}

export function isCooldownElapsed(lastTimestampMs: number, nowMs: number, cooldownMs: number): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(cooldownMs)) return false;
  if (lastTimestampMs <= 0) return true;
  return nowMs - lastTimestampMs >= cooldownMs;
}

export type HoverVariant = 'default' | 'nav' | 'media';

/**
 * Maps an optical viewer zoom factor (1x..3x) into a gentle musical pitch ratio
 * so zooming feels like turning a calibrated camera lens ring.
 */
export function computeZoomPitchScale(zoomLevel: number): number {
  const safe = clampRange(zoomLevel, 1, 3);
  return 1 + (safe - 1) * 0.14;
}

/**
 * Subtle restrained stereo pan derived from carousel step direction so moving
 * right leans slightly right and moving left leans slightly left.
 */
export function computeCarouselPanFromDirection(direction: number): number {
  if (!Number.isFinite(direction) || direction === 0) return 0;
  return direction > 0 ? 0.2 : -0.2;
}

/**
 * Internal pre-bus body gain of the existing menu button open click
 * (playTactileDetent body 0.145 * lvl 0.96). Routed through interactionDryGain
 * (INTERACTION_SFX_TRIM_GAIN = 1.5336) for an exact 1:1 dryBus peak of 0.2135.
 */
export const MENU_CLICK_BODY_GAIN = Number((0.145 * 0.96).toFixed(4));
export const MENU_CLICK_REFERENCE_PEAK = Number(
  (MENU_CLICK_BODY_GAIN * INTERACTION_SFX_TRIM_GAIN).toFixed(4)
);

/**
 * Two-stage Web Audio specification for the certificate carousel:
 *  - Stage 1: Soft Air Whoosh (95ms warm pink noise, bandpass Q=1.8, 450->1350->700 Hz)
 *  - Stage 2: Crisp Mechanical Detent (starts at 55ms, triangle D6 1174.66 Hz -> D4 293.66 Hz
 *    in 22ms through a 2400 Hz lowpass, 2ms attack / 28ms exp decay)
 * Calibrated strictly 1:1 (100%) with the existing menu button press peak and
 * routed through the shared interactionDryGain bus so overall UI interaction
 * loudness stays balanced and consistent.
 */
export const ROTARY_DETENT_SPEC = {
  /** Minimum cooldown between consecutive swipes (ms) to prevent stacking on fast flicks */
  cooldownMs: 85,
  /** Target carousel detent peak relative to menu button click (exact 1:1 = 100%) */
  volumeRatioToMenuClick: 1.0,
  /** Internal detent peak before interactionDryGain (matches menu body 0.1392) */
  detentInternalPeak: Number((MENU_CLICK_BODY_GAIN * 1.0).toFixed(4)),
  /** Stage 1 — Soft Air Whoosh (card glide texture) */
  whooshDurationSec: 0.095,
  whooshStopSec: 0.1,
  whooshBandpassQ: 1.8,
  whooshStartHz: 450,
  whooshPeakHz: 1350,
  whooshPeakFreqTimeSec: 0.055,
  whooshEndHz: 700,
  whooshFadeInSec: 0.02,
  /** Gentle sustain ratio at 55ms before final exhale to 0.0001 at 95ms */
  whooshMidGainRatio: 0.65,
  /** Pre-bandpass pink-noise ratio (after Q=1.8 bandpass sits near menu air sweep ~0.06–0.08 at dryBus) */
  whooshPeakRatioOfMaster: 0.92,
  /** Stage 2 — Crisp Mechanical Detent (harmonic D6 -> D4 lock click starting at 55ms) */
  detentDelaySec: 0.055,
  detentStartHz: 1174.66, // D6 (harmonic with Canon in D)
  detentEndHz: 293.66, // D4
  detentPitchRampSec: 0.022,
  detentLowpassHz: 2400,
  detentLowpassQ: 0.707,
  detentAttackSec: 0.002,
  detentDecaySec: 0.028,
  detentStopSec: 0.032,
  /** Shared envelope floor for exponential ramps */
  gainFloor: 0.0001,
  /** Light pre-bus safety compressor (clean single swipes stay 100% uncompressed 1:1 with menu) */
  compressorThresholdDb: -12,
  compressorKneeDb: 14,
  compressorRatio: 3,
  compressorAttackSec: 0.002,
  compressorReleaseSec: 0.08,
  /** Effective detent peak entering engine.dryBus (= 0.2135, identical to menu open click peak) */
  masterGain: MENU_CLICK_REFERENCE_PEAK,
} as const;

export type AmbientTransitionStage = 'idle' | 'covering' | 'revealing';

export interface AmbientSceneState {
  route: PortfolioRoute;
  theme: 'dark' | 'light';
  menuOpen: boolean;
  viewerOpen: boolean;
  transitioning: boolean;
  transitionStage?: AmbientTransitionStage;
}

export interface AmbientSceneModifiers {
  /** Multiplier applied to the pad's dynamic lowpass cutoff */
  filterCutoffScale: number;
  /** Overall ambient bed ducking multiplier (frosted-glass overlay depth) */
  gainScale: number;
  /** Sub-architectural foundation weight (warmer in dark / philosophy) */
  subPresence: number;
  /** Ethereal glass upper harmonic weight (airier in light / innovation) */
  atmospherePresence: number;
  /** Atmospheric air texture weight (opens during transitions & motion) */
  texturePresence: number;
  /** Additive reverb send offset clamped safely inside the engine */
  reverbBoost: number;
  /** Smooth Web Audio setTargetAtTime constant (seconds) */
  timeConstSec: number;
}

export function createDefaultAmbientSceneState(): AmbientSceneState {
  return {
    route: 'home',
    theme: 'dark',
    menuOpen: false,
    viewerOpen: false,
    transitioning: false,
    transitionStage: 'idle',
  };
}

/**
 * Pure acoustic layering model that keeps every route inside the EXACT same
 * GLOBAL_SONIC_PROFILE harmonic universe while smoothly morphing depth, air,
 * and frosted-glass ducking to match the live visual state of the website.
 */
export function computeAmbientSceneModifiers(
  scene: AmbientSceneState
): AmbientSceneModifiers {
  let filterCutoffScale = 1;
  let gainScale = 1;
  let subPresence = 0.92;
  let atmospherePresence = 0.95;
  let texturePresence = 0.9;
  let reverbBoost = 0;
  let timeConstSec = 0.55;

  // Subtle architectural room character per route (same key, zero jarring jumps)
  switch (scene.route) {
    case 'philosophy':
      // Deepest contemplative cathedral space for long-form 3D reading
      filterCutoffScale *= 0.92;
      subPresence *= 1.16;
      atmospherePresence *= 1.08;
      texturePresence *= 1.12;
      reverbBoost += 0.1;
      break;
    case 'leadership':
      // Focused gallery stillness with poised warm low-mids
      filterCutoffScale *= 0.96;
      subPresence *= 1.04;
      atmospherePresence *= 0.92;
      reverbBoost += 0.04;
      break;
    case 'engineering':
      // Crisp, clean precision balance
      filterCutoffScale *= 1.06;
      subPresence *= 0.96;
      atmospherePresence *= 1.04;
      texturePresence *= 0.96;
      break;
    case 'innovation':
      // Wide, forward-looking airy openness
      filterCutoffScale *= 1.12;
      atmospherePresence *= 1.18;
      texturePresence *= 1.15;
      reverbBoost += 0.07;
      break;
    case 'home':
    default:
      break;
  }

  // Optical theme polarity: LIGHT opens airy daylight sheen, DARK deepens OLED warmth
  if (scene.theme === 'light') {
    filterCutoffScale *= 1.18;
    subPresence *= 0.84;
    atmospherePresence *= 1.14;
    texturePresence *= 1.08;
  } else {
    filterCutoffScale *= 0.95;
    subPresence *= 1.08;
  }

  // Radial page transition bloom (inspired by reference spatial immersion)
  if (scene.transitioning) {
    filterCutoffScale *= 1.32;
    texturePresence *= 1.48;
    atmospherePresence *= 1.18;
    reverbBoost += 0.12;
    timeConstSec = 0.28;
  }

  // Frosted-glass acoustic ducking when MENU overlay or fullscreen FLIP viewer is open
  if (scene.menuOpen) {
    filterCutoffScale *= 0.52;
    gainScale *= 0.66;
    atmospherePresence *= 0.72;
    texturePresence *= 0.78;
    timeConstSec = 0.34;
  } else if (scene.viewerOpen) {
    filterCutoffScale *= 0.62;
    gainScale *= 0.72;
    atmospherePresence *= 0.76;
    timeConstSec = 0.32;
  }

  return {
    filterCutoffScale: clampRange(filterCutoffScale, 0.38, 1.55),
    gainScale: clampRange(gainScale, 0.45, 1.15),
    subPresence: clampRange(subPresence, 0.55, 1.35),
    atmospherePresence: clampRange(atmospherePresence, 0.55, 1.35),
    texturePresence: clampRange(texturePresence, 0.5, 1.65),
    reverbBoost: clampRange(reverbBoost, 0, 0.24),
    timeConstSec: clampRange(timeConstSec, 0.18, 1.2),
  };
}

/**
 * Audited, endless chord-locked Canon in D edition mastered directly from
 * `Canon_In_D_Ambient_735048be.mp3` with NO baked fade-out at the tail:
 * 156.24s, 44.1 kHz stereo 160 kbps, I -19.5 LUFS, peak -5.1 dBFS, LRA 2.7 LU.
 * First pass plays the full atmospheric intro from 0:00, then loops infinitely
 * from 149.00s -> 21.00s (128.00s = 40 exact bars, 97.3% chord match, 6.40s
 * equal-power overlap) so there is zero ending, fade-out, or restart seam.
 */
export const DRUMLESS_CANON_ASSET_URL = '/assets/audio/canon-ambient-infinite.mp3';
export const DRUMLESS_CANON_LOOP_START_SEC = 21.0;
export const DRUMLESS_CANON_LOOP_END_SEC = 149.0;
export const DRUMLESS_CANON_CROSSFADE_SEC = 6.4;

export interface SeamlessLoopWindow {
  /** Offset in seconds from the current pass start where the next overlapping pass begins */
  triggerOffsetSec: number;
  /** Equal-power overlap crossfade duration in seconds */
  fadeSec: number;
  /** Buffer timestamp (seconds) where every subsequent seamless loop pass re-enters */
  loopStartSec: number;
}

export interface AtmosphericTrackMix {
  /** Main drumless track level before sceneDuckGain & AMBIENT_BED_TRIM_GAIN */
  trackGain: number;
  /** Warm lowpass cutoff keeping background smooth and free of sharp high tones */
  trackLowpassHz: number;
  /** Reverb + stereo delay send weight blending track into architectural space */
  trackWetSend: number;
  /** Gentle steady harmonic depth halo gain */
  haloBaseGain: number;
  /** Subtle warm mid-atmosphere gain (no high electronic shimmer) */
  shimmerGain: number;
  /** Reverb send boost driven softly by scene & transitions */
  spaceReverbBoost: number;
}

export function computeSeamlessLoopWindow(
  durationSec: number,
  startOffsetSec = 0
): SeamlessLoopWindow {
  if (!Number.isFinite(durationSec) || durationSec <= 12) {
    return { triggerOffsetSec: Math.max(2, durationSec - 1.5), fadeSec: 1.4, loopStartSec: 0 };
  }
  const safeStart = clampRange(startOffsetSec, 0, Math.max(0, durationSec - 12));
  const fadeSec = clampRange(DRUMLESS_CANON_CROSSFADE_SEC, 2.5, Math.min(7.5, durationSec * 0.15));

  // Use the audited harmonic-locked 40-bar reentry window (149.0s -> 21.0s) when
  // the decoded buffer matches the infinite master asset length.
  if (durationSec >= DRUMLESS_CANON_LOOP_END_SEC + fadeSec - 0.1) {
    const triggerOffsetSec = Math.max(fadeSec + 0.5, DRUMLESS_CANON_LOOP_END_SEC - safeStart);
    return {
      triggerOffsetSec,
      fadeSec,
      loopStartSec: DRUMLESS_CANON_LOOP_START_SEC,
    };
  }

  const remaining = durationSec - safeStart;
  const triggerOffsetSec = Math.max(fadeSec + 0.5, remaining - fadeSec - 0.35);
  return { triggerOffsetSec, fadeSec, loopStartSec: 0 };
}

/**
 * Computes calm, rhythm-reactive background levels so interaction SFX always
 * stays #1 in presence while the warm atmospheric space genuinely breathes and
 * pulses with the track's energy and reff rhythm instead of sitting flat.
 */
export function computeAtmosphericTrackMix(
  scene: AmbientSceneState,
  scrollMod: ScrollModulation,
  musicEnergy: number,
  interactionActivity = 0,
  beatPulse = 0
): AtmosphericTrackMix {
  const energy = clamp01(musicEnergy);
  const activity = clamp01(interactionActivity);
  const pulse = clamp01(beatPulse);
  const scrollLift = clamp01(
    (scrollMod.padFilterHz - GLOBAL_SONIC_PROFILE.padFilterHz) /
      Math.max(1, GLOBAL_SONIC_PROFILE.padFilterMaxHz - GLOBAL_SONIC_PROFILE.padFilterHz)
  );
  // Combined smooth motion factor from scrolling, WebGL flag drag, hover & click
  const interact = clamp01(scrollLift * 0.65 + activity * 0.55);

  // Balanced background track leaves clear headroom for #1 interaction SFX while
  // letting the structured reff & spatial atmosphere feel rich even on phone/laptop speakers
  let trackGain = 0.44 + energy * 0.065 + interact * 0.025;
  let trackLowpassHz = 2450 + interact * 480 + energy * 680 + pulse * 520;
  let trackWetSend = 0.46 + interact * 0.14 + energy * 0.09 + pulse * 0.1;
  let haloBaseGain = 0.08 + interact * 0.025 + energy * 0.042 + pulse * 0.048;
  let shimmerGain = 0.052 + interact * 0.022 + energy * 0.038 + pulse * 0.036;
  let spaceReverbBoost = 0.08 + interact * 0.08 + energy * 0.07 + pulse * 0.075;

  switch (scene.route) {
    case 'philosophy':
      // Deepest contemplative cathedral atmosphere; Canon recedes gently into reverb
      trackGain *= 0.44;
      trackLowpassHz *= 0.72;
      trackWetSend += 0.26;
      haloBaseGain *= 1.54;
      shimmerGain *= 1.34;
      spaceReverbBoost += 0.14;
      break;
    case 'leadership':
      // Poised, warm atmospheric gallery with distant Canon harmonic echo
      trackGain *= 0.5;
      trackLowpassHz *= 0.78;
      trackWetSend += 0.22;
      haloBaseGain *= 1.42;
      shimmerGain *= 1.28;
      spaceReverbBoost += 0.1;
      break;
    case 'engineering':
      // Crisp spacious architectural atmosphere with subtle recessed Canon pulse
      trackGain *= 0.52;
      trackLowpassHz *= 0.86;
      trackWetSend += 0.2;
      haloBaseGain *= 1.34;
      shimmerGain *= 1.38;
      spaceReverbBoost += 0.09;
      break;
    case 'innovation':
      // Expansive, wide forward-looking futuristic atmosphere
      trackGain *= 0.48;
      trackLowpassHz *= 0.84;
      trackWetSend += 0.24;
      haloBaseGain *= 1.36;
      shimmerGain *= 1.48;
      spaceReverbBoost += 0.12;
      break;
    case 'home':
    default:
      break;
  }

  // Optical theme polarity: gentle airy lift in LIGHT, deeper velvet halo in DARK
  if (scene.theme === 'light') {
    trackLowpassHz *= 1.1;
    haloBaseGain *= 0.92;
    shimmerGain *= 1.12;
  } else {
    trackLowpassHz *= 0.94;
    haloBaseGain *= 1.08;
  }

  // Cinematic two-stage radial page wipe breath:
  // 'covering' tucks smoothly like stepping into a quiet portal airlock,
  // 'revealing' blooms warmly wide into the destination gallery room.
  const stage: AmbientTransitionStage =
    scene.transitionStage ?? (scene.transitioning ? 'revealing' : 'idle');
  if (stage === 'covering') {
    trackGain *= 0.82;
    trackLowpassHz *= 0.68;
    trackWetSend += 0.14;
    haloBaseGain *= 1.1;
    shimmerGain *= 0.9;
    spaceReverbBoost += 0.11;
  } else if (stage === 'revealing') {
    trackLowpassHz *= 1.14;
    trackWetSend += 0.12;
    haloBaseGain *= 1.14;
    shimmerGain *= 1.24;
    spaceReverbBoost += 0.09;
  }

  // Frosted-glass ducking behind MENU overlay & fullscreen FLIP viewer
  if (scene.menuOpen) {
    trackGain *= 0.72;
    trackLowpassHz *= 0.54;
    haloBaseGain *= 0.78;
    shimmerGain *= 0.68;
  } else if (scene.viewerOpen) {
    trackGain *= 0.78;
    trackLowpassHz *= 0.62;
    haloBaseGain *= 0.82;
    shimmerGain *= 0.74;
  }

  return {
    trackGain: clampRange(trackGain, 0.14, 0.6),
    trackLowpassHz: clampRange(trackLowpassHz, 860, 4600),
    trackWetSend: clampRange(trackWetSend, 0.25, 0.88),
    haloBaseGain: clampRange(haloBaseGain, 0.035, 0.21),
    shimmerGain: clampRange(shimmerGain, 0.02, 0.16),
    spaceReverbBoost: clampRange(spaceReverbBoost, 0, 0.34),
  };
}

