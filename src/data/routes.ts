export type RoutePath = '/' | '/leadership' | '/engineering' | '/innovation' | '/philosophy';

export interface RouteMetaConfig {
  path: RoutePath;
  navLabel: string;
  pageLabel: string;
  title: string;
  description: string;
  status: 'active' | 'placeholder';
  chapterIndex: string;
}

export interface PlaceholderPageContent {
  path: Exclude<RoutePath, '/philosophy'>;
  index: string;
  eyebrow: string;
  heading: string;
  headingEmphasis: string;
  summary: string;
  note: string;
  focusAreas: {
    label: string;
    description: string;
  }[];
  primaryCtaLabel: string;
  primaryCtaTo: RoutePath;
}

export const SITE_NAME = 'Jamaludin Darmansah';
export const PORTFOLIO_TITLE = 'Jamaludin Darmansah — Personal Portfolio';
export const CONTACT_EMAIL = 'hello@jamaludindarmansah.me';
export const CONTACT_EMAIL_MAILTO_ACTIVE = true;

export interface SocialLinkConfig {
  id: 'linkedin' | 'instagram' | 'github' | 'hackthebox' | 'tryhackme';
  label: string;
  href: string;
}

/**
 * Fullscreen navigation social & cybersecurity channels in editorial order.
 * Keep unconfigured URLs empty until verified profile links are provided; never use "#" or fabricated usernames.
 */
export const NAV_SOCIAL_LINKS: SocialLinkConfig[] = [
  { id: 'linkedin', label: 'LinkedIn', href: '' },
  { id: 'instagram', label: 'Instagram', href: '' },
  { id: 'github', label: 'GitHub', href: '' },
  { id: 'hackthebox', label: 'Hack The Box', href: '' },
  { id: 'tryhackme', label: 'TryHackMe', href: '' },
];

export function isValidExternalUrl(url: string): boolean {
  const value = url.trim();
  if (!value || value === '#') return false;
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value);
}

export const ROUTES: RouteMetaConfig[] = [
  {
    path: '/',
    navLabel: 'Home',
    pageLabel: 'Introduction',
    title: 'Jamaludin Darmansah — Personal Portfolio',
    description:
      'A personal portfolio by Jamaludin Darmansah introducing leadership, engineering, innovation, and an evolving personal philosophy.',
    status: 'placeholder',
    chapterIndex: '00',
  },
  {
    path: '/leadership',
    navLabel: 'Leadership',
    pageLabel: 'Operations & People',
    title: 'Leadership — Jamaludin Darmansah',
    description:
      'Leadership and operations chapter of the Jamaludin Darmansah portfolio, structured for store management and team coordination records.',
    status: 'placeholder',
    chapterIndex: '01',
  },
  {
    path: '/engineering',
    navLabel: 'Engineering',
    pageLabel: 'Systems & Technical Thinking',
    title: 'Engineering — Jamaludin Darmansah',
    description:
      'Engineering chapter of the Jamaludin Darmansah portfolio, prepared for technical thinking, systems, and documented implementations.',
    status: 'placeholder',
    chapterIndex: '02',
  },
  {
    path: '/innovation',
    navLabel: 'Innovation',
    pageLabel: 'Ideas & Exploration',
    title: 'Innovation — Jamaludin Darmansah',
    description:
      'Innovation chapter of the Jamaludin Darmansah portfolio, reserved for creative problem-solving, experimentation, and practical improvements.',
    status: 'placeholder',
    chapterIndex: '03',
  },
  {
    path: '/philosophy',
    navLabel: 'Philosophy',
    pageLabel: 'Guiding Principles',
    title: 'The Mind Behind the Work | Jamaludin Darmansah',
    description:
      'An evolving personal philosophy exploring life, human perspectives, responsibility, wisdom, and the principles behind meaningful work.',
    status: 'active',
    chapterIndex: '04',
  },
];

export type SpecialistRoutePath = '/leadership' | '/engineering' | '/innovation';

export interface SpecialistSectionConfig {
  id: string;
  index: string;
  title: string;
  layout: 'full' | 'two-column' | 'grid-two' | 'media';
  columns?: {
    id: string;
    label: string;
  }[];
}

export interface SpecialistPageConfig {
  path: SpecialistRoutePath;
  chapterIndex: string;
  categoryLabel: string;
  title: string;
  subtitle: string;
  description?: {
    en: string;
    id: string;
  };
  sections: SpecialistSectionConfig[];
}

export const SPECIALIST_CHAPTER_ORDER: {
  path: SpecialistRoutePath;
  chapterIndex: string;
  label: string;
}[] = [
  { path: '/leadership', chapterIndex: '01', label: 'Leadership' },
  { path: '/engineering', chapterIndex: '02', label: 'Engineering' },
  { path: '/innovation', chapterIndex: '03', label: 'Innovation' },
];

