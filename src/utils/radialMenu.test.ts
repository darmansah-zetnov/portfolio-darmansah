import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MENU_CLOSE_DURATION_MS,
  MENU_LINK_STAGGER_MS,
  MENU_OPEN_DURATION_MS,
  computeRadialRevealGeometry,
} from './navigation';

test('computeRadialRevealGeometry anchors origin to trigger center and covers all four corners', () => {
  const cases = [
    { vw: 1440, vh: 900, rect: { left: 1368, top: 8, width: 44, height: 44 } },
    { vw: 1024, vh: 768, rect: { left: 952, top: 8, width: 44, height: 44 } },
    { vw: 390, vh: 844, rect: { left: 330, top: 4, width: 44, height: 44 } },
  ];

  for (const c of cases) {
    const geo = computeRadialRevealGeometry(c.rect, c.vw, c.vh);
    assert.equal(geo.originX, c.rect.left + c.rect.width / 2);
    assert.equal(geo.originY, c.rect.top + c.rect.height / 2);

    // Every corner of the viewport must lie strictly inside the final circle radius
    const corners = [
      [0, 0],
      [c.vw, 0],
      [0, c.vh],
      [c.vw, c.vh],
    ];
    for (const [cx, cy] of corners) {
      const dist = Math.hypot(cx - geo.originX, cy - geo.originY);
      assert.ok(geo.radius > dist, `Expected radius ${geo.radius} > corner distance ${dist}`);
    }
  }
});

test('radial menu timings fall within smooth editorial motion targets', () => {
  assert.ok(MENU_OPEN_DURATION_MS >= 650 && MENU_OPEN_DURATION_MS <= 850);
  assert.ok(MENU_CLOSE_DURATION_MS >= 550 && MENU_CLOSE_DURATION_MS <= 750);
  assert.ok(MENU_LINK_STAGGER_MS >= 50 && MENU_LINK_STAGGER_MS <= 90);
});
