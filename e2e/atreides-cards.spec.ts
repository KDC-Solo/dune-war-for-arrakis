// Every Atreides Planning card with a board shortcut, checked against its printed text
// (src/engine/atreidesCards.ts): the card is played through "Your action", its shortcuts are
// tapped on the board, and the saved game must show what the card says — not just whatever the
// app computed. Glowing areas are read from the map (data-glow) to check where each card may act.

import { test, expect, type Page } from '@playwright/test';
import { openSheet, takeLosses } from './helpers';
import { newGameState } from '../src/engine/newGame';
import type { GameState, Legion } from '../src/engine/state';
import { STORAGE_KEY } from '../src/ui/persistence';

const seed = (page: Page, s: GameState) =>
  page.addInitScript(([k, json]) => localStorage.setItem(k, json), [STORAGE_KEY, JSON.stringify(s)] as const);
const saved = async (page: Page): Promise<GameState> =>
  JSON.parse((await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY))!) as GameState;
const glowing = async (page: Page): Promise<string[]> =>
  (await page.locator('[data-glow]').evaluateAll((els) => els.map((e) => e.getAttribute('data-glow')!))).sort();
const tap = (page: Page, area: string) => page.locator(`path[data-area="${area}"]`).first().dispatchEvent('click');

const at = (area: string, units: Partial<Legion['units']>, leaders: string[] = [], tokens = 0): Legion => ({
  faction: 'atreides',
  area,
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  deploymentTokens: tokens,
  leaders: leaders.map((n) => (n === 'naib' ? { kind: 'generic', faction: 'atreides' } : { kind: 'named', faction: 'atreides', name: n })),
});
const hk = (area: string, units: Partial<Legion['units']>, leaders: string[] = []): Legion => ({
  faction: 'harkonnen',
  area,
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  deploymentTokens: 0,
  leaders: leaders.map((n) => (n === 'bashar' ? { kind: 'generic', faction: 'harkonnen' } : { kind: 'named', faction: 'harkonnen', name: n })),
});

/** Sector 1 and its neighbours, cleared: your legion at s1_11, a Harkonnen legion next door. */
function board(edit: (s: GameState) => void = () => {}): GameState {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.actionTurn = 'atreides';
  s.atreidesObjective = [9, 9, 9];
  s.testingStations = [];
  s.wormsigns = [];
  s.sandworms = [];
  s.vehicles = [];
  const far = new Set(['s1_11', 's1_8', 's1_12', 's1_7', 's1_13', 's1_14', 's1_4', 's1_1', 's1_2', 's2_2']);
  s.legions = s.legions.filter((l) => !far.has(l.area));
  s.legions.push(at('s1_11', { regular: 2, elite: 2, special_elite: 1 }, ['naib']), hk('s1_8', { regular: 2 }, ['Beast Rabban']));
  s.harkonnenReserve = { ...s.harkonnenReserve, namedLeaders: s.harkonnenReserve.namedLeaders.filter((n) => n !== 'Beast Rabban') };
  edit(s);
  return s;
}

async function play(page: Page, s: GameState, card: string) {
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-card').click();
  await page.getByTestId('at-card-pick').selectOption(card);
  await page.getByTestId('at-card-play').click();
  return page.getByTestId('at-card-tools');
}
const atreidesAt = (s: GameState, a: string) => s.legions.find((l) => l.faction === 'atreides' && l.area === a);
const harkonnenAt = (s: GameState, a: string) => s.legions.find((l) => l.faction === 'harkonnen' && l.area === a);

