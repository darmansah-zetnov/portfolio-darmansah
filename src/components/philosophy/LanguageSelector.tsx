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
      ? 'text-[#A3A3A3] group-hover:text-[#F2F2F2]'
      : 'text-[#A3A3A3] group-hover:text-[#F2F2F2]';
  const stateActiveClass = light
    ? 'text-[#111111]'
    : neutral
      ? 'text-[#F2F2F2]'
      : 'text-[#F2F2F2]';
  const stateInactiveClass = light
    ? 'text-[#454545] group-hover:text-[#080808]'
    : neutral
      ? 'text-[#737373] group-hover:text-[#A3A3A3]'
      : 'text-[#737373] group-hover:text-[#F2F2F2]';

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
            className="absolute inset-x-0 -bottom-1.5 h-[1px] bg-[#F2F2F2]/80"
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
