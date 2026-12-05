// Start-to-finish campaigns through the real UI — every phase of every round, both sides acting.
//
// 1. Atreides victory: new game → secret objective entered → each round the Harkonnen dice are
//    resolved (Mentat draws played through the card picker), the Atreides move a legion and
//    claim prescience, hazards are flipped and resolved (a sandworm appears), storms are rolled,
//    spice is harvested, and the next round begins — until the prescience goals are met.
// 2. The solo reroll rule and Target Sietch redraw, which only show up mid-campaign.
//
// (The Harkonnen supremacy win path is covered by v2-full-game "a campaign plays from round 1
// until someone wins".)

import { test, expect, type Page } from '@playwright/test';
import { newGameState } from '../src/engine/newGame';
import type { GameState } from '../src/engine/state';
import { STORAGE_KEY } from '../src/ui/persistence';
import { legalMoveDestinations } from '../src/engine/moveTargets';
import { HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS } from '../src/engine/planningCards';
import { AREAS } from '../src/engine/board';
import { harkonnenNeighbors } from '../src/engine/movement';

// Track-milestone alerts (supremacy / prescience steps) pop up mid-flow; acknowledge them
// whenever they get in the way, as a player at the table would.
test.beforeEach(async ({ page }) => {
  const alerts = page.getByTestId('track-alerts');
  await page.addLocatorHandler(alerts, async () => {
    // Alerts show one at a time; clear the whole queue.
    while (await alerts.isVisible()) await alerts.getByRole('button', { name: /^Done/ }).click();
  });
});

const saved = (page: Page): Promise<GameState> =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY);

/** Round-1 Game setup sheet (mandatory, p14–15): enter the objective and 2 Regulars per garrison. */
async function completeSetup(page: Page, goal = '2') {
  const setup = page.getByTestId('game-setup');
  await expect(setup).toBeVisible();
  const goals = setup.locator('.obj-inputs input');
  for (let i = 0; i < (await goals.count()); i++) await goals.nth(i).fill(goal);
  const rows = setup.locator('.garrison-entry tbody tr');
  for (let i = 0; i < (await rows.count()); i++) {
    const plus = rows.nth(i).getByRole('button', { name: /Regular \+1/ });
    await plus.click();
    await plus.click();
  }
  await setup.getByRole('button', { name: 'Save setup' }).click();
  await expect(setup).toBeHidden();
}

async function closeSheets(page: Page) {
  const veil = page.locator('.sheet-veil');
  if (await veil.isVisible().catch(() => false)) await veil.click({ position: { x: 5, y: 5 } });
  await expect(veil).toBeHidden();
}

