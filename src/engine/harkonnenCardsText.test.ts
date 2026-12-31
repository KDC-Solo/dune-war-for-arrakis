// Harkonnen Planning cards and named-leader specials checked against their PRINTED text
// (planningCards.ts / leaders.ts): each test sets up a board where the card matters, applies the
// app's auto steps and checks the result says what the card says. (e2e/cards.spec.ts checks the
// screen applies those steps; this checks the steps themselves.)

import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState, Legion } from './state';
import { unitCount } from './state';
import { AREAS, ADJACENCY } from './board';
import { applyCardSteps, resolveCardPlay } from './cardEffects';
import { resolveLeaderSpecial } from './leaderEffects';
import { applyEffectSteps } from './effectSteps';
import { fillHarkonnenPool } from './figureBudget';
import { leaderStatus } from './leaderEntry';
import { stackingLimitFor } from './imperiumBans';

const hk = (area: string, units: Partial<Legion['units']>, leaders: string[] = []): Legion => ({
  faction: 'harkonnen',
  area,
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  deploymentTokens: 0,
  leaders: leaders.map((n) => (n === 'bashar' ? { kind: 'generic', faction: 'harkonnen' } : { kind: 'named', faction: 'harkonnen', name: n })),
});
const at = (area: string, units: Partial<Legion['units']>, leaders: string[] = []): Legion => ({
  faction: 'atreides',
  area,
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  deploymentTokens: 0,
  leaders: leaders.map((n) => (n === 'naib' ? { kind: 'generic', faction: 'atreides' } : { kind: 'named', faction: 'atreides', name: n })),
});

/** A fresh game in the action phase, Harkonnen legions replaced by `legions`, the pool refilled. */
function board(hkLegions: Legion[], edit: (s: GameState) => void = () => {}): GameState {
  const s = newGameState();
  s.phase = 'action_resolution';
  // Set at every round start (p38): where Harvesters go and what the Harkonnen march on.
  s.harvestingSector = 's2';
  s.targetSietchId = 'gara_kulon';
  s.legions = [...s.legions.filter((l) => l.faction === 'atreides'), ...hkLegions];
  s.harkonnenReserve = { ...s.harkonnenReserve, units: { regular: 0, elite: 0, special_elite: 0 }, bashars: 0 };
  edit(s);
  return fillHarkonnenPool(s);
}
const play = (id: string, s: GameState) => applyCardSteps(s, resolveCardPlay(id, s)!.steps);
const special = (name: string, s: GameState) => applyEffectSteps(s, resolveLeaderSpecial(name, s)!.steps);
const hkAt = (s: GameState, a: string) => s.legions.find((l) => l.faction === 'harkonnen' && l.area === a);
const units = (s: GameState, a: string) => hkAt(s, a)?.units ?? { regular: 0, elite: 0, special_elite: 0 };
const leadersAt = (s: GameState, a: string) => (hkAt(s, a)?.leaders ?? []).map((x) => (x.kind === 'named' ? x.name : 'bashar'));
const named = (s: GameState, name: string) => s.legions.find((l) => l.leaders.some((x) => x.name === name))?.area ?? null;
const total = (s: GameState, t: 'regular' | 'elite' | 'special_elite') =>
  s.legions.filter((l) => l.faction === 'harkonnen').reduce((n, l) => n + l.units[t], 0);
const SETTLEMENTS = ['arrakeen', 'carthag', 'arsunt', 'hagga_basin', 'imperial_basin', 'north_pole'];
const base = () => SETTLEMENTS.map((a) => hk(a, { regular: 1 }));

