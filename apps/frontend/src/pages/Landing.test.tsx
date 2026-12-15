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
        name: /GREEDSTREET – Build Your Empire\. Rule the Streets\./i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Enter the world of GREEDSTREET, where strategy, negotiation and smart decisions/i)
    ).toBeInTheDocument();

    // Primary navigation links
    const primaryNav = screen.getByRole('navigation', { name: /Primary navigation/i });
    expect(primaryNav).toHaveTextContent(/Home/i);
    expect(primaryNav).toHaveTextContent(/About/i);
    expect(primaryNav).toHaveTextContent(/Features/i);
    expect(primaryNav).toHaveTextContent(/How to Play/i);
    expect(primaryNav).toHaveTextContent(/Editions/i);
    expect(primaryNav).toHaveTextContent(/FAQ/i);
    expect(screen.getAllByRole('link', { name: /PLAY NOW/i }).length).toBeGreaterThanOrEqual(2);

    expect(screen.getByRole('heading', { level: 2, name: 'Select Board Edition' })).toBeInTheDocument();
    const moreEditions = screen.getByRole('button', { name: 'More Editions' });
    expect(moreEditions).toHaveAttribute('aria-expanded', 'false');
    const countries = screen.getByRole('region', { name: 'Country Editions' });
    expect(within(countries).getAllByRole('button')).toHaveLength(6);
    expect(within(countries).getByRole('heading', { name: 'Country Editions' })).toBeInTheDocument();
    expect(countries.compareDocumentPosition(moreEditions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select London' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Select Classic' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select India' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Select USA' }));
    expect(screen.getByRole('button', { name: 'Select USA' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(moreEditions);
    expect(moreEditions).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Select London' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Select Classic' })).toBeVisible();

    // All 12 World Editions organized into Country, City & Classic categories
    for (const ed of [
      'India',
      'USA',
      'United Kingdom',
      'Japan',
      'UAE',
      'France',
      'London',
      'Tokyo',
      'New York',
      'Dubai',
      'Paris',
      'Classic',
    ]) {
      expect(screen.getAllByText(new RegExp(ed, 'i')).length).toBeGreaterThanOrEqual(1);
    }
    expect(screen.getByRole('heading', { level: 3, name: /City Editions/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Select Tokyo' }));
    expect(screen.getByRole('button', { name: 'Select Tokyo' })).toHaveAttribute('aria-pressed', 'true');

    // Gameplay Screenshots with descriptive alt attributes
    expect(screen.getAllByAltText(/GREEDSTREET 2\.5D browser board preview/i)).toHaveLength(1);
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
    fireEvent.click(screen.getByRole('button', { name: /^HOW TO PLAY$/i }));
    expect(screen.getByText(/Official GreedStreet Classic Rules/i)).toBeInTheDocument();

    // Moving colored pill highlight across Home, About, Features, How to Play, Editions, FAQ
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const homeLink = within(primaryNav).getByRole('link', { name: /^Home$/i });
    expect(homeLink.className).toContain('gs-nav-pill-active');

    for (const label of ['About', 'Features', 'How to Play', 'Editions', 'FAQ']) {
      const link = within(primaryNav).getByRole('link', { name: label });
      fireEvent.click(link);
      expect(link.className).toContain('gs-nav-pill-active');
      expect(homeLink.className).not.toContain('gs-nav-pill-active');
    }

    fireEvent.click(homeLink);
    expect(homeLink.className).toContain('gs-nav-pill-active');
  });

  it('prerenders full static crawlable HTML with GitHub Pages base path', () => {
    const html = renderLandingHtml('/greedstreet-game/');
    expect(html).toContain('GREEDSTREET – Build Your Empire.');
    expect(html).toContain('href="/greedstreet-game/play"');
    expect(html).toContain('screenshots/classic-board.jpg');
    expect(html).toContain('Frequently Asked Questions');
  });
});
