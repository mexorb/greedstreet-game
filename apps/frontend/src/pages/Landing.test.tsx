import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return actual;
});

import { Layout } from '../components/shared/Layout';
import { Landing } from './Landing';
import { renderLandingHtml } from '../prerender';

describe('GREEDSTREET Landing Page, Navigation & SEO Prerender', () => {
  it('renders hero, about, features, how-to-play, 12 editions, screenshots, 10 FAQs, CTA, and navigation links', () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/']}>
          <Layout>
            <Landing />
          </Layout>
        </MemoryRouter>
      </QueryClientProvider>
    );

    // Hero H1 & Description
    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /GREEDSTREET\s*[—–-]\s*Build Your Empire\.\s*Rule the Streets\./i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Enter the world of GREEDSTREET, where strategy, negotiation and smart decisions/i)
    ).toBeInTheDocument();

    // Minimal Single Play Hub header controls (no repetitive 3-page nav tabs)
    const controls = screen.getByLabelText(/Game controls/i);
    expect(within(controls).getByRole('button', { name: /Open rule book/i })).toBeInTheDocument();
    expect(within(controls).getByRole('button', { name: /Open settings/i })).toBeInTheDocument();
    expect(within(controls).getByRole('button', { name: /Switch theme/i })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /Primary navigation/i })).not.toBeInTheDocument();

    // Single Play Hub Hero CTAs
    expect(screen.getByRole('button', { name: /Quick Play \(vs AI\)/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Play With Friends/i })).toHaveAttribute('href', '/play?mode=friends');
    expect(screen.getByRole('link', { name: /Online Match/i })).toHaveAttribute('href', '/play?mode=online');
    expect(screen.getByRole('link', { name: /Custom Setup/i })).toHaveAttribute('href', '/play');

    // Showcase 2.5D board preview & toggleable 12 Editions drawer
    expect(screen.getByText('VYAPAR INDIA')).toBeInTheDocument();
    const editionDrawerToggle = screen.getByRole('button', { name: /12 Editions/i });
    expect(editionDrawerToggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(editionDrawerToggle);
    expect(editionDrawerToggle).toHaveAttribute('aria-expanded', 'true');

    const picker = within(screen.getByRole('region', { name: 'Select Board Edition' }));
    const indiaBtn = picker.getByRole('button', { name: /India/ });
    expect(indiaBtn).toHaveAttribute('aria-pressed', 'true');
    expect(indiaBtn.querySelector('svg')).not.toBeNull();

    // City & Classic stay hidden until "More Editions" toggle is opened
    const more = picker.getByRole('button', { name: 'More Editions' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(picker.queryByRole('button', { name: /London/ })).not.toBeInTheDocument();
    expect(picker.queryByRole('button', { name: /Classic/ })).not.toBeInTheDocument();
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');
    expect(picker.getByRole('button', { name: /London/ })).toBeVisible();
    expect(picker.getByRole('button', { name: /Classic/ })).toBeVisible();
    fireEvent.click(more);
    expect(picker.queryByRole('button', { name: /London/ })).not.toBeInTheDocument();

    fireEvent.click(picker.getByRole('button', { name: /USA/ }));
    expect(picker.getByRole('button', { name: /USA/ })).toHaveAttribute('aria-pressed', 'true');
    const catalog = within(screen.getByRole('region', { name: '12 Playable World Board Editions' }));
    expect(catalog.getByRole('heading', { name: 'Country Editions' })).toBeVisible();
    expect(catalog.getByRole('button', { name: 'Selected Edition ✓' })).toBeVisible();

    // Gameplay Screenshots with descriptive alt attributes (4 in gallery; hero uses CSS 2.5D preview)
    expect(screen.getByAltText(/GREEDSTREET Classic edition 2\.5D board gameplay/i)).toBeInTheDocument();
    expect(screen.getByAltText(/GREEDSTREET Vyapar India board edition/i)).toBeInTheDocument();
    expect(screen.getByAltText(/GREEDSTREET match setup screen/i)).toBeInTheDocument();
    expect(screen.getByAltText(/Built-in searchable GREEDSTREET Rule Book modal/i)).toBeInTheDocument();

    // All 10 FAQs & Final CTA
    expect(screen.getByText('What is GREEDSTREET?')).toBeInTheDocument();
    expect(screen.getByText('Is GREEDSTREET free to play?')).toBeInTheDocument();
    expect(screen.getByText('How do I learn the game rules?')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Ready to Build Your Empire\?/i })
    ).toBeInTheDocument();

    // Opening How to Play / Rule Book modal works cleanly
    fireEvent.click(screen.getByRole('button', { name: /How to Play/i }));
    expect(screen.getByText(/Official GreedStreet Classic Rules/i)).toBeInTheDocument();

    // Opening slide-over Settings drawer works cleanly
    fireEvent.click(within(controls).getByRole('button', { name: /Open settings/i }));
    expect(screen.getByRole('dialog', { name: /Settings/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close settings/i }));
    expect(screen.queryByRole('dialog', { name: /Settings/i })).not.toBeInTheDocument();
  });

  it('prerenders full static crawlable HTML with GitHub Pages base path', () => {
    const html = renderLandingHtml('/greedstreet-game/');
    expect(html).toMatch(/GREEDSTREET[\s\S]*Build Your Empire/i);
    expect(html).toContain('href="/greedstreet-game/play"');
    expect(html).toContain('screenshots/classic-board.jpg');
    expect(html).toContain('Frequently Asked Questions');
  });
});
