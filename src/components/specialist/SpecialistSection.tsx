import { Children, type ReactNode } from 'react';

export type SpecialistSectionLayout = 'full' | 'two-column' | 'grid-two' | 'media';

interface SpecialistSectionProps {
  id: string;
  index: string;
  title: string;
  layout?: SpecialistSectionLayout;
  /** Future editorial content (text, timelines, media, documentation, charts). */
  children?: ReactNode;
}

/**
 * Reusable monochromatic editorial section reserved for future content.
 * Returns null when unpopulated so pages never show empty headings, fake cards, or placeholders.
 */
export function SpecialistSection({
  id,
  index,
  title,
  layout = 'two-column',
  children,
}: SpecialistSectionProps) {
  const hasContent = Children.toArray(children).some(Boolean);
  if (!hasContent) return null;

  const headingId = `specialist-section-${id}`;

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className="border-t border-[var(--spec-border)] py-12 sm:py-16 lg:py-20"
    >
      {layout === 'full' && (
        <div className="flex flex-col gap-8">
          <SectionHeading headingId={headingId} index={index} title={title} />
          <div className="max-w-[72ch]">{children}</div>
        </div>
      )}

      {layout === 'two-column' && (
        <div className="grid gap-y-8 lg:grid-cols-12 lg:gap-x-12">
          <div className="lg:col-span-4">
            <SectionHeading headingId={headingId} index={index} title={title} />
          </div>
          <div className="lg:col-span-8">{children}</div>
        </div>
      )}

      {layout === 'grid-two' && (
        <div className="grid gap-y-8 lg:grid-cols-12 lg:gap-x-12">
          <div className="lg:col-span-4">
            <SectionHeading headingId={headingId} index={index} title={title} />
          </div>
          <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:col-span-8 lg:gap-x-12">
            {children}
          </div>
        </div>
      )}

      {layout === 'media' && (
        <div className="flex flex-col gap-8 lg:gap-10">
          <SectionHeading headingId={headingId} index={index} title={title} />
          {children}
        </div>
      )}
    </section>
  );
}

function SectionHeading({
  headingId,
  index,
  title,
}: {
  headingId: string;
  index: string;
  title: string;
}) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <span
        aria-hidden="true"
        className="specialist-meta-numeral text-[12px] font-normal leading-none text-[var(--spec-text-muted)]"
      >
        {index}
      </span>
      <h2 id={headingId} className="specialist-section-title">
        {title}
      </h2>
    </div>
  );
}

interface SpecialistEntryProps {
  index?: string;
  title: string;
  meta?: string;
  children: ReactNode;
}

/**
 * Reusable open editorial record row for future experience, project, or exploration entries.
 */
export function SpecialistEntry({ index, title, meta, children }: SpecialistEntryProps) {
  return (
    <div className="border-t border-[var(--spec-border-subtle)] py-6 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1.5">
        <div className="flex items-baseline gap-3">
          {index ? (
            <span className="specialist-meta-numeral text-[12px] text-[var(--spec-text-muted)]">
              {index}
            </span>
          ) : null}
          <h3 className="text-[16px] font-normal leading-snug tracking-[-0.01em] text-[var(--spec-text-primary)]">
            {title}
          </h3>
        </div>
        {meta ? (
          <span className="text-[12px] font-normal tracking-[0.01em] text-[var(--spec-text-secondary)] tabular-nums">
            {meta}
          </span>
        ) : null}
      </div>
      <div className="mt-3 max-w-[65ch] text-[15px] font-light leading-[1.65] text-[var(--spec-text-secondary)]">
        {children}
      </div>
    </div>
  );
}
