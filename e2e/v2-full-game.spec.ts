// v2 (board-first UI) end-to-end: the same player journeys as the v1 suite, driven through the
// guide bar / sheets / battle screen. Runs against the default UI (v2 on this branch).

import { test, expect, type Page } from '@playwright/test';
import { newGameState } from '../src/engine/newGame';
import { placeAreas } from '../src/engine/atreidesTurn';
import { emptyLegion, type GameState } from '../src/engine/state';
import { AREAS } from '../src/engine/board';
import { airZonesConnectedToSector } from '../src/engine/movement';
import { STORAGE_KEY } from '../src/ui/persistence';
import { openNewGame, completeSetupFlow, harkonnenTurn, openSheet, takeLosses } from './helpers';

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
    ([key, json]) => localStorage.setItem(key, json),
    [STORAGE_KEY, JSON.stringify(state)] as const,
  );
}

/** Fight the open battle screen to the end with max Harkonnen swords. */
async function runBattle(page: Page) {
  const bs = page.locator('.battle-screen');
  await expect(bs).toBeVisible();
  const reveal = bs.getByRole('button', { name: /Reveal & begin/ });
  const begin = bs.getByRole('button', { name: /Begin battle/ });
  const apply = bs.getByRole('button', { name: 'Apply round' });
  const done = bs.getByRole('button', { name: 'Apply to the game' });

  // An unrevealed sietch demands its rank first (defender adds it to their dice).
  const rank = bs.getByRole('button', { name: 'Rank 2' });
  await expect(rank.or(reveal).or(begin).or(apply).first()).toBeVisible();
  if (await rank.isVisible()) await rank.click();
  await expect(reveal.or(begin).or(apply).first()).toBeVisible();
  if (await reveal.isVisible()) await reveal.click();
  else if (await begin.isVisible()) await begin.click();

  for (let i = 0; i < 8; i++) {
    await expect(apply.or(done).first()).toBeVisible();
    if (await done.isVisible()) break;
    const hk = bs.locator('.bs-rollrow.harkonnen');
    for (let j = 0; j < 6; j++) await hk.getByRole('button', { name: 'Swords +1' }).click();
    await apply.click();
    await takeLosses(page);
  }
  await done.click();
  await expect(bs).toBeHidden();
}

test('v2: a full round plays through the guide bar', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  // First visit: the opening offers a new game or the demo — set up a new game.
  await openNewGame(page);
  await expect(page.locator('.rb-round')).toHaveText('R1');
  await completeSetupFlow(page);

  // Round driver in the task panel.
  await expect(page.locator('.rb-phase.on')).toHaveText('Vehicles');
  // The faceup tactical cards: the panel names the target sietch, and the map marks it with its
  // own crosshair (not a gold instruction mark).
  const tactical = page.getByTestId('round-tactical');
  await expect(tactical).toContainText('target sietch');
  const target = await page.getByTestId('target-reticle').getAttribute('data-target');
  expect(target).toBeTruthy();
  await expect(tactical.locator('.loc-chip').first()).toBeVisible();
  // The revealed prescience cards are entered at the start of the round.
  await page.getByTestId('pc-select-0').selectOption('stunted_worms');
  await page.getByTestId('pc-select-1').selectOption('new_sayyadina');
  await page.getByRole('button', { name: /Vehicles placed/ }).click();

  // The action phase opens on your turn: one primary action, no Harkonnen dice yet.
  const panel = page.getByTestId('task-panel');
  await expect(panel).toContainText('Take one action');
  await expect(page.locator('.g-dice')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: /Actions done/ })).toHaveClass(/g-quiet/);

  // All five dice, alternating with your turns; handle whichever directive appears.
  for (const face of ['Deployment', 'House', 'Mentat', 'Strategy', 'Leadership']) {
    await harkonnenTurn(page);
    await expect(panel).toContainText('Roll one Action die');
    await page.locator('.g-dice').getByRole('button', { name: face }).click();
    const card = page.locator('.directive-card');
    await expect(card).toBeVisible();
    const confirm = card.getByRole('button', { name: /Confirm/ });
    const battle = card.getByRole('button', { name: /To battle/ });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    else if (await battle.isVisible().catch(() => false)) {
      await battle.click();
      await runBattle(page);
    } else await card.getByRole('button', { name: 'Dismiss' }).click();
    await expect(card).toBeHidden();
  }
  await page.getByRole('button', { name: /Actions done/ }).click();

  // Hazards: wormsigns → flip-and-resolve → storms inside the guide slot.
  const worms = page.getByRole('button', { name: /Apply wormsigns|Resolve signs|Continue to storms/ });
  if (await worms.isVisible().catch(() => false)) await worms.click();
  const resolved = page.getByRole('button', { name: /Signs resolved/ });
  if (await resolved.isVisible().catch(() => false)) await resolved.click();
  const storms = page.getByRole('button', { name: 'Apply storms' });
  if (await storms.isVisible().catch(() => false)) await storms.click();
  await page.getByRole('button', { name: /Hazards done/ }).click();

  // Spice, then the next round.
  await page.getByRole('button', { name: /Apply harvest/ }).click();
  await page.getByRole('button', { name: /Continue to round end/ }).click();
  // Round end: the End of the Round prescience claim reminder, with its rule and a way to the dials.
  const reminder = page.getByTestId('prescience-reminder');
  await expect(reminder).toContainText('End of the Round Prescience cards');
  // Each revealed card with its live check; unclaimed ones can be removed from the game.
  await expect(reminder.getByTestId('pc-stunted_worms')).toContainText('Legions in 0 of 2 Minor Erg areas');
  await expect(reminder.getByTestId('pc-new_sayyadina')).toContainText('Claimed only during the Action Resolution phase');
  await reminder.getByTestId('pc-stunted_worms').getByRole('checkbox').check();
  await expect(reminder.getByRole('button', { name: 'Rule: Claiming Prescience cards' })).toBeVisible();
  await page.getByTestId('prescience-reminder-open').click();
  await expect(page.locator('.sheet')).toContainText('Kwisatz Haderach');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Start round 2/ }).click();
  await expect(page.locator('.rb-round')).toHaveText('R2');
  // Stunted Worms left the game; the other card went back into the deck.
  const options = await page.getByTestId('pc-select-0').locator('option').allTextContents();
  expect(options.some((o) => o.startsWith('Stunted Worms'))).toBe(false);
  expect(options.some((o) => o.startsWith('Our New Sayyadina'))).toBe(true);
});

