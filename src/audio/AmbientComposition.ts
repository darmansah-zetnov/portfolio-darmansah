import { AudioEngine } from './AudioEngine';
import {
  GLOBAL_SONIC_PROFILE,
  INTERACTION_SFX_TRIM_GAIN,
  computePanFromPointer,
  computeScrollModulation,
  isCooldownElapsed,
  shouldPlayRouteFallbackClick,
  type InteractionSnapshot,
} from './types';

const MIN_HOVER_INTERVAL_MS = 180;
const MIN_CLICK_INTERVAL_MS = 95;
const MIN_MENU_INTERVAL_MS = 160;
const MIN_LIGHTS_INTERVAL_MS = 180;
const MIN_LANG_INTERVAL_MS = 110;
const MIN_NAV_INTERVAL_MS = 180;
const MIN_CERT_CLICK_INTERVAL_MS = 85;

/**
 * Tactile futuristic UI sound engine inspired by the analyzed reference recording:
 * zero background drones, zero piano chimes, razor-clean precision digital clicks
 * (`525 Hz` body + `7200 -> 6300 Hz` crystalline double-ping), subtle `7400 Hz`
 * hover micro-ticks, and short portal transition pulse. Preserves the delicate
 * certificate-transition click completely untouched.
 */
export class AmbientComposition {
  private readonly engine: AudioEngine;
  private built = false;
  private disposed = false;

  // Independent gain bus exclusively for user interaction SFX
  private interactionDryGain: GainNode | null = null;
  private interactionReverbGain: GainNode | null = null;
  private interactionDelayGain: GainNode | null = null;

  // Interaction cooldown timestamps
  private lastHoverAtMs = 0;
  private lastClickAtMs = 0;
  private lastMenuAtMs = 0;
  private lastLightsAtMs = 0;
  private lastLangAtMs = 0;
  private lastNavAtMs = 0;
  private lastCertClickAtMs = 0;

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  build(): boolean {
    if (this.built || this.disposed) return this.built;
    const ctx = this.engine.context;
    if (!ctx) return false;

    const profile = GLOBAL_SONIC_PROFILE;
    const now = ctx.currentTime;

    // Independent gain bus exclusively for user interaction sound effects
    // (hover, click, navigation fallback click, certificate transition click).
    // Preserves original timbre, filters, pan, and master gain untouched.
    const interactionDryGain = ctx.createGain();
    interactionDryGain.gain.setValueAtTime(INTERACTION_SFX_TRIM_GAIN, now);
    this.engine.connectOutput(interactionDryGain, { dry: true, reverb: false, delay: false });
    this.interactionDryGain = interactionDryGain;

    const interactionReverbGain = ctx.createGain();
    interactionReverbGain.gain.setValueAtTime(INTERACTION_SFX_TRIM_GAIN, now);
    this.engine.connectOutput(interactionReverbGain, { dry: false, reverb: true, delay: false });
    this.interactionReverbGain = interactionReverbGain;

    const interactionDelayGain = ctx.createGain();
    interactionDelayGain.gain.setValueAtTime(INTERACTION_SFX_TRIM_GAIN, now);
    this.engine.connectOutput(interactionDelayGain, { dry: false, reverb: false, delay: true });
    this.interactionDelayGain = interactionDelayGain;

    this.built = true;
    this.engine.setSpaceParameters({
      reverbSend: profile.reverbSend,
      delaySend: profile.delaySend,
      delayTimeSec: profile.delayTimeSec,
      delayFeedback: profile.delayFeedback,
      timeConstSec: 0.05,
    });
    return true;
  }

