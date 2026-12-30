// Coming back to a game after a break: the welcome card, the step reminders that fold once read,
// the "How to play" guide, the markers drawn like the pieces, and a retreat in the Mahdi mode.

import { expect, test, type Page } from '@playwright/test';
import { AREAS } from '../src/engine/board';
import { airZonesConnectedToSector, harkonnenNeighbors } from '../src/engine/movement';
import { newGameState } from '../src/engine/newGame';
import type { GameState } from '../src/engine/state';
import { STORAGE_KEY } from '../src/ui/persistence';
import { openSheet, takeLosses } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
const game = (edit: (s: GameState) => void = () => {}): GameState => {
  const s = newGameState();
  Object.assign(s, { phase: 'action_resolution', actionTurn: 'atreides', atreidesObjective: [3, 5, 9], atreidesRoll: { leadership: 1, strategy: 1, mentat: 1, house: 1 } });
  edit(s);
  return s;
};
async function open(page: Page, s: GameState, extra: Record<string, string> = {}) {
  await page.goto('/');
  await page.evaluate(([k, json, x]) => {
    localStorage.clear();
    localStorage.setItem(k, json);
    for (const [a, b] of Object.entries(x)) localStorage.setItem(a, b);
  }, [STORAGE_KEY, JSON.stringify(s), extra] as const);
  await page.reload();
}
const away = (days: number) => ({ 'dwfa.sitting.v1': JSON.stringify({ last: Date.now() - days * DAY, seen: ['turn'] }) });
const saved = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY) as Promise<GameState>;

for (const [name, width, height] of [['iPad', 1180, 820], ['phone', 390, 844]] as const) {
  test(`after days away the game welcomes you back, once (${name})`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page, game((s) => { s.tracks.prescience = [2, 0, 0]; }), away(5));
    const card = page.getByTestId('welcome-back');
    await expect(card).toContainText('5 days ago');
    await expect(card).toContainText('Kwisatz Haderach 2 of 3');
    await expect(page.getByTestId('welcome-continue')).toBeInViewport({ ratio: 1 });
    await card.getByRole('button', { name: 'How to play' }).click();
    await page.keyboard.press('Escape');
    await page.getByTestId('welcome-continue').click();
    await expect(card).toHaveCount(0);
    // The step explains itself again, then folds to one line.
    await expect(page.getByTestId('step-reminder')).toContainText('Any die');
    await page.reload();
    await expect(card).toHaveCount(0);
    await expect(page.getByText('Any die', { exact: true })).toHaveCount(0);
  });
}

test('no welcome card after a short pause, or with reminders off', async ({ page }) => {
  await open(page, game(), away(1 / 24));
  await expect(page.getByTestId('open-guide')).toBeVisible();
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);
  await open(page, game(), { ...away(5), 'dwfa.reminders': 'off' });
  await expect(page.getByTestId('open-guide')).toBeVisible();
  await expect(page.getByTestId('welcome-back')).toHaveCount(0);
});

test('the guide finds a rule and shows the six markers as on the table', async ({ page }) => {
  await open(page, game());
  await page.getByTestId('open-guide').click();
  const markers = page.getByTestId('guide-markers');
  await markers.locator('summary').click();
  for (const m of ['choam', 'spacing_guild', 'landsraad', 'kwisatz', 'sand_dwellers', 'jihad']) await expect(markers.locator(`[data-mark="${m}"]`).first()).toBeVisible();
  await page.getByLabel('Search the rules').fill('coriolis');
  await expect(page.getByTestId('guide-rules')).toContainText(/storm/i);
  await expect(markers).toHaveCount(0);
});

test('the three prescience dials fit on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, game());
  await openSheet(page, 'Atreides');
  const jihad = page.locator('.presc-dials .dial.red');
  await jihad.scrollIntoViewIfNeeded();
  await expect(jihad).toBeInViewport({ ratio: 1 });
});