test('v2: Our New Sayyadina is checked live and claimed from your turn', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const s = newGameState();
  s.phase = 'action_resolution';
  s.atreidesObjective = [5, 5, 5];
  s.actionTurn = 'atreides';
  s.prescienceRow = ['new_sayyadina', 'desert_war'];
  // Lady Jessica with the Naib at Gara Kulon (sector 1, no Harkonnen legion there).
  const gk = s.legions.find((l) => l.faction === 'atreides' && l.area === 'gara_kulon')!;
  gk.leaders.push({ kind: 'named', faction: 'atreides', name: 'Lady Jessica' });
  await seed(page, s);
  await page.goto('/');

  const panel = page.getByTestId('task-panel');
  const card = panel.getByTestId('pc-new_sayyadina');
  await expect(card).toContainText("no Harkonnen legion in that sector");
  // End-of-round cards are not listed in your turn.
  await expect(panel.getByTestId('pc-desert_war')).toHaveCount(0);
  await card.getByTestId('pc-claim-new_sayyadina').click();
  await expect(page.getByLabel('Prescience — Kwisatz Haderach 0, Sand Dwellers 3, Jihad 0')).toBeVisible();
  await expect(panel).toContainText('Harkonnen turn');
  await openSheet(page, 'Atreides');
  await expect(page.locator('.sheet').getByTestId('pc-new_sayyadina')).toContainText('Claimed this round');
  // Jessica went to the leftmost slot of your Regeneration Tank (she doesn't move on the turn she
  // arrived) — and Sand Dwellers at 3 brings Reverend Mother Jessica in her place, tank included.
  await expect(page.locator('.sheet').getByTestId('tank-atreides-slot-1')).toContainText('Reverend Mother Jessica');
  await page.locator('.sheet').getByTestId('tank-atreides').getByRole('button', { name: 'Rule: The Regeneration Tank' }).click();
  await expect(page.getByRole('dialog', { name: 'The Regeneration Tank' })).toContainText('FAQ 3.1');
});

test('v2: an adjacent battle advances the victor into the taken sietch', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    ...s.legions,
    {
      faction: 'harkonnen',
      area: 's1_11', // adjacent to gara_kulon — battles are fought from next door
      units: { regular: 4, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [{ kind: 'generic', faction: 'harkonnen' }],
    },
  ];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  await runBattle(page);
  // Victory → the attacker advanced into the sietch area; the chronicle logged it.
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await expect(page.locator('.area-sheet')).toContainText('Harkonnen');
  await expect(page.locator('.area-sheet')).toContainText('destroyed');
});

test('v2: a Harkonnen victory that advances onto a wormsign opens its reveal at once (p30)', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  // Your legion stands on a wormsign in Desert by Wind Pass (s8_4); the Harkonnen attack from s8_2.
  s.wormsigns = [{ area: 's8_4' }];
  s.legions = [
    ...s.legions,
    { faction: 'atreides', area: 's8_4', units: { regular: 0, elite: 0, special_elite: 0 }, deploymentTokens: 1, leaders: [{ kind: 'named', faction: 'atreides', name: 'Gurney Halleck' }] },
    { faction: 'harkonnen', area: 's8_2', units: { regular: 4, elite: 0, special_elite: 1 }, deploymentTokens: 0, leaders: [{ kind: 'generic', faction: 'harkonnen' }] },
  ];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="s8_4"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  await runBattle(page);
  // The area opens with the wormsign reveal; the battle note says why.
  const sheet = page.locator('.area-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('group', { name: 'Reveal the wormsign' })).toBeVisible();
});

test('v2: a ceased attack leaves both legions where they started', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    // Beef up the defenders (no tokens → no reveal step) and send a lone attacker.
    ...s.legions.filter((l) => l.area !== 'gara_kulon'),
    {
      faction: 'atreides',
      area: 'gara_kulon',
      units: { regular: 3, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [{ kind: 'generic', faction: 'atreides' }],
    },
    {
      faction: 'harkonnen',
      area: 's1_11',
      units: { regular: 1, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    },
  ];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  const bs = page.locator('.battle-screen');
  const rank = bs.getByRole('button', { name: 'Rank 1' });
  if (await rank.isVisible().catch(() => false)) await rank.click();
  const begin = bs.getByRole('button', { name: /Begin battle/ });
  if (await begin.isVisible().catch(() => false)) await begin.click();
  // Outnumbered ≥2:1, the Harkonnen cease — possibly before any round is rolled.
  const apply = bs.getByRole('button', { name: 'Apply round' });
  const done = bs.getByRole('button', { name: 'Apply to the game' });
  for (let i = 0; i < 4; i++) {
    await expect(apply.or(done).first()).toBeVisible();
    if (await done.isVisible()) break;
    const at = bs.locator('.bs-rollrow.atreides');
    await at.getByRole('button', { name: 'Swords +1' }).click();
    await apply.click();
    await takeLosses(page);
  }
  await expect(bs).toContainText(/defenders hold|attackers are wiped/);
  await done.click();
  // Rulebook: survivors remain where they started — never co-located.
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  const sheet = page.locator('.area-sheet');
  await expect(sheet).toContainText('Atreides');
  await expect(sheet).not.toContainText('Harkonnen attack from here');
});

test('v2: entering the objective and destroying Arrakeen wins the game', async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  await openSheet(page, 'Atreides');
  const goals = page.locator('.dial-goal input');
  for (let i = 0; i < 3; i++) await goals.nth(i).fill('2');
  await page.getByRole('button', { name: /Arrakeen/ }).click();
  await page.getByRole('button', { name: 'Destroy settlement' }).click();
  const scene = page.locator('.victory');
  await expect(scene).toContainText('The Sleeper Awakens');
  await scene.getByRole('button', { name: /Begin a new campaign/ }).click();
  await expect(scene).toBeHidden();
  await expect(page.locator('.rb-round')).toHaveText('R1');
  // The You sheet we won from must be gone — the fresh board is immediately playable.
  // …and the new campaign opens straight on the setup flow.
  await expect(page.locator('.sheet-veil')).toBeHidden();
  await completeSetupFlow(page);
  await expect(page.locator('.rb-phase.on')).toHaveText('Vehicles');
});

test('v2: a legion moves via the glowing legal destinations', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    ...s.legions.filter((l) => l.area !== 'carthag'),
    {
      faction: 'harkonnen',
      area: 'carthag',
      units: { regular: 2, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    },
  ];
  s.harkonnenReserve = { ...s.harkonnenReserve, deploymentTokens: 4 };
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="carthag"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Move/ }).first().click();
  await expect(page.locator('.guide')).toContainText('Choose a destination');
  // The piece being moved is ringed on the map.
  await expect(page.locator('[data-mark-piece="carthag:harkonnen"]')).toHaveCount(1);
  await page.locator('path[data-area="arsunt"]').dispatchEvent('click');
  await expect(page.locator('.toast2')).toContainText('Legion moved');
  // Garrison rule: leaving Carthag dropped 2 tokens there.
  await page.locator('path[data-area="carthag"]').dispatchEvent('click');
  await expect(page.locator('.area-sheet')).toContainText('2 tok');
});


test('v2: battling an unrevealed sietch demands the rank and adds it to the defender dice', async ({ page }) => {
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
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  const bs = page.locator('.battle-screen');
  // Rank prompt gates everything.
  await expect(bs).toContainText('rank token');
  await bs.getByRole('button', { name: 'Rank 3' }).click();
  await bs.getByRole('button', { name: /Reveal & begin/ }).click();
  // Defender: 1 revealed regular + rank 3 = 4 dice.
  await expect(bs).toContainText('4 Atreides dice');
});

