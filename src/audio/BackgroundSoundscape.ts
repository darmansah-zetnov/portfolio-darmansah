import { AudioEngine } from './AudioEngine';
import {
  AMBIENT_BED_TRIM_GAIN,
  DRUMLESS_CANON_ASSET_URL,
  GLOBAL_SONIC_PROFILE,
  clamp01,
  computeAmbientSceneModifiers,
  computeAtmosphericTrackMix,
  computeScrollModulation,
  computeSeamlessLoopWindow,
  createDefaultAmbientSceneState,
  type AmbientSceneState,
  type InteractionSnapshot,
} from './types';

const LOOP_MONITOR_INTERVAL_MS = 480;
const ENVELOPE_POLL_INTERVAL_MS = 65;
const ROUTE_MORPH_TIME_CONST_SEC = 1.15;

// Shared compressed-byte cache (zero AudioContext, zero autoplay).
let cachedTrackBytesPromise: Promise<ArrayBuffer | null> | null = null;

/**
 * Optionally warms the compressed ~3.0 MB MP3 bytes in the background after
 * initial page idle (respecting Data Saver) so the very first SOUND ON click
 * feels instantaneous and stutter-free without creating an AudioContext.
 */
export function prefetchDrumlessCanonBytes(): void {
  if (cachedTrackBytesPromise || typeof window === 'undefined' || typeof fetch !== 'function') {
    return;
  }
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav?.connection?.saveData) return;
  cachedTrackBytesPromise = fetch(DRUMLESS_CANON_ASSET_URL)
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .catch(() => {
      cachedTrackBytesPromise = null;
      return null;
    });
}

/**
 * Drumless Futuristic Canon in D Master + Music-Reactive Architectural Atmosphere.
 *
 * - Plays the audited, endless chord-locked edition of the user's track
 *   (`/assets/audio/canon-ambient-infinite.mp3` — 156.24 s, D major, NO baked
 *   fade-out, I -19.5 LUFS / -5.1 dBFS peak) strictly after SOUND ON.
 * - Plays the atmospheric intro from 0:00 once, then loops infinitely from
 *   149.00 s -> 21.00 s (40 exact bars, 97.3% chord match, 6.4 s equal-power
 *   crossfade) so the music feels endless with zero restart seam.
 * - Runs a lightweight dual-band AnalyserNode follower (full-band RMS phrase
 *   energy + <=145 Hz beat pulse with adaptive baseline) so the halo
 *   (`D2/A2/D3/A3`), mid-atmosphere (`F#3/A3/D4`), filters, and reverb breathe
 *   and pulse organically with the track's rhythm instead of sitting flat.
 * - Applies frosted-glass ducking behind MENU / FLIP Media Viewer, LIGHTS ON/OFF
 *   optical polarity morphing, and subtle reverb blooms during radial transitions.
 */
export class BackgroundSoundscape {
  private readonly engine: AudioEngine;
  private built = false;
  private disposed = false;

  private ambientBedGain: GainNode | null = null;
  private sceneDuckGain: GainNode | null = null;
  private ambientDelaySend: GainNode | null = null;

  // Drumless futuristic Canon track bus & DSP nodes
  private trackInputBus: GainNode | null = null;
  private trackLowpass: BiquadFilterNode | null = null;
  private trackOutputGain: GainNode | null = null;
  private trackWetTap: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Float32Array<ArrayBuffer> | null = null;
  private beatTapFilter: BiquadFilterNode | null = null;
  private beatAnalyser: AnalyserNode | null = null;
  private beatAnalyserData: Float32Array<ArrayBuffer> | null = null;

  // Music-reactive futuristic atmospheric layer (zero white noise, zero static mud)
  private haloGain: GainNode | null = null;
  private haloFilter: BiquadFilterNode | null = null;
  private shimmerGain: GainNode | null = null;
  private shimmerFilter: BiquadFilterNode | null = null;

  private trackBuffer: AudioBuffer | null = null;
  private abortController: AbortController | null = null;
  private activeSources: Set<AudioBufferSourceNode> = new Set();
  private ambientOscillators: OscillatorNode[] = [];