test('a marker that drops starts its Ban, above the bottom row too', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await open(page, game((s) => {
    s.phase = 'spice_harvesting';
    s.vehicles = [];
    s.spice = { markers: { choam: 1, spacing_guild: 2, landsraad: 3 }, spiceReserve: 1, activeBans: [] };
  }));
  await page.getByRole('button', { name: '+', exact: true }).first().click(); // 1 + the reserve keeps 1 marker
  await expect(page.locator('.pp-marker', { hasText: 'Landsraad' })).toContainText('stays on row 3');
  await expect(page.locator('.pp-marker', { hasText: 'CHOAM' })).toContainText('down to row 2, Ban');
  await page.getByRole('button', { name: /Apply harvest/ }).click();
  await expect(page.getByTestId('spice-report')).toContainText('its Ban is active');
  expect([...(await saved(page)).spice.activeBans].sort()).toEqual(['choam', 'spacing_guild']);
  // The full sheet can correct a Ban by hand.
  await openSheet(page, 'Harkonnen');
  await page.getByRole('button', { name: 'CHOAM Ban' }).click();
  expect((await saved(page)).spice.activeBans).toEqual(['spacing_guild']);
});

test('you can retreat after a round when the Harkonnen attack', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await open(page, game((s) => {
    const units = (regular: number) => ({ regular, elite: 0, special_elite: 0 });
    s.actionTurn = 'harkonnen';
    s.targetSietchId = 'gara_kulon';
    s.sandworms = [];
    s.wormsigns = [];
    s.sietches = s.sietches.map((x) => (x.area === 'gara_kulon' ? { ...x, revealed: true, rank: 2 } : x));
    s.legions = [
      { faction: 'harkonnen', area: 's1_11', units: units(6), deploymentTokens: 0, leaders: [{ kind: 'generic', faction: 'harkonnen' }] },
      { faction: 'atreides', area: 'gara_kulon', units: units(3), deploymentTokens: 0, leaders: [] },
    ];
  }));
  await page.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await page.locator('.dc-battle').click();
  await page.getByRole('button', { name: /Begin battle/ }).click();
  await expect(page.getByTestId('bs-retreat-open')).toHaveCount(0); // not before a round is fought
  await page.getByLabel('Swords +1').first().click();
  await page.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  await page.getByTestId('bs-retreat-open').click();
  await page.getByTestId('bs-retreat').locator('.at-tools button').first().click();
  // Everything that moves is listed before it is applied.
  await expect(page.getByTestId('bs-retreat-plan')).toContainText('You: move 2 Regulars from Gara Kulon to');
  await expect(page.getByTestId('bs-retreat-plan')).toContainText('Remove the destroyed sietch from Gara Kulon.');
  await page.getByTestId('bs-retreat-plan').getByRole('button', { name: 'Retreat' }).click();
  const s = await saved(page);
  expect(s.legions.find((l) => l.faction === 'harkonnen')?.area).toBe('gara_kulon');
  expect(s.legions.find((l) => l.faction === 'atreides')?.units.regular).toBe(2);
  expect(s.sietches.find((x) => x.area === 'gara_kulon')?.destroyed).toBe(true);
});

