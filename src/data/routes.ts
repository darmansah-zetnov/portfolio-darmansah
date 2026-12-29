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
    eyebrow: 'Operations & Leadership',
    heading: 'Leadership',
    headingEmphasis: 'in practice',
    summary:
      'This chapter is reserved for Jamaludin Darmansah’s professional experience in leadership and operations, including work as a Store Manager.',
    note: 'Specific employment history, dates, responsibilities, and outcomes will be published here once supplied. No placeholder achievements are listed.',
    focusAreas: [
      { label: 'Store operations', description: 'Intended documentation of daily operational rhythm and continuity.' },
      { label: 'Team coordination', description: 'Intended reflections on working alongside and aligning people.' },
      { label: 'Decision-making', description: 'Intended perspective on practical trade-offs and accountability.' },
      { label: 'Service & problem-solving', description: 'Intended lessons drawn from real operational environments.' },
    ],
    primaryCtaLabel: 'Read Philosophy',
    primaryCtaTo: '/philosophy',
  },
  '/engineering': {
    path: '/engineering',
    index: '02',
    eyebrow: 'Systems & Technical Work',
    heading: 'Engineering',
    headingEmphasis: 'and structure',
    summary:
      'This chapter is reserved for engineering-related experience, technical interests, systems thinking, and documented problem-solving approaches.',
    note: 'Verified projects, technical implementations, and engineering decisions will be added in a subsequent phase without fabricated work.',
    focusAreas: [
      { label: 'Technical projects', description: 'Space prepared for documented builds and implementations.' },
      { label: 'Systems thinking', description: 'Space prepared for how components and constraints connect.' },
      { label: 'Development process', description: 'Space prepared for working methods and iterative reasoning.' },
      { label: 'Engineering decisions', description: 'Space prepared for trade-offs, clarity, and maintainability.' },
    ],
    primaryCtaLabel: 'Read Philosophy',
    primaryCtaTo: '/philosophy',
  },
  '/innovation': {
    path: '/innovation',
    index: '03',
    eyebrow: 'Ideas & Change',
    heading: 'Innovation',
    headingEmphasis: 'and possibility',
    summary:
      'This chapter is reserved for thinking related to innovation, creative problem-solving, experimentation, and practical improvements.',
    note: 'Specific explorations, improvements, and experiments will be published here once supplied. No unverified claims or outcomes are included.',
    focusAreas: [
      { label: 'Creative problem-solving', description: 'Space prepared for framing challenges from alternate angles.' },
      { label: 'Experimentation', description: 'Space prepared for testing ideas against reality.' },
      { label: 'Process improvement', description: 'Space prepared for thoughtful adjustments to existing workflows.' },
      { label: 'Approaching change', description: 'Space prepared for balancing curiosity with practical grounding.' },
    ],
    primaryCtaLabel: 'Read Philosophy',
    primaryCtaTo: '/philosophy',
  },
};
