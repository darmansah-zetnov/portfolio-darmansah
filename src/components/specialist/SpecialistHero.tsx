interface SpecialistHeroProps {
  title: string;
  subtitle: string;
  description?: string;
}

/**
 * Ultra-clean monochromatic editorial hero for Leadership, Engineering, and Innovation.
 * Pure typographic hierarchy with no buttons, icons, arrows, or decorative accents.
 */
export function SpecialistHero({ title, subtitle, description }: SpecialistHeroProps) {
  return (
    <header className="mt-7 sm:mt-8 lg:mt-10">
      <h1 className="specialist-hero-title">{title}</h1>
      <p className="specialist-hero-subtitle mt-2.5 sm:mt-3.5">{subtitle}</p>
      {description ? (
        <p className="type-body mt-4 max-w-[58ch] text-[var(--spec-text-secondary)] sm:mt-5">
          {description}
        </p>
      ) : null}
    </header>
  );
}
