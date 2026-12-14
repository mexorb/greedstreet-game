import { test, expect } from '@playwright/test';

test.describe('GREEDSTREET Web Application', () => {
  test('renders GREEDSTREET landing page, opens Rulebook, and exposes manifest + SW', async ({
    page,
    request,
  }) => {
    await page.goto('/');

    await expect(page).toHaveTitle(/GREEDSTREET/i);
    await expect(page.getByRole('heading', { name: /GREEDSTREET/i }).first()).toBeVisible();

    const playNowLink = page.getByRole('link', { name: /PLAY NOW/i }).first();
    await expect(playNowLink).toBeVisible();

    const howToPlayBtn = page.getByRole('button', { name: /HOW TO PLAY/i }).first();
    await howToPlayBtn.click();
    await expect(
      page.getByRole('heading', { name: /Rulebook|How to Play/i }).first()
    ).toBeVisible();

    // Close rulebook via Escape
    await page.keyboard.press('Escape');

    const swRes = await request.get('/sw.js');
    expect(swRes.ok()).toBe(true);
    const manifestRes = await request.get('/manifest.webmanifest');
    expect(manifestRes.ok()).toBe(true);
  });

  test('navigates to Match Setup, starts Solo vs AI match, rolls dice, and opens/closes Settings cleanly', async ({
    page,
  }) => {
    await page.goto('/play');

    await expect(page.getByText(/Solo vs AI|Online Quick Match/i).first()).toBeVisible();

    const startBtn = page.getByRole('button', { name: /^Start Match$/i });
    await expect(startBtn).toBeVisible();
    await startBtn.click();

    await expect(page).toHaveURL(/\/game\//);

    // Center board ROLL DICE control becomes visible and interactive on human turn
    const rollBtn = page.getByRole('button', { name: /ROLL DICE/i });
    await expect(rollBtn).toBeVisible({ timeout: 10000 });
    await rollBtn.click();

    // After rolling, either END TURN, ROLL AGAIN, BUY, or a board card action appears
    await expect(
      page.locator('button:has-text("END TURN"), button:has-text("ROLL"), button:has-text("BUY"), button:has-text("Pass")').first()
    ).toBeVisible({ timeout: 10000 });

    // Settings modal opens and dismisses via Escape cleanly without orphaned overlay
    const settingsBtn = page.getByRole('button', { name: /Settings/i }).first();
    if (await settingsBtn.isVisible()) {
      await settingsBtn.click();
      await expect(page.getByText(/Game Settings/i)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByText(/Game Settings/i)).toBeHidden();
    }
  });

  test('renders mobile viewport cleanly without horizontal overflow', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/play');
    await expect(page.getByRole('button', { name: /^Start Match$/i })).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(4);
  });
});
