import test from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENT_ITEMS, findAchievementIdByRoute } from '../data/achievements';
import {
  computeGalleryPanelPose,
  getGalleryWaveConfig,
  resolveAchievementSlideIndex,
  resolveLeadershipReturnFocusId,
  resolveSpecialistReturnFocusId,
} from './certificateGallery';

test('findAchievementIdByRoute resolves Leadership stable ID from ACHIEVEMENT_ITEMS even when reordered', () => {
  assert.equal(findAchievementIdByRoute('/leadership'), 'jcl-best-outlet-head');
  const leadershipItem = ACHIEVEMENT_ITEMS.find((item) => item.id === 'jcl-best-outlet-head');
  assert.ok(leadershipItem);
  assert.equal(leadershipItem.title.en, 'Best Store Manager KPI Achievement');

  // Simulate reordered array where Leadership is no longer at index 0
  const reordered = [...ACHIEVEMENT_ITEMS].reverse();
  assert.notEqual(reordered[0]?.id, 'jcl-best-outlet-head');
  assert.equal(findAchievementIdByRoute('/leadership', reordered), 'jcl-best-outlet-head');
});

test('resolveLeadershipReturnFocusId strictly activates for /leadership returns only', () => {
  assert.equal(
    resolveLeadershipReturnFocusId({
      returnFrom: '/leadership',
      focusAchievementId: 'jcl-best-outlet-head',
    }),
    'jcl-best-outlet-head'
  );
  assert.equal(resolveLeadershipReturnFocusId(null), null);
  assert.equal(resolveLeadershipReturnFocusId(undefined), null);
  assert.equal(resolveLeadershipReturnFocusId({}), null);
  assert.equal(
    resolveLeadershipReturnFocusId({
      returnFrom: '/innovation',
      focusAchievementId: 'ai-talent-hub-finalist',
    }),
    null
  );
  assert.equal(
    resolveLeadershipReturnFocusId({
      returnFrom: '/leadership',
      focusAchievementId: '   ',
    }),
    null
  );
});

test('resolveSpecialistReturnFocusId validates /leadership, /engineering, and /innovation while leaving /philosophy unforced', () => {
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/leadership',
      focusAchievementId: 'jcl-best-outlet-head',
    }),
    'jcl-best-outlet-head'
  );
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/engineering',
      focusAchievementId: 'engineering-systems-structure',
    }),
    'engineering-systems-structure'
  );
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/innovation',
      focusAchievementId: 'ai-talent-hub-finalist',
    }),
    'ai-talent-hub-finalist'
  );
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/innovation/',
      focusAchievementId: 'telkom-ai-talent-hub',
    }),
    'telkom-ai-talent-hub'
  );

  // /philosophy has no matching slide — must return null
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/philosophy',
      focusAchievementId: 'jcl-best-outlet-head',
    }),
    null
  );
  // Mismatched ID for a route must return null
  assert.equal(
    resolveSpecialistReturnFocusId({
      returnFrom: '/engineering',
      focusAchievementId: 'jcl-best-outlet-head',
    }),
    null
  );
  // Direct visit / empty state must return null
  assert.equal(resolveSpecialistReturnFocusId(null), null);
  assert.equal(resolveSpecialistReturnFocusId(undefined), null);
  assert.equal(resolveSpecialistReturnFocusId({}), null);
});

test('resolveAchievementSlideIndex resolves exact index by stable ID and never guesses missing IDs', () => {
  const reorderedEntries = [
    { item: { id: 'engineering-systems-structure' } },
    { item: { id: 'ai-talent-hub-finalist' } },
    { item: { id: 'jcl-best-outlet-head' } },
    { item: { id: 'telkom-ai-talent-hub' } },
  ];

  const targetIdx = resolveAchievementSlideIndex(reorderedEntries, 'jcl-best-outlet-head');
  assert.equal(targetIdx, 2);
  assert.equal(resolveAchievementSlideIndex(reorderedEntries, 'non-existent-id'), -1);
  assert.equal(resolveAchievementSlideIndex(reorderedEntries, null), -1);

  // Confirm pose at resolved target index is perfectly centered on desktop & mobile
  for (const [vw, vh] of [
    [1440, 900],
    [390, 844],
  ]) {
    const cfg = getGalleryWaveConfig(vw, vh);
    const pose = computeGalleryPanelPose(targetIdx, targetIdx, cfg, reorderedEntries.length);
    assert.equal(pose.xPx, 0);
    assert.equal(pose.yPx, 0);
    assert.equal(pose.scale, 1);
    assert.equal(pose.opacity, 1);
    assert.equal(pose.blurPx, 0);
  }
});
