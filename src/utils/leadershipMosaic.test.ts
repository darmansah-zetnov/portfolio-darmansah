import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEADERSHIP_ARTIFACTS,
  SPATIAL_ARCHIVE_THRESHOLD,
  resolveLeadershipArchiveMode,
  type LeadershipArtifact,
} from '../data/leadership';
import {
  computeMosaicTilePose,
  computeSpatialMosaicLayout,
} from './leadershipMosaic';

function createSyntheticTestFixtures(): LeadershipArtifact[] {
  // Strictly isolated in-memory test fixtures (never used by production UI)
  return [
    {
      id: 't-1',
      src: '/assets/test/1.jpg',
      mediaType: 'certificate',
      alt: { en: '1', id: '1' },
      title: { en: 'One', id: 'Satu' },
      aspectRatio: 1.414,
      hierarchy: 'primary',
    },
    {
      id: 't-2',
      src: '/assets/test/2.jpg',
      mediaType: 'photograph',
      alt: { en: '2', id: '2' },
      title: { en: 'Two', id: 'Dua' },
      aspectRatio: 1.5,
      hierarchy: 'feature',
    },
    {
      id: 't-3',
      src: '/assets/test/3.jpg',
      mediaType: 'document',
      alt: { en: '3', id: '3' },
      title: { en: 'Three', id: 'Tiga' },
      aspectRatio: 0.75,
      hierarchy: 'supporting',
    },
    {
      id: 't-4',
      src: '/assets/test/4.jpg',
      mediaType: 'diagram',
      alt: { en: '4', id: '4' },
      title: { en: 'Four', id: 'Empat' },
      aspectRatio: 1.6,
      hierarchy: 'supporting',
    },
    {
      id: 't-5',
      src: '/assets/test/5.jpg',
      mediaType: 'presentation',
      alt: { en: '5', id: '5' },
      title: { en: 'Five', id: 'Lima' },
      aspectRatio: 1.778,
      hierarchy: 'feature',
    },
  ];
}

test('resolveLeadershipArchiveMode keeps current single real artifact in State A (featured)', () => {
  assert.equal(resolveLeadershipArchiveMode(LEADERSHIP_ARTIFACTS.length), 'featured');
  assert.equal(resolveLeadershipArchiveMode(1), 'featured');
  assert.equal(resolveLeadershipArchiveMode(3), 'featured');
  assert.equal(resolveLeadershipArchiveMode(SPATIAL_ARCHIVE_THRESHOLD), 'archive');
  assert.equal(resolveLeadershipArchiveMode(6), 'archive');
  // Supports configurable threshold
  assert.equal(resolveLeadershipArchiveMode(3, 3), 'archive');
});

test('computeSpatialMosaicLayout returns empty layout below threshold so zero placeholders render', () => {
  const layout = computeSpatialMosaicLayout(LEADERSHIP_ARTIFACTS, 1440);
  assert.equal(layout.tiles.length, 0);
  assert.equal(layout.rows, 0);
  assert.equal(layout.totalWidthPx, 0);
});

test('computeSpatialMosaicLayout produces varied non-overlapping staggered tiles preserving aspect ratios', () => {
  const fixtures = createSyntheticTestFixtures();
  const desktop = computeSpatialMosaicLayout(fixtures, 1440, 4);

  assert.equal(desktop.rows, 2);
  assert.equal(desktop.tiles.length, fixtures.length);
  assert.ok(desktop.totalWidthPx > 0 && desktop.totalHeightPx > 0);

  // Verify varied heights based on editorial hierarchy
  const primary = desktop.tiles.find((t) => t.artifactId === 't-1')!;
  const supporting = desktop.tiles.find((t) => t.artifactId === 't-4')!;
  assert.ok(primary.heightPx > supporting.heightPx);

  // Verify natural aspect ratio preservation (within 1px rounding tolerance)
  for (const tile of desktop.tiles) {
    const source = fixtures[tile.index];
    const ratioDiff = Math.abs(tile.widthPx / tile.heightPx - source.aspectRatio);
    assert.ok(ratioDiff < 0.04, `Expected preserved ratio for ${tile.artifactId}, got diff ${ratioDiff}`);
  }

  // Verify zero overlap between any pair of tiles on the same row
  for (let i = 0; i < desktop.tiles.length; i += 1) {
    for (let j = i + 1; j < desktop.tiles.length; j += 1) {
      const a = desktop.tiles[i];
      const b = desktop.tiles[j];
      if (a.row !== b.row) continue;
      const separated = a.xPx + a.widthPx <= b.xPx || b.xPx + b.widthPx <= a.xPx;
      assert.ok(separated, `Tiles ${a.artifactId} and ${b.artifactId} overlapped on row ${a.row}`);
    }
  }
});

test('computeMosaicTilePose applies restrained shallow-arc yaw and Z depth without dome curvature', () => {
  const fixtures = createSyntheticTestFixtures();
  const desktop = computeSpatialMosaicLayout(fixtures, 1440, 4);
  const firstTile = desktop.tiles[0];

  const centerPose = computeMosaicTilePose(firstTile, firstTile.centerXPx, 1440, 1120);
  assert.equal(centerPose.rotateYDeg, 0);
  assert.equal(centerPose.zPx, 0);
  assert.equal(centerPose.yPx, 0);

  const sidePose = computeMosaicTilePose(firstTile, firstTile.centerXPx + 900, 1440, 1120);
  assert.equal(sidePose.yPx, 0);
  assert.ok(Math.abs(sidePose.rotateYDeg) <= 5);
  assert.ok(sidePose.zPx <= 0 && sidePose.zPx >= -30);
});
