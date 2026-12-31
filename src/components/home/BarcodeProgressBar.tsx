import { useEffect, useId, useRef } from 'react';
import type { ThemeMode } from '../../context/ThemeContext';
import {
  CENTER_GLITCH_SLITS,
  EDITORIAL_BAR_SLABS,
  computeProgressClipPath,
} from '../../utils/barcodeProgress';

export interface BarcodeProgressDomRefs {
  /** Root positioned progressbar element (glides vertically with translate3d and full-bar glitch). */
  rootEl: HTMLElement | null;
  /** Single full-row clipped strip layer revealed strictly left-to-right (0% -> 100%). */
  clipLayerEl: HTMLElement | null;
  /** Solid left end matching exact rendered width of the active/interpolated left category label. */
  leftCapEl: HTMLElement | null;
  /** Solid right end matching exact rendered width of the active/interpolated right year label. */
  rightCapEl: HTMLElement | null;
  /** Crisp monochrome base slab group (brief micro opacity modulation during burst peaks). */
  baseSlabsEl: SVGGElement | null;
  /** Monochrome counter-displaced echo layer shown briefly on peak glitch spikes. */
  echoGroupEl: SVGGElement | null;
  /** Four asymmetrically clipped horizontal slice groups shifted independently during glitch bursts. */
  glitchBandEls: (SVGGElement | null)[];
  /** Traveling vertical scan-distortion bar following progress left -> right. */
  scanSliceEl: SVGRectElement | null;
  /** Sparse crisp digital shutter bridges confined exclusively to fragmented center barcode slits. */
  slitBridgeEls: (SVGRectElement | null)[];
  /** Primary full-width horizontal scan-tear cutout across the entire loading indicator bar. */
  tearLineEl: HTMLElement | null;
  /** Secondary asymmetric thin horizontal scan-tear cutout during fracture/recovery transitions. */
  tearLineSecondaryEl: HTMLElement | null;
}

export const BARCODE_VIEWBOX_WIDTH = 1000;
const VIEWBOX_HEIGHT = 20;

/** Four uneven horizontal slice bands so digital tearing looks genuinely unstructured. */
const GLITCH_SLICE_BANDS = [
  { y: 0, height: 4 },
  { y: 4, height: 7 },
  { y: 11, height: 3 },
  { y: 14, height: 6 },
] as const;

interface BarcodeProgressBarProps {
  theme: ThemeMode;
  ariaLabel: string;
  /** Used when prefers-reduced-motion is enabled (shows calm static final full-row bar). */
  staticSolid?: boolean;
  onRegisterDom?: (refs: BarcodeProgressDomRefs | null) => void;
}

/**
 * Single Persistent Full-Width Editorial Glitch Loading Bar.
 * One unified continuous strip spanning 100% of the active category row:
 *   [ SOLID-IN ] -> [ FRACTURE GLITCH ] -> [ UNSTRUCTURED FRAGMENTED ] -> [ RECOVER GLITCH ] -> [ SOLID-OUT ]
 * - Glitch effects apply strictly to the bar surface itself; adjacent category & year typography
 *   remains stationary and crisp at all times.
 * - Clipped as ONE continuous surface strictly left -> right from 0% to 100%.
 */
