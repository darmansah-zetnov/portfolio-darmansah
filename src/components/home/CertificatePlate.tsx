import type { AchievementItem } from '../../data/achievements';
import { getAchievementText } from '../../data/achievements';
import { computeCornerFrameGeometry } from '../../utils/certificateRendering';
import type { LanguageCode } from '../../data/philosophy';
import type { ThemeMode } from '../../context/ThemeContext';

interface CertificatePlateProps {
  item: AchievementItem;
  language: LanguageCode;
  theme: ThemeMode;
  isActive: boolean;
}

/**
 * Independent, completely stationary architectural corner frame overlay.
 * Mounted outside all moving slide containers so it never moves, scales, tilts, or flickers.
 */
export function StationaryCornerFrame({
  theme,
  widthPx,
  aspectRatio = 1414 / 1000,
  offsetPxOverride,
}: {
  theme: ThemeMode;
  widthPx: number;
  aspectRatio?: number;
  offsetPxOverride?: number;
}) {
  const isLight = theme === 'light';
  const color = isLight ? 'border-[#303030]/[0.88]' : 'border-white/[0.55]';
  const armBase = 'pointer-events-none box-border absolute transition-[color,width,height] duration-300';
  const baseFrame = computeCornerFrameGeometry(widthPx, aspectRatio);
  const frame =
    typeof offsetPxOverride === 'number' && Number.isFinite(offsetPxOverride)
      ? { ...baseFrame, offsetPx: offsetPxOverride }
      : baseFrame;

  return (
    <div
      aria-hidden="true"
      data-frame-offset={frame.offsetPx}
      data-frame-arm={frame.armPx}
      className="pointer-events-none absolute left-1/2 top-1/2 z-[120] -translate-x-1/2 -translate-y-1/2"
      style={{ width: `${frame.widthPx}px`, maxWidth: '100%' }}
    >
      <div
        className="relative w-full"
        style={{ aspectRatio: `${frame.aspectRatio}` }}
      >
        <div
          className="pointer-events-none absolute"
          style={{
            top: `-${frame.offsetPx}px`,
            right: `-${frame.offsetPx}px`,
            bottom: `-${frame.offsetPx}px`,
            left: `-${frame.offsetPx}px`,
          }}
        >
          <span
            className={`${armBase} left-0 top-0 ${isLight ? 'border-l-[1.25px] border-t-[1.25px]' : 'border-l border-t'} ${color}`}
            style={{ width: `${frame.armPx}px`, height: `${frame.armPx}px` }}
          />
          <span
            className={`${armBase} right-0 top-0 ${isLight ? 'border-r-[1.25px] border-t-[1.25px]' : 'border-r border-t'} ${color}`}
            style={{ width: `${frame.armPx}px`, height: `${frame.armPx}px` }}
          />
          <span
            className={`${armBase} bottom-0 left-0 ${isLight ? 'border-b-[1.25px] border-l-[1.25px]' : 'border-b border-l'} ${color}`}
            style={{ width: `${frame.armPx}px`, height: `${frame.armPx}px` }}
          />
          <span
            className={`${armBase} bottom-0 right-0 ${isLight ? 'border-b-[1.25px] border-r-[1.25px]' : 'border-b border-r'} ${color}`}
            style={{ width: `${frame.armPx}px`, height: `${frame.armPx}px` }}
          />
        </div>
      </div>
    </div>
  );
}

interface EngineeringLogoItem {
  name: string;
  srcLightBg: string;
  srcDarkBg: string;
  heightLightBgClass: string;
  heightDarkBgClass: string;
}

const ENGINEERING_CERTIFICATION_LOGOS: readonly EngineeringLogoItem[] = [
  {
    name: 'ISC2',
    srcLightBg: '/assets/logos/isc2.svg',
    srcDarkBg: '/assets/logos/isc2-light.svg',
    heightLightBgClass: 'h-[6.4cqw]',
    heightDarkBgClass: 'h-[6.4cqw]',
  },
  {
    name: 'CompTIA',
    srcLightBg: '/assets/logos/comptia.svg',
    srcDarkBg: '/assets/logos/comptia.svg',
    heightLightBgClass: 'h-[4.7cqw]',
    heightDarkBgClass: 'h-[4.7cqw]',
  },
  {
    name: 'Cisco',
    srcLightBg: '/assets/logos/cisco.svg',
    srcDarkBg: '/assets/logos/cisco.svg',
    heightLightBgClass: 'h-[8.6cqw]',
    heightDarkBgClass: 'h-[8.6cqw]',
  },
  {
    name: 'EC-Council Certified Ethical Hacker CEH',
    srcLightBg: '/assets/logos/ceh-emblem.png',
    srcDarkBg: '/assets/logos/ceh-emblem.png',
    heightLightBgClass: 'h-[11.0cqw]',
    heightDarkBgClass: 'h-[11.0cqw]',
  },
];