test('v2: a named Atreides leader added via the area-sheet chips fights with its combat strip', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    ...s.legions.filter((l) => l.area !== 'gara_kulon'),
    {
      faction: 'atreides',
      area: 'gara_kulon',
      units: { regular: 4, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    },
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
  // Add Stilgar (⚔2) to the defenders through the edit chips.
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  const sheet = page.locator('.area-sheet');
  await sheet.locator('.as-legion.atreides').getByRole('button', { name: 'Edit' }).click();
  await sheet.getByRole('button', { name: 'Stilgar', exact: true }).click();
  await expect(sheet.locator('.as-named')).toContainText('Stilgar');
  // Fight: 1 Atreides Special converts to 2 hits → attacker 4 → 2 (the sietch-assault continue
  // cost is only charged from round 2 on).
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  const bs = page.locator('.battle-screen');
  await expect(bs.locator('.bs-col.atreides .bs-named')).toContainText('Stilgar');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Specials +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  await expect(bs.locator('.bs-col.harkonnen')).toContainText('2');
  await expect(bs.locator('.bs-col.atreides')).toContainText('4');
});

test('v2: the Atreides can attack an adjacent Harkonnen legion — dice roll, no auto-cease', async ({ page }) => {
  // The Windgap report: a strong Atreides legion attacks a weak Harkonnen one. Under the old
  // model the only battle mode framed the Harkonnen as attacker, whose AI ceased instantly.
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    ...s.legions.filter((l) => l.area !== 'wind_pass' && l.area !== 'arsunt'),
    {
      faction: 'atreides',
      area: 'arsunt',
      units: { regular: 1, elite: 1, special_elite: 1 },
      deploymentTokens: 0,
      leaders: [],
    },
    {
      faction: 'harkonnen',
      area: 'arsunt',
      units: { regular: 0, elite: 1, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    },
  ];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="arsunt"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Atreides attack from here/ }).click();
  const bs = page.locator('.battle-screen');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  // The fight is ON (previously this instantly showed "defenders hold"): roll entry is offered.
  await expect(bs).toContainText(/Roll .*Atreides .*Harkonnen dice/);
  // The dice-count explainer prevents "why only 2 dice?" bug reports (leaders roll none).
  await expect(bs).toContainText('Leaders add no dice');
  const cease = bs.getByRole('button', { name: /Cease the attack/ });
  await expect(cease).toBeHidden(); // only offered from round 2 on
  await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  // Elite absorbed the hit as a downgrade? No — Harkonnen casualty priority: elite → regular.
  await expect(bs.locator('.bs-col.harkonnen')).toContainText('Reg');
  // Round 2 offers the player the choice to stop.
  await expect(cease).toBeVisible();
  await cease.click();
  await expect(bs).toContainText('The defenders hold');
  await bs.getByRole('button', { name: 'Apply to the game' }).click();
  // Cease keeps both legions in place (co-located legacy seed → both still in arsunt).
  await page.locator('path[data-area="arsunt"]').dispatchEvent('click');
  await expect(page.locator('.area-sheet')).toContainText('Atreides');
  await expect(page.locator('.area-sheet')).toContainText('Harkonnen');
});

test('v2: the difficulty setting: Hard by default, compared level by level, remembered', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  await openSheet(page, 'More');
  const box = page.getByTestId('difficulty');
  await expect(box.getByRole('radio', { name: 'Hard' })).toBeChecked();
  await expect(page.getByTestId('difficulty-about')).toContainText('2 legions a die');
  await page.getByTestId('difficulty-compare').locator('summary').click();
  await expect(page.getByTestId('difficulty-compare').locator('table')).toContainText('Yes, once a turn');
  await box.getByRole('button', { name: 'Rule: How the Harkonnen move (Hard)' }).first().click();
  await expect(page.locator('.rule-card')).toContainText('p39–41');
  await page.getByRole('button', { name: 'Close rule' }).click();
  await box.getByRole('radio', { name: 'Normal' }).click();
  await expect(page.locator('.toast2')).toContainText('Normal');
  await page.reload();
  await openSheet(page, 'More');
  await expect(box.getByRole('radio', { name: 'Normal' })).toBeChecked();
  // A fan-made opponent plays its dice too, and an older save of the setting still loads.
  await page.getByTestId('difficulty-fan').locator('summary').click();
  await box.getByRole('radio', { name: /Baron/ }).click();
  await expect(page.locator('.toast2')).toContainText('Baron');
  await page.locator('.sheet-veil').click({ position: { x: 10, y: 10 } });
  await harkonnenTurn(page);
  await page.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await expect(page.locator('.directive-card')).toBeVisible();
});

test('v2: on Hard a Strategy die moves 2 legions, one by ornithopter; Undo takes both back; Normal moves 1', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'hobars_gap';
  s.harvestingSector = 'central';
  s.sietches = s.sietches.filter((x) => x.area === 'hobars_gap');
  s.wormsigns = [];
  const hk = (area: string, regular: number) => ({ ...emptyLegion('harkonnen', area), units: { regular, elite: 0, special_elite: 0 } });
  s.legions = [hk('carthag', 4), hk('arrakeen', 5)];
  s.vehicles = airZonesConnectedToSector(AREAS.carthag.sector).map((location) => ({ type: 'ornithopter' as const, location }));
  const flown = s.vehicles.length;
  await seed(page, s);
  await page.goto('/');
  await harkonnenTurn(page);
  await page.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await expect(page.getByTestId('move-leg')).toHaveCount(2);
  await expect(page.getByTestId('move-leg').filter({ hasText: 'by ornithopter' })).toHaveCount(1);
  const board = () => page.evaluate(() => JSON.parse(localStorage.getItem('dwfa.state.v1')!)) as Promise<typeof s>;
  await page.getByRole('button', { name: 'Confirm & apply' }).click();
  await expect.poll(async () => (await board()).vehicles.length).toBe(flown - 1);
  const after = await board();
  for (const from of ['carthag', 'arrakeen']) expect(after.legions.find((l) => l.area === from)?.deploymentTokens).toBe(2);
  await openSheet(page, 'Log');
  await page.getByRole('button', { name: /Undo last/ }).click();
  await expect.poll(async () => (await board()).legions.map((l) => l.area).sort()).toEqual(['arrakeen', 'carthag']);
  expect((await board()).vehicles).toHaveLength(flown);
  await page.evaluate(() => localStorage.setItem('dwfa.aiBrain', 'normal'));
  await page.reload();
  await harkonnenTurn(page);
  await page.locator('.g-dice').getByRole('button', { name: 'Strategy' }).click();
  await expect(page.getByTestId('move-leg')).toHaveCount(1);
});

