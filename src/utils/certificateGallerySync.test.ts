import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENT_ITEMS,
  HOMEPAGE_SHOWCASE_COPY,
  HOMEPAGE_TELKOM_CERTIFICATE_COPY,
  findAchievementIdByRoute,
} from '../data/achievements';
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

test('HOMEPAGE_SHOWCASE_COPY matches exact approved Indonesian and English text verbatim', () => {
  // Bahasa Indonesia (locked verbatim, including "NNOVATION 2025")
  assert.equal(HOMEPAGE_SHOWCASE_COPY.leadership.title.id, 'Kepemimpinan Operasional');
  assert.equal(
    HOMEPAGE_SHOWCASE_COPY.leadership.description.id,
    'Promosi ke Store Manager dalam 4 bulan dengan pencapaian target omzet Rp50 juta per bulan, 200-250% KPI perbaikan, dan rating kepuasan pelanggan +14,6%.'
  );
  assert.equal(
    `${HOMEPAGE_SHOWCASE_COPY.innovation.indexLabel.id} ${HOMEPAGE_SHOWCASE_COPY.innovation.indexMeta}`,
    'NNOVATION 2025'
  );
  assert.equal(HOMEPAGE_SHOWCASE_COPY.innovation.title.id, 'Inovasi AI dan PropTech');
  assert.equal(
    HOMEPAGE_SHOWCASE_COPY.innovation.description.id,
    'Finalis nasional 20 besar dari 200 peserta AI Talent Hub Universitas Indonesia dan PT Pertamina melalui pengembangan prototipe Property Technology berbasis AI, blockchain, dan VR.'
  );
  assert.equal(
    `${HOMEPAGE_SHOWCASE_COPY.engineering.indexLabel.id} ${HOMEPAGE_SHOWCASE_COPY.engineering.indexMeta}`,
    'ENGINEERING IN PROGRESS'
  );
  assert.equal(HOMEPAGE_SHOWCASE_COPY.engineering.title.id, 'Fondasi Keamanan Siber');
  assert.equal(
    HOMEPAGE_SHOWCASE_COPY.engineering.description.id,
    'Belajar Linux, jaringan, dan keamanan sistem melalui lab terstruktur dengan target sertifikasi global.'
  );

  // English
  assert.equal(HOMEPAGE_SHOWCASE_COPY.leadership.title.en, 'Operational Leadership');
  assert.equal(
    HOMEPAGE_SHOWCASE_COPY.leadership.description.en,
    'Promoted to Store Manager within 4 months, achieving a monthly revenue target of Rp50 million, 200–250% of the improvement KPI target, and a 14.6% increase in customer satisfaction rating.'
  );
  assert.equal(
    `${HOMEPAGE_SHOWCASE_COPY.innovation.indexLabel.en} ${HOMEPAGE_SHOWCASE_COPY.innovation.indexMeta}`,
    'INNOVATION 2025'
  );
  assert.equal(HOMEPAGE_SHOWCASE_COPY.innovation.title.en, 'AI and PropTech Innovation');
  assert.equal(
    HOMEPAGE_SHOWCASE_COPY.innovation.description.en,
    'Selected as a national Top 20 finalist among 200 participants in the AI Talent Hub program by Universitas Indonesia and PT Pertamina through the development of a Property Technology prototype powered by AI, blockchain, and VR.'
  );
  assert.equal(
    `${HOMEPAGE_SHOWCASE_COPY.engineering.indexLabel.en} ${HOMEPAGE_SHOWCASE_COPY.engineering.indexMeta}`,
    'ENGINEERING IN PROGRESS'
  );
  assert.equal(HOMEPAGE_SHOWCASE_COPY.engineering.title.en, 'Cybersecurity Foundations');
  assert.equal(
    HOMEPAGE_SHOWCASE_COPY.engineering.description.en,
    'Learning Linux, networking, and system security through structured laboratory practice, with the goal of obtaining globally recognized certifications.'
  );
});

test('HOMEPAGE_TELKOM_CERTIFICATE_COPY matches exact approved Indonesian and English text verbatim', () => {
  assert.equal(HOMEPAGE_TELKOM_CERTIFICATE_COPY.title.id, 'Program AI Talent Hub');
  assert.equal(
    HOMEPAGE_TELKOM_CERTIFICATE_COPY.description.id,
    'Menyelesaikan program pembelajaran pengembangan Artificial Intelligence melalui platform myDigiLearn dari Telkom Corporate University.'
  );
  assert.equal(HOMEPAGE_TELKOM_CERTIFICATE_COPY.title.en, 'AI Talent Hub Program');
  assert.equal(
    HOMEPAGE_TELKOM_CERTIFICATE_COPY.description.en,
    'Completed a learning program focused on Artificial Intelligence development through the myDigiLearn platform by Telkom Corporate University.'
  );
});
