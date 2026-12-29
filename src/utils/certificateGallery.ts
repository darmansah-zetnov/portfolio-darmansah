export interface GalleryPanelPose {
  /** Horizontal offset in pixels along the curved spatial wave trajectory. */
  xPx: number;
  /** Gentle deterministic wave crest vertical offset strictly during transit (0 when settled). */
  yPx: number;
  /** Depth offset in pixels along Z-axis (negative recedes deeper into space). */
  zPx: number;
  /** Scale factor (1 when centered and focused). */
  scale: number;
  /** Perspective yaw around Y-axis in degrees (0 when centered). */
  rotateYDeg: number;
  /** Subtle spatial wave bank around Z-axis strictly during transit (0 when settled). */
  rotateZDeg: number;
  /** Panel opacity in [0, 1]. */
  opacity: number;
  /** Progressive depth/motion blur strictly off-center (0 when settled at center). */
  blurPx: number;
  /** Integer stacking order so the focused panel always remains clearly on top. */
  zIndex: number;
}

export interface GalleryWaveConfig {
  /** True when viewport width < 640px (mobile portrait/compact). */
  isMobile: boolean;
  /** Active panel rendered width in pixels (keeps exact uncropped document ratio). */
  panelWidthPx: number;
  /** Angular spacing between adjacent panels along the curved 3D spatial wave (radians). */
  angleStepRad: number;
  /** Horizontal arc radius in pixels. */
  radiusX: number;
  /** Depth Z arc radius in pixels pulling exiting/incoming panels deeper into space. */
  radiusZ: number;
  /** Multiplier converting arc angle into inward perspective yaw rotation. */
  rotateYMultiplier: number;
  /** Peak vertical wave crest amplitude in pixels strictly during transit. */
  waveAmplitudePx: number;
  /** Peak spatial banking roll angle in degrees strictly during transit. */
  waveBankDeg: number;
  /** Scale factor for adjacent peeking panels (|offset| = 1). */
  neighborScale: number;
  /** Opacity for adjacent peeking panels (|offset| = 1). */
  neighborOpacity: number;
  /** Progressive blur on adjacent peeking panels in pixels. */
  neighborBlurPx: number;
}

export function getGalleryPanelWidthPx(viewportWidth: number, viewportHeight: number): number {
  const heightBound =
    viewportHeight * (viewportWidth < 640 ? 0.45 : viewportWidth < 1024 ? 0.51 : 0.56) * 1.414;
  if (viewportWidth < 640) {
    return Math.min(viewportWidth * 0.8, 520, heightBound);
  }
  if (viewportWidth < 1024) {
    return Math.min(viewportWidth * 0.64, 680, heightBound);
  }
  return Math.min(viewportWidth * 0.54, 780, heightBound);
}