/** Resolve every Harkonnen die available this round; Mentat draws are played as cards. */
async function harkonnenDice(page: Page, cardsPlayed: { n: number }) {
  for (const face of ['Leadership', 'Strategy', 'Deployment', 'Mentat', 'House']) {
    const die = page.locator('.g-dice').getByRole('button', { name: face });
    if (!(await die.isVisible().catch(() => false)) || !(await die.isEnabled())) continue;
    await die.click();
    const card = page.locator('.directive-card');
    await expect(card).toBeVisible();
    const confirm = card.getByRole('button', { name: /Confirm/ });
    const battle = card.getByRole('button', { name: /To battle/ });
    const special = card.locator('.leader-special');
    if (await special.isVisible().catch(() => false)) {
      // A named leader's special replaces the regular action (solo p39).
      const picker = special.locator('select#mentat-card');
      if (await picker.isVisible().catch(() => false)) {
        // Thufir / Gaius: draw 3 and play them (plus any "play 1 more" follow-ups).
        for (let i = 0; i < 8 && (await picker.isVisible().catch(() => false)); i++) {
          const group = (await picker.locator('optgroup').first().getAttribute('label')) ?? '';
          const deck = group.startsWith('Corrino') ? CORRINO_ALLY_CARDS : HOUSE_HARKONNEN_CARDS;
          await picker.selectOption(deck[(cardsPlayed.n + i) % deck.length].id);
          await special.getByRole('button', { name: /No effect → Reinforcements/ }).click();
        }
        cardsPlayed.n += 1;
      } else {
        await special.getByRole('button', { name: /Apply \d+ auto steps?|Done — special resolved/ }).click();
      }
    } else if (await battle.isVisible().catch(() => false)) {
      await battle.click();
      const bs = page.locator('.battle-screen');
      const rank = bs.getByRole('button', { name: /^Rank \d$/ }).first();
      const reveal = bs.getByRole('button', { name: /Reveal & begin/ });
      const begin = bs.getByRole('button', { name: /Begin battle|Take it/ });
      await expect(rank.or(reveal).or(begin).first()).toBeVisible();
      if (await rank.isVisible()) await rank.click();
      if (await reveal.isVisible().catch(() => false)) await reveal.click();
      else if (await begin.isVisible().catch(() => false)) await begin.click();
      const apply = bs.getByRole('button', { name: 'Apply round' });
      const done = bs.getByRole('button', { name: 'Apply to the game' });
      for (let i = 0; i < 8; i++) {
        await expect(apply.or(done).first()).toBeVisible();
        if (await done.isVisible()) break;
        // The Atreides defenders hit hard: the bot is repelled (wiped out or ceases at ≤ half power).
        for (let j = 0; j < 6; j++) await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
        await apply.click();
      }
      await done.click();
    } else if (await confirm.isVisible().catch(() => false)) {
      await confirm.click();
    } else if (face === 'Mentat') {
      // Draw 2 and play them right in the directive: card 1 from one deck, card 2 from the other.
      // A card saying "Then, play 1 Planning card" adds one more draw to the queue.
      const picker = card.locator('select#mentat-card');
      for (let i = 0; i < 8 && (await picker.isVisible().catch(() => false)); i++) {
        const group = (await picker.locator('optgroup').first().getAttribute('label')) ?? '';
        const deck = group.startsWith('Corrino') ? CORRINO_ALLY_CARDS : HOUSE_HARKONNEN_CARDS;
        await picker.selectOption(deck[cardsPlayed.n % deck.length].id);
        await card.getByRole('button', { name: /Apply \d+ auto steps?|Done — card resolved/ }).click();
        await expect(page.locator('.toast2')).toContainText('Mentat card');
      }
      cardsPlayed.n += 1;
    } else {
      await card.getByRole('button', { name: 'Dismiss' }).click();
    }
    await expect(card).toBeHidden();

  }
}

/** One Atreides turn: march a legion to a legal neighbour picked on the map. */
async function atreidesMove(page: Page) {
  const s = await saved(page);
  for (const l of s.legions.filter((x) => x.faction === 'atreides')) {
    const dests = [...legalMoveDestinations(s, l)].filter(
      (d) => !s.wormsigns.some((w) => w.area === d) && !s.testingStations.some((t) => t.area === d),
    );
    if (dests.length === 0) continue;
    await page.locator(`path[data-area="${l.area}"]`).dispatchEvent('click');
    await page.locator('.area-sheet .as-legion.atreides').getByRole('button', { name: /Move/ }).first().click();
    await expect(page.locator('.guide')).toContainText('Choose a destination');
    await page.locator(`path[data-area="${dests[0]}"]`).dispatchEvent('click');
    await expect(page.locator('.toast2')).toContainText('Legion moved');
    return;
  }
}

/** Claim prescience on the marker furthest below its goal (max 2 per round). */
async function claimPrescience(page: Page, times: number) {
  await page.getByRole('button', { name: 'Atreides', exact: true }).click();
  for (let i = 0; i < times; i++) {
    const s = await saved(page);
    const goals = s.atreidesObjective!;
    const idx = s.tracks.prescience.findIndex((v, k) => v < goals[k]);
    if (idx < 0) break;
    const label = ['Kwisatz Haderach', 'Sand Dwellers', 'Jihad'][idx];
    await page.getByRole('button', { name: `${label} +1` }).click();
  }
}

