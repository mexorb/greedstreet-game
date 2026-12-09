import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { LoadingOverlay } from '@monopoly/ui-components';
import { Layout } from './components/shared/Layout';

// Lazy load pages for code splitting
const LandingPage = lazy(() => import('./pages/Landing').then((m) => ({ default: m.Landing })));
const PlayPage = lazy(() => import('./pages/Play').then((m) => ({ default: m.Play })));
const GamePage = lazy(() => import('./pages/Game').then((m) => ({ default: m.Game })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));

const PageWrapper = ({ children }: { children: React.ReactNode }) => (
  <Suspense fallback={<LoadingOverlay isLoading message="Loading..." size="lg" />}>
    {children}
  </Suspense>
);

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<PageWrapper><LandingPage /></PageWrapper>} />
        <Route path="/play" element={<PageWrapper><PlayPage /></PageWrapper>} />
        <Route path="/game/:gameId" element={<PageWrapper><GamePage /></PageWrapper>} />
        <Route path="/settings" element={<PageWrapper><SettingsPage /></PageWrapper>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  );
}
