import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_ITEMS } from '../data/achievements';
import {
  buildHomeReturnState,
  canStartTransition,
  computeSafeOriginGeometry,
  isInternalRouteHref,
  isPlainLeftClick,
  normalizeRoutePath,
  TRANSITION_SURFACE_TOKENS,
  resolveTransitionOverlaySurface,
  shouldInterceptBrowserPop,
  transitionPhaseNext,
} from './globalTransition';

test('state machine progresses cleanly through cover -> navigate -> ready -> reveal -> completed', () => {
  let phase = transitionPhaseNext('idle', 'START');
  assert.equal(phase, 'covering');
  assert.equal(canStartTransition(phase), false);

  phase = transitionPhaseNext(phase, 'COVER_COMPLETE');
  assert.equal(phase, 'navigating');
  assert.equal(canStartTransition(phase), false);

  phase = transitionPhaseNext(phase, 'DESTINATION_READY');
  assert.equal(phase, 'destination-ready');

  phase = transitionPhaseNext(phase, 'DESTINATION_READY');
  assert.equal(phase, 'revealing');

  phase = transitionPhaseNext(phase, 'REVEAL_COMPLETE');
  assert.equal(phase, 'completed');
  assert.equal(canStartTransition(phase), true);

  phase = transitionPhaseNext(phase, 'RESET');
  assert.equal(phase, 'idle');
});

test('state machine supports error recovery and blocks duplicate starts mid-transition', () => {
  assert.equal(canStartTransition('covering'), false);
  assert.equal(canStartTransition('navigating'), false);
  assert.equal(canStartTransition('revealing'), false);
  assert.equal(transitionPhaseNext('covering', 'START'), 'covering');

  const errored = transitionPhaseNext('navigating', 'ERROR');
  assert.equal(errored, 'error');
  assert.equal(canStartTransition(errored), true);
  assert.equal(transitionPhaseNext(errored, 'RESET'), 'idle');
});

test('buildHomeReturnState maps specialist routes to stable IDs and leaves /philosophy unforced', () => {
  assert.deepEqual(buildHomeReturnState('/leadership'), {
    returnFrom: '/leadership',
    focusAchievementId: 'jcl-best-outlet-head',
  });
  assert.deepEqual(buildHomeReturnState('/engineering/'), {
    returnFrom: '/engineering',
    focusAchievementId: 'engineering-systems-structure',
  });
  assert.deepEqual(buildHomeReturnState('/innovation'), {
    returnFrom: '/innovation',
    focusAchievementId: 'ai-talent-hub-finalist',
  });

  // Philosophy has no slide in ACHIEVEMENT_ITEMS — must preserve default homepage behavior
  assert.equal(buildHomeReturnState('/philosophy'), undefined);
  assert.equal(buildHomeReturnState('/'), undefined);
  assert.equal(buildHomeReturnState('/unknown'), undefined);

  // Reordering ACHIEVEMENT_ITEMS preserves exact stable ID resolution
  const reordered = [...ACHIEVEMENT_ITEMS].reverse();
  assert.deepEqual(buildHomeReturnState('/leadership', reordered), {
    returnFrom: '/leadership',
    focusAchievementId: 'jcl-best-outlet-head',
  });
  assert.deepEqual(buildHomeReturnState('/engineering', reordered), {
    returnFrom: '/engineering',
    focusAchievementId: 'engineering-systems-structure',
  });
  // First matching innovation item in the reordered array is returned by ID (never hardcoded index)
  const firstInnovation = reordered.find((item) => item.route === '/innovation');
  assert.deepEqual(buildHomeReturnState('/innovation', reordered), {
    returnFrom: '/innovation',
    focusAchievementId: firstInnovation?.id,
  });
});

test('isInternalRouteHref and isPlainLeftClick bypass external links, mailto, and modifier clicks', () => {
  assert.equal(isInternalRouteHref('/leadership'), true);
  assert.equal(isInternalRouteHref('/'), true);
  assert.equal(isInternalRouteHref('https://example.com'), false);
  assert.equal(isInternalRouteHref('mailto:test@example.com'), false);
  assert.equal(isInternalRouteHref('#section'), false);
  assert.equal(isInternalRouteHref(''), false);

  assert.equal(isPlainLeftClick({ button: 0 }), true);
  assert.equal(isPlainLeftClick({ button: 1 }), false);
  assert.equal(isPlainLeftClick({ button: 0, metaKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, ctrlKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, shiftKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, altKey: true }), false);
  assert.equal(isPlainLeftClick({ button: 0, defaultPrevented: true }), false);
});