  private connectWithPan(
    ctx: AudioContext,
    node: AudioNode,
    pan: number | undefined,
    routing: { dry: boolean; reverb: boolean; delay: boolean }
  ) {
    const safePan =
      typeof pan === 'number' && Number.isFinite(pan)
        ? Math.max(-0.55, Math.min(0.55, pan))
        : 0;
    if (this.engine.hasStereoPanner && Math.abs(safePan) > 0.005) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(safePan, ctx.currentTime);
      node.connect(panner);
      this.routeLayerDOutput(panner, { ...routing, isUserInteraction: true });
      return;
    }
    this.routeLayerDOutput(node, { ...routing, isUserInteraction: true });
  }

  /**
   * For browser Back/Forward route changes (when no recent click/nav trigger
   * fired), plays a calm spatial glide matching the page transition.
   */
  handleNavigationChange() {
    if (!this.engine.isRunning) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (
      shouldPlayRouteFallbackClick(this.lastNavAtMs, nowMs) &&
      shouldPlayRouteFallbackClick(this.lastClickAtMs, nowMs)
    ) {
      this.triggerNavigationTransition(0);
    }
  }

  setAmbientTrimGain(_gain: number) {
    // Background ambient layers have been removed; kept as no-op for API compatibility.
  }

  setInteractionSfxGain(gain: number) {
    const ctx = this.engine.context;
    if (!ctx || this.disposed) return;
    const safe = Math.max(0, Math.min(1.5, Number.isFinite(gain) ? gain : INTERACTION_SFX_TRIM_GAIN));
    const now = ctx.currentTime;
    this.interactionDryGain?.gain.setTargetAtTime(safe, now, 0.05);
    this.interactionReverbGain?.gain.setTargetAtTime(safe, now, 0.05);
    this.interactionDelayGain?.gain.setTargetAtTime(safe, now, 0.05);
  }

  updateInteraction(snapshot: InteractionSnapshot) {
    const ctx = this.engine.context;
    if (!ctx || !this.built || !this.engine.isRunning) return;

    const profile = GLOBAL_SONIC_PROFILE;
    const mod = computeScrollModulation(profile, snapshot);

    this.engine.setSpaceParameters({
      reverbSend: mod.reverbSend,
      delaySend: mod.delaySend,
      delayTimeSec: profile.delayTimeSec,
      delayFeedback: profile.delayFeedback,
      timeConstSec: 0.34,
    });

    const targetPan = computePanFromPointer(snapshot.pointerX, profile.stereoWidth);
    this.engine.setStereoPan(targetPan * 0.45, 0.38);
  }

  private routeLayerDOutput(
    node: AudioNode,
    options: { dry: boolean; reverb: boolean; delay: boolean; isUserInteraction: boolean }
  ) {
    if (options.isUserInteraction && this.interactionDryGain && this.interactionReverbGain && this.interactionDelayGain) {
      if (options.dry) node.connect(this.interactionDryGain);
      if (options.reverb) node.connect(this.interactionReverbGain);
      if (options.delay) node.connect(this.interactionDelayGain);
      return;
    }
    this.engine.connectOutput(node, {
      dry: options.dry,
      reverb: options.reverb,
      delay: options.delay,
    });
  }

  /**
   * Core Pixelvault-style precision digital UI click analyzed from the reference
   * recording:
   *  1. Crisp damped low-mid body (~430–560 Hz, ~48 ms exponential decay)
   *  2. Immediate ultra-clean metallic spark (~6200–7400 Hz, ~16 ms)
   *  3. Signature second crystalline ring at +24 ms (~5100–6600 Hz, ~52–90 ms)
   * Zero swoosh, zero piano tone, razor-clean futuristic tactile feedback.
   */
  private playPixelvaultClick(
    ctx: AudioContext,
    options: {
      bodyHz: number;
      sparkHz: number;
      ringHz: number;
      tailSec: number;
      level: number;
      pan: number;
      useReverb?: boolean;
    }
  ) {
    const now = ctx.currentTime;
    const lvl = Math.max(0.2, Math.min(1.2, options.level));

    // 1. Solid tactile body (~525 Hz default)
    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(options.bodyHz * 1.04, now);
    body.frequency.exponentialRampToValueAtTime(options.bodyHz * 0.94, now + 0.045);
    bodyEnv.gain.setValueAtTime(0.0001, now);
    bodyEnv.gain.linearRampToValueAtTime(0.16 * lvl, now + 0.0016);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.056);
    body.connect(bodyEnv);
    this.connectWithPan(ctx, bodyEnv, options.pan, {
      dry: true,
      reverb: Boolean(options.useReverb),
      delay: false,
    });
    body.start(now);
    body.stop(now + 0.064);

    // 2. Attack crystalline spark (~7200 Hz default, tight 16 ms)
    const spark = ctx.createOscillator();
    const sparkFilter = ctx.createBiquadFilter();
    const sparkEnv = ctx.createGain();
    spark.type = 'sine';
    spark.frequency.setValueAtTime(options.sparkHz, now);
    spark.frequency.exponentialRampToValueAtTime(options.sparkHz * 0.9, now + 0.015);
    sparkFilter.type = 'bandpass';
    sparkFilter.frequency.setValueAtTime(options.sparkHz, now);
    sparkFilter.Q.setValueAtTime(1.6, now);
    sparkEnv.gain.setValueAtTime(0.0001, now);
    sparkEnv.gain.linearRampToValueAtTime(0.095 * lvl, now + 0.0012);
    sparkEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    spark.connect(sparkFilter).connect(sparkEnv);
    this.connectWithPan(ctx, sparkEnv, options.pan, {
      dry: true,
      reverb: false,
      delay: false,
    });
    spark.start(now);
    spark.stop(now + 0.024);

    // 3. Signature delayed crystalline ring (+24 ms, ~6300 Hz default)
    const ringStart = now + 0.024;
    const ring = ctx.createOscillator();
    const ringEnv = ctx.createGain();
    ring.type = 'sine';
    ring.frequency.setValueAtTime(options.ringHz, ringStart);
    ring.frequency.exponentialRampToValueAtTime(options.ringHz * 0.985, ringStart + options.tailSec);
    ringEnv.gain.setValueAtTime(0.0001, ringStart);
    ringEnv.gain.linearRampToValueAtTime(0.072 * lvl, ringStart + 0.0018);
    ringEnv.gain.exponentialRampToValueAtTime(0.0001, ringStart + options.tailSec);
    ring.connect(ringEnv);
    this.connectWithPan(ctx, ringEnv, options.pan, {
      dry: true,
      reverb: Boolean(options.useReverb),
      delay: false,
    });
    ring.start(ringStart);
    ring.stop(ringStart + options.tailSec + 0.008);
  }

  /**
   * Subtle Pixelvault thumbnail/scroll micro-tick (~7400 Hz crisp 9 ms tick +
   * faint 160 Hz damped thump). Quiet, dry, ultra-clean on hover & touch.
   */
  triggerHoverAccent(pointerXNorm = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastHoverAtMs, nowMs, MIN_HOVER_INTERVAL_MS)) return;
    this.lastHoverAtMs = nowMs;

    const now = ctx.currentTime;
    const pan = pointerXNorm * 0.35;

    const tick = ctx.createOscillator();
    const tickEnv = ctx.createGain();
    tick.type = 'sine';
    tick.frequency.setValueAtTime(7400 + (Math.random() * 240 - 120), now);
    tickEnv.gain.setValueAtTime(0.0001, now);
    tickEnv.gain.linearRampToValueAtTime(0.022, now + 0.0008);
    tickEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.011);
    tick.connect(tickEnv);
    this.connectWithPan(ctx, tickEnv, pan, { dry: true, reverb: false, delay: false });
    tick.start(now);
    tick.stop(now + 0.015);

    const thump = ctx.createOscillator();
    const thumpEnv = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(165, now);
    thump.frequency.exponentialRampToValueAtTime(125, now + 0.012);
    thumpEnv.gain.setValueAtTime(0.0001, now);
    thumpEnv.gain.linearRampToValueAtTime(0.032, now + 0.0012);
    thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
    thump.connect(thumpEnv);
    this.connectWithPan(ctx, thumpEnv, pan, { dry: true, reverb: false, delay: false });
    thump.start(now);
    thump.stop(now + 0.022);
  }

  /**
   * Clean Pixelvault UI tap for general buttons, social links, email, and
   * viewer/gallery controls.
   */
  triggerClickAccent(pointerXNorm = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastClickAtMs, nowMs, MIN_CLICK_INTERVAL_MS)) return;
    this.lastClickAtMs = nowMs;

    this.playPixelvaultClick(ctx, {
      bodyHz: 500,
      sparkHz: 7000,
      ringHz: 6100,
      tailSec: 0.055,
      level: 0.78,
      pan: pointerXNorm * 0.32,
      useReverb: false,
    });
  }

  /**
   * Signature Pixelvault overlay open/close click (MENU -> CLOSE / Escape).
   * Open: crisp 525 Hz / 7200 -> 6300 Hz crystalline double-ping.
   * Close: subtly tighter/lower 460 Hz / 6500 -> 5500 Hz settle ping.
   */
  triggerMenuToggle(opening: boolean, pan = 0.32) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastMenuAtMs, nowMs, MIN_MENU_INTERVAL_MS)) return;
    this.lastMenuAtMs = nowMs;

    this.playPixelvaultClick(ctx, {
      bodyHz: opening ? 525 : 460,
      sparkHz: opening ? 7200 : 6500,
      ringHz: opening ? 6300 : 5500,
      tailSec: opening ? 0.082 : 0.068,
      level: opening ? 1.0 : 0.92,
      pan,
      useReverb: true,
    });
  }

  /**
   * Pixelvault-style optical click for LIGHTS ON / OFF theme switching.
   */
  triggerLightsToggle(lightsOn: boolean, pan = -0.32) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastLightsAtMs, nowMs, MIN_LIGHTS_INTERVAL_MS)) return;
    this.lastLightsAtMs = nowMs;

    this.playPixelvaultClick(ctx, {
      bodyHz: lightsOn ? 560 : 430,
      sparkHz: lightsOn ? 7400 : 6200,
      ringHz: lightsOn ? 6600 : 5100,
      tailSec: lightsOn ? 0.086 : 0.074,
      level: lightsOn ? 0.96 : 0.9,
      pan,
      useReverb: true,
    });
  }

  /**
   * Tight Pixelvault micro-click switch for ID ON / OFF language toggle.
   */
  triggerLanguageToggle(isIndonesian: boolean, pan = -0.32) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastLangAtMs, nowMs, MIN_LANG_INTERVAL_MS)) return;
    this.lastLangAtMs = nowMs;

    this.playPixelvaultClick(ctx, {
      bodyHz: isIndonesian ? 540 : 470,
      sparkHz: isIndonesian ? 7200 : 6400,
      ringHz: isIndonesian ? 6400 : 5600,
      tailSec: isIndonesian ? 0.058 : 0.052,
      level: isIndonesian ? 0.85 : 0.82,
      pan,
      useReverb: false,
    });
  }

  /**
   * Immediate crisp Pixelvault signature click confirming SOUND ON.
   */
  triggerSoundToggleConfirm(pan = 0.25) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    this.playPixelvaultClick(ctx, {
      bodyHz: 525,
      sparkHz: 7200,
      ringHz: 6300,
      tailSec: 0.078,
      level: 0.95,
      pan,
      useReverb: true,
    });
  }

  /**
   * Exact Pixelvault page-portal transition analyzed from t=18.58s..18.91s:
   *  1. Signature Pixelvault click (525 Hz + 7200 -> 6300 Hz)
   *  2. Short warm mid-bass pulse at +110 ms (250 -> 300 -> 350 Hz + 600 Hz overtone)
   *  3. Subtle 1550 Hz crystalline harmonic fade tail
   */
  triggerNavigationTransition(pan = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastNavAtMs, nowMs, MIN_NAV_INTERVAL_MS)) return;
    this.lastNavAtMs = nowMs;

    const safePan = pan * 0.28;
    const now = ctx.currentTime;

    // 1. Signature Pixelvault click transient
    this.playPixelvaultClick(ctx, {
      bodyHz: 525,
      sparkHz: 7200,
      ringHz: 6300,
      tailSec: 0.075,
      level: 0.96,
      pan: safePan,
      useReverb: true,
    });

    // 2. Warm short cyber-pulse (250 -> 300 -> 350 Hz) + gentle 600 Hz harmonic
    const pulseStart = now + 0.11;
    const pulseOsc = ctx.createOscillator();
    const pulseHarm = ctx.createOscillator();
    const pulseHarmGain = ctx.createGain();
    const pulseFilter = ctx.createBiquadFilter();
    const pulseEnv = ctx.createGain();

    pulseOsc.type = 'sine';
    pulseOsc.frequency.setValueAtTime(250, pulseStart);
    pulseOsc.frequency.exponentialRampToValueAtTime(300, pulseStart + 0.045);
    pulseOsc.frequency.exponentialRampToValueAtTime(350, pulseStart + 0.11);

    pulseHarm.type = 'triangle';
    pulseHarm.frequency.setValueAtTime(520, pulseStart);
    pulseHarm.frequency.exponentialRampToValueAtTime(600, pulseStart + 0.09);
    pulseHarmGain.gain.setValueAtTime(0.24, pulseStart);

    pulseFilter.type = 'lowpass';
    pulseFilter.frequency.setValueAtTime(1100, pulseStart);
    pulseFilter.frequency.exponentialRampToValueAtTime(420, pulseStart + 0.15);

    pulseEnv.gain.setValueAtTime(0.0001, pulseStart);
    pulseEnv.gain.linearRampToValueAtTime(0.115, pulseStart + 0.028);
    pulseEnv.gain.exponentialRampToValueAtTime(0.0001, pulseStart + 0.16);

    pulseOsc.connect(pulseFilter);
    pulseHarm.connect(pulseHarmGain).connect(pulseFilter);
    pulseFilter.connect(pulseEnv);
    this.connectWithPan(ctx, pulseEnv, safePan, { dry: true, reverb: true, delay: false });

    pulseOsc.start(pulseStart);
    pulseHarm.start(pulseStart);
    pulseOsc.stop(pulseStart + 0.175);
    pulseHarm.stop(pulseStart + 0.175);

    // 3. Faint crystalline harmonic fade (1550 Hz)
    const shimmerStart = now + 0.2;
    const shimmer = ctx.createOscillator();
    const shimmerEnv = ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(1550, shimmerStart);
    shimmerEnv.gain.setValueAtTime(0.0001, shimmerStart);
    shimmerEnv.gain.linearRampToValueAtTime(0.024, shimmerStart + 0.014);
    shimmerEnv.gain.exponentialRampToValueAtTime(0.0001, shimmerStart + 0.095);
    shimmer.connect(shimmerEnv);
    this.connectWithPan(ctx, shimmerEnv, safePan, { dry: true, reverb: true, delay: false });
    shimmer.start(shimmerStart);
    shimmer.stop(shimmerStart + 0.11);
  }

  /**
   * Preserves the exact beloved delicate certificate-transition click at full
   * interaction presence (bypasses ambientBedGain trim):
   *  1. Delicate 18ms–32ms harmonic FM/sine micro-grain (1174Hz / 1760Hz ±1.8%
   *     pitch jitter routed into stereo delay/reverb tail).
   *  2. Crisp 6ms tactile mechanical detent (340Hz–396Hz -> 108Hz).
   */
  triggerCertificateTransition(intensity = 1, _targetIndex = 0, _direction = 1) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastCertClickAtMs, nowMs, MIN_CERT_CLICK_INTERVAL_MS)) return;
    this.lastCertClickAtMs = nowMs;

    const now = ctx.currentTime;
    const safeIntensity = Math.max(0.55, Math.min(1.15, Number.isFinite(intensity) ? intensity : 1));

    // --- 1. Delicate 18ms–32ms harmonic FM/sine micro-grain (1174Hz / 1760Hz, pure warm tuning) ---
    const jitter = 1 + (Math.random() * 0.016 - 0.008);
    const grainDuration = 0.018 + Math.random() * 0.014;
    const carrierBaseHz = (Math.random() > 0.42 ? 1174.66 : 1760.0) * jitter;

    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const grainFilter = ctx.createBiquadFilter();
    const grainEnv = ctx.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(carrierBaseHz, now);
    carrier.frequency.exponentialRampToValueAtTime(carrierBaseHz * 0.965, now + grainDuration);

    mod.type = 'sine';
    mod.frequency.setValueAtTime(carrierBaseHz * 1.5, now);
    modGain.gain.setValueAtTime(carrierBaseHz * 0.19, now);
    modGain.gain.exponentialRampToValueAtTime(1, now + grainDuration);

    grainFilter.type = 'bandpass';
    grainFilter.frequency.setValueAtTime(carrierBaseHz * 1.04, now);
    grainFilter.Q.setValueAtTime(2.6, now);

    grainEnv.gain.setValueAtTime(0.0001, now);
    grainEnv.gain.linearRampToValueAtTime(0.115 * safeIntensity, now + 0.0025);
    grainEnv.gain.exponentialRampToValueAtTime(0.0001, now + grainDuration + 0.014);

    mod.connect(modGain).connect(carrier.frequency);
    carrier.connect(grainFilter).connect(grainEnv);
    this.routeLayerDOutput(grainEnv, {
      dry: true,
      reverb: true,
      delay: true,
      isUserInteraction: true,
    });

    mod.start(now);
    carrier.start(now);
    mod.stop(now + grainDuration + 0.025);
    carrier.stop(now + grainDuration + 0.025);

    // --- 2. Crisp 6ms tactile mechanical detent (340Hz–396Hz -> 108Hz) ---
    const detentStartHz = 340 + Math.random() * 56;
    const detent = ctx.createOscillator();
    const detentEnv = ctx.createGain();

    detent.type = 'sine';
    detent.frequency.setValueAtTime(detentStartHz, now);
    detent.frequency.exponentialRampToValueAtTime(108, now + 0.006);

    detentEnv.gain.setValueAtTime(0.0001, now);
    detentEnv.gain.linearRampToValueAtTime(0.16 * safeIntensity, now + 0.0012);
    detentEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.009);

    detent.connect(detentEnv);
    this.routeLayerDOutput(detentEnv, {
      dry: true,
      reverb: false,
      delay: false,
      isUserInteraction: true,
    });

    detent.start(now);
    detent.stop(now + 0.013);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    try {
      this.interactionDryGain?.disconnect();
      this.interactionReverbGain?.disconnect();
      this.interactionDelayGain?.disconnect();
    } catch {
      // Already disconnected
    }
    this.interactionDryGain = null;
    this.interactionReverbGain = null;
    this.interactionDelayGain = null;
    this.built = false;
  }
}
