interface SpecialistHeroProps {
  title: string;
  subtitle: string;
}

/**
 * Ultra-clean monochromatic editorial hero for Leadership, Engineering, and Innovation.
 * Pure typographic hierarchy with no buttons, icons, arrows, or decorative accents.
 */
export function SpecialistHero({ title, subtitle }: SpecialistHeroProps) {
  return (
    <header className="mt-7 sm:mt-8 lg:mt-10">
      <h1 className="specialist-hero-title">{title}</h1>
      <p className="specialist-hero-subtitle mt-3 sm:mt-4">{subtitle}</p>
    </header>
  );
}