test('v2: the More sheet lists tips for beating the Harkonnen, each with its rules', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  await openSheet(page, 'More');
  const tips = page.getByTestId('hk-tips');
  await expect(tips.locator('details')).toHaveCount(7);
  const first = page.getByTestId('hk-tip-1');
  await expect(first.locator('li').first()).toBeHidden();
  await first.locator('summary').click();
  await expect(first).toContainText('2 per deployment token');
  await first.getByRole('button', { name: 'Rule: When the Harkonnen attack' }).click();
  await expect(page.locator('.rule-card')).toContainText('p39');
});

test('v2: the text size setting scales the app text and is remembered', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  const rootSize = () => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  expect(await rootSize()).toBe(16);
  await openSheet(page, 'More');
  const picker = page.getByTestId('text-size');
  await expect(picker.getByRole('radio', { name: 'Normal' })).toHaveAttribute('aria-checked', 'true');
  await picker.getByRole('radio', { name: 'Larger' }).click();
  expect(await rootSize()).toBe(20);
  await page.reload();
  expect(await rootSize()).toBe(20);
  await openSheet(page, 'More');
  await expect(page.getByTestId('text-size').getByRole('radio', { name: 'Larger' })).toHaveAttribute('aria-checked', 'true');
  await page.getByTestId('text-size').getByRole('radio', { name: 'Small' }).click();
  expect(await rootSize()).toBeCloseTo(14.4);
});

test('v2: keep screen awake holds a wake lock, is remembered, and releases when off', async ({ page }) => {
  // Fake Wake Lock API so the test doesn't depend on the headless browser's support.
  await page.addInitScript(() => {
    const w = window as unknown as { __locks: { held: number; requests: number } };
    w.__locks = { held: 0, requests: 0 };
    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: {
        request: async () => {
          w.__locks.requests++;
          w.__locks.held++;
          const fns: (() => void)[] = [];
          const s = {
            released: false,
            addEventListener: (_t: string, f: () => void) => fns.push(f),
            release: async () => {
              if (s.released) return;
              s.released = true;
              w.__locks.held--;
              fns.forEach((f) => f());
            },
          };
          return s;
        },
      },
    });
  });
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  const locks = () => page.evaluate(() => (window as unknown as { __locks: { held: number } }).__locks.held);
  expect(await locks()).toBe(0);
  await openSheet(page, 'More');
  const btn = page.getByTestId('keep-awake');
  await expect(btn).toHaveText(/Keep screen awake off/);
  await btn.click();
  await expect(btn).toHaveText(/Keep screen awake on$/);
  expect(await locks()).toBe(1);
  await page.reload();
  await expect.poll(locks).toBe(1);
  await openSheet(page, 'More');
  await page.getByTestId('keep-awake').click();
  await expect(page.getByTestId('keep-awake')).toHaveText(/Keep screen awake off/);
  expect(await locks()).toBe(0);
});

test('v2: deploy-from-reserve places units via the stage pick and the drift meter stays balanced', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  // Turn sheet: pick 2 regulars + a Bashar, then choose where on the stage.
  await openSheet(page, 'Harkonnen');
  const sheet = page.locator('.sheet');
  await expect(sheet.locator('.ts-budget')).toContainText('✓'); // balanced before
  await sheet.getByRole('button', { name: 'Deploy Regular +1' }).click();
  await sheet.getByRole('button', { name: 'Deploy Regular +1' }).click();
  await sheet.locator('.ts-depleader').selectOption('Bashar');
  await sheet.getByRole('button', { name: /Choose where/ }).click();
  await expect(page.locator('.guide')).toContainText('Choose where to deploy');
  await page.locator('path[data-area="carthag"]').dispatchEvent('click');
  await expect(page.locator('.toast2')).toContainText('Deployed from reserve');
  // The reserve drew down as the units landed — totals stay conserved.
  await openSheet(page, 'Harkonnen');
  await expect(sheet.locator('.ts-budget')).toContainText('✓');
  await page.locator('.sheet-veil').click({ position: { x: 10, y: 10 } });
  // Free-editing units ABOVE the box count flips the meter to the warning.
  await page.locator('path[data-area="carthag"]').dispatchEvent('click');
  await page.locator('.area-sheet .as-legion.harkonnen').getByRole('button', { name: 'Edit' }).click();
  for (let i = 0; i < 3; i++) await page.locator('.area-sheet').getByRole('button', { name: 'Regulars +1' }).click();
  await page.locator('.sheet-veil').click({ position: { x: 10, y: 10 } });
  await openSheet(page, 'Harkonnen');
  await expect(sheet.locator('.ts-budget')).toContainText('more than the box contains');
});

test('v2: a campaign plays from round 1 until someone wins', async ({ page }) => {
  test.setTimeout(300_000);
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  await openNewGame(page);
  await expect(page.locator('.rb-round')).toHaveText('R1');
  await completeSetupFlow(page);

  const scene = page.locator('.victory');
  // Wait until either the named step button or the victory scene appears; click the button if
  // that's what came. Returns true when the game has ended (caller breaks out).
  const stepOrScene = async (name: RegExp): Promise<boolean> => {
    const btn = page.getByRole('button', { name }).first();
    await expect(btn.or(scene).first()).toBeVisible({ timeout: 15_000 });
    if (await scene.isVisible()) return true;
    await btn.click();
    return false;
  };

  // The setup flow's Start Round 1 began round 1; later rounds land directly in Vehicles.
  // Supremacy climbs at least 1/round, so a decision arrives by round 10.
  let ended = false;
  for (let round = 1; round <= 12 && !ended; round++) {
    if (await stepOrScene(/Vehicles placed/)) break;

    let battleBroke = false;
    for (const face of ['Deployment', 'House', 'Mentat', 'Strategy', 'Leadership']) {
      // The dice pool is limited per round now — stop when the faces disable (or the phase ends).
      await harkonnenTurn(page);
      const dieBtn = page.locator('.g-dice').getByRole('button', { name: face });
      if (!(await dieBtn.isEnabled().catch(() => false))) break;
      await dieBtn.click();
      const card = page.locator('.directive-card');
      await expect(card).toBeVisible();
      const confirm = card.getByRole('button', { name: /Confirm/ });
      const battle = card.getByRole('button', { name: /To battle/ });
      if (await confirm.isVisible().catch(() => false)) await confirm.click();
      else if (await battle.isVisible().catch(() => false)) {
        await battle.click();
        await runBattle(page);
        if (await scene.isVisible().catch(() => false)) { battleBroke = true; break; }
      } else await card.getByRole('button', { name: 'Dismiss' }).click();
      await expect(card).toBeHidden();
    }
    if (battleBroke) break;

    if (await stepOrScene(/Actions done/)) break;

    const worms = page.getByRole('button', { name: /Apply wormsigns|Resolve signs|Continue to storms/ });
    if (await worms.isVisible().catch(() => false)) await worms.click();
    const resolved = page.getByRole('button', { name: /Signs resolved/ });
    if (await resolved.isVisible().catch(() => false)) await resolved.click();
    const storms = page.getByRole('button', { name: 'Apply storms' });
    if (await storms.isVisible().catch(() => false)) await storms.click();
    if (await stepOrScene(/Hazards done/)) break;

    // The harvest itself can push supremacy to 10 (surplus) — both steps are scene-aware.
    if (await stepOrScene(/Apply harvest/)) break;
    if (await stepOrScene(/Continue to round end/)) break;
    if (await stepOrScene(new RegExp(`Start round ${round + 1}`))) break;
  }

  await expect(scene).toBeVisible({ timeout: 15_000 });
  await expect(scene).toContainText(/Baron|Sleeper/);
});

