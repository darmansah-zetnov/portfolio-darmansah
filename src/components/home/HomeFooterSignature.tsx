interface HomeFooterSignatureProps {
  theme: 'dark' | 'light';
}

/**
 * Minimal two-sided edition signature anchored in normal document flow beneath
 * the homepage Editorial Index. Mirrors SiteHeader's exact full-width padding
 * (px-4 sm:px-7) and centralized IBM Plex Mono typography token (.type-meta),
 * optically calibrated slightly quieter than the 10.5px/11px Medium navbar controls.
 */
export function HomeFooterSignature({ theme }: HomeFooterSignatureProps) {
  const isLight = theme === 'light';
  const textClass = isLight ? 'text-[#09090B]' : 'text-[#FFFFFF]';

  return (
    <footer
      aria-label="Portfolio edition and attribution"
      className="mt-3 w-full pt-2.5 sm:mt-4 sm:pt-3 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:pt-2"
    >
      <div
        className={`type-meta flex w-full flex-row items-baseline justify-between gap-4 text-[10px] font-normal leading-none tracking-[0.035em] [word-spacing:-0.06em] antialiased transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] sm:text-[10.5px] sm:tracking-[0.04em] ${textClass}`}
      >
        <span className="whitespace-nowrap">© 2027 EDITION</span>
        <span className="whitespace-nowrap">JAMALUDIN DARMANSAH</span>
      </div>
    </footer>
  );
}
