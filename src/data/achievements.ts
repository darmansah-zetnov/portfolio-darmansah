import type { LanguageCode } from './philosophy';
import type { RoutePath } from './routes';

export type AchievementCategory = 'leadership' | 'innovation' | 'engineering';

export type AchievementPlateKind = 'certificate' | 'editorial-engineering';

export interface LocalizedText {
  en: string;
  id: string;
}

export interface AchievementItem {
  id: string;
  plateKind: AchievementPlateKind;
  category: AchievementCategory;
  /** Single-line uppercase category label (paired with optional year on the exact same line). */
  categoryLabel: LocalizedText;
  /** Empty string when no dated award applies (e.g., honest Engineering editorial plate). */
  yearLabel: string;
  title: LocalizedText;
  institution: LocalizedText;
  route: Exclude<RoutePath, '/' | '/philosophy'>;
  ctaLabel: LocalizedText;
  /** Exact local public path to an authentic unmodified certificate scan, or undefined for editorial plates. */
  imageSrc?: string;
  /** Exact natural pixel width of the unmodified source image. */
  naturalWidth?: number;
  /** Exact natural pixel height of the unmodified source image. */
  naturalHeight?: number;
  imageAlt: LocalizedText;
  /** Natural landscape aspect ratio (width / height) for exact uncropped framing. */
  aspectRatio: number;
  /** Grounded editorial lines rendered exclusively inside non-certificate editorial plates. */
  editorialLines?: LocalizedText;
  /** Grounded verified study platforms referenced in existing site navigation (zero fabricated awards). */
  editorialPlatforms?: string;
}

/**
 * Curated Homepage showcase spanning strictly three main categories:
 * LEADERSHIP 2026, INNOVATION 2025, and ENGINEERING.
 *
 * - Excludes Philosophy (remains accessible via primary navigation at /philosophy).
 * - Preserves all three authentic unmodified full-resolution certificate scans.
 * - Represents Engineering with an honest minimal architectural editorial panel (zero fabricated certificates).
 * - Avoids all decorative separator characters (slashes, bullets, dots, dashes).
 */
export const ACHIEVEMENT_ITEMS: AchievementItem[] = [
  {
    id: 'jcl-best-outlet-head',
    plateKind: 'certificate',
    category: 'leadership',
    categoryLabel: { en: 'LEADERSHIP', id: 'KEPEMIMPINAN' },
    yearLabel: '2026',
    title: {
      en: 'Best Store Manager KPI Achievement',
      id: 'Pencapaian KPI Kepala Outlet Terbaik',
    },
    institution: {
      en: 'PT Jakarta Coin Laundry',
      id: 'PT Jakarta Coin Laundry',
    },
    route: '/leadership',
    ctaLabel: {
      en: 'Explore Leadership',
      id: 'Jelajahi Leadership',
    },
    imageSrc: '/assets/certificates/jcl-best-outlet-head.jpg',
    naturalWidth: 1223,
    naturalHeight: 865,
    imageAlt: {
      en: 'Certificate awarded to Jamaludin Darmansah by PT Jakarta Coin Laundry for Best Store Manager KPI Achievement, June 2026.',
      id: 'Sertifikat penghargaan untuk Jamaludin Darmansah dari PT Jakarta Coin Laundry atas pencapaian KPI Kepala Outlet terbaik periode Juni 2026.',
    },
    aspectRatio: 1223 / 865,
  },
  {
    id: 'ai-talent-hub-finalist',
    plateKind: 'certificate',
    category: 'innovation',
    categoryLabel: { en: 'INNOVATION', id: 'INOVASI' },
    yearLabel: '2025',
    title: {
      en: 'Finalist AI Talent Hub',
      id: 'Finalist AI Talent Hub',
    },
    institution: {
      en: 'Universitas Indonesia and PT Pertamina',
      id: 'Universitas Indonesia dan PT Pertamina',
    },
    route: '/innovation',
    ctaLabel: {
      en: 'Explore Innovation',
      id: 'Jelajahi Innovation',
    },
    imageSrc: '/assets/certificates/ai-talent-hub-finalist.jpg',
    naturalWidth: 1755,
    naturalHeight: 1241,
    imageAlt: {
      en: 'Finalist certificate awarded to Jamaludin Darmansah in the AI Talent Hub 2025 Final Project pitching competition by Universitas Indonesia and PT Pertamina (Persero).',
      id: 'Sertifikat finalis untuk Jamaludin Darmansah pada sesi pitching Final Project AI Talent Hub 2025 oleh Universitas Indonesia bersama PT Pertamina (Persero).',
    },
    aspectRatio: 1755 / 1241,
  },
  {
    id: 'telkom-ai-talent-hub',
    plateKind: 'certificate',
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
    imageSrc: '/assets/certificates/telkom-ai-talent-hub.jpg',
    naturalWidth: 1755,
    naturalHeight: 1240,
    imageAlt: {
      en: 'Certificate of Completion awarded to Jamaludin Darmansah for the AI Talent Hub Program by Telkom Corporate University myDigiLearn, 08 September 2025.',
      id: 'Sertifikat penyelesaian untuk Jamaludin Darmansah pada AI Talent Hub Program dari Telkom Corporate University myDigiLearn, 08 September 2025.',
    },
    aspectRatio: 1755 / 1240,
  },
  {
    id: 'engineering-systems-structure',
    plateKind: 'editorial-engineering',
    category: 'engineering',
    categoryLabel: { en: 'ENGINEERING', id: 'ENGINEERING' },
    yearLabel: '',
    title: {
      en: 'Cybersecurity Foundations',
      id: 'Fondasi Keamanan Siber',
    },
    institution: {
      en: 'Hands-on learning in Linux, networking, and system defense toward global certifications',
      id: 'Pembelajaran aktif Linux, jaringan, dan pertahanan sistem menuju sertifikasi global',
    },
    route: '/engineering',
    ctaLabel: {
      en: 'Explore Engineering',
      id: 'Jelajahi Engineering',
    },
    imageAlt: {
      en: 'Minimal architectural Engineering editorial panel representing systems thinking, development process, and ongoing technical practice.',
      id: 'Panel editorial Engineering bergaya arsitektural minimalis yang merepresentasikan pemikiran sistem, proses pengembangan, dan pembelajaran teknis.',
    },
    aspectRatio: 1414 / 1000,
    editorialLines: {
      en: 'Technical projects  Systems thinking  Development process',
      id: 'Proyek teknis  Pemikiran sistem  Proses pengembangan',
    },
    editorialPlatforms: 'Hack The Box   TryHackMe',
  },
];

