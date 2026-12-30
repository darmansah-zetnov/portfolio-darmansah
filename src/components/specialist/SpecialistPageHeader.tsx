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
      <span className="specialist-meta-numeral text-[12px] font-normal leading-none text-[var(--spec-text-secondary)]">
        {chapterIndex}
      </span>
      <span className="type-meta text-[11px] font-normal leading-none tracking-[0.08em] text-[var(--spec-text-secondary)] sm:text-[11.5px]">
        {categoryLabel}
      </span>
    </div>
  );
}