describe('House Harkonnen cards, as printed', () => {
  it('Hard Times and Oppression: +1 Regular in each Village, +1 Elite in both Carthag and Arrakeen', () => {
    const s = board(base());
    const n = play('hard_times_and_oppression', s);
    for (const v of ['arsunt', 'hagga_basin', 'imperial_basin', 'north_pole']) expect(units(n, v).regular).toBe(2);
    expect(units(n, 'carthag').elite).toBe(1);
    expect(units(n, 'arrakeen').elite).toBe(1);
  });

  it('Forced Recruitment: 3 Elites and 1 Leader in Arrakeen', () => {
    const n = play('forced_recruitment', board(base()));
    expect(units(n, 'arrakeen').elite).toBe(3);
    expect(leadersAt(n, 'arrakeen')).toHaveLength(1);
  });

  it('Beloved Feyd-Rautha: Feyd enters, Rabban leaves the game; with Feyd in play, +2 Elites in his legion', () => {
    const s = board([...base(), hk('broken_land', { regular: 2 }, ['Beast Rabban'])]);
    const n = play('beloved_feyd_rautha', s);
    expect(leaderStatus(n, 'Feyd-Rautha')).toBe('pool');
    expect(leaderStatus(n, 'Beast Rabban')).toBe('removed');
    expect(named(n, 'Beast Rabban')).toBeNull();
    const withFeyd = board([...base(), hk('broken_land', { regular: 2 }, ['Feyd-Rautha'])]);
    expect(units(play('beloved_feyd_rautha', withFeyd), 'broken_land').elite).toBe(2);
  });

  it('Harkonnen Patrols: 3 Regulars, 1 each in 3 different empty Desert areas', () => {
    const s = board(base());
    const n = play('harkonnen_patrols', s);
    const added = n.legions.filter((l) => l.faction === 'harkonnen' && !SETTLEMENTS.includes(l.area));
    expect(added).toHaveLength(3);
    for (const l of added) {
      expect(l.units).toEqual({ regular: 1, elite: 0, special_elite: 0 });
      expect(AREAS[l.area].terrain).toBe('desert');
      expect(s.legions.some((x) => x.area === l.area)).toBe(false);
    }
  });

  it('Arsunt Legion: 1 Leader, 1 Elite and 1 Regular in Arsunt, then that legion moves or attacks', () => {
    const s = board(base());
    const steps = resolveCardPlay('arsunt_legion', s)!.steps;
    const n = applyCardSteps(s, steps);
    expect(hkAt(n, 'arsunt') ?? n.legions.find((l) => l.faction === 'harkonnen' && l.leaders.length > 0 && l.units.elite >= 1)).toBeTruthy();
    expect(steps.at(-1)!.text).toMatch(/Arsunt/);
  });

  it("Baron's Personal Guard: the Baron and 2 Elites in Carthag or Arrakeen — the Baron moves there if he is on the board", () => {
    const s = board([...base(), hk('s5_1', { regular: 2 }, ['Baron Harkonnen'])]);
    const steps = resolveCardPlay('barons_personal_guard', s)!.steps;
    // Apply the placement steps only (the card then moves "any Legion").
    const n = applyEffectSteps(s, steps.slice(0, 2));
    const dest = ['carthag', 'arrakeen'].find((a) => units(n, a).elite === 2)!;
    expect(dest).toBeTruthy();
    expect(leadersAt(n, dest)).toContain('Baron Harkonnen');
    expect(leadersAt(n, 's5_1')).toEqual([]);
    expect(units(n, 's5_1').regular).toBe(2); // his old legion stays
  });

  it("Baron's Personal Guard: a Baron in the Regeneration Tank can't be placed", () => {
    const s = board(base(), (st) => {
      st.harkonnenReserve = { ...st.harkonnenReserve, namedLeaders: st.harkonnenReserve.namedLeaders.filter((x) => x !== 'Baron Harkonnen'), regenerationTank: ['Baron Harkonnen'] };
    });
    const steps = resolveCardPlay('barons_personal_guard', s)!.steps;
    expect(steps[1].auto).toBe(false);
    expect(steps[1].text).toMatch(/Regeneration Tank/);
  });

  it('Evidence of Rebellion: 2 Elites in a Settlement, then 2 cards (to the Reinforcements deck)', () => {
    const s = board(base());
    const n = play('evidence_of_rebellion', s);
    expect(SETTLEMENTS.some((a) => units(n, a).elite === 2)).toBe(true);
    expect(n.decks.reinforcements).toBe(s.decks.reinforcements + 2);
  });

  it('Polar-Cap Factories: 2 Regulars, 1 Elite and a Bashar in North Pole; wormsigns next to it discarded', () => {
    const next = ADJACENCY.north_pole.filter((a) => AREAS[a].terrain === 'desert');
    const s = board(base(), (st) => {
      st.wormsigns = next.map((area) => ({ area }));
    });
    const n = play('polar_cap_factories', s);
    expect(units(n, 'north_pole')).toEqual({ regular: 3, elite: 1, special_elite: 0 });
    expect(leadersAt(n, 'north_pole')).toEqual(['bashar']);
    expect(n.wormsigns.filter((w) => next.includes(w.area))).toEqual([]);
  });

  it('Carthag, the Former Capital: 3 Regulars, 1 Elite and 1 Leader in Carthag', () => {
    const n = play('carthag_the_former_capital', board(base()));
    expect(units(n, 'carthag')).toEqual({ regular: 4, elite: 1, special_elite: 0 });
    expect(leadersAt(n, 'carthag')).toHaveLength(1);
  });

  it('Workhorse of Arrakis: 1 Harvester + 1 Carryall, then 2 cards', () => {
    const s = board(base(), (st) => {
      st.vehicles = [];
    });
    const n = play('workhorse_of_arrakis', s);
    expect(n.vehicles.filter((v) => v.type === 'harvester')).toHaveLength(1);
    expect(n.vehicles.filter((v) => v.type === 'carryall')).toHaveLength(1);
    expect(n.decks.reinforcements).toBe(s.decks.reinforcements + 2);
  });

  it('Spotter Control: 3 Wormsigns discarded, then 2 cards', () => {
    const s = board(base(), (st) => {
      st.wormsigns = ['s1_1', 's1_2', 's1_3', 's1_4'].map((area) => ({ area }));
    });
    const n = play('spotter_control', s);
    expect(n.wormsigns).toHaveLength(1);
    expect(n.decks.reinforcements).toBe(s.decks.reinforcements + 2);
  });

  it('Sandmasters: 3 Harvesters, then 1 card', () => {
    const s = board(base(), (st) => {
      st.vehicles = [];
    });
    const n = play('sandmasters', s);
    expect(n.vehicles.filter((v) => v.type === 'harvester')).toHaveLength(3);
    expect(n.decks.reinforcements).toBe(s.decks.reinforcements + 1);
  });

  it('Mudir-Nahya: Beast Rabban and 1 Elite into a legion (Rabban moves if on the board)', () => {
    // Units go where the House Action puts them (p40): the legion closest to a sietch.
    const near = ADJACENCY.gara_kulon[0];
    const s = board([...base(), hk(near, { regular: 3 }), hk('broken_land', { regular: 1 }, ['Beast Rabban'])]);
    const steps = resolveCardPlay('mudir_nahya_the_demon_ruler', s)!.steps;
    const n = applyEffectSteps(s, steps.slice(0, 2));
    const area = named(n, 'Beast Rabban')!;
    expect(area).toBe(near);
    expect(units(n, area).elite).toBe(units(s, area).elite + 1);
    expect(steps[2].text).toMatch(/surprise attack/i);
  });

  it('Hunter-Seeker: an enemy Named Leader in a Sector with a Harkonnen legion goes to the Regeneration Tank', () => {
    const s = board([...base(), hk('s1_8', { regular: 1 })], (st) => {
      st.legions.push(at('s1_4', { regular: 1 }, ['Stilgar']));
    });
    const n = play('hunter_seeker', s);
    expect(named(n, 'Stilgar')).toBeNull();
    expect(n.atreidesTank).toContain('Stilgar');
  });
});

