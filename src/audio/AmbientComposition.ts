import { AudioEngine } from './AudioEngine';
import {
  AMBIENT_BED_TRIM_GAIN,
  GLOBAL_SONIC_PROFILE,
  INTERACTION_SFX_TRIM_GAIN,
  computePanFromPointer,
  computeScrollModulation,
  isCooldownElapsed,
  shouldPlayRouteFallbackClick,
  type InteractionSnapshot,
} from './types';

interface FoundationVoice {
  voiceGain: GainNode;
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  lfo: OscillatorNode;
  lfoDepth: GainNode;
  baseWeight: number;
  baseLfoHz: number;
}

interface AtmosphereVoice {
  voiceGain: GainNode;
  osc: OscillatorNode;
  lfo: OscillatorNode;
  lfoDepth: GainNode;
  panner: StereoPannerNode | null;
  baseWeight: number;
  basePan: number;
  baseLfoHz: number;
}

const MIN_HOVER_INTERVAL_MS = 260;
const MIN_CLICK_INTERVAL_MS = 140;
const MIN_CERT_CLICK_INTERVAL_MS = 85;

/**
 * Generates the original warm loopable pink-filtered organic noise buffer
 * for Layer C atmospheric air (never harsh static).
 */
function createOrganicNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = sampleRate * 4;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const out = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  let seed = 918273;

  for (let i = 0; i < length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    const white = (seed - 1) / 1073741823.5 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    out[i] = pink * 0.045;
  }

  return buffer;
}

/**
 * Original 4-layer generative ambient composition restored to its earlier
 * sonic identity, with a dedicated `ambientBedGain` trim (-1.2 dB ≈ 0.87)
 * applied ONLY to continuous background Layers A/B/C so extended listening
 * feels comfortable while Layer D interaction-driven audio keeps its full
 * original presence (1.0).
 */
export class AmbientComposition {
  private readonly engine: AudioEngine;
  private built = false;
  private disposed = false;

  // Layer A nodes
  private foundationBus: GainNode | null = null;
  private foundationFilter: BiquadFilterNode | null = null;
  private foundationVoices: FoundationVoice[] = [];

  // Layer B nodes
  private atmosphereBus: GainNode | null = null;
  private atmosphereFilter: BiquadFilterNode | null = null;
  private atmosphereVoices: AtmosphereVoice[] = [];

  // Layer C nodes
  private textureSource: AudioBufferSourceNode | null = null;
  private textureFilter: BiquadFilterNode | null = null;
  private textureBus: GainNode | null = null;
  private texturePulseGain: GainNode | null = null;
  private texturePulseLfo: OscillatorNode | null = null;
  private texturePulseDepth: GainNode | null = null;

  // Independent ambient bed & user interaction SFX gain controls
  private ambientTrimNodes: GainNode[] = [];
  private interactionDryGain: GainNode | null = null;
  private interactionReverbGain: GainNode | null = null;
  private interactionDelayGain: GainNode | null = null;

  // Layer D generative timer & interaction timestamps
  private generativeTimer: number | null = null;
  private noteStep = 0;
  private lastHoverAtMs = 0;
  private lastClickAtMs = 0;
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

    // Split ambient bed into dedicated EQ'd dry, reverb, and delay taps.
    // Applied EXCLUSIVELY to continuous background Layers A/B/C — Layer D
    // interaction audio bypasses these completely and remains untouched.
    const bedDry = ctx.createGain();
    bedDry.gain.setValueAtTime(1.0, now);
    const bedReverb = ctx.createGain();
    bedReverb.gain.setValueAtTime(1.0, now);
    const bedDelay = ctx.createGain();
    bedDelay.gain.setValueAtTime(1.0, now);

    // Gentle dry high-pass (62Hz) + low-mid mud dip (165Hz, -4.5dB) + soft airy shelf (2.8kHz, +1.5dB)
    const bedDryHp = ctx.createBiquadFilter();
    bedDryHp.type = 'highpass';
    bedDryHp.frequency.setValueAtTime(62, now);
    bedDryHp.Q.setValueAtTime(0.7, now);

    const bedMudCut = ctx.createBiquadFilter();
    bedMudCut.type = 'peaking';
    bedMudCut.frequency.setValueAtTime(165, now);
    bedMudCut.Q.setValueAtTime(0.9, now);
    bedMudCut.gain.setValueAtTime(-4.5, now);

    const bedAirShelf = ctx.createBiquadFilter();
    bedAirShelf.type = 'highshelf';
    bedAirShelf.frequency.setValueAtTime(2800, now);
    bedAirShelf.gain.setValueAtTime(1.5, now);

