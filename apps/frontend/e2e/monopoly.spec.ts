import { test, expect } from '@playwright/test';
import path from 'path';

const SCREENSHOT_DIR = process.env.GS_SCREENSHOT_DIR;

test.describe('GREEDSTREET Web Application', () => {
  test('renders GREEDSTREET landing page, opens Rulebook, and exposes manifest + SW', async ({
    page,
    request,
  }) => {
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

  test('defaults new match to India, supports Country Editions, rolls dice, and captures desktop board & selector visuals', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/play');

    await expect(page.getByText(/Country Editions/i).first()).toBeVisible();
    await expect(page.getByText(/City Editions/i).first()).toBeVisible();
    // India is selected by default
    await expect(page.getByRole('button', { name: /India.*Default/i }).first()).toBeVisible();

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'desktop-edition-selector.png'),
        fullPage: false,
      });
    }

    // Select a new country edition (USA) and verify board renders multi-city landmarks
    await page.getByRole('button', { name: /USA/i }).first().click();

    const startBtn = page.getByRole('button', { name: /^Start Match$/i });
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByText('SAN FRANCISCO').first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByText('NEW YORK CITY').first()).toBeVisible();

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'desktop-country-board.png'),
        fullPage: false,
      });
    }

    const rollBtn = page.getByRole('button', { name: /ROLL DICE/i });
    await expect(rollBtn).toBeVisible({ timeout: 10000 });
    await rollBtn.click();

    await expect(
      page
        .locator(
          'button:has-text("END TURN"), button:has-text("ROLL"), button:has-text("BUY"), button:has-text("Pass")'
        )
        .first()
    ).toBeVisible({ timeout: 10000 });

    const settingsBtn = page.getByRole('button', { name: /Settings/i }).first();
    if (await settingsBtn.isVisible()) {
      await settingsBtn.click();
      await expect(page.getByText(/Game Settings/i)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByText(/Game Settings/i)).toBeHidden();
    }
  });

  test('renders mobile viewport cleanly without horizontal overflow and captures mobile board & selector visuals', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play');
    await expect(page.getByRole('button', { name: /^Start Match$/i })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(4);

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'mobile-edition-selector.png'),
        fullPage: false,
      });
    }

    // Default India board launches cleanly on mobile
    await page.getByRole('button', { name: /^Start Match$/i }).click();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.getByText('MUMBAI').first()).toBeVisible({ timeout: 10000 });

    if (SCREENSHOT_DIR) {
      await page.screenshot({
        path: path.join(SCREENSHOT_DIR, 'mobile-country-board.png'),
        fullPage: false,
      });
    }
  });
});
