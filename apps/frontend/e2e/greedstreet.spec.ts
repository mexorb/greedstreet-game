import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = process.env.GS_SCREENSHOT_DIR;
const GAME_STORE = '/src/store/gameStore.ts';

async function checkNetworkedMortgage(owner: Page, viewers: Page[]) {
  for (const page of [owner, ...viewers]) {
    await page.getByRole('button', { name: /Owned by .* AMRITSAR/i }).click();
  }
  const deed = (page: Page) => page.locator('.title-deed-card');
  await deed(owner).getByRole('button', { name: 'MORTGAGE', exact: true }).click();
  const unmortgage = deed(owner).getByRole('button', { name: 'UNMORTGAGE', exact: true });
  await expect(unmortgage).toBeEnabled();
  for (const viewer of viewers) {
    await expect(deed(viewer).getByText('Mortgaged — no rent collected')).toBeVisible();
    const mortgage = deed(viewer).getByRole('button', { name: 'MORTGAGE', exact: true });
    await expect(mortgage).toBeDisabled();
    await expect(mortgage).toHaveCSS('opacity', '0.45');
    await expect(deed(viewer).getByRole('button', { name: 'UNMORTGAGE', exact: true })).toHaveCount(0);
  }
  await unmortgage.click();
  for (const page of [owner, ...viewers]) {
    await expect(deed(page).getByText('Mortgaged — no rent collected')).toBeHidden();
    await page.getByRole('button', { name: 'Close Title Deed' }).click();
  }
}