export function BarcodeProgressBar({
  theme,
  ariaLabel,
  staticSolid = false,
  onRegisterDom,
}: BarcodeProgressBarProps) {
  const isLight = theme === 'light';
  const uid = useId().replace(/:/g, '');
  const refsContainer = useRef<BarcodeProgressDomRefs>({
    rootEl: null,
    clipLayerEl: null,
    leftCapEl: null,
    rightCapEl: null,
    baseSlabsEl: null,
    echoGroupEl: null,
    glitchBandEls: [null, null, null, null],
    scanSliceEl: null,
    slitBridgeEls: [],
    tearLineEl: null,
    tearLineSecondaryEl: null,
  });

  useEffect(() => {
    if (!onRegisterDom) return;
    onRegisterDom(refsContainer.current);
    return () => onRegisterDom(null);
  }, [onRegisterDom]);

  const stripColor = isLight ? '#171717' : '#F4F1F8';
  const solidBgClass = isLight ? 'bg-[#171717]' : 'bg-[#F4F1F8]';
  const tearBgClass = isLight ? 'bg-[#BFC0C0]' : 'bg-[#000000]';
  const scanAccentColor = isLight ? '#BFC0C0' : '#000000';
  const initialClipPath = staticSolid
    ? 'inset(0 0.000% 0 0)'
    : computeProgressClipPath(0);

  return (
    <span
      ref={(el) => {
        refsContainer.current.rootEl = el;
        if (el && !el.style.transform) {
          el.style.transform = 'translate3d(0, 0px, 0)';
        }
      }}
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={staticSolid ? 100 : 0}
      className="pointer-events-none absolute left-0 right-0 top-0 z-0 block h-[15px] origin-center overflow-visible bg-transparent will-change-[transform,filter,opacity] sm:h-[16px]"
    >
      {/* ONE continuous full-row surface clipped strictly left -> right (0% -> 100%) */}
      <span
        ref={(el) => {
          refsContainer.current.clipLayerEl = el;
          if (el && !el.style.clipPath) {
            el.style.clipPath = initialClipPath;
          }
        }}
        className="relative flex h-full w-full items-stretch bg-transparent will-change-[clip-path]"
      >
        {/* Solid left end matching exact width of left category typography */}
        <span
          ref={(el) => {
            refsContainer.current.leftCapEl = el;
          }}
          aria-hidden="true"
          className={`h-full shrink-0 ${solidBgClass}`}
        />

        {/* Center span: transitions smoothly solid -> fracture-glitch -> unstructured cuts -> recover-glitch -> solid */}
        <span aria-hidden="true" className="relative block h-full min-w-0 flex-1 overflow-hidden bg-transparent">
          <svg
            viewBox={`0 0 ${BARCODE_VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
            preserveAspectRatio="none"
            className="block h-full w-full bg-transparent"
          >
            {!staticSolid && (
              <defs>
                {GLITCH_SLICE_BANDS.map((band, bandIdx) => (
                  <clipPath key={`clip-${bandIdx}`} id={`barcode-band-${uid}-${bandIdx}`}>
                    <rect
                      x={0}
                      y={band.y}
                      width={BARCODE_VIEWBOX_WIDTH}
                      height={band.height}
                    />
                  </clipPath>
                ))}
              </defs>
            )}

            {/* Base unstructured asymmetric foreground slabs (remain permanently cut as a traveled journey) */}
            <g
              ref={(el) => {
                refsContainer.current.baseSlabsEl = el;
              }}
              fill={stripColor}
            >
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
              <>
                {/* Monochrome counter-displaced ghost echo for peak digital interference frames */}
                <g
                  ref={(el) => {
                    refsContainer.current.echoGroupEl = el;
                  }}
                  fill={stripColor}
                  opacity={0}
                >
                  {EDITORIAL_BAR_SLABS.map((slab, i) => (
                    <rect
                      key={`e-${i}`}
                      x={slab.x * BARCODE_VIEWBOX_WIDTH}
                      y={0}
                      width={slab.width * BARCODE_VIEWBOX_WIDTH}
                      height={VIEWBOX_HEIGHT}
                    />
                  ))}
                </g>

                {/* Four asymmetrically clipped horizontal slices with stepped left/right displacement */}
                {GLITCH_SLICE_BANDS.map((_, bandIdx) => (
                  <g
                    key={`band-clip-${bandIdx}`}
                    clipPath={`url(#barcode-band-${uid}-${bandIdx})`}
                  >
                    <g
                      ref={(el) => {
                        refsContainer.current.glitchBandEls[bandIdx] = el;
                      }}
                      fill={stripColor}
                      opacity={0}
                    >
                      {EDITORIAL_BAR_SLABS.map((slab, i) => (
                        <rect
                          key={`s-${bandIdx}-${i}`}
                          x={slab.x * BARCODE_VIEWBOX_WIDTH}
                          y={0}
                          width={slab.width * BARCODE_VIEWBOX_WIDTH}
                          height={VIEWBOX_HEIGHT}
                        />
                      ))}
                    </g>
                  </g>
                ))}

                {/* Traveling vertical monochrome scan-distortion slice following progress left -> right */}
                <rect
                  ref={(el) => {
                    refsContainer.current.scanSliceEl = el;
                  }}
                  x={0}
                  y={0}
                  width={BARCODE_VIEWBOX_WIDTH * 0.044}
                  height={VIEWBOX_HEIGHT}
                  fill={scanAccentColor}
                  opacity={0}
                />

                {/* Crisp dynamic shutter flickers on irregular fragmented slits */}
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
              </>
            )}
          </svg>
        </span>

        {/* Solid right end matching exact width of right year/meta typography */}
        <span
          ref={(el) => {
            refsContainer.current.rightCapEl = el;
          }}
          aria-hidden="true"
          className={`h-full shrink-0 ${solidBgClass}`}
        />

        {/* Primary full-width horizontal digital scan-tear cutout across the entire bar */}
        {!staticSolid && (
          <>
            <span
              ref={(el) => {
                refsContainer.current.tearLineEl = el;
              }}
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 right-0 z-10 h-px opacity-0 ${tearBgClass}`}
              style={{ top: '38%' }}
            />
            {/* Secondary asymmetric tear line visible during fracture & recovery transition surges */}
            <span
              ref={(el) => {
                refsContainer.current.tearLineSecondaryEl = el;
              }}
              aria-hidden="true"
              className={`pointer-events-none absolute left-0 right-0 z-10 h-px opacity-0 ${tearBgClass}`}
              style={{ top: '72%' }}
            />
          </>
        )}
      </span>
    </span>
  );
}
