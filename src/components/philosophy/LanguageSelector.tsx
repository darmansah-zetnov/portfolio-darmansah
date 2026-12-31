import type { LanguageCode } from '../../data/philosophy';

interface LanguageSelectorProps {
  language: LanguageCode;
  onChange: (language: LanguageCode) => void;
  label?: string;
  tabIndex?: number;
  showDivider?: boolean;
  showUnderline?: boolean;
  neutral?: boolean;
  light?: boolean;
}

export function LanguageSelector({
  language,
  onChange,
  label = 'Select reading language',
  tabIndex,
  showDivider = true,
  showUnderline = true,
  neutral = false,
  light = false,
}: LanguageSelectorProps) {
  const isIndonesian = language === 'id';
  const labelClass = light
    ? 'text-[#111111]/80 group-hover:text-[#111111]'
    : neutral
      ? 'text-[#F0EEF2]/78 group-hover:text-[#F0EEF2]'
      : 'text-[#F4F1F8]/78 group-hover:text-[#F4F1F8]';
  const stateActiveClass = light
    ? 'text-[#111111]'
    : neutral
      ? 'text-[#F0EEF2]'
      : 'text-[#F4F1F8]';
  const stateInactiveClass = light
    ? 'text-[#4E4E4E] group-hover:text-[#111111]'
    : neutral
      ? 'text-[#77747C] group-hover:text-[#AAA7AF]'
      : 'text-[#8C8794] group-hover:text-[#F4F1F8]';

  return (
    <button
      type="button"
      tabIndex={tabIndex}
      data-sound-custom="true"
      onClick={(event) => {
        event.stopPropagation();
        onChange(isIndonesian ? 'en' : 'id');
      }}
      aria-pressed={isIndonesian}
      aria-label={
        isIndonesian
          ? `${label}: Indonesian on. Switch to English.`
          : `${label}: Indonesian off (English). Switch to Indonesian.`
      }
      className="type-nav group inline-flex cursor-pointer items-center gap-2 bg-transparent px-0 py-1 text-[10.5px] font-medium uppercase leading-none tracking-[0.06em] transition-colors duration-300 sm:text-[11px]"
    >
      <span className={`relative transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${labelClass}`}>
        ID
        {showUnderline && isIndonesian && (
          <span
            aria-hidden="true"
            className="absolute inset-x-0 -bottom-1.5 h-[1px] bg-[#F4F1F8]/80"
          />
        )}
      </span>
      <span
        className={`inline-block min-w-[2.25em] text-left transition-colors duration-[480ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isIndonesian ? stateActiveClass : stateInactiveClass
        }`}
      >
        {isIndonesian ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}
