// Every card in the game, played through the real UI.
//
// - Each Harkonnen planning card (House Harkonnen + Corrino Ally): pick it in the Harkonnen
//   sheet, check every resolved step renders, commit it, and verify the saved game equals what
//   the engine says the card does (units placed, swaps, wormsign discards, draws onto the
//   Reinforcements deck, the card landing in its discard pile).
// - Each Harkonnen named-leader special: same flow.
// - Each Atreides planning card (House Atreides + Fremen Ally): the reference lookup shows its
//   printed (or solo-overridden) text.

import { test, expect, type Page } from '@playwright/test';
import { newGameState } from '../src/engine/newGame';
import type { GameState } from '../src/engine/state';
import { STORAGE_KEY } from '../src/ui/persistence';
import { HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS } from '../src/engine/planningCards';
import { HOUSE_ATREIDES_CARDS, FREMEN_ALLY_CARDS } from '../src/engine/atreidesCards';
import { NAMED_LEADERS } from '../src/engine/leaders';
import { resolveCardPlay, commitCardPlay } from '../src/engine/cardEffects';
import { cardChoices } from '../src/engine/equalChoices';
import { resolveLeaderSpecial, CARD_DRAW_LEADERS } from '../src/engine/leaderEffects';
import { applyEffectSteps } from '../src/engine/effectSteps';
import { syncTokenPool } from '../src/engine/revealTokens';
import { syncLeaderEntries } from '../src/engine/leaderEntry';
import { fillHarkonnenPool } from '../src/engine/figureBudget';
import { openSheet } from './helpers';

/** A busy mid-game board so every card has something to act on. */
function richState(): GameState {
  const s = newGameState();
  s.round = 3;
  s.phase = 'action_resolution';
  s.harvestingSector = 's3';
  s.targetSietchId = 'gara_kulon';
  s.legions = [
    ...s.legions.filter((l) => !['carthag', 'arrakeen', 's1_11', 's1_5'].includes(l.area)),
    // Forward strike legion next to the target sietch: Rabban + elites + a Sardaukar.
    {
      faction: 'harkonnen', area: 's1_11', deploymentTokens: 0,
      units: { regular: 3, elite: 1, special_elite: 1 },
      leaders: [{ kind: 'named', faction: 'harkonnen', name: 'Beast Rabban' }],
    },
    { faction: 'harkonnen', area: 'carthag', deploymentTokens: 0, units: { regular: 2, elite: 1, special_elite: 0 }, leaders: [{ kind: 'generic', faction: 'harkonnen' }] },
    { faction: 'harkonnen', area: 'arrakeen', deploymentTokens: 0, units: { regular: 2, elite: 0, special_elite: 0 }, leaders: [] },
    // An Atreides legion with a named leader in reach of the Harkonnen (Hunter-Seeker, Shigawire).
    { faction: 'atreides', area: 's1_5', deploymentTokens: 0, units: { regular: 2, elite: 0, special_elite: 0 }, leaders: [{ kind: 'named', faction: 'atreides', name: 'Gurney Halleck' }] },
  ];
  s.wormsigns = [{ area: 's1_10' }, { area: 's3_1' }, { area: 's4_1' }, { area: 's2_1' }];
  s.vehicles = [{ type: 'harvester', location: 's3_4' }];
  s.harkonnenReserve = {
    ...s.harkonnenReserve,
    units: { regular: 8, elite: 5, special_elite: 5 },
    bashars: 2,
    namedLeaders: ['Thufir Hawat', 'Baron Harkonnen', 'Captain Aramsham'],
  };
  // As the app loads it: the reserve holds every figure not on the board.
  return fillHarkonnenPool(s);
}

async function seed(page: Page, state: GameState) {
  await page.addInitScript(
    ([key, json]) => {
      // Seed once per test: later navigations must keep what the app saved.
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, json);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [STORAGE_KEY, JSON.stringify(state)] as const,
  );
}

const saved = (page: Page): Promise<GameState> =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k)!), STORAGE_KEY);

/** The slices of state a card can touch — compared after a JSON round trip. */
// The app re-derives rule invariants after every change (token pool p42, leader entries p32),
// so compare against the engine result run through the same normalisation.
const slice = (raw: GameState) => {
  const s = syncLeaderEntries(syncTokenPool(raw));
  return JSON.parse(
    JSON.stringify({
      legions: s.legions,
      reserve: s.harkonnenReserve,
      decks: s.decks,
      wormsigns: s.wormsigns,
      vehicles: s.vehicles,
      sandworms: s.sandworms,
    }),
  );
};

async function openHarkonnenSheet(page: Page) {
  await page.goto('/');
  await openSheet(page, 'Harkonnen');
  return page.locator('select:has(option[value^="card:"])');
}

async function commitSelection(page: Page) {
  await page
    .locator('.sheet')
    .getByRole('button', { name: /Apply \d+ auto steps?|Done — card resolved/ })
    .click();
}

