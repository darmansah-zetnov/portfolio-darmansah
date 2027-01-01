import { AudioEngine } from './AudioEngine';
import { BackgroundSoundscape } from './BackgroundSoundscape';
import {
  GLOBAL_SONIC_PROFILE,
  INTERACTION_SFX_TRIM_GAIN,
  ROTARY_DETENT_SPEC,
  computeCarouselPanFromDirection,
  computePanFromPointer,
  computeZoomPitchScale,
  isCooldownElapsed,
  shouldPlayRouteFallbackClick,
  type AmbientSceneState,
  type HoverVariant,
  type InteractionSnapshot,
} from './types';

const MIN_HOVER_INTERVAL_MS = 165;
const MIN_CLICK_INTERVAL_MS = 90;
const MIN_MENU_INTERVAL_MS = 160;
const MIN_LIGHTS_INTERVAL_MS = 180;
const MIN_LANG_INTERVAL_MS = 110;
const MIN_NAV_INTERVAL_MS = 180;
const MIN_CERT_CLICK_INTERVAL_MS = ROTARY_DETENT_SPEC.cooldownMs;
const MIN_PANEL_INTERVAL_MS = 120;
const MIN_VIEWER_INTERVAL_MS = 150;
const MIN_ZOOM_INTERVAL_MS = 80;
const MIN_STEP_INTERVAL_MS = 65;

/**
 * Architectural Glass & Ceramic UI sound engine tailored to the Jamaludin
 * Darmansah portfolio:
 * - Inspired by the precision tactile discipline of the reference recording
 *   (tight ceramic double-transient clicks, feather-light dry micro-detents,
 *   and seamless click-to-portal transitions)
 * - Softened and harmonically tuned to the site's warm D-major / Lydian palette
 *   (zero harsh 7.4 kHz needle spikes, zero background drones)
 * - Envelope durations matched to the site's real CSS/GSAP choreography:
 *   radial menu aperture (760/640ms), lights wave (780ms), global radial
 *   route transition (620/640ms), accordion fold (360ms), FLIP viewer (300ms).
 * - Preserves the beloved certificate-transition FM micro-grain + detent,
 *   enriched with directional stereo pan and gentle harmonic progression.
 */
export class AmbientComposition {
  private readonly engine: AudioEngine;
  private readonly background: BackgroundSoundscape;
  private built = false;
  private disposed = false;

  // Independent gain bus exclusively for user interaction SFX
  private interactionDryGain: GainNode | null = null;
  private interactionReverbGain: GainNode | null = null;
  private interactionDelayGain: GainNode | null = null;

  // Dedicated dry master bus & 95ms pink-noise buffer for carousel whoosh + detent
  private detentCompressor: DynamicsCompressorNode | null = null;
  private detentMasterGain: GainNode | null = null;
  private whooshNoiseBuffer: AudioBuffer | null = null;

  // Interaction cooldown timestamps
  private lastHoverAtMs = 0;
  private lastClickAtMs = 0;
  private lastMenuAtMs = 0;
  private lastLightsAtMs = 0;
  private lastLangAtMs = 0;
  private lastNavAtMs = 0;
  private lastCertClickAtMs = 0;
  private lastPanelAtMs = 0;
  private lastViewerAtMs = 0;
  private lastZoomAtMs = 0;
  private lastStepAtMs = 0;

  constructor(engine: AudioEngine) {
    this.engine = engine;
    this.background = new BackgroundSoundscape(engine);
  }