test('v2: a revealed wormsign becomes a sandworm that devours the harvester', async ({ page }) => {
  const s = newGameState();
  s.phase = 'desert_hazards';
  s.vehicles = [{ type: 'harvester', location: 's1_10' }];
  s.wormsigns = [{ area: 's1_10' }];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="s1_10"]').dispatchEvent('click');
  const sheet = page.locator('.area-sheet');
  await expect(sheet).toContainText('Harvester');
  await expect(sheet).toContainText('Wormsign');
  await sheet.getByRole('button', { name: /devours harvester/ }).click();
  await expect(page.locator('.toast2')).toContainText('Sandworm devours the harvester');
  await page.locator('path[data-area="s1_10"]').dispatchEvent('click');
  await expect(sheet).toContainText('Sandworm');
  await expect(sheet).not.toContainText('Harvester');
  await expect(sheet.locator('.ap-tag', { hasText: 'Wormsign' })).toHaveCount(0);
});

test('v2: a connected carryall saves the harvester from the sandworm', async ({ page }) => {
  const { airZonesConnectedToSector } = await import('../src/engine/movement');
  const s = newGameState();
  s.phase = 'desert_hazards';
  s.vehicles = [
    { type: 'harvester', location: 's1_10' },
    { type: 'carryall', location: airZonesConnectedToSector('s1')[0] },
  ];
  s.wormsigns = [{ area: 's1_10' }];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="s1_10"]').dispatchEvent('click');
  const sheet = page.locator('.area-sheet');
  await sheet.getByRole('button', { name: /carryall saves harvester/ }).click();
  await expect(page.locator('.toast2')).toContainText('Carryall saves the harvester');
  await page.locator('path[data-area="s1_10"]').dispatchEvent('click');
  await expect(sheet).toContainText('Sandworm');
  await expect(sheet).toContainText('Harvester'); // rescued, still on the board
});

test('v2: an Atreides move onto a testing station opens the marker pick', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.legions = [
    ...s.legions.filter((l) => l.area !== 's1_5'),
    {
      faction: 'atreides',
      area: 's1_5', // adjacent to the s1_4 testing station
      units: { regular: 2, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    },
  ];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="s1_5"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Move/ }).first().click();
  await page.locator('path[data-area="s1_4"]').dispatchEvent('click');
  // The You sheet opens with the station's marker pick armed — take the station.
  const sheet = page.locator('.sheet');
  await expect(sheet).toContainText('Testing stations');
  await sheet.locator('.ys-pick').getByRole('button', { name: 'Kwisatz Haderach +1' }).click();
  await expect(page.locator('.toast2')).toContainText('Station taken');
});

test('v2: the battle shows the reinforcements deck and hand-card discards raise the Atreides dice', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.decks.reinforcements = 2;
  s.legions = [
    ...s.legions.filter((l) => l.area !== 'arsunt'),
    { faction: 'atreides', area: 'arsunt', units: { regular: 3, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] },
    { faction: 'harkonnen', area: 'arsunt', units: { regular: 1, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] },
  ];
  await seed(page, s);
  await page.goto('/');
  await page.locator('path[data-area="arsunt"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Atreides attack from here/ }).click();
  const bs = page.locator('.battle-screen');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  // The defending bot spends its whole 2-card deck: 1 unit + settlement rank 1 + 2 discards = 4 dice.
  await expect(bs).toContainText('Harkonnen reinforcements deck: 2');
  await expect(bs).toContainText('discards 2 this round');
  await expect(bs).toContainText(/Roll 3 Atreides and 4 Harkonnen dice/);
  // Discarding 2 planning cards from hand lifts the Atreides to 5 dice.
  await bs.getByRole('button', { name: 'Discards +1' }).click();
  await bs.getByRole('button', { name: 'Discards +1' }).click();
  await expect(bs).toContainText(/Roll 5 Atreides and 4 Harkonnen dice/);
});

// --- Atreides "Your action" turn ---------------------------------------------------------------

const readState = async (page: Page): Promise<GameState> =>
  JSON.parse((await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY))!) as GameState;

function atreidesTurnState(): GameState {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.atreidesObjective = [9, 9, 9];
  // One Atreides legion in the open desert (2 Regulars + 1 Elite + a Naib), a Harkonnen legion next door.
  s.legions = [
    ...s.legions.filter((l) => l.area !== 's1_11' && l.area !== 's1_12'),
    { faction: 'atreides', area: 's1_11', units: { regular: 2, elite: 1, special_elite: 0 }, deploymentTokens: 0, leaders: [{ kind: 'generic', faction: 'atreides' }] },
    { faction: 'harkonnen', area: 's1_12', units: { regular: 1, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] },
  ];
  return s;
}

test('v2: entering my roll limits the action menu to my dice results (p17–18)', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  const offer = page.getByTestId('roll-offer');
  await expect(offer).toBeVisible();
  await expect(page.getByTestId('roll-save')).toBeDisabled();
  await offer.getByRole('button', { name: 'Strategy +1' }).click();
  await offer.getByRole('button', { name: 'Strategy +1' }).click();
  // Only 2 slots per result on the Atreides dashboard.
  await expect(offer.getByRole('button', { name: 'Strategy +1' })).toBeDisabled();
  await offer.getByRole('button', { name: 'Mentat +1' }).click();
  await offer.getByRole('button', { name: 'House +1' }).click();
  await page.getByTestId('roll-save').click();
  let st = await readState(page);
  expect(st.atreidesRoll).toEqual({ strategy: 2, mentat: 1, house: 1 });
  // Bene Gesserit token: only on a result with the fewest dice (Leadership or Deployment, 0 each).
  await expect(page.getByTestId('bg-place-leadership')).toBeVisible();
  await expect(page.getByTestId('bg-place-strategy')).toHaveCount(0);
  await page.getByTestId('bg-place-deployment').click();
  await page.getByTestId('at-open').click();
  await expect(page.getByTestId('at-roll-left')).toHaveText('2 Strategy · 1 Deployment · 1 Mentat · 1 House');
  await expect(page.getByTestId('at-move-leaders')).toContainText('Leadership (House die)');
  await page.getByTestId('at-mentat').click();
  st = await readState(page);
  expect(st.atreidesRoll?.mentat).toBe(0);
  expect(st.atreidesDiceUsed).toBe(1);

  // No Deployment or House die left: Deploy is closed, with the reason.
  const s2 = atreidesTurnState();
  s2.atreidesRoll = { strategy: 2, mentat: 2 };
  await seed(page, s2);
  await page.reload();
  await expect(page.getByTestId('roll-offer')).toHaveCount(0);
  await page.getByTestId('at-open').click();
  await expect(page.getByTestId('at-deploy')).toBeDisabled();
  await expect(page.getByTestId('at-deploy')).toContainText('No Deployment or House die left');
  // "Other" asks which die was spent.
  await page.getByTestId('at-other').click();
  await page.getByTestId('at-spend-any').getByRole('button', { name: /Mentat/ }).click();
  st = await readState(page);
  expect(st.atreidesRoll).toEqual({ strategy: 2, mentat: 1 });
});

