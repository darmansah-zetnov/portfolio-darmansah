import type { LanguageCode } from './philosophy';
import type { RoutePath } from './routes';

export type AchievementCategory = 'leadership' | 'innovation';

export interface LocalizedText {
  en: string;
  id: string;
}

export interface AchievementItem {
  id: string;
  category: AchievementCategory;
  categoryLabel: LocalizedText;
  yearLabel: string;
  title: LocalizedText;
  institution: LocalizedText;
  route: Exclude<RoutePath, '/' | '/philosophy' | '/engineering'>;
  ctaLabel: LocalizedText;
  /** Exact local public path to the authentic unmodified certificate scan. */
  imageSrc: string;
  imageAlt: LocalizedText;
  /** Natural landscape aspect ratio (width / height) for exact uncropped framing. */
  aspectRatio: number;
}

/**
 * Verified authentic certificates displayed in the Homepage Certificate Showcase.
 * Strictly excludes Philosophy and any unverified Engineering placeholder documents.
 * Copy avoids decorative separators (slashes, bullets, dashes, dots).
 */
export const ACHIEVEMENT_ITEMS: AchievementItem[] = [
  {
    id: 'jcl-best-outlet-head',
    category: 'leadership',
    categoryLabel: { en: 'LEADERSHIP', id: 'KEPEMIMPINAN' },
    yearLabel: '2026',
    title: {
      en: 'Best Outlet Head KPI Achievement',
      id: 'Penghargaan Kepala Outlet Terbaik',
    },
    institution: {
      en: 'Jakarta Coin Laundry',
      id: 'Jakarta Coin Laundry',
    },
    route: '/leadership',
    ctaLabel: {
      en: 'Explore Leadership',
      id: 'Jelajahi Leadership',
    },
    imageSrc: '/assets/aistudio/SERTIFIKAT_PENGHARGAAN_JCL_page-0001_e5e03978.jpg',
    imageAlt: {
      en: 'Certificate awarded to Jamaludin Darmansah by Jakarta Coin Laundry for Best Outlet Head KPI Achievement, June 2026.',
      id: 'Sertifikat penghargaan untuk Jamaludin Darmansah dari Jakarta Coin Laundry atas pencapaian KPI Kepala Outlet terbaik periode Juni 2026.',
    },
    aspectRatio: 1223 / 865,
  },
  {
    id: 'ai-talent-hub-finalist',
    category: 'innovation',
    categoryLabel: { en: 'INNOVATION', id: 'INOVASI' },
    yearLabel: '2025',
    title: {
      en: 'Finalist AI Talent Hub 2025',
      id: 'Finalis AI Talent Hub 2025',
    },
    institution: {
      en: 'Universitas Indonesia and PT Pertamina (Persero)',
      id: 'Universitas Indonesia dan PT Pertamina (Persero)',
    },
    route: '/innovation',
    ctaLabel: {
      en: 'Explore Innovation',
      id: 'Jelajahi Innovation',
    },
    imageSrc: '/assets/aistudio/SERTIFIKAT_PENGHARGAAN_AI_TALENT_HUB_page-0001_7b1b7084.jpg',
    imageAlt: {
      en: 'Finalist certificate awarded to Jamaludin Darmansah for AI Talent Hub 2025 by Universitas Indonesia and PT Pertamina (Persero).',
      id: 'Sertifikat finalis untuk Jamaludin Darmansah program AI Talent Hub 2025 oleh Universitas Indonesia bersama PT Pertamina (Persero).',
    },
    aspectRatio: 1755 / 1241,
  },
  {
    id: 'telkom-ai-talent-hub',
    category: 'innovation',
    categoryLabel: { en: 'INNOVATION', id: 'INOVASI' },
    yearLabel: '2025',
    title: {
      en: 'AI Talent Hub Program',
      id: 'AI Talent Hub Program',
    },
    institution: {
      en: 'Telkom Corporate University myDigiLearn',
      id: 'Telkom Corporate University myDigiLearn',
    },
    route: '/innovation',
    ctaLabel: {
      en: 'Explore Innovation',
      id: 'Jelajahi Innovation',
    },
    imageSrc:
      '/assets/aistudio/SERTIFIKAT_AI_TALENT_HUB_PROGRAM_TELKOM_CORPORATE_UNIVERSITY_page-0001_41f0073b.jpg',
    imageAlt: {
      en: 'Certificate of Completion awarded to Jamaludin Darmansah for the AI Talent Hub Program by Telkom Corporate University myDigiLearn, 08 September 2025.',
      id: 'Sertifikat penyelesaian untuk Jamaludin Darmansah pada AI Talent Hub Program dari Telkom Corporate University myDigiLearn, 08 September 2025.',
    },
    aspectRatio: 1755 / 1240,
  },
];

export interface ArchiveCategoryNavItem {
  category: AchievementCategory;
  label: string;
  targetIndex: number;
}

/** Automatically derived from actual available certificate entries (zero empty/removed categories). */
export const ARCHIVE_CATEGORY_NAV: ArchiveCategoryNavItem[] = (() => {
  const seen = new Set<AchievementCategory>();
  const items: ArchiveCategoryNavItem[] = [];
  ACHIEVEMENT_ITEMS.forEach((item, index) => {
    if (seen.has(item.category)) return;
    seen.add(item.category);
    items.push({
      category: item.category,
      label: item.category === 'leadership' ? 'Leadership' : 'Innovation',
      targetIndex: index,
    });
  });
  return items;
})();

export function getAchievementText(text: LocalizedText, language: LanguageCode): string {
  return text[language];
}