  build(): boolean {
    if (this.built || this.disposed) return this.built;
    const ctx = this.engine.context;
    if (!ctx) return false;

    const profile = GLOBAL_SONIC_PROFILE;
    const now = ctx.currentTime;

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
    this.background.build();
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
        ? Math.max(-0.52, Math.min(0.52, pan))
        : 0;
    if (this.engine.hasStereoPanner && Math.abs(safePan) > 0.005) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(safePan, ctx.currentTime);
      node.connect(panner);
      this.routeInteractionOutput(panner, routing);
      return;
    }
    this.routeInteractionOutput(node, routing);
  }

  private routeInteractionOutput(
    node: AudioNode,
    options: { dry: boolean; reverb: boolean; delay: boolean }
  ) {
    if (this.interactionDryGain && this.interactionReverbGain && this.interactionDelayGain) {
      if (options.dry) node.connect(this.interactionDryGain);
      if (options.reverb) node.connect(this.interactionReverbGain);
      if (options.delay) node.connect(this.interactionDelayGain);
      return;
    }
    this.engine.connectOutput(node, options);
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

  setAmbientTrimGain(gain: number) {
    this.background.setBedTrimGain(gain);
  }

  setSceneState(patch: Partial<AmbientSceneState>) {
    this.background.setSceneState(patch);
  }

  triggerPowerTransition(turningOn: boolean) {
    this.background.triggerPowerTransition(turningOn);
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
    this.background.updateInteraction(snapshot);

    const targetPan = computePanFromPointer(snapshot.pointerX, profile.stereoWidth);
    this.engine.setStereoPan(targetPan * 0.42, 0.38);
  }

  /**
   * Short filtered noise micro-impulse that adds genuine physical ceramic/glass
   * tactility without sounding digital or harsh.
   */
  private playMicroImpulse(
    ctx: AudioContext,
    options: {
      startTime: number;
      centerHz: number;
      q: number;
      durationSec: number;
      gain: number;
      pan: number;
      useReverb?: boolean;
    }
  ) {
    const noiseBuffer = this.engine.getNoiseBuffer();
    if (!noiseBuffer) return;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(options.centerHz, options.startTime);
    filter.Q.setValueAtTime(options.q, options.startTime);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, options.startTime);
    env.gain.linearRampToValueAtTime(options.gain, options.startTime + 0.0014);
    env.gain.exponentialRampToValueAtTime(0.0001, options.startTime + options.durationSec);

    src.connect(filter).connect(env);
    this.connectWithPan(ctx, env, options.pan, {
      dry: true,
      reverb: Boolean(options.useReverb),
      delay: false,
    });
    const maxOffset = Math.max(0, noiseBuffer.duration - options.durationSec - 0.02);
    const offset = Math.random() * maxOffset;
    src.start(options.startTime, offset, options.durationSec + 0.01);
  }

  /**
   * Soft filtered air sweep synchronized to spatial UI motion (radial aperture,
   * light wave, accordion fold, FLIP media viewer).
   */
  private playFilteredAirSweep(
    ctx: AudioContext,
    options: {
      startTime: number;
      fromHz: number;
      toHz: number;
      durationSec: number;
      q: number;
      gain: number;
      pan: number;
      useReverb?: boolean;
    }
  ) {
    const noiseBuffer = this.engine.getNoiseBuffer();
    if (!noiseBuffer) return;

    const t0 = options.startTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(options.fromHz, t0);
    bp.frequency.exponentialRampToValueAtTime(options.toHz, t0 + options.durationSec);
    bp.Q.setValueAtTime(options.q, t0);

    const env = ctx.createGain();
    const peakTime = t0 + options.durationSec * 0.28;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(options.gain, peakTime);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + options.durationSec);

    src.connect(bp).connect(env);
    this.connectWithPan(ctx, env, options.pan, {
      dry: true,
      reverb: Boolean(options.useReverb),
      delay: false,
    });
    src.start(t0, Math.random() * 0.2);
    src.stop(t0 + options.durationSec + 0.02);
  }

  /**
   * Core Architectural Glass & Ceramic tactile click — preserves the signature
   * crisp double-transient rhythm of the reference recording while replacing
   * piercing 7.2 kHz sine needles with warm machined ceramic + silky sapphire
   * harmonics tuned to the portfolio's acoustic palette.
   */
  private playTactileDetent(
    ctx: AudioContext,
    options: {
      bodyHz: number;
      impulseHz: number;
      ringHz?: number;
      ringDelaySec?: number;
      tailSec: number;
      level: number;
      pan: number;
      useReverb?: boolean;
      useDelay?: boolean;
    }
  ) {
    const now = ctx.currentTime;
    const lvl = Math.max(0.18, Math.min(1.2, options.level));

    // 1. Damped ceramic body (warm tactile weight)
    const body = ctx.createOscillator();
    const bodyEnv = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(options.bodyHz * 1.07, now);
    body.frequency.exponentialRampToValueAtTime(options.bodyHz * 0.86, now + 0.042);
    bodyEnv.gain.setValueAtTime(0.0001, now);
    bodyEnv.gain.linearRampToValueAtTime(0.145 * lvl, now + 0.0018);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);
    body.connect(bodyEnv);
    this.connectWithPan(ctx, bodyEnv, options.pan, {
      dry: true,
      reverb: Boolean(options.useReverb),
      delay: false,
    });
    body.start(now);
    body.stop(now + 0.06);

    // 2. Micro-physical ceramic/glass transient impulse (replaces harsh 7.2kHz sine spark)
    this.playMicroImpulse(ctx, {
      startTime: now,
      centerHz: options.impulseHz,
      q: 2.2,
      durationSec: 0.011,
      gain: 0.11 * lvl,
      pan: options.pan,
      useReverb: false,
    });

    // 3. Signature delayed glassy harmonic reply (+22ms, silky 2.3–3.5 kHz range)
    if (options.ringHz && options.ringHz > 0) {
      const ringStart = now + (options.ringDelaySec ?? 0.022);
      const ring = ctx.createOscillator();
      const ringFilter = ctx.createBiquadFilter();
      const ringEnv = ctx.createGain();

      ring.type = 'sine';
      ring.frequency.setValueAtTime(options.ringHz, ringStart);
      ring.frequency.exponentialRampToValueAtTime(options.ringHz * 0.992, ringStart + options.tailSec);

      ringFilter.type = 'lowpass';
      ringFilter.frequency.setValueAtTime(Math.min(4800, options.ringHz * 1.45), ringStart);

      ringEnv.gain.setValueAtTime(0.0001, ringStart);
      ringEnv.gain.linearRampToValueAtTime(0.048 * lvl, ringStart + 0.0028);
      ringEnv.gain.exponentialRampToValueAtTime(0.0001, ringStart + options.tailSec);

      ring.connect(ringFilter).connect(ringEnv);
      this.connectWithPan(ctx, ringEnv, options.pan, {
        dry: true,
        reverb: Boolean(options.useReverb),
        delay: Boolean(options.useDelay),
      });
      ring.start(ringStart);
      ring.stop(ringStart + options.tailSec + 0.01);
    }
  }

  /**
   * Feather-light dry micro-tick on hover/touch — differentiated subtly by
   * element scale so large editorial nav links feel calmer & deeper while
   * compact buttons and media frames stay crisp and responsive.
   */
  triggerHoverAccent(pointerXNorm = 0, variant: HoverVariant = 'default') {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastHoverAtMs, nowMs, MIN_HOVER_INTERVAL_MS)) return;
    this.lastHoverAtMs = nowMs;

    const now = ctx.currentTime;
    const pan = pointerXNorm * 0.32;

    const isNav = variant === 'nav';
    const isMedia = variant === 'media';
    const impulseHz = (isNav ? 2450 : isMedia ? 3100 : 3750) + (Math.random() * 180 - 90);
    const bodyHz = isNav ? 210 : isMedia ? 245 : 275;
    const gainScale = isNav ? 0.85 : isMedia ? 0.92 : 1.0;

    // Soft ceramic brush impulse (warm, zero harshness)
    this.playMicroImpulse(ctx, {
      startTime: now,
      centerHz: impulseHz,
      q: isNav ? 2.6 : 3.1,
      durationSec: isNav ? 0.014 : 0.009,
      gain: 0.036 * gainScale,
      pan,
      useReverb: isNav,
    });

    // Subtle damped velvet body tap
    const thump = ctx.createOscillator();
    const thumpEnv = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(bodyHz, now);
    thump.frequency.exponentialRampToValueAtTime(bodyHz * 0.72, now + 0.016);
    thumpEnv.gain.setValueAtTime(0.0001, now);
    thumpEnv.gain.linearRampToValueAtTime(0.026 * gainScale, now + 0.0014);
    thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);
    thump.connect(thumpEnv);
    this.connectWithPan(ctx, thumpEnv, pan, { dry: true, reverb: false, delay: false });
    thump.start(now);
    thump.stop(now + 0.026);
  }

  /**
   * Clean tactile detent for general controls, social links, and secondary actions.
   */
  triggerClickAccent(pointerXNorm = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastClickAtMs, nowMs, MIN_CLICK_INTERVAL_MS)) return;
    this.lastClickAtMs = nowMs;

    this.playTactileDetent(ctx, {
      bodyHz: 465,
      impulseHz: 3250,
      ringHz: 2637.02, // E7 softened through lowpass for silky glass shimmer
      ringDelaySec: 0.02,
      tailSec: 0.052,
      level: 0.8,
      pan: pointerXNorm * 0.3,
      useReverb: false,
    });
    this.background.triggerInteractionRipple(pointerXNorm, 0.55);
  }

  /**
   * Dry watch-detent step micro-click inspired by the reference's crisp
   * thumbnail stepping — ideal for prev/next pagination and gallery switching.
   */
  triggerSelectionStep(direction = 1, pan = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastStepAtMs, nowMs, MIN_STEP_INTERVAL_MS)) return;
    this.lastStepAtMs = nowMs;

    const forward = direction >= 0;
    const resolvedPan = pan !== 0 ? pan * 0.32 : computeCarouselPanFromDirection(direction);
    this.playTactileDetent(ctx, {
      bodyHz: forward ? 495 : 440,
      impulseHz: forward ? 3500 : 3000,
      ringHz: forward ? 2349.32 : 2093.0, // D7 / C7 softened via LPF — super tight crisp tick
      ringDelaySec: 0.016,
      tailSec: 0.036,
      level: 0.72,
      pan: resolvedPan,
      useReverb: false,
    });
    this.background.triggerInteractionRipple(resolvedPan, 0.45);
  }

  /**
   * Radial MENU / CLOSE aperture synchronized with CSS clip-path animation
   * (760ms open cubic-bezier(0.22,1,0.36,1) / 640ms close cubic-bezier(0.65,0,0.35,1)).
   */
  triggerMenuToggle(opening: boolean, pan = 0.32) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastMenuAtMs, nowMs, MIN_MENU_INTERVAL_MS)) return;
    this.lastMenuAtMs = nowMs;

    const now = ctx.currentTime;

    // 1. Crisp anchor detent
    this.playTactileDetent(ctx, {
      bodyHz: opening ? 493.88 : 440, // B4 / A4 warm architectural pair
      impulseHz: opening ? 3350 : 2850,
      ringHz: opening ? 2959.96 : 2349.32, // F#7 / D7 softened glass reply
      ringDelaySec: 0.022,
      tailSec: opening ? 0.095 : 0.072,
      level: opening ? 0.96 : 0.88,
      pan,
      useReverb: true,
    });

    // 2. Smooth expanding/contracting radial aperture breath
    this.playFilteredAirSweep(ctx, {
      startTime: now + 0.012,
      fromHz: opening ? 420 : 1280,
      toHz: opening ? 1520 : 340,
      durationSec: opening ? 0.42 : 0.31,
      q: 1.35,
      gain: opening ? 0.042 : 0.036,
      pan,
      useReverb: true,
    });

    // 3. Faint harmonic veil matching the staggered typography reveal
    const swell = ctx.createOscillator();
    const swellEnv = ctx.createGain();
    swell.type = 'sine';
    const startHz = opening ? 587.33 : 493.88; // D5 / B4
    const endHz = opening ? 739.99 : 369.99; // F#5 / F#4
    swell.frequency.setValueAtTime(startHz, now + 0.025);
    swell.frequency.exponentialRampToValueAtTime(endHz, now + (opening ? 0.36 : 0.26));
    swellEnv.gain.setValueAtTime(0.0001, now + 0.025);
    swellEnv.gain.linearRampToValueAtTime(opening ? 0.024 : 0.018, now + (opening ? 0.11 : 0.07));
    swellEnv.gain.exponentialRampToValueAtTime(0.0001, now + (opening ? 0.44 : 0.31));
    swell.connect(swellEnv);
    this.connectWithPan(ctx, swellEnv, pan * 0.65, { dry: true, reverb: true, delay: false });
    swell.start(now + 0.025);
    swell.stop(now + 0.48);
  }

  /**
   * LIGHTS ON / OFF circular color-wave switch synchronized to the 780ms sweep.
   * ON: brightens gracefully like daylight washing over paper (F#5 + A5 glass).
   * OFF: dims smoothly into serene OLED silence (D4 warm settle).
   */
  triggerLightsToggle(lightsOn: boolean, pan = -0.32) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastLightsAtMs, nowMs, MIN_LIGHTS_INTERVAL_MS)) return;
    this.lastLightsAtMs = nowMs;

    const now = ctx.currentTime;

    this.playTactileDetent(ctx, {
      bodyHz: lightsOn ? 523.25 : 392.0, // C5 optical lift / G4 calm settle
      impulseHz: lightsOn ? 3600 : 2550,
      ringHz: lightsOn ? 2959.96 : 1975.53, // F#7 bright / B6 dim
      ringDelaySec: 0.02,
      tailSec: lightsOn ? 0.11 : 0.088,
      level: lightsOn ? 0.94 : 0.88,
      pan,
      useReverb: true,
    });

    // Optical wave air wash (~440ms matches the leading edge of the 780ms circle wave)
    this.playFilteredAirSweep(ctx, {
      startTime: now + 0.015,
      fromHz: lightsOn ? 460 : 1650,
      toHz: lightsOn ? 2250 : 300,
      durationSec: lightsOn ? 0.46 : 0.4,
      q: 1.15,
      gain: lightsOn ? 0.036 : 0.034,
      pan,
      useReverb: true,
    });

    // Soft glass harmonic chord blooming gently behind the wave
    const freqs = lightsOn ? [587.33, 880.0] : [293.66, 440.0]; // D5+A5 vs D4+A4
    freqs.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const start = now + 0.03 + idx * 0.035;
      const dur = lightsOn ? 0.48 : 0.38;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, start);
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(lightsOn ? 0.022 : 0.026, start + 0.075);
      env.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(env);
      this.connectWithPan(ctx, env, pan * 0.5, { dry: true, reverb: true, delay: lightsOn });
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * Tight precision micro-switch for ID ON / OFF language toggle.
   * Dry and understated to match the subtle 480ms ink transition.
   */
  triggerLanguageToggle(isIndonesian: boolean, pan = -0.32) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastLangAtMs, nowMs, MIN_LANG_INTERVAL_MS)) return;
    this.lastLangAtMs = nowMs;

    this.playTactileDetent(ctx, {
      bodyHz: isIndonesian ? 520 : 445,
      impulseHz: isIndonesian ? 3450 : 2900,
      ringHz: isIndonesian ? 2959.96 : 2349.32,
      ringDelaySec: 0.018,
      tailSec: isIndonesian ? 0.056 : 0.048,
      level: isIndonesian ? 0.84 : 0.8,
      pan,
      useReverb: false,
    });
  }

  /**
   * Poised acoustic signature confirming SOUND ON (warm D5+A5 glass bloom).
   */
  triggerSoundToggleConfirm(pan = 0.25) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const now = ctx.currentTime;
    this.playTactileDetent(ctx, {
      bodyHz: 493.88,
      impulseHz: 3300,
      ringHz: 2349.32,
      ringDelaySec: 0.022,
      tailSec: 0.095,
      level: 0.92,
      pan,
      useReverb: true,
    });

    const bloom = ctx.createOscillator();
    const bloomEnv = ctx.createGain();
    bloom.type = 'sine';
    bloom.frequency.setValueAtTime(587.33, now + 0.028); // D5
    bloomEnv.gain.setValueAtTime(0.0001, now + 0.028);
    bloomEnv.gain.linearRampToValueAtTime(0.028, now + 0.068);
    bloomEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    bloom.connect(bloomEnv);
    this.connectWithPan(ctx, bloomEnv, pan * 0.5, { dry: true, reverb: true, delay: true });
    bloom.start(now + 0.028);
    bloom.stop(now + 0.36);
  }

  /**
   * Editorial Radial Page Portal synchronized to GlobalTransitionContext
   * (620ms cover -> route swap -> 640ms reveal):
   *  1. Crisp signature detent anchoring the exact click frame.
   *  2. Velvety architectural tonal glide (D4/220 -> 293.66 Hz) + gentle lowpass
   *     air sweep bridging the visual cover & reveal smoothly.
   *  3. Delicate glassy D6 harmonic tail fading naturally into the room reverb.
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

    // 0. Atmospheric harmonic bloom bridging rooms smoothly
    this.background.triggerTransitionBloom(safePan);

    // 1. Crisp anchor click
    this.playTactileDetent(ctx, {
      bodyHz: 493.88,
      impulseHz: 3350,
      ringHz: 2637.02,
      ringDelaySec: 0.022,
      tailSec: 0.085,
      level: 0.94,
      pan: safePan,
      useReverb: true,
    });

    // 2. Smooth architectural air bridge across cover -> reveal
    this.playFilteredAirSweep(ctx, {
      startTime: now + 0.025,
      fromHz: 380,
      toHz: 1180,
      durationSec: 0.44,
      q: 1.2,
      gain: 0.04,
      pan: safePan,
      useReverb: true,
    });

    // 3. Velvety warm portal swell (A3 -> D4 with soft 5th overtone)
    const pulseStart = now + 0.045;
    const pulseOsc = ctx.createOscillator();
    const pulseHarm = ctx.createOscillator();
    const pulseHarmGain = ctx.createGain();
    const pulseFilter = ctx.createBiquadFilter();
    const pulseEnv = ctx.createGain();

    pulseOsc.type = 'sine';
    pulseOsc.frequency.setValueAtTime(220.0, pulseStart); // A3
    pulseOsc.frequency.exponentialRampToValueAtTime(293.66, pulseStart + 0.32); // D4

    pulseHarm.type = 'triangle';
    pulseHarm.frequency.setValueAtTime(329.63, pulseStart); // E4
    pulseHarm.frequency.exponentialRampToValueAtTime(440.0, pulseStart + 0.32); // A4
    pulseHarmGain.gain.setValueAtTime(0.18, pulseStart);

    pulseFilter.type = 'lowpass';
    pulseFilter.frequency.setValueAtTime(420, pulseStart);
    pulseFilter.frequency.exponentialRampToValueAtTime(1120, pulseStart + 0.16);
    pulseFilter.frequency.exponentialRampToValueAtTime(380, pulseStart + 0.42);

    pulseEnv.gain.setValueAtTime(0.0001, pulseStart);
    pulseEnv.gain.linearRampToValueAtTime(0.072, pulseStart + 0.095);
    pulseEnv.gain.exponentialRampToValueAtTime(0.0001, pulseStart + 0.44);

    pulseOsc.connect(pulseFilter);
    pulseHarm.connect(pulseHarmGain).connect(pulseFilter);
    pulseFilter.connect(pulseEnv);
    this.connectWithPan(ctx, pulseEnv, safePan, { dry: true, reverb: true, delay: false });

    pulseOsc.start(pulseStart);
    pulseHarm.start(pulseStart);
    pulseOsc.stop(pulseStart + 0.46);
    pulseHarm.stop(pulseStart + 0.46);

    // 4. Delicate D6 glass tail lingering into the destination reveal
    const shimmerStart = now + 0.18;
    const shimmer = ctx.createOscillator();
    const shimmerEnv = ctx.createGain();
    shimmer.type = 'sine';
    shimmer.frequency.setValueAtTime(1174.66, shimmerStart); // D6
    shimmerEnv.gain.setValueAtTime(0.0001, shimmerStart);
    shimmerEnv.gain.linearRampToValueAtTime(0.02, shimmerStart + 0.045);
    shimmerEnv.gain.exponentialRampToValueAtTime(0.0001, shimmerStart + 0.36);
    shimmer.connect(shimmerEnv);
    this.connectWithPan(ctx, shimmerEnv, safePan * 0.4, { dry: true, reverb: true, delay: true });
    shimmer.start(shimmerStart);
    shimmer.stop(shimmerStart + 0.38);
  }

  /**
   * Soft editorial accordion/disclosure fold & unfold (PhilosophyContents &
   * SemestaEditorialReflection — 360ms grid-template-rows ease).
   */
  triggerPanelToggle(expanded: boolean, pan = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastPanelAtMs, nowMs, MIN_PANEL_INTERVAL_MS)) return;
    this.lastPanelAtMs = nowMs;

    const now = ctx.currentTime;
    this.playTactileDetent(ctx, {
      bodyHz: expanded ? 480 : 415,
      impulseHz: expanded ? 3200 : 2600,
      ringHz: expanded ? 2349.32 : 1975.53,
      ringDelaySec: 0.02,
      tailSec: expanded ? 0.068 : 0.052,
      level: 0.72,
      pan: pan * 0.25,
      useReverb: true,
    });

    this.playFilteredAirSweep(ctx, {
      startTime: now + 0.01,
      fromHz: expanded ? 520 : 1200,
      toHz: expanded ? 1320 : 440,
      durationSec: expanded ? 0.26 : 0.2,
      q: 1.5,
      gain: 0.026,
      pan: pan * 0.2,
      useReverb: true,
    });
    this.background.triggerInteractionRipple(pan, expanded ? 0.75 : 0.45);
  }

  /**
   * LeadershipMediaViewer FLIP zoom open/close (300ms transition).
   * Feels like a precision glass optical element focusing into view.
   */
  triggerViewerToggle(opening: boolean, pan = 0) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastViewerAtMs, nowMs, MIN_VIEWER_INTERVAL_MS)) return;
    this.lastViewerAtMs = nowMs;

    const now = ctx.currentTime;
    this.playTactileDetent(ctx, {
      bodyHz: opening ? 466.16 : 392.0,
      impulseHz: opening ? 3100 : 2500,
      ringHz: opening ? 2637.02 : 1975.53,
      ringDelaySec: 0.022,
      tailSec: opening ? 0.095 : 0.072,
      level: 0.88,
      pan: pan * 0.2,
      useReverb: true,
    });

    this.playFilteredAirSweep(ctx, {
      startTime: now + 0.012,
      fromHz: opening ? 460 : 1480,
      toHz: opening ? 1580 : 380,
      durationSec: 0.28,
      q: 1.4,
      gain: 0.032,
      pan: 0,
      useReverb: true,
    });
    this.background.triggerInteractionRipple(pan, opening ? 0.9 : 0.5);
  }

  /**
   * Calibrated optical lens ring click for media viewer zoom cycling.
   */
  triggerViewerZoom(zoomLevel = 1) {
    if (!this.engine.isRunning) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastZoomAtMs, nowMs, MIN_ZOOM_INTERVAL_MS)) return;
    this.lastZoomAtMs = nowMs;

    const ratio = computeZoomPitchScale(zoomLevel);
    this.playTactileDetent(ctx, {
      bodyHz: 430 * ratio,
      impulseHz: 2950 * ratio,
      ringHz: 2093 * ratio,
      ringDelaySec: 0.016,
      tailSec: 0.044,
      level: 0.72,
      pan: 0,
      useReverb: false,
    });
  }

  private ensureDetentBus(ctx: AudioContext): DynamicsCompressorNode | null {
    if (this.disposed) return null;
    if (this.detentCompressor && this.detentMasterGain) {
      return this.detentCompressor;
    }

    const now = ctx.currentTime;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(ROTARY_DETENT_SPEC.compressorThresholdDb, now);
    compressor.knee.setValueAtTime(ROTARY_DETENT_SPEC.compressorKneeDb, now);
    compressor.ratio.setValueAtTime(ROTARY_DETENT_SPEC.compressorRatio, now);
    compressor.attack.setValueAtTime(ROTARY_DETENT_SPEC.compressorAttackSec, now);
    compressor.release.setValueAtTime(ROTARY_DETENT_SPEC.compressorReleaseSec, now);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(1, now);

    compressor.connect(masterGain);
    this.routeInteractionOutput(masterGain, { dry: true, reverb: false, delay: false });

    this.detentCompressor = compressor;
    this.detentMasterGain = masterGain;
    return compressor;
  }

  private getWhooshNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.whooshNoiseBuffer) return this.whooshNoiseBuffer;
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(
      1,
      Math.round(sampleRate * ROTARY_DETENT_SPEC.whooshDurationSec)
    );
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Deterministic pink-tinted noise (Paul Kellet approximation) for a silky,
    // matte catalog-paper / soft-air texture free of harsh white-noise fizz.
    let seed = 71933;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    let maxAbs = 0;

    for (let i = 0; i < length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      const white = (seed - 1) / 1073741823.5 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = pink;
      const abs = Math.abs(pink);
      if (abs > maxAbs) maxAbs = abs;
    }

    const norm = maxAbs > 0 ? 0.92 / maxAbs : 1;
    for (let i = 0; i < length; i += 1) {
      data[i] *= norm;
    }

    this.whooshNoiseBuffer = buffer;
    return buffer;
  }

  /**
   * Two-stage "Soft Air Whoosh + Crisp Mechanical Detent" for explicit user
   * certificate carousel swipes and inactive bottom category clicks:
   *  - Stage 1 (0–95ms): Pink-noise Soft Air Whoosh -> bandpass Q=1.8 sweeping
   *    450 Hz -> 1350 Hz (55ms) -> 700 Hz (95ms), fade-in 20ms, exhale to 95ms.
   *  - Stage 2 (starts t=55ms): Triangle D6 (1174.66 Hz) -> D4 (293.66 Hz) in 22ms
   *    through a 2400 Hz lowpass (2ms attack, 28ms exp decay), harmonic with Canon in D.
   *  - Calibrated strictly 1:1 with the menu button open click (~0.2135 at dryBus)
   *    and routed through the shared dry interaction bus with safety compression,
   *    >= 85ms cooldown, SOUND OFF guard, and full onended cleanup.
   */
  triggerCertificateTransition(intensity = 1, _targetIndex = 0, _direction = 1) {
    if (this.disposed || !this.engine.isEnabled || this.engine.isTabHidden) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
      return;
    }
    if (ctx.state !== 'running') return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastCertClickAtMs, nowMs, MIN_CERT_CLICK_INTERVAL_MS)) return;
    this.lastCertClickAtMs = nowMs;

    const bus = this.ensureDetentBus(ctx);
    if (!bus) return;

    const now = ctx.currentTime;
    const safeIntensity = Math.max(0.7, Math.min(1.0, Number.isFinite(intensity) ? intensity : 1));
    const detentPeak = ROTARY_DETENT_SPEC.detentInternalPeak * safeIntensity;
    const whooshPeak = detentPeak * ROTARY_DETENT_SPEC.whooshPeakRatioOfMaster;
    const floor = ROTARY_DETENT_SPEC.gainFloor;

    // Stage 1 — Soft Air Whoosh (card sliding motion, 0ms -> 95ms)
    const whooshSrc = ctx.createBufferSource();
    whooshSrc.buffer = this.getWhooshNoiseBuffer(ctx);

    const whooshFilter = ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.Q.setValueAtTime(ROTARY_DETENT_SPEC.whooshBandpassQ, now);
    whooshFilter.frequency.setValueAtTime(ROTARY_DETENT_SPEC.whooshStartHz, now);
    whooshFilter.frequency.exponentialRampToValueAtTime(
      ROTARY_DETENT_SPEC.whooshPeakHz,
      now + ROTARY_DETENT_SPEC.whooshPeakFreqTimeSec
    );
    whooshFilter.frequency.exponentialRampToValueAtTime(
      ROTARY_DETENT_SPEC.whooshEndHz,
      now + ROTARY_DETENT_SPEC.whooshDurationSec
    );

    const whooshEnv = ctx.createGain();
    whooshEnv.gain.setValueAtTime(floor, now);
    whooshEnv.gain.linearRampToValueAtTime(whooshPeak, now + ROTARY_DETENT_SPEC.whooshFadeInSec);
    whooshEnv.gain.linearRampToValueAtTime(
      whooshPeak * ROTARY_DETENT_SPEC.whooshMidGainRatio,
      now + ROTARY_DETENT_SPEC.whooshPeakFreqTimeSec
    );
    whooshEnv.gain.exponentialRampToValueAtTime(
      floor,
      now + ROTARY_DETENT_SPEC.whooshDurationSec
    );

    whooshSrc.connect(whooshFilter).connect(whooshEnv).connect(bus);
    whooshSrc.onended = () => {
      whooshSrc.onended = null;
      try {
        whooshSrc.disconnect();
      } catch {
        // Already disconnected
      }
      try {
        whooshFilter.disconnect();
      } catch {
        // Already disconnected
      }
      try {
        whooshEnv.disconnect();
      } catch {
        // Already disconnected
      }
    };

    // Stage 2 — Crisp Mechanical Detent (locks cleanly at t = 55ms, D6 -> D4)
    const detentStart = now + ROTARY_DETENT_SPEC.detentDelaySec;
    const detentOsc = ctx.createOscillator();
    detentOsc.type = 'triangle';
    detentOsc.frequency.setValueAtTime(ROTARY_DETENT_SPEC.detentStartHz, detentStart);
    detentOsc.frequency.exponentialRampToValueAtTime(
      ROTARY_DETENT_SPEC.detentEndHz,
      detentStart + ROTARY_DETENT_SPEC.detentPitchRampSec
    );

    const detentFilter = ctx.createBiquadFilter();
    detentFilter.type = 'lowpass';
    detentFilter.frequency.setValueAtTime(ROTARY_DETENT_SPEC.detentLowpassHz, detentStart);
    detentFilter.Q.setValueAtTime(ROTARY_DETENT_SPEC.detentLowpassQ, detentStart);

    const detentEnv = ctx.createGain();
    detentEnv.gain.setValueAtTime(floor, detentStart);
    detentEnv.gain.linearRampToValueAtTime(
      detentPeak,
      detentStart + ROTARY_DETENT_SPEC.detentAttackSec
    );
    detentEnv.gain.exponentialRampToValueAtTime(
      floor,
      detentStart + ROTARY_DETENT_SPEC.detentDecaySec
    );

    detentOsc.connect(detentFilter).connect(detentEnv).connect(bus);
    detentOsc.onended = () => {
      detentOsc.onended = null;
      try {
        detentOsc.disconnect();
      } catch {
        // Already disconnected
      }
      try {
        detentFilter.disconnect();
      } catch {
        // Already disconnected
      }
      try {
        detentEnv.disconnect();
      } catch {
        // Already disconnected
      }
    };

    whooshSrc.start(now);
    whooshSrc.stop(now + ROTARY_DETENT_SPEC.whooshStopSec);
    detentOsc.start(detentStart);
    detentOsc.stop(detentStart + ROTARY_DETENT_SPEC.detentStopSec);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.background.dispose();

    try {
      this.interactionDryGain?.disconnect();
      this.interactionReverbGain?.disconnect();
      this.interactionDelayGain?.disconnect();
      this.detentCompressor?.disconnect();
      this.detentMasterGain?.disconnect();
    } catch {
      // Already disconnected
    }
    this.interactionDryGain = null;
    this.interactionReverbGain = null;
    this.interactionDelayGain = null;
    this.detentCompressor = null;
    this.detentMasterGain = null;
    this.whooshNoiseBuffer = null;
    this.built = false;
  }
}
