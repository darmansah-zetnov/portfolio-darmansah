export interface AutoHideInput {
  scrollY: number;
  lastScrollY: number;
  currentlyVisible: boolean;
  isMenuOpen: boolean;
  topSafeZone?: number;
  threshold?: number;
}

export interface AutoHideResult {
  visible: boolean;
  nextLastScrollY: number;
}

/**
 * Pure scroll-direction auto-hide state machine with threshold hysteresis
 * to prevent flickering on tiny scroll jitters or trackpad bounce.
 */
export function computeAutoHideVisibility({
  scrollY,
  lastScrollY,
  currentlyVisible,
  isMenuOpen,
  topSafeZone = 48,
  threshold = 18,
}: AutoHideInput): AutoHideResult {
  const safeScroll = Math.max(scrollY, 0);

  if (isMenuOpen || safeScroll <= topSafeZone) {
    return { visible: true, nextLastScrollY: safeScroll };
  }

  const delta = safeScroll - lastScrollY;
  if (Math.abs(delta) < threshold) {
    return { visible: currentlyVisible, nextLastScrollY: lastScrollY };
  }

  return {
    visible: delta < 0,
    nextLastScrollY: safeScroll,
  };
}

/**
 * Smooth cubic ease-in-out curve for coordinated 3D cross-fade transitions.
 */
export function smoothBlend(value: number): number {
  const t = Math.min(Math.max(value, 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * Computes opacity weight for a sculpture whose DOM anchor center sits at `distance`
 * normalized by `viewportHeight`. Returns 0 outside fade radius so offscreen items skip rendering.
 */
export function computeAnchorOpacity(anchorCenterY: number, viewportHeight: number): number {
  if (viewportHeight <= 0) return 0;
  const distNorm = Math.abs(anchorCenterY - viewportHeight * 0.5) / (viewportHeight * 0.62);
  if (distNorm >= 1) return 0;
  // Hold crisp full visibility near viewport center, taper smoothly across edges
  const coreFade = Math.max(0, 1 - Math.max(0, distNorm - 0.28) / 0.72);
  return smoothBlend(coreFade);
}

export const MENU_OPEN_DURATION_MS = 760;
export const MENU_CLOSE_DURATION_MS = 640;
export const MENU_LINK_STAGGER_MS = 65;

/** Unified global radial page transition timings (550–800ms smooth editorial range). */
export const RADIAL_COVER_DURATION_MS = 620;
export const RADIAL_REVEAL_DURATION_MS = 640;
export const RADIAL_REDUCED_DURATION_MS = 140;

export interface RadialRevealGeometry {
  originX: number;
  originY: number;
  radius: number;
}

/**
 * Computes the viewport-relative center origin and farthest-corner covering
 * radius for the circular reveal menu aperture with a 32px safety margin so
 * all four corners are cleanly enclosed on desktop, tablet, and mobile.
 */
export function computeRadialRevealGeometry(
  triggerRect: { left: number; top: number; width: number; height: number } | null | undefined,
  viewportWidth: number,
  viewportHeight: number,
  marginPx = 32
): RadialRevealGeometry {
  const safeW = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 1024);
  const safeH = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : 768);
  const rawX = triggerRect ? triggerRect.left + triggerRect.width / 2 : safeW - 44;
  const rawY = triggerRect ? triggerRect.top + triggerRect.height / 2 : 30;
  const originX = Math.round(Math.max(0, Math.min(safeW, rawX)) * 10) / 10;
  const originY = Math.round(Math.max(0, Math.min(safeH, rawY)) * 10) / 10;
  const maxDx = Math.max(originX, safeW - originX);
  const maxDy = Math.max(originY, safeH - originY);
  const radius = Math.ceil(Math.hypot(maxDx, maxDy) + Math.max(0, marginPx));
  return { originX, originY, radius };
}
