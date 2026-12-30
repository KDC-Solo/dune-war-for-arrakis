// Muad'Dib: you play the Harkonnen and the app plays the Atreides. Set-up, a bot turn, a battle that
// asks for rolls and losses (surviving a reload), and the way back to the Mahdi mode.

import { expect, test } from '@playwright/test';
import { openSheet } from './helpers';

test("a Muad'Dib game: set-up, the bot's turn, an attack of yours", async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/');
  await page.getByTestId('start-muad').click();
  await page.getByRole('button', { name: 'Next →' }).click();
  const plus = page.locator('.garrison-entry').getByRole('button', { name: /Regular \+1/ });
  for (let i = 0; i < (await plus.count()); i++) await plus.nth(i).click();
  await page.getByRole('button', { name: 'Next →' }).click();
  await page.getByTestId('muad-secret').click();
  await page.getByRole('button', { name: 'Start Round 1' }).click();
  await page.getByRole('button', { name: 'Place vehicles →' }).click();
  await page.getByRole('button', { name: 'Roll the dice →' }).click();
  for (const f of ['Mentat', 'Mentat', 'House', 'House']) await page.getByLabel(`Bot ${f} +1`).click();
  for (const f of ['Leadership', 'Leadership', 'Leadership', 'Strategy', 'Strategy', 'Strategy', 'Mentat', 'Mentat']) await page.getByLabel(`Your ${f} +1`).click();
  await page.getByRole('button', { name: 'Start the actions →' }).click();
  await expect(page.locator('.tp-kicker', { hasText: 'Atreides turn' })).toBeVisible();

  // Your turn, with a Legion beside a Sietch.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('dwfa.state.v1')!);
    Object.assign(s.muad, { stage: 'you', job: null, answers: [] });
    s.legions.push({ faction: 'harkonnen', area: 's1_11', units: { regular: 6, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] });
    localStorage.setItem('dwfa.state.v1', JSON.stringify(s));
  });
  await page.reload();
  await page.locator('[data-area="gara_kulon"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Attack from/ }).click();
  await page.getByRole('button', { name: 'Attack', exact: true }).click();
  await page.getByRole('button', { name: 'Rank 1' }).click();
  await page.getByLabel('Regular +1', { exact: true }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.reload();
  const battle = page.getByTestId('mq-battle');
  // The battle screen can be put aside for the map, and comes back.
  await page.getByRole('button', { name: 'See the map' }).click();
  await expect(battle).toBeHidden();
  await page.getByRole('button', { name: 'Back to the battle →' }).click();
  const botDice = Number(/Roll (\d) Atreides/.exec(await battle.innerText())![1]);
  await page.getByLabel('Bot Swords +1').click();
  for (let i = 1; i < botDice; i++) await page.getByLabel('Bot Specials +1').click();
  for (let i = 0; i < 6; i++) await page.getByLabel('Your Swords +1').click();
  await page.getByRole('button', { name: 'Apply round' }).click();
  await page.getByRole('button', { name: 'Take these losses' }).click();
  await expect(page.getByTestId('muad-lines')).toContainText('Remove the destroyed sietch from Gara Kulon');
  await page.getByTestId('muad-done').click();
  await expect(page.locator('.rb-tracks')).toContainText('1/10');

  await page.getByTestId('muad-dice').getByRole('button').first().click();
  await expect(page.locator('.tp-kicker', { hasText: 'Atreides turn' })).toBeVisible();

  await openSheet(page, 'More');
  await page.getByTestId('new-mahdi').click();
  await page.getByRole('button', { name: 'Set up a new game', exact: true }).click();
  await expect(page.getByTestId('setup-flow')).toBeVisible();
});

test('both modes share one frame: round track, step title, folding menu, victory screen', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  for (const mode of ['start-mahdi', 'start-muad']) {
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.getByTestId(mode).click();
    await expect(page.locator('.rb-phase')).toHaveText(['Setup', 'Vehicles', 'Actions', 'Hazards', 'Spice', 'End']);
    await expect(page.locator('.guide .tp-kicker')).toContainText('New game · step 1 of');
    await expect(page.locator('.sf-dots .current')).toHaveCount(1);
    for (const key of ['hk', 'at', 'log', 'more']) {
      const row = page.getByTestId(`menu-${key}`);
      await row.click();
      await expect(row).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByTestId(`menu-${key}-full`)).toBeVisible();
    }
    await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('dwfa.state.v1')!);
      s.tracks.supremacy = 10;
      if (s.muad) s.muad.stage = 'over';
      localStorage.setItem('dwfa.state.v1', JSON.stringify(s));
    });
    await page.reload();
    await expect(page.locator('.victory')).toContainText('Arrakis Belongs to the Baron');
    await page.getByRole('button', { name: 'Review the board' }).click();
    await expect(page.locator('.guide .g-now')).toHaveText('The Baron rules Arrakis.');
  }
});

test('the bot detonates the Family Atomics at step 8: the steps say so and the map shows it', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await page.goto('/');
  await page.getByTestId('start-muad').click();
  await page.getByRole('button', { name: 'Next →' }).click();
  const plus = page.locator('.garrison-entry').getByRole('button', { name: /Regular \+1/ });
  for (let i = 0; i < (await plus.count()); i++) await plus.nth(i).click();
  await page.getByRole('button', { name: 'Next →' }).click();
  await page.getByTestId('muad-secret').click();
  await page.getByRole('button', { name: 'Start Round 1' }).click();
  await expect(page.getByRole('button', { name: 'Place vehicles →' })).toBeVisible();
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('dwfa.state.v1')!);
    s.atreidesObjective = [9, 9, 9];
    s.tracks.prescience = [8, 4, 3];
    s.legions.push({ faction: 'harkonnen', area: 'rimwall_west', units: { regular: 2, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] });
    localStorage.setItem('dwfa.state.v1', JSON.stringify(s));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Place vehicles →' }).click();
  await page.getByRole('button', { name: 'Roll the dice →' }).click();
  for (const f of ['Mentat', 'Mentat', 'House', 'House']) await page.getByLabel(`Bot ${f} +1`).click();
  for (const f of ['Leadership', 'Leadership', 'Leadership', 'Strategy', 'Strategy', 'Strategy', 'Mentat', 'Mentat']) await page.getByLabel(`Your ${f} +1`).click();
  await page.getByRole('button', { name: 'Start the actions →' }).click();
  await expect(page.getByTestId('muad-lines')).toContainText('The Family Atomics go off: cover Rimwall West');
  await expect(page.getByTestId('muad-lines')).toContainText(/Rimwall West .*(→|to) /);
  await page.getByTestId('muad-done').click();
  await expect(page.getByTestId('atomics-mark')).toHaveCount(1);
});
