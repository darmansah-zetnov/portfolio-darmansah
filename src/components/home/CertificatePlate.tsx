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
 * Independent, completely stationary architectural corner frame overlay.
 * Mounted outside all moving slide containers so it never moves, scales, tilts, or flickers.
 */
export function StationaryCornerFrame({
  theme,
  widthPx,
}: {
  theme: ThemeMode;
  widthPx: number;
}) {
  const isLight = theme === 'light';
  const color = isLight ? 'border-[#0D0F14]/55' : 'border-[#F4F1F8]/62';
  const arm = 'pointer-events-none absolute h-3.5 w-3.5 transition-colors duration-500 sm:h-4 sm:w-4';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-[120] -translate-x-1/2 -translate-y-1/2"
      style={{ width: `${Math.round(widthPx)}px`, maxWidth: '100%' }}
    >
      <div className="relative aspect-[1414/1000] w-full">
        <div className="pointer-events-none absolute -inset-2 sm:-inset-3">
          <span className={`${arm} left-0 top-0 border-l border-t ${color}`} />
          <span className={`${arm} right-0 top-0 border-r border-t ${color}`} />
          <span className={`${arm} bottom-0 left-0 border-b border-l ${color}`} />
          <span className={`${arm} bottom-0 right-0 border-b border-r ${color}`} />
        </div>
      </div>
    </div>
  );
}

function EngineeringEditorialSurface({
  item,
  language,
  theme,
}: {
  item: AchievementItem;
  language: LanguageCode;
  theme: ThemeMode;
}) {
  const isLight = theme === 'light';

  const bgClass = isLight
    ? 'bg-gradient-to-br from-[#F4F6F9] via-[#EAEFF4] to-[#E1E7EE] text-[#0D0F14]'
    : 'bg-gradient-to-br from-[#0A0A10] via-[#060609] to-[#0C0914] text-[#F4F1F8]';

  const lineColor = isLight ? 'bg-[#0D0F14]/[0.08]' : 'bg-[#F4F1F8]/[0.08]';
  const borderColor = isLight ? 'border-[#0D0F14]/[0.1]' : 'border-[#F4F1F8]/[0.1]';
  const mutedColor = isLight ? 'text-[#4A5260]' : 'text-[#9F99AA]';
  const subtleColor = isLight ? 'text-[#5C6472]' : 'text-[#7F798A]';

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden border p-6 sm:p-10 md:p-12 ${bgClass} ${borderColor}`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className={`absolute inset-x-0 top-[24%] h-px ${lineColor}`} />
        <div className={`absolute inset-x-0 bottom-[22%] h-px ${lineColor}`} />
        <div className={`absolute inset-y-0 left-[22%] w-px ${lineColor}`} />
        <div className={`absolute inset-y-0 right-[18%] w-px ${lineColor}`} />
        <div
          className={`absolute -right-[12%] -top-[18%] h-[68%] w-[68%] rounded-full border ${
            isLight ? 'border-[#0D0F14]/[0.055]' : 'border-[#C7A2F2]/[0.09]'
          }`}
        />
        <div
          className={`absolute -bottom-[22%] -left-[10%] h-[58%] w-[58%] rounded-full border ${
            isLight ? 'border-[#0D0F14]/[0.045]' : 'border-[#F4F1F8]/[0.06]'
          }`}
        />
      </div>

      <div className="relative z-10 flex items-start justify-between">
        <p
          className={`text-[10px] font-light uppercase tracking-[0.1em] sm:text-[11px] ${subtleColor}`}
        >
          {language === 'id' ? 'SISTEM DAN STRUKTUR' : 'SYSTEMS AND STRUCTURE'}
        </p>
        <p className={`text-[10px] font-light uppercase tracking-[0.1em] ${subtleColor}`}>02</p>
      </div>

      <div className="relative z-10 my-auto">
        <p className="philosophy-heading text-[clamp(2rem,5.4vw,4.35rem)] font-light leading-[0.98] tracking-[-0.045em]">
          ENGINEERING
        </p>
        <p
          className={`mt-3 max-w-[34ch] text-[clamp(0.76rem,1.25vw,0.95rem)] font-light leading-[1.55] sm:mt-4 ${mutedColor}`}
        >
          {getAchievementText(item.institution, language)}
        </p>
      </div>

      <div className="relative z-10 flex flex-wrap items-end justify-between gap-2 pt-3">
        {item.editorialLines && (
          <p className={`text-[9.5px] font-light tracking-[0.04em] sm:text-[11px] ${subtleColor}`}>
            {getAchievementText(item.editorialLines, language)}
          </p>
        )}
        {item.editorialPlatforms && (
          <p
            className={`text-[9.5px] font-light uppercase tracking-[0.1em] sm:text-[10.5px] ${mutedColor}`}
          >
            {item.editorialPlatforms}
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Pure, sharp, completely stable certificate & editorial surface.
 * Zero parallax, zero wave distortion, zero chromatic aberration, zero sheen sweep.
 */
export function CertificatePlate({ item, language, theme, isActive }: CertificatePlateProps) {
  const isLight = theme === 'light';

  const shadowClass = isLight
    ? isActive
      ? 'shadow-[0_26px_68px_-26px_rgba(13,15,20,0.28)]'
      : 'shadow-[0_14px_38px_-24px_rgba(13,15,20,0.16)]'
    : isActive
      ? 'shadow-[0_34px_92px_-26px_rgba(0,0,0,0.94)]'
      : 'shadow-[0_18px_48px_-24px_rgba(0,0,0,0.88)]';

  const isEditorial = item.plateKind === 'editorial-engineering';

  return (
    <div
      className={`relative aspect-[1414/1000] w-full overflow-hidden transition-shadow duration-500 ${shadowClass}`}
    >
      {isEditorial ? (
        <EngineeringEditorialSurface item={item} language={language} theme={theme} />
      ) : (
        <img
          src={item.imageSrc}
          alt={getAchievementText(item.imageAlt, language)}
          draggable={false}
          decoding="async"
          loading="eager"
          className="block h-full w-full select-none object-contain"
        />
      )}
    </div>
  );
}
