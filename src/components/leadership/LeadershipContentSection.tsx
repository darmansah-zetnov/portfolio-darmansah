import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipContentSectionData } from '../../data/leadership';
import { SpecialistEntry, SpecialistSection } from '../specialist';

interface LeadershipContentSectionProps {
  section: LeadershipContentSectionData;
  language: LanguageCode;
}

/**
 * Renders structured future Leadership archive modules (overview, role, responsibilities,
 * processes, achievements, documentation, evidence, projects).
 * Returns null whenever a section has no populated entries.
 */
export function LeadershipContentSection({ section, language }: LeadershipContentSectionProps) {
  if (!section.entries.length) return null;

  return (
    <SpecialistSection
      id={section.id}
      index={section.index}
      title={section.title[language]}
      layout={section.layout}
    >
      {section.entries.map((entry) => {
        const subtitle = entry.subtitle?.[language]?.trim();
        const body = entry.body?.[language]?.trim();
        const items = (entry.items ?? [])
          .map((item) => item[language]?.trim())
          .filter((value): value is string => Boolean(value));
        const metadata = (entry.metadata ?? []).filter(
          (field) => field.label.trim().length > 0 && field.value.trim().length > 0
        );

        return (
          <SpecialistEntry
            key={entry.id}
            index={entry.index}
            title={entry.title[language]}
            meta={entry.period}
          >
            <div className="flex flex-col gap-3">
              {subtitle ? (
                <p className="text-[13px] font-normal tracking-[0.01em] text-[var(--spec-text-primary)]">
                  {subtitle}
                </p>
              ) : null}

              {body ? <p>{body}</p> : null}

              {items.length > 0 ? (
                <ul className="flex flex-col gap-1.5 border-t border-[var(--spec-border-subtle)] pt-3">
                  {items.map((text, idx) => (
                    <li key={`${entry.id}-item-${idx}`} className="text-[14px] leading-[1.6]">
                      {text}
                    </li>
                  ))}
                </ul>
              ) : null}

              {metadata.length > 0 ? (
                <dl className="mt-1 grid grid-cols-2 gap-x-6 gap-y-3 border-t border-[var(--spec-border-subtle)] pt-3 sm:grid-cols-3">
                  {metadata.map((field) => (
                    <div key={`${entry.id}-meta-${field.label}`} className="flex flex-col gap-0.5">
                      <dt className="type-meta text-[10px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
                        {field.label}
                      </dt>
                      <dd className="type-meta text-[11.5px] font-normal normal-case tracking-[0.02em] text-[var(--spec-text-primary)]">
                        {field.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </div>
          </SpecialistEntry>
        );
      })}
    </SpecialistSection>
  );
}
