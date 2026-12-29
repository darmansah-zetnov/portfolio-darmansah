import { useEffect, useState } from 'react';

interface ArchivePreloaderProps {
  assetUrls: string[];
  onReady: () => void;
}

/** Module-level guard so navigating back to / never replays the preloader unnecessarily. */
let hasCompletedArchivePreload = false;

function preloadImage(src: string): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;

    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };

    img.onload = () => {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    };
    img.onerror = finish;
    img.decoding = 'async';
    img.src = src;

    if (img.complete && img.naturalWidth > 0) {
      if (typeof img.decode === 'function') {
        img.decode().then(finish).catch(finish);
      } else {
        finish();
      }
    }
  });
}

export function ArchivePreloader({ assetUrls, onReady }: ArchivePreloaderProps) {
  const [visible, setVisible] = useState(!hasCompletedArchivePreload);
  const [fading, setFading] = useState(false);
  const [progress, setProgress] = useState(hasCompletedArchivePreload ? 1 : 0);

  useEffect(() => {
    if (hasCompletedArchivePreload) {
      onReady();
      return;
    }

    let cancelled = false;
    const uniqueUrls = Array.from(new Set(assetUrls.filter(Boolean)));
    const totalTasks = uniqueUrls.length + 1; // +1 for document.fonts.ready
    let completed = 0;

    const bump = () => {
      if (cancelled) return;
      completed += 1;
      setProgress(Math.min(1, completed / Math.max(1, totalTasks)));
    };

    const fontTask =
      typeof document !== 'undefined' && document.fonts?.ready
        ? document.fonts.ready.then(bump).catch(bump)
        : Promise.resolve().then(bump);

    const imageTasks = uniqueUrls.map((url) => preloadImage(url).then(bump));

    Promise.all([fontTask, ...imageTasks]).then(() => {
      if (cancelled) return;
      hasCompletedArchivePreload = true;
      setProgress(1);
      setFading(true);
      onReady();

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      window.setTimeout(
        () => {
          if (!cancelled) setVisible(false);
        },
        prefersReducedMotion ? 0 : 480
      );
    });

    return () => {
      cancelled = true;
    };
  }, [assetUrls, onReady]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Archive initializing"
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center bg-[#000000] px-6 transition-opacity duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        fading ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div className="w-full max-w-[220px] sm:max-w-[260px]">
        <p className="philosophy-type text-[10px] font-light uppercase leading-none tracking-[0.22em] text-[#A5A0AD]">
          Archive Initializing
        </p>
        <div className="mt-3.5 h-px w-full overflow-hidden bg-[#F4F1F8]/14">
          <div
            className="h-full w-full origin-left bg-[#F4F1F8] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            style={{ transform: `scaleX(${Math.max(0.02, progress).toFixed(4)})` }}
          />
        </div>
      </div>
    </div>
  );
}
