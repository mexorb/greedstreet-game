import React from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Layout } from './components/shared/Layout';
import { Landing } from './pages/Landing';

export function renderLandingHtml(basePath: string): string {
  const queryClient = new QueryClient();
  const normalizedBase = basePath === '/' ? '' : basePath.replace(/\/$/, '');
  const location = normalizedBase ? `${normalizedBase}/` : '/';

  return renderToString(
    <React.StrictMode>
      <QueryClientProvider client={queryClient}>
        <StaticRouter basename={normalizedBase || undefined} location={location}>
          <Layout>
            <Landing />
          </Layout>
        </StaticRouter>
      </QueryClientProvider>
    </React.StrictMode>
  );
}
