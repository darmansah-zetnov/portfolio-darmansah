import type { MutableRefObject } from 'react';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipArtifact } from '../../data/leadership';

interface LeadershipArtifactStageProps {
  artifact: LeadershipArtifact | undefined;
  language: LanguageCode;
  activeIndexLabel?: string;
  imageRef: MutableRefObject<HTMLImageElement | null>;
  onInspect: (triggerEl: HTMLElement | null) => void;
}

/**
 * Curated monochromatic artifact stage for /leadership (V3).
 * Anchors the unmodified certificate as the dominant visual centerpiece with a
 * subtle static tonal backdrop and controlled architectural contact shadows.
 * Zero grid clutter, zero noise grain, zero cursor drift, and zero perspective distortion.
 */
export function LeadershipArtifactStage({
  artifact,
  language,
  activeIndexLabel,
  imageRef,
  onInspect,
}: LeadershipArtifactStageProps) {
  const { triggerViewerSound } = useSound();

  if (!artifact) return null;

  const inspectAriaLabel =
    language === 'id'
      ? `Periksa tampilan layar penuh untuk ${artifact.title[language]}`
      : `Inspect fullscreen view of ${artifact.title[language]}`;

  return (
    <div className="relative flex w-full flex-col items-start lg:items-center">
      {/* Subtle static ambient tonal separation behind the mounted artifact */}
      <div
        aria-hidden="true"
        className="leadership-pedestal-tone pointer-events-none absolute -inset-x-6 -inset-y-8 sm:-inset-x-10 sm:-inset-y-10"
      />

      <button
        key={artifact.id}
        type="button"
        data-sound-custom="true"
        onClick={(event) => {
          triggerViewerSound(true, 0);
          onInspect(event.currentTarget);
        }}
        aria-label={inspectAriaLabel}
        className="leadership-artifact-enter leadership-artifact-frame relative z-10 block w-full max-w-full cursor-zoom-in overflow-hidden bg-white hover:scale-[1.004] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-4 focus-visible:outline-[var(--spec-focus)] lg:w-fit"
      >
        <img
          ref={imageRef}
          src={artifact.src}
          alt={artifact.alt[language]}
          width={artifact.naturalWidth}
          height={artifact.naturalHeight}
          referrerPolicy="no-referrer"
          decoding="async"
          fetchPriority="high"
          className="block h-auto w-full max-h-[66svh] max-w-full object-contain select-none lg:w-auto"
          style={{
            aspectRatio: `${artifact.aspectRatio}`,
            maxWidth: artifact.aspectRatio >= 1 ? 'min(100%, 840px)' : 'min(100%, 480px)',
          }}
          draggable={false}
        />
      </button>

      {activeIndexLabel ? (
        <span className="relative z-10 mt-4 text-[11px] font-normal uppercase tracking-[0.14em] text-[var(--spec-text-muted)] tabular-nums">
          {activeIndexLabel}
        </span>
      ) : null}
    </div>
  );
}
