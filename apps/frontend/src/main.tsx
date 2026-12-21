import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from '@greedstreet/ui-components';
import App from './App';
import './styles/globals.css';

// Sync persisted Reduce Motion preference onto <html> so CSS respects the in-game toggle
try {
  if (typeof document !== 'undefined' && typeof localStorage !== 'undefined') {
    document.documentElement.dataset.reduceMotion =
      localStorage.getItem('greedstreet_reduce_motion') === 'true' ? 'true' : 'false';
  }
} catch {
  // ignore storage errors
}

// Optional non-blocking Google Analytics 4 loader (active only when VITE_GA4_MEASUREMENT_ID is set)
const gaMeasurementId = (
  import.meta as { env?: Record<string, string | undefined> }
).env?.VITE_GA4_MEASUREMENT_ID?.trim();
if (gaMeasurementId && typeof document !== 'undefined') {
  const gaScript = document.createElement('script');
  gaScript.async = true;
  gaScript.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaMeasurementId)}`;
  document.head.appendChild(gaScript);
  const w = window as unknown as { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void };
  w.dataLayer = w.dataLayer || [];
  w.gtag = function gtag(...args: unknown[]) {
    w.dataLayer?.push(args);
  };
  w.gtag('js', new Date());
  w.gtag('config', gaMeasurementId, { anonymize_ip: true });
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <App />
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);

if (import.meta.env.PROD && typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker
      .register(swUrl, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })
      .then((reg) => {
        const notifyUpdate = (worker: ServiceWorker | null) => {
          if (worker && navigator.serviceWorker.controller) {
            window.dispatchEvent(new CustomEvent('greedstreet-sw-update', { detail: worker }));
          }
        };
        if (reg.waiting) {
          notifyUpdate(reg.waiting);
        }
        reg.addEventListener('updatefound', () => {
          const installing = reg.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed') {
              notifyUpdate(installing);
            }
          });
        });
        let lastCheck = Date.now();
        const checkUpdate = () => {
          if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 60_000) return;
          lastCheck = Date.now();
          reg.update().catch(() => undefined);
        };
        window.addEventListener('focus', checkUpdate);
        document.addEventListener('visibilitychange', checkUpdate);
      })
      .catch(() => undefined);

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      const w = window as unknown as { __gsSwReloading?: boolean };
      if (!w.__gsSwReloading) {
        w.__gsSwReloading = true;
        window.location.reload();
      }
    });
  });
}