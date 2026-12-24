import type {
  LanguageCode,
  PhilosophyChapter as ChapterType,
  PrincipleEntry,
  SculptureKey,
} from '../../data/philosophy';
import { PrincipleSection } from './PrincipleSection';

interface PhilosophyChapterProps {
  chapter: ChapterType;
  principles: PrincipleEntry[];
  language: LanguageCode;
  activePrincipleId: string;
  onChangeLanguage: (language: LanguageCode) => void;
  onNavigatePrinciple: (principleId: string) => void;
  onSelectPrinciple: (principleId: string) => void;
  registerAnchor: (key: SculptureKey, el: HTMLDivElement | null) => void;
  webglFallback: boolean;
  setChapterRef: (chapterId: string, el: HTMLElement | null) => void;
}

export function PhilosophyChapter({
  chapter,
  principles,
  language,
  activePrincipleId,
  onChangeLanguage,
  onNavigatePrinciple,
  onSelectPrinciple,
  registerAnchor,
  webglFallback,
  setChapterRef,
}: PhilosophyChapterProps) {
  return (
    <section
      id={`chapter-${chapter.id}`}
      data-chapter-id={chapter.id}
      ref={(el) => setChapterRef(chapter.id, el)}
      aria-labelledby={`chapter-heading-${chapter.id}`}
      className="relative z-10"
    >
      <div>
        {principles.map((principle) => (
          <PrincipleSection
            key={principle.id}
            principle={principle}
            language={language}
            isActive={principle.id === activePrincipleId}
            onChangeLanguage={onChangeLanguage}
            onNavigatePrinciple={onNavigatePrinciple}
            onSelectPrinciple={onSelectPrinciple}
            registerAnchor={registerAnchor}
            webglFallback={webglFallback}
          />
        ))}
      </div>
    </section>
  );
}
