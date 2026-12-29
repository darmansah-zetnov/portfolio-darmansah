import type { LanguageCode } from '../../data/philosophy';

interface LanguageSelectorProps {
  language: LanguageCode;
  onChange: (language: LanguageCode) => void;
  label?: string;
  tabIndex?: number;
  showDivider?: boolean;
  showUnderline?: boolean;
  neutral?: boolean;
}

export function LanguageSelector({
  language,
  onChange,
  label = 'Select reading language',
  tabIndex,
  showDivider = true,
  showUnderline = true,
  neutral = false,
}: LanguageSelectorProps) {
  const activeClass = neutral ? 'text-[#F0EEF2]' : 'text-[#F4F1F8]';
  const inactiveClass = neutral
    ? 'text-[#77747C] hover:text-[#AAA7AF]'
    : 'text-[#8C8794] hover:text-[#C7A2F2]';

  return (
    <div
      role="group"
      aria-label={label}
      className={`philosophy-type inline-flex items-center text-[14px] font-light leading-none tracking-[-0.065em] ${
        showDivider ? 'gap-2' : 'gap-3'
      }`}
    >
      <button
        type="button"
        tabIndex={tabIndex}
        onClick={(event) => {
          event.stopPropagation();
          onChange('en');
        }}
        aria-pressed={language === 'en'}
        className={`relative inline-flex min-h-[44px] cursor-pointer items-center justify-start bg-transparent p-0 font-light leading-none transition-[color] duration-200 ${
          language === 'en' ? activeClass : inactiveClass
        }`}
      >
        <span className="relative">
          EN
          {showUnderline && (
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 -bottom-1.5 h-[1px] bg-[#C7A2F2]/90 transition-opacity duration-200 ${
                language === 'en' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
        </span>
      </button>

      {showDivider && (
        <span
          aria-hidden="true"
          className="h-3.5 w-px bg-[rgba(180,180,190,0.32)]"
        />
      )}

      <button
        type="button"
        tabIndex={tabIndex}
        onClick={(event) => {
          event.stopPropagation();
          onChange('id');
        }}
        aria-pressed={language === 'id'}
        className={`relative inline-flex min-h-[44px] cursor-pointer items-center justify-start bg-transparent p-0 font-light leading-none transition-[color] duration-200 ${
          language === 'id' ? activeClass : inactiveClass
        }`}
      >
        <span className="relative">
          ID
          {showUnderline && (
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 -bottom-1.5 h-[1px] bg-[#C7A2F2]/90 transition-opacity duration-200 ${
                language === 'id' ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
        </span>
      </button>
    </div>
  );
}