const ENGINEERING_ECOSYSTEM_LOGOS: readonly EngineeringLogoItem[] = [
  {
    name: 'Hack The Box',
    srcLightBg: '/assets/logos/hackthebox.png',
    srcDarkBg: '/assets/logos/hackthebox-light.svg',
    heightLightBgClass: 'h-[4.4cqw]',
    heightDarkBgClass: 'h-[4.1cqw]',
  },
  {
    name: 'TryHackMe',
    srcLightBg: '/assets/logos/tryhackme-full.svg',
    srcDarkBg: '/assets/logos/tryhackme-light.svg',
    heightLightBgClass: 'h-[9.6cqw]',
    heightDarkBgClass: 'h-[9.6cqw]',
  },
  {
    name: 'Linux',
    srcLightBg: '/assets/logos/linux.svg',
    srcDarkBg: '/assets/logos/linux.svg',
    heightLightBgClass: 'h-[8.8cqw]',
    heightDarkBgClass: 'h-[8.8cqw]',
  },
  {
    name: 'Kali Linux',
    srcLightBg: '/assets/logos/kali-linux.svg?v=2',
    srcDarkBg: '/assets/logos/kali-linux.svg?v=2',
    heightLightBgClass: 'h-[10.2cqw]',
    heightDarkBgClass: 'h-[10.2cqw]',
  },
  {
    name: 'Parrot OS',
    srcLightBg: '/assets/logos/parrot-os.svg',
    srcDarkBg: '/assets/logos/parrot-os-light.svg',
    heightLightBgClass: 'h-[4.7cqw]',
    heightDarkBgClass: 'h-[4.7cqw]',
  },
];

/**
 * Clean Technical Editorial Document for the ENGINEERING showcase category.
 * Polarity intentionally contrasts the page canvas via app theme state:
 * - Dark Theme website  -> off-white / light silver document with charcoal ink & color logos.
 * - Light Theme website -> pure black (#000000) document with white ink & official reversed logos.
 * Zero internal decorative lines, grids, crosshairs, badges, or repeated brand text labels.
 */