  private loopMonitorTimer: number | null = null;
  private envelopeTimer: number | null = null;
  private decodeDelayTimer: number | null = null;
  private nextCrossfadeCtxTime = Number.POSITIVE_INFINITY;
  private currentFadeSec = 6.4;
  private nextLoopStartOffsetSec = 0;
  private smoothedEnergy = 0.22;
  private beatBaseline = 0.02;
  private beatPulse = 0;
  private lastInteractionActivity = 0;
  private trackActive = false;
  private pendingStartWhenReady = false;
  private powerTransitionUntilCtxTime = 0;
  private poweringDown = false;
  private lastAppliedRoute: AmbientSceneState['route'] = 'home';

  private scene: AmbientSceneState = createDefaultAmbientSceneState();
  private currentBedTrim = AMBIENT_BED_TRIM_GAIN;
  private lastScrollMod = computeScrollModulation(GLOBAL_SONIC_PROFILE, {
    scrollProgress: 0,
    scrollVelocity: 0,
    dragVelocity: 0,
    pointerX: 0,
    pointerY: 0,
    activity: 0,
  });

  constructor(engine: AudioEngine) {
    this.engine = engine;
  }

  build(): boolean {
    if (this.built || this.disposed) return this.built;
    const ctx = this.engine.context;
    if (!ctx) return false;

    const now = ctx.currentTime;

    // Independent ambient bed gain (preserves exact AMBIENT_BED_TRIM_GAIN balance)
    const ambientBedGain = ctx.createGain();
    ambientBedGain.gain.setValueAtTime(this.currentBedTrim, now);
    this.ambientBedGain = ambientBedGain;

    // Smooth scene ducking bus for frosted-glass overlay depth (MENU / Viewer)
    const sceneDuckGain = ctx.createGain();
    sceneDuckGain.gain.setValueAtTime(0.0001, now);
    sceneDuckGain.connect(ambientBedGain);
    this.sceneDuckGain = sceneDuckGain;

    // Master bed hygiene: removes subsonic rumble while protecting UI click pocket
    const rumbleHpf = ctx.createBiquadFilter();
    rumbleHpf.type = 'highpass';
    rumbleHpf.frequency.setValueAtTime(48, now);
    rumbleHpf.Q.setValueAtTime(0.68, now);

    const lowMidCleanEq = ctx.createBiquadFilter();
    lowMidCleanEq.type = 'peaking';
    lowMidCleanEq.frequency.setValueAtTime(280, now);
    lowMidCleanEq.Q.setValueAtTime(0.95, now);
    lowMidCleanEq.gain.setValueAtTime(-1.6, now);

    const sfxPocketEq = ctx.createBiquadFilter();
    sfxPocketEq.type = 'peaking';
    sfxPocketEq.frequency.setValueAtTime(2850, now);
    sfxPocketEq.Q.setValueAtTime(1.15, now);
    sfxPocketEq.gain.setValueAtTime(-2.2, now);

    ambientBedGain
      .connect(rumbleHpf)
      .connect(lowMidCleanEq)
      .connect(sfxPocketEq);
    this.engine.connectOutput(sfxPocketEq, { dry: true, reverb: false, delay: false });

    // Dedicated ducked wet send for shared 2.1s dark architectural reverb + stereo delay
    const ambientDelaySend = ctx.createGain();
    ambientDelaySend.gain.setValueAtTime(0.58 * this.currentBedTrim, now);
    this.engine.connectOutput(ambientDelaySend, { dry: false, reverb: true, delay: true });
    this.ambientDelaySend = ambientDelaySend;

    // --- Track Bus: Drumless Futuristic Canon in D Master ---
    const trackInputBus = ctx.createGain();
    trackInputBus.gain.setValueAtTime(1, now);
    this.trackInputBus = trackInputBus;

    const initialMix = computeAtmosphericTrackMix(this.scene, this.lastScrollMod, this.smoothedEnergy, 0);
    const trackLowpass = ctx.createBiquadFilter();
    trackLowpass.type = 'lowpass';
    trackLowpass.frequency.setValueAtTime(460, now);
    trackLowpass.Q.setValueAtTime(0.55, now);
    this.trackLowpass = trackLowpass;

    const trackOutputGain = ctx.createGain();
    trackOutputGain.gain.setValueAtTime(0.0001, now);
    this.trackOutputGain = trackOutputGain;

    const trackWetTap = ctx.createGain();
    trackWetTap.gain.setValueAtTime(initialMix.trackWetSend, now);
    this.trackWetTap = trackWetTap;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.65;
    this.analyser = analyser;
    this.analyserData = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));

    // Dead-end lowpass tap dedicated to clean kick/bass rhythmic pulse tracking
    const beatTapFilter = ctx.createBiquadFilter();
    beatTapFilter.type = 'lowpass';
    beatTapFilter.frequency.setValueAtTime(145, now);
    beatTapFilter.Q.setValueAtTime(0.75, now);
    this.beatTapFilter = beatTapFilter;

    const beatAnalyser = ctx.createAnalyser();
    beatAnalyser.fftSize = 256;
    beatAnalyser.smoothingTimeConstant = 0.5;
    this.beatAnalyser = beatAnalyser;
    this.beatAnalyserData = new Float32Array(new ArrayBuffer(beatAnalyser.fftSize * 4));

    trackInputBus
      .connect(trackLowpass)
      .connect(trackOutputGain);
    trackOutputGain.connect(sceneDuckGain);
    trackOutputGain.connect(trackWetTap).connect(ambientDelaySend);
    trackOutputGain.connect(analyser);
    trackOutputGain.connect(beatTapFilter).connect(beatAnalyser);

    // --- Reactive Futuristic Halo (Pure D-major consonant fifths — NO static mud) ---
    const haloFilter = ctx.createBiquadFilter();
    haloFilter.type = 'lowpass';
    haloFilter.frequency.setValueAtTime(190, now);
    haloFilter.Q.setValueAtTime(0.58, now);
    this.haloFilter = haloFilter;

    const haloGain = ctx.createGain();
    haloGain.gain.setValueAtTime(initialMix.haloBaseGain, now);
    haloFilter.connect(haloGain).connect(sceneDuckGain);
    const haloWet = ctx.createGain();
    haloWet.gain.setValueAtTime(0.84, now);
    haloGain.connect(haloWet).connect(ambientDelaySend);
    this.haloGain = haloGain;

    // D2, A2, D3, A3 — open architectural fifths that never clash with any Canon chord
    const haloVoices: ReadonlyArray<{ hz: number; weight: number; pan: number; detune: number }> = [
      { hz: 73.42, weight: 0.34, pan: 0, detune: 0 },
      { hz: 110.0, weight: 0.24, pan: -0.28, detune: -2.2 },
      { hz: 146.83, weight: 0.24, pan: 0.28, detune: 2.2 },
      { hz: 220.0, weight: 0.18, pan: 0.08, detune: -1.8 },
    ];
    haloVoices.forEach((v, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(v.hz, now);
      osc.detune.setValueAtTime(v.detune, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(v.weight, now);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.048 + idx * 0.017, now);
      lfoDepth.gain.setValueAtTime(v.weight * 0.22, now);
      lfo.connect(lfoDepth).connect(g.gain);
      lfo.start(now);

      if (this.engine.hasStereoPanner && Math.abs(v.pan) > 0.01) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(v.pan, now);
        osc.connect(g).connect(panner).connect(haloFilter);
      } else {
        osc.connect(g).connect(haloFilter);
      }
      osc.start(now);
      this.ambientOscillators.push(osc, lfo);
    });

    // --- Warm Mid-Atmosphere Layer (one octave lower — zero high electronic sheen) ---
    const shimmerFilter = ctx.createBiquadFilter();
    shimmerFilter.type = 'lowpass';
    shimmerFilter.frequency.setValueAtTime(380, now);
    shimmerFilter.Q.setValueAtTime(0.52, now);
    this.shimmerFilter = shimmerFilter;

    const shimmerGain = ctx.createGain();
    shimmerGain.gain.setValueAtTime(initialMix.shimmerGain, now);
    shimmerFilter.connect(shimmerGain).connect(sceneDuckGain);
    const shimmerWet = ctx.createGain();
    shimmerWet.gain.setValueAtTime(0.95, now);
    shimmerGain.connect(shimmerWet).connect(ambientDelaySend);
    this.shimmerGain = shimmerGain;

    const shimmerFreqs: ReadonlyArray<{ hz: number; pan: number; detune: number }> = [
      { hz: 185.0, pan: -0.44, detune: -2.0 }, // F#3
      { hz: 220.0, pan: 0.44, detune: 2.0 }, // A3
      { hz: 293.66, pan: 0.02, detune: -1.2 }, // D4
    ];
    shimmerFreqs.forEach((v, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(v.hz, now);
      osc.detune.setValueAtTime(v.detune, now);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.32, now);

      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.036 + idx * 0.021, now);
      lfoDepth.gain.setValueAtTime(0.14, now);
      lfo.connect(lfoDepth).connect(g.gain);
      lfo.start(now);

      if (this.engine.hasStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(v.pan, now);
        osc.connect(g).connect(panner).connect(shimmerFilter);
      } else {
        osc.connect(g).connect(shimmerFilter);
      }
      osc.start(now);
      this.ambientOscillators.push(osc, lfo);
    });

    // Smooth cinematic opening bloom fade-in (zero pop on SOUND ON)
    sceneDuckGain.gain.cancelScheduledValues(now);
    sceneDuckGain.gain.setValueAtTime(0.0001, now);
    sceneDuckGain.gain.linearRampToValueAtTime(1, now + 2.05);

    this.built = true;
    this.lastAppliedRoute = this.scene.route;
    this.startEnvelopeFollower();

    // Yield one brief frame before fetching/decoding the MP3 so the initial
    // AudioContext resume, reverb IR, and warm halo never hitch on click.
    if (typeof window !== 'undefined') {
      this.decodeDelayTimer = window.setTimeout(() => {
        this.decodeDelayTimer = null;
        void this.loadAndStartTrack();
      }, 90);
    } else {
      void this.loadAndStartTrack();
    }
    return true;
  }

  /**
   * Lazily decodes the cached (or fetched) drumless futuristic master only
   * after explicit SOUND ON (zero autoplay, zero initial AudioContext load).
   */
  private async loadAndStartTrack() {
    if (this.disposed || this.trackBuffer || typeof window === 'undefined' || typeof fetch !== 'function') {
      return;
    }
    const ctx = this.engine.context;
    if (!ctx) return;

    const controller = new AbortController();
    this.abortController = controller;

    try {
      let bytes: ArrayBuffer | null = null;
      if (cachedTrackBytesPromise) {
        const cached = await cachedTrackBytesPromise;
        // decodeAudioData detaches the ArrayBuffer, so copy safely for reuse
        bytes = cached ? cached.slice(0) : null;
      }
      if (!bytes) {
        const response = await fetch(DRUMLESS_CANON_ASSET_URL, { signal: controller.signal });
        if (!response.ok || this.disposed) return;
        bytes = await response.arrayBuffer();
      }
      if (this.disposed || !this.engine.context || !bytes) return;

      const decoded = await this.engine.context.decodeAudioData(bytes);
      if (this.disposed || !this.trackInputBus || !this.engine.context) return;

      this.trackBuffer = decoded;
      if (this.engine.isEnabled && !this.poweringDown) {
        this.pendingStartWhenReady = false;
        this.startTrackPass(this.engine.context.currentTime + 0.08, 3.4);
      } else {
        this.pendingStartWhenReady = true;
      }
    } catch {
      // Abort or offline: reactive harmonic halo & shimmer keep the room alive smoothly
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
  }

  private startTrackPass(startAtCtxTime: number, fadeInSec: number, startOffsetSec = 0) {
    const ctx = this.engine.context;
    const buffer = this.trackBuffer;
    const inputBus = this.trackInputBus;
    if (!ctx || !buffer || !inputBus || this.disposed) return;

    const safeOffset = Math.max(0, Math.min(startOffsetSec, Math.max(0, buffer.duration - 12)));
    const loopWindow = computeSeamlessLoopWindow(buffer.duration, safeOffset);
    this.currentFadeSec = loopWindow.fadeSec;
    this.nextLoopStartOffsetSec = loopWindow.loopStartSec;

    const fadeOutStart = startAtCtxTime + loopWindow.triggerOffsetSec;
    const safeFadeIn = Math.min(fadeInSec, Math.max(0.1, loopWindow.triggerOffsetSec - 0.1));

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const passGain = ctx.createGain();
    passGain.gain.setValueAtTime(0.0001, startAtCtxTime);

    const steps = 32;
    const riseCurve = new Float32Array(steps);
    for (let i = 0; i < steps; i += 1) {
      riseCurve[i] = Math.max(0.0001, Math.sin((i / (steps - 1)) * Math.PI * 0.5));
    }
    try {
      passGain.gain.setValueCurveAtTime(riseCurve, startAtCtxTime, safeFadeIn);
    } catch {
      passGain.gain.linearRampToValueAtTime(1, startAtCtxTime + safeFadeIn);
    }

    const fallCurve = new Float32Array(steps);
    for (let i = 0; i < steps; i += 1) {
      fallCurve[i] = Math.max(0.0001, Math.cos((i / (steps - 1)) * Math.PI * 0.5));
    }
    try {
      passGain.gain.setValueCurveAtTime(fallCurve, fadeOutStart, loopWindow.fadeSec);
    } catch {
      passGain.gain.setValueAtTime(1, fadeOutStart);
      passGain.gain.linearRampToValueAtTime(0.0001, fadeOutStart + loopWindow.fadeSec);
    }

    src.connect(passGain).connect(inputBus);
    this.activeSources.add(src);
    src.onended = () => {
      this.activeSources.delete(src);
      try {
        src.disconnect();
        passGain.disconnect();
      } catch {
        // Already disconnected
      }
    };

    src.start(startAtCtxTime, safeOffset);
    src.stop(startAtCtxTime + (buffer.duration - safeOffset) + 0.08);
    this.nextCrossfadeCtxTime = fadeOutStart;

    if (!this.trackActive) {
      this.trackActive = true;
      this.applySceneAndModulation(1.1);
    }

    this.ensureLoopMonitor();
  }

  private ensureLoopMonitor() {
    if (this.disposed || this.loopMonitorTimer !== null || typeof window === 'undefined') {
      return;
    }
    this.loopMonitorTimer = window.setInterval(() => {
      if (this.disposed || !this.trackBuffer) return;
      const ctx = this.engine.context;
      if (!ctx || !this.engine.isRunning) return;
      if (ctx.currentTime >= this.nextCrossfadeCtxTime - 1.1) {
        const nextStart = Math.max(ctx.currentTime + 0.06, this.nextCrossfadeCtxTime);
        this.startTrackPass(nextStart, this.currentFadeSec, this.nextLoopStartOffsetSec);
      }
    }, LOOP_MONITOR_INTERVAL_MS);
  }

  /**
   * Dual-band envelope follower sampling:
   *  1. Full-band RMS -> smooth musical phrase energy (intro -> build -> reff).
   *  2. <=145 Hz low-band RMS vs slow adaptive baseline -> rhythmic beatPulse
   *     so the halo, shimmer, filters, and hall reverb move WITH the beat.
   */
  private startEnvelopeFollower() {
    if (this.disposed || this.envelopeTimer !== null || typeof window === 'undefined') {
      return;
    }
    this.envelopeTimer = window.setInterval(() => {
      if (this.disposed || !this.built || !this.engine.isRunning || !this.analyser || !this.analyserData) {
        return;
      }
      if (!this.trackActive || this.poweringDown) return;
      // Preserve the cinematic SOUND ON filter curtain while it finishes opening
      if (this.engine.context && this.engine.context.currentTime < this.powerTransitionUntilCtxTime) {
        return;
      }

      // 1. Full-band musical phrase energy
      this.analyser.getFloatTimeDomainData(this.analyserData);
      let sumSq = 0;
      const len = this.analyserData.length;
      for (let i = 0; i < len; i += 1) {
        const s = this.analyserData[i];
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / Math.max(1, len));
      const instantEnergy = clamp01((rms - 0.012) / 0.095);
      const energyCoeff = instantEnergy > this.smoothedEnergy ? 0.24 : 0.09;
      const prevEnergy = this.smoothedEnergy;
      this.smoothedEnergy += (instantEnergy - this.smoothedEnergy) * energyCoeff;

      // 2. Low-band rhythmic pulse against adaptive rolling baseline
      const prevPulse = this.beatPulse;
      if (this.beatAnalyser && this.beatAnalyserData) {
        this.beatAnalyser.getFloatTimeDomainData(this.beatAnalyserData);
        let lowSq = 0;
        const lowLen = this.beatAnalyserData.length;
        for (let i = 0; i < lowLen; i += 1) {
          const s = this.beatAnalyserData[i];
          lowSq += s * s;
        }
        const lowRms = Math.sqrt(lowSq / Math.max(1, lowLen));
        // Slow baseline adapts across intro vs reff so beats pop cleanly everywhere
        const baseCoeff = lowRms > this.beatBaseline ? 0.045 : 0.025;
        this.beatBaseline += (lowRms - this.beatBaseline) * baseCoeff;
        const delta = Math.max(0, lowRms - this.beatBaseline * 0.92);
        const instantPulse = clamp01(delta / 0.032 + (lowRms - 0.018) * 3.8);
        const pulseCoeff = instantPulse > this.beatPulse ? 0.44 : 0.16;
        this.beatPulse += (instantPulse - this.beatPulse) * pulseCoeff;
      }

      if (
        Math.abs(this.smoothedEnergy - prevEnergy) > 0.004 ||
        Math.abs(this.beatPulse - prevPulse) > 0.008
      ) {
        this.applySceneAndModulation(0.14);
      }
    }, ENVELOPE_POLL_INTERVAL_MS);
  }

  /**
   * Cinematic SOUND ON / OFF curtain sweep:
   * - ON: Opens warm lowpass curtains gradually while blooming a subtle D-major
   *   architectural chord swell inside the 2.1s hall reverb.
   * - OFF: Gently closes filters downward so the atmosphere exhales into silence.
   */
  triggerPowerTransition(turningOn: boolean) {
    if (!this.built || this.disposed) return;
    const ctx = this.engine.context;
    if (!ctx) return;
    const now = ctx.currentTime;

    if (turningOn) {
      this.poweringDown = false;
      this.powerTransitionUntilCtxTime = now + 1.85;

      // Resume deferred track pass if decoded while muted
      if (this.pendingStartWhenReady && this.trackBuffer && this.activeSources.size === 0) {
        this.pendingStartWhenReady = false;
        this.startTrackPass(now + 0.08, 3.2);
      }

      // Velvet curtain opens smoothly upward from its current dark muted position
      // (initialized at 460 / 190 / 380 Hz on first build) into the active route balance
      this.applySceneAndModulation(1.25);

      // Gentle cinematic rising opening chord (D3 -> A3 -> D4), soft enough to avoid crowding
      if (this.shimmerFilter) {
        const openingChord = [146.83, 220.0, 293.66];
        openingChord.forEach((hz, idx) => {
          const start = now + 0.08 + idx * 0.24;
          const osc = ctx.createOscillator();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(hz, start);

          const env = ctx.createGain();
          env.gain.setValueAtTime(0.0001, start);
          env.gain.linearRampToValueAtTime(0.018, start + 0.9);
          env.gain.exponentialRampToValueAtTime(0.0001, start + 2.75);

          osc.connect(env);
          if (this.engine.hasStereoPanner) {
            const panner = ctx.createStereoPanner();
            panner.pan.setValueAtTime([-0.32, 0.32, 0][idx] ?? 0, start);
            env.connect(panner).connect(this.shimmerFilter!);
          } else {
            env.connect(this.shimmerFilter!);
          }
          osc.start(start);
          osc.stop(start + 2.85);
        });
      }
      return;
    }

    // Smooth descending filter close synced with AudioEngine's 2.15s exhale
    this.poweringDown = true;
    this.powerTransitionUntilCtxTime = now + 2.3;
    this.trackLowpass?.frequency.setTargetAtTime(440, now, 0.65);
    this.haloFilter?.frequency.setTargetAtTime(150, now, 0.65);
    this.shimmerFilter?.frequency.setTargetAtTime(320, now, 0.65);
  }

  /**
   * Two-stage warm harmonic bloom synchronized to GlobalTransitionContext:
   *  - Stage 1 (0ms, covering 620ms): warm D3/A3 anchor veil enters the airlock.
   *  - Stage 2 (+580ms, revealing 640ms): serene F#3/A3/D4 bloom opens the new page.
   */
  triggerTransitionBloom(pan = 0) {
    if (!this.engine.isRunning || !this.built || !this.shimmerFilter) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const now = ctx.currentTime;
    const safePan = Math.max(-0.45, Math.min(0.45, pan * 0.35));

    // Stage 1: warm inward cover veil
    const coverTones = [146.83, 220.0]; // D3, A3
    coverTones.forEach((hz, idx) => {
      const start = now + idx * 0.05;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.02, start + 0.24);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 1.1);

      osc.connect(env);
      if (this.engine.hasStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(safePan + (idx === 0 ? -0.16 : 0.16), start);
        env.connect(panner).connect(this.shimmerFilter!);
      } else {
        env.connect(this.shimmerFilter!);
      }

      osc.start(start);
      osc.stop(start + 1.2);
    });

    // Stage 2: serene outward destination reveal bloom (aligned to ~620ms swap)
    const revealTones =
      this.scene.theme === 'light'
        ? [185.0, 220.0, 293.66] // F#3, A3, D4
        : [146.83, 220.0, 293.66]; // D3, A3, D4
    revealTones.forEach((hz, idx) => {
      const start = now + 0.56 + idx * 0.07;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.022, start + 0.34);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 1.85);

      osc.connect(env);
      if (this.engine.hasStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.setValueAtTime(safePan * 0.5 + (idx - 1) * 0.22, start);
        env.connect(panner).connect(this.shimmerFilter!);
      } else {
        env.connect(this.shimmerFilter!);
      }

      osc.start(start);
      osc.stop(start + 1.95);
    });
  }

  /**
   * Subtle warm harmonic ripple behind the crisp UI click so hovering, clicking,
   * toggling panels, or stepping carousels gently moves the room atmosphere.
   */
  triggerInteractionRipple(pan = 0, strength = 0.6) {
    if (!this.engine.isRunning || !this.built || !this.shimmerFilter) return;
    const ctx = this.engine.context;
    if (!ctx) return;

    const now = ctx.currentTime;
    const safeStrength = Math.max(0.2, Math.min(1.0, strength));
    const hz = this.scene.theme === 'light' ? 220.0 : 146.83; // A3 / D3 warm cushion

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.016 * safeStrength, now + 0.14);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.92);

    osc.connect(env);
    if (this.engine.hasStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.42, Math.min(0.42, pan * 0.4)), now);
      env.connect(panner).connect(this.shimmerFilter);
    } else {
      env.connect(this.shimmerFilter);
    }

    osc.start(now);
    osc.stop(now + 1.0);
  }

  setBedTrimGain(gain: number) {
    const safe = Math.max(0, Math.min(1.5, Number.isFinite(gain) ? gain : AMBIENT_BED_TRIM_GAIN));
    this.currentBedTrim = safe;
    const ctx = this.engine.context;
    if (!ctx || !this.ambientBedGain || this.disposed) return;
    this.ambientBedGain.gain.setTargetAtTime(safe, ctx.currentTime, 0.08);
    this.applySceneAndModulation(0.08);
  }

  setSceneState(patch: Partial<AmbientSceneState>) {
    const prevRoute = this.scene.route;
    this.scene = { ...this.scene, ...patch };
    const routeChanged = patch.route !== undefined && patch.route !== prevRoute;
    if (routeChanged) {
      this.lastAppliedRoute = this.scene.route;
    }
    if (this.poweringDown) return;
    const isTransitioning = Boolean(patch.transitioning || patch.transitionStage === 'covering' || patch.transitionStage === 'revealing');
    // Smoothly glide into atmosphere-dominant subpages or back to balanced Home
    const tc = routeChanged && !isTransitioning ? ROUTE_MORPH_TIME_CONST_SEC : undefined;
    this.applySceneAndModulation(tc);
  }

  updateInteraction(snapshot: InteractionSnapshot) {
    if (!this.built || this.disposed || this.poweringDown) return;
    this.lastScrollMod = computeScrollModulation(GLOBAL_SONIC_PROFILE, snapshot);
    this.lastInteractionActivity = clamp01(
      Math.max(snapshot.activity, snapshot.scrollVelocity, snapshot.dragVelocity)
    );
    if (this.engine.context && this.engine.context.currentTime < this.powerTransitionUntilCtxTime) {
      return;
    }
    this.applySceneAndModulation(0.42);
  }

  private applySceneAndModulation(overrideTimeConstSec?: number) {
    const ctx = this.engine.context;
    if (!ctx || !this.built || this.disposed || this.poweringDown) return;

    const profile = GLOBAL_SONIC_PROFILE;
    const mod = this.lastScrollMod;
    const sceneMod = computeAmbientSceneModifiers(this.scene);
    const mix = computeAtmosphericTrackMix(
      this.scene,
      mod,
      this.smoothedEnergy,
      this.lastInteractionActivity,
      this.beatPulse
    );
    const now = ctx.currentTime;
    const routeChangedRecently = this.lastAppliedRoute !== this.scene.route;
    const tc =
      overrideTimeConstSec ??
      (routeChangedRecently ? ROUTE_MORPH_TIME_CONST_SEC : sceneMod.timeConstSec);
    const remainingCurtain = Math.max(0, this.powerTransitionUntilCtxTime - now);
    const filterTc = Math.max(tc, remainingCurtain > 0.1 ? 1.15 : Math.min(tc, 0.22));

    this.sceneDuckGain?.gain.setTargetAtTime(sceneMod.gainScale, now, tc);
    this.ambientDelaySend?.gain.setTargetAtTime(
      (0.64 + this.lastInteractionActivity * 0.14 + this.beatPulse * 0.14) *
        sceneMod.gainScale *
        this.currentBedTrim,
      now,
      tc
    );

    // Track DSP morphing (follows phrase energy + live rhythmic pulse)
    this.trackLowpass?.frequency.setTargetAtTime(mix.trackLowpassHz, now, filterTc);
    this.trackWetTap?.gain.setTargetAtTime(mix.trackWetSend, now, tc);
    this.trackOutputGain?.gain.setTargetAtTime(
      this.trackActive ? mix.trackGain : 0.0001,
      now,
      Math.max(tc, this.trackActive ? 0.35 : 0.12)
    );

    // Rhythm-reactive halo & warm mid-atmosphere breathing in sync with the beat
    const haloScale = this.trackActive ? 1 : 1.12;
    this.haloGain?.gain.setTargetAtTime(mix.haloBaseGain * haloScale, now, Math.min(tc, 0.16));
    this.haloFilter?.frequency.setTargetAtTime(
      Math.max(
        220,
        Math.min(
          680,
          (290 + this.smoothedEnergy * 180 + this.beatPulse * 190) * sceneMod.filterCutoffScale
        )
      ),
      now,
      filterTc
    );
    this.shimmerGain?.gain.setTargetAtTime(mix.shimmerGain * haloScale, now, Math.min(tc, 0.18));
    this.shimmerFilter?.frequency.setTargetAtTime(
      Math.max(
        560,
        Math.min(
          1580,
          (780 + this.smoothedEnergy * 340 + this.beatPulse * 310) * sceneMod.filterCutoffScale
        )
      ),
      now,
      filterTc
    );

    // Coordinate shared room reverb/delay with live music rhythm & UI transitions
    this.engine.setSpaceParameters({
      reverbSend: mod.reverbSend + mix.spaceReverbBoost,
      delaySend: mod.delaySend + this.smoothedEnergy * 0.08 + this.beatPulse * 0.06,
      delayTimeSec: profile.delayTimeSec,
      delayFeedback: profile.delayFeedback,
      timeConstSec: tc,
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    if (this.loopMonitorTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.loopMonitorTimer);
      this.loopMonitorTimer = null;
    }

    if (this.envelopeTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.envelopeTimer);
      this.envelopeTimer = null;
    }

    if (this.decodeDelayTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.decodeDelayTimer);
      this.decodeDelayTimer = null;
    }

    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    for (const src of this.activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.activeSources.clear();

    for (const osc of this.ambientOscillators) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Already stopped
      }
    }
    this.ambientOscillators = [];

    try {
      this.ambientBedGain?.disconnect();
      this.sceneDuckGain?.disconnect();
      this.ambientDelaySend?.disconnect();
      this.trackInputBus?.disconnect();
      this.trackLowpass?.disconnect();
      this.trackOutputGain?.disconnect();
      this.trackWetTap?.disconnect();
      this.analyser?.disconnect();
      this.beatTapFilter?.disconnect();
      this.beatAnalyser?.disconnect();
      this.haloGain?.disconnect();
      this.haloFilter?.disconnect();
      this.shimmerGain?.disconnect();
      this.shimmerFilter?.disconnect();
    } catch {
      // Already disconnected
    }

    this.ambientBedGain = null;
    this.sceneDuckGain = null;
    this.ambientDelaySend = null;
    this.trackInputBus = null;
    this.trackLowpass = null;
    this.trackOutputGain = null;
    this.trackWetTap = null;
    this.analyser = null;
    this.analyserData = null;
    this.beatTapFilter = null;
    this.beatAnalyser = null;
    this.beatAnalyserData = null;
    this.haloGain = null;
    this.haloFilter = null;
    this.shimmerGain = null;
    this.shimmerFilter = null;
    this.trackBuffer = null;
    this.trackActive = false;
    this.beatPulse = 0;
    this.built = false;
  }
}
