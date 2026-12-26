import test from 'node:test';
import assert from 'node:assert/strict';
import { getRouteMeta, normalizePathname } from './seo';
import {
  getAdjacentPrinciple,
  getChapterByPrinciple,
  getPrincipleBySlug,
  getPrincipleSlug,
  getPrinciplesForChapter,
  getReadingProgressRatio,
} from './philosophyState';
import { PHILOSOPHY_CHAPTERS, PHILOSOPHY_PRINCIPLES, PHILOSOPHY_PREFACE, PHILOSOPHY_CLOSING } from '../data/philosophy';
import { computeAnchorOpacity, computeAutoHideVisibility } from './navigation';

test('normalizePathname cleans trailing slashes and root', () => {
  assert.equal(normalizePathname(''), '/');
  assert.equal(normalizePathname('/'), '/');
  assert.equal(normalizePathname('/philosophy/'), '/philosophy');
  assert.equal(normalizePathname('leadership///'), '/leadership');
});

test('getRouteMeta returns unique SEO titles and canonical URLs including Part 2 Philosophy title', () => {
  const origin = 'https://example.com';
  const paths = ['/', '/leadership', '/engineering', '/innovation', '/philosophy'];
  const titles = new Set<string>();

  for (const path of paths) {
    const meta = getRouteMeta(path, origin);
    assert.equal(meta.canonicalUrl, `${origin}${path}`);
    assert.ok(meta.title.includes('Jamaludin Darmansah'));
    assert.ok(meta.description.length >= 90);
    titles.add(meta.title);
  }

  assert.equal(titles.size, 5);
  assert.equal(
    getRouteMeta('/philosophy', origin).title,
    'The Mind Behind the Work | Jamaludin Darmansah'
  );
  assert.equal(getRouteMeta('/philosophy', origin).jsonLd['@type'], 'CollectionPage');
});

test('philosophy structure matches Part 2 chapter counts (3, 2, 2, 2, 1)', () => {
  assert.equal(PHILOSOPHY_CHAPTERS.length, 5);
  assert.equal(PHILOSOPHY_PRINCIPLES.length, 10);

  const counts = PHILOSOPHY_CHAPTERS.map((chapter) => getPrinciplesForChapter(chapter.id).length);
  assert.deepEqual(counts, [3, 2, 2, 2, 1]);
  assert.equal(PHILOSOPHY_PRINCIPLES[0].titleId, 'Semesta');
  assert.equal(PHILOSOPHY_PRINCIPLES[0].subtitleEn, 'The Universe of Possibilities');
});

test('all 10 principles and 5 chapters include complete approved bilingual manuscript copy', () => {
  const expectedTitles = [
    'Semesta',
    'Kehidupan',
    'Kefanaan',
    'Harapan',
    'Keteguhan',
    'Manusia',
    'Tanggung Jawab',
    'Kebijaksanaan',
    'Pemecahan Masalah',
    'Warisan',
  ];

  assert.equal(PHILOSOPHY_PREFACE.eyebrow, 'THE PREFACE');
  assert.equal(PHILOSOPHY_PREFACE.paragraphs.en.length, 3);
  assert.equal(PHILOSOPHY_PREFACE.paragraphs.id.length, 3);
  assert.equal(PHILOSOPHY_CLOSING.heading, 'A Direction Not a Final Destination');
  assert.equal(PHILOSOPHY_CLOSING.paragraphs.en.length, 2);
  assert.equal(PHILOSOPHY_CLOSING.paragraphs.id.length, 2);

  PHILOSOPHY_CHAPTERS.forEach((chapter) => {
    assert.ok(chapter.titleId.length > 0);
    assert.ok(chapter.description.en.length > 20);
    assert.ok(chapter.description.id.length > 20);
  });

  assert.deepEqual(
    PHILOSOPHY_PRINCIPLES.map((p) => p.titleId),
    expectedTitles
  );

  PHILOSOPHY_PRINCIPLES.forEach((principle) => {
    assert.ok(principle.subtitleEn && principle.subtitleEn.length > 5);
    assert.equal(principle.reflection.en?.length, 1);
    assert.equal(principle.reflection.id?.length, 1);
  });
});

