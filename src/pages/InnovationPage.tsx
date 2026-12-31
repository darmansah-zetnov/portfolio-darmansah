import {
  SpecialistContentArea,
  SpecialistHero,
  SpecialistPageHeader,
  SpecialistPageLayout,
  SpecialistSection,
} from '../components/specialist';
import { useLanguage } from '../context/LanguageContext';
import { ACHIEVEMENT_ITEMS, type LocalizedText } from '../data/achievements';
import { SPECIALIST_PAGES } from '../data/routes';

interface InnovationCertificateEntry {
  achievementId: string;
  recordType: LocalizedText;
  title: LocalizedText;
  issuer: LocalizedText;
  dateLabel: string;
  description: LocalizedText;
}

/**
 * Verified Innovation documentation entries keeping the competition finalist
 * certificate and the learning program completion certificate strictly distinct.
 * Asset paths, natural dimensions, and alt texts come directly from ACHIEVEMENT_ITEMS.
 */
const INNOVATION_CERTIFICATES: InnovationCertificateEntry[] = [
  {
    achievementId: 'ai-talent-hub-finalist',
    recordType: {
      en: 'Competition Finalist Certificate',
      id: 'Sertifikat Finalis Kompetisi',
    },
    title: {
      en: 'Finalist — AI Talent Hub 2025 Final Project Pitching',
      id: 'Finalis Final Project Pitching AI Talent Hub 2025',
    },
    issuer: {
      en: 'Universitas Indonesia and PT Pertamina (Persero)',
      id: 'Universitas Indonesia dan PT Pertamina (Persero)',
    },
    dateLabel: '2025',
    description: {
      en: 'Awarded in recognition of finalist placement in the AI Talent Hub 2025 Final Project pitching session, featuring a PropTech prototype developed independently using AI, blockchain, and VR.',
      id: 'Diberikan sebagai pengakuan atas posisi finalis pada sesi pitching Final Project AI Talent Hub 2025, dengan prototipe PropTech yang dikembangkan secara mandiri menggunakan AI, blockchain, dan VR.',
    },
  },
  {
    achievementId: 'telkom-ai-talent-hub',
    recordType: {
      en: 'Program Completion Certificate',
      id: 'Sertifikat Penyelesaian Program',
    },
    title: {
      en: 'AI Talent Hub Program',
      id: 'Program AI Talent Hub',
    },
    issuer: {
      en: 'Telkom Corporate University — myDigiLearn',
      id: 'Telkom Corporate University — myDigiLearn',
    },
    dateLabel: '08 September 2025',
    description: {
      en: 'Completed a learning program focused on Artificial Intelligence development through the myDigiLearn platform by Telkom Corporate University.',
      id: 'Menyelesaikan program pembelajaran pengembangan Artificial Intelligence melalui platform myDigiLearn dari Telkom Corporate University.',
    },
  },
];

const INNOVATION_PAGE_COPY = {
  categoryLabel: {
    en: 'Ideas and Exploration',
    id: 'Gagasan dan Eksplorasi',
  },
  subtitle: {
    en: 'and possibility',
    id: 'dan pengembangan gagasan',
  },
  overviewTitle: {
    en: 'Overview',
    id: 'Ringkasan',
  },
  overviewBody: {
    en: 'The documentation on this page covers two distinct records from AI Talent Hub 2025: recognition as a finalist in the Final Project pitching competition and a certificate of completion from the learning program. Each record is presented separately to keep its context clear.',
    id: 'Dokumentasi pada halaman ini memuat dua catatan yang berbeda dari rangkaian AI Talent Hub 2025: pengakuan sebagai finalis kompetisi pitching Final Project serta sertifikat penyelesaian program pembelajaran. Keduanya disajikan terpisah agar konteks masing-masing dokumentasi tetap jelas.',
  },
  documentationTitle: {
    en: 'Documentation',
    id: 'Dokumentasi',
  },
  issuerLabel: {
    en: 'Issuer',
    id: 'Penyelenggara',
  },
  dateLabel: {
    en: 'Year / Date',
    id: 'Tahun / Tanggal',
  },
} as const;

/**
 * Dedicated bilingual editorial page for /innovation reusing the existing
 * monochromatic specialist layout, typography, and uncropped certificate assets.
 */
