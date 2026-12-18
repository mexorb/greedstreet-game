import { describe, it, expect, vi, beforeEach } from 'vitest';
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
  // The selected edition is persisted in localStorage, so reset it to keep tests independent.
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // storage unavailable in this environment
    }
  });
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
      screen.getByRole('heading', { level: 1, name: /Build Your Empire\. Rule the Streets\./i })
    ).toBeInTheDocument();
    expect(screen.getByText(/GREEDSTREET is a free property-trading board game/i)).toBeInTheDocument();

    // Primary navigation: Home, How to Play, Explore menu, Settings, and a single Set Up a Match action
    const primaryNav = screen.getByRole('navigation', { name: /Primary navigation/i });
    expect(within(primaryNav).getByRole('link', { name: /^Home$/i })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: /^How to Play$/i })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: /^Settings$/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /PLAY NOW|New Game/i })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('banner')).getAllByRole('link', { name: /^Set Up a Match$/i })
    ).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Skip to main content/i })).toHaveAttribute('href', '#main-content');

    // Explore menu groups About, Features, Screenshots and FAQ
    const explore = within(primaryNav).getByRole('button', { name: /Explore/i });
    expect(explore).toHaveAttribute('aria-expanded', 'false');
    expect(within(primaryNav).queryByRole('link', { name: 'About' })).not.toBeInTheDocument();
    fireEvent.click(explore);
    expect(explore).toHaveAttribute('aria-expanded', 'true');
    for (const label of ['About', 'Features', 'Screenshots', 'FAQ']) {
      expect(within(primaryNav).getByRole('link', { name: label })).toBeInTheDocument();
    }
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(explore).toHaveAttribute('aria-expanded', 'false');
    expect(explore).toHaveFocus();

    // Hero actions: Set Up a Match opens setup, Play vs AI starts a local game
    expect(screen.getByRole('link', { name: /^Set Up a Match$/i, description: /pick players/i })).toHaveAttribute(
      'href',
      '/play'
    );
    expect(screen.getByRole('button', { name: /^Play vs AI$/i, description: /three AI opponents/i })).toBeInTheDocument();

    const picker = within(screen.getByRole('region', { name: 'Select Board Edition' }));
    const indiaBtn = picker.getByRole('button', { name: /India/ });
    expect(indiaBtn).toHaveAttribute('aria-pressed', 'true');
    expect(indiaBtn.querySelector('svg')).not.toBeNull();
    // The quick-start card keeps its own start action after the AI Difficulty control.
    expect(screen.queryByRole('button', { name: /Quick Match vs AI/i })).not.toBeInTheDocument();
    const startAi = screen.getByRole('button', { name: /^Start AI Game$/i });
    const difficulty = screen.getByText('AI Difficulty');
    expect(
      difficulty.compareDocumentPosition(startAi) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Play vs AI$/i })).toHaveLength(2); // hero + final CTA

    // Difficulty selection exposes pressed state
    const quickStart = within(screen.getByRole('region', { name: /India/i }));
    expect(quickStart.getByRole('button', { name: /^medium$/i })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(quickStart.getByRole('button', { name: /^hard$/i }));
    expect(quickStart.getByRole('button', { name: /^hard$/i })).toHaveAttribute('aria-pressed', 'true');
    expect(quickStart.getByRole('button', { name: /^medium$/i })).toHaveAttribute('aria-pressed', 'false');

    // City & Classic stay hidden until the inline "More Editions →" toggle is opened.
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

    // Board preview follows the selected edition and falls back cleanly when no asset exists
    expect(screen.getByTestId('edition-preview')).toHaveAttribute('data-edition', 'usa');
    expect(screen.getByRole('img', { name: /USA edition board \(preview image not available\)/i })).toBeInTheDocument();
    fireEvent.click(picker.getByRole('button', { name: /India/ }));
    expect(screen.getByAltText(/India edition board preview/i).getAttribute('src')).toContain('screenshots/india-edition.jpg');
    fireEvent.click(more);
    fireEvent.click(picker.getByRole('button', { name: /Classic/ }));
    expect(screen.getByAltText(/Classic edition board preview/i).getAttribute('src')).toContain('screenshots/classic-board.jpg');

    // Gameplay Screenshots with descriptive alt attributes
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
    fireEvent.click(screen.getByRole('button', { name: /New here\? How to Play/i }));
    expect(screen.getByText(/Official GreedStreet Classic Rules/i)).toBeInTheDocument();

    // Moving colored pill highlight across Home, How to Play and Explore sections
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const homeLink = within(primaryNav).getByRole('link', { name: /^Home$/i });
    expect(homeLink.className).toContain('gs-nav-pill-active');

    const howLink = within(primaryNav).getByRole('link', { name: /^How to Play$/i });
    fireEvent.click(howLink);
    expect(howLink.className).toContain('gs-nav-pill-active');
    expect(homeLink.className).not.toContain('gs-nav-pill-active');

    fireEvent.click(explore);
    fireEvent.click(within(primaryNav).getByRole('link', { name: 'FAQ' }));
    expect(explore.className).toContain('gs-nav-pill-active');
    expect(within(primaryNav).queryByRole('link', { name: 'FAQ' })).not.toBeInTheDocument();

    fireEvent.click(homeLink);
    expect(homeLink.className).toContain('gs-nav-pill-active');
  });

  it('selects each of the 12 editions and updates the board preview', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/']}>
          <Layout>
            <Landing />
          </Layout>
        </MemoryRouter>
      </QueryClientProvider>
    );
    const picker = within(screen.getByRole('region', { name: 'Select Board Edition' }));
    fireEvent.click(picker.getByRole('button', { name: 'More Editions' }));
    const labels = ['India', 'USA', 'United Kingdom', 'Japan', 'UAE', 'France', 'London', 'Tokyo', 'New York', 'Dubai', 'Paris', 'Classic'];
    for (const label of labels) {
      fireEvent.click(picker.getByRole('button', { name: new RegExp(`^${label}`) }));
      expect(picker.getByRole('button', { name: new RegExp(`^${label}`) })).toHaveAttribute('aria-pressed', 'true');
      expect(picker.getAllByRole('button', { pressed: true })).toHaveLength(1);
      const preview = within(screen.getByTestId('edition-preview'));
      const hasAsset = label === 'India' || label === 'Classic';
      expect(preview.queryByRole('img', { name: new RegExp(`^${label} edition board`) })).toBeInTheDocument();
      expect(!!screen.getByTestId('edition-preview').querySelector('img')).toBe(hasAsset);
    }
  });

  it('opens and closes the mobile navigation menu without duplicate actions', () => {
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
    const toggle = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    const mobileNav = screen.getByRole('navigation', { name: /Mobile navigation/i });
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute('aria-expanded', 'true');
    for (const label of ['Home', 'How to Play', 'Settings', 'About', 'Features', 'Screenshots', 'FAQ']) {
      expect(within(mobileNav).getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(within(mobileNav).getAllByRole('link', { name: /Set Up a Match/i })).toHaveLength(1);
    expect(within(mobileNav).queryByRole('link', { name: /PLAY NOW|New Game/i })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
  });

  it('prerenders full static crawlable HTML with GitHub Pages base path', () => {
    const html = renderLandingHtml('/greedstreet-game/');
    expect(html).toContain('Build Your Empire.');
    expect(html).toContain('href="/greedstreet-game/play"');
    expect(html).toContain('screenshots/classic-board.jpg');
    expect(html).toContain('Frequently Asked Questions');
  });
});
