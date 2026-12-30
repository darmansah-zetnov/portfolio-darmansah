import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useSound } from '../../context/SoundContext';
import { getAdjacentPrinciple } from '../../utils/philosophyState';

interface PrincipleNavigationProps {
  currentPrincipleId: string;
  onNavigate: (principleId: string) => void;
}

export function PrincipleNavigation({
  currentPrincipleId,
  onNavigate,
}: PrincipleNavigationProps) {
  const { triggerStepSound } = useSound();
  const prev = getAdjacentPrinciple(currentPrincipleId, -1);
  const next = getAdjacentPrinciple(currentPrincipleId, 1);

  return (
    <nav
      aria-label="Principle pagination"
      className="type-meta flex w-full items-center justify-between text-[11.5px] font-normal tracking-[0.06em] sm:text-[12px]"
    >
      <button
        type="button"
        data-sound-custom="true"
        onClick={() => {
          triggerStepSound(-1, -0.32);
          onNavigate(prev.id);
        }}
        aria-label={`Previous principle ${prev.number}`}
        className="group inline-flex min-h-[44px] cursor-pointer items-center gap-2 pr-3 text-[#A5A0AD] transition-colors duration-200 hover:text-[#F4F1F8] active:text-[#FFFFFF] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1F8]"
      >
        <ArrowUp
          className="h-3.5 w-3.5 text-[#A5A0AD] transition-[transform,color] duration-200 group-hover:-translate-y-0.5 group-hover:text-[#F4F1F8] sm:h-4 sm:w-4 lg:hidden"
          strokeWidth={1.4}
          aria-hidden="true"
        />
        <ArrowLeft
          className="hidden h-4 w-4 text-[#A5A0AD] transition-[transform,color] duration-200 group-hover:-translate-x-0.5 group-hover:text-[#F4F1F8] lg:inline-block"
          strokeWidth={1.4}
          aria-hidden="true"
        />
        <span>{prev.number}</span>
      </button>

      <button
        type="button"
        data-sound-custom="true"
        onClick={() => {
          triggerStepSound(1, 0.32);
          onNavigate(next.id);
        }}
        aria-label={`Next principle ${next.number}`}
        className="group inline-flex min-h-[44px] cursor-pointer items-center gap-2 pl-3 text-[#A5A0AD] transition-colors duration-200 hover:text-[#F4F1F8] active:text-[#FFFFFF] focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-[#F4F1F8]"
      >
        <span>{next.number}</span>
        <ArrowDown
          className="h-3.5 w-3.5 text-[#A5A0AD] transition-[transform,color] duration-200 group-hover:translate-y-0.5 group-hover:text-[#F4F1F8] sm:h-4 sm:w-4 lg:hidden"
          strokeWidth={1.4}
          aria-hidden="true"
        />
        <ArrowRight
          className="hidden h-4 w-4 text-[#A5A0AD] transition-[transform,color] duration-200 group-hover:translate-x-0.5 group-hover:text-[#F4F1F8] lg:inline-block"
          strokeWidth={1.4}
          aria-hidden="true"
        />
      </button>
    </nav>
  );
}
