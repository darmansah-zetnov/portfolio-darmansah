import { clampRange } from './types';

const MASTER_GAIN_FLOOR = 0.0001;
const MASTER_GAIN_ACTIVE = 0.42;
const TOGGLE_FADE_IN_SEC = 2.45;
const TOGGLE_FADE_OUT_SEC = 2.15;
const TAB_HIDE_FADE_SEC = 0.24;

const REVERB_DURATION_SEC = 1.85;
const REVERB_DECAY_POWER = 2.65;

/**
 * Creates the original soft, warm procedural stereo reverb impulse response
 * once per AudioContext so the space feels like a dark architectural room.
 */
function createWarmImpulseResponse(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * REVERB_DURATION_SEC));
  const buffer = ctx.createBuffer(2, length, sampleRate);

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    let seed = ch === 0 ? 13379 : 49217;
    const nextRand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 1073741823.5 - 1;
    };

    for (let i = 0; i < length; i += 1) {
      const t = i / length;
      const envelope = Math.pow(1 - t, REVERB_DECAY_POWER);
      const attack = t < 0.007 ? t / 0.007 : 1;
      const raw = nextRand();
      const damp = 0.18 + (1 - t) * 0.28;
      lp += damp * (raw - lp);
      data[i] = lp * envelope * attack * 0.9;
    }
  }

  return buffer;
}

/**
 * Generates a short deterministic stereo white-noise buffer once per AudioContext
 * for crisp physical micro-impulses (ceramic detent click, soft aperture air).
 */
function createSoftNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const sampleRate = ctx.sampleRate || 44100;
  const length = Math.max(1, Math.floor(sampleRate * 0.65));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 918273;
  for (let i = 0; i < length; i += 1) {
    seed = (seed * 16807) % 2147483647;
    data[i] = (seed - 1) / 1073741823.5 - 1;
  }
  return buffer;
}

