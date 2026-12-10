import React, { Component, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { LoadingOverlay } from '@monopoly/ui-components';
import { Layout } from './components/shared/Layout';

// Lazy load pages for code splitting
const LandingPage = lazy(() => import('./pages/Landing').then((m) => ({ default: m.Landing })));
const PlayPage = lazy(() => import('./pages/Play').then((m) => ({ default: m.Play })));
const GamePage = lazy(() => import('./pages/Game').then((m) => ({ default: m.Game })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));

class RouteErrorBoundary extends Component<
  { children: React.ReactNode; resetKey?: string },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; resetKey?: string }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-3xl bg-[#1b223d] border-2 border-rose-400/60 p-6 text-center space-y-3 text-white shadow-2xl">
            <h2 className="font-['Lilita_One',sans-serif] text-2xl text-amber-300">
              Something went wrong
            </h2>
            <p className="text-xs text-slate-300">{this.state.message}</p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, message: '' })}
                className="px-4 py-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-['Fredoka',sans-serif] text-sm font-bold"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-5 py-2 rounded-full bg-emerald-400 text-slate-950 font-['Fredoka',sans-serif] text-sm font-bold"
              >
                Reload Page
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const PageWrapper = ({ children }: { children: React.ReactNode }) => {
  const location = useLocation();
  return (
    <RouteErrorBoundary resetKey={location.pathname + location.search}>
      <Suspense fallback={<LoadingOverlay isLoading message="Loading..." size="lg" />}>
        {children}
      </Suspense>
    </RouteErrorBoundary>
  );
};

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