export const SPECIALIST_PAGES: Record<SpecialistRoutePath, SpecialistPageConfig> = {
  '/leadership': {
    path: '/leadership',
    chapterIndex: '01',
    categoryLabel: 'Operations and People',
    title: 'Leadership',
    subtitle: 'in practice',
    description: {
      en: 'Store operations, team coordination, and day-to-day accountability documented through selected operational records.',
      id: 'Operasional gerai, koordinasi tim, dan akuntabilitas harian yang terdokumentasi melalui catatan terpilih.',
    },
    sections: [
      {
        id: 'overview',
        index: '01',
        title: 'Overview',
        layout: 'two-column',
      },
      {
        id: 'experience',
        index: '02',
        title: 'Experience',
        layout: 'two-column',
      },
      {
        id: 'focus',
        index: '03',
        title: 'Scope',
        layout: 'grid-two',
        columns: [
          { id: 'store-operations', label: 'Store operations' },
          { id: 'team-coordination', label: 'Team coordination' },
          { id: 'decision-making', label: 'Decision-making' },
          { id: 'service', label: 'Service and problem-solving' },
        ],
      },
      {
        id: 'documentation',
        index: '04',
        title: 'Documentation',
        layout: 'media',
      },
    ],
  },
  '/engineering': {
    path: '/engineering',
    chapterIndex: '02',
    categoryLabel: 'Systems and Technical Thinking',
    title: 'Engineering',
    subtitle: 'and structure',
    description: {
      en: 'Systems thinking, technical structure, and ongoing cybersecurity foundations across Linux, networking, and defense.',
      id: 'Berpikir sistem, struktur teknis, serta fondasi keamanan siber yang terus dikembangkan pada Linux, jaringan, dan pertahanan sistem.',
    },
    sections: [
      {
        id: 'overview',
        index: '01',
        title: 'Overview',
        layout: 'two-column',
      },
      {
        id: 'projects',
        index: '02',
        title: 'Projects',
        layout: 'two-column',
      },
      {
        id: 'scope',
        index: '03',
        title: 'Scope',
        layout: 'grid-two',
        columns: [
          { id: 'technical-projects', label: 'Technical projects' },
          { id: 'systems-thinking', label: 'Systems thinking' },
          { id: 'development-process', label: 'Development process' },
          { id: 'engineering-decisions', label: 'Engineering decisions' },
        ],
      },
      {
        id: 'documentation',
        index: '04',
        title: 'Documentation',
        layout: 'media',
      },
    ],
  },
  '/innovation': {
    path: '/innovation',
    chapterIndex: '03',
    categoryLabel: 'Ideas and Exploration',
    title: 'Innovation',
    subtitle: 'and possibility',
    description: {
      en: 'Selected as one of the 20 top innovators among 200 national participants in AI Talent Hub 2025. The PropTech prototype was developed independently using AI, blockchain, and VR.',
      id: 'Finalis 20 inovator terbaik dari 200 peserta nasional AI Talent Hub 2025. Prototipe PropTech dikembangkan secara mandiri dengan memanfaatkan AI, blockchain, dan VR.',
    },
    sections: [
      {
        id: 'overview',
        index: '01',
        title: 'Overview',
        layout: 'two-column',
      },
      {
        id: 'explorations',
        index: '02',
        title: 'Explorations',
        layout: 'two-column',
      },
      {
        id: 'scope',
        index: '03',
        title: 'Scope',
        layout: 'grid-two',
        columns: [
          { id: 'creative-problem-solving', label: 'Creative problem-solving' },
          { id: 'experimentation', label: 'Experimentation' },
          { id: 'process-improvement', label: 'Process improvement' },
          { id: 'approaching-change', label: 'Approaching change' },
        ],
      },
      {
        id: 'documentation',
        index: '04',
        title: 'Documentation',
        layout: 'media',
      },
    ],
  },
};

export const PLACEHOLDER_CONTENT: Record<Exclude<RoutePath, '/philosophy'>, PlaceholderPageContent> = {
  '/': {
    path: '/',
    index: '00',
    eyebrow: 'Personal Portfolio',
    heading: 'Jamaludin',
    headingEmphasis: 'Darmansah',
    summary:
      'A digital identity structured around three professional dimensions—leadership, engineering, and innovation—alongside a personal philosophy explaining the thinking beneath the work.',
    note: 'Phase 01 focuses on establishing the shared foundation and completing the Philosophy chapter first. The overview and professional chapters are intentionally minimal until verified materials are added.',
    focusAreas: [
      {
        label: 'Leadership',
        description: 'Store operations, people coordination, and everyday operational responsibility.',
      },
      {
        label: 'Engineering',
        description: 'Technical thinking, systems perspective, and structured problem-solving.',
      },
      {
        label: 'Innovation',
        description: 'Exploring possibilities, approaching change, and thoughtful experimentation.',
      },
      {
        label: 'Philosophy',
        description: 'Ten evolving principles arranged across five thematic chapters.',
      },
    ],
    primaryCtaLabel: 'Explore Philosophy',
    primaryCtaTo: '/philosophy',
  },
  '/leadership': {
    path: '/leadership',
    index: '01',
    eyebrow: 'Operations & People',
    heading: 'Leadership',
    headingEmphasis: 'in practice',
    summary: '',
    note: '',
    focusAreas: [
      { label: 'Store operations', description: '' },
      { label: 'Team coordination', description: '' },
      { label: 'Decision-making', description: '' },
      { label: 'Service & problem-solving', description: '' },
    ],
    primaryCtaLabel: 'Read Philosophy',
    primaryCtaTo: '/philosophy',
  },
  '/engineering': {
    path: '/engineering',
    index: '02',
    eyebrow: 'Systems & Technical Thinking',
    heading: 'Engineering',
    headingEmphasis: 'and structure',
    summary: '',
    note: '',
    focusAreas: [
      { label: 'Technical projects', description: '' },
      { label: 'Systems thinking', description: '' },
      { label: 'Development process', description: '' },
      { label: 'Engineering decisions', description: '' },
    ],
    primaryCtaLabel: 'Read Philosophy',
    primaryCtaTo: '/philosophy',
  },
  '/innovation': {
    path: '/innovation',
    index: '03',
    eyebrow: 'Ideas & Exploration',
    heading: 'Innovation',
    headingEmphasis: 'and possibility',
    summary: '',
    note: '',
    focusAreas: [
      { label: 'Creative problem-solving', description: '' },
      { label: 'Experimentation', description: '' },
      { label: 'Process improvement', description: '' },
      { label: 'Approaching change', description: '' },
    ],
    primaryCtaLabel: 'Read Philosophy',
    primaryCtaTo: '/philosophy',
  },
};

