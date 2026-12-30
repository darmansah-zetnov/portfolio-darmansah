import type { SpecialistReturnRoute } from '../../utils/globalTransition';

interface SpecialistPageHeaderProps {
  routePath?: SpecialistReturnRoute;
  chapterIndex: string;
  categoryLabel: string;
}

/**
 * Quiet monochromatic chapter metadata block aligned with the global editorial grid.
 * Uses pure typographic stacking and spacing without dashes, bullets, or duplicate nav links.
 */
export function SpecialistPageHeader({
  chapterIndex,
  categoryLabel,
}: SpecialistPageHeaderProps) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span className="specialist-meta-numeral text-[14px] font-normal leading-none text-[var(--spec-text-secondary)]">
        {chapterIndex}
      </span>
      <span className="text-[11px] font-medium uppercase leading-none tracking-[0.14em] text-[var(--spec-text-secondary)] sm:text-[11.5px]">
        {categoryLabel}
      </span>
    </div>
  );
}
