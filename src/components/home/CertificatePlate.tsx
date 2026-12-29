import type { AchievementItem } from '../../data/achievements';
import { getAchievementText } from '../../data/achievements';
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
}: {
  theme: ThemeMode;
  widthPx: number;
}) {
  const isLight = theme === 'light';
  const color = isLight ? 'border-[#0D0F14]/55' : 'border-[#F4F1F8]/62';
  const arm = 'pointer-events-none absolute h-3.5 w-3.5 transition-colors duration-500 sm:h-4 sm:w-4';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute left-1/2 top-1/2 z-[120] -translate-x-1/2 -translate-y-1/2"
      style={{ width: `${Math.round(widthPx)}px`, maxWidth: '100%' }}
    >
      <div className="relative aspect-[1414/1000] w-full">
        <div className="pointer-events-none absolute -inset-2 sm:-inset-3">
          <span className={`${arm} left-0 top-0 border-l border-t ${color}`} />
          <span className={`${arm} right-0 top-0 border-r border-t ${color}`} />
          <span className={`${arm} bottom-0 left-0 border-b border-l ${color}`} />
          <span className={`${arm} bottom-0 right-0 border-b border-r ${color}`} />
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
    srcLightBg: '/assets/logos/kali-linux.svg',
    srcDarkBg: '/assets/logos/kali-linux.svg',
    heightLightBgClass: 'h-[8.0cqw]',
    heightDarkBgClass: 'h-[8.0cqw]',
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
    ? 'border-[#F4F1F8]/[0.14] bg-[#000000] text-[#F5F6FA]'
    : 'border-[#111318]/[0.1] bg-[linear-gradient(145deg,#F9FAFC_0%,#F2F4F8_54%,#E8ECF2_100%)] text-[#111318]';

  const statusColorClass = useDarkDoc ? 'text-[#F5F6FA]' : 'text-[#1A1E26]';
  const taglineColorClass = useDarkDoc ? 'text-[#C9CDD8]' : 'text-[#3B4250]';
  const sectionLabelColorClass = useDarkDoc ? 'text-[#E4E7EE]' : 'text-[#262B35]';

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between overflow-hidden border px-[5.5cqw] py-[5.2cqw] transition-colors duration-500 [container-type:inline-size] [font-family:var(--font-philosophy)] ${surfaceClass}`}
      role="group"
      aria-label="ENGINEERING Technical Editorial Document In Progress"
    >
      {/* Main Editorial Hero */}
      <div className="flex flex-col items-start">
        <span
          className={`whitespace-nowrap text-[3.25cqw] font-semibold uppercase leading-none tracking-[0.05em] transition-colors duration-500 ${statusColorClass}`}
        >
          CYBERSECURITY LEARNING IN PROGRESS
        </span>

        <h2 className="mt-[1.1cqw] whitespace-nowrap text-[8.6cqw] font-light leading-[0.92] tracking-[-0.042em]">
          ENGINEERING
        </h2>

        <p
          className={`mt-[2.1cqw] max-w-[54cqw] text-[2.55cqw] font-normal leading-[1.38] tracking-[-0.006em] transition-colors duration-500 [text-wrap:balance] ${taglineColorClass}`}
        >
          Building technical foundations through systems thinking and problem solving.
        </p>
      </div>

      {/* Bottom Official Logo Groups (two airy stacked rows, zero lines or repeated labels) */}
      <div className="flex flex-col gap-[3.4cqw]">
        {/* Certification Goals: 4 official target organization/certification logos */}
        <div className="min-w-0">
          <span
            className={`block whitespace-nowrap text-[2.45cqw] font-semibold uppercase leading-none tracking-[0.07em] transition-colors duration-500 ${sectionLabelColorClass}`}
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
            className={`block whitespace-nowrap text-[2.45cqw] font-semibold uppercase leading-none tracking-[0.07em] transition-colors duration-500 ${sectionLabelColorClass}`}
          >
            LEARNING ECOSYSTEM
          </span>
          <div className="mt-[1.6cqw] flex h-[10.0cqw] items-center gap-[3.0cqw]">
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
 * Zero parallax, zero wave distortion, zero chromatic aberration, zero sheen sweep.
 */
export function CertificatePlate({ item, language, theme, isActive }: CertificatePlateProps) {
  const isLight = theme === 'light';

  const shadowClass = isLight
    ? isActive
      ? 'shadow-[0_26px_68px_-26px_rgba(13,15,20,0.28)]'
      : 'shadow-[0_14px_38px_-24px_rgba(13,15,20,0.16)]'
    : isActive
      ? 'shadow-[0_34px_92px_-26px_rgba(0,0,0,0.94)]'
      : 'shadow-[0_18px_48px_-24px_rgba(0,0,0,0.88)]';

  const isEditorial = item.plateKind === 'editorial-engineering';

  return (
    <div
      className={`relative aspect-[1414/1000] w-full overflow-hidden transition-shadow duration-500 ${
        isLight ? 'bg-[#E9ECF1]' : 'bg-[#0C0E12]'
      } ${shadowClass}`}
    >
      {isEditorial ? (
        <EngineeringEditorialSurface theme={theme} />
      ) : (
        <img
          src={item.imageSrc}
          alt={getAchievementText(item.imageAlt, language)}
          width={1200}
          height={849}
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