test.describe('Atreides cards do what they say', () => {
  test('War Plan — "Move OR attack": using one closes the other', async ({ page }) => {
    const tools = await play(page, board(), 'war_plan');
    await tools.getByRole('button', { name: /Move a legion/ }).click();
    await tap(page, 's1_11');
    await tap(page, 's1_7');
    await expect(page.getByTestId('at-card-tools').getByRole('button', { name: /^Attack/ })).toBeDisabled();
    expect(atreidesAt(await saved(page), 's1_7')).toBeTruthy();
  });

  test('Battle Language — "Move OR make a Surprise Attack" with a Leader', async ({ page }) => {
    const tools = await play(page, board(), 'battle_language');
    await tools.getByRole('button', { name: /Surprise attack/ }).click();
    await expect(page.getByTestId('at-turn')).toContainText('Surprise attack');
  });

  test('Smugglers — Gurney not in play: only "Gurney enters play"; in play: the other branch', async ({ page }) => {
    let tools = await play(page, board(), 'smugglers_a');
    await expect(tools.getByRole('button')).toHaveCount(1);
    await expect(tools).toContainText('Place Gurney Halleck + 2 Elites');
    tools = await play(page, board((s) => atreidesAt(s, 's1_11')!.leaders.push({ kind: 'named', faction: 'atreides', name: 'Gurney Halleck' })), 'smugglers_a');
    await expect(tools).not.toContainText('Place Gurney Halleck');
    await expect(tools).toContainText('Place 2 wormsigns');
    await expect(tools).toContainText('Move a legion');
  });

  test('Smugglers (C) — remove 2 Harvesters from Gurney\'s Sector only', async ({ page }) => {
    const s = board((st) => {
      atreidesAt(st, 's1_11')!.leaders.push({ kind: 'named', faction: 'atreides', name: 'Gurney Halleck' });
      st.vehicles = ['s1_13', 's1_14', 's1_4', 's2_2'].map((location) => ({ type: 'harvester' as const, location }));
    });
    const tools = await play(page, s, 'smugglers_c');
    await tools.getByRole('button', { name: /Remove 2 harvesters/ }).click();
    expect(await glowing(page)).toEqual(['s1_13', 's1_14', 's1_4']);
    await tap(page, 's1_13');
    await tap(page, 's1_4');
    const after = await saved(page);
    expect(after.vehicles.map((v) => v.location).sort()).toEqual(['s1_14', 's2_2']);
  });

  test('Death Commandos — 2 Elites become 2 Fedaykin, then legions with a Fedaykin move', async ({ page }) => {
    const tools = await play(page, board(), 'death_commandos');
    await tools.getByRole('button', { name: /Replace 2 Elites/ }).click();
    expect(await glowing(page)).toContain('s1_11');
    await tap(page, 's1_11');
    await tap(page, 's1_11');
    expect(atreidesAt(await saved(page), 's1_11')!.units).toEqual({ regular: 2, elite: 0, special_elite: 3 });
    await expect(page.getByTestId('at-card-tools')).toContainText('Move 2 legions with a Fedaykin');
  });

  test('Crysknife — an enemy Named Leader next to the Fedaykin legion goes to the Regeneration Tank', async ({ page }) => {
    const tools = await play(page, board(), 'crysknife');
    await tools.getByRole('button', { name: /Regeneration Tank/ }).click();
    expect(await glowing(page)).toEqual(['s1_8']);
    await tap(page, 's1_8');
    const after = await saved(page);
    expect(harkonnenAt(after, 's1_8')!.leaders).toEqual([]);
    expect(after.harkonnenReserve.regenerationTank).toContain('Beast Rabban');
  });

  test('Alia — not in play: play 1 card; in play: an enemy Named Leader to the Tank', async ({ page }) => {
    let tools = await play(page, board(), 'alia_the_abomination');
    await expect(tools).toContainText('Then, play 1 Planning card');
    await expect(tools).not.toContainText('Regeneration Tank');
    tools = await play(page, board((s) => atreidesAt(s, 's1_11')!.leaders.push({ kind: 'named', faction: 'atreides', name: 'Alia' })), 'alia_the_abomination');
    await tools.getByRole('button', { name: /Regeneration Tank/ }).click();
    await tap(page, 's1_8');
    expect((await saved(page)).harkonnenReserve.regenerationTank).toContain('Beast Rabban');
  });

  test('Wall of Sandworms — the Sandworm goes in an empty Desert area next to another Sandworm', async ({ page }) => {
    const s = board((st) => {
      st.sandworms = [{ area: 's1_1' }];
      st.vehicles = [{ type: 'harvester', location: 's1_4' }];
    });
    const tools = await play(page, s, 'wall_of_sandworms');
    await tools.getByRole('button', { name: /next to another sandworm/ }).click();
    // s1_1 borders s1_2, s1_3, s1_4 (a Harvester: not empty) and s4_3.
    const g = await glowing(page);
    expect(g).toContain('s1_2');
    expect(g).not.toContain('s1_4');
    expect(g).not.toContain('s1_13');
    await tap(page, 's1_2');
    expect((await saved(page)).sandworms.map((w) => w.area).sort()).toEqual(['s1_1', 's1_2']);
    await expect(page.getByTestId('at-card-tools')).toContainText('Take a Desert Power action');
  });

  test('Thumpers — 2 Sandworms, each next to one of your legions', async ({ page }) => {
    const tools = await play(page, board(), 'thumpers');
    await tools.getByRole('button', { name: /2 sandworms/ }).click();
    const g = await glowing(page);
    expect(g).toContain('s1_7'); // next to your legion at s1_11
    expect(g).not.toContain('s1_4'); // nothing of yours next to it
    await tap(page, 's1_7');
    await tap(page, 's1_12');
    expect((await saved(page)).sandworms.map((w) => w.area).sort()).toEqual(['s1_12', 's1_7']);
  });

  test('Shai-Hulud — the Wild Maker enters play, spent; once in play, the card moves / attacks with it', async ({ page }) => {
    let tools = await play(page, board(), 'shai_hulud');
    await tools.getByRole('button', { name: /Place the Wild Maker/ }).click();
    await tap(page, 's1_2');
    const after = await saved(page);
    expect(after.wildMakerInPlay).toBe(true);
    expect(after.sandworms).toEqual([{ area: 's1_2', wild: true }]);
    expect(after.atreidesSpentLeaders).toContain('Wild Maker');
    tools = await play(page, after, 'shai_hulud');
    await expect(tools).toContainText('Move the Wild Maker');
    await expect(tools).toContainText('Attack with the Wild Maker');
    await expect(tools).not.toContainText('Place the Wild Maker');
  });

  test('Dust Chasms — 2 Deep Desert Harvesters in the same Sector', async ({ page }) => {
    const s = board((st) => {
      st.vehicles = ['s1_13', 's1_14', 's1_4', 's2_2'].map((location) => ({ type: 'harvester' as const, location }));
    });
    const tools = await play(page, s, 'dust_chasms');
    await tools.getByRole('button', { name: /Deep Desert harvesters/ }).click();
    expect(await glowing(page)).toEqual(['s1_13', 's1_14', 's2_2']); // s1_4 is not Deep Desert
    await tap(page, 's1_13');
    expect(await glowing(page)).toEqual(['s1_14']); // same Sector as the first
    await tap(page, 's1_14');
    expect((await saved(page)).vehicles.map((v) => v.location).sort()).toEqual(['s1_4', 's2_2']);
  });

  test('Sandtides — an enemy legion in a Desert area moves to an empty adjacent area', async ({ page }) => {
    const tools = await play(page, board(), 'sandtides');
    await tools.getByRole('button', { name: /Move an enemy legion/ }).click();
    expect(await glowing(page)).toContain('s1_8');
    await tap(page, 's1_8');
    const g = await glowing(page);
    expect(g).not.toContain('s1_11'); // your legion: not empty
    await tap(page, 's1_6');
    const after = await saved(page);
    expect(harkonnenAt(after, 's1_6')!.units.regular).toBe(2);
    expect(harkonnenAt(after, 's1_8')).toBeUndefined();
  });

  test('Bill of Particulars — 1 Imperium marker 1 step down, its Ban not activated', async ({ page }) => {
    const s = board((st) => {
      st.spice.markers = { choam: 4, spacing_guild: 1, landsraad: 1 };
      st.spice.activeBans = [];
    });
    const tools = await play(page, s, 'bill_of_particulars');
    await tools.getByRole('button', { name: /Imperium marker/ }).click();
    await page.getByTestId('at-imperium').getByRole('button', { name: /CHOAM/ }).click();
    const after = await saved(page);
    expect(after.spice.markers.choam).toBe(5);
    expect(after.spice.activeBans).toEqual([]);
  });

  test('Stillsuits — swap all Deployment tokens between 2 Sietches', async ({ page }) => {
    const s = board((st) => {
      st.legions = st.legions.filter((l) => l.area !== 'gara_kulon' && l.area !== 'sihaya_ridge');
      st.legions.push(at('gara_kulon', {}, [], 2), at('sihaya_ridge', { regular: 1 }, [], 0));
    });
    const tools = await play(page, s, 'stillsuits');
    await tools.getByRole('button', { name: /Swap the Deployment tokens/ }).click();
    await tap(page, 'gara_kulon');
    await tap(page, 'sihaya_ridge');
    const after = await saved(page);
    expect(atreidesAt(after, 'sihaya_ridge')!.deploymentTokens).toBe(2);
    expect(atreidesAt(after, 'sihaya_ridge')!.units.regular).toBe(1);
    expect(atreidesAt(after, 'gara_kulon')).toBeUndefined(); // nothing left there
  });

  test("Cielago's Piping Message — only a Sietch within 2 Areas of a Harkonnen legion", async ({ page }) => {
    const tools = await play(page, board(), 'cielagos_piping_message');
    await tools.getByRole('button', { name: /Deployment token/ }).click();
    const g = await glowing(page);
    expect(g).toContain('gara_kulon'); // s1_8 → s1_11/s1_12 → Gara Kulon
    expect(g).toContain('sihaya_ridge'); // s1_8 → s1_9/s1_6 → Sihaya Ridge
    expect(g).not.toContain('windgap');
    const before = atreidesAt(await saved(page), 'gara_kulon')?.deploymentTokens ?? 0;
    await tap(page, 'gara_kulon');
    expect(atreidesAt(await saved(page), 'gara_kulon')!.deploymentTokens).toBe(before + 1);
  });

  test('Voice from the Outer World — "this Legion": the move and the Surprise Attack are Paul\'s legion only', async ({ page }) => {
    const s = board((st) => {
      atreidesAt(st, 's1_11')!.leaders.push({ kind: 'named', faction: 'atreides', name: 'Paul Atreides' });
      st.legions.push(at('s1_4', { regular: 1 }, ['naib']));
    });
    const tools = await play(page, s, 'voice_from_the_outer_world');
    await tools.getByRole('button', { name: /Move a legion/ }).click();
    expect(await glowing(page)).toEqual(['s1_11']);
  });
});

