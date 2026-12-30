import { Children, type ReactNode } from 'react';

interface SpecialistContentAreaProps {
  children?: ReactNode;
}

/**
 * Reusable editorial content region for future specialist chapters.
 * Renders nothing when unpopulated so no empty placeholder UI appears.
 */
export function SpecialistContentArea({ children }: SpecialistContentAreaProps) {
  const hasContent = Children.toArray(children).some(Boolean);
  if (!hasContent) return null;

  return (
    <div className="mt-16 flex flex-col sm:mt-20 lg:mt-24">
      {children}
    </div>
  );
}
