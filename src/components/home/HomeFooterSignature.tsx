interface HomeFooterSignatureProps {
  theme: 'dark' | 'light';
}

/**
 * Minimal two-sided copyright signature anchored in normal document flow beneath
 * the homepage Editorial Index. Mirrors SiteHeader's exact full-width padding
 * (px-4 sm:px-7) and centralized IBM Plex Mono typography token (.type-meta),
 * optically calibrated slightly quieter than the 10.5px/11px Medium navbar controls.
 */
export function HomeFooterSignature({ theme }: HomeFooterSignatureProps) {
  const isLight = theme === 'light';
  const textClass = isLight ? 'text-[#09090B]' : 'text-[#FFFFFF]';

  return (
    <footer
      aria-label="Portfolio copyright and edition"
      className="mt-3 w-full pt-2.5 sm:mt-4 sm:pt-3 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:pt-2"
    >
      <div
        className={`type-meta flex w-full flex-col items-start gap-1.5 text-[10px] font-normal leading-none tracking-[0.035em] [word-spacing:-0.06em] antialiased transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] min-[360px]:flex-row min-[360px]:items-baseline min-[360px]:justify-between min-[360px]:gap-4 sm:text-[10.5px] sm:tracking-[0.04em] ${textClass}`}
      >
        <span className="whitespace-nowrap">
          <span className="inline-block text-[1.08em] leading-none align-[-0.04em] [margin-right:0.02em]">
            ©
          </span>{' '}
          2027 JAMALUDIN DARMANSAH
        </span>
        <span className="whitespace-nowrap">PORTFOLIO EDITION</span>
      </div>
    </footer>
  );
}
