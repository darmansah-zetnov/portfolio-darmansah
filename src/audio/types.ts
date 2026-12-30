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
 * - INTERACTION_PRESENCE_MULTIPLIER boosts interaction presence by +1.8 dB
 *   (within the +1.5 to +2.0 dB target window) without modifying ambient bed
 *   or master gain.
 */
export const INTERACTION_BASE_TRIM_GAIN = 1.08;
export const INTERACTION_PRESENCE_MULTIPLIER = 1.23;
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

