// Muad'Dib: you play the Harkonnen and the app plays the Atreides. Set-up, a bot turn, a battle that
// asks for rolls and losses (surviving a reload), and the way back to the Mahdi mode.

import { expect, test } from '@playwright/test';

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
  await page.getByRole('button', { name: 'Place Vehicles →' }).click();
  await page.getByRole('button', { name: 'Roll the dice →' }).click();
  for (const f of ['Mentat', 'Mentat', 'House', 'House']) await page.getByLabel(`Bot ${f} +1`).click();
  for (const f of ['Leadership', 'Leadership', 'Leadership', 'Strategy', 'Strategy', 'Strategy', 'Mentat', 'Mentat']) await page.getByLabel(`Your ${f} +1`).click();
  await page.getByRole('button', { name: 'Start the actions →' }).click();
  await expect(page.getByText("The bot's turn", { exact: true }).first()).toBeVisible();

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
  const botDice = Number(/Bot: roll (\d)/.exec(await battle.innerText())![1]);
  await page.getByLabel('Bot Swords +1').click();
  for (let i = 1; i < botDice; i++) await page.getByLabel('Bot Specials +1').click();
  for (let i = 0; i < 6; i++) await page.getByLabel('Your Swords +1').click();
  await page.getByRole('button', { name: 'Work out the Hits' }).click();
  await page.getByRole('button', { name: 'Take these losses' }).click();
  await expect(page.getByTestId('muad-lines')).toContainText('Remove the destroyed Sietch from Gara Kulon');
  await page.getByTestId('muad-done').click();
  await expect(page.locator('.rb-tracks')).toContainText('1/10');

  await page.getByTestId('muad-dice').getByRole('button').first().click();
  await expect(page.getByText("The bot's turn", { exact: true }).first()).toBeVisible();

  await page.getByTestId('menu-more').click();
  await page.getByTestId('to-mahdi').click();
  await page.getByRole('button', { name: 'Set up a Mahdi game' }).click();
  await expect(page.getByTestId('setup-flow')).toBeVisible();
});