/**
 * Manages a single shared Web Audio API AudioContext, safety dynamics limiter,
 * gentle high-frequency comfort smoothing, shared warm stereo ConvolverNode
 * reverb, cross-feedback stereo DelayNode, smooth gain ramps, visibility
 * suspension, and full cleanup.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private dryBus: GainNode | null = null;
  private reverbSendBus: GainNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private delaySendBus: GainNode | null = null;
  private delayL: DelayNode | null = null;
  private delayR: DelayNode | null = null;
  private feedbackL: GainNode | null = null;
  private feedbackR: GainNode | null = null;
  private globalPanNode: StereoPannerNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private enabled = false;
  private tabHidden = false;
  private suspendTimer: number | null = null;
  private stateChangeHandler: (() => void) | null = null;
  private rampTargetGain = MASTER_GAIN_FLOOR;
  private rampEndsAtCtxTime = 0;
  private graphReady = false;
  private disposed = false;

  get context(): AudioContext | null {
    return this.ctx;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  get isTabHidden(): boolean {
    return this.tabHidden;
  }

  get isRunning(): boolean {
    return Boolean(
      this.ctx &&
        this.enabled &&
        !this.tabHidden &&
        !this.disposed &&
        this.ctx.state === 'running'
    );
  }

  get hasStereoPanner(): boolean {
    return Boolean(this.ctx && typeof this.ctx.createStereoPanner === 'function');
  }

  getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx || this.disposed) return null;
    if (!this.noiseBuffer) {
      this.noiseBuffer = createSoftNoiseBuffer(this.ctx);
    }
    return this.noiseBuffer;
  }

  /**
   * Initializes the AudioContext strictly inside an explicit user gesture path.
   */
  ensureInitialized(): AudioContext | null {
    if (this.disposed || typeof window === 'undefined') return null;
    if (this.ctx && this.graphReady) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const onStateChange = () => {
        if (this.disposed || !this.ctx) return;
        // Never interrupt an active fade-in or already-ramped running state
        if (this.ctx.state === 'running' && this.enabled && !this.tabHidden) {
          const alreadyHeadingActive =
            this.rampTargetGain >= MASTER_GAIN_ACTIVE * 0.99 &&
            (this.ctx.currentTime < this.rampEndsAtCtxTime + 0.05 ||
              (this.masterGain?.gain.value ?? 0) >= MASTER_GAIN_ACTIVE * 0.95);
          if (!alreadyHeadingActive) {
            this.rampMaster(MASTER_GAIN_ACTIVE, TOGGLE_FADE_IN_SEC, false);
          }
        }
      };
      this.stateChangeHandler = onStateChange;
      ctx.addEventListener?.('statechange', onStateChange);

      // Gentle listening-comfort high shelf keeps crystalline transients silky without harshness
      const comfortShelf = ctx.createBiquadFilter();
      comfortShelf.type = 'highshelf';
      comfortShelf.frequency.setValueAtTime(5400, ctx.currentTime);
      comfortShelf.gain.setValueAtTime(-2.4, ctx.currentTime);

      // Gentle master limiter prevents sudden volume spikes or clipping
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.setValueAtTime(-12, ctx.currentTime);
      limiter.knee.setValueAtTime(24, ctx.currentTime);
      limiter.ratio.setValueAtTime(4, ctx.currentTime);
      limiter.attack.setValueAtTime(0.008, ctx.currentTime);
      limiter.release.setValueAtTime(0.24, ctx.currentTime);

      comfortShelf.connect(limiter).connect(ctx.destination);
      this.limiter = limiter;

      // Original master output level (full clarity for interaction-driven audio)
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(MASTER_GAIN_FLOOR, ctx.currentTime);
      masterGain.connect(comfortShelf);
      this.masterGain = masterGain;

      // Subtle master stereo drift node driven by desktop pointer
      let preMasterTarget: AudioNode = masterGain;
      if (typeof ctx.createStereoPanner === 'function') {
        const pan = ctx.createStereoPanner();
        pan.pan.setValueAtTime(0, ctx.currentTime);
        pan.connect(masterGain);
        this.globalPanNode = pan;
        preMasterTarget = pan;
      }

      // Main dry summing bus
      const dryBus = ctx.createGain();
      dryBus.gain.setValueAtTime(0.92, ctx.currentTime);
      dryBus.connect(preMasterTarget);
      this.dryBus = dryBus;

      // Shared warm stereo ConvolverNode reverb bus (original 2.1s space)
      const reverbSendBus = ctx.createGain();
      reverbSendBus.gain.setValueAtTime(0.42, ctx.currentTime);
      this.reverbSendBus = reverbSendBus;

      const reverbPreFilter = ctx.createBiquadFilter();
      reverbPreFilter.type = 'lowpass';
      reverbPreFilter.frequency.setValueAtTime(2400, ctx.currentTime);

      const convolver = ctx.createConvolver();
      convolver.buffer = createWarmImpulseResponse(ctx);

      const reverbWetGain = ctx.createGain();
      reverbWetGain.gain.setValueAtTime(0.62, ctx.currentTime);
      this.reverbWetGain = reverbWetGain;

      reverbSendBus
        .connect(reverbPreFilter)
        .connect(convolver)
        .connect(reverbWetGain)
        .connect(preMasterTarget);

      // Shared cross-feedback stereo DelayNode echo bus (original timing & ±0.62 width)
      const delaySendBus = ctx.createGain();
      delaySendBus.gain.setValueAtTime(0.26, ctx.currentTime);
      this.delaySendBus = delaySendBus;

      const delayL = ctx.createDelay(0.8);
      const delayR = ctx.createDelay(0.8);
      delayL.delayTime.setValueAtTime(0.26, ctx.currentTime);
      delayR.delayTime.setValueAtTime(0.278, ctx.currentTime);
      this.delayL = delayL;
      this.delayR = delayR;

      const feedbackL = ctx.createGain();
      const feedbackR = ctx.createGain();
      feedbackL.gain.setValueAtTime(0.28, ctx.currentTime);
      feedbackR.gain.setValueAtTime(0.28, ctx.currentTime);
      this.feedbackL = feedbackL;
      this.feedbackR = feedbackR;

      const wetFilterL = ctx.createBiquadFilter();
      const wetFilterR = ctx.createBiquadFilter();
      wetFilterL.type = 'lowpass';
      wetFilterR.type = 'lowpass';
      wetFilterL.frequency.setValueAtTime(2500, ctx.currentTime);
      wetFilterR.frequency.setValueAtTime(2250, ctx.currentTime);

      const wetGainL = ctx.createGain();
      const wetGainR = ctx.createGain();
      wetGainL.gain.setValueAtTime(0.4, ctx.currentTime);
      wetGainR.gain.setValueAtTime(0.4, ctx.currentTime);

      if (typeof ctx.createStereoPanner === 'function') {
        const panL = ctx.createStereoPanner();
        const panR = ctx.createStereoPanner();
        panL.pan.setValueAtTime(-0.62, ctx.currentTime);
        panR.pan.setValueAtTime(0.62, ctx.currentTime);
        delayL.connect(wetFilterL).connect(panL).connect(wetGainL).connect(masterGain);
        delayR.connect(wetFilterR).connect(panR).connect(wetGainR).connect(masterGain);
      } else {
        delayL.connect(wetFilterL).connect(wetGainL).connect(masterGain);
        delayR.connect(wetFilterR).connect(wetGainR).connect(masterGain);
      }

      wetFilterL.connect(feedbackL).connect(delayR);
      wetFilterR.connect(feedbackR).connect(delayL);

      delaySendBus.connect(delayL);
      delaySendBus.connect(delayR);

      this.graphReady = true;
      return ctx;
    } catch {
      this.graphReady = false;
      return null;
    }
  }

  private clearSuspendTimer() {
    if (this.suspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  private rampMaster(targetGain: number, durationSec: number, suspendAfter: boolean) {
    const ctx = this.ctx;
    const masterGain = this.masterGain;
    if (!ctx || !masterGain || this.disposed) return;

    this.clearSuspendTimer();
    const now = ctx.currentTime;
    const startVal = Math.max(MASTER_GAIN_FLOOR, masterGain.gain.value);
    const endVal = Math.max(MASTER_GAIN_FLOOR, targetGain);
    const safeDur = Math.max(0.08, durationSec);

    this.rampTargetGain = endVal;
    this.rampEndsAtCtxTime = now + safeDur;

    // Safely release any in-flight curve before scheduling the new S-curve
    try {
      const param = masterGain.gain as AudioParam & {
        cancelAndHoldAtTime?: (time: number) => AudioParam;
      };
      if (typeof param.cancelAndHoldAtTime === 'function') {
        param.cancelAndHoldAtTime(now);
      } else {
        param.cancelScheduledValues(now);
        param.setValueAtTime(startVal, now);
      }
    } catch {
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setValueAtTime(startVal, now);
    }

    // Smooth S-curve (Hann/cosine ease) eliminates the sudden late spike of
    // exponential ramps so SOUND ON blooms and SOUND OFF exhales cinematically.
    const steps = 32;
    const curve = new Float32Array(steps);
    for (let i = 0; i < steps; i += 1) {
      const t = i / (steps - 1);
      const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
      curve[i] = Math.max(MASTER_GAIN_FLOOR, startVal + (endVal - startVal) * eased);
    }
    try {
      masterGain.gain.setValueCurveAtTime(curve, now + 0.002, safeDur);
    } catch {
      masterGain.gain.linearRampToValueAtTime(endVal, now + safeDur);
    }

    if (suspendAfter) {
      this.suspendTimer = window.setTimeout(() => {
        this.suspendTimer = null;
        if ((!this.enabled || this.tabHidden) && this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      }, Math.round(safeDur * 1000) + 140);
    }
  }

  async setEnabled(nextEnabled: boolean): Promise<boolean> {
    if (this.disposed) return false;
    this.enabled = nextEnabled;

    if (nextEnabled) {
      const ctx = this.ensureInitialized();
      if (!ctx) return false;
      this.clearSuspendTimer();
      if (!this.tabHidden) {
        // Schedule the cinematic S-curve BEFORE awaiting resume so statechange
        // sees the active target and never snaps or double-triggers the ramp.
        this.rampMaster(MASTER_GAIN_ACTIVE, TOGGLE_FADE_IN_SEC, false);
        if (ctx.state === 'suspended') {
          try {
            await ctx.resume();
          } catch {
            // Browser blocked resume; stay cleanly muted until next gesture
          }
        }
      }
      return true;
    }

    if (this.ctx && this.masterGain) {
      this.rampMaster(MASTER_GAIN_FLOOR, TOGGLE_FADE_OUT_SEC, true);
    }
    return false;
  }

  setTabHidden(hidden: boolean) {
    this.tabHidden = hidden;
    if (!this.ctx || !this.masterGain || this.disposed) return;

    if (hidden) {
      this.rampMaster(MASTER_GAIN_FLOOR, TAB_HIDE_FADE_SEC, true);
    } else if (this.enabled) {
      this.clearSuspendTimer();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.rampMaster(MASTER_GAIN_ACTIVE, TOGGLE_FADE_IN_SEC * 0.85, false);
    }
  }

  recoverIfSuspended() {
    if (!this.enabled || this.tabHidden || this.disposed) return;
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  }

  private currentDelayBase = 0.26;

  setSpaceParameters(params: {
    reverbSend: number;
    delaySend: number;
    delayTimeSec: number;
    delayFeedback: number;
    timeConstSec?: number;
  }) {
    const ctx = this.ctx;
    if (!ctx || this.disposed) return;
    const now = ctx.currentTime;
    const tc = params.timeConstSec ?? 0.45;

    this.reverbSendBus?.gain.setTargetAtTime(clampRange(params.reverbSend, 0.05, 0.85), now, tc);
    this.delaySendBus?.gain.setTargetAtTime(clampRange(params.delaySend, 0.05, 0.65), now, tc);
    const delayBase = clampRange(params.delayTimeSec, 0.12, 0.55);
    // Keep delay line pitch-stable unless base delay actually changes
    if (Math.abs(delayBase - this.currentDelayBase) > 0.002) {
      this.currentDelayBase = delayBase;
      this.delayL?.delayTime.setTargetAtTime(delayBase, now, Math.max(0.25, tc));
      this.delayR?.delayTime.setTargetAtTime(delayBase + 0.018, now, Math.max(0.25, tc));
    }
    const fb = clampRange(params.delayFeedback, 0.05, 0.52);
    this.feedbackL?.gain.setTargetAtTime(fb, now, tc);
    this.feedbackR?.gain.setTargetAtTime(fb, now, tc);
  }

  setStereoPan(panValue: number, timeConstSec = 0.35) {
    if (!this.ctx || !this.globalPanNode || this.disposed) return;
    this.globalPanNode.pan.setTargetAtTime(
      clampRange(panValue, -0.5, 0.5),
      this.ctx.currentTime,
      timeConstSec
    );
  }

  connectOutput(node: AudioNode, options?: { dry?: boolean; reverb?: boolean; delay?: boolean }) {
    const dry = options?.dry ?? true;
    const reverb = options?.reverb ?? false;
    const delay = options?.delay ?? false;

    if (dry && this.dryBus) node.connect(this.dryBus);
    if (reverb && this.reverbSendBus) node.connect(this.reverbSendBus);
    if (delay && this.delaySendBus) node.connect(this.delaySendBus);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearSuspendTimer();

    if (this.ctx) {
      if (this.stateChangeHandler) {
        this.ctx.removeEventListener?.('statechange', this.stateChangeHandler);
        this.stateChangeHandler = null;
      }
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }

    this.masterGain = null;
    this.limiter = null;
    this.dryBus = null;
    this.reverbSendBus = null;
    this.reverbWetGain = null;
    this.delaySendBus = null;
    this.delayL = null;
    this.delayR = null;
    this.feedbackL = null;
    this.feedbackR = null;
    this.globalPanNode = null;
    this.noiseBuffer = null;
    this.graphReady = false;
  }
}