test.describe('Atreides cards do what they say (batch 2)', () => {
  test('Fremen Rockets — a Sector of yours; 1 Vehicle per hit, from that Sector or a connected Air Zone', async ({ page }) => {
    const s = board((st) => {
      st.vehicles = [
        { type: 'harvester', location: 's1_13' },
        { type: 'harvester', location: 's2_2' },
        { type: 'ornithopter', location: 'az1' }, // connects Sectors 1 and 5
        { type: 'ornithopter', location: 'az5' }, // Sectors 2 and 6
      ];
    });
    const tools = await play(page, s, 'fremen_rockets');
    await tools.getByRole('button', { name: /Fire/ }).click();
    await tap(page, 's1_11');
    await page.getByTestId('at-rockets-hits').getByRole('button', { name: '2' }).click();
    const opts = page.getByTestId('at-rockets-vehicles').getByRole('button');
    await expect(opts).toHaveCount(2);
    await expect(page.getByTestId('at-rockets-vehicles')).toContainText('air zone 1');
    await expect(page.getByTestId('at-rockets-vehicles')).not.toContainText('air zone 5');
    await opts.first().click();
    await page.getByTestId('at-rockets-vehicles').getByRole('button').first().click();
    expect((await saved(page)).vehicles.map((v) => v.location).sort()).toEqual(['az5', 's2_2']);
  });

  test('Captured Ornithopter — the Ornithopter leaves; 1 hit per Sword/Special on a legion in a connected Sector', async ({ page }) => {
    const s = board((st) => {
      st.vehicles = [{ type: 'ornithopter', location: 'az1' }];
    });
    const tools = await play(page, s, 'captured_ornithopter');
    await tools.getByRole('button', { name: /ornithopter/i }).click();
    await page.getByTestId('at-orni-zones').getByRole('button').first().click();
    // Air zone 1 connects Sectors 1 and 5: the legion at s1_8 and the Sector 5 settlements, not Sector 2.
    const g = await glowing(page);
    expect(g).toContain('s1_8');
    expect(g).toContain('arrakeen');
    expect(g).not.toContain('hagga_basin');
    await tap(page, 's1_8');
    await page.getByTestId('at-orni-hits').getByRole('button', { name: '1' }).click();
    const after = await saved(page);
    expect(after.vehicles).toEqual([]);
    expect(harkonnenAt(after, 's1_8')!.units.regular).toBe(1);
  });

  test('Grandmother of a Storm — Coriolis storms rolled now, 2 dice per exposed legion', async ({ page }) => {
    const tools = await play(page, board(), 'grandmother_of_a_storm');
    await tools.getByRole('button', { name: /Coriolis storms/ }).click();
    await expect(page.getByTestId('storm-howto')).toContainText('Roll 2 Combat dice');
    await page.locator('.pp-storm').filter({ hasText: /s1_8|Desert/ }).first().getByRole('button', { name: 'swords +1' }).click();
    await page.getByRole('button', { name: 'Apply storms' }).click();
    expect(harkonnenAt(await saved(page), 's1_8')!.units.regular).toBe(1);
  });

  test('Tested with the Gom Jabbar — a second Secret Objective is stored', async ({ page }) => {
    const tools = await play(page, board(), 'tested_with_the_gom_jabbar');
    await tools.getByRole('button', { name: /second Secret Objective/ }).click();
    const inputs = page.getByTestId('objective-inputs').locator('input');
    await inputs.nth(0).fill('4');
    await inputs.nth(1).fill('6');
    await inputs.nth(2).fill('8');
    await page.getByTestId('at-objective2-save').click();
    expect((await saved(page)).atreidesObjective2).toEqual([4, 6, 8]);
  });

  test('Fear Is the Mind-Killer / Eyes of Ibad — attached to a revealed Prescience card', async ({ page }) => {
    const s = board((st) => {
      st.prescienceRow = ['dew_collectors', 'desert_war'];
    });
    let tools = await play(page, s, 'fear_is_the_mind_killer');
    await tools.getByRole('button', { name: /Attach/ }).click();
    await page.getByTestId('at-attach').getByRole('button').first().click();
    expect((await saved(page)).prescienceFear).toBe('dew_collectors');
    tools = await play(page, s, 'eyes_of_ibad');
    await tools.getByRole('button', { name: /Attach/ }).click();
    await page.getByTestId('at-attach').getByRole('button').last().click();
    expect((await saved(page)).prescienceEyes).toBe('desert_war');
  });
});