/** Desert Hazards: place signs, flip them (a sandworm appears on one), storms, done. */
async function hazards(page: Page) {
  const apply = page.getByRole('button', { name: /Apply wormsigns|Resolve signs|Continue to storms/ });
  await expect(apply).toBeVisible();
  await apply.click();
  const resolved = page.getByRole('button', { name: /Signs resolved/ });
  if (await resolved.isVisible().catch(() => false)) {
    // Flip one sign into a sandworm through the area sheet.
    const s = await saved(page);
    const sign = s.wormsigns.find(
      (w) => !s.legions.some((l) => l.area === w.area) && !s.vehicles.some((v) => v.location === w.area),
    );
    if (sign) {
      await page.locator(`path[data-area="${sign.area}"]`).dispatchEvent('click');
      await page.locator('.area-sheet').getByRole('button', { name: /Sandworm appears/ }).click();
      await expect(page.locator('.toast2')).toContainText('Sandworm placed');
      expect((await saved(page)).sandworms.some((w) => w.area === sign.area)).toBe(true);
    }
    await resolved.click();
    expect((await saved(page)).wormsigns).toHaveLength(0);
  }
  const storms = page.getByRole('button', { name: 'Apply storms' });
  if (await storms.isVisible().catch(() => false)) {
    await page.locator('.pp-storm').first().getByRole('button', { name: 'swords +1' }).click();
    await storms.click();
  }
  await page.getByRole('button', { name: /Hazards done/ }).click();
}

test('campaign: the Atreides play every phase and win by prescience', async ({ page }) => {
  test.setTimeout(300_000);
  page.on('dialog', (d) => d.accept());
  await page.goto('/');
  const demo = page.getByRole('button', { name: /I know the drill/ });
  if (await demo.isVisible().catch(() => false)) await demo.click();
  await page.getByRole('button', { name: 'More' }).click();
  await page.getByRole('button', { name: /New game/ }).click();
  await page.getByRole('button', { name: 'Start new game' }).click();
  await expect(page.locator('.rb-round')).toHaveText('R1');

  // Setup checks: the solo Reinforcements deck starts empty — each round's start adds 2 (p37).
  expect((await saved(page)).decks.reinforcements).toBe(0);

  // Mandatory setup: Begin round 1 is locked until the objective (2 / 2 / 2) and garrisons are in.
  await expect(page.getByRole('button', { name: /Begin round 1$/ })).toHaveCount(0);
  await completeSetup(page, '2');

  const scene = page.locator('.victory');
  const cardsPlayed = { n: 0 };
  await page.getByRole('button', { name: /Begin round 1$/ }).click();

  for (let round = 1; round <= 4; round++) {
    await expect(page.locator('.rb-round')).toHaveText(`R${round}`);
    await expect(page.locator('.rb-phase.on')).toHaveText('Vehicles');
    await page.getByRole('button', { name: /Vehicles placed/ }).click();

    // Action resolution: the Atreides act, the bot answers with its dice.
    await atreidesMove(page);
    await harkonnenDice(page, cardsPlayed);
    await claimPrescience(page, 2);
    if (await scene.isVisible().catch(() => false)) break;
    await closeSheets(page);
    await page.getByRole('button', { name: /Actions done/ }).click();

    await hazards(page);
    await page.getByRole('button', { name: /Apply harvest/ }).click();
    await page.getByRole('button', { name: /Continue to round end/ }).click();
    const next = page.getByRole('button', { name: new RegExp(`Start round ${round + 1}`) });
    await expect(next.or(scene).first()).toBeVisible();
    if (await scene.isVisible()) break;
    await next.click();
  }

  await expect(scene).toBeVisible();
  await expect(scene).toContainText('The Sleeper Awakens');
  const end = await saved(page);
  expect(end.tracks.prescience).toEqual([2, 2, 2]);
  expect(end.decks.planningDiscard.house_harkonnen + end.decks.planningDiscard.corrino_ally).toBeGreaterThan(0);
});

