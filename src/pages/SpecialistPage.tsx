import {
  SpecialistContentArea,
  SpecialistHero,
  SpecialistPageHeader,
  SpecialistPageLayout,
  SpecialistSection,
} from '../components/specialist';
import { useLanguage } from '../context/LanguageContext';
import { SPECIALIST_PAGES, type SpecialistRoutePath } from '../data/routes';

interface SpecialistPageProps {
  routePath: SpecialistRoutePath;
}

/**
 * Shared ultra-clean monochromatic editorial page for /leadership, /engineering, and /innovation.
 * All primary site navigation is handled exclusively through the global header MENU.
 * Future sections stay hidden until actual content is supplied.
 */
export function SpecialistPage({ routePath }: SpecialistPageProps) {
  const { language } = useLanguage();
  const config = SPECIALIST_PAGES[routePath];

  return (
    <SpecialistPageLayout routePath={routePath}>
      <SpecialistPageHeader
        chapterIndex={config.chapterIndex}
        categoryLabel={config.categoryLabel}
      />

      <SpecialistHero
        title={config.title}
        subtitle={config.subtitle}
        description={config.description?.[language]}
      />

      <SpecialistContentArea>
        {config.sections.map((section) => (
          <SpecialistSection
            key={section.id}
            id={section.id}
            index={section.index}
            title={section.title}
            layout={section.layout}
          />
        ))}
      </SpecialistContentArea>
    </SpecialistPageLayout>
  );
}