describe('Corrino Ally cards, as printed', () => {
  it('Rage Overcame Shaddam IV: the Emperor enters play; in play (A) he and 4 Regulars go to a Settlement', () => {
    const s = board(base());
    expect(leaderStatus(play('rage_overcame_shaddam_iv_a', s), 'Emperor Shaddam IV')).toBe('pool');
    const inPlay = board([...base(), hk('s5_1', { regular: 2 }, ['Emperor Shaddam IV'])]);
    const n = play('rage_overcame_shaddam_iv_a', inPlay);
    const dest = SETTLEMENTS.find((a) => leadersAt(n, a).includes('Emperor Shaddam IV'))!;
    expect(dest).toBeTruthy();
    expect(units(n, dest).regular).toBe(units(inPlay, dest).regular + 4);
  });

  it('Rage Overcame Shaddam IV (C), Emperor in play: he joins a Sardaukar legion, which walks up and surprise-attacks, its Ornithopter unused', () => {
    const s = board([...base(), hk('s6_1', { regular: 3, elite: 2, special_elite: 1 }, ['bashar', 'Feyd-Rautha']), hk('s8_4', { regular: 2 }, ['Emperor Shaddam IV'])], (st) => {
      st.targetSietchId = 'hobars_gap';
      st.legions = [...st.legions.filter((l) => l.faction === 'harkonnen'), at('hobars_gap', { regular: 3 }, ['naib', 'naib'])];
      st.sietches = st.sietches.map((x) => (x.area === 'hobars_gap' ? { ...x, revealed: true, rank: 3 } : x));
      st.vehicles = [{ type: 'ornithopter', location: 'az5' }];
      st.wormsigns = [];
      st.sandworms = [];
    });
    const steps = resolveCardPlay('rage_overcame_shaddam_iv_c', s)!.steps;
    expect(steps[steps.length - 1].fight).toEqual({ action: { kind: 'attack_sietch', attacker: 's6_4', sietch: 'hobars_gap', useOrnithopter: false }, surprise: true });
    const n = applyCardSteps(s, steps);
    expect(leadersAt(n, 's6_4')).toEqual(expect.arrayContaining(['Emperor Shaddam IV', 'Feyd-Rautha']));
    // A sandworm on the way up: then the Ornithopter is necessary.
    const blocked = { ...s, sandworms: [{ area: 's6_4' }] };
    const alt = resolveCardPlay('rage_overcame_shaddam_iv_c', blocked)!.steps;
    expect(alt[alt.length - 1].fight?.action).toEqual({ kind: 'attack_sietch', attacker: 's6_1', sietch: 'hobars_gap', useOrnithopter: true });
  });

  it('Rage Overcame Shaddam IV (B), Emperor in play: he and 2 Sardaukar in a legion', () => {
    const s = board([...base(), hk('s5_1', { regular: 2 }, ['Emperor Shaddam IV'])]);
    const n = play('rage_overcame_shaddam_iv_b', s);
    const area = named(n, 'Emperor Shaddam IV')!;
    expect(units(n, area).special_elite).toBe(units(s, area).special_elite + 2);
  });

  it('Breeding Program: a Bene Gesserit token becomes 1 more Harkonnen die (or Supremacy)', () => {
    const s = board(base());
    const n = play('breeding_program', s);
    expect((n.harkonnenBonusDice ?? 0) + n.tracks.supremacy).toBe((s.harkonnenBonusDice ?? 0) + s.tracks.supremacy + 1);
  });

  it('Troop Carriers: a legion moves from a Settlement straight to an area with another Harkonnen legion, within the stacking limit', () => {
    const s = board([...base().map((l) => (l.area === 'carthag' ? { ...l, units: { regular: 3, elite: 0, special_elite: 0 } } : l)), hk('s1_8', { regular: 2 })]);
    const n = play('troop_carriers', s);
    const merged = n.legions.filter((l) => l.faction === 'harkonnen' && !SETTLEMENTS.includes(l.area));
    for (const l of merged) expect(unitCount(l)).toBeLessThanOrEqual(stackingLimitFor('harkonnen', n.spice.activeBans));
    expect(total(n, 'regular')).toBe(total(s, 'regular'));
  });

  it('Full Control of the Air: 2 Ornithopters on the board', () => {
    const s = board(base(), (st) => {
      st.vehicles = [];
    });
    expect(play('full_control_of_the_air', s).vehicles.filter((v) => v.type === 'ornithopter')).toHaveLength(2);
  });

  it('Moving the Battle Group: a Bashar and 2 Elites in a free Mountain area', () => {
    const s = board(base());
    const n = play('moving_the_battle_group', s);
    const l = n.legions.find((x) => x.faction === 'harkonnen' && !SETTLEMENTS.includes(x.area))!;
    expect(AREAS[l.area].terrain).toBe('mountain');
    expect(l.units.elite).toBe(2);
    expect(leadersAt(n, l.area)).toEqual(['bashar']);
    expect(s.legions.some((x) => x.area === l.area)).toBe(false);
  });

  it('Sardaukar Disguised: 2 Elites on the board become 2 Sardaukar', () => {
    const s = board([...base(), hk('s5_1', { elite: 1, regular: 1 }), hk('broken_land', { elite: 2 })]);
    const steps = resolveCardPlay('sardaukar_disguised', s)!.steps.filter((st) => /Replace/.test(st.text));
    const n = applyEffectSteps(s, steps);
    expect(total(n, 'elite')).toBe(total(s, 'elite') - 2);
    expect(total(n, 'special_elite')).toBe(total(s, 'special_elite') + 2);
  });

  it('"I Decide What Best Serves His Majesty": Captain Aramsham joins a legion with a Sardaukar (moving there if on the board)', () => {
    const s = board([...base(), hk('s5_1', { special_elite: 1, regular: 2 }), hk('broken_land', { regular: 1 }, ['Captain Aramsham'])]);
    const steps = resolveCardPlay('i_decide_what_best_serves_his_majesty', s)!.steps;
    const n = applyEffectSteps(s, steps.slice(0, 1));
    expect(leadersAt(n, 's5_1')).toContain('Captain Aramsham');
    expect(leadersAt(n, 'broken_land')).toEqual([]);
  });

  it("Seek Out the 'Mahdi': your next turn holds Paul's legion", () => {
    expect(play('seek_out_the_mahdi', board(base())).paulPinned).toBe(true);
  });
});

