export interface PixelRatioInput {
  devicePixelRatio: number;
  isSoftwareGl: boolean;
  isMobile: boolean;
}

export interface TextureFidelityMetrics {
  naturalWidth: number;
  naturalHeight: number;
  displayCssWidth: number;
  displayCssHeight: number;
  devicePixelRatio: number;
  physicalDisplayWidth: number;
  physicalDisplayHeight: number;
  /** Ratio of source pixels to physical displayed pixels (>= 1.0 means no upscaling). */
  coverageRatioX: number;
  coverageRatioY: number;
  /** Estimated WebGL trilinear mip LOD when using standard mipmaps (> 0.5 blurs fine text). */
  estimatedMipLod: number;
  isUpscaled: boolean;
}

/**
 * Computes the WebGL renderer pixel ratio balancing high-DPI text clarity with
 * GPU memory and software-renderer responsiveness:
 * - Software WebGL (SwiftShader/llvmpipe): capped at 1.0 so transient motion stays responsive.
 * - Mobile GPU: up to 2.0 (matches prompt guidance without oversizing VRAM buffers).
 * - High-DPI desktop GPU: up to 3.0 for sharp document edges during transitions.
 */
export function computeOptimalRendererPixelRatio({
  devicePixelRatio,
  isSoftwareGl,
  isMobile,
}: PixelRatioInput): number {
  const safeDpr =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  if (isSoftwareGl) {
    return 1;
  }
  const cap = isMobile ? 2 : 3;
  return Math.max(1, Math.min(safeDpr, cap));
}

/**
 * Snaps a CSS pixel coordinate to the nearest physical device pixel boundary so
 * document edges and fine serif strokes do not suffer half-pixel bilinear softening.
 */
export function snapToDevicePixel(valuePx: number, devicePixelRatio = 1): number {
  if (!Number.isFinite(valuePx)) return 0;
  const safeDpr =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const snapped = Math.round(valuePx * safeDpr) / safeDpr;
  return Math.abs(snapped) < 1e-7 ? 0 : snapped;
}

/**
 * Computes an even integer pixel dimension for centered containers so `-50%`
 * centering or `(container - width) / 2` never lands on a half-pixel boundary.
 */
export function roundToEvenPx(valuePx: number): number {
  if (!Number.isFinite(valuePx) || valuePx <= 0) return 0;
  return Math.max(2, Math.round(valuePx / 2) * 2);
}

/**
 * Computes exact source-to-display pixel fidelity metrics for QA validation of
 * certificate rendering quality across standard and high-DPI displays.
 */
export function computeTextureFidelityMetrics(params: {
  naturalWidth: number;
  naturalHeight: number;
  displayCssWidth: number;
  displayCssHeight: number;
  devicePixelRatio: number;
}): TextureFidelityMetrics {
  const safeDpr =
    Number.isFinite(params.devicePixelRatio) && params.devicePixelRatio > 0
      ? params.devicePixelRatio
      : 1;
  const safeNatW = Math.max(1, params.naturalWidth);
  const safeNatH = Math.max(1, params.naturalHeight);
  const safeDispW = Math.max(1, params.displayCssWidth);
  const safeDispH = Math.max(1, params.displayCssHeight);

  const physicalDisplayWidth = safeDispW * safeDpr;
  const physicalDisplayHeight = safeDispH * safeDpr;
  const coverageRatioX = safeNatW / physicalDisplayWidth;
  const coverageRatioY = safeNatH / physicalDisplayHeight;
  const minification = Math.max(coverageRatioX, coverageRatioY);
  const estimatedMipLod = minification > 1 ? Math.log2(minification) : 0;

  return {
    naturalWidth: params.naturalWidth,
    naturalHeight: params.naturalHeight,
    displayCssWidth: params.displayCssWidth,
    displayCssHeight: params.displayCssHeight,
    devicePixelRatio: safeDpr,
    physicalDisplayWidth,
    physicalDisplayHeight,
    coverageRatioX,
    coverageRatioY,
    estimatedMipLod,
    isUpscaled: coverageRatioX < 0.999 || coverageRatioY < 0.999,
  };
}

/**
 * Computes an adaptive texture scale factor for procedural editorial canvases so
 * typography and vector SVG logos stay razor-sharp during WebGL transitions while
 * staying safely inside GPU MAX_TEXTURE_SIZE.
 */
export function computeEditorialCanvasDimensions(
  baseWidth: number,
  baseHeight: number,
  devicePixelRatio: number,
  maxTextureSize: number
): { width: number; height: number; scale: number } {
  const safeDpr =
    Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const safeMax = Math.max(baseWidth, Math.min(4096, maxTextureSize || 2048));
  const desiredScale = Math.max(1, Math.min(safeDpr, 2));
  const maxAllowedScale = Math.min(safeMax / baseWidth, safeMax / baseHeight);
  const scale = Math.max(1, Math.min(desiredScale, maxAllowedScale));

  return {
    width: Math.round(baseWidth * scale),
    height: Math.round(baseHeight * scale),
    scale,
  };
}

/**
 * Decides whether the hybrid WebGL cloth-wave overlay should actively draw.
 * At rest, native HTML <img> and SVG editorial rendering own 100% of the viewport
 * for maximum document clarity and zero resting vertex warp.
 */
export function shouldEngageWebGLOverlay(params: {
  isDragging: boolean;
  isTransitioning: boolean;
  dragVelocityNorm: number;
  reducedMotion: boolean;
  webglAvailable: boolean;
  allVisibleReady: boolean;
}): boolean {
  if (params.reducedMotion || !params.webglAvailable || !params.allVisibleReady) {
    return false;
  }
  return (
    params.isDragging ||
    params.isTransitioning ||
    Math.abs(params.dragVelocityNorm) > 0.015
  );
}