export function getAchievementText(text: LocalizedText, language: LanguageCode): string {
  return text[language];
}

/**
 * Formats category and optional year on ONE single line separated only by a single space.
 * Example: "LEADERSHIP 2026", "INNOVATION 2025", "ENGINEERING".
 */
export function getAchievementMetaLine(item: AchievementItem, language: LanguageCode): string {
  const label = getAchievementText(item.categoryLabel, language).trim();
  const year = item.yearLabel.trim();
  return year ? `${label} ${year}` : label;
}

/**
 * Resolves the stable achievement ID associated with a specialist route
 * directly from ACHIEVEMENT_ITEMS (never relies on hardcoded array indexes).
 */
export interface HomepageCategoryCopy {
  indexLabel: LocalizedText;
  indexMeta: string;
  title: LocalizedText;
  description: LocalizedText;
}

/**
 * Approved bilingual homepage summary copy for Leadership, Innovation, and Engineering.
 * Indonesian strings are locked verbatim (including "NNOVATION 2025"); keep ACHIEVEMENT_ITEMS
 * intact for certificate metadata and route/test invariants.
 */
export const HOMEPAGE_SHOWCASE_COPY: Record<AchievementCategory, HomepageCategoryCopy> = {
  leadership: {
    indexLabel: {
      en: 'LEADERSHIP',
      id: 'LEADERSHIP',
    },
    indexMeta: '2026',
    title: {
      en: 'Operational Leadership',
      id: 'Kepemimpinan Operasional',
    },
    description: {
      en: 'Promoted to Store Manager within 4 months, achieving a monthly revenue target of Rp50 million, 200–250% of the improvement KPI target, and a 14.6% increase in customer satisfaction rating.',
      id: 'Promosi ke Store Manager dalam 4 bulan dengan pencapaian target omzet Rp50 juta per bulan, 200-250% KPI perbaikan, dan rating kepuasan pelanggan +14,6%.',
    },
  },
  innovation: {
    indexLabel: {
      en: 'INNOVATION',
      id: 'NNOVATION',
    },
    indexMeta: '2025',
    title: {
      en: 'AI and PropTech Innovation',
      id: 'Inovasi AI dan PropTech',
    },
    description: {
      en: 'Selected as a national Top 20 finalist among 200 participants in the AI Talent Hub program by Universitas Indonesia and PT Pertamina through the development of a Property Technology prototype powered by AI, blockchain, and VR.',
      id: 'Finalis nasional 20 besar dari 200 peserta AI Talent Hub Universitas Indonesia dan PT Pertamina melalui pengembangan prototipe Property Technology berbasis AI, blockchain, dan VR.',
    },
  },
  engineering: {
    indexLabel: {
      en: 'ENGINEERING',
      id: 'ENGINEERING',
    },
    indexMeta: 'IN PROGRESS',
    title: {
      en: 'Cybersecurity Foundations',
      id: 'Fondasi Keamanan Siber',
    },
    description: {
      en: 'Learning Linux, networking, and system security through structured laboratory practice, with the goal of obtaining globally recognized certifications.',
      id: 'Belajar Linux, jaringan, dan keamanan sistem melalui lab terstruktur dengan target sertifikasi global.',
    },
  },
};

/**
 * Approved bilingual homepage title and description specifically for the
 * Telkom Corporate University myDigiLearn Certificate of Completion slide.
 */
export const HOMEPAGE_TELKOM_CERTIFICATE_COPY: {
  title: LocalizedText;
  description: LocalizedText;
} = {
  title: {
    en: 'AI Talent Hub Program',
    id: 'Program AI Talent Hub',
  },
  description: {
    en: 'Completed a learning program focused on Artificial Intelligence development through the myDigiLearn platform by Telkom Corporate University.',
    id: 'Menyelesaikan program pembelajaran pengembangan Artificial Intelligence melalui platform myDigiLearn dari Telkom Corporate University.',
  },
};

export function findAchievementIdByRoute(
  route: RoutePath,
  items: readonly AchievementItem[] = ACHIEVEMENT_ITEMS
): string | undefined {
  return items.find((item) => item.route === route)?.id;
}