function EngineeringEditorialSurface({ theme }: { theme: ThemeMode }) {
  const isLightPage = theme === 'light';
  const useDarkDoc = isLightPage;

  const surfaceClass = useDarkDoc
    ? 'bg-[#000000] text-[#F2F2F2]'
    : 'bg-[linear-gradient(145deg,#F2F2F2_0%,#EDEDED_54%,#E5E5E5_100%)] text-[#080808]';

  const statusColorClass = useDarkDoc ? 'text-[#F2F2F2]' : 'text-[#111111]';
  const taglineColorClass = useDarkDoc ? 'text-[#A3A3A3]' : 'text-[#454545]';
  const sectionLabelColorClass = useDarkDoc ? 'text-[#E5E5E5]' : 'text-[#262626]';

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden px-[5.5cqw] py-[5.2cqw] transition-colors duration-500 [container-type:inline-size] [font-family:var(--font-body)] ${surfaceClass}`}
      role="group"
      aria-label="ENGINEERING Technical Editorial Document In Progress"
    >
      {/* Main Editorial Hero */}
      <div className="flex flex-col items-start">
        <span
          className={`whitespace-nowrap text-[2.5cqw] font-medium uppercase leading-none tracking-[0.06em] transition-colors duration-500 [font-family:var(--font-mono)] ${statusColorClass}`}
        >
          CYBERSECURITY LEARNING IN PROGRESS
        </span>

        <h2 className="mt-[1.3cqw] whitespace-nowrap text-[7.8cqw] font-medium leading-[1.02] tracking-[-0.03em] [font-family:var(--font-sans)]">
          ENGINEERING
        </h2>

        <p
          className={`mt-[2.1cqw] max-w-[54cqw] text-[2.4cqw] font-normal leading-[1.46] tracking-[-0.004em] transition-colors duration-500 [text-wrap:balance] ${taglineColorClass}`}
        >
          Building technical foundations through systems thinking and problem solving.
        </p>
      </div>

      {/* Bottom Official Logo Groups (two airy stacked rows, zero lines or repeated labels) */}
      <div className="flex flex-col gap-[3.4cqw]">
        {/* Certification Goals: 4 official target organization/certification logos */}
        <div className="min-w-0">
          <span
            className={`block whitespace-nowrap text-[2.15cqw] font-medium uppercase leading-none tracking-[0.065em] transition-colors duration-500 [font-family:var(--font-mono)] ${sectionLabelColorClass}`}
          >
            CERTIFICATION GOALS
          </span>
          <div className="mt-[1.6cqw] flex h-[11.0cqw] items-center gap-[4.2cqw]">
            {ENGINEERING_CERTIFICATION_LOGOS.map((logo) => (
              <img
                key={logo.name}
                src={useDarkDoc ? logo.srcDarkBg : logo.srcLightBg}
                alt={logo.name}
                draggable={false}
                decoding="sync"
                loading="eager"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden';
                }}
                className={`block w-auto shrink-0 select-none object-contain ${
                  useDarkDoc ? logo.heightDarkBgClass : logo.heightLightBgClass
                }`}
              />
            ))}
          </div>
        </div>

        {/* Learning Ecosystem: 5 official platform & OS logos */}
        <div className="min-w-0">
          <span
            className={`block whitespace-nowrap text-[2.15cqw] font-medium uppercase leading-none tracking-[0.065em] transition-colors duration-500 [font-family:var(--font-mono)] ${sectionLabelColorClass}`}
          >
            LEARNING ECOSYSTEM
          </span>
          <div className="mt-[1.6cqw] flex h-[10.8cqw] items-center gap-[2.2cqw]">
            {ENGINEERING_ECOSYSTEM_LOGOS.map((logo) => (
              <img
                key={logo.name}
                src={useDarkDoc ? logo.srcDarkBg : logo.srcLightBg}
                alt={logo.name}
                draggable={false}
                decoding="sync"
                loading="eager"
                onError={(event) => {
                  event.currentTarget.style.visibility = 'hidden';
                }}
                className={`block w-auto shrink-0 select-none object-contain ${
                  useDarkDoc ? logo.heightDarkBgClass : logo.heightLightBgClass
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Pure, sharp, completely stable certificate & editorial surface.
 * Visual focus state (opacity & monochrome filter) is owned strictly by the parent
 * artifact visual wrapper in CertificateGallery so movement, visual state, and native
 * HTML image decoding never race or apply an unnecessary active filter pass.
 */
export function CertificatePlate({ item, language, theme, isActive }: CertificatePlateProps) {
  const isEditorial = item.plateKind === 'editorial-engineering';

  const exactAspectRatio =
    !isEditorial && item.naturalWidth && item.naturalHeight
      ? `${item.naturalWidth} / ${item.naturalHeight}`
      : '1414 / 1000';

  return (
    <div
      data-card-active={isActive ? 'true' : 'false'}
      data-rendered-surface="native-html"
      className="relative flex w-full items-center justify-center overflow-hidden border-0 bg-transparent shadow-none outline-none"
      style={{ aspectRatio: exactAspectRatio }}
    >
      {isEditorial ? (
        <div className="h-full w-full">
          <EngineeringEditorialSurface theme={theme} />
        </div>
      ) : (
        <img
          ref={(el) => {
            if (el) {
              el.setAttribute(
                'data-image-decoded',
                el.complete && el.naturalWidth > 0 ? 'true' : 'false'
              );
            }
          }}
          src={item.imageSrc}
          alt={getAchievementText(item.imageAlt, language)}
          width={item.naturalWidth ?? 1755}
          height={item.naturalHeight ?? 1241}
          data-natural-width={item.naturalWidth}
          data-natural-height={item.naturalHeight}
          onLoad={(event) => {
            const img = event.currentTarget;
            if (typeof img.decode === 'function') {
              img.decode()
                .then(() => img.setAttribute('data-image-decoded', 'true'))
                .catch(() => img.setAttribute('data-image-decoded', img.naturalWidth > 0 ? 'true' : 'false'));
            } else {
              img.setAttribute('data-image-decoded', 'true');
            }
          }}
          draggable={false}
          decoding="sync"
          loading="eager"
          fetchPriority="high"
          className="block h-full w-full select-none object-contain"
        />
      )}
    </div>
  );
}