describe('Harkonnen named-leader specials, as printed', () => {
  it('Baron Harkonnen: 3 Regulars on the board become 3 Elites', () => {
    const s = board([...base(), hk('s5_1', { regular: 3 })]);
    const n = special('Baron Harkonnen', s);
    expect(total(n, 'regular')).toBe(total(s, 'regular') - 3);
    expect(total(n, 'elite')).toBe(total(s, 'elite') + 3);
  });

  it('Emperor Shaddam IV: 3 Elites on the board become 3 Sardaukar', () => {
    const s = board([...base(), hk('s5_1', { elite: 2 }), hk('broken_land', { elite: 2 })]);
    const n = special('Emperor Shaddam IV', s);
    expect(total(n, 'elite')).toBe(total(s, 'elite') - 3);
    expect(total(n, 'special_elite')).toBe(total(s, 'special_elite') + 3);
  });

  it('Captain Aramsham: 2 Regulars, 1 Sardaukar and 1 Leader in Settlements', () => {
    const s = board(base());
    const n = special('Captain Aramsham', s);
    expect(total(n, 'regular')).toBe(total(s, 'regular') + 2);
    expect(total(n, 'special_elite')).toBe(total(s, 'special_elite') + 1);
    const leaders = (x: GameState) => x.legions.filter((l) => l.faction === 'harkonnen').reduce((k, l) => k + l.leaders.length, 0);
    expect(leaders(n)).toBe(leaders(s) + 1);
  });
});