test('getChapterByPrinciple resolves exact owning chapter', () => {
  assert.equal(getChapterByPrinciple('p-01').roman, 'I');
  assert.equal(getChapterByPrinciple('p-03').roman, 'I');
  assert.equal(getChapterByPrinciple('p-04').roman, 'II');
  assert.equal(getChapterByPrinciple('p-06').roman, 'III');
  assert.equal(getChapterByPrinciple('p-08').roman, 'IV');
  assert.equal(getChapterByPrinciple('p-10').roman, 'V');
});

test('getAdjacentPrinciple wraps cleanly forward and backward', () => {
  assert.equal(getAdjacentPrinciple('p-01', -1).id, 'p-10');
  assert.equal(getAdjacentPrinciple('p-10', 1).id, 'p-01');
  assert.equal(getAdjacentPrinciple('p-07', 1).id, 'p-08');
});

test('getReadingProgressRatio clamps cleanly between 0 and 1', () => {
  assert.equal(getReadingProgressRatio(0, 2000, 1000), 0);
  assert.equal(getReadingProgressRatio(500, 2000, 1000), 0.5);
  assert.equal(getReadingProgressRatio(1500, 2000, 1000), 1);
  assert.equal(getReadingProgressRatio(0, 800, 900), 0);
});

test('Principle 02 title matches Refinement Prompt (Kehidupan)', () => {
  assert.equal(PHILOSOPHY_PRINCIPLES[1].titleId, 'Kehidupan');
});

test('computeAutoHideVisibility ignores tiny jitter and respects top zone and open menu', () => {
  // Always visible near top
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 20, lastScrollY: 80, currentlyVisible: false, isMenuOpen: false }),
    { visible: true, nextLastScrollY: 20 }
  );

  // Small jitter below threshold keeps current state without updating anchor
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 208, lastScrollY: 200, currentlyVisible: true, isMenuOpen: false }),
    { visible: true, nextLastScrollY: 200 }
  );

  // Scrolling down past threshold hides smoothly
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 240, lastScrollY: 200, currentlyVisible: true, isMenuOpen: false }),
    { visible: false, nextLastScrollY: 240 }
  );

  // Scrolling up past threshold reveals smoothly
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 200, lastScrollY: 240, currentlyVisible: false, isMenuOpen: false }),
    { visible: true, nextLastScrollY: 200 }
  );

  // Never auto-hide while menu overlay is open
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 600, lastScrollY: 200, currentlyVisible: true, isMenuOpen: true }),
    { visible: true, nextLastScrollY: 600 }
  );
});

test('computeAnchorOpacity peaks at center and smoothly zeroes outside fade radius', () => {
  assert.equal(computeAnchorOpacity(450, 900), 1);
  assert.equal(computeAnchorOpacity(1600, 900), 0);
  const mid = computeAnchorOpacity(150, 900);
  assert.ok(mid > 0 && mid < 1);
});

test('all ten principle anchor IDs match stable principle-* identifiers and resolve hashes', () => {
  const expectedIds = [
    'principle-semesta',
    'principle-kehidupan',
    'principle-kefanaan',
    'principle-harapan',
    'principle-keteguhan',
    'principle-manusia',
    'principle-tanggung-jawab',
    'principle-kebijaksanaan',
    'principle-pemecahan-masalah',
    'principle-warisan',
  ];

  const actualIds = PHILOSOPHY_PRINCIPLES.map((p) => getPrincipleSlug(p));
  assert.deepEqual(actualIds, expectedIds);
  assert.equal(new Set(actualIds).size, 10);

  PHILOSOPHY_PRINCIPLES.forEach((principle, idx) => {
    const canonical = expectedIds[idx];
    const legacy = canonical.replace(/^principle-/, '');
    assert.equal(getPrincipleBySlug(`#${canonical}`)?.id, principle.id);
    assert.equal(getPrincipleBySlug(legacy)?.id, principle.id);
  });
});
