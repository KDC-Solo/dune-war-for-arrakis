// Mobile (phone-portrait, touch) journeys — runs under the `mobile` Playwright project
// (390×844, isMobile, hasTouch). The PWA's real table form factor: everything must work by
// tap and never scroll sideways.

import { test, expect, type Page } from '@playwright/test';
import { newGameState } from '../src/engine/newGame';
import type { GameState } from '../src/engine/state';
import { STORAGE_KEY } from '../src/ui/persistence';
import { openNewGame, completeSetupFlow, harkonnenTurn, actionsDone, takeLosses } from './helpers';

// Track-milestone alerts (supremacy / prescience steps) pop up mid-flow; acknowledge them
// whenever they get in the way, as a player at the table would.
test.beforeEach(async ({ page }) => {
  const alerts = page.getByTestId('track-alerts');
  await page.addLocatorHandler(alerts, async () => {
    // Alerts show one at a time; clear the whole queue.
    while (await alerts.isVisible()) await alerts.getByRole('button', { name: /^Done/ }).click();
  });
});

async function seed(page: Page, state: GameState) {
  await page.addInitScript(
    ([key, json]) => {
      localStorage.setItem(key, json);
      localStorage.setItem('dwfa.v2.welcomed', 'yes');
    },
    [STORAGE_KEY, JSON.stringify(state)] as const,
  );
}

/** The page must never scroll horizontally on a phone. */
async function expectNoSidewaysScroll(page: Page, where: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `horizontal overflow at ${where}`).toBeLessThanOrEqual(1);
}

test('mobile: a full round plays through the guide bar without sideways scroll', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  await openNewGame(page);
  await expect(page.locator('.rb-round')).toHaveText('R1');
  await completeSetupFlow(page, '2', { start: false });
  await expectNoSidewaysScroll(page, 'fresh game');

  await page.getByRole('button', { name: 'Start Round 1' }).click();
  await page.getByRole('button', { name: /Vehicles placed/ }).click();

  // Your turn opens the phase with the optional roll entry (skipped here). A new game holds 1 Bene
  // Gesserit token, so the first turn stays unfolded with the offer to place it (later turns fold
  // to the turn strip).
  await expect(page.getByTestId('roll-offer')).toBeVisible();
  await expectNoSidewaysScroll(page, 'roll entry');
  await page.getByTestId('roll-skip').click();
  await expect(page.getByTestId('bg-offer')).toBeVisible();
  await expect(page.getByTestId('turn-strip')).toHaveCount(0);
  // The round-at-a-glance block is for the docked panel only; the phone keeps the room for the map.
  await expect(page.getByTestId('round-glance')).toHaveCount(0);
  for (const [i, face] of ['Deployment', 'Mentat', 'House'].entries()) {
    if (i === 1) await expect(page.getByTestId('turn-strip')).toContainText('Your turn · Atreides');
    await harkonnenTurn(page);
    const dieBtn = page.locator('.g-dice').getByRole('button', { name: face });
    if (!(await dieBtn.isEnabled().catch(() => false))) break;
    await dieBtn.click();
    const card = page.locator('.directive-card');
    await expect(card).toBeVisible();
    await expectNoSidewaysScroll(page, `directive (${face})`);
    const confirm = card.getByRole('button', { name: /Confirm/ });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    else await card.getByRole('button', { name: 'Dismiss' }).click();
  }
  await actionsDone(page);

  const worms = page.getByRole('button', { name: /Apply wormsigns|Resolve signs|Continue to storms/ });
  if (await worms.isVisible().catch(() => false)) await worms.click();
  const resolved = page.getByRole('button', { name: /Signs resolved/ });
  if (await resolved.isVisible().catch(() => false)) await resolved.click();
  const storms = page.getByRole('button', { name: 'Apply storms' });
  if (await storms.isVisible().catch(() => false)) await storms.click();
  await expectNoSidewaysScroll(page, 'hazards');
  await page.getByRole('button', { name: /Hazards done/ }).click();
  await page.getByRole('button', { name: /Apply harvest/ }).click();
  await page.getByRole('button', { name: /Continue to round end/ }).click();
  await page.getByRole('button', { name: /Start round 2/ }).click();
  await expect(page.locator('.rb-round')).toHaveText('R2');
  await expectNoSidewaysScroll(page, 'round 2');
});

test('mobile: area sheet and battle screen work by tap and fit the phone', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    ...s.legions,
    {
      faction: 'harkonnen',
      area: 's1_11',
      units: { regular: 4, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    },
  ];
  s.sietches = s.sietches.map((si) => (si.area === 'gara_kulon' ? { ...si, revealed: true, rank: 1 as const } : si));
  await seed(page, s);
  await page.goto('/');

  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await expect(page.locator('.area-sheet')).toBeVisible();
  await expectNoSidewaysScroll(page, 'area sheet');
  // edit panel (steppers + leader chips) must fit too
  await page.locator('.area-sheet .as-legion.atreides').getByRole('button', { name: 'Edit' }).click();
  await expectNoSidewaysScroll(page, 'area edit panel');

  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  const bs = page.locator('.battle-screen');
  await expect(bs).toBeVisible();
  const reveal = bs.getByRole('button', { name: /Reveal & begin/ });
  const begin = bs.getByRole('button', { name: /Begin battle/ });
  if (await reveal.isVisible().catch(() => false)) await reveal.click();
  else await begin.click();
  await expectNoSidewaysScroll(page, 'battle screen');
  await bs.locator('.bs-rollrow.harkonnen').getByRole('button', { name: 'Swords +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  const done = bs.getByRole('button', { name: 'Apply to the game' });
  const apply = bs.getByRole('button', { name: 'Apply round' });
  await expect(done.or(apply).first()).toBeVisible();
  await bs.locator('.bs-close').click();
  await bs.getByTestId('bs-leave').getByRole('button', { name: 'Cancel the attack' }).click();
  await expect(bs).toBeHidden();
});

test('mobile: all four dock sheets open and fit', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  for (const dock of ['Harkonnen', 'Atreides', 'Log', 'More']) {
    await page.getByRole('button', { name: dock, exact: true }).click();
    await expect(page.locator('.sheet')).toBeVisible();
    await expectNoSidewaysScroll(page, `${dock} sheet`);
    await page.locator('.sheet-veil').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('.sheet')).toBeHidden();
  }
});

test('the copyright and "unofficial" notices are on the opening screen and under More, in both modes', async ({ page }) => {
  for (const mode of ['start-mahdi', 'start-muad']) {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByTestId('legal-line')).toContainText('All rights reserved');
    await page.getByTestId(mode).click();
    await page.locator('.dock-btn', { hasText: 'More' }).click();
    const legal = page.getByTestId('legal');
    await expect(legal).toContainText('not affiliated with or endorsed by');
    await legal.locator('summary').click();
    await expect(legal).toContainText('belong to their respective owners');
    await expect(legal).toContainText('uses no cookies');
  }
});