test('closing a Harkonnen battle keeps their attack to resolve, and their ornithopter', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const next = harkonnenNeighbors('gara_kulon');
  const from = next.flatMap((a) => [...harkonnenNeighbors(a)]).find((a) => a !== 'gara_kulon' && !next.includes(a))!;
  await open(page, game((s) => {
    const units = (regular: number) => ({ regular, elite: 0, special_elite: 0 });
    s.actionTurn = 'harkonnen';
    s.targetSietchId = 'gara_kulon';
    s.sandworms = [];
    s.wormsigns = [];
    s.vehicles = [{ type: 'ornithopter', location: airZonesConnectedToSector(AREAS[from].sector)[0] }];
    s.sietches = s.sietches.map((x) => (x.area === 'gara_kulon' ? { ...x, revealed: true, rank: 1 } : x));
    s.legions = [
      { faction: 'harkonnen', area: from, units: units(6), deploymentTokens: 0, leaders: [{ kind: 'generic', faction: 'harkonnen' }] },
      { faction: 'atreides', area: 'gara_kulon', units: units(1), deploymentTokens: 0, leaders: [] },
    ];
  }));
  await page.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await page.locator('.dc-battle').click();
  await page.locator('.battle-screen .bs-close').click();
  expect((await saved(page)).vehicles).toHaveLength(1);
  // Their action is still there; fought to the end, it takes the ornithopter.
  await page.locator('.dc-battle').click();
  await page.getByRole('button', { name: /Begin battle/ }).click();
  await page.getByLabel('Swords +1').first().click();
  await page.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  await page.getByRole('button', { name: 'Apply to the game' }).click();
  await expect(page.locator('.dc-battle')).toHaveCount(0);
  const s = await saved(page);
  expect(s.vehicles).toHaveLength(0);
  expect(s.sietches.find((x) => x.area === 'gara_kulon')?.destroyed).toBe(true);
});

test('a card that orders an attack waits until it is fought: the Emperor joins, the legion walks up, the battle opens as a surprise', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  const units = (regular: number, elite = 0, special_elite = 0) => ({ regular, elite, special_elite });
  const leader = (faction: 'harkonnen' | 'atreides', name?: string) => (name ? { kind: 'named' as const, faction, name } : { kind: 'generic' as const, faction });
  await open(page, game((s) => {
    s.actionTurn = 'harkonnen';
    s.targetSietchId = 'hobars_gap';
    s.sandworms = [];
    s.wormsigns = [];
    s.vehicles = [{ type: 'ornithopter', location: 'az5' }];
    s.sietches = s.sietches.map((x) => (x.area === 'hobars_gap' ? { ...x, revealed: true, rank: 3 } : x));
    s.harkonnenReserve = { ...s.harkonnenReserve, namedLeaders: [] };
    s.legions = [
      { faction: 'harkonnen', area: 's6_1', units: units(3, 2, 1), deploymentTokens: 0, leaders: [leader('harkonnen'), leader('harkonnen', 'Feyd-Rautha')] },
      { faction: 'harkonnen', area: 's8_4', units: units(2), deploymentTokens: 0, leaders: [leader('harkonnen', 'Emperor Shaddam IV')] },
      { faction: 'atreides', area: 'hobars_gap', units: units(1), deploymentTokens: 0, leaders: [leader('atreides')] },
    ];
  }));
  await page.locator('.g-dice').getByRole('button', { name: 'Mentat' }).click();
  await page.locator('#mentat-card').selectOption('rage_overcame_shaddam_iv_c');
  await page.getByRole('button', { name: /^Apply 2 auto steps/ }).click();
  const fight = page.getByTestId('card-fight');
  await expect(fight).toContainText('Attack the sietch in Hobars Gap');
  await expect(page.locator('#mentat-card')).toHaveCount(0); // the next card waits
  // Closing the battle screen keeps the attack.
  await fight.getByRole('button', { name: /To battle/ }).click();
  const bs = page.locator('.battle-screen');
  await expect(bs.locator('.bs-surprise input')).toBeChecked();
  await bs.locator('.bs-close').click();
  await fight.getByRole('button', { name: /To battle/ }).click();
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  await page.getByLabel('Swords +1').first().click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  await bs.getByRole('button', { name: 'Apply to the game' }).click();
  await expect(fight).toHaveCount(0);
  await expect(page.locator('.mentat-play')).toContainText('Card 2 of 2');
  const s = await saved(page);
  expect(s.vehicles).toHaveLength(1); // walked up: no Ornithopter needed (p39)
  const legion = s.legions.find((l) => l.area === 'hobars_gap')!;
  expect(legion.faction).toBe('harkonnen');
  expect(legion.leaders.map((l) => l.name)).toContain('Emperor Shaddam IV');
});