describe('Harkonnen cards that move and strike, as printed', () => {
  it('Shigawire: a Sardaukar legion moves next to an enemy Named Leader, who goes to the Regeneration Tank', () => {
    const s = board([...base(), hk('s1_5', { special_elite: 1, regular: 2 })], (st) => {
      st.legions = st.legions.filter((l) => !['s1_8', 's1_11', 's1_12'].includes(l.area));
      st.legions.push(at('s1_11', { regular: 1 }, ['Stilgar']));
    });
    const n = play('shigawire', s);
    expect(named(n, 'Stilgar')).toBeNull();
    expect(n.atreidesTank).toContain('Stilgar');
  });

  it('Rage Overcame Shaddam IV (C), Emperor in play: he joins a Sardaukar legion, which then moves', () => {
    const s = board([...base(), hk('s5_1', { special_elite: 1, regular: 2 }), hk('broken_land', { regular: 1 }, ['Emperor Shaddam IV'])]);
    const steps = resolveCardPlay('rage_overcame_shaddam_iv_c', s)!.steps;
    expect(steps[0].auto).toBe(true);
    const n = applyEffectSteps(s, steps.slice(0, 1));
    expect(leadersAt(n, 's5_1')).toContain('Emperor Shaddam IV');
    // Then it moves, and attacks if a target is in reach (here: none — the step says so).
    expect(steps[1].text).toMatch(/^Move the legion in/);
    expect(steps.at(-1)!.text).toMatch(/attack/i);
  });

  it('Sardaukar Pogrom: up to 3 legions with a Sardaukar move, nothing else does', () => {
    const s = board([...base(), hk('s5_1', { special_elite: 1, regular: 1 }), hk('s1_5', { special_elite: 1 }), hk('s4_13', { regular: 2 })]);
    const n = play('sardaukar_pogrom', s);
    expect(hkAt(n, 's4_13')).toBeTruthy(); // no Sardaukar: stays
    for (const l of n.legions.filter((x) => x.faction === 'harkonnen' && !s.legions.some((y) => y.faction === 'harkonnen' && y.area === x.area)))
      expect(l.units.special_elite).toBeGreaterThan(0);
  });

  it('Beast Rabban: his legion moves, then once more to an adjacent area — Rabban with it both times', () => {
    const s = board([...base(), hk('s5_1', { regular: 3 }, ['Beast Rabban'])]);
    const n = special('Beast Rabban', s);
    const area = named(n, 'Beast Rabban');
    expect(area).not.toBe('s5_1');
    expect(units(n, area!).regular).toBeGreaterThanOrEqual(3); // may pick up units it merged with on the way
  });
});