test.describe('Harkonnen planning cards', () => {
  for (const card of [...HOUSE_HARKONNEN_CARDS, ...CORRINO_ALLY_CARDS]) {
    test(`${card.deck === 'house_harkonnen' ? 'House Harkonnen' : 'Corrino Ally'} — ${card.name} (${card.id})`, async ({ page }) => {
      const s = richState();
      await seed(page, s);
      const picker = await openHarkonnenSheet(page);
      await picker.selectOption(`card:${card.id}`);

      const res = resolveCardPlay(card.id, s)!;
      const steps = page.locator('.ts-steps li');
      await expect(steps).toHaveCount(res.steps.length);
      for (let i = 0; i < res.steps.length; i++) {
        // Every step names its action; AI-made choices carry concrete areas, never "of your choice".
        await expect(steps.nth(i)).toContainText(res.steps[i].text.slice(0, 40));
        expect(res.steps[i].text).not.toMatch(/of your choice/i);
      }

      await commitSelection(page);
      await expect(page.locator('.toast2')).toContainText('Card played');
      const expected = slice(commitCardPlay(s, card.id));
      await expect.poll(async () => slice(await saved(page))).toEqual(expected);
      // The played card left its pile and sits in its discard pile.
      const after = await saved(page);
      expect(after.decks.planningDiscard[card.deck]).toBe(s.decks.planningDiscard[card.deck] + 1);
    });
  }

  test('a card with no effect goes onto the Reinforcements deck instead', async ({ page }) => {
    const s = richState();
    await seed(page, s);
    const picker = await openHarkonnenSheet(page);
    await picker.selectOption('card:hunter_seeker');
    await page.getByRole('button', { name: 'No effect → Reinforcements' }).click();
    await expect(page.locator('.toast2')).toContainText('Card had no effect');
    await expect.poll(async () => (await saved(page)).decks.reinforcements).toBe(s.decks.reinforcements + 1);
    const after = await saved(page);
    expect(after.decks.planningDiscard.house_harkonnen).toBe(0);
  });
});

test.describe('Harkonnen named-leader specials', () => {
  for (const leader of NAMED_LEADERS) {
    test(`${leader.name}`, async ({ page }) => {
      const s = richState();
      await seed(page, s);
      const picker = await openHarkonnenSheet(page);
      await picker.selectOption(`leader:${leader.name}`);
      const deck = CARD_DRAW_LEADERS[leader.name];
      if (deck) {
        // Thufir / Gaius (solo p42): draw 3 from their deck and play each — the card queue opens.
        const label = deck === 'house_harkonnen' ? 'House Harkonnen' : 'Corrino Ally';
        await expect(page.getByTestId('leader-special')).toContainText(`Card 1 of 3 — draw from ${label}`);
        await page.locator('select#mentat-card').selectOption(deck === 'house_harkonnen' ? 'hunter_seeker' : 'hope_clouds_observation');
        await page.getByRole('button', { name: /No effect → Reinforcements/ }).click();
        await expect(page.getByTestId('leader-special')).toContainText(`Card 2 of 3 — draw from ${label}`);
        await expect.poll(async () => (await saved(page)).harkonnenSpentLeaders).toEqual([leader.name]);
        return;
      }
      const res = resolveLeaderSpecial(leader.name, s)!;
      await expect(page.locator('.ts-steps li')).toHaveCount(res.steps.length);
      await page.locator('.sheet').getByRole('button', { name: /Apply \d+ auto steps?|Done — special resolved/ }).click();
      await expect(page.locator('.toast2')).toContainText(`${leader.name}: special action`);
      await expect.poll(async () => slice(await saved(page))).toEqual(slice(applyEffectSteps(s, res.steps)));
      // The leader card is spent until the next round (p19).
      expect((await saved(page)).harkonnenSpentLeaders).toEqual([leader.name]);
    });
  }
});

test.describe('If you can, you choose (p37)', () => {
  test('a card with equal options lists them, and the one you pick is applied', async ({ page }) => {
    const s = richState();
    const card = [...HOUSE_HARKONNEN_CARDS, ...CORRINO_ALLY_CARDS].find((c) => cardChoices(s, c.id, []).length > 1 && resolveCardPlay(c.id, s)!.steps.every((st) => !st.fight))!;
    const pick = cardChoices(s, card.id, [])[1];
    await seed(page, s);
    const picker = await openHarkonnenSheet(page);
    await picker.selectOption(`card:${card.id}`);
    await page.locator('#equal-card').selectOption('1');
    await expect(page.locator('#equal-card option').first()).toHaveText(pick.label);
    await page.locator('.sheet').getByRole('button', { name: /Apply \d+ auto steps?/ }).click();
    const { prefer: _chosen, ...want } = commitCardPlay({ ...s, prefer: pick.prefer }, card.id);
    await expect.poll(async () => slice(await saved(page))).toEqual(slice(want));
    expect(await saved(page)).not.toHaveProperty('prefer');
  });
});

test.describe('Atreides planning cards (reference lookup)', () => {
  for (const card of [...HOUSE_ATREIDES_CARDS, ...FREMEN_ALLY_CARDS]) {
    test(`${card.deck === 'house_atreides' ? 'House Atreides' : 'Fremen Ally'} — ${card.name} (${card.id})`, async ({ page }) => {
      await seed(page, richState());
      await page.goto('/');
      await openSheet(page, 'Atreides');
      await page.locator('select:has(option:text("— look up a card —"))').selectOption(card.id);
      await expect(page.locator('.ys-cardtext')).toHaveText(card.text);
    });
  }
});
