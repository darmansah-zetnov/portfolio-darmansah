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