test('a battle says what to change on the table, you choose your losses, and the log keeps it', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await open(page, game((s) => {
    s.actionTurn = 'harkonnen';
    s.targetSietchId = 'gara_kulon';
    s.harvestingSector = 's3';
    s.sandworms = [];
    s.wormsigns = [];
    s.sietches = s.sietches.map((x) => (x.area === 'gara_kulon' ? { ...x, revealed: true, rank: 2 } : x));
    s.legions = [
      { faction: 'harkonnen', area: 's1_11', units: { regular: 2, elite: 3, special_elite: 1 }, deploymentTokens: 0, leaders: [{ kind: 'generic', faction: 'harkonnen' }] },
      { faction: 'atreides', area: 'gara_kulon', units: { regular: 1, elite: 1, special_elite: 0 }, deploymentTokens: 0, leaders: [{ kind: 'named', faction: 'atreides', name: 'Stilgar' }] },
    ];
  }));
  await page.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await page.locator('.dc-battle').click();
  await page.getByRole('button', { name: /Begin battle/ }).click();
  const bs = page.locator('.battle-screen');
  const hk = bs.locator('.bs-rollrow.harkonnen');
  const at = bs.locator('.bs-rollrow.atreides');
  await hk.getByRole('button', { name: 'Swords +1' }).click();
  await at.getByRole('button', { name: 'Swords +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  const losses = page.getByTestId('bs-losses');
  await expect(losses).toContainText('Harkonnen, 1 Hit: replace 1 Elite with 1 Regular in');
  // An Elite hit once becomes a Regular; it does not leave the board.
  await expect(losses).toContainText('Replace 1 Elite with 1 Regular in Gara Kulon.');
  // A mistyped die: back, and nothing was applied.
  await losses.getByRole('button', { name: /Change the dice/ }).click();
  await expect(bs.locator('.bs-col.atreides')).toContainText('1 Elite');
  await bs.getByRole('button', { name: 'Apply round' }).click();
  // Lose the Regular instead. Only exactly 1 Hit is accepted.
  await losses.getByRole('button', { name: 'Choose others' }).click();
  await losses.getByRole('button', { name: 'Elite +1', exact: true }).click();
  await expect(losses.getByRole('button', { name: 'Take these losses' })).toBeDisabled();
  await losses.getByRole('button', { name: 'Regular −1', exact: true }).click();
  await losses.getByRole('button', { name: 'Regular −1', exact: true }).click();
  await losses.getByRole('button', { name: 'Take these losses' }).click();
  await expect(bs.locator('.bs-col.atreides')).toContainText('1 Elite');
  await expect(bs.locator('.bs-col.atreides')).not.toContainText('Regular');

  for (let i = 0; i < 3; i++) await hk.getByRole('button', { name: 'Swords +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  const out = page.getByTestId('bs-outcome');
  await expect(out).toContainText('Harkonnen: move');
  await expect(out).toContainText('Remove the destroyed sietch from Gara Kulon.');
  const target = /New Target Sietch: ([^.]+)\./.exec(await out.innerText())![1];
  await out.getByRole('button', { name: 'Apply to the game' }).click();

  // The log line opens to the same list, also after a reload.
  await page.reload();
  await page.getByRole('button', { name: /Continue|Back to the game|Carry on/ }).first().click({ timeout: 2000 }).catch(() => {});
  await openSheet(page, 'Log');
  const line = page.locator('.chron-more').first();
  await expect(line.locator('.report')).toBeHidden();
  await line.locator('summary').click();
  await expect(line.locator('.report')).toContainText('Round 1');
  await expect(line.locator('.report')).toContainText('Atreides, 1 Hit: remove 1 Regular from Gara Kulon.');
  await expect(line.locator('.report')).toContainText(`New Target Sietch: ${target}.`);
  await page.screenshot({ path: 'test-results/log-battle.png' });
});
