import React, { Component, Suspense, lazy, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Layout } from './components/shared/Layout';
import { Landing as LandingPage } from './pages/Landing';
import { useAuth } from './hooks/useAuth';

const PlayPage = lazy(() => import('./pages/Play').then((m) => ({ default: m.Play })));
const GamePage = lazy(() => import('./pages/Game').then((m) => ({ default: m.Game })));
const SettingsPage = lazy(() =>
  import('./pages/Settings').then((m) => ({ default: m.Settings }))
);

function RouteLoadingFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center p-6">
      <div className="px-5 py-3 rounded-2xl bg-slate-900/80 border border-amber-300/30 text-amber-200 font-['Fredoka',sans-serif] text-sm font-bold shadow-lg">
        Loading GREEDSTREET...
      </div>
    </div>
  );
}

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
      {children}
    </RouteErrorBoundary>
  );
};

export default function App() {
  const { initializeAuth } = useAuth();
  const location = useLocation();
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [isUpdatingSw, setIsUpdatingSw] = useState(false);
  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    const onSwUpdate = (ev: Event) => {
      const worker = (ev as CustomEvent<ServiceWorker>).detail;
      if (worker) setWaitingWorker(worker);
    };
    window.addEventListener('greedstreet-sw-update', onSwUpdate);
    return () => window.removeEventListener('greedstreet-sw-update', onSwUpdate);
  }, []);

  const handleApplySwUpdate = () => {
    if (isUpdatingSw) return;
    setIsUpdatingSw(true);
    try {
      waitingWorker?.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      // Fall through to cache-bust reload below
    }
    const w = window as unknown as { __gsSwReloading?: boolean };
    window.setTimeout(() => {
      if (w.__gsSwReloading) return;
      w.__gsSwReloading = true;
      const clearShell =
        typeof caches !== 'undefined'
          ? caches
              .keys()
              .then((keys) =>
                Promise.all(
                  keys
                    .filter((k) => k.startsWith('greedstreet-shell-'))
                    .map((k) => caches.delete(k))
                )
              )
              .catch(() => undefined)
          : Promise.resolve();
      void clearShell.finally(() => {
        window.location.reload();
      });
    }, 1200);
  };

  return (
    <RouteErrorBoundary resetKey={location.pathname}>
      {waitingWorker && (
        <div className="fixed bottom-4 right-4 z-[90] flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-950/95 border border-emerald-400/70 text-xs text-white shadow-2xl">
          <span className="font-bold text-emerald-200">New GREEDSTREET update ready</span>
          <button
            type="button"
            disabled={isUpdatingSw}
            onClick={handleApplySwUpdate}
            className="px-3 py-1 rounded-full bg-emerald-400 disabled:opacity-60 text-slate-950 font-black"
          >
            {isUpdatingSw ? 'Updating...' : 'Update & Reload'}
          </button>
          <button
            type="button"
            onClick={() => setWaitingWorker(null)}
            aria-label="Dismiss update banner"
            className="text-slate-300 hover:text-white font-bold"
          >
            ✕
          </button>
        </div>
      )}
      <Layout>
        <Suspense fallback={<RouteLoadingFallback />}>
          <Routes>
            <Route path="/" element={<PageWrapper><LandingPage /></PageWrapper>} />
            <Route path="/play" element={<PageWrapper><PlayPage /></PageWrapper>} />
            <Route path="/game/:gameId" element={<PageWrapper><GamePage /></PageWrapper>} />
            <Route path="/settings" element={<PageWrapper><SettingsPage /></PageWrapper>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
    </RouteErrorBoundary>
  );
}
