/**
 * Shared browser page lifecycle coordinator for safe background/foreground
 * recovery across visibilitychange, pagehide/pageshow (bfcache), and window
 * blur/focus without duplicate listeners or redundant hide/resume bursts.
 */

export type LifecycleHideReason = 'visibilitychange' | 'pagehide';
export type LifecycleResumeReason = 'visibilitychange' | 'pageshow' | 'focus';

export interface LifecycleResumeEvent {
  reason: LifecycleResumeReason;
  /** True when the browser restored the page from Back-Forward Cache (bfcache). */
  persisted: boolean;
}

export interface PageLifecycleHandlers {
  onHide?: (reason: LifecycleHideReason) => void;
  onResume?: (event: LifecycleResumeEvent) => void;
  /** Optional blur hook strictly for transient gesture cancellation (never hides the page). */
  onBlur?: () => void;
  /** Also check recovery on window focus if document is visible. */
  listenFocus?: boolean;
}

export function isDocumentVisible(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState === 'visible';
}

export function subscribePageLifecycle(handlers: PageLifecycleHandlers): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let isHidden = !isDocumentVisible();

  const triggerHide = (reason: LifecycleHideReason) => {
    if (isHidden && reason !== 'pagehide') return;
    isHidden = true;
    handlers.onHide?.(reason);
  };

  const triggerResume = (reason: LifecycleResumeReason, persisted = false) => {
    if (!isDocumentVisible() && !persisted) return;
    // Always notify on bfcache pageshow restore; otherwise deduplicate redundant resume signals.
    if (!isHidden && !persisted && reason === 'focus') return;
    isHidden = false;
    handlers.onResume?.({ reason, persisted });
  };

  const handleVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      triggerHide('visibilitychange');
    } else {
      triggerResume('visibilitychange', false);
    }
  };

  const handlePageHide = () => {
    triggerHide('pagehide');
  };

  const handlePageShow = (event: PageTransitionEvent) => {
    triggerResume('pageshow', Boolean(event.persisted));
  };

  const handleBlur = () => {
    handlers.onBlur?.();
  };

  const handleFocus = () => {
    if (handlers.listenFocus && isDocumentVisible()) {
      triggerResume('focus', false);
    }
  };

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
  window.addEventListener('pageshow', handlePageShow);
  if (handlers.onBlur) {
    window.addEventListener('blur', handleBlur);
  }
  if (handlers.listenFocus) {
    window.addEventListener('focus', handleFocus);
  }

  return () => {
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('pagehide', handlePageHide);
    window.removeEventListener('pageshow', handlePageShow);
    if (handlers.onBlur) {
      window.removeEventListener('blur', handleBlur);
    }
    if (handlers.listenFocus) {
      window.removeEventListener('focus', handleFocus);
    }
  };
}

/**
 * Pure helper computing whether the carousel auto-rotation loop can tick cleanly.
 */
export function shouldPauseCarouselDwell(state: {
  tabVisible: boolean;
  syncingReturnFocus: boolean;
  dragging: boolean;
  transitioning: boolean;
  indicatorGliding: boolean;
}): boolean {
  return (
    !state.tabVisible ||
    state.syncingReturnFocus ||
    state.dragging ||
    state.transitioning ||
    state.indicatorGliding
  );
}

/**
 * Pure helper determining whether an interrupted drag/transition requires killing
 * active tweens and bumping the transition cancellation token.
 * Prevents plain blur/focus events from silently orphaning in-flight GSAP tweens.
 */
export function shouldCancelCarouselMotion(params: {
  wasDragging: boolean;
  forceSettleMotion: boolean;
  hasActiveTransition: boolean;
  hasActiveIndicatorTween: boolean;
}): boolean {
  if (params.wasDragging) return true;
  if (!params.forceSettleMotion) return false;
  return params.hasActiveTransition || params.hasActiveIndicatorTween;
}

/**
 * Safely clamps recovered dwell elapsed time so returning from background never
 * produces NaN, negative progress, or skipped multi-slide jumps.
 */
export function clampRecoveredDwellMs(elapsedMs: number, dwellDurationMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  if (!Number.isFinite(dwellDurationMs) || dwellDurationMs <= 0) return 0;
  return Math.min(Math.max(0, dwellDurationMs - 1), elapsedMs);
}
