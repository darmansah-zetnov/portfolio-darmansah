import type { ReactNode } from 'react';

interface SectionHeaderRowProps {
  children: ReactNode;
  className?: string;
  topPadding?: string;
}

/**
 * Shared reusable two-column header row aligning each Philosophy section's
 * primary heading horizontally with the single fixed hamburger button in SiteHeader.
 *
 * Vertical offset matches SiteHeader's fixed button (`top-4` on mobile, `sm:top-6` on sm+)
 * and reserves a matching `44px x 44px` (`h-11 w-11`) right-hand slot so headings
 * never collide with the menu trigger on any viewport width.
 */
export function SectionHeaderRow({
  children,
  className = '',
  topPadding = 'pt-4 sm:pt-6',
}: SectionHeaderRowProps) {
  return (
    <div
      className={`philosophy-container grid min-h-[44px] grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-4 ${topPadding} ${className}`}
    >
      <div className="min-w-0">{children}</div>
      {/* Structural clearance slot aligned with the single fixed hamburger button */}
      <div className="h-11 w-11 shrink-0" aria-hidden="true" />
    </div>
  );
}