test('v2: Hieregs places 1 Regular in each of 2 different empty desert areas, then Desert Power', async ({ page }) => {
  const s = atreidesTurnState();
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-card').click();
  await page.getByTestId('at-card-pick').selectOption('hieregs');
  await page.getByTestId('at-card-play').click();
  const tools = page.getByTestId('at-card-tools');
  await tools.getByRole('button', { name: 'Place 1 Regular in each of 2 areas' }).click();
  const [a, b] = [...placeAreas(s, 'empty-desert')];
  await page.locator(`path[data-area="${a}"]`).dispatchEvent('click');
  await expect(page.locator('.area-sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  // Still placing: one area to go, and not the same one again.
  await expect(page.getByTestId('at-turn')).toContainText('1 area to go');
  await page.locator(`path[data-area="${b}"]`).dispatchEvent('click');
  await expect(page.locator('.area-sheet')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('at-card-tools')).toContainText('✓ Place 1 Regular in each of 2 areas');
  await expect(page.getByTestId('at-card-tools')).toContainText('Desert Power');
});

test('v2: War Plan gives the Atreides +1 Combat die in every battle round', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-card').click();
  await page.getByTestId('at-card-pick').selectOption('war_plan');
  await page.getByTestId('at-card-play').click();
  await page.getByTestId('at-card-tools').getByRole('button', { name: /Attack/ }).click();
  await page.locator('path[data-area="s1_11"]').dispatchEvent('click');
  await page.locator('path[data-area="s1_12"]').dispatchEvent('click');
  const bs = page.locator('.battle-screen');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  await expect(bs.getByTestId('bs-war-plan').locator('input')).toBeChecked();
  // 3 units + 1 War Plan = 4 dice for the Atreides.
  await expect(bs).toContainText('Roll 4 Atreides');
  await bs.getByTestId('bs-war-plan').locator('input').uncheck();
  await expect(bs).toContainText('Roll 3 Atreides');
});

test('v2: Your action → Move glows my legions, moves part of one and spends the die', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-move').click();
  await expect(page.getByTestId('at-turn')).toContainText('Strategy: move 2 legions');
  await page.locator('path[data-area="s1_11"]').dispatchEvent('click');
  await expect(page.locator('.guide')).toContainText('Choose a destination');
  // Leave the Elite behind.
  await page.getByRole('button', { name: 'Move Elite −1' }).click();
  await expect(page.getByTestId('move-split')).toContainText('Part of it');
  await page.screenshot({ path: 'test-results/at-move-split.png' });
  await page.locator('path[data-area="shield_wall_1"]').dispatchEvent('click');
  const s = await readState(page);
  const moved = s.legions.find((l) => l.faction === 'atreides' && l.area === 'shield_wall_1')!;
  const stayed = s.legions.find((l) => l.faction === 'atreides' && l.area === 's1_11')!;
  expect(moved.units).toEqual({ regular: 2, elite: 0, special_elite: 0 });
  expect(stayed.units.elite).toBe(1);
  expect(s.atreidesDiceUsed).toBe(1);
  // Second move of the Strategy action: a different legion, no second die.
  await expect(page.getByTestId('at-turn')).toContainText('1 move left');
  await page.locator('path[data-area="s1_11"]').dispatchEvent('click');
  await page.locator('path[data-area="s1_7"]').dispatchEvent('click');
  await expect(page.getByTestId('at-turn')).toBeHidden();
  expect((await readState(page)).atreidesDiceUsed).toBe(1);
  // Your turn is over: the panel hands over to the Harkonnen roll.
  await expect(page.getByTestId('task-panel')).toContainText('Roll one Action die');
  expect((await readState(page)).actionTurn).toBe('harkonnen');
});

test('v2: Your action → Surprise attack opens the battle with Surprise ticked', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByRole('button', { name: /Surprise attack/ }).click();
  await page.locator('path[data-area="s1_11"]').dispatchEvent('click');
  await page.locator('path[data-area="s1_12"]').dispatchEvent('click');
  const bs = page.locator('.battle-screen');
  await expect(bs).toBeVisible();
  await expect(bs.locator('.bs-surprise input')).toBeChecked();
  expect((await readState(page)).atreidesDiceUsed ?? 0).toBe(0); // the die goes with the battle's result
});

test('v2: Your action → Deploy puts a token + Naib on a tapped sietch', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  const before = (await readState(page)).legions.find((l) => l.faction === 'atreides' && l.area === 'habbanya_ridge');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-deploy').click();
  await page.locator('path[data-area="habbanya_ridge"]').dispatchEvent('click');
  const after = (await readState(page)).legions.find((l) => l.faction === 'atreides' && l.area === 'habbanya_ridge')!;
  expect(after.deploymentTokens).toBe((before?.deploymentTokens ?? 0) + 1);
  expect(after.leaders.length).toBe((before?.leaders.length ?? 0) + 1);
  expect((await readState(page)).atreidesDiceUsed).toBe(1);
});

test('v2: one Undo takes back your action and the hand-off together (the die comes back)', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  const before = await readState(page);
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-deploy').click();
  await page.locator('path[data-area="habbanya_ridge"]').dispatchEvent('click');
  await expect.poll(async () => (await readState(page)).actionTurn).toBe('harkonnen');
  expect((await readState(page)).atreidesDiceUsed).toBe(1);
  await page.getByTestId('menu-more').click();
  await page.getByRole('button', { name: /Undo last/ }).click();
  const st = await readState(page);
  expect(st.atreidesDiceUsed ?? 0).toBe(before.atreidesDiceUsed ?? 0);
  expect(st.actionTurn).toBe(before.actionTurn);
  expect(st.legions).toEqual(before.legions);
});

test('v2: Your action → Play a card offers its board shortcuts (Battle Language)', async ({ page }) => {
  await seed(page, atreidesTurnState());
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-card').click();
  await page.getByTestId('at-card-pick').selectOption('battle_language');
  await page.getByTestId('at-card-play').click();
  expect((await readState(page)).atreidesDiceUsed).toBe(1);
  const tools = page.getByTestId('at-card-tools');
  await expect(tools).toContainText('Move a legion with a Leader');
  await expect(tools).toContainText('Surprise attack (legion with a Leader)');
  await page.screenshot({ path: 'test-results/at-card.png' });
  await tools.getByRole('button', { name: /Move a legion with a Leader/ }).click();
  await page.locator('path[data-area="s1_11"]').dispatchEvent('click');
  await page.locator('path[data-area="shield_wall_1"]').dispatchEvent('click');
  // Back on the card, the move ticked off; the card's die was the only one spent.
  await expect(page.getByTestId('at-card-tools')).toContainText('✓ Move a legion with a Leader');
  expect((await readState(page)).atreidesDiceUsed).toBe(1);
  await page.getByRole('button', { name: 'Card resolved' }).click();
  await expect(page.getByTestId('at-turn')).toBeHidden();
});

