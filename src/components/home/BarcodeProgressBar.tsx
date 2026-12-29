import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../../context/ThemeContext';
import {
  CENTER_GLITCH_SLITS,
  EDITORIAL_BAR_SLABS,
  computeProgressClipPath,
} from '../../utils/barcodeProgress';

export interface BarcodeProgressDomRefs {
  /** Root progressbar element (for updating aria-valuenow). */
  rootEl: HTMLElement | null;
  /** Single full-row clipped strip layer revealed strictly left-to-right (0% -> 100%). */
  clipLayerEl: HTMLElement | null;
  /** Sparse subtle glitch shutter bridges confined exclusively to center barcode slits. */
  slitBridgeEls: (SVGRectElement | null)[];
}

export const BARCODE_VIEWBOX_WIDTH = 1000;
const VIEWBOX_HEIGHT = 20;

interface BarcodeProgressBarProps {
  theme: ThemeMode;
  /** Exact left category label text so the left solid end matches typography width automatically. */
  leftLabel: string;
  /** Exact right year/meta text so the right solid end matches typography width automatically. */
  rightLabel: string;
  ariaLabel: string;
  /** Used when prefers-reduced-motion is enabled (shows calm static final full-row strip). */
  staticSolid?: boolean;
  onRegisterDom?: (refs: BarcodeProgressDomRefs | null) => void;
}

/**
 * Unified Typographic Barcode Progress Strip.
 * Spans 100% of the active category row directly behind the label & year typography:
 *   [ SOLID LEFT (exact label width) | STRUCTURED BARCODE CENTER | SOLID RIGHT (exact meta width) ]
 * - Clipped strictly left -> right from 0% (`inset(0 100% 0 0)`) to 100% (`inset(0 0% 0 0)`).
 * - Paired with `mix-blend-difference` typography above it so text automatically turns dark
 *   whenever the bright solid strip sweeps behind it (and stays crisp light over dark background).
 * - Zero grey track, zero border, zero separate progress bar.
 */
export function BarcodeProgressBar({
  theme,
  leftLabel,
  rightLabel,
  ariaLabel,
  staticSolid = false,
  onRegisterDom,
}: BarcodeProgressBarProps) {
  const isLight = theme === 'light';
  const refsContainer = useRef<BarcodeProgressDomRefs>({
    rootEl: null,
    clipLayerEl: null,
    slitBridgeEls: [],
  });

  useEffect(() => {
    if (!onRegisterDom) return;
    onRegisterDom(refsContainer.current);
    return () => onRegisterDom(null);
  }, [onRegisterDom]);

  const stripColor = isLight ? '#0D0F14' : '#F4F1F8';
  const solidBgClass = isLight ? 'bg-[#0D0F14]' : 'bg-[#F4F1F8]';
  const initialClipPath = staticSolid
    ? 'inset(0 0.000% 0 0)'
    : computeProgressClipPath(0);

  return (
    <span
      ref={(el) => {
        refsContainer.current.rootEl = el;
      }}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={staticSolid ? 100 : 0}
      className="pointer-events-none absolute inset-0 z-0 block overflow-hidden bg-transparent"
    >
      <span
        ref={(el) => {
          refsContainer.current.clipLayerEl = el;
        }}
        className="flex h-full w-full items-stretch bg-transparent will-change-[clip-path]"
        style={{ clipPath: initialClipPath }}
      >
        {/* Solid left end matching exact rendered width of left category typography */}
        <span
          aria-hidden="true"
          className={`flex h-full shrink-0 items-center px-1.5 sm:px-2 ${solidBgClass}`}
        >
          <span className="invisible select-none whitespace-nowrap text-[11px] font-normal uppercase leading-none tracking-[0.06em] sm:text-[12px]">
            {leftLabel}
          </span>
        </span>

        {/* Center structured barcode dominating the span between left and right typography */}
        <span aria-hidden="true" className="block h-full min-w-0 flex-1 bg-transparent">
          <svg
            viewBox={`0 0 ${BARCODE_VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
            preserveAspectRatio="none"
            className="block h-full w-full bg-transparent"
          >
            <g fill={stripColor}>
              {EDITORIAL_BAR_SLABS.map((slab, i) => (
                <rect
                  key={`b-${i}`}
                  x={slab.x * BARCODE_VIEWBOX_WIDTH}
                  y={0}
                  width={slab.width * BARCODE_VIEWBOX_WIDTH}
                  height={VIEWBOX_HEIGHT}
                />
              ))}
            </g>

            {!staticSolid && (
              <g fill={stripColor}>
                {CENTER_GLITCH_SLITS.map((slit, i) => {
                  if (!slit.hasPulse) return null;
                  return (
                    <rect
                      key={`p-${i}`}
                      ref={(el) => {
                        refsContainer.current.slitBridgeEls[i] = el;
                      }}
                      x={slit.x * BARCODE_VIEWBOX_WIDTH - 0.3}
                      y={0}
                      width={slit.width * BARCODE_VIEWBOX_WIDTH + 0.6}
                      height={VIEWBOX_HEIGHT}
                      opacity={0}
                      style={{ transformBox: 'fill-box', transformOrigin: 'center center' }}
                    />
                  );
                })}
              </g>
            )}
          </svg>
        </span>

        {/* Solid right end matching exact rendered width of right year/meta typography */}
        <span
          aria-hidden="true"
          className={`flex h-full shrink-0 items-center px-1.5 sm:px-2 ${solidBgClass}`}
        >
          <span className="invisible select-none whitespace-nowrap text-[11px] font-normal uppercase leading-none tracking-[0.06em] sm:text-[12px]">
            {rightLabel}
          </span>
        </span>
      </span>
    </span>
  );
}