test("Seek Out the 'Mahdi' (Harkonnen card) — on your next turn Paul's legion can't move", async ({ page }) => {
  const s = board((st) => {
    atreidesAt(st, 's1_11')!.leaders.push({ kind: 'named', faction: 'atreides', name: 'Paul Atreides' });
    st.legions.push(at('s1_4', { regular: 1 }, ['naib']));
    st.paulPinned = true;
  });
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await expect(page.getByTestId('at-paul-pinned')).toBeVisible();
  await page.getByTestId('at-move').click();
  expect(await glowing(page)).not.toContain('s1_11');
  expect(await glowing(page)).toContain('s1_4');
});

test.describe('Board changes: the Family Atomics and Kitab al-Ibar', () => {
  test('Atomics as a free action at step 8: the Harkonnen legion there is pushed where you tap; no die spent', async ({ page }) => {
    const s = board((st) => {
      st.tracks.prescience = [8, 0, 0];
      st.legions.push(hk('splintered_rock', { regular: 2 }));
    });
    await seed(page, s);
    await page.goto('/');
    await page.getByTestId('at-open').click();
    await page.getByTestId('at-atomics-free').click();
    await page.getByTestId('at-atomics').getByRole('button', { name: /Splintered Rock/ }).click();
    const g = await glowing(page);
    expect(g).toContain('s8_2');
    await tap(page, 's8_2');
    const after = await saved(page);
    expect(after.atomicsArea).toBe('splintered_rock');
    expect(harkonnenAt(after, 's8_2')!.units.regular).toBe(2);
    expect(after.atreidesDiceUsed ?? 0).toBe(0);
    await expect(page.getByTestId('at-menu')).toBeVisible(); // still your turn
    await expect(page.getByTestId('atomics-mark')).toHaveCount(1);
  });

  test('Our Family Atomics: detonates at step 4+; once detonated, 2 Desert Power actions instead', async ({ page }) => {
    let tools = await play(page, board((st) => (st.tracks.prescience = [0, 4, 0])), 'our_family_atomics');
    await tools.getByRole('button', { name: /Detonate/ }).click();
    await page.getByTestId('at-atomics').getByRole('button', { name: /Rimwall West/ }).click();
    const after = await saved(page);
    expect(after.atomicsArea).toBe('rimwall_west');
    tools = await play(page, after, 'our_family_atomics');
    await expect(tools.getByRole('button', { name: /Desert Power/ })).toHaveCount(2);
    await expect(tools).not.toContainText('Detonate');
  });

  test('After the Atomics: undo takes them back, they survive a reload, and the storm reaches Arrakeen', async ({ page }) => {
    const s = board((st) => {
      st.tracks.prescience = [8, 0, 0];
      st.legions = st.legions.filter((l) => l.area !== 'arrakeen');
      st.legions.push(hk('arrakeen', { regular: 3 }));
    });
    await page.goto('/');
    await page.evaluate(([k, json]) => localStorage.setItem(k, json), [STORAGE_KEY, JSON.stringify(s)] as const);
    await page.reload();
    const detonate = async () => {
      await page.getByTestId('at-open').click();
      await page.getByTestId('at-atomics-free').click();
      await page.getByTestId('at-atomics').getByRole('button', { name: /Rimwall West/ }).click();
      await expect(page.getByTestId('atomics-mark')).toHaveCount(1);
    };
    await detonate();
    await expect(page.getByTestId('at-atomics-free')).toHaveCount(0); // once per game
    await openSheet(page, 'Log');
    await page.getByRole('button', { name: /Undo last/ }).first().click();
    await expect(page.getByTestId('atomics-mark')).toHaveCount(0);
    expect((await saved(page)).atomicsArea ?? null).toBeNull();
    await page.reload();
    await detonate();

    const after = await saved(page);
    after.phase = 'desert_hazards';
    after.actionTurn = undefined;
    await page.evaluate(([k, json]) => localStorage.setItem(k, json), [STORAGE_KEY, JSON.stringify(after)] as const);
    await page.reload();
    await expect(page.getByTestId('atomics-mark')).toHaveCount(1);
    const worms = page.getByRole('button', { name: /Apply wormsigns|Resolve signs|Continue to storms/ });
    if (await worms.isVisible().catch(() => false)) await worms.click();
    const resolved = page.getByRole('button', { name: /Signs resolved/ });
    if (await resolved.isVisible().catch(() => false)) await resolved.click();
    const row = page.locator('.pp-storm').filter({ hasText: 'Arrakeen' });
    await row.getByRole('button', { name: 'swords +1' }).click();
    await row.getByRole('button', { name: 'specials +1' }).click();
    await expect(row).toContainText('1 hit'); // a special does nothing on a Plateau
    await page.getByRole('button', { name: 'Apply storms' }).click();
    expect(harkonnenAt(await saved(page), 'arrakeen')!.units.regular).toBe(2);
  });

  test('After the Atomics: a sandworm may move into Splintered Rock', async ({ page }) => {
    const s = board((st) => {
      st.atomicsArea = 'splintered_rock';
      st.sandworms = [{ area: 'wind_pass' }];
      st.legions = st.legions.filter((l) => l.area !== 'hagga_basin');
      st.legions.push(hk('hagga_basin', { regular: 3 }));
      st.atreidesDiceUsed = 6;
    });
    await seed(page, s);
    await page.goto('/');
    await page.getByTestId('at-open').click();
    await page.getByTestId('at-dp').click();
    await page.getByRole('button', { name: /Move 2 sandworms/ }).click();
    await tap(page, 'wind_pass');
    expect(await glowing(page)).toContain('splintered_rock');
    await tap(page, 'splintered_rock');
    expect((await saved(page)).sandworms.map((w) => w.area)).toEqual(['splintered_rock']);
  });

  test('After the Atomics: a sandworm in Splintered Rock wipes out Hagga Basin; the settlement stands', async ({ page }) => {
    const s = board((st) => {
      st.atomicsArea = 'splintered_rock';
      st.sandworms = [{ area: 'splintered_rock' }];
      st.legions = st.legions.filter((l) => l.area !== 'hagga_basin');
      st.legions.push(hk('hagga_basin', { regular: 2 }));
    });
    await seed(page, s);
    await page.goto('/');
    await tap(page, 'splintered_rock');
    await expect(page.locator('.as-terrain')).toHaveText('desert (Atomics)');
    await page.getByRole('button', { name: 'Sandworm attack', exact: true }).click();
    await page.getByTestId('worm-targets').getByRole('button', { name: /Hagga Basin/ }).click();
    await page.getByRole('button', { name: 'Worm swords +1' }).click();
    await page.getByRole('button', { name: 'Worm swords +1' }).click();
    await page.getByRole('button', { name: 'Worm specials +1' }).click();
    await page.getByRole('button', { name: 'Apply 2 hits' }).click();
    const after = await saved(page);
    expect(harkonnenAt(after, 'hagga_basin')).toBeUndefined();
    expect(after.sandworms).toEqual([]);
    expect(after.settlements.find((x) => x.area === 'hagga_basin')!.destroyed).toBeFalsy();
  });

  test('A Harkonnen legion pushed onto a wormsign: its area opens to flip the sign', async ({ page }) => {
    const s = board((st) => {
      st.tracks.prescience = [8, 0, 0];
      st.legions.push(hk('splintered_rock', { regular: 2 }));
      st.wormsigns = [{ area: 'wind_pass' }];
    });
    await seed(page, s);
    await page.goto('/');
    await page.getByTestId('at-open').click();
    await page.getByTestId('at-atomics-free').click();
    await page.getByTestId('at-atomics').getByRole('button', { name: /Splintered Rock/ }).click();
    await tap(page, 'wind_pass');
    await page.getByRole('group', { name: 'Reveal the wormsign' }).getByRole('button', { name: /Sandworm/ }).first().click();
    await expect(page.getByRole('group', { name: 'Sandworm with the Harkonnen legion' })).toBeVisible();
    expect((await saved(page)).sandworms.map((w) => w.area)).toEqual(['wind_pass']);
  });

  test('Your legion on the Atomics area: you choose where it goes (p37), never into a Harkonnen settlement', async ({ page }) => {
    const s = board((st) => {
      st.tracks.prescience = [8, 0, 0];
      st.legions = st.legions.filter((l) => l.area !== 'imperial_basin');
      st.legions.push(at('hole_in_the_rock', { regular: 2 }), hk('arrakeen', { regular: 6 }));
    });
    await seed(page, s);
    await page.goto('/');
    await page.getByTestId('at-open').click();
    await page.getByTestId('at-atomics-free').click();
    await page.getByTestId('at-atomics').getByRole('button', { name: /Hole in the Rock/ }).click();
    const areas = await glowing(page);
    expect(areas).toContain('s5_2');
    expect(areas).not.toContain('imperial_basin');
    await tap(page, 's5_2');
    const after = await saved(page);
    expect(after.atomicsArea).toBe('hole_in_the_rock');
    expect(atreidesAt(after, 's5_2')).toBeDefined();
    expect(atreidesAt(after, 'imperial_basin')).toBeUndefined();
  });

  test('Kitab al-Ibar: the Sietch and your legion move to an empty Desert area next to it', async ({ page }) => {
    const s = board((st) => {
      st.legions = st.legions.filter((l) => l.area !== 'gara_kulon');
      st.legions.push(at('gara_kulon', { regular: 1 }, ['naib'], 1));
      st.targetSietchId = 'gara_kulon';
    });
    const tools = await play(page, s, 'kitab_al_ibar');
    await tools.getByRole('button', { name: /Move a sietch/ }).click();
    await tap(page, 'gara_kulon');
    const g = await glowing(page);
    expect(g.length).toBeGreaterThan(0);
    expect(g).not.toContain('s1_11'); // your other legion: not empty
    await tap(page, g[0]);
    const after = await saved(page);
    expect(after.sietches.find((x) => x.area === g[0])?.home).toBe('gara_kulon');
    expect(atreidesAt(after, g[0])!.deploymentTokens).toBe(1);
    expect(after.targetSietchId).toBe(g[0]);
  });

  test('The Voice: the house rule is shown and discards the top Reinforcements card', async ({ page }) => {
    const s = board((st) => (st.decks.reinforcements = 3));
    const tools = await play(page, s, 'the_voice');
    await expect(page.getByTestId('voice-note')).toContainText('house rule');
    await tools.getByRole('button', { name: /Reinforcements card/ }).click();
    expect((await saved(page)).decks.reinforcements).toBe(2);
  });
});

