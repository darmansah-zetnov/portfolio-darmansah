import type { LanguageCode } from '../../data/philosophy';

interface LanguageSelectorProps {
  language: LanguageCode;
  onChange: (language: LanguageCode) => void;
  label?: string;
}

export function LanguageSelector({
  language,
  onChange,
  label = 'Select reading language',
}: LanguageSelectorProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex items-center gap-3 text-[12px] font-medium tracking-[0.16em]"
    >
      <button
        type="button"
        onClick={() => onChange('en')}
        aria-pressed={language === 'en'}
        className={`relative min-h-[36px] px-1 py-1 transition-colors duration-200 ${
          language === 'en' ? 'text-[#F4F1F8]' : 'text-[#A5A0AD] hover:text-[#F4F1F8]'
        }`}
      >
        <span>EN</span>
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-1 h-[1px] bg-[#C7A2F2] transition-opacity duration-200 ${
            language === 'en' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </button>

      <span aria-hidden="true" className="text-[#A5A0AD]/45">
        |
      </span>

      <button
        type="button"
        onClick={() => onChange('id')}
        aria-pressed={language === 'id'}
        className={`relative min-h-[36px] px-1 py-1 transition-colors duration-200 ${
          language === 'id' ? 'text-[#F4F1F8]' : 'text-[#A5A0AD] hover:text-[#F4F1F8]'
        }`}
      >
        <span>ID</span>
        <span
          aria-hidden="true"
          className={`absolute inset-x-0 bottom-1 h-[1px] bg-[#C7A2F2] transition-opacity duration-200 ${
            language === 'id' ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </button>
    </div>
  );
}
