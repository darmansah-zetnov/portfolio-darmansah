/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { SoundProvider } from './context/SoundContext';
import { ThemeProvider } from './context/ThemeContext';
import { GlobalTransitionProvider } from './context/GlobalTransitionContext';
import { InteractiveSoundscape } from './components/audio/InteractiveSoundscape';
import { SiteLayout } from './components/layout/SiteLayout';
import { HomePage } from './pages/HomePage';
import { LeadershipPage } from './pages/LeadershipPage';
import { InnovationPage } from './pages/InnovationPage';
import { SpecialistPage } from './pages/SpecialistPage';
import { PhilosophyPage } from './pages/PhilosophyPage';

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <LanguageProvider>
          <SoundProvider>
            <GlobalTransitionProvider>
              <InteractiveSoundscape />
              <SiteLayout>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/leadership" element={<LeadershipPage />} />
                  <Route path="/engineering" element={<SpecialistPage routePath="/engineering" />} />
                  <Route path="/innovation" element={<InnovationPage />} />
                  <Route path="/philosophy" element={<PhilosophyPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </SiteLayout>
            </GlobalTransitionProvider>
          </SoundProvider>
        </LanguageProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