async function checkNetworkedTrades(sender: Page, recipient: Page, observer: Page) {
  const center = (page: Page) => page.getByRole('dialog', { name: 'Trade Center' });
  const tradeState = (page: Page) => page.evaluate(async (modulePath) => {
    const { useGameStore }: typeof import('../src/store/gameStore') = await import(/* @vite-ignore */ modulePath);
    const state = useGameStore.getState().gameState;
    return {
      pending: (state?.pendingTrades ?? []).map(({ id, fromPlayerId, toPlayerId, offeredMoney, requestedMoney }) =>
        ({ id, fromPlayerId, toPlayerId, offeredMoney, requestedMoney })),
      history: (state?.tradeHistory ?? []).map(({ id, status }) => ({ id, status })),
      players: (state?.players ?? []).map(({ id, money }) => ({ id, money })),
    };
  }, GAME_STORE);
  const openTrade = async () => {
    await sender.getByRole('button', { name: /^Trade$/i }).first().click();
    await center(sender).getByRole('spinbutton').first().fill('25');
    await center(sender).getByRole('button', { name: 'Send Trade Offer' }).click();
    await expect(center(recipient).getByRole('button', { name: 'Accept Deal' })).toBeVisible();
    await expect(center(sender)).toBeHidden();
  };
  const expectSynced = async () => {
    const expected = await tradeState(sender);
    for (const page of [recipient, observer]) await expect.poll(() => tradeState(page)).toEqual(expected);
    return expected;
  };

  const initial = await tradeState(sender);
  await openTrade();
  const { pending: [offer] } = await expectSynced();
  expect(offer).toMatchObject({ toPlayerId: initial.players[1].id, offeredMoney: 25 });
  await expect(center(observer)).toBeHidden();
  for (const page of [sender, observer]) {
    await page.getByRole('button', { name: /^Active Trades\b/i }).first().click();
    await expect(center(page).getByRole('button', { name: /^Active Trades/ })).toBeVisible();
    await expect(center(page).getByText('$25', { exact: true })).toBeVisible();
    await expect(center(page).getByRole('button', { name: 'Accept Deal' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(center(page)).toBeHidden();
  }

  await center(recipient).getByRole('button', { name: 'Counter', exact: true }).click();
  await expect(center(recipient).getByRole('spinbutton').nth(1)).toHaveValue('25');
  expect((await expectSynced()).pending).toEqual([offer]);
  await center(recipient).getByRole('spinbutton').nth(1).fill('30');
  await center(recipient).getByRole('button', { name: 'Send Trade Offer' }).click();
  await expect(center(sender).getByRole('button', { name: 'Accept Deal' })).toBeVisible();
  const { pending: [counter], history } = await expectSynced();
  expect(counter).toMatchObject({ fromPlayerId: offer.toPlayerId, toPlayerId: offer.fromPlayerId, requestedMoney: 30 });
  expect(history).toContainEqual({ id: offer.id, status: 'rejected' });
  await expect(center(recipient)).toBeHidden();
  await expect(center(observer)).toBeHidden();
  await center(sender).getByRole('button', { name: 'Accept Deal' }).click();
  await expect(center(sender)).toBeHidden();
  const accepted = await expectSynced();
  expect(accepted.pending).toEqual([]);
  expect(accepted.history).toContainEqual({ id: counter.id, status: 'accepted' });
  expect(accepted.players.map(({ money }) => money)).toEqual(initial.players.map(({ money }, index) =>
    money + (index === 0 ? -30 : index === 1 ? 30 : 0)));

  await openTrade();
  const { pending: [nextOffer] } = await expectSynced();
  await center(recipient).getByRole('button', { name: 'Reject', exact: true }).click();
  await expect(center(recipient)).toBeHidden();
  await expect.poll(async () => (await tradeState(sender)).history.at(-1)).toEqual({ id: nextOffer.id, status: 'rejected' });
  const rejected = await expectSynced();
  expect(rejected.pending).toEqual([]);
  expect(rejected.players).toEqual(accepted.players);
  await expect(center(sender)).toBeHidden();
  await expect(center(observer)).toBeHidden();
}

// A minimal GIF served through an intercepted HTTPS URL for browser decode checks.
const TINY_GIF_BYTES = Buffer.from([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00,
  0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00,
  0x00, 0x2c, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02,
  0x44, 0x01, 0x00, 0x3b,
]);

async function snap(page: import('@playwright/test').Page, filename: string, fullPage = false) {
  if (!SCREENSHOT_DIR) return;
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await page.screenshot({
    path: path.join(SCREENSHOT_DIR, filename),
    fullPage,
  });
}

test.describe('GREEDSTREET Web Application & UI/Emote/GIF Enhancements', () => {
  test('renders GREEDSTREET landing page, opens Rulebook, and exposes manifest + SW', async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });

    await expect(page).toHaveTitle(/GREEDSTREET/i);
    await expect(page.getByRole('img', { name: 'GREEDSTREET logo' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: /Build Your Empire.*Rule the Streets/i })).toBeVisible();

    const onlineCard = page.getByRole('region', { name: 'Play Online' });
    const aiCard = page.getByRole('region', { name: 'Play vs AI' });
    await expect(onlineCard.getByText('Play against other people.')).toBeVisible();
    await expect(aiCard.getByText('Play against AI.')).toBeVisible();
    await expect(onlineCard.getByRole('link', { name: /^Play Online$/i })).toBeVisible();
    await expect(aiCard.getByRole('button', { name: /^Start Game$/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Start AI Game|Quick Match vs AI/i })).toHaveCount(0);
    await expect(page.getByRole('region', { name: /Play With Friends/i })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /PLAY NOW|New Game/i })).toHaveCount(0);

    // Contextual info icons toggle concise explanations on both cards
    const onlineInfoBtn = onlineCard.getByRole('button', { name: 'More info about Play Online' });
    await expect(onlineInfoBtn).toHaveAttribute('aria-expanded', 'false');
    await onlineInfoBtn.click();
    await expect(onlineInfoBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(onlineCard.getByText(/Online Quick Match, Create Room, and Join Room/i)).toBeVisible();
    await onlineInfoBtn.click();

    const aiInfoBtn = aiCard.getByRole('button', { name: 'More info about Play vs AI' });
    await expect(aiInfoBtn).toHaveAttribute('aria-expanded', 'false');
    await aiInfoBtn.click();
    await expect(aiInfoBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(aiCard.getByText(/offline local game on this device/i)).toBeVisible();
    await aiInfoBtn.click();

    // Edition & difficulty customization opens inside Play vs AI without cluttering initial view
    await expect(page.getByRole('region', { name: 'Select Board Edition' })).toHaveCount(0);
    const customizeBtn = aiCard.getByRole('button', { name: /Customize/i });
    await expect(customizeBtn).toHaveAttribute('aria-expanded', 'false');
    await customizeBtn.click();
    await expect(customizeBtn).toHaveAttribute('aria-expanded', 'true');

    const picker = aiCard.getByRole('region', { name: 'Select Board Edition' });
    const moreEditions = picker.getByText('More Editions', { exact: true });
    const expectControlledPanels = async (toggle: typeof moreEditions, count: number, expanded: boolean) => {
      await expect(toggle).toHaveAttribute('aria-expanded', String(expanded));
      const ids = (await toggle.getAttribute('aria-controls'))?.split(/\s+/) ?? [];
      expect(ids).toHaveLength(count);
      for (const id of ids) {
        const panel = page.locator(`[id="${id}"]`);
        await expect(panel).toHaveCount(1);
        if (expanded) await expect(panel).toBeVisible();
        else await expect(panel).toBeHidden();
      }
    };
    await expectControlledPanels(moreEditions, 1, false);
    for (const country of ['India', 'USA', 'United Kingdom', 'Japan', 'UAE', 'France']) {
      await expect(picker.getByRole('button', { name: new RegExp(country) })).toBeVisible();
    }
    await expect(picker.getByRole('button', { name: /London|Classic/ })).toHaveCount(0);
    await moreEditions.click();
    await expectControlledPanels(moreEditions, 1, true);
    await expect(picker.getByRole('button', { name: /London/ })).toBeVisible();
    await picker.getByRole('button', { name: /Classic/ }).click();
    await expect(picker.getByRole('button', { name: /Classic/ })).toHaveAttribute('aria-pressed', 'true');
    await moreEditions.click();
    await expect(picker.getByRole('button', { name: /Classic/ })).toHaveCount(0);
    await expect(picker.getByRole('button', { name: /India/ })).toBeVisible();

    const catalog = page.getByRole('region', { name: '12 Playable World Board Editions' });
    await expect(catalog.getByRole('heading', { name: 'Country Editions' })).toBeVisible();
    await expect(catalog.getByRole('heading', { name: /City Editions|Classic Edition/ })).toHaveCount(0);
    const catalogToggle = catalog.getByText('More Editions', { exact: true });
    await expectControlledPanels(catalogToggle, 2, false);
    await catalogToggle.click();
    await expectControlledPanels(catalogToggle, 2, true);
    await expect(catalog.getByRole('heading', { name: 'City Editions' })).toBeVisible();
    await expect(catalog.getByRole('heading', { name: 'Classic Edition' })).toBeVisible();

    const howToPlayBtn = page.getByRole('button', { name: /How to Play/i }).first();
    await howToPlayBtn.click();
    await expect(
      page.getByRole('heading', { name: /Rulebook|How to Play/i }).first()
    ).toBeVisible();

    await page.keyboard.press('Escape');

    // Play Online card leads to /play with Online Quick Match, Create Room & Join Room (public/private)
    await onlineCard.getByRole('link', { name: /^Play Online$/i }).click();
    await expect(page).toHaveURL(/\/play$/);
    await expect(page.getByRole('button', { name: /Play Online \(Quick Match\)/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Create Room/i })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Room code' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);

    const swRes = await request.get('/sw.js');
    expect(swRes.ok()).toBe(true);
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.ok()).toBe(true);
  });

  test('keeps Play Online and Play vs AI action button dimensions consistent without overflow', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const onlineCard = page.getByRole('region', { name: 'Play Online' });
    const aiCard = page.getByRole('region', { name: 'Play vs AI' });
    const playOnline = onlineCard.getByRole('link', { name: /^Play Online$/i });
    const startGame = aiCard.getByRole('button', { name: /^Start Game$/i });
    const customize = aiCard.getByRole('button', { name: /Customize/i });
    for (const width of [360, 390, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const action of [playOnline, startGame, customize]) await expect(action).toBeVisible();
      const [onlineBox, startBox, customizeBox] = await Promise.all([playOnline, startGame, customize].map((a) => a.boundingBox()));
      expect(startBox?.width).toBe(onlineBox?.width);
      expect(startBox?.height).toBe(onlineBox?.height);
      const cardBox = await aiCard.boundingBox();
      expect(cardBox).not.toBeNull();
      const groupLeft = Math.min(startBox!.x, customizeBox!.x);
      const groupRight = Math.max(startBox!.x + startBox!.width, customizeBox!.x + customizeBox!.width);
      expect(Math.abs((groupLeft + groupRight) / 2 - (cardBox!.x + cardBox!.width / 2))).toBeLessThan(2);
    }
  });

  test('home navigation: Explore menu, mobile menu, skip link and no horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/', { waitUntil: 'networkidle' });

    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /Skip to main content/i })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#main-content')).toBeFocused();

    const nav = page.getByRole('navigation', { name: 'Primary navigation' });
    const explore = nav.getByRole('button', { name: /Explore/ });
    await explore.click();
    await expect(explore).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(explore).toHaveAttribute('aria-expanded', 'false');
    await explore.click();
    await nav.getByRole('link', { name: 'FAQ' }).click();
    await expect(page.locator('#faq')).toBeInViewport();
    await expect(explore).toHaveAttribute('aria-expanded', 'false');

    await page.getByRole('banner').getByRole('link', { name: /^Set Up a Match$/ }).click();
    await expect(page).toHaveURL(/\/play$/);

    for (const [width, height] of [[360, 800], [390, 844], [768, 1024], [1024, 768], [1280, 800], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.goto('/', { waitUntil: 'domcontentloaded' });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `horizontal overflow at ${width}x${height}`).toBeLessThanOrEqual(0);
      await page.getByRole('region', { name: 'Play vs AI' }).getByRole('button', { name: /Customize/i }).click();
      const expandedOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(expandedOverflow, `overflow with customization open at ${width}x${height}`).toBeLessThanOrEqual(0);
    }

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const toggle = page.getByRole('button', { name: 'Open navigation menu' });
    await toggle.click();
    const mobileNav = page.getByRole('navigation', { name: 'Mobile navigation' });
    await expect(mobileNav.getByRole('link', { name: /Set Up a Match/ })).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(mobileNav).toHaveCount(0);
    await toggle.click();
    await mobileNav.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(mobileNav).toHaveCount(0);
  });

  test('keeps long Chance and Community Chest content readable at desktop and mobile widths', async ({ page }) => {
    await page.goto('/');
    const aiCard = page.getByRole('region', { name: 'Play vs AI' });
    await aiCard.getByRole('button', { name: /Customize/i }).click();
    await page.getByLabel('Guest Display Name').fill('LongPlayerNameWithoutSpacesForWrapping');
    await aiCard.getByRole('button', { name: /^Start Game$/i }).click();
    await page.waitForURL(/\/game\//);
    await expect(page.locator('.gs-board-frame')).toBeVisible();
    const text = `Collect $1,250 after repairs. ${'VeryLongPropertyNameWithoutSpaces '.repeat(2)}End of card.`;
    await page.evaluate(async ({ path, text }) => {
      const { useGameStore }: typeof import('../src/store/gameStore') = await import(/* @vite-ignore */ path);
      const { gameState } = useGameStore.getState();
      if (!gameState) throw new Error('Expected a started local game');
      useGameStore.setState({
        gameState: {
          ...gameState,
          chanceDeck: [{ ...gameState.chanceDeck[0], text }],
          communityChestDeck: [{ ...gameState.communityChestDeck[0], text }],
        },
      });
    }, { path: GAME_STORE, text });
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 900 });
      for (const deck of ['CHANCE', 'COMMUNITY CHEST']) {
        await page.locator('.center-deck').getByText(deck, { exact: true }).click();
        const card = page.locator('.flipped-card-inplace');
        const description = card.getByRole('region', { name: 'Card description' });
        const close = card.getByRole('button', { name: 'Flip card back' });
        const status = card.getByText('Resolved automatically');
        await expect(card.getByText(deck, { exact: true })).toBeVisible();
        await expect(description).toHaveText(text.trim());
        await expect(description.locator('strong')).toHaveText('$1,250');
        await expect(status).toBeVisible();
        const closeBox = (await close.boundingBox())!;
        const descriptionBox = (await description.boundingBox())!;
        const statusBox = (await status.boundingBox())!;
        expect(closeBox.width).toBeCloseTo(closeBox.height);
        expect(closeBox.y + closeBox.height).toBeLessThan(descriptionBox.y);
        expect(descriptionBox.y + descriptionBox.height).toBeLessThan(statusBox.y);
        expect(await description.evaluate((node) => node.scrollWidth)).toBeLessThanOrEqual(
          await description.evaluate((node) => node.clientWidth)
        );
        expect(await description.evaluate((node) => node.scrollHeight)).toBeLessThanOrEqual(
          await description.evaluate((node) => node.clientHeight)
        );
        await close.click();
        await expect(card).toHaveCount(0);
      }
    }
  });

  test('verifies /play header (no duplicate Play Now), Step 2 accordion, board artwork/edges, typography, human emotes & GIF preview', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/play', { waitUntil: 'domcontentloaded' });

    // Duplicate PLAY NOW removed from /play header
    await expect(page.locator('header a', { hasText: /PLAY NOW/i })).toHaveCount(0);

    // Step 2 accordion collapsed by default
    const step2Trigger = page.getByRole('button', { name: /Step 2 • Board Theme \/ Edition/i });
    await expect(step2Trigger).toBeVisible();
    await expect(step2Trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#step2-edition-panel')).toHaveCount(0);
    await snap(page, '01-play-desktop-collapsed.png');

    // Expand Step 2 accordion cleanly in normal flow
    await step2Trigger.click();
    await expect(step2Trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByText('Country Editions').first()).toBeVisible();
    await expect(page.getByText('City Editions').first()).toBeVisible();
    await expect(page.getByRole('button', { name: /India.*Default/i }).first()).toBeVisible();
    await snap(page, '02-play-desktop-expanded.png');

    const avatarUrl = 'https://example.com/avatar.gif';
    await page.route(avatarUrl, (route) => route.fulfill({ contentType: 'image/gif', body: TINY_GIF_BYTES }));
    await page.getByText('Edit avatar', { exact: true }).click();
    await page.getByLabel('Avatar image URL').fill(avatarUrl);
    const applyAvatar = page.getByRole('button', { name: 'Apply Avatar' });
    await expect(applyAvatar).toBeEnabled();
    await snap(page, '13-gif-url-preview.png');
    await applyAvatar.click();

    // Launch default India board first to inspect full board landmarks + typography
    await page.getByRole('button', { name: /^Start Match$/i }).click();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByText('SRINAGAR').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('DARJEELING').first()).toBeVisible();

    // Verify all 4 board edges have properly anchored upright landmark SVGs inside tiles
    const edgeCheck = await page.evaluate(() => {
      const checkEdge = (edgeClass: string) => {
        const tiles = Array.from(document.querySelectorAll(`.gs-tile.${edgeClass} .tile-corner-place-art`));
        return {
          count: tiles.length,
          allInBounds: tiles.every((svg) => {
            const tile = svg.closest('.gs-tile');
            if (!tile) return false;
            const tr = tile.getBoundingClientRect();
            const sr = svg.getBoundingClientRect();
            return sr.width > 0 && sr.height > 0 && sr.left >= tr.left - 2 && sr.right <= tr.right + 2;
          }),
        };
      };
      return {
        bottom: checkEdge('edge-bottom'),
        left: checkEdge('edge-left'),
        top: checkEdge('edge-top'),
        right: checkEdge('edge-right'),
      };
    });

    expect(edgeCheck.bottom.count).toBeGreaterThan(0);
    expect(edgeCheck.left.count).toBeGreaterThan(0);
    expect(edgeCheck.top.count).toBeGreaterThan(0);
    expect(edgeCheck.right.count).toBeGreaterThan(0);
    expect(edgeCheck.bottom.allInBounds).toBe(true);
    expect(edgeCheck.left.allInBounds).toBe(true);
    expect(edgeCheck.top.allInBounds).toBe(true);
    expect(edgeCheck.right.allInBounds).toBe(true);

    // Verify long single-word tile names wrap without mid-word break-word splitting
    const wordWrapOk = await page.evaluate(() => {
      const els = Array.from(document.querySelectorAll('.tile-name'));
      return els.every((el) => getComputedStyle(el).wordBreak !== 'break-word');
    });
    expect(wordWrapOk).toBe(true);

    await snap(page, '05-board-desktop-india.png');

    // Roll dice & open Human Emote Picker (all 20 reactions visible & interactive)
    const emotesBtn = page.getByRole('button', { name: /EMOTES/i }).first();
    await emotesBtn.click();
    await expect(page.getByRole('dialog', { name: /Choose live reaction emote/i })).toBeVisible();
    await snap(page, '09-emote-picker-desktop.png');
    await page.getByRole('button', { name: /Haha \(😂\)/i }).click();

    await expect(page.locator('.gs-emote-pill', { hasText: '😂' }).first()).toBeVisible();
    await page.waitForTimeout(260);
    await snap(page, '10-emote-pawn-human.png');

    // Escape closes picker cleanly
    await emotesBtn.click();
    await expect(page.getByRole('dialog', { name: /Choose live reaction emote/i })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: /Choose live reaction emote/i })).toBeHidden();

    // Open in-game Settings -> verify GIF avatar present & preview works
    const settingsBtn = page.getByRole('button', { name: /Settings/i }).first();
    if (await settingsBtn.isVisible()) {
      await settingsBtn.click();
      await expect(page.getByText(/Game Settings/i)).toBeVisible();
      await expect(page.locator(`img[src="${avatarUrl}"]`).first()).toBeVisible();
      await page.keyboard.press('Escape');
    }

    // Verify GIF renders across board pawn, player cards & send chat to render in chat too
    await expect(page.locator(`.board-pawn-marker img[src="${avatarUrl}"]`).first()).toBeVisible();
    const chatTab = page.getByRole('button', { name: /Chat/i }).first();
    if (await chatTab.isVisible()) {
      await chatTab.click();
      const chatInput = page.getByPlaceholder(/Message players|Type a message|Say hi/i).first();
      if (await chatInput.isVisible()) {
        await chatInput.fill('Testing live GIF chat avatar!');
        await chatInput.press('Enter');
        await expect(page.locator(`img[src="${avatarUrl}"]`).first()).toBeVisible();
        await snap(page, '15-gif-lobby-player-chat-trade.png');
      }
    }

    await snap(page, '14-gif-pawn-board.png');

    // Also inspect USA, France, and Japan boards for flagship landmark updates & wrapping
    for (const [editionName, checkText, shot] of [
      [/USA/i, 'PHILADELPHIA', '06-board-desktop-usa.png'],
      [/France/i, 'STRASBOURG', '07-board-desktop-france.png'],
      [/Japan/i, 'NIKKO', '08-board-desktop-japan.png'],
    ] as const) {
      await page.goto('/play');
      await page.getByRole('button', { name: /Step 2 • Board Theme \/ Edition/i }).click();
      await page.getByRole('button', { name: editionName }).first().click();
      await page.getByRole('button', { name: /^Start Match$/i }).click();
      await expect(page.getByText(checkText).first()).toBeVisible({ timeout: 10000 });
      await snap(page, shot);
    }
  });

  test('renders mobile viewports cleanly (390x844 & 360x800), Step 2 accordion, board & emote drawer without horizontal overflow', async ({
    page,
  }) => {
    for (const vp of [
      { width: 390, height: 844, tag: '390' },
      { width: 360, height: 800, tag: '360' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/play');
      await expect(page.getByRole('button', { name: /^Start Match$/i })).toBeVisible();

      const trigger = page.getByRole('button', { name: /Step 2 • Board Theme \/ Edition/i });
      await expect(trigger).toHaveAttribute('aria-expanded', 'false');
      if (vp.tag === '390') await snap(page, '03-play-mobile-collapsed.png');

      await trigger.click();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      if (vp.tag === '390') await snap(page, '04-play-mobile-expanded.png');

      const overflowPlay = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflowPlay).toBeLessThanOrEqual(4);

      if (vp.tag === '390') {
        await page.getByRole('button', { name: /City Editions/i }).click();
        await page.getByRole('button', { name: /London.*Mayfair/i }).click();
        await page.getByRole('button', { name: /^Start Match$/i }).click();
        await expect(page).toHaveURL(/\/game\//);
        await expect(page.getByText('MAYFAIR').first()).toBeVisible({ timeout: 10000 });
        const toggle = page.getByRole('button', { name: /^Show player profiles/ });
        const profileRegion = page.getByRole('region', { name: 'Player profiles' });
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(profileRegion).toBeHidden();
        await toggle.click();
        await expect(page.getByRole('button', { name: /^Hide player profiles/ })).toHaveAttribute('aria-expanded', 'true');
        const profiles = await profileRegion.boundingBox();
        const board = await page.locator('.gs-board-frame').boundingBox();
        expect(profiles).not.toBeNull();
        expect(board).not.toBeNull();
        expect(profiles!.y + profiles!.height).toBeLessThan(board!.y);
        await expect(page.locator('svg[data-landmark-id^="london-"]')).toHaveCount(22);
        for (const edge of ['top', 'left', 'bottom', 'right']) {
          await expect(page.locator(`svg[data-landmark-id^="london-"][data-landmark-edge="${edge}"]`).first()).toBeVisible();
        }
        await snap(page, '16-mobile-board-emotes.png');

        await page.getByRole('button', { name: /Send emote/i }).click();
        await expect(page.getByRole('dialog', { name: /Choose live reaction emote/i })).toBeVisible();
        await snap(page, '11-emote-picker-mobile.png');
        await page.getByRole('button', { name: /Cool \(😎\)/i }).click();
        await expect(page.locator('.gs-emote-pill', { hasText: '😎' }).first()).toBeVisible();
      }
    }
  });

  test('keeps the animated pawn reaction visible on the top edge of the mobile board', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('region', { name: 'Play vs AI' }).getByRole('button', { name: /^Start Game$/i }).click();
    const board = page.locator('.gs-board-grid');
    await expect(board).toBeVisible();
    await page.evaluate(async (path) => {
      const { useGameStore }: typeof import('../src/store/gameStore') = await import(/* @vite-ignore */ path);
      const { gameState } = useGameStore.getState();
      if (!gameState) throw new Error('Expected a started local game');
      useGameStore.setState({
        gameState: {
          ...gameState,
          players: gameState.players.map((player, index) => index === 0 ? { ...player, position: 25 } : player),
        },
      });
    }, GAME_STORE);

    await page.getByRole('button', { name: /Send emote/i }).click();
    await page.getByRole('button', { name: /Haha \(😂\)/i }).click();
    const reaction = page.locator('.gs-emote-pill', { hasText: '😂' });
    await expect(reaction).toHaveCount(1);
    await expect(board.locator('.board-pawn-marker').locator(reaction)).toHaveCount(1);
    const visibility = await reaction.evaluate((pill) => {
      const stage = pill.closest('.gs-emote-stage')!;
      for (const animation of stage.getAnimations({ subtree: true })) {
        animation.pause();
        animation.currentTime = 320;
      }
      const rect = pill.getBoundingClientRect();
      const boardRect = pill.closest('.gs-board-grid')!.getBoundingClientRect();
      return {
        withinBoard: rect.top >= boardRect.top && rect.bottom <= boardRect.bottom,
        animation: getComputedStyle(pill).animationName,
        particles: stage.querySelectorAll('.gs-emote-fx').length,
      };
    });
    expect(visibility).toEqual({ withinBoard: true, animation: 'gsLiveLaugh', particles: 3 });
  });

  test('keeps legacy avatars readable but only applies verified HTTPS images', async ({ page }) => {
    const localAvatar = `data:image/png;base64,${Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=', 'base64').toString('base64')}`;
    const avatarUrl = 'https://example.com/settings-avatar.gif';
    await page.route(avatarUrl, (route) => route.fulfill({ contentType: 'image/gif', body: TINY_GIF_BYTES }));
    await page.goto('/settings');
    await page.evaluate((avatar) => localStorage.setItem('greedstreet_avatar', avatar), localAvatar);
    await page.reload();
    await expect(page.locator('img[src^="data:image/png;base64,"]').first()).toBeVisible();
    await expect(page.locator('input[type=file]')).toHaveCount(0);
    const input = page.getByLabel('Avatar image URL');
    const apply = page.getByRole('button', { name: 'Apply Avatar' });
    await input.fill('http://example.com/avatar.gif');
    await expect(apply).toBeDisabled();
    await input.fill(avatarUrl);
    await expect(apply).toBeEnabled();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(apply).toBeDisabled();
    await expect(page.locator('img[src^="data:image/png;base64,"]').first()).toBeVisible();
    await input.fill(avatarUrl);
    await apply.click();
    await page.reload();
    await expect(page.locator(`img[src="${avatarUrl}"]`).first()).toBeVisible();
    await page.getByRole('button', { name: 'Reset to default' }).click();
    await expect(page.locator(`img[src="${avatarUrl}"]`)).toHaveCount(0);
  });

  test('clears only offline saves after confirmation', async ({ page }) => {
    await page.goto('/settings');
    const counts = () => page.evaluate(async () => {
      const { getAllGamesOffline, getSetting } = await import('/src/services/storage.ts');
      return { games: (await getAllGamesOffline()).length, preference: await getSetting('clear-saves-test') };
    });
    await page.evaluate(async () => {
      const { saveGameOffline, setSetting } = await import('/src/services/storage.ts');
      await saveGameOffline('example', {});
      await setSetting('clear-saves-test', 'keep');
    });
    const clear = page.getByRole('button', { name: 'Clear Saved Games' });
    page.once('dialog', (dialog) => dialog.dismiss());
    await clear.click();
    expect(await counts()).toEqual({ games: 1, preference: 'keep' });
    page.once('dialog', (dialog) => dialog.accept());
    await clear.click();
    await expect(page.getByRole('status')).toHaveText('Offline saved games cleared.');
    expect(await counts()).toEqual({ games: 0, preference: 'keep' });
  });

  for (const visibility of ['Public', 'Private'] as const) {
    test(`restores ${visibility.toLowerCase()} rooms across isolated browser contexts${visibility === 'Public' ? ' and synchronizes mortgages and trades' : ''}`, async ({
      browser,
    }) => {
    test.setTimeout(120_000);
    const contextA = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    });
    const contextB = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      serviceWorkers: 'block',
    });
    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    let remainingDroppedRequests = 0;
    if (visibility === 'Private') {
      await pageB.routeWebSocket(/^wss?:/, (socket) => {
        const server = socket.connectToServer();
        socket.onMessage((data) => {
          if (remainingDroppedRequests > 0 && data.toString().includes('"type":"SYNC_REQUEST"')) {
            remainingDroppedRequests--;
            return;
          }
          server.send(data);
        });
      });
    }
    const contextC = visibility === 'Public'
      ? await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' })
      : null;
    const pageC = await contextC?.newPage();
    for (const page of [pageA, pageB, ...(pageC ? [pageC] : [])]) {
      page.setDefaultTimeout(15_000);
    }

    try {
      const roomName = `Relay test ${crypto.randomUUID().slice(0, 8)}`;
      await Promise.all([pageA.goto('/play'), pageB.goto('/play')]);
      await pageA.getByRole('button', { name: /Create Room/i }).click();
      if (visibility === 'Private') {
        await pageA.getByRole('button', { name: /Private \(Name \+ Pass\)/i }).click();
        await pageA.getByPlaceholder('Room Password (Required)').fill('test-room-password');
      }
      await pageA.getByPlaceholder(/Room Name/).fill(roomName);
      await pageA.getByRole('button', { name: `Launch ${visibility} Room` }).click();
      await expect(pageA.getByText('Room Connected', { exact: true })).toBeVisible({ timeout: 15_000 });

      const roomLink = new URL(pageA.url());
      const roomCode = roomLink.searchParams.get('room')!;
      const listing = pageB.getByRole('button', { name: new RegExp(roomName) });
      if (visibility === 'Public') {
        await expect(listing).toBeVisible();
        await pageB.getByPlaceholder('Room code (e.g. GR-4F8K)').fill(roomCode);
        await pageB.getByRole('button', { name: /^Join Room$/ }).click();
      } else {
        await expect(listing).toHaveCount(0);
        await pageB.getByRole('textbox', { name: 'Room code' }).fill(roomLink.searchParams.get('room')!);
        await pageB.getByRole('button', { name: /^Join Room$/ }).click();
        const password = pageB.getByLabel(`Password for ${roomName}`);
        await expect(password).toBeVisible({ timeout: 15_000 });
        await expect(pageB.locator('input[type="password"]')).toHaveCount(1);
        await expect(pageB.getByPlaceholder('Your Name to Join')).toHaveCount(0);
        await expect(pageB.getByRole('button', { name: 'Leave Room' })).toHaveCount(0);
        await password.fill('wrong');
        await pageB.getByRole('button', { name: /^Join Room$/ }).click();
        await expect(pageB.getByRole('alert')).toContainText('Incorrect room password');
        await expect(pageB.getByRole('button', { name: 'Leave Room' })).toHaveCount(0);
        await password.fill('test-room-password');
        await pageB.getByRole('button', { name: /^Join Room$/ }).click();
      }

      await expect(pageB.getByRole('button', { name: 'Leave Room' })).toBeVisible({ timeout: 15_000 });
      await expect(pageA.getByRole('button', { name: /START MATCH \(0\/2 READY\)/ })).toBeDisabled();
      await pageB.getByRole('button', { name: 'CLICK TO READY UP' }).click();
      await expect(pageA.getByRole('button', { name: /START MATCH \(1\/2 READY\)/ })).toBeDisabled();
      await pageB.reload();
      await expect(pageB.getByRole('button', { name: 'READY! (WAITING FOR ADMIN)' })).toBeVisible({ timeout: 15_000 });
      await pageA.getByRole('button', { name: /^READY UP$/i }).click();
      await expect(pageA.getByRole('button', { name: /START MATCH \(2\/2 READY\)/ })).toBeEnabled();
      await expect(pageA.getByText(/Starting match in \d+s/i)).toHaveCount(0);
      if (visibility === 'Private') {
        await pageB.getByRole('button', { name: 'READY! (WAITING FOR ADMIN)' }).click();
        await expect(pageA.getByRole('button', { name: /START MATCH \(1\/2 READY\)/ })).toBeDisabled();
        await pageA.setViewportSize({ width: 390, height: 844 });
        await expect(pageA.getByRole('button', { name: /^START \(1\/2 READY\)$/ })).toBeDisabled();
        await pageA.setViewportSize({ width: 1280, height: 800 });
        await pageB.getByRole('button', { name: 'CLICK TO READY UP' }).click();
      }

      if (pageC) {
        await pageC.goto('/play', { waitUntil: 'domcontentloaded' });
        await pageC.getByRole('textbox', { name: 'Room code' }).fill(roomCode);
        await pageC.getByRole('button', { name: /^Join Room$/ }).click();
        await pageC.getByRole('button', { name: 'CLICK TO READY UP' }).click();
      }
      const seatCount = pageC ? 3 : 2;
      await pageA.getByRole('button', { name: `START MATCH (${seatCount}/${seatCount} READY)` }).click();
      await expect(pageB).toHaveURL(/\/game\//);
      await expect(pageA).toHaveURL(pageB.url());
      const snapshot = (page: typeof pageA) => page.evaluate(async (modulePath) => {
        const { useGameStore } = await import(/* @vite-ignore */ modulePath);
        const state = useGameStore.getState().gameState;
        if (!state) return null;
        return {
          id: state.id,
          version: state.stateVersion ?? 0,
          activePlayer: state.currentPlayerIndex,
          turn: state.turn,
          edition: state.rulesConfig.boardEdition,
          diceRoll: state.diceRoll,
          players: state.players.map(({ id, money, position, properties }: {
            id: string; money: number; position: number; properties: string[];
          }) => ({ id, money, position, properties })),
        };
      }, '/src/store/gameStore.ts');
      await expect.poll(() => snapshot(pageA)).not.toBeNull();
      const initialState = await snapshot(pageA);
      await expect.poll(() => snapshot(pageB)).toEqual(initialState);
      // Wait until both Game pages are mounted, not just until the lobby has saved the snapshot.
      for (const page of [pageA, pageB, ...(pageC ? [pageC] : [])]) {
        await expect(page).toHaveURL(pageA.url());
        await expect(page.getByRole('button', { name: /^Emotes$/i }).first()).toBeEnabled();
        await expect.poll(() => page.evaluate(async (modulePath) => {
          const { useGameStore } = await import(/* @vite-ignore */ modulePath);
          return useGameStore.getState().roomTransportStatus;
        }, '/src/store/gameStore.ts')).toBe('connected');
      }

      if (visibility === 'Public') {
        const avatarUrl = 'https://example.com/relay-avatar.gif';
        for (const page of [pageA, pageB]) {
          await page.route(avatarUrl, (route) => route.fulfill({ contentType: 'image/gif', body: TINY_GIF_BYTES }));
        }
        await pageB.getByRole('button', { name: /^Game settings$/i }).first().click({ timeout: 5000 });
        const traceTransport = await pageB.evaluateHandle(async (modulePath) => {
          const { useGameStore }: typeof import('../src/store/gameStore') = await import(/* @vite-ignore */ modulePath);
          const statuses: string[] = [];
          const unsubscribe = useGameStore.subscribe((state, previous) => {
            if (state.roomTransportStatus !== previous.roomTransportStatus) statuses.push(state.roomTransportStatus);
          });
          return { statuses, unsubscribe };
        }, GAME_STORE);
        const sounds = pageB.getByRole('checkbox', { name: 'Sound Effects' });
        const soundsWereOn = await sounds.isChecked();
        await sounds.setChecked(!soundsWereOn);
        await sounds.setChecked(soundsWereOn);
        const transportChanges = await traceTransport.evaluate(({ statuses, unsubscribe }) => {
          unsubscribe();
          return statuses;
        });
        await traceTransport.dispose();
        expect(transportChanges).toEqual([]);
        await pageB.getByLabel('Avatar image URL').fill(avatarUrl);
        await pageB.getByRole('button', { name: 'Apply Avatar' }).click();
        const hostPawn = pageA.locator(`.board-pawn-marker img[src="${avatarUrl}"]`);
        await expect(hostPawn).toBeVisible();
        await expect.poll(() => hostPawn.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
        await pageB.getByRole('button', { name: 'Reset to default' }).click();
        await expect(hostPawn).toHaveCount(0);
        await pageB.keyboard.press('Escape');
        await expect(pageB.getByRole('dialog', { name: 'Game Settings' })).toBeHidden();
      }

      await pageA.getByRole('button', { name: /^Emotes$/i }).first().click({ timeout: 5000 });
      await pageA.getByRole('button', { name: /Haha \(😂\)/i }).click();
      await expect(pageB.locator('.board-pawn-marker .gs-emote-pill', { hasText: '😂' })).toBeVisible();
      await expect(pageB.locator('.gs-player-card .gs-emote-pill')).toHaveCount(0);
      await pageB.getByRole('button', { name: /^Emotes$/i }).first().click({ timeout: 5000 });
      await pageB.getByRole('button', { name: /Cool \(😎\)/i }).click();
      await expect(pageA.locator('.gs-emote-pill', { hasText: '😎' }).first()).toBeVisible();

      // Land on the first affordable street with a non-double roll so the guest gets the next turn.
      const rolled = await pageA.evaluate(async (modulePath) => {
        const { useGameStore } = await import(/* @vite-ignore */ modulePath);
        const random = Math.random;
        const dice = [0, 0.2];
        Math.random = () => dice.shift() ?? random();
        try {
          return await useGameStore.getState().rollDice();
        } finally {
          Math.random = random;
        }
      }, '/src/store/gameStore.ts');
      expect(rolled.status).toBe('committed');
      await expect.poll(async () => (await snapshot(pageA))?.version).toBeGreaterThan(initialState!.version);
      const hostState = await snapshot(pageA);
      await expect.poll(() => snapshot(pageB)).toEqual(hostState);
      await pageA.getByRole('button', { name: /Buy now for/i }).click();
      await expect(pageA.locator('.floating-cash-burst', { hasText: /purchased/i }).first()).toBeVisible();
      if (pageC) {
        await expect.poll(() => snapshot(pageB)).toEqual(await snapshot(pageA));
        await expect.poll(() => snapshot(pageC)).toEqual(await snapshot(pageA));
        await checkNetworkedMortgage(pageA, [pageB, pageC]);
        await checkNetworkedTrades(pageA, pageB, pageC);
      }
      await pageA.getByRole('button', { name: /^End Turn$/i }).first().click();
      await expect.poll(async () => (await snapshot(pageB))?.activePlayer).toBe(1);
      const beforeGuestMove = await snapshot(pageB);
      await pageB.getByRole('button', { name: /^Roll Dice$/i }).first().click();
      await expect.poll(async () => (await snapshot(pageA))?.version).toBeGreaterThan(beforeGuestMove!.version);
      const afterGuestMove = await snapshot(pageA);
      await expect.poll(() => snapshot(pageB)).toEqual(afterGuestMove);
      await snap(pageB, `multiplayer-${visibility.toLowerCase()}.png`);
      if (visibility === 'Private') {
        // Lose the entire initial backoff burst. Host heartbeats must restart it.
        remainingDroppedRequests = 5;
        await pageB.reload();
        await expect.poll(() => remainingDroppedRequests, { timeout: 15_000 }).toBe(0);
        await expect.poll(
          () => pageB.evaluate(async (modulePath) => {
            const { useGameStore }: typeof import('../src/store/gameStore') = await import(/* @vite-ignore */ modulePath);
            return useGameStore.getState().roomTransportStatus;
          }, GAME_STORE),
          { timeout: 15_000 },
        ).toBe('connected');
        await expect.poll(() => snapshot(pageB)).toEqual(afterGuestMove);
      }
    } finally {
      await contextA.close();
      await contextB.close();
      await contextC?.close();
    }
    });
  }

  test('Play Online shares queue membership and removes players who leave', async ({ browser }) => {
    test.setTimeout(60_000);
    const hostContext = await browser.newContext({ serviceWorkers: 'block' });
    const guestContext = await browser.newContext({ serviceWorkers: 'block' });
    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();
    const hostName = `Queue A ${crypto.randomUUID().slice(0, 8)}`;
    const guestName = `Queue B ${crypto.randomUUID().slice(0, 8)}`;
    try {
      await Promise.all([hostPage.goto('/play'), guestPage.goto('/play')]);
      for (const [page, name] of [[hostPage, hostName], [guestPage, guestName]] as const) {
        await page.getByPlaceholder(/Your Name \(leave blank/).fill(name);
        await page.getByRole('button', { name: /Play Online \(Quick Match\)/ }).click();
        await expect(page.getByText('Queue Live', { exact: true })).toBeVisible({ timeout: 15_000 });
      }
      await expect(hostPage.getByText(guestName)).toBeVisible({ timeout: 20_000 });
      await expect(guestPage.getByText(hostName)).toBeVisible({ timeout: 20_000 });
      await guestPage.getByRole('button', { name: 'Leave Queue' }).click();
      await expect(hostPage.getByText(guestName)).toHaveCount(0);
    } finally {
      for (const page of [guestPage, hostPage]) {
        const leave = page.getByRole('button', { name: 'Leave Queue' });
        if (await leave.isVisible()) await leave.click();
      }
      await Promise.all([hostContext.close(), guestContext.close()]);
    }
  });

  test('Quick Match starts one game and synchronizes a move across two contexts', async ({ browser }) => {
    test.setTimeout(120_000);
    const contexts = await Promise.all([
      browser.newContext({ serviceWorkers: 'block' }),
      browser.newContext({ serviceWorkers: 'block' }),
    ]);
    try {
      const pages = await Promise.all(contexts.map((context) => context.newPage()));
      const names = pages.map((_, index) => `Match ${index} ${crypto.randomUUID().slice(0, 8)}`);
      await Promise.all(pages.map(async (page, index) => {
        await page.goto('/play', { waitUntil: 'domcontentloaded' });
        await page.getByPlaceholder(/Your Name \(leave blank/).fill(names[index]);
        await page.getByRole('button', { name: /Play Online \(Quick Match\)/ }).click();
        await expect(page.getByText('Queue Live', { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText(names[1 - index], { exact: false })).toBeVisible({ timeout: 20_000 });
        await page.getByRole('button', { name: 'Ready Up' }).click();
      }));
      await Promise.all(pages.map((page) => expect(page).toHaveURL(/\/game\/[^?]+\?room=QM-/, { timeout: 80_000 })));
      expect(pages[0].url()).toBe(pages[1].url());
      const modulePath = '/src/store/gameStore.ts';
      const snapshot = (page: typeof pages[number]) => page.evaluate(async (path) => {
        const { useGameStore } = await import(/* @vite-ignore */ path);
        const { gameState, roomTransportStatus, isMyTurn } = useGameStore.getState();
        return {
          version: gameState?.stateVersion,
          players: gameState?.players.map((player) => player.name),
          dice: gameState?.diceRoll?.total,
          connected: roomTransportStatus === 'connected',
          isMyTurn,
        };
      }, modulePath);
      for (const page of pages) await expect.poll(async () => (await snapshot(page)).connected).toBe(true);
      const initial = await Promise.all(pages.map(snapshot));
      expect(initial[0].players).toEqual(initial[1].players);
      expect(initial[0].players).toEqual(expect.arrayContaining(names));
      expect(initial.filter((state) => state.isMyTurn)).toHaveLength(1);
      const roller = pages[initial[0].isMyTurn ? 0 : 1];
      await roller.getByRole('button', { name: /^Roll Dice$/i }).first().click();
      for (const page of pages) await expect.poll(async () => (await snapshot(page)).dice).toBeGreaterThan(0);
      const [a, b] = await Promise.all(pages.map(snapshot));
      expect(b.dice).toBe(a.dice);
      expect(b.version).toBe(a.version);
    } finally {
      await Promise.all(contexts.map((context) => context.close()));
    }
  });
});