test('Playing a card with your roll entered: a labelled radio list picks the die that pays', async ({ page }) => {
  const s = board((st) => (st.atreidesRoll = { strategy: 2, mentat: 1, house: 1 }));
  await seed(page, s);
  await page.goto('/');
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-card').click();
  await page.getByTestId('at-card-pick').selectOption('war_plan');
  const pick = page.getByTestId('at-card-die');
  await expect(pick).toContainText('Pay with which die?');
  await expect(pick.getByRole('radio', { name: /Strategy/ })).toBeChecked(); // most plentiful, House kept
  await pick.getByRole('radio', { name: /Mentat/ }).check();
  await page.getByTestId('at-card-play').click();
  expect((await saved(page)).atreidesRoll).toEqual({ strategy: 2, mentat: 0, house: 1 });
});

test('Attack by sandriding: Windgap reaches North Pole over two wormsigns, wins and takes it', async ({ page }) => {
  const s = board((st) => {
    st.wormsigns = [{ area: 's7_5' }, { area: 's7_4' }];
    st.legions = st.legions.filter((l) => l.area !== 'windgap' && l.area !== 'north_pole');
    st.legions.push(at('windgap', { regular: 3 }, ['Stilgar']));
  });
  s.legions.push(hk('north_pole', { regular: 1 }));
  await seed(page, s);
  await page.goto('/');
  // From the area sheet...
  await tap(page, 'north_pole');
  await expect(page.getByRole('button', { name: /Atreides attack from Windgap by sandriding/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  // ...and from your turn.
  await page.getByTestId('at-open').click();
  await page.getByTestId('at-attack').click();
  await tap(page, 'windgap');
  expect(await glowing(page)).toContain('north_pole');
  await tap(page, 'north_pole');
  const bs = page.locator('.battle-screen');
  await expect(bs).toContainText('Atreides from Windgap');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
  await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  await expect(bs).toContainText('leaves your sietch at Windgap undefended');
  await bs.getByRole('button', { name: 'Move into North Pole' }).click();
  const after = await saved(page);
  expect(atreidesAt(after, 'north_pole')!.units.regular).toBe(3);
  expect(after.settlements.find((x) => x.area === 'north_pole')!.destroyed).toBe(true);
  expect(after.tracks.prescience).toEqual([1, 1, 1]);
});

test('A won attack may stay where it is: the legion keeps its sietch, the settlement stands', async ({ page }) => {
  const s = board((st) => {
    st.wormsigns = [{ area: 's7_5' }, { area: 's7_4' }];
    st.legions = st.legions.filter((l) => l.area !== 'windgap' && l.area !== 'north_pole');
    st.legions.push(at('windgap', { regular: 3 }), hk('north_pole', { regular: 1 }));
  });
  await seed(page, s);
  await page.goto('/');
  await tap(page, 'north_pole');
  await page.getByRole('button', { name: /Atreides attack from Windgap by sandriding/ }).click();
  const bs = page.locator('.battle-screen');
  await bs.getByRole('button', { name: /Begin battle/ }).click();
  await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
  await bs.getByRole('button', { name: 'Apply round' }).click();
  await takeLosses(page);
  await bs.getByRole('button', { name: 'Stay in Windgap' }).click();
  const after = await saved(page);
  expect(atreidesAt(after, 'windgap')!.units.regular).toBe(3);
  expect(harkonnenAt(after, 'north_pole')).toBeUndefined();
  expect(after.settlements.find((x) => x.area === 'north_pole')!.destroyed).toBeFalsy();
  expect(after.tracks.prescience).toEqual([0, 0, 0]);
});

test.describe('Closing an attack before its result is applied cancels it', () => {
  const windgap = (edit: (s: GameState) => void = () => {}) =>
    board((st) => {
      st.wormsigns = [{ area: 's7_5' }, { area: 's7_4' }];
      st.legions = st.legions.filter((l) => l.area !== 'windgap' && l.area !== 'north_pole');
      st.legions.push(at('windgap', { regular: 3 }), hk('north_pole', { regular: 1 }));
      st.atreidesDiceUsed = 1;
      edit(st);
    });
  const attack = async (page: Page) => {
    await page.getByTestId('at-open').click();
    await page.getByTestId('at-attack').click();
    await tap(page, 'windgap');
    await tap(page, 'north_pole');
  };

  test('nothing done: no die spent, still your turn, and the attack can be made again', async ({ page }) => {
    const s = windgap();
    await seed(page, s);
    await page.goto('/');
    await attack(page);
    const bs = page.locator('.battle-screen');
    await bs.locator('.bs-close').click();
    await expect(bs).toBeHidden();
    await expect(page.locator('.toast2')).toContainText('Attack cancelled');
    await expect(page.getByTestId('at-turn')).toContainText('Tap the attacking legion');
    let now = await saved(page);
    expect(now.atreidesDiceUsed).toBe(1);
    expect(now.actionTurn ?? 'atreides').toBe('atreides');
    expect(now.legions).toEqual(s.legions);
    // Again, this time to the end: the die goes with the result, and Undo returns both.
    await tap(page, 'windgap');
    await tap(page, 'north_pole');
    await bs.getByRole('button', { name: /Begin battle/ }).click();
    await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
    await bs.getByRole('button', { name: 'Apply round' }).click();
    await takeLosses(page);
    await bs.getByRole('button', { name: 'Stay in Windgap' }).click();
    await expect(page.getByTestId('at-turn')).toBeHidden();
    await expect.poll(async () => (await saved(page)).atreidesDiceUsed).toBe(2);
    now = await saved(page);
    expect(harkonnenAt(now, 'north_pole')).toBeUndefined();
    await openSheet(page, 'Log');
    await page.getByRole('button', { name: /Undo/ }).first().click();
    now = await saved(page);
    expect(now.atreidesDiceUsed).toBe(1);
    expect(harkonnenAt(now, 'north_pole')!.units.regular).toBe(1);
  });

  test('rounds entered: it asks first, then nothing is lost', async ({ page }) => {
    const s = windgap((st) => { st.legions.find((l) => l.area === 'north_pole')!.units.regular = 4; });
    await seed(page, s);
    await page.goto('/');
    await attack(page);
    const bs = page.locator('.battle-screen');
    await bs.getByRole('button', { name: /Begin battle/ }).click();
    await bs.locator('.bs-rollrow.atreides').getByRole('button', { name: 'Swords +1' }).click();
    await bs.getByRole('button', { name: 'Apply round' }).click();
    await takeLosses(page);
    await bs.locator('.bs-close').click();
    await bs.getByRole('button', { name: 'Keep fighting' }).click();
    await expect(bs.locator('.bs-round')).toHaveText('R2');
    await bs.locator('.bs-close').click();
    await bs.getByTestId('bs-leave').getByRole('button', { name: 'Cancel the attack' }).click();
    await expect(bs).toBeHidden();
    const now = await saved(page);
    expect(now.atreidesDiceUsed).toBe(1);
    expect(now.legions).toEqual(s.legions);
  });

  test('sandworm attack: closing the area leaves your turn open; applying it ends the turn', async ({ page }) => {
    const s = board((st) => {
      st.atomicsArea = 'splintered_rock';
      st.sandworms = [{ area: 'splintered_rock' }];
      st.legions = st.legions.filter((l) => l.area !== 'hagga_basin');
      st.legions.push(hk('hagga_basin', { regular: 2 }));
      st.atreidesDiceUsed = 6;
    });
    await seed(page, s);
    await page.goto('/');
    await page.getByTestId('at-open').click();
    await page.getByTestId('at-dp').click();
    await page.getByRole('button', { name: /Sandworm attack/ }).click();
    await tap(page, 'splintered_rock');
    await expect(page.locator('.area-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.area-sheet')).toBeHidden();
    await expect(page.getByTestId('at-turn')).toContainText('Tap the sandworm that attacks');
    await tap(page, 'splintered_rock');
    await page.locator('.area-sheet').getByRole('button', { name: 'Sandworm attack', exact: true }).click();
    await page.getByTestId('worm-targets').getByRole('button', { name: /Hagga Basin/ }).click();
    await page.getByRole('button', { name: 'Worm swords +1' }).click();
    await page.getByRole('button', { name: /^Apply 1 hit/ }).click();
    await expect(page.getByTestId('at-turn')).toBeHidden();
    expect((await saved(page)).sandworms).toEqual([]);
  });
});
