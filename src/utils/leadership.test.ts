import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_ITEMS } from '../data/achievements';
import {
  LEADERSHIP_ARTIFACTS,
  LEADERSHIP_CONTENT_SECTIONS,
  VIEWER_ZOOM_LEVELS,
  getLeadershipMediaTypeLabel,
  getNextViewerZoom,
  resolveArtifactIndexById,
  wrapArtifactIndex,
} from '../data/leadership';

test('LEADERSHIP_ARTIFACTS derives verified leadership certificates from ACHIEVEMENT_ITEMS without duplication', () => {
  const expectedSource = ACHIEVEMENT_ITEMS.filter(
    (item) => item.category === 'leadership' && item.plateKind === 'certificate' && item.imageSrc
  );

  assert.equal(LEADERSHIP_ARTIFACTS.length, expectedSource.length);
  assert.ok(LEADERSHIP_ARTIFACTS.length >= 1);

  const ids = LEADERSHIP_ARTIFACTS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes('jcl-best-outlet-head'));

  for (const artifact of LEADERSHIP_ARTIFACTS) {
    assert.ok(artifact.src.startsWith('/assets/'));
    assert.ok(Number.isFinite(artifact.aspectRatio) && artifact.aspectRatio > 0);
    assert.ok(artifact.title.en.trim().length > 0);
    assert.ok(artifact.title.id.trim().length > 0);
    assert.ok(artifact.issuer?.en.trim().length);
    for (const field of artifact.metadata ?? []) {
      assert.ok(field.label.trim().length > 0);
      assert.ok(field.value.trim().length > 0);
      assert.notEqual(field.label, 'ISSUER');
    }
  }
});

test('LEADERSHIP_CONTENT_SECTIONS remains strictly empty until factual content is supplied', () => {
  assert.deepEqual(LEADERSHIP_CONTENT_SECTIONS, []);
});

test('getLeadershipMediaTypeLabel returns localized labels', () => {
  assert.equal(getLeadershipMediaTypeLabel('certificate', 'en'), 'Certificate');
  assert.equal(getLeadershipMediaTypeLabel('certificate', 'id'), 'Sertifikat');
  assert.equal(getLeadershipMediaTypeLabel('photograph', 'en'), 'Photograph');
  assert.equal(getLeadershipMediaTypeLabel('documentation', 'id'), 'Dokumentasi');
});

test('resolveArtifactIndexById resolves matching id and safely falls back to 0', () => {
  assert.equal(resolveArtifactIndexById([], 'anything'), 0);
  assert.equal(resolveArtifactIndexById(LEADERSHIP_ARTIFACTS, null), 0);
  assert.equal(resolveArtifactIndexById(LEADERSHIP_ARTIFACTS, 'missing-id'), 0);
  assert.equal(
    resolveArtifactIndexById(LEADERSHIP_ARTIFACTS, LEADERSHIP_ARTIFACTS[0].id),
    0
  );
});

test('wrapArtifactIndex wraps circularly and handles empty collections', () => {
  assert.equal(wrapArtifactIndex(0, 0), 0);
  assert.equal(wrapArtifactIndex(-1, 3), 2);
  assert.equal(wrapArtifactIndex(3, 3), 0);
  assert.equal(wrapArtifactIndex(4, 3), 1);
  assert.equal(wrapArtifactIndex(0, 1), 0);
  assert.equal(wrapArtifactIndex(-1, 1), 0);
});

test('getNextViewerZoom cycles through VIEWER_ZOOM_LEVELS and resets unknown values', () => {
  assert.equal(getNextViewerZoom(VIEWER_ZOOM_LEVELS[0]), VIEWER_ZOOM_LEVELS[1]);
  assert.equal(getNextViewerZoom(VIEWER_ZOOM_LEVELS[1]), VIEWER_ZOOM_LEVELS[2]);
  assert.equal(getNextViewerZoom(VIEWER_ZOOM_LEVELS[2]), VIEWER_ZOOM_LEVELS[0]);
  assert.equal(getNextViewerZoom(99), VIEWER_ZOOM_LEVELS[0]);
});
