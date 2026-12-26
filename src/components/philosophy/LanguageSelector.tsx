import type { LanguageCode } from '../../data/philosophy';

interface LanguageSelectorProps {
  language: LanguageCode;
  onChange: (language: LanguageCode) => void;
  label?: string;
  tabIndex?: number;
}

export function LanguageSelector({
  language,
  onChange,
  label = 'Select reading language',
  tabIndex,
}: LanguageSelectorProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="philosophy-type inline-flex items-center gap-2 text-[16px] font-light leading-none tracking-[-0.065em] sm:text-[17px]"
    >
      <button
        type="button"
        tabIndex={tabIndex}
        onClick={(event) => {
          event.stopPropagation();
          onChange('en');
        }}
        aria-pressed={language === 'en'}
        className={`relative inline-flex min-h-[44px] cursor-pointer items-center bg-transparent transition-colors duration-200 ${
          language === 'en' ? 'text-[#F4F1F8]' : 'text-[#8C8794] hover:text-[#C7A2F2]'
        }`}
      >
        <span className="relative">
          EN
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 -bottom-1.5 h-[1px] bg-[#C7A2F2]/90 transition-opacity duration-200 ${
              language === 'en' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </span>
      </button>

      <span
        aria-hidden="true"
        className="h-3.5 w-px bg-[rgba(180,180,190,0.32)]"
      />

      <button
        type="button"
        tabIndex={tabIndex}
        onClick={(event) => {
          event.stopPropagation();
          onChange('id');
        }}
        aria-pressed={language === 'id'}
        className={`relative inline-flex min-h-[44px] cursor-pointer items-center bg-transparent transition-colors duration-200 ${
          language === 'id' ? 'text-[#F4F1F8]' : 'text-[#8C8794] hover:text-[#C7A2F2]'
        }`}
      >
        <span className="relative">
          ID
          <span
            aria-hidden="true"
            className={`absolute inset-x-0 -bottom-1.5 h-[1px] bg-[#C7A2F2]/90 transition-opacity duration-200 ${
              language === 'id' ? 'opacity-100' : 'opacity-0'
            }`}
          />
        </span>
      </button>
    </div>
  );
}
