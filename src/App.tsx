/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './context/LanguageContext';
import { SiteLayout } from './components/layout/SiteLayout';
import { PlaceholderPage } from './pages/PlaceholderPage';
import { PhilosophyPage } from './pages/PhilosophyPage';

export default function App() {
  return (
    <BrowserRouter>
      <LanguageProvider>
        <SiteLayout>
          <Routes>
            <Route path="/" element={<PlaceholderPage routePath="/" />} />
            <Route path="/leadership" element={<PlaceholderPage routePath="/leadership" />} />
            <Route path="/engineering" element={<PlaceholderPage routePath="/engineering" />} />
            <Route path="/innovation" element={<PlaceholderPage routePath="/innovation" />} />
            <Route path="/philosophy" element={<PhilosophyPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SiteLayout>
      </LanguageProvider>
    </BrowserRouter>
  );
}