test('reroll rule: a Harkonnen face with full dashboard slots cannot be used again', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  s.harkonnenDiceUsed = 3;
  s.harkonnenSpentFaces = ['mentat', 'mentat', 'mentat'];
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  const mentat = page.locator('.g-dice').getByRole('button', { name: 'Mentat' });
  await expect(mentat).toBeDisabled();
  await expect(mentat).toHaveAttribute('title', /roll the die again/);
  await expect(page.locator('.g-dice').getByRole('button', { name: 'Strategy' })).toBeEnabled();
  // The ⓘ explains why, and where the rule is printed.
  await page.getByRole('button', { name: /Rule: Reroll rule/ }).click();
  const rule = page.getByRole('dialog', { name: /Reroll rule/ });
  await expect(rule).toContainText('roll the die again');
  await expect(rule).toContainText('Rulebook p38');
  await rule.getByRole('button', { name: 'Close rule' }).click();
  await expect(rule).toBeHidden();
});

test('rule ⓘ buttons explain battle restrictions with rulebook pages', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  s.legions = [
    ...s.legions,
    { faction: 'harkonnen', area: 's1_11', units: { regular: 3, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] },
  ];
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');

  // Battle: the reinforcements line cites the solo combat rule.
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  const bs = page.locator('.battle-screen');
  const rank = bs.getByRole('button', { name: 'Rank 2' });
  if (await rank.isVisible().catch(() => false)) await rank.click();
  const reveal = bs.getByRole('button', { name: /Reveal & begin/ });
  const begin = bs.getByRole('button', { name: /Begin battle/ });
  await expect(reveal.or(begin).first()).toBeVisible();
  if (await reveal.isVisible()) await reveal.click();
  else await begin.click();
  await bs.getByRole('button', { name: /Rule: Harkonnen Reinforcements deck/ }).click();
  const r1 = page.getByRole('dialog', { name: /Reinforcements deck/ });
  await expect(r1).toContainText('Rulebook p37');
  await expect(r1).toContainText('p41');
  await page.keyboard.press('Escape');
  await expect(r1).toBeHidden();
  // The solo "no continue cost vs a sietch" exemption is explained too.
  await bs.getByRole('button', { name: /Rule: Paying 1 hit to continue/ }).click();
  await expect(page.getByRole('dialog', { name: /Paying 1 hit/ })).toContainText('never pay');
});


test('destroying the Target Sietch draws a new one at once', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.harvestingSector = 's3';
  s.targetSietchId = 'gara_kulon';
  s.legions = [
    ...s.legions.filter((l) => l.area !== 'gara_kulon'),
    { faction: 'harkonnen', area: 's1_11', units: { regular: 4, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] },
  ];
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  await page.locator('path[data-area="gara_kulon"]').dispatchEvent('click');
  await page.getByRole('button', { name: /Battle — Harkonnen attack from/ }).click();
  const bs = page.locator('.battle-screen');
  const rank = bs.getByRole('button', { name: 'Rank 2' });
  if (await rank.isVisible().catch(() => false)) await rank.click();
  await bs.getByRole('button', { name: /Take it|Begin battle/ }).click();
  await bs.getByRole('button', { name: 'Apply to the game' }).click();
  const after = await saved(page);
  expect(after.sietches.find((x) => x.area === 'gara_kulon')!.destroyed).toBe(true);
  expect(after.targetSietchId).toBeTruthy();
  expect(after.targetSietchId).not.toBe('gara_kulon');
});