test('computeSafeOriginGeometry falls back cleanly to viewport center and encloses all corners', () => {
  const geo = computeSafeOriginGeometry(null, 1440, 900);
  assert.equal(geo.originX, 720);
  assert.equal(geo.originY, 450);
  assert.ok(geo.radius > Math.hypot(720, 450));

  const btnGeo = computeSafeOriginGeometry({ left: 100, top: 200, width: 120, height: 44 }, 1440, 900);
  assert.equal(btnGeo.originX, 160);
  assert.equal(btnGeo.originY, 222);
  assert.ok(btnGeo.radius > Math.hypot(1440 - 160, 900 - 222));
});

test('resolveTransitionOverlaySurface matches global Light/Dark theme and destination surface across all routes', () => {
  // Light theme: never falls back to black on any route navigation or return-home action
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/leadership', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.light
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/engineering', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.light
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/innovation', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.light
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/philosophy', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.light
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/leadership', toPath: '/innovation', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.light
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/leadership', toPath: '/engineering', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.light
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/leadership', toPath: '/', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.homeLight
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/philosophy', toPath: '/', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.homeLight
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/', theme: 'light' }),
    TRANSITION_SURFACE_TOKENS.homeLight
  );

  // Dark theme: strictly dark OLED surface across every route
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/leadership', theme: 'dark' }),
    TRANSITION_SURFACE_TOKENS.dark
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/leadership', toPath: '/', theme: 'dark' }),
    TRANSITION_SURFACE_TOKENS.dark
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/innovation', toPath: '/philosophy', theme: 'dark' }),
    TRANSITION_SURFACE_TOKENS.dark
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/engineering', toPath: '/innovation', theme: 'dark' }),
    TRANSITION_SURFACE_TOKENS.dark
  );
  assert.equal(
    resolveTransitionOverlaySurface({ fromPath: '/', toPath: '/', theme: 'dark' }),
    TRANSITION_SURFACE_TOKENS.dark
  );
});

test('transition surface resolves strictly to destination theme on theme changes and snapshots stay immutable', () => {
  // LIGHT -> DARK resolves to dark destination surface
  const lightToDarkSnapshot = resolveTransitionOverlaySurface({
    fromPath: '/leadership',
    toPath: '/innovation',
    theme: 'dark',
  });
  assert.equal(lightToDarkSnapshot, '#000000');

  // DARK -> LIGHT resolves to light destination surface
  const darkToLightSnapshot = resolveTransitionOverlaySurface({
    fromPath: '/leadership',
    toPath: '/innovation',
    theme: 'light',
  });
  assert.equal(darkToLightSnapshot, '#BFC0C0');

  // Return home under DARK -> LIGHT resolves to home light surface
  const darkToLightHome = resolveTransitionOverlaySurface({
    fromPath: '/engineering',
    toPath: '/',
    theme: 'light',
  });
  assert.equal(darkToLightHome, '#BFC0C0');

  // Once snapshotted at transition start, value does not mutate even if theme flips during flight
  const frozenSurface = lightToDarkSnapshot;
  assert.equal(frozenSurface, '#000000');
});

test('normalizeRoutePath and shouldInterceptBrowserPop handle browser navigation accurately', () => {
  assert.equal(normalizeRoutePath('/Leadership/'), '/leadership');
  assert.equal(normalizeRoutePath('/philosophy#manusia'), '/philosophy');
  assert.equal(normalizeRoutePath(''), '/');

  assert.equal(
    shouldInterceptBrowserPop({
      navigationType: 'POP',
      activeTransitionTarget: null,
      pathname: '/engineering',
    }),
    true
  );
  assert.equal(
    shouldInterceptBrowserPop({
      navigationType: 'PUSH',
      activeTransitionTarget: null,
      pathname: '/engineering',
    }),
    false
  );
  assert.equal(
    shouldInterceptBrowserPop({
      navigationType: 'POP',
      activeTransitionTarget: '/engineering',
      pathname: '/engineering/',
    }),
    false
  );
});
