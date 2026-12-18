import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return actual;
});

import { Layout } from '../components/shared/Layout';
import { Landing } from './Landing';
import { renderLandingHtml } from '../prerender';
import { useGameStore } from '../store/gameStore';

function renderHome(initialPath = '/') {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route
            path="/"
            element={
              <Layout>
                <Landing />
              </Layout>
            }
          />
          <Route path="/game/:id" element={<div>Game Page</div>} />
          <Route path="/play" element={<div>Match Setup Page</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

const ALL_EDITIONS = [
  'India', 'USA', 'United Kingdom', 'Japan', 'UAE', 'France',
  'London', 'Tokyo', 'New York', 'Dubai', 'Paris', 'Classic',
];

describe('GREEDSTREET Home page restructure, navigation & SEO prerender', () => {
  // The selected edition is persisted in localStorage, so reset it to keep tests independent.
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // storage unavailable in this environment
    }
  });

  it('leads with the hero and a "How would you like to play?" choice, then the simplified section order', () => {
    renderHome();

    expect(
      screen.getByRole('heading', { level: 1, name: /Build Your Empire\. Rule the Streets\./i })
    ).toBeInTheDocument();
    expect(
      screen.getByText('A free property-trading strategy game. Play against AI or challenge friends online.')
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'How would you like to play?' })).toBeInTheDocument();

    const online = within(screen.getByRole('region', { name: 'Play Online / With Friends' }));
    expect(online.getByRole('link', { name: 'Set Up a Match' })).toHaveAttribute('href', '/play');
    const ai = within(screen.getByRole('region', { name: 'Play Against AI' }));
    expect(ai.getByText(/Not online matchmaking/i)).toBeInTheDocument();
    expect(ai.getByRole('button', { name: 'Start Game' })).toBeInTheDocument();
    expect(ai.getByRole('button', { name: /Customize/ })).toHaveAttribute('aria-expanded', 'false');

    // Lower sections: How to Play, Features, About, FAQ, final CTA — no screenshots/editions catalog
    const ids = ['how-to-play', 'features', 'about', 'faq'].map((id) => document.getElementById(id));
    ids.forEach((el) => expect(el).not.toBeNull());
    for (let i = 1; i < ids.length; i++) {
      expect(ids[i - 1]!.compareDocumentPosition(ids[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(document.getElementById('screenshots')).toBeNull();
    expect(document.getElementById('editions')).toBeNull();
    expect(screen.queryByRole('heading', { name: /Gameplay Screenshots/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Quick Match vs AI')).not.toBeInTheDocument();
    expect(screen.getByText('What is GREEDSTREET?')).toBeInTheDocument();
    expect(screen.getByText('How do I learn the game rules?')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Ready to Build Your Empire\?/i })).toBeInTheDocument();
  });

  it('has no broken in-page links after removing the screenshots section', () => {
    renderHome();
    const hashLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('a[href*="#"]'));
    expect(hashLinks.length).toBeGreaterThan(0);
    for (const link of hashLinks) {
      const id = link.getAttribute('href')!.split('#')[1];
      expect(document.getElementById(id), `target for ${link.getAttribute('href')}`).not.toBeNull();
    }
    fireEvent.click(screen.getByRole('button', { name: /Explore/ }));
    expect(screen.queryByRole('link', { name: 'Screenshots' })).not.toBeInTheDocument();
  });

  it('desktop navigation: Home, How to Play, Explore, Settings and one Set Up a Match action', () => {
    renderHome();
    const primaryNav = screen.getByRole('navigation', { name: /Primary navigation/i });
    for (const name of [/^Home$/, /^How to Play$/, /^Settings$/]) {
      expect(within(primaryNav).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('link', { name: /PLAY NOW|New Game/i })).not.toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getAllByRole('link', { name: 'Set Up a Match' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Skip to main content/i })).toHaveAttribute('href', '#main-content');

    const explore = within(primaryNav).getByRole('button', { name: /Explore/i });
    expect(explore).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(explore);
    expect(explore).toHaveAttribute('aria-expanded', 'true');
    for (const label of ['Features', 'About', 'FAQ']) {
      expect(within(primaryNav).getByRole('link', { name: label })).toBeInTheDocument();
    }
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(explore).toHaveAttribute('aria-expanded', 'false');
    expect(explore).toHaveFocus();

    // Active highlight follows Home -> How to Play -> Explore section -> Home
    Element.prototype.scrollIntoView = vi.fn();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const homeLink = within(primaryNav).getByRole('link', { name: /^Home$/ });
    expect(homeLink.className).toContain('gs-nav-pill-active');
    const howLink = within(primaryNav).getByRole('link', { name: /^How to Play$/ });
    fireEvent.click(howLink);
    expect(howLink.className).toContain('gs-nav-pill-active');
    fireEvent.click(explore);
    fireEvent.click(within(primaryNav).getByRole('link', { name: 'FAQ' }));
    expect(explore.className).toContain('gs-nav-pill-active');
    fireEvent.click(homeLink);
    expect(homeLink.className).toContain('gs-nav-pill-active');
  });

  it('opens and closes the mobile navigation menu without duplicate actions', () => {
    renderHome();
    const toggle = screen.getByRole('button', { name: 'Open navigation menu' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
    fireEvent.click(toggle);
    const mobileNav = screen.getByRole('navigation', { name: /Mobile navigation/i });
    expect(screen.getByRole('button', { name: 'Close navigation menu' })).toHaveAttribute('aria-expanded', 'true');
    for (const label of ['Home', 'How to Play', 'Settings', 'Features', 'About', 'FAQ']) {
      expect(within(mobileNav).getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(within(mobileNav).queryByRole('link', { name: 'Screenshots' })).not.toBeInTheDocument();
    expect(within(mobileNav).getAllByRole('link', { name: /Set Up a Match/i })).toHaveLength(1);
    expect(within(mobileNav).queryByRole('link', { name: /PLAY NOW|New Game/i })).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('navigation', { name: /Mobile navigation/i })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
  });

  it('shows Resume Game in navigation when a saved game is active', () => {
    useGameStore.setState({ currentGameId: 'saved-1' });
    try {
      renderHome();
      const primaryNav = screen.getByRole('navigation', { name: /Primary navigation/i });
      expect(within(primaryNav).getByRole('link', { name: /Resume Game/i })).toHaveAttribute('href', '/game/saved-1');
    } finally {
      useGameStore.setState({ currentGameId: null });
    }
  });

  it('Set Up a Match opens the existing /play route', () => {
    renderHome();
    fireEvent.click(
      within(screen.getByRole('region', { name: 'Play Online / With Friends' })).getByRole('link', { name: 'Set Up a Match' })
    );
    expect(screen.getByText('Match Setup Page')).toBeInTheDocument();
  });

  it('AI customization expands/collapses and exposes name, difficulty and all 12 editions', () => {
    renderHome();
    const ai = within(screen.getByRole('region', { name: 'Play Against AI' }));
    const customize = ai.getByRole('button', { name: /Customize/ });
    expect(ai.queryByLabelText('Guest Display Name')).not.toBeInTheDocument();
    expect(ai.queryByRole('group', { name: /AI Difficulty/ })).not.toBeInTheDocument();

    fireEvent.click(customize);
    expect(customize).toHaveAttribute('aria-expanded', 'true');
    expect(ai.getByLabelText('Guest Display Name')).toBeInTheDocument();
    expect(ai.getByRole('group', { name: /AI Difficulty/ })).toBeInTheDocument();

    const picker = within(screen.getByRole('region', { name: 'Select Board Edition' }));
    expect(picker.getByRole('button', { name: /India/ })).toHaveAttribute('aria-pressed', 'true');
    const more = picker.getByRole('button', { name: 'More Editions' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(picker.queryByRole('button', { name: /London/ })).not.toBeInTheDocument();
    fireEvent.click(more);
    expect(more).toHaveAttribute('aria-expanded', 'true');

    for (const label of ALL_EDITIONS) {
      fireEvent.click(picker.getByRole('button', { name: new RegExp(`^${label}`) }));
      expect(picker.getByRole('button', { name: new RegExp(`^${label}`) })).toHaveAttribute('aria-pressed', 'true');
      expect(picker.getAllByRole('button', { pressed: true })).toHaveLength(1);
      // The summary shown before starting always reflects the chosen edition.
      expect(within(ai.getByText('Edition').parentElement!).getByText(label)).toBeInTheDocument();
      const preview = screen.getByTestId('edition-preview');
      expect(preview.querySelector('img') !== null).toBe(label === 'India' || label === 'Classic');
      expect(within(preview).getByRole('img', { name: new RegExp(`^${label} edition board`) })).toBeInTheDocument();
    }

    fireEvent.click(customize);
    expect(customize).toHaveAttribute('aria-expanded', 'false');
    expect(ai.queryByLabelText('Guest Display Name')).not.toBeInTheDocument();
    // Selection persists after collapsing
    expect(within(ai.getByText('Edition').parentElement!).getByText('Classic')).toBeInTheDocument();
  });

  it('Start Game starts a local AI game with the selected difficulty, edition and name', async () => {
    const startLocalGame = vi.fn().mockResolvedValue('game-123');
    const original = useGameStore.getState().startLocalGame;
    useGameStore.setState({ startLocalGame });
    try {
      renderHome();
      const ai = within(screen.getByRole('region', { name: 'Play Against AI' }));
      fireEvent.click(ai.getByRole('button', { name: /Customize/ }));
      fireEvent.change(ai.getByLabelText('Guest Display Name'), { target: { value: 'Tester' } });
      fireEvent.click(ai.getByRole('button', { name: /^hard$/i }));
      fireEvent.click(ai.getByRole('button', { name: 'More Editions' }));
      fireEvent.click(ai.getByRole('button', { name: /^Tokyo/ }));
      expect(within(ai.getByText('Difficulty').parentElement!).getByText('hard')).toBeInTheDocument();

      fireEvent.click(ai.getByRole('button', { name: 'Start Game' }));
      await waitFor(() => expect(screen.getByText('Game Page')).toBeInTheDocument());

      expect(startLocalGame).toHaveBeenCalledTimes(1);
      const [players, rules] = startLocalGame.mock.calls[0];
      expect(players).toHaveLength(4);
      expect(players[0]).toMatchObject({ name: 'Tester', isAI: false });
      expect(players.slice(1).every((p: { isAI: boolean; aiDifficulty: string }) => p.isAI && p.aiDifficulty === 'hard')).toBe(true);
      expect(rules).toEqual({ boardEdition: 'tokyo' });
    } finally {
      useGameStore.setState({ startLocalGame: original });
    }
  });

  it('keeps the Rule Book reachable from the Home page', () => {
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /New here\? How to Play/i }));
    expect(screen.getByText(/Official GreedStreet Classic Rules/i)).toBeInTheDocument();
  });

  it('prerenders full static crawlable HTML with GitHub Pages base path', () => {
    const html = renderLandingHtml('/greedstreet-game/');
    expect(html).toContain('Build Your Empire.');
    expect(html).toContain('How would you like to play?');
    expect(html).toContain('href="/greedstreet-game/play"');
    expect(html).toContain('Frequently Asked Questions');
    expect(html).not.toContain('Gameplay Screenshots');
  });
});
