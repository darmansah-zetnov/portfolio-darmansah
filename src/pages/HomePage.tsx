import { useCallback, useMemo, useState } from 'react';
import { ACHIEVEMENT_ITEMS } from '../data/achievements';
import { useTheme } from '../context/ThemeContext';
import { ArchivePreloader } from '../components/home/ArchivePreloader';
import { CertificateGallery } from '../components/home/CertificateGallery';

export function HomePage() {
  const { theme } = useTheme();
  const [ready, setReady] = useState(false);

  const preloadAssets = useMemo(
    () =>
      ACHIEVEMENT_ITEMS.map((item) => item.imageSrc).filter(
        (src): src is string => typeof src === 'string' && src.length > 0
      ),
    []
  );

  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  return (
    <div
      data-home-theme={theme}
      className={`philosophy-type min-h-screen w-full overflow-x-clip transition-colors duration-[620ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        theme === 'light' ? 'bg-[#F2F4F7] text-[#0D0F14]' : 'bg-[#000000] text-[#F4F1F8]'
      }`}
    >
      <ArchivePreloader assetUrls={preloadAssets} onReady={handleReady} />
      <CertificateGallery ready={ready} />
    </div>
  );
}