test('v2: a Battle Language surprise attack caps the Harkonnen at 4 dice in the first round', async ({ page }) => {
  const s = atreidesTurnState();
  // 3 Elite defenders + 2 reinforcement cards would normally roll 5.
  s.legions = s.legions.map((l) => (l.area === 's1_12' ? { ...l, units: { regular: 0, elite: 3, special_elite: 0 } } : l));
  s.decks.reinforcements = 2;
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-card').click();
  await page.getByTestId('at-card-pick').selectOption('battle_language');
  await page.getByTestId('at-card-play').click();
  await page.getByTestId('at-card-tools').getByRole('button', { name: /Surprise attack/ }).click();
  await page.locator('path[data-area="s1_11"]').dispatchEvent('click');
  await page.locator('path[data-area="s1_12"]').dispatchEvent('click');
  const bs = page.locator('.battle-screen');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  await expect(bs.getByTestId('bs-battle-language').locator('input')).toBeChecked();
  // 3 Elite + 1 card = 4 (not 5); the Atreides roll 3 units (Surprise adds a Special result, not a die).
  await expect(bs).toContainText('discards 1 this round to reach 4 dice');
  await expect(bs).toContainText('Roll 3 Atreides and 4 Harkonnen dice');
  await expect(bs).toContainText('1 extra ✴ Special');
  // Unticking restores the usual top-up toward 6.
  await bs.getByTestId('bs-battle-language').locator('input').uncheck();
  await expect(bs).toContainText('Roll 3 Atreides and 5 Harkonnen dice');
});

test('v2: Lady Jessica\'s special (Mentat): draw 1, then play a card for free; the card is spent', async ({ page }) => {
  const s = atreidesTurnState();
  s.legions = s.legions.map((l) => (l.area === 's1_11' ? { ...l, leaders: [{ kind: 'named', faction: 'atreides', name: 'Lady Jessica' }] } : l));
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-leader').click();
  const menu = page.getByTestId('at-leader-menu');
  // Leaders not on the board are listed but unavailable.
  await expect(menu.getByTestId('at-leader-stilgar')).toBeDisabled();
  await menu.getByTestId('at-leader-lady').click();
  let st = await readState(page);
  expect(st.atreidesDiceUsed).toBe(1);
  expect(st.atreidesSpentLeaders).toEqual(['Lady Jessica']);
  // The card picker opens straight away: draw 1, then pick the card you play.
  await expect(page.getByTestId('at-turn')).toContainText('Lady Jessica — play 1 Planning card');
  await expect(page.getByTestId('at-turn')).toContainText('Draw 1 Planning card first');
  await page.getByTestId('at-card-pick').selectOption('battle_language');
  await page.getByTestId('at-card-play').click();
  st = await readState(page);
  expect(st.atreidesDiceUsed).toBe(1); // the played card was free
  await page.getByRole('button', { name: 'Card resolved' }).click();
  await expect(page.getByTestId('task-panel')).toContainText('Harkonnen turn');
});

test('v2: Desert Power from Your action places 2 wormsigns without spending a die', async ({ page }) => {
  const s = atreidesTurnState();
  s.atreidesDiceUsed = 4; // 0 unused vs the Harkonnen's dice → Desert Power available
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-dp').click();
  await page.getByTestId('at-dp-worms').click();
  await page.locator('path[data-area="s1_14"]').dispatchEvent('click');
  await page.locator('path[data-area="s1_13"]').dispatchEvent('click');
  const after = await readState(page);
  expect(after.wormsigns.map((w) => w.area).sort()).toEqual(['s1_13', 's1_14']);
  expect(after.atreidesDiceUsed).toBe(4);
  // Desert Power was your turn: the Harkonnen roll next.
  await expect(page.getByTestId('task-panel')).toContainText('Harkonnen turn');
});

test('v2: the action phase alternates turns, and the phase advance leads only when it is over', async ({ page }) => {
  const s = atreidesTurnState();
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  await seed(page, s);
  await page.goto('/');
  const panel = page.getByTestId('task-panel');
  // The optional roll entry opens the phase; skip it (dice are only counted).
  await page.getByTestId('roll-skip').click();
  // Your turn: one primary action; the Harkonnen dice wait; "Actions done" is a quiet side door.
  await expect(panel).toContainText('Take one action');
  await expect(panel).not.toContainText('Roll');
  await expect(page.locator('.g-dice')).toHaveCount(0);
  await expect(panel.locator('.g-primary')).toHaveCount(1);
  await expect(panel.getByRole('button', { name: /Actions done/ })).toHaveClass(/g-quiet/);
  // Recorded on the table with Desert Power open: the app asks — Desert Power spends no die.
  await page.getByTestId('at-pass').click();
  await expect(page.getByTestId('table-ask')).toBeVisible();
  await page.getByTestId('at-pass-dp').click();
  await expect(panel).toContainText('Roll one Action die');
  expect((await readState(page)).atreidesDiceUsed ?? 0).toBe(0);
  // Back to my turn (a mis-tap) and forward again — this time a die was used.
  await panel.getByRole('button', { name: /Back to my turn/ }).click();
  await expect(panel).toContainText('Take one action');
  await page.getByTestId('at-pass').click();
  await page.getByTestId('at-pass-die').click();
  await expect(panel).toContainText('Roll one Action die');
  expect((await readState(page)).atreidesDiceUsed).toBe(1);
  // Rolling the die is the Harkonnen turn: once its directive is dealt with, it's yours again.
  await page.locator('.g-dice').getByRole('button', { name: 'Mentat' }).click();
  await expect(page.locator('.directive-card')).toBeVisible();
  await expect(panel).toContainText('Harkonnen turn');
  await page.locator('.directive-card').getByRole('button', { name: 'Dismiss' }).click();
  await expect(panel).toContainText('Take one action');
  // After the Harkonnen's last die the phase is over and "Actions done" becomes the primary step.
  const st = await readState(page);
  await seed(page, { ...st, harkonnenDiceUsed: 99, actionTurn: 'atreides' });
  await page.reload();
  await expect(panel).toContainText('Action phase over');
  await expect(panel.getByRole('button', { name: /Actions done/ })).toHaveClass(/g-primary/);
});

