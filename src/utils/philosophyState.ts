import {
  PHILOSOPHY_CHAPTERS,
  PHILOSOPHY_PRINCIPLES,
  type PhilosophyChapter,
  type PrincipleEntry,
} from '../data/philosophy';

export function getChapterById(chapterId: string): PhilosophyChapter {
  return (
    PHILOSOPHY_CHAPTERS.find((chapter) => chapter.id === chapterId) ?? PHILOSOPHY_CHAPTERS[0]
  );
}

export function getPrinciplesForChapter(chapterId: string): PrincipleEntry[] {
  return PHILOSOPHY_PRINCIPLES.filter((principle) => principle.chapterId === chapterId);
}

export function getChapterByPrinciple(principleId: string): PhilosophyChapter {
  const principle = PHILOSOPHY_PRINCIPLES.find((item) => item.id === principleId);
  if (!principle) {
    return PHILOSOPHY_CHAPTERS[0];
  }
  return getChapterById(principle.chapterId);
}

export function getAdjacentPrinciple(currentId: string, direction: 1 | -1): PrincipleEntry {
  const total = PHILOSOPHY_PRINCIPLES.length;
  const idx = PHILOSOPHY_PRINCIPLES.findIndex((item) => item.id === currentId);
  if (idx === -1) {
    return PHILOSOPHY_PRINCIPLES[0];
  }
  const nextIndex = (idx + direction + total) % total;
  return PHILOSOPHY_PRINCIPLES[nextIndex];
}

const PRINCIPLE_SLUGS: Record<string, string> = {
  'p-01': 'principle-semesta',
  'p-02': 'principle-kehidupan',
  'p-03': 'principle-kefanaan',
  'p-04': 'principle-harapan',
  'p-05': 'principle-keteguhan',
  'p-06': 'principle-manusia',
  'p-07': 'principle-tanggung-jawab',
  'p-08': 'principle-kebijaksanaan',
  'p-09': 'principle-pemecahan-masalah',
  'p-10': 'principle-warisan',
};

export function getPrincipleSlug(principle: PrincipleEntry): string {
  return PRINCIPLE_SLUGS[principle.id] ?? `principle-${principle.number}`;
}

export function getPrincipleBySlug(slug: string): PrincipleEntry | undefined {
  const normalized = slug.replace(/^#/, '').trim().toLowerCase();
  return PHILOSOPHY_PRINCIPLES.find((p) => {
    const canonical = getPrincipleSlug(p);
    const legacy = canonical.replace(/^principle-/, '');
    return normalized === canonical || normalized === legacy;
  });
}

export function formatPrincipleParts(principle: PrincipleEntry): { roman: string; number: string } {
  const chapter = getChapterById(principle.chapterId);
  return { roman: chapter.roman, number: principle.number };
}

export function formatPrincipleCode(principle: PrincipleEntry): string {
  const { roman, number } = formatPrincipleParts(principle);
  return `${roman}. ${number}`;
}

export function getReadingProgressRatio(scrollTop: number, scrollHeight: number, viewportHeight: number): number {
  const scrollable = Math.max(scrollHeight - viewportHeight, 0);
  if (scrollable === 0) {
    return 0;
  }
  return Math.min(Math.max(scrollTop / scrollable, 0), 1);
}