test('Mentat: the directive picks card 1 then card 2 from alternating decks and plays both', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  s.lastHarkonnenDiscard = 'house_harkonnen'; // Harkonnen card on top → start with Corrino Ally
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  await page.locator('.g-dice').getByRole('button', { name: 'Mentat' }).click();
  const card = page.locator('.directive-card');
  await expect(card).toContainText('Card 1 of 2 — draw from Corrino Ally');
  const picker = card.locator('select#mentat-card');
  await expect(picker.locator('optgroup').first()).toHaveAttribute('label', 'Corrino Ally (this draw)');
  await picker.selectOption(CORRINO_ALLY_CARDS[0].id);
  await expect(card.locator('.ts-steps li').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/mentat-card1.png' });
  await card.getByRole('button', { name: /→ card 2/ }).click();
  // Rage Overcame Shaddam IV brings the Emperor in and says "Then, play 1 Planning card": one
  // more draw joins the queue, from the other deck (p40).
  await expect(card).toContainText('Card 2 of 3 — draw from House Harkonnen');
  await picker.selectOption(HOUSE_HARKONNEN_CARDS[0].id);
  await card.getByRole('button', { name: /No effect → Reinforcements/ }).click();
  await expect(card).toContainText('Card 3 of 3 — draw from Corrino Ally');
  await picker.selectOption(CORRINO_ALLY_CARDS[3].id);
  await card.getByRole('button', { name: /Done — card resolved|Apply \d+ auto steps?/ }).click();
  await expect(card).toBeHidden();
  const end = await saved(page);
  expect(end.decks.planningDiscard.corrino_ally).toBe(2);
  expect(end.harkonnenReserve.namedLeaders).toContain('Emperor Shaddam IV');
});

test('guided setup flips the Harkonnen starting tokens into figures (p14)', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Walk me through the setup/ }).click();
  const wizard = page.getByRole('dialog', { name: 'Guided setup' });
  await wizard.getByRole('button', { name: /Harkonnen settlements/ }).click();
  await expect(wizard).toContainText('flip them faceup');
  await wizard.getByRole('button', { name: 'Arrakeen Sardaukar +1' }).click();
  await wizard.getByRole('button', { name: 'Arrakeen Regular +1' }).click();
  await wizard.getByRole('button', { name: 'Arrakeen Bashar +1' }).click();
  await page.screenshot({ path: 'test-results/setup-garrisons.png' });
  // Jump to the last step and start.
  await wizard.locator('.wizard-dot').last().click();
  await wizard.getByRole('button', { name: 'Start the game' }).click();
  const s = await saved(page);
  const ark = s.legions.find((l) => l.faction === 'harkonnen' && l.area === 'arrakeen')!;
  expect(ark.deploymentTokens).toBe(0);
  expect(ark.units).toEqual({ regular: 1, elite: 0, special_elite: 1 });
  expect(s.harkonnenReserve.units.special_elite).toBe(7);
  // The other five still hold tokens (and no objective was entered), so the Game setup sheet
  // opens for just those, and round 1 stays locked until they're saved.
  const setup = page.getByTestId('game-setup');
  await expect(setup).toBeVisible();
  await expect(setup.locator('.garrison-entry tbody tr')).toHaveCount(5);
  await expect(setup.getByRole('button', { name: 'Save setup' })).toBeDisabled();
  await page.screenshot({ path: 'test-results/game-setup-sheet.png' });
  await completeSetup(page, '3');
  const done = await saved(page);
  expect(done.atreidesObjective).toEqual([3, 3, 3]);
  expect(done.legions.filter((l) => l.faction === 'harkonnen' && l.deploymentTokens > 0)).toHaveLength(0);
  await expect(page.getByRole('button', { name: /Begin round 1$/ })).toBeVisible();
});

test('an Atreides legion ending its move on a lone harvester destroys it (p33)', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  const leg = s.legions.find((l) => l.faction === 'atreides')!;
  const dest = [...legalMoveDestinations(s, leg)].find((d) => !s.testingStations.some((t) => t.area === d))!;
  s.vehicles = [{ type: 'harvester', location: dest }] as typeof s.vehicles;
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  await page.locator(`path[data-area="${leg.area}"]`).dispatchEvent('click');
  await page.locator('.area-sheet .as-legion.atreides').getByRole('button', { name: /Move/ }).first().click();
  await expect(page.locator('.guide')).toContainText('Choose a destination');
  await page.locator(`path[data-area="${dest}"]`).dispatchEvent('click');
  await expect(page.locator('.toast2')).toContainText('harvester');
  const end = await saved(page);
  expect(end.vehicles.some((v) => v.type === 'harvester' && v.location === dest)).toBe(false);
});