export function getGalleryWaveConfig(viewportWidth: number, viewportHeight = 900): GalleryWaveConfig {
  const panelWidthPx = getGalleryPanelWidthPx(viewportWidth, viewportHeight);

  if (viewportWidth < 640) {
    return {
      isMobile: true,
      panelWidthPx,
      angleStepRad: 0.56,
      radiusX: panelWidthPx * 1.72,
      radiusZ: 360,
      rotateYMultiplier: 0.88,
      waveAmplitudePx: 22,
      waveBankDeg: 1.8,
      neighborScale: 0.78,
      neighborOpacity: 0.34,
      neighborBlurPx: 1.8,
    };
  }
  if (viewportWidth < 1024) {
    return {
      isMobile: false,
      panelWidthPx,
      angleStepRad: 0.58,
      radiusX: panelWidthPx * 1.76,
      radiusZ: 520,
      rotateYMultiplier: 0.96,
      waveAmplitudePx: 30,
      waveBankDeg: 2.4,
      neighborScale: 0.74,
      neighborOpacity: 0.38,
      neighborBlurPx: 2.2,
    };
  }
  return {
    isMobile: false,
    panelWidthPx,
    angleStepRad: 0.6,
    radiusX: panelWidthPx * 1.8,
    radiusZ: 660,
    rotateYMultiplier: 1.04,
    waveAmplitudePx: 36,
    waveBankDeg: 2.9,
    neighborScale: 0.7,
    neighborOpacity: 0.4,
    neighborBlurPx: 2.6,
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeZero(value: number): number {
  return !Number.isFinite(value) || Math.abs(value) < 1e-7 ? 0 : value;
}

/**
 * Wraps any signed index difference into the shortest circular interval [-total / 2, total / 2]
 * so the 3D spatial wave glides seamlessly across the last-to-first boundary in either direction.
 */
export function wrapCircularOffset(rawDiff: number, total: number): number {
  if (total <= 0) return 0;
  let wrapped = ((rawDiff % total) + total) % total;
  if (wrapped > total / 2) {
    wrapped -= total;
  }
  return normalizeZero(wrapped);
}

/**
 * Computes the shortest signed delta from continuous `currentProgress` to integer `targetIndex`
 * on a circular spatial carousel of length `total`.
 */
export function computeShortestCircularDelta(
  currentProgress: number,
  targetIndex: number,
  total: number
): number {
  return wrapCircularOffset(targetIndex - currentProgress, total);
}

/**
 * Pure deterministic Futuristic Spatial Wave pose.
 * Wave motion shapes the panel's 3D trajectory (translateX, translateY crest, translateZ depth,
 * rotateY yaw, gentle rotateZ bank, scale, and progressive blur) without ever distorting the certificate image.
 */
export function computeGalleryPanelPose(
  panelIndex: number,
  progress: number,
  config: GalleryWaveConfig,
  total = 3
): GalleryPanelPose {
  const d = wrapCircularOffset(panelIndex - progress, total);
  const absD = Math.abs(d);
  const nearT = clamp(absD, 0, 1);

  // Smooth non-linear curve along the cylindrical depth rail
  const angle = d * config.angleStepRad;
  const xPx = Math.sin(angle) * config.radiusX;
  const zPx = (Math.cos(angle) - 1) * config.radiusZ;
  const rotateYDeg = ((-angle * 180) / Math.PI) * config.rotateYMultiplier;

  // Deterministic alternating wave crest phase per panel (never random)
  // Smoothly hits exact 0 when settled at d === 0 or |d| === 1
  const wavePhaseSign = panelIndex % 2 === 0 ? 1 : -1;
  const waveEnvelope = absD <= 1 ? Math.sin(nearT * Math.PI) : 0;
  const directionSign = d === 0 ? 0 : Math.sign(d);

  // Exiting and incoming panels ride opposite halves of a smooth S-wave trajectory
  const yPx = directionSign * wavePhaseSign * waveEnvelope * -config.waveAmplitudePx;
  const rotateZDeg = directionSign * wavePhaseSign * waveEnvelope * config.waveBankDeg;

  const farT = clamp((absD - 1) / Math.max(0.4, total * 0.5 - 1), 0, 1);

  // Focus scale swells smoothly as panel enters center and recedes along curve when exiting
  const scale =
    absD <= 1
      ? 1 - (1 - config.neighborScale) * Math.pow(nearT, 0.86)
      : config.neighborScale * (1 - 0.18 * farT);

  const smoothFade = 1 - farT * farT * (3 - 2 * farT);
  const opacity =
    absD <= 1
      ? 1 - (1 - config.neighborOpacity) * Math.pow(nearT, 0.82)
      : config.neighborOpacity * smoothFade;

  // Crisp 0px blur inside focal settle window so every character on the certificate stays razor sharp
  const blurPx =
    absD <= 0.1
      ? 0
      : absD <= 1
        ? Math.pow((absD - 0.1) / 0.9, 1.05) * config.neighborBlurPx
        : config.neighborBlurPx + farT * 1.4;

  const zIndex = Math.max(1, Math.round(100 - absD * 36));

  return {
    xPx: normalizeZero(xPx),
    yPx: normalizeZero(yPx),
    zPx: normalizeZero(zPx),
    scale,
    rotateYDeg: normalizeZero(rotateYDeg),
    rotateZDeg: normalizeZero(rotateZDeg),
    opacity: clamp(opacity, 0, 1),
    blurPx: normalizeZero(blurPx),
    zIndex,
  };
}
