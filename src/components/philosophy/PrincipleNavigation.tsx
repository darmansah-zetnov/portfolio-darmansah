import type { LanguageCode } from '../../data/philosophy';
import { MANUSCRIPT_PENDING_COPY } from '../../data/philosophy';
import { getAdjacentPrinciple } from '../../utils/philosophyState';

interface PrincipleNavigationProps {
  currentPrincipleId: string;
  language: LanguageCode;
  onNavigate: (principleId: string) => void;
}

export function PrincipleNavigation({
  currentPrincipleId,
  language,
  onNavigate,
}: PrincipleNavigationProps) {
  const prev = getAdjacentPrinciple(currentPrincipleId, -1);
  const next = getAdjacentPrinciple(currentPrincipleId, 1);
  const labels = MANUSCRIPT_PENDING_COPY[language];

  return (
    <nav
      aria-label="Adjacent principles"
      className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/[0.08] pt-5 text-[11px] font-medium tracking-[0.16em]"
    >
      <button
        type="button"
        onClick={() => onNavigate(prev.id)}
        className="min-h-[38px] text-[#A5A0AD] transition-colors duration-200 hover:text-[#C7A2F2]"
      >
        <span>{labels.previousLabel}</span>
        <span className="philosophy-numeral ml-2 text-[12px] tracking-[0.04em] text-[#F4F1F8]/80">
          {prev.number}
        </span>
      </button>

      <span aria-hidden="true" className="text-[#A5A0AD]/35">
        |
      </span>

      <button
        type="button"
        onClick={() => onNavigate(next.id)}
        className="min-h-[38px] text-[#A5A0AD] transition-colors duration-200 hover:text-[#C7A2F2]"
      >
        <span>{labels.nextLabel}</span>
        <span className="philosophy-numeral ml-2 text-[12px] tracking-[0.04em] text-[#F4F1F8]/80">
          {next.number}
        </span>
      </button>
    </nav>
  );
}