test('a Harkonnen legion moving onto a wormsign reveals it; a sandworm forces a retreat (p30)', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  // A lone Harkonnen legion next to a deep-desert wormsign.
  const deep = Object.keys(AREAS).find((id) => {
    if (!AREAS[id].deep || AREAS[id].terrain !== 'desert') return false;
    return s.legions.every((l) => l.area !== id) && !s.sietches.some((x) => x.area === id);
  })!;
  const from = harkonnenNeighbors(deep).find(
    (n) => AREAS[n].terrain === 'desert' && s.legions.every((l) => l.area !== n) && !s.sietches.some((x) => x.area === n),
  )!;
  s.legions = [...s.legions, { faction: 'harkonnen', area: from, units: { regular: 3, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] }];
  s.wormsigns = [{ area: deep }];
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  await page.locator(`path[data-area="${from}"]`).dispatchEvent('click');
  await page.locator('.area-sheet .as-legion.harkonnen').getByRole('button', { name: /Move/ }).first().click();
  await page.locator(`path[data-area="${deep}"]`).dispatchEvent('click');
  await expect(page.locator('.toast2')).toContainText('reveal the wormsign');
  // The destination's sheet opens with the reveal prompt.
  const reveal = page.getByRole('group', { name: 'Reveal the wormsign' });
  await expect(reveal).toBeVisible();
  await reveal.getByRole('button', { name: 'Sandworm' }).click();
  const retreat = page.getByRole('group', { name: 'Sandworm with the Harkonnen legion' });
  await expect(retreat).toContainText('must retreat');
  await page.screenshot({ path: 'test-results/worm-retreat.png' });
  await retreat.getByRole('button', { name: /^→/ }).first().click();
  await expect(page.locator('.toast2')).toContainText('retreats');
  const end = await saved(page);
  expect(end.wormsigns).toEqual([]);
  expect(end.sandworms).toEqual([{ area: deep }]);
  expect(end.legions.some((l) => l.faction === 'harkonnen' && l.area === deep)).toBe(false);
});

test('leader specials: the Baron takes the first House roll, then his card is spent for the round', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  s.legions = [...s.legions, { faction: 'harkonnen', area: 's1_11', units: { regular: 3, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] }];
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  const house = page.locator('.g-dice').getByRole('button', { name: 'House' });
  await house.click();
  const card = page.locator('.directive-card');
  await expect(card).toContainText('Baron Harkonnen: special action');
  await expect(card.locator('.ts-steps li').first()).toContainText('Elite');
  await page.screenshot({ path: 'test-results/leader-special.png' });
  await card.getByRole('button', { name: /Apply \d+ auto steps?/ }).click();
  await expect(card).toBeHidden();
  const mid = await saved(page);
  expect(mid.harkonnenSpentLeaders).toContain('Baron Harkonnen');
  expect(mid.legions.find((l) => l.area === 's1_11')!.units.elite).toBe(3);
  // Second House roll: the card is face down, so the regular House action runs.
  await house.click();
  await expect(card.getByTestId('leader-note')).toContainText('already spent');
  await card.getByRole('button', { name: 'Dismiss' }).click();
  // The ⓘ explains when the bot uses specials.
  await page.getByRole('button', { name: 'Harkonnen', exact: true }).click();
  await expect(page.getByTestId('hk-leaders')).toContainText('card spent this round');
});

test('leader specials: Captain Aramsham takes a Deployment roll and drops Sardaukar', async ({ page }) => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.targetSietchId = 'gara_kulon';
  s.harvestingSector = 's3';
  await page.addInitScript(([k, j]) => localStorage.setItem(k, j), [STORAGE_KEY, JSON.stringify(s)] as const);
  await page.goto('/');
  await page.locator('.g-dice').getByRole('button', { name: 'Deployment' }).click();
  const card = page.locator('.directive-card');
  await expect(card).toContainText('Captain Aramsham: special action');
  await card.getByRole('button', { name: /Apply \d+ auto steps?/ }).click();
  await expect(card).toBeHidden();
  const end = await saved(page);
  expect(end.harkonnenReserve.units.special_elite).toBe(s.harkonnenReserve.units.special_elite - 1);
  expect(end.harkonnenSpentLeaders).toEqual(['Captain Aramsham']);
});
