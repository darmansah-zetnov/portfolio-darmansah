import { useEffect, useRef } from 'react';
import { useSound } from '../../context/SoundContext';
import type { LanguageCode } from '../../data/philosophy';
import type { LeadershipArtifact } from '../../data/leadership';

interface LeadershipMediaGalleryProps {
  artifacts: readonly LeadershipArtifact[];
  activeId: string;
  language: LanguageCode;
  onSelect: (id: string) => void;
}

/**
 * Horizontal monochromatic thumbnail rail for switching between authentic Leadership artifacts.
 * Automatically stays unrendered when there are zero or one artifacts to avoid redundant chrome.
 */
export function LeadershipMediaGallery({
  artifacts,
  activeId,
  language,
  onSelect,
}: LeadershipMediaGalleryProps) {
  const { triggerStepSound } = useSound();
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const activeIndex = artifacts.findIndex((item) => item.id === activeId);
    if (activeIndex < 0) return;
    const node = itemRefs.current[activeIndex];
    if (!node) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    node.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [activeId, artifacts]);

  if (artifacts.length <= 1) return null;

  const railLabel =
    language === 'id' ? 'Galeri arsip kepemimpinan' : 'Leadership artifact gallery';

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = artifacts.findIndex((item) => item.id === activeId);
    if (currentIndex < 0) return;

    let nextIndex = -1;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % artifacts.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + artifacts.length) % artifacts.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = artifacts.length - 1;
    }

    if (nextIndex >= 0) {
      event.preventDefault();
      const target = artifacts[nextIndex];
      triggerStepSound(nextIndex > currentIndex ? 1 : -1, nextIndex > currentIndex ? 0.25 : -0.25);
      onSelect(target.id);
      itemRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="region"
      aria-label={railLabel}
      onKeyDown={handleKeyDown}
      className="border-t border-[var(--spec-border-subtle)] pt-6"
    >
      <div className="leadership-rail-scroll flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1">
        {artifacts.map((item, idx) => {
          const isActive = item.id === activeId;
          return (
            <button
              key={item.id}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              data-sound-custom="true"
              onClick={() => {
                if (item.id === activeId) return;
                const activeIndex = artifacts.findIndex((entry) => entry.id === activeId);
                const dir = idx >= activeIndex ? 1 : -1;
                triggerStepSound(dir, dir * 0.22);
                onSelect(item.id);
              }}
              aria-pressed={isActive}
              aria-label={item.title[language]}
              className={`group relative h-20 shrink-0 snap-start overflow-hidden border bg-[var(--spec-surface)] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline focus-visible:outline-[1.5px] focus-visible:outline-offset-2 focus-visible:outline-[var(--spec-focus)] sm:h-24 ${
                isActive
                  ? 'border-[var(--spec-text-primary)] opacity-100'
                  : 'border-[var(--spec-border-subtle)] opacity-55 hover:border-[var(--spec-border)] hover:opacity-85'
              }`}
              style={{
                aspectRatio: `${Math.max(0.65, Math.min(1.8, item.aspectRatio))}`,
              }}
            >
              <img
                src={item.src}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                decoding="async"
                className={`h-full w-full object-contain transition-[filter,transform] duration-300 ${
                  isActive ? 'grayscale-0' : 'grayscale group-hover:grayscale-[40%]'
                }`}
                draggable={false}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}
