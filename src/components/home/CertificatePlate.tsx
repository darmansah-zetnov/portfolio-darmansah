import { useEffect, useState } from 'react';
import type { AchievementItem } from '../../data/achievements';
import { getAchievementText } from '../../data/achievements';
import type { LanguageCode } from '../../data/philosophy';
import type { ThemeMode } from '../../context/ThemeContext';

interface CertificatePlateProps {
  item: AchievementItem;
  language: LanguageCode;
  theme: ThemeMode;
  isActive: boolean;
}

/**
 * Minimal architectural corner brackets and an outer-edge light sweep
 * that plays softly ONLY when a certificate arrives into center focus.
 * Strictly sits outside the document so certificate contents are never obscured.
 */
function OuterFrame({ theme, isActive }: { theme: ThemeMode; isActive: boolean }) {
  const isLight = theme === 'light';
  const [sweepKey, setSweepKey] = useState(0);

  useEffect(() => {
    if (isActive) {
      setSweepKey((k) => k + 1);
    }
  }, [isActive]);

  const color = isLight
    ? isActive
      ? 'border-[#0D0F14]/55'
      : 'border-[#0D0F14]/18'
    : isActive
      ? 'border-[#F4F1F8]/58'
      : 'border-[#F4F1F8]/18';

  const arm = 'pointer-events-none absolute h-3.5 w-3.5 transition-colors duration-500 sm:h-4 sm:w-4';

  return (
    <div aria-hidden="true" className="pointer-events-none absolute -inset-2 sm:-inset-3">
      <span className={`${arm} left-0 top-0 border-l border-t ${color}`} />
      <span className={`${arm} right-0 top-0 border-r border-t ${color}`} />
      <span className={`${arm} bottom-0 left-0 border-b border-l ${color}`} />
      <span className={`${arm} bottom-0 right-0 border-b border-r ${color}`} />

      {/* Ultra-subtle outer-rim light sweep (sits strictly outside the document perimeter) */}
      {isActive && sweepKey > 0 && (
        <span
          key={sweepKey}
          className="absolute inset-0 overflow-hidden motion-reduce:hidden"
        >
          <span
            className={`absolute inset-y-0 -left-1/2 w-1/2 opacity-0 ${
              isLight
                ? 'bg-gradient-to-r from-transparent via-[#0D0F14]/[0.14] to-transparent'
                : 'bg-gradient-to-r from-transparent via-[#D8B8FF]/[0.32] to-transparent'
            }`}
            style={{
              height: '1px',
              top: 0,
              animation: 'frame-light-sweep 1150ms cubic-bezier(0.22, 1, 0.36, 1) 180ms 1 both',
            }}
          />
          <span
            className={`absolute inset-y-0 -right-1/2 w-1/2 opacity-0 ${
              isLight
                ? 'bg-gradient-to-l from-transparent via-[#0D0F14]/[0.14] to-transparent'
                : 'bg-gradient-to-l from-transparent via-[#D8B8FF]/[0.32] to-transparent'
            }`}
            style={{
              height: '1px',
              bottom: 0,
              top: 'auto',
              animation: 'frame-light-sweep-reverse 1150ms cubic-bezier(0.22, 1, 0.36, 1) 240ms 1 both',
            }}
          />
        </span>
      )}
    </div>
  );
}

export function CertificatePlate({ item, language, theme, isActive }: CertificatePlateProps) {
  const isLight = theme === 'light';

  const shadowClass = isLight
    ? isActive
      ? 'shadow-[0_28px_72px_-26px_rgba(13,15,20,0.3)]'
      : 'shadow-[0_14px_38px_-24px_rgba(13,15,20,0.16)]'
    : isActive
      ? 'shadow-[0_36px_96px_-26px_rgba(0,0,0,0.96),0_0_54px_-28px_rgba(199,162,242,0.18)]'
      : 'shadow-[0_18px_48px_-24px_rgba(0,0,0,0.88)]';

  return (
    <div className="relative w-full">
      <OuterFrame theme={theme} isActive={isActive} />
      <div
        className={`relative aspect-[1414/1000] w-full overflow-hidden transition-shadow duration-500 ${shadowClass}`}
      >
        <img
          src={item.imageSrc}
          alt={getAchievementText(item.imageAlt, language)}
          draggable={false}
          decoding="async"
          loading="eager"
          className="block h-full w-full select-none object-contain"
        />
      </div>
    </div>
  );
}