export function InnovationPage() {
  const { language } = useLanguage();
  const config = SPECIALIST_PAGES['/innovation'];

  return (
    <SpecialistPageLayout routePath="/innovation" align="top">
      <SpecialistPageHeader
        chapterIndex={config.chapterIndex}
        categoryLabel={INNOVATION_PAGE_COPY.categoryLabel[language]}
      />

      <SpecialistHero
        title={config.title}
        subtitle={INNOVATION_PAGE_COPY.subtitle[language]}
        description={config.description?.[language]}
      />

      <SpecialistContentArea>
        <SpecialistSection
          id="overview"
          index="01"
          title={INNOVATION_PAGE_COPY.overviewTitle[language]}
          layout="two-column"
        >
          <p className="type-body max-w-[65ch] text-left text-[var(--spec-text-secondary)]">
            {INNOVATION_PAGE_COPY.overviewBody[language]}
          </p>
        </SpecialistSection>

        <SpecialistSection
          id="documentation"
          index="02"
          title={INNOVATION_PAGE_COPY.documentationTitle[language]}
          layout="media"
        >
          <div className="flex flex-col gap-14 sm:gap-16 lg:gap-20">
            {INNOVATION_CERTIFICATES.map((entry, idx) => {
              const item = ACHIEVEMENT_ITEMS.find((candidate) => candidate.id === entry.achievementId);
              if (!item || !item.imageSrc) return null;

              const indexLabel = String(idx + 1).padStart(2, '0');
              const aspectRatio =
                item.naturalWidth && item.naturalHeight
                  ? `${item.naturalWidth} / ${item.naturalHeight}`
                  : `${item.aspectRatio}`;

              return (
                <article
                  key={entry.achievementId}
                  className="grid gap-y-6 border-t border-[var(--spec-border-subtle)] pt-8 first:border-t-0 first:pt-0 lg:grid-cols-12 lg:items-start lg:gap-x-12"
                >
                  <div className="lg:col-span-7">
                    <figure className="m-0">
                      <div
                        className="leadership-artifact-frame w-full overflow-hidden bg-[var(--spec-surface)]"
                        style={{ aspectRatio }}
                      >
                        <img
                          src={item.imageSrc}
                          alt={item.imageAlt[language]}
                          width={item.naturalWidth}
                          height={item.naturalHeight}
                          loading="lazy"
                          decoding="async"
                          className="block h-full w-full object-contain"
                        />
                      </div>
                    </figure>
                  </div>

                  <div className="flex flex-col items-start text-left lg:col-span-5">
                    <span className="type-meta text-[11px] font-normal leading-none tracking-[0.06em] text-[var(--spec-text-muted)]">
                      {indexLabel} {entry.recordType[language]}
                    </span>

                    <h3 className="type-heading mt-3 text-left text-[clamp(1.125rem,1.2vw,1.375rem)] font-medium leading-snug tracking-[-0.018em] text-[var(--spec-text-primary)]">
                      {entry.title[language]}
                    </h3>

                    <p className="type-body mt-3 max-w-[56ch] text-left text-[var(--spec-text-secondary)]">
                      {entry.description[language]}
                    </p>

                    <dl className="mt-6 flex w-full flex-col gap-3 border-t border-[var(--spec-border-subtle)] pt-4">
                      <div className="flex flex-col gap-1">
                        <dt className="type-meta text-[11px] font-normal leading-none tracking-[0.06em] text-[var(--spec-text-muted)]">
                          {INNOVATION_PAGE_COPY.issuerLabel[language]}
                        </dt>
                        <dd className="type-body m-0 text-left text-[14px] leading-snug text-[var(--spec-text-primary)]">
                          {entry.issuer[language]}
                        </dd>
                      </div>
                      <div className="flex flex-col gap-1">
                        <dt className="type-meta text-[11px] font-normal leading-none tracking-[0.06em] text-[var(--spec-text-muted)]">
                          {INNOVATION_PAGE_COPY.dateLabel[language]}
                        </dt>
                        <dd className="specialist-meta-numeral m-0 text-left text-[13px] leading-snug text-[var(--spec-text-primary)]">
                          {entry.dateLabel}
                        </dd>
                      </div>
                    </dl>
                  </div>
                </article>
              );
            })}
          </div>
        </SpecialistSection>
      </SpecialistContentArea>
    </SpecialistPageLayout>
  );
}
