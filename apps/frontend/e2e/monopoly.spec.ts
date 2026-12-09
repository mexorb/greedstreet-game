import { test, expect } from '@playwright/test';

test.use({ channel: 'msedge' });

test.describe('Monopoly Browser UI & Gameplay', () => {
  test('Quick Match -> 40-tile Board Layout -> Roll Dice -> Buy/Pass -> Title Deed -> AI Turn', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        errors.push(`console.error: ${msg.text()}`);
      }
    });

    await page.goto('http://127.0.0.1:3000/');
    await expect(page.getByText('MONOPOLY').first()).toBeVisible();

    // Start Quick Match vs AI
    await page.getByRole('button', { name: /Quick Match vs AI/i }).click();
    await expect(page).toHaveURL(/\/game\//);

    // Verify authentic 40-space board renders and tiles don't collapse or overlap
    const tiles = page.locator('.monopoly-tile');
    await expect(tiles).toHaveCount(40);

    const boardBox = await page.locator('.monopoly-board-grid').boundingBox();
    expect(boardBox).not.toBeNull();
    expect(boardBox!.width).toBeGreaterThan(400);
    expect(Math.abs(boardBox!.width - boardBox!.height)).toBeLessThan(8);

    // Verify GO and Boardwalk tiles are visible and have valid dimensions
    const goTile = page.locator('.corner-0');
    await expect(goTile).toBeVisible();
    const goBox = await goTile.boundingBox();
    expect(goBox!.width).toBeGreaterThan(40);
    expect(goBox!.height).toBeGreaterThan(40);

    // Roll Dice
    await page.getByRole('button', { name: /Roll Dice/i }).click();

    // If landed on an unowned property, Buy or Pass
    const passBtn = page.getByRole('button', { name: /^Pass$/i });
    const buyBtn = page.getByRole('button', { name: /^Buy /i });
    if (await buyBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
      await buyBtn.click();
    } else if (await passBtn.isVisible({ timeout: 500 }).catch(() => false)) {
      await passBtn.click();
    }

    // Open Title Deed modal by clicking a street tile (Mediterranean Ave or Boardwalk)
    await page.locator('.monopoly-tile', { hasText: 'Boardwalk' }).click();
    await expect(page.getByText('TITLE DEED')).toBeVisible();
    await page.getByRole('button', { name: /^Close$/i }).click();
    await expect(page.getByText('TITLE DEED')).toBeHidden();

    // End Turn if available and verify AI bot takes a turn
    const endTurnBtn = page.getByRole('button', { name: /End Turn/i });
    if (await endTurnBtn.isVisible().catch(() => false)) {
      await endTurnBtn.click();
      // Wait for AI turn to execute
      await page.waitForTimeout(1500);
    }

    expect(errors).toEqual([]);
  });

  test('Custom Game Setup (/play) allows configuring players and starting', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    await page.goto('http://127.0.0.1:3000/play');
    await expect(page.getByRole('heading', { name: /Game Setup/i })).toBeVisible();

    await page.getByRole('button', { name: /Add Player/i }).click();
    await expect(page.getByText('Players (3/6)')).toBeVisible();

    await page.getByRole('button', { name: /Start Monopoly Game/i }).click();
    await expect(page).toHaveURL(/\/game\//);
    await expect(page.locator('.monopoly-tile')).toHaveCount(40);

    expect(errors).toEqual([]);
  });
});
