import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampRecoveredDwellMs,
  shouldCancelCarouselMotion,
  shouldPauseCarouselDwell,
  subscribePageLifecycle,
} from './pageLifecycle.ts';

interface MockListenerMap {
  [event: string]: Array<(event?: unknown) => void>;
}

function installMockDom(initialState: 'visible' | 'hidden' = 'visible') {
  const docListeners: MockListenerMap = {};
  const winListeners: MockListenerMap = {};
  const mockDoc = {
    visibilityState: initialState,
    addEventListener(type: string, fn: (event?: unknown) => void) {
      (docListeners[type] ||= []).push(fn);
    },
    removeEventListener(type: string, fn: (event?: unknown) => void) {
      docListeners[type] = (docListeners[type] || []).filter((l) => l !== fn);
    },
  };
  const mockWin = {
    addEventListener(type: string, fn: (event?: unknown) => void) {
      (winListeners[type] ||= []).push(fn);
    },
    removeEventListener(type: string, fn: (event?: unknown) => void) {
      winListeners[type] = (winListeners[type] || []).filter((l) => l !== fn);
    },
  };

  const prevDoc = (globalThis as { document?: unknown }).document;
  const prevWin = (globalThis as { window?: unknown }).window;
  (globalThis as { document?: unknown }).document = mockDoc;
  (globalThis as { window?: unknown }).window = mockWin;

  const emitDoc = (type: string, event?: unknown) => {
    for (const fn of [...(docListeners[type] || [])]) fn(event);
  };
  const emitWin = (type: string, event?: unknown) => {
    for (const fn of [...(winListeners[type] || [])]) fn(event);
  };
  const restore = () => {
    (globalThis as { document?: unknown }).document = prevDoc;
    (globalThis as { window?: unknown }).window = prevWin;
  };
  const listenerCount = () => ({
    doc: Object.values(docListeners).reduce((acc, arr) => acc + arr.length, 0),
    win: Object.values(winListeners).reduce((acc, arr) => acc + arr.length, 0),
  });

  return { mockDoc, emitDoc, emitWin, restore, listenerCount };
}

test('shouldCancelCarouselMotion prevents plain blur from orphaning in-flight GSAP transitions', () => {
  // Plain blur while not dragging and not force-settling MUST NOT bump token or orphan tween
  assert.equal(
    shouldCancelCarouselMotion({
      wasDragging: false,
      forceSettleMotion: false,
      hasActiveTransition: true,
      hasActiveIndicatorTween: true,
    }),
    false
  );
  // Active drag cancellation always cancels & settles motion
  assert.equal(
    shouldCancelCarouselMotion({
      wasDragging: true,
      forceSettleMotion: false,
      hasActiveTransition: false,
      hasActiveIndicatorTween: false,
    }),
    true
  );
  // Hide/pagehide force-settle cancels only when a tween is actually running
  assert.equal(
    shouldCancelCarouselMotion({
      wasDragging: false,
      forceSettleMotion: true,
      hasActiveTransition: true,
      hasActiveIndicatorTween: false,
    }),
    true
  );
  assert.equal(
    shouldCancelCarouselMotion({
      wasDragging: false,
      forceSettleMotion: true,
      hasActiveTransition: false,
      hasActiveIndicatorTween: true,
    }),
    true
  );
  assert.equal(
    shouldCancelCarouselMotion({
      wasDragging: false,
      forceSettleMotion: true,
      hasActiveTransition: false,
      hasActiveIndicatorTween: false,
    }),
    false
  );
});

test('shouldPauseCarouselDwell & clampRecoveredDwellMs guard foreground resume invariants', () => {
  assert.equal(
    shouldPauseCarouselDwell({
      tabVisible: true,
      syncingReturnFocus: false,
      dragging: false,
      transitioning: false,
      indicatorGliding: false,
    }),
    false
  );
  assert.equal(
    shouldPauseCarouselDwell({
      tabVisible: false,
      syncingReturnFocus: false,
      dragging: false,
      transitioning: false,
      indicatorGliding: false,
    }),
    true
  );
  assert.equal(
    shouldPauseCarouselDwell({
      tabVisible: true,
      syncingReturnFocus: false,
      dragging: false,
      transitioning: true,
      indicatorGliding: false,
    }),
    true
  );
  assert.equal(clampRecoveredDwellMs(-50, 4000), 0);
  assert.equal(clampRecoveredDwellMs(Number.NaN, 4000), 0);
  assert.equal(clampRecoveredDwellMs(1820, 4000), 1820);
  assert.equal(clampRecoveredDwellMs(99999, 4000), 3999);
});

test('subscribePageLifecycle handles app switch, bfcache pageshow, deduplication, and full cleanup', () => {
  const env = installMockDom('visible');
  try {
    const events: string[] = [];
    const unsubscribe = subscribePageLifecycle({
      listenFocus: true,
      onBlur: () => events.push('blur'),
      onHide: (reason) => events.push(`hide:${reason}`),
      onResume: ({ reason, persisted }) => events.push(`resume:${reason}:${persisted}`),
    });

    // Duplicate focus while already visible must not emit redundant resume
    env.emitWin('focus');
    assert.deepEqual(events, []);

    // Plain blur triggers gesture blur only (not hide)
    env.emitWin('blur');
    assert.deepEqual(events, ['blur']);

    // Tab hidden then pagehide then return via visibilitychange + focus
    env.mockDoc.visibilityState = 'hidden';
    env.emitDoc('visibilitychange');
    env.emitDoc('visibilitychange'); // duplicate hidden ignored
    env.emitWin('pagehide'); // pagehide still safely notifies
    env.mockDoc.visibilityState = 'visible';
    env.emitDoc('visibilitychange');
    env.emitWin('focus'); // deduplicated after visibilitychange resume
    assert.deepEqual(events, [
      'blur',
      'hide:visibilitychange',
      'hide:pagehide',
      'resume:visibilitychange:false',
    ]);

    // Back-Forward Cache restore MUST always notify onResume with persisted=true
    env.emitWin('pageshow', { persisted: true });
    assert.equal(events[events.length - 1], 'resume:pageshow:true');

    // Cleanup removes every single listener (zero leaks)
    unsubscribe();
    assert.deepEqual(env.listenerCount(), { doc: 0, win: 0 });
  } finally {
    env.restore();
  }
});