    bedDry.connect(bedDryHp).connect(bedMudCut).connect(bedAirShelf);
    this.engine.connectOutput(bedAirShelf, { dry: true, reverb: false, delay: false });

    // Stronger high-pass (125Hz) on reverb & delay sends stops low-end tail accumulation
    const bedReverbHp = ctx.createBiquadFilter();
    bedReverbHp.type = 'highpass';
    bedReverbHp.frequency.setValueAtTime(125, now);
    bedReverbHp.Q.setValueAtTime(0.7, now);
    bedReverb.connect(bedReverbHp);
    this.engine.connectOutput(bedReverbHp, { dry: false, reverb: true, delay: false });

    const bedDelayHp = ctx.createBiquadFilter();
    bedDelayHp.type = 'highpass';
    bedDelayHp.frequency.setValueAtTime(140, now);
    bedDelayHp.Q.setValueAtTime(0.7, now);
    bedDelay.connect(bedDelayHp);
    this.engine.connectOutput(bedDelayHp, { dry: false, reverb: false, delay: true });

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

    // ------------------------------------------------------------------
    // Layer A — Warm Airy Foundation (routed through ambient EQ & 0.87 trim)
    // ------------------------------------------------------------------
    const foundationFilter = ctx.createBiquadFilter();
    foundationFilter.type = 'lowpass';
    foundationFilter.frequency.setValueAtTime(profile.padFilterHz, now);
    foundationFilter.Q.setValueAtTime(profile.padFilterQ, now);
    this.foundationFilter = foundationFilter;

    // Silky 2.4s attack bloom prevents abrupt drone entry
    const foundationBus = ctx.createGain();
    foundationBus.gain.setValueAtTime(0.0001, now);
    foundationBus.gain.linearRampToValueAtTime(profile.foundationLevel, now + 2.4);
    foundationBus.connect(foundationFilter);
    this.foundationBus = foundationBus;

    const foundationTrim = ctx.createGain();
    foundationTrim.gain.setValueAtTime(AMBIENT_BED_TRIM_GAIN, now);
    this.ambientTrimNodes.push(foundationTrim);
    foundationFilter.connect(foundationTrim);
    foundationTrim.connect(bedDry);
    foundationTrim.connect(bedReverb);
    foundationTrim.connect(bedDelay);

    // Balanced airy weights favor upper warmth instead of heavy lowest tone
    const fWeights = [0.16, 0.24, 0.3, 0.3];
    // Ultra-subtle analog warmth (±1.1 cents) eliminates throbbing oscillator beating
    const detuneCents = [-1.1, 1.1];
    this.foundationVoices = profile.foundationFreqs.map((freq, idx) => {
      const voiceGain = ctx.createGain();
      const baseWeight = fWeights[idx] ?? 0.25;
      voiceGain.gain.setValueAtTime(baseWeight, now);
      voiceGain.connect(foundationBus);

      const baseLfoHz = 0.046 + idx * 0.013;
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(baseLfoHz * profile.lfoRateMultiplier, now);
      // Restrained breathing depth keeps sustained harmony serene and stable
      lfoDepth.gain.setValueAtTime(0.018, now);
      lfo.connect(lfoDepth).connect(voiceGain.gain);
      lfo.start(now);

      const oscA = ctx.createOscillator();
      const oscAGain = ctx.createGain();
      oscA.type = 'sine';
      oscA.frequency.setValueAtTime(freq, now);
      oscA.detune.setValueAtTime(detuneCents[0] * (idx % 2 === 0 ? 1 : -1), now);
      oscAGain.gain.setValueAtTime(0.64, now);
      oscA.connect(oscAGain).connect(voiceGain);
      oscA.start(now);

      const oscB = ctx.createOscillator();
      const oscBGain = ctx.createGain();
      // Pure sine throughout Layer A eliminates hollow low-mid buzz
      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(freq, now);
      oscB.detune.setValueAtTime(detuneCents[1] * (idx % 2 === 0 ? 1 : -1), now);
      oscBGain.gain.setValueAtTime(0.36, now);
      oscB.connect(oscBGain).connect(voiceGain);
      oscB.start(now);

      return { voiceGain, oscA, oscB, lfo, lfoDepth, baseWeight, baseLfoHz };
    });

