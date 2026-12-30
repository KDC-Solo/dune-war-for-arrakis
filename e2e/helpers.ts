// Shared journeys: starting a new game through the setup flow, and handing the action-phase turn
// to the Harkonnen so their die faces show.

import { expect, type Page } from '@playwright/test';

const MENU_KEY = { Harkonnen: 'hk', Atreides: 'at', Log: 'log', More: 'more' } as const;

/**
 * Open one of the four sheets: from the bottom dock on a phone, or — beside the docked task panel
 * on a wide screen — by folding open its row in the sheets menu and following "full sheet".
 */
export async function openSheet(page: Page, name: keyof typeof MENU_KEY) {
  await page.locator('[data-testid="side-menu"]:visible, .dock:visible').first().waitFor();
  const dock = page.locator('.dock').getByRole('button', { name, exact: true });
  if (await dock.isVisible()) {
    await dock.click();
    return;
  }
  const key = MENU_KEY[name];
  const row = page.getByTestId(`menu-${key}`);
  if ((await row.getAttribute('aria-expanded')) !== 'true') await row.click();
  await page.getByTestId(`menu-${key}-full`).click();
}

/** Start a new game: the opening choice on a first visit, else More → New game (confirmed). */
export async function openNewGame(page: Page) {
  const opening = page.getByTestId('start-mahdi');
  if (await opening.isVisible().catch(() => false)) {
    await opening.click();
  } else {
    await openSheet(page, 'More');
    await page.getByTestId('new-mahdi').click();
    await page.getByRole('button', { name: 'Set up a new game', exact: true }).click();
  }
  await expect(page.getByTestId('setup-flow')).toBeVisible();
}

/**
 * The new-game setup flow (p14–15): steps through the instructions, entering 2 Regulars per
 * settlement and the 3 objective scores where those steps ask. Stops on the last step unless
 * `start` (then "Start Round 1" begins round 1).
 */
export async function completeSetupFlow(page: Page, goal = '2', { start = true } = {}) {
  const flow = page.getByTestId('setup-flow');
  await expect(flow).toBeVisible();
  const next = flow.getByRole('button', { name: 'Next →' });
  for (let i = 0; i < 8; i++) {
    if (await flow.getByRole('button', { name: 'Start Round 1' }).isVisible().catch(() => false)) break;
    const rows = flow.locator('.garrison-entry tbody tr');
    if (await rows.first().isVisible().catch(() => false)) {
      for (let r = 0; r < (await rows.count()); r++) {
        const plus = rows.nth(r).getByRole('button', { name: /Regular \+1/ });
        await plus.click();
        await plus.click();
      }
    }
    const goals = flow.locator('.obj-inputs input');
    if (await goals.first().isVisible().catch(() => false)) {
      for (let g = 0; g < (await goals.count()); g++) await goals.nth(g).fill(goal);
    }
    await next.click();
  }
  if (start) {
    await flow.getByRole('button', { name: 'Start Round 1' }).click();
    await expect(flow).toBeHidden();
  }
}

/**
 * The action phase opens on your (Atreides) turn. Hand the turn to the Harkonnen — "Done on the
 * table" (spends 1 die) or "Pass" once your dice are gone — so their die faces show. No-op when
 * the faces already show or the phase is over.
 */
export async function harkonnenTurn(page: Page) {
  const dice = page.locator('.g-dice');
  if (await dice.isVisible().catch(() => false)) return;
  const pass = page.getByTestId('at-pass');
  if (!(await pass.isVisible().catch(() => false))) {
    // Narrow screens fold your turn to the strip: open it to reach the pass button.
    const strip = page.locator('.tp-title');
    if (await strip.isVisible().catch(() => false)) await strip.click();
  }
  if (!(await pass.isVisible().catch(() => false))) return;
  await pass.click();
  // With Desert Power open, "Done on the table" asks whether a die was used.
  const usedDie = page.getByTestId('at-pass-die');
  if (await usedDie.isVisible().catch(() => false)) await usedDie.click();
  await expect(dice).toBeVisible();
}

/** Open the folded turn strip (narrow screens) so the whole panel shows. */
export async function unfoldPanel(page: Page) {
  const strip = page.locator('.tp-title');
  if (await strip.isVisible().catch(() => false)) await strip.click();
}

/** End the action phase ("Actions done" — a side door until the Harkonnen dice are spent). */
export async function actionsDone(page: Page) {
  const btn = page.getByRole('button', { name: /Actions done/ });
  if (!(await btn.isVisible().catch(() => false))) await unfoldPanel(page);
  await btn.click();
}

/** After "Apply round": take the losses it lists off the board (the suggested ones for your legion). */
export async function takeLosses(page: Page) {
  await page.getByTestId('bs-losses').getByRole('button', { name: /^(Take these losses|Continue)$/ }).click();
}
