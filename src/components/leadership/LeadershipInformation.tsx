import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipArtifact } from '../../data/leadership';

interface LeadershipInformationProps {
  artifact: LeadershipArtifact | undefined;
  language: LanguageCode;
  onInspect: (triggerEl: HTMLElement | null) => void;
}

/**
 * Editorial context companion for the active Leadership artifact (V3).
 * Presents strong title hierarchy, calm issuer attribution, concise factual metadata
 * without administrative table styling, and one tactile monochromatic INSPECT button.
 */
export function LeadershipInformation({
  artifact,
  language,
  onInspect,
}: LeadershipInformationProps) {
  const { triggerInteractionSound } = useSound();

  if (!artifact) return null;

  const title = artifact.title[language]?.trim();
  const issuer = artifact.issuer?.[language]?.trim();
  const description = artifact.description?.[language]?.trim();
  const metadata = (artifact.metadata ?? []).filter(
    (field) => field.label.trim().length > 0 && field.value.trim().length > 0
  );

  if (!title && !issuer && !description && metadata.length === 0) return null;

  const inspectLabel = language === 'id' ? 'Periksa' : 'Inspect';
  const inspectAriaLabel =
    language === 'id'
      ? `Buka tampilan layar penuh untuk ${title ?? 'arsip'}`
      : `Open fullscreen viewer for ${title ?? 'artifact'}`;

  return (
    <aside className="flex flex-col gap-6 sm:gap-7">
      <div className="flex flex-col gap-2">
        {title ? (
          <h2 className="type-heading text-[clamp(1.45rem,2.1vw,1.95rem)] font-medium leading-[1.16] tracking-[-0.025em] text-[var(--spec-text-primary)]">
            {title}
          </h2>
        ) : null}

        {issuer ? (
          <p className="text-[14.5px] font-normal leading-[1.5] text-[var(--spec-text-secondary)]">
            {issuer}
          </p>
        ) : null}

        {description ? (
          <p className="type-body mt-1.5 max-w-[44ch] text-[var(--spec-text-secondary)]">
            {description}
          </p>
        ) : null}
      </div>

      {metadata.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
          {metadata.map((field) => (
            <div key={`${artifact.id}-${field.label}`} className="flex min-w-0 flex-col gap-1">
              <dt className="type-meta text-[10px] font-normal tracking-[0.08em] text-[var(--spec-text-muted)]">
                {field.label}
              </dt>
              <dd className="type-meta break-words text-[11.5px] font-normal normal-case leading-[1.4] tracking-[0.02em] text-[var(--spec-text-primary)]">
                {field.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}

      <div className="pt-1">
        <button
          type="button"
          onClick={(event) => {
            triggerInteractionSound(0);
            onInspect(event.currentTarget);
          }}
          aria-label={inspectAriaLabel}
          className="leadership-inspect-btn type-control inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center px-7 text-[11px] font-medium tracking-[0.06em] sm:w-auto focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)]"
        >
          {inspectLabel}
        </button>
      </div>
    </aside>
  );
}