    // ------------------------------------------------------------------
    // Layer B — Airy Ethereal Atmosphere (3 pure sine upper voices)
    // ------------------------------------------------------------------
    const atmosphereFilter = ctx.createBiquadFilter();
    atmosphereFilter.type = 'lowpass';
    atmosphereFilter.frequency.setValueAtTime(2800, now);
    atmosphereFilter.Q.setValueAtTime(0.65, now);
    this.atmosphereFilter = atmosphereFilter;

    // Gentle highpass keeps upper shimmer cleanly separated from Layer A warmth
    const atmosphereHp = ctx.createBiquadFilter();
    atmosphereHp.type = 'highpass';
    atmosphereHp.frequency.setValueAtTime(280, now);
    atmosphereHp.Q.setValueAtTime(0.7, now);

    // Silky 3.0s attack bloom for weightless ambient entry
    const atmosphereBus = ctx.createGain();
    atmosphereBus.gain.setValueAtTime(0.0001, now);
    atmosphereBus.gain.linearRampToValueAtTime(profile.atmosphereLevel, now + 3.0);
    atmosphereBus.connect(atmosphereHp).connect(atmosphereFilter);
    this.atmosphereBus = atmosphereBus;

    const atmosphereTrim = ctx.createGain();
    atmosphereTrim.gain.setValueAtTime(AMBIENT_BED_TRIM_GAIN, now);
    this.ambientTrimNodes.push(atmosphereTrim);
    atmosphereFilter.connect(atmosphereTrim);
    atmosphereTrim.connect(bedReverb);
    atmosphereTrim.connect(bedDelay);

    const aWeights = [0.34, 0.34, 0.32];
    const aPans = [-0.52, 0.08, 0.54];
    this.atmosphereVoices = profile.atmosphereFreqs.map((freq, idx) => {
      const voiceGain = ctx.createGain();
      const baseWeight = aWeights[idx] ?? 0.33;
      voiceGain.gain.setValueAtTime(baseWeight * 0.62, now);

      let panner: StereoPannerNode | null = null;
      if (this.engine.hasStereoPanner) {
        panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(aPans[idx] * profile.stereoWidth, now);
        voiceGain.connect(panner).connect(atmosphereBus);
      } else {
        voiceGain.connect(atmosphereBus);
      }

      const baseLfoHz = 0.026 + idx * 0.011;
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(baseLfoHz * profile.lfoRateMultiplier, now);
      lfoDepth.gain.setValueAtTime(baseWeight * 0.24, now);
      lfo.connect(lfoDepth).connect(voiceGain.gain);
      lfo.start(now);

      const osc = ctx.createOscillator();
      // Pure warm sine upper voices for serene luminous clarity (never edgy/eerie)
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(idx === 1 ? 1.8 : -1.6, now);
      osc.connect(voiceGain);
      osc.start(now);

      return {
        voiceGain,
        osc,
        lfo,
        lfoDepth,
        panner,
        baseWeight,
        basePan: aPans[idx] ?? 0,
        baseLfoHz,
      };
    });

    // ------------------------------------------------------------------
    // Layer C — Soft Airy Silk Texture (gentle high-air atmosphere)
    // ------------------------------------------------------------------
    const textureFilter = ctx.createBiquadFilter();
    textureFilter.type = 'bandpass';
    textureFilter.frequency.setValueAtTime(profile.textureFilterHz, now);
    textureFilter.Q.setValueAtTime(0.85, now);
    this.textureFilter = textureFilter;

    const texturePulseGain = ctx.createGain();
    texturePulseGain.gain.setValueAtTime(0.9, now);
    this.texturePulseGain = texturePulseGain;

    // Silky 3.2s attack bloom for gentle air bed
    const textureBus = ctx.createGain();
    textureBus.gain.setValueAtTime(0.0001, now);
    textureBus.gain.linearRampToValueAtTime(profile.textureLevel, now + 3.2);
    this.textureBus = textureBus;

    const texturePulseLfo = ctx.createOscillator();
    const texturePulseDepth = ctx.createGain();
    texturePulseLfo.type = 'sine';
    texturePulseLfo.frequency.setValueAtTime(profile.texturePulseHz, now);
    texturePulseDepth.gain.setValueAtTime(profile.texturePulseDepth * 0.42, now);
    texturePulseLfo.connect(texturePulseDepth).connect(texturePulseGain.gain);
    texturePulseLfo.start(now);
    this.texturePulseLfo = texturePulseLfo;
    this.texturePulseDepth = texturePulseDepth;

    const textureSource = ctx.createBufferSource();
    textureSource.buffer = createOrganicNoiseBuffer(ctx);
    textureSource.loop = true;
    textureSource.connect(textureFilter).connect(texturePulseGain).connect(textureBus);
    textureSource.start(now);
    this.textureSource = textureSource;