test('v2: both Regeneration Tanks move at the end of each turn that spends a die', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.atreidesObjective = [9, 9, 9];
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  // Stilgar on slot 2 of 3; Captain Aramsham on the last of 5 Harkonnen slots.
  s.legions = s.legions.map((l) => ({ ...l, leaders: l.leaders.filter((ld) => ld.name !== 'Stilgar' && ld.name !== 'Captain Aramsham') }));
  s.atreidesTank = ['Stilgar'];
  s.atreidesTankSlots = { Stilgar: 1 };
  s.harkonnenReserve = {
    ...s.harkonnenReserve,
    namedLeaders: s.harkonnenReserve.namedLeaders.filter((n) => n !== 'Captain Aramsham'),
    regenerationTank: ['Captain Aramsham'],
    regenerationSlots: { 'Captain Aramsham': 4 },
  };
  await seed(page, s);
  await page.goto('/');
  const panel = page.getByTestId('task-panel');
  await expect(panel.getByTestId('turn-tank')).toContainText('Stilgar (slot 2 of 3)');
  // Your die: Stilgar moves to the last slot.
  await page.getByTestId('at-pass').click();
  await page.getByTestId('at-pass-die').click();
  await expect(panel).toContainText('Roll one Action die');
  // The Harkonnen die: once the action is dealt with, Aramsham leaves their tank for the pool.
  await page.locator('.g-dice').getByRole('button', { name: 'Mentat' }).click();
  await page.locator('.directive-card').getByRole('button', { name: 'Dismiss' }).click();
  await expect(panel).toContainText('Take one action');
  await expect.poll(async () => (await readState(page)).harkonnenReserve.namedLeaders).toContain('Captain Aramsham');
  expect((await readState(page)).harkonnenReserve.regenerationTank).toEqual([]);
  await expect(panel.getByTestId('turn-tank')).toContainText('Stilgar (slot 3 of 3)');
  // Your next die: Stilgar is back.
  await page.getByTestId('at-pass').click();
  await page.getByTestId('at-pass-die').click();
  await expect.poll(async () => (await readState(page)).atreidesTank).toEqual([]);
  await openSheet(page, 'Atreides');
  await expect(page.locator('.sheet').getByTestId('tank-atreides-back')).toContainText('Stilgar');
});

test('v2: the docked task panel tucks away to a rail and comes back (remembered)', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  await seed(page, s);
  await page.goto('/');
  const panel = page.getByTestId('task-panel');
  await expect(panel).toContainText('Take one action');
  const mapBefore = (await page.locator('.stage').boundingBox())!.width;
  await expect(page.locator('.dock')).toBeHidden();
  await page.getByTestId('panel-hide').click();
  // Tucked away, the panel's sheets menu goes with it and the bottom dock comes back.
  await expect(page.locator('.dock')).toBeVisible();
  const show = page.getByTestId('panel-show');
  await expect(show).toContainText('Your turn · Atreides');
  await expect(page.getByTestId('at-open')).toHaveCount(0);
  await expect.poll(async () => (await page.locator('.stage').boundingBox())!.width).toBeGreaterThan(mapBefore + 200);
  await page.reload();
  await expect(page.getByTestId('panel-show')).toBeVisible();
  await page.getByTestId('panel-show').click();
  await expect(page.getByTestId('at-open')).toBeVisible();
  await expect(page.getByTestId('panel-hide')).toBeVisible();
});

test('v2: the docked panel shows the round at a glance below the step', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dwfa.v2.welcomed', 'yes'));
  await page.goto('/');
  const glance = page.getByTestId('round-glance');
  await expect(glance).toContainText('Gara Kulon');
  await expect(page.getByTestId('glance-at-dice')).toHaveText('4 of 4 left');
  // Your action (done on the table, a die used) spends a die; the menu's Log row shows it.
  await page.getByTestId('at-pass').click();
  await page.getByTestId('at-pass-die').click();
  await expect(page.getByTestId('glance-at-dice')).toHaveText('3 of 4 left');
  await expect(page.getByTestId('menu-log')).toContainText('Resolved on the table (1 die)');
});

test('v2: wide screens fold the sheets into a menu in the docked panel (no bottom dock)', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dwfa.v2.welcomed', 'yes'));
  await page.goto('/');
  const menu = page.getByTestId('side-menu');
  await expect(menu).toBeVisible();
  await expect(page.locator('.dock')).toBeHidden();
  // The menu sits between the step and the round at a glance.
  const menuBox = (await menu.boundingBox())!;
  const glanceBox = (await page.getByTestId('round-glance').boundingBox())!;
  expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(glanceBox.y + 1);
  // Closed rows carry a summary; More shows the app version.
  await expect(page.getByTestId('menu-at')).toContainText('4 of 4 dice');
  await expect(page.getByTestId('menu-more')).toContainText(/v\d+\.\d+\.\d+/);
  // One row open at a time.
  await page.getByTestId('menu-at').click();
  await expect(page.getByTestId('menu-at')).toHaveAttribute('aria-expanded', 'true');
  await page.getByRole('button', { name: 'Atreides dice used +1' }).click();
  await expect(page.getByTestId('menu-at')).toContainText('3 of 4 dice');
  await page.getByTestId('menu-more').click();
  await expect(page.getByTestId('menu-at')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('menu-version')).toHaveText(/^Version \d+\.\d+\.\d+$/);
  await page.getByRole('button', { name: /Undo last/ }).click();
  await expect(page.getByTestId('menu-at')).toContainText('4 of 4 dice');
  // "Full sheet" opens the sheet and folds the row away.
  await page.getByTestId('menu-more-full').click();
  await expect(page.locator('.sheet')).toContainText('Named saves');
  await expect(page.getByTestId('menu-more')).toHaveAttribute('aria-expanded', 'false');
});

test('v2: a Bene Gesserit token placed at the start of the phase is a 5th die', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.actionTurn = 'atreides';
  s.targetSietchId = 'gara_kulon';
  await seed(page, s);
  await page.goto('/');
  // A new game gives you 1 token (setup step 16); your first turn offers to place it (after the
  // optional roll entry, skipped here).
  await page.getByTestId('roll-skip').click();
  await expect(page.getByTestId('bg-offer')).toContainText('you hold 1');
  await page.getByTestId('bg-place').click();
  await expect(page.getByTestId('bg-offer')).toHaveCount(0);
  await expect(page.getByTestId('task-panel')).toContainText('5 of 5 dice left');
  await expect(page.getByTestId('glance-at-dice')).toHaveText('5 of 5 left (Bene Gesserit included)');
  const st = await readState(page);
  expect(st.atreidesBgSlotted).toBe(true);
  expect(st.beneGesserit.atreides).toBe(0);
});

test('v2: the log survives a reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('dwfa.v2.welcomed', 'yes'));
  await page.goto('/');
  await page.getByTestId('at-pass').click();
  await page.getByTestId('at-pass-die').click();
  await expect(page.getByTestId('menu-log')).toContainText('Resolved on the table (1 die)');
  await page.reload();
  await expect(page.getByTestId('menu-log')).toContainText('Resolved on the table (1 die)');
  await openSheet(page, 'Log');
  await expect(page.locator('.chron')).toContainText('Resolved on the table (1 die)');
});
