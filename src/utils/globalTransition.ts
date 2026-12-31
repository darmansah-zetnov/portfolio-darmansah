import {
  findAchievementIdByRoute,
  type AchievementItem,
  ACHIEVEMENT_ITEMS,
} from '../data/achievements';
import {
  computeRadialRevealGeometry,
  type RadialRevealGeometry,
} from './navigation';

export type TransitionPhase =
  | 'idle'
  | 'covering'
  | 'navigating'
  | 'destination-ready'
  | 'revealing'
  | 'completed'
  | 'error';

export type TransitionEvent =
  | 'START'
  | 'COVER_COMPLETE'
  | 'ROUTE_COMMITTED'
  | 'DESTINATION_READY'
  | 'REVEAL_COMPLETE'
  | 'ERROR'
  | 'RESET';

export type TransitionSource = 'control' | 'menu' | 'popstate';

export const SPECIALIST_RETURN_ROUTES = [
  '/leadership',
  '/engineering',
  '/innovation',
] as const;

export type SpecialistReturnRoute = (typeof SPECIALIST_RETURN_ROUTES)[number];

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface HomeReturnStatePayload {
  returnFrom: SpecialistReturnRoute;
  focusAchievementId: string;
}

export interface ClickEventLike {
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  button?: number;
  defaultPrevented?: boolean;
}

export function normalizeRoutePath(pathname: string): string {
  const cleaned = pathname.split('?')[0]?.split('#')[0]?.trim().toLowerCase() ?? '/';
  const withoutTrailing = cleaned.replace(/\/+$/, '');
  return withoutTrailing.length > 0 ? withoutTrailing : '/';
}

export function isSpecialistReturnRoute(pathname: string): pathname is SpecialistReturnRoute {
  const normalized = normalizeRoutePath(pathname);
  return (SPECIALIST_RETURN_ROUTES as readonly string[]).includes(normalized);
}

/**
 * Returns true only when a transition may begin. Prevents rapid double-clicks
 * from spawning overlapping radial animations or corrupting route state.
 */
export function canStartTransition(phase: TransitionPhase): boolean {
  return phase === 'idle' || phase === 'completed' || phase === 'error';
}

/**
 * Pure deterministic state machine for the global radial cover-and-reveal lifecycle.
 */
export function transitionPhaseNext(
  current: TransitionPhase,
  event: TransitionEvent
): TransitionPhase {
  if (event === 'ERROR') {
    return 'error';
  }
  if (event === 'RESET') {
    return 'idle';
  }

  switch (current) {
    case 'idle':
    case 'completed':
    case 'error':
      return event === 'START' ? 'covering' : 'idle';
    case 'covering':
      if (event === 'COVER_COMPLETE') return 'navigating';
      return current;
    case 'navigating':
      if (event === 'DESTINATION_READY') return 'destination-ready';
      if (event === 'ROUTE_COMMITTED') return 'navigating';
      return current;
    case 'destination-ready':
      if (event === 'DESTINATION_READY') return 'revealing';
      if (event === 'REVEAL_COMPLETE') return 'completed';
      return current;
    case 'revealing':
      if (event === 'REVEAL_COMPLETE') return 'completed';
      return current;
    default:
      return 'idle';
  }
}

/**
 * Returns true only for unmodified primary-button left clicks that have not
 * already been cancelled by an inner interaction handler (e.g. carousel drag).
 */
export function isPlainLeftClick(event: ClickEventLike | null | undefined): boolean {
  if (!event) return false;
  if (event.defaultPrevented) return false;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if (typeof event.button === 'number' && event.button !== 0) return false;
  return true;
}

/**
 * Identifies same-origin internal application routes that should use the global
 * radial transition system. External URLs, mailto:, tel:, and hash fragments
 * always bypass the transition.
 */
export function isInternalRouteHref(href: string | null | undefined): boolean {
  if (!href || typeof href !== 'string') return false;
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#')) return false;
  if (/^(mailto:|tel:|javascript:|data:|blob:)/i.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  return trimmed.startsWith('/');
}

/**
 * Computes safe viewport-relative origin coordinates and farthest-corner radius,
 * delegating directly to the existing MENU/CLOSE geometry helper.
 */
export function computeSafeOriginGeometry(
  rect: RectLike | null | undefined,
  viewportWidth: number,
  viewportHeight: number
): RadialRevealGeometry {
  const safeW = Math.max(1, Number.isFinite(viewportWidth) ? viewportWidth : 1024);
  const safeH = Math.max(1, Number.isFinite(viewportHeight) ? viewportHeight : 768);
  const validRect =
    rect &&
    Number.isFinite(rect.left) &&
    Number.isFinite(rect.top) &&
    Number.isFinite(rect.width) &&
    Number.isFinite(rect.height) &&
    (rect.width > 0 || rect.height > 0)
      ? rect
      : {
          left: safeW * 0.5,
          top: safeH * 0.5,
          width: 0,
          height: 0,
        };
  return computeRadialRevealGeometry(validRect, safeW, safeH);
}

/**
 * Builds context-aware Return Home router state strictly for specialist routes
 * backed by an actual entry in ACHIEVEMENT_ITEMS. Returns undefined for
 * /philosophy (no matching slide), /, or unknown paths so default homepage
 * behavior is preserved without forcing an unrelated certificate.
 */
export function buildHomeReturnState(
  originPathname: string,
  items: readonly AchievementItem[] = ACHIEVEMENT_ITEMS
): HomeReturnStatePayload | undefined {
  const normalized = normalizeRoutePath(originPathname);
  if (!isSpecialistReturnRoute(normalized)) return undefined;
  const focusAchievementId = findAchievementIdByRoute(normalized, items);
  if (!focusAchievementId) return undefined;
  return {
    returnFrom: normalized,
    focusAchievementId,
  };
}

export const TRANSITION_SURFACE_TOKENS = {
  light: '#BFBFBF',
  homeLight: '#BFBFBF',
  dark: '#000000',
} as const;

/**
 * Single centralized theme-aware resolver for the global radial transition surface.
 * Derives strictly from the application's resolved global Light/Dark theme and
 * matches the destination page surface token so Light Theme always expands light
 * and Dark Theme always expands dark across every route transition.
 */
export function resolveTransitionOverlaySurface(params: {
  fromPath?: string;
  toPath: string;
  theme: 'dark' | 'light';
}): string {
  if (params.theme !== 'light') {
    return TRANSITION_SURFACE_TOKENS.dark;
  }
  const toNorm = normalizeRoutePath(params.toPath);
  if (toNorm === '/') {
    return TRANSITION_SURFACE_TOKENS.homeLight;
  }
  return TRANSITION_SURFACE_TOKENS.light;
}

export function shouldInterceptBrowserPop(params: {
  navigationType: string;
  activeTransitionTarget: string | null;
  pathname: string;
}): boolean {
  if (params.navigationType !== 'POP') return false;
  if (params.activeTransitionTarget) {
    return normalizeRoutePath(params.activeTransitionTarget) !== normalizeRoutePath(params.pathname);
  }
  return true;
}