    const textureTrim = ctx.createGain();
    textureTrim.gain.setValueAtTime(AMBIENT_BED_TRIM_GAIN, now);
    this.ambientTrimNodes.push(textureTrim);
    textureBus.connect(textureTrim);
    textureTrim.connect(bedReverb);

    this.built = true;
    this.engine.setSpaceParameters({
      reverbSend: profile.reverbSend,
      delaySend: profile.delaySend,
      delayTimeSec: profile.delayTimeSec,
      delayFeedback: profile.delayFeedback,
      timeConstSec: 0.05,
    });
    this.scheduleNextGenerativeAccent();
    return true;
  }

  private clearGenerativeTimer() {
    if (this.generativeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.generativeTimer);
      this.generativeTimer = null;
    }
  }

  private scheduleNextGenerativeAccent() {
    this.clearGenerativeTimer();
    if (this.disposed || typeof window === 'undefined') return;

    const profile = GLOBAL_SONIC_PROFILE;
    const span = Math.max(1, profile.generativeIntervalMaxSec - profile.generativeIntervalMinSec);
    const delayMs = Math.round((profile.generativeIntervalMinSec + Math.random() * span) * 1000);

    this.generativeTimer = window.setTimeout(() => {
      this.generativeTimer = null;
      if (this.disposed) return;
      if (this.engine.isRunning) {
        this.playGenerativeAccent();
      }
      this.scheduleNextGenerativeAccent();
    }, delayMs);
  }

  /**
   * Handles route changes without changing ANY background music parameter,
   * oscillator frequency, filter, delay time, or reverb setting.
   * For browser Back/Forward navigation (no recent click), reuses the exact
   * existing triggerClickAccent() interaction sound once.
   */
  handleNavigationChange() {
    if (!this.engine.isRunning) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (shouldPlayRouteFallbackClick(this.lastClickAtMs, nowMs)) {
      this.triggerClickAccent(0);
    }
  }

  setAmbientTrimGain(gain: number) {
    const ctx = this.engine.context;
    if (!ctx || this.disposed) return;
    const safe = Math.max(0, Math.min(1.5, Number.isFinite(gain) ? gain : AMBIENT_BED_TRIM_GAIN));
    const now = ctx.currentTime;
    for (const node of this.ambientTrimNodes) {
      node.gain.setTargetAtTime(safe, now, 0.08);
    }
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
    const now = ctx.currentTime;
    const activeFast = Math.max(snapshot.scrollVelocity, snapshot.dragVelocity) > 0.08;
    const tc = activeFast ? 0.11 : 0.3;

    this.foundationFilter?.frequency.setTargetAtTime(mod.padFilterHz, now, tc);
    this.atmosphereBus?.gain.setTargetAtTime(
      profile.atmosphereLevel * mod.atmosphereGainScale,
      now,
      Math.max(0.2, tc)
    );
    this.textureBus?.gain.setTargetAtTime(
      profile.textureLevel * mod.textureGainScale,
      now,
      Math.max(0.18, tc)
    );
    this.textureFilter?.frequency.setTargetAtTime(mod.textureFilterHz, now, Math.max(0.14, tc));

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

  // --------------------------------------------------------------------
  // Layer D — Interactive & Generative Harmonic Elements (full 1.0 gain!)
  // --------------------------------------------------------------------

  private pickScaleFrequency(offset = 0): number {
    const scale = GLOBAL_SONIC_PROFILE.accentScaleHz;
    const idx = Math.abs(this.noteStep + offset) % scale.length;
    this.noteStep = (this.noteStep + 1 + (Math.random() > 0.65 ? 1 : 0)) % scale.length;
    return scale[idx] ?? 440;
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

  private playSoftHarmonicNote(options: {
    freq: number;
    durationSec: number;
    attackSec: number;
    gainPeak: number;
    pan?: number;
    overtoneRatio?: number;
    overtoneGain?: number;
    dry?: boolean;
    reverb?: boolean;
    delay?: boolean;
    isUserInteraction?: boolean;
  }) {
    const ctx = this.engine.context;
    if (!ctx || !this.engine.isRunning) return;

    const now = ctx.currentTime;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(options.gainPeak, now + Math.max(0.014, options.attackSec));
    env.gain.exponentialRampToValueAtTime(0.0001, now + options.durationSec);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(3200, options.freq * 3.6), now);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(420, options.freq * 1.55),
      now + options.durationSec
    );

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(options.freq, now);
    osc.connect(filter);

    let overtone: OscillatorNode | null = null;
    if (options.overtoneRatio && options.overtoneGain) {
      overtone = ctx.createOscillator();
      const oGain = ctx.createGain();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(options.freq * options.overtoneRatio, now);
      oGain.gain.setValueAtTime(options.overtoneGain, now);
      overtone.connect(oGain).connect(filter);
    }

    const routing = {
      dry: options.dry ?? true,
      reverb: options.reverb ?? true,
      delay: options.delay ?? true,
      isUserInteraction: options.isUserInteraction ?? false,
    };

    if (this.engine.hasStereoPanner && typeof options.pan === 'number') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(options.pan, now);
      filter.connect(env).connect(panner);
      this.routeLayerDOutput(panner, routing);
    } else {
      filter.connect(env);
      this.routeLayerDOutput(env, routing);
    }

    osc.start(now);
    osc.stop(now + options.durationSec + 0.06);
    if (overtone) {
      overtone.start(now);
      overtone.stop(now + options.durationSec + 0.06);
    }
  }

  private playGenerativeAccent() {
    const freq = this.pickScaleFrequency();
    const pan = (Math.random() - 0.5) * 0.72 * GLOBAL_SONIC_PROFILE.stereoWidth;
    this.playSoftHarmonicNote({
      freq,
      durationSec: 3.4 + Math.random() * 1.4,
      attackSec: 0.45 + Math.random() * 0.35,
      gainPeak: 0.056,
      pan,
      overtoneRatio: 2.0,
      overtoneGain: 0.14,
      dry: false,
      reverb: true,
      delay: true,
      isUserInteraction: false,
    });
  }

  triggerHoverAccent(pointerXNorm = 0) {
    if (!this.engine.isRunning) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastHoverAtMs, nowMs, MIN_HOVER_INTERVAL_MS)) return;
    this.lastHoverAtMs = nowMs;

    const freq = this.pickScaleFrequency(1);
    this.playSoftHarmonicNote({
      freq,
      durationSec: 1.45,
      attackSec: 0.065,
      gainPeak: 0.036,
      pan: pointerXNorm * 0.35,
      overtoneRatio: 2.0,
      overtoneGain: 0.1,
      dry: true,
      reverb: true,
      delay: true,
      isUserInteraction: true,
    });
  }

  triggerClickAccent(pointerXNorm = 0) {
    if (!this.engine.isRunning) return;
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (!isCooldownElapsed(this.lastClickAtMs, nowMs, MIN_CLICK_INTERVAL_MS)) return;
    this.lastClickAtMs = nowMs;

    const freq = this.pickScaleFrequency(2);
    this.playSoftHarmonicNote({
      freq,
      durationSec: 1.15,
      attackSec: 0.018,
      gainPeak: 0.052,
      pan: pointerXNorm * 0.28,
      overtoneRatio: 1.5,
      overtoneGain: 0.15,
      dry: true,
      reverb: true,
      delay: true,
      isUserInteraction: true,
    });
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
    this.clearGenerativeTimer();

    this.foundationVoices.forEach((v) => {
      try {
        v.oscA.stop();
        v.oscB.stop();
        v.lfo.stop();
        v.oscA.disconnect();
        v.oscB.disconnect();
        v.lfo.disconnect();
        v.lfoDepth.disconnect();
        v.voiceGain.disconnect();
      } catch {
        // Already stopped
      }
    });
    this.atmosphereVoices.forEach((v) => {
      try {
        v.osc.stop();
        v.lfo.stop();
        v.osc.disconnect();
        v.lfo.disconnect();
        v.lfoDepth.disconnect();
        v.panner?.disconnect();
        v.voiceGain.disconnect();
      } catch {
        // Already stopped
      }
    });
    try {
      this.textureSource?.stop();
      this.textureSource?.disconnect();
      this.texturePulseLfo?.stop();
      this.texturePulseLfo?.disconnect();
      this.texturePulseDepth?.disconnect();
      this.texturePulseGain?.disconnect();
      this.textureFilter?.disconnect();
      this.textureBus?.disconnect();
    } catch {
      // Already stopped
    }

    this.ambientTrimNodes = [];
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
    this.foundationVoices = [];
    this.atmosphereVoices = [];
    this.foundationBus = null;
    this.foundationFilter = null;
    this.atmosphereBus = null;
    this.atmosphereFilter = null;
    this.textureSource = null;
    this.textureFilter = null;
    this.textureBus = null;
    this.texturePulseGain = null;
    this.texturePulseLfo = null;
    this.texturePulseDepth = null;
    this.built = false;
  }
}
