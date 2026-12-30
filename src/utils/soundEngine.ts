/**
 * Velocity-reactive ambient-only Web Audio API synthesizer engine.
 * - Synthesizes a calm meditative ambient chord (98Hz, 146.8Hz, 196Hz, 293.6Hz)
 *   using detuned warm sine/triangle oscillators with gentle organic LFO breathing.
 * - Routes through a dynamic lowpass BiquadFilterNode (260Hz at rest -> 980Hz during active drag)
 *   and a subtle stereo DelayNode feedback loop (0.22s delay, 0.25 feedback) at master gain 0.065.
 * - Smoothly ramps gain over 800ms on toggle and suspends cleanly on tab hide.
 * - Pure ambient sound only (zero glitch, static, noise, or click effects).
 */

const CHORD_FREQUENCIES = [98, 146.8, 196, 293.6] as const;

const MASTER_GAIN_ACTIVE = 0.065;
const MASTER_GAIN_FLOOR = 0.0001;
const TOGGLE_RAMP_SEC = 0.8;

const FILTER_MIN_HZ = 260;
const FILTER_MAX_HZ = 980;

const DELAY_TIME_SEC = 0.22;
const DELAY_FEEDBACK = 0.25;

const MIN_CLICK_INTERVAL_MS = 85;

export class PortfolioSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private delaySendGain: GainNode | null = null;
  private padBus: GainNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private lfoOscillators: OscillatorNode[] = [];
  private enabled = false;
  private tabHidden = false;
  private suspendTimer: number | null = null;
  private lastVelocity = 0;
  private lastClickAtMs = 0;

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx) return this.ctx;

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master output (low, non-fatiguing gain ceiling 0.065)
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(MASTER_GAIN_FLOOR, ctx.currentTime);
    masterGain.connect(ctx.destination);
    this.masterGain = masterGain;

    // Warm dynamic lowpass filter driven by swipe/scrub velocity (260Hz -> 980Hz)
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(FILTER_MIN_HZ, ctx.currentTime);
    padFilter.Q.setValueAtTime(1.5, ctx.currentTime);
    this.padFilter = padFilter;

    // Ambient pad summing bus
    const padBus = ctx.createGain();
    padBus.gain.setValueAtTime(0.32, ctx.currentTime);
    padBus.connect(padFilter);
    this.padBus = padBus;

    // Subtle stereo DelayNode feedback loop (0.22s delay, 0.25 feedback)
    const delaySend = ctx.createGain();
    delaySend.gain.setValueAtTime(0.45, ctx.currentTime);
    this.delaySendGain = delaySend;

    const delayL = ctx.createDelay(0.6);
    const delayR = ctx.createDelay(0.6);
    delayL.delayTime.setValueAtTime(DELAY_TIME_SEC, ctx.currentTime);
    delayR.delayTime.setValueAtTime(DELAY_TIME_SEC + 0.012, ctx.currentTime);

    const feedbackL = ctx.createGain();
    const feedbackR = ctx.createGain();
    feedbackL.gain.setValueAtTime(DELAY_FEEDBACK, ctx.currentTime);
    feedbackR.gain.setValueAtTime(DELAY_FEEDBACK, ctx.currentTime);

    const wetFilterL = ctx.createBiquadFilter();
    const wetFilterR = ctx.createBiquadFilter();
    wetFilterL.type = 'lowpass';
    wetFilterR.type = 'lowpass';
    wetFilterL.frequency.setValueAtTime(2400, ctx.currentTime);
    wetFilterR.frequency.setValueAtTime(2200, ctx.currentTime);

    const wetGainL = ctx.createGain();
    const wetGainR = ctx.createGain();
    wetGainL.gain.setValueAtTime(0.36, ctx.currentTime);
    wetGainR.gain.setValueAtTime(0.36, ctx.currentTime);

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

    // Cross-feedback stereo tail
    wetFilterL.connect(feedbackL).connect(delayR);
    wetFilterR.connect(feedbackR).connect(delayL);

    delaySend.connect(delayL);
    delaySend.connect(delayR);

    // Route filtered pad both dry and into the subtle stereo delay
    padFilter.connect(masterGain);
    padFilter.connect(delaySend);

    // Synthesize meditative chord (98Hz, 146.8Hz, 196Hz, 293.6Hz) with detuned sine/triangle pairs
    const oscList: OscillatorNode[] = [];
    const lfoList: OscillatorNode[] = [];
    const voiceWeights = [0.34, 0.25, 0.24, 0.17];
    const detunePairs = [-4.5, 4.5];

    CHORD_FREQUENCIES.forEach((freq, idx) => {
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(voiceWeights[idx] ?? 0.22, ctx.currentTime);
      voiceGain.connect(padBus);

      // Slow organic LFO breathing on each harmonic voice
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.065 + idx * 0.022, ctx.currentTime);
      lfoDepth.gain.setValueAtTime(0.045, ctx.currentTime);
      lfo.connect(lfoDepth).connect(voiceGain.gain);
      lfo.start(ctx.currentTime);
      lfoList.push(lfo);

      detunePairs.forEach((detuneCents, pairIdx) => {
        const osc = ctx.createOscillator();
        const oscGain = ctx.createGain();
        osc.type = pairIdx === 0 ? 'sine' : idx >= 2 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        osc.detune.setValueAtTime(detuneCents * (idx % 2 === 0 ? 1 : -1), ctx.currentTime);
        oscGain.gain.setValueAtTime(pairIdx === 0 ? 0.62 : 0.38, ctx.currentTime);
        osc.connect(oscGain).connect(voiceGain);
        osc.start(ctx.currentTime);
        oscList.push(osc);
      });
    });

    this.oscillators = oscList;
    this.lfoOscillators = lfoList;
    return ctx;
  }

  private clearSuspendTimer() {
    if (this.suspendTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.suspendTimer);
      this.suspendTimer = null;
    }
  }

  private rampTo(targetGain: number, durationSec: number, suspendWhenDone: boolean) {
    const ctx = this.ctx;
    const masterGain = this.masterGain;
    if (!ctx || !masterGain) return;

    this.clearSuspendTimer();
    const now = ctx.currentTime;
    const current = Math.max(MASTER_GAIN_FLOOR, masterGain.gain.value);

    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(current, now);
    masterGain.gain.linearRampToValueAtTime(targetGain, now + durationSec);

    if (suspendWhenDone) {
      this.suspendTimer = window.setTimeout(() => {
        this.suspendTimer = null;
        if ((!this.enabled || this.tabHidden) && this.ctx && this.ctx.state === 'running') {
          void this.ctx.suspend().catch(() => {});
        }
      }, Math.round(durationSec * 1000) + 40);
    }
  }

  setEnabled(nextEnabled: boolean) {
    this.enabled = nextEnabled;

    if (nextEnabled) {
      const ctx = this.ensureGraph();
      if (!ctx) return;
      this.clearSuspendTimer();
      if (!this.tabHidden) {
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => {});
        }
        this.rampTo(MASTER_GAIN_ACTIVE, TOGGLE_RAMP_SEC, false);
        this.setVelocity(this.lastVelocity);
      }
    } else if (this.ctx && this.masterGain) {
      this.rampTo(MASTER_GAIN_FLOOR, TOGGLE_RAMP_SEC, true);
    }
  }

  setTabHidden(hidden: boolean) {
    this.tabHidden = hidden;
    if (!this.ctx || !this.masterGain) return;

    if (hidden) {
      this.clearSuspendTimer();
      this.rampTo(MASTER_GAIN_FLOOR, 0.14, true);
    } else if (this.enabled) {
      this.clearSuspendTimer();
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.rampTo(MASTER_GAIN_ACTIVE, TOGGLE_RAMP_SEC, false);
      this.setVelocity(this.lastVelocity);
    }
  }

  /**
   * Couples the ambient lowpass filter cutoff (260Hz at rest -> 980Hz during active drag)
   * directly to swipe/scrub velocity so the pad smoothly breathes and brightens.
   */
  setVelocity(velocityNorm: number) {
    const clamped = Math.max(
      0,
      Math.min(1, Number.isFinite(velocityNorm) ? Math.abs(velocityNorm) : 0)
    );
    this.lastVelocity = clamped;

    const ctx = this.ctx;
    const padFilter = this.padFilter;
    if (!ctx || !padFilter || !this.enabled || this.tabHidden || ctx.state !== 'running') {
      return;
    }

    const curved = Math.pow(clamped, 0.82);
    const targetHz = FILTER_MIN_HZ + curved * (FILTER_MAX_HZ - FILTER_MIN_HZ);
    const timeConst = clamped > 0.08 ? 0.08 : 0.24;
    padFilter.frequency.setTargetAtTime(targetHz, ctx.currentTime, timeConst);
  }

  /**
   * Clean, subtle tactile mechanical click fired when switching between certificates.
   * Zero static, noise, or harsh glitch artifacts.
   */
  triggerCardClick() {
    if (!this.enabled || this.tabHidden) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (nowMs - this.lastClickAtMs < MIN_CLICK_INTERVAL_MS) return;
    this.lastClickAtMs = nowMs;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(115, now + 0.011);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.095, now + 0.0014);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.013);

    osc.connect(env).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  dispose() {
    this.clearSuspendTimer();
    this.oscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    });
    this.lfoOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    });
    this.oscillators = [];
    this.lfoOscillators = [];
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.padFilter = null;
    this.delaySendGain = null;
    this.padBus = null;
  }
}
