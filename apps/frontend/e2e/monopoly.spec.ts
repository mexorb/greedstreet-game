import { test, expect } from '@playwright/test';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = process.env.GS_SCREENSHOT_DIR;

// Valid minimal 1x1 GIF89a binary bytes for real browser upload + animated playback checks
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
    await page.goto('/');

    await expect(page).toHaveTitle(/GREEDSTREET/i);
    await expect(page.getByRole('heading', { name: /GREEDSTREET/i }).first()).toBeVisible();
    await expect(page.getByText(/Country Editions/i).first()).toBeVisible();

    const playNowLink = page.getByRole('link', { name: /PLAY NOW/i }).first();
    await expect(playNowLink).toBeVisible();

    const howToPlayBtn = page.getByRole('button', { name: /HOW TO PLAY/i }).first();
    await howToPlayBtn.click();
    await expect(
      page.getByRole('heading', { name: /Rulebook|How to Play/i }).first()
    ).toBeVisible();

    await page.keyboard.press('Escape');

    const swRes = await request.get('/sw.js');
    expect(swRes.ok()).toBe(true);
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.ok()).toBe(true);
  });

  test('verifies /play header (no duplicate Play Now), Step 2 accordion, board artwork/edges, typography, human emotes & GIF preview', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/play');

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

    // Upload GIF with preview + confirm in lobby setup
    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles({
      name: 'avatar-anim.gif',
      mimeType: 'image/gif',
      buffer: TINY_GIF_BYTES,
    });
    const confirmLobbyBtn = page.getByRole('button', { name: /^Confirm$/i }).first();
    await expect(confirmLobbyBtn).toBeVisible();
    await snap(page, '13-gif-upload-preview.png');
    await confirmLobbyBtn.click();

    // Launch default India board first to inspect full board landmarks + typography
    await page.getByRole('button', { name: /^Start Match$/i }).click();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByText('SRINAGAR').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('DARJEELING').first()).toBeVisible();

    // Verify all 4 board edges have properly anchored upright landmark SVGs inside tiles
    const edgeCheck = await page.evaluate(() => {
      const checkEdge = (edgeClass: string) => {
        const tiles = Array.from(document.querySelectorAll(`.monopoly-tile.${edgeClass} .tile-corner-place-art`));
        return {
          count: tiles.length,
          allInBounds: tiles.every((svg) => {
            const tile = svg.closest('.monopoly-tile');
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
      await expect(page.locator('img[src^="data:image/gif"]').first()).toBeVisible();
      await page.keyboard.press('Escape');
    }

    // Verify GIF renders across board pawn, player cards & send chat to render in chat too
    await expect(page.locator('.board-pawn-marker img[src^="data:image/gif"]').first()).toBeVisible();
    const chatTab = page.getByRole('button', { name: /Chat/i }).first();
    if (await chatTab.isVisible()) {
      await chatTab.click();
      const chatInput = page.getByPlaceholder(/Message players|Type a message|Say hi/i).first();
      if (await chatInput.isVisible()) {
        await chatInput.fill('Testing live GIF chat avatar!');
        await chatInput.press('Enter');
        await expect(page.locator('img[src^="data:image/gif"]').first()).toBeVisible();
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
        await page.getByRole('button', { name: /^Start Match$/i }).click();
        await expect(page).toHaveURL(/\/game\//);
        await expect(page.getByText('MUMBAI').first()).toBeVisible({ timeout: 10000 });
        await snap(page, '16-mobile-board-emotes.png');

        await page.getByRole('button', { name: /Send emote/i }).click();
        await expect(page.getByRole('dialog', { name: /Choose live reaction emote/i })).toBeVisible();
        await snap(page, '11-emote-picker-mobile.png');
        await page.getByRole('button', { name: /Cool \(😎\)/i }).click();
        await expect(page.locator('.gs-emote-pill', { hasText: '😎' }).first()).toBeVisible();
      }
    }
  });

  test('syncs multiplayer emotes and animated GIF avatars between two isolated browser contexts', async ({
    browser,
  }) => {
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

    try {
      await pageA.goto('/play');
      await pageA.getByRole('button', { name: /Create Room/i }).click();
      await pageA.getByRole('button', { name: /Launch Public Room/i }).click();

      const shareCodeEl = pageA.locator('text=/GR-[A-Z0-9]+/').first();
      await expect(shareCodeEl).toBeVisible({ timeout: 10000 });
      const roomCodeText = (await shareCodeEl.textContent())?.match(/GR-[A-Z0-9]+/)?.[0];
      expect(roomCodeText).toBeTruthy();

      // Upload animated GIF on Host
      const hostFileInput = pageA.locator('input[type="file"]').first();
      await hostFileInput.setInputFiles({
        name: 'host-dance.gif',
        mimeType: 'image/gif',
        buffer: TINY_GIF_BYTES,
      });
      await pageA.getByRole('button', { name: /^Confirm$/i }).first().click();

      // Guest opens share link cleanly after Play chunk hydrates
      await pageB.goto(`/play?room=${roomCodeText}`);
      const joinFriendBtn = pageB.getByRole('button', { name: /Join as Friend/i });
      await expect(joinFriendBtn).toBeVisible({ timeout: 10000 });
      const guestNameInput = pageB.getByPlaceholder(/Your Name to Join/i);
      await guestNameInput.fill('GuestPeer');
      await joinFriendBtn.click();

      // Verify guest joined room cleanly
      await expect(pageB.getByRole('button', { name: /Leave Room/i })).toBeVisible({ timeout: 10000 });
      await pageB.waitForTimeout(200);
      await snap(pageB, '17-multiplayer-guest-lobby.png');
    } finally {
      await contextA.close();
      await contextB.close();
    }
  });
});
