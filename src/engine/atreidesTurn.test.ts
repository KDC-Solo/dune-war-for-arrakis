import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { emptyLegion, type GameState, type Legion } from './state';
import {
  atreidesMovers,
  atreidesAttackers,
  atreidesAttackTargets,
  atreidesDeploySietches,
  deployAtreides,
  desertPowerWormsignAreas,
  sandwormDestinations,
  moveSandworm,
  spendAtreidesDie,
  atreidesDiceLeft,
  ATREIDES_CARD_TOOLS,
  placeAreas,
  toolLabel,
} from './atreidesTurn';
import { ATREIDES_PLANNING_CARDS } from './atreidesCards';

const legion = (faction: Legion['faction'], area: string, units: Partial<Legion['units']>, leaders = 0): Legion => ({
  ...emptyLegion(faction, area),
  units: { regular: 0, elite: 0, special_elite: 0, ...units },
  leaders: Array.from({ length: leaders }, () => ({ kind: 'generic' as const, faction })),
});

const base = (): GameState => ({ ...newGameState(), phase: 'action_resolution' });

describe('Atreides turn helpers', () => {
  it('lists movers, honouring the Leadership leader filter and "2 different legions"', () => {
    const s = base();
    s.legions = [legion('atreides', 's1_11', { regular: 2 }), legion('atreides', 's1_12', { elite: 1 }, 1)];
    expect([...atreidesMovers(s).keys()].sort()).toEqual(['s1_11', 's1_12']);
    expect([...atreidesMovers(s, { leader: true }).keys()]).toEqual(['s1_12']);
    expect([...atreidesMovers(s, {}, ['s1_11']).keys()]).toEqual(['s1_12']);
    expect([...atreidesMovers(s, { fedaykin: true }).keys()]).toEqual([]);
  });

  it('finds attack targets: adjacent Harkonnen legions and settlements, never a sandworm', () => {
    const s = base();
    s.legions = [legion('atreides', 's1_11', { regular: 2 }), legion('harkonnen', 's1_12', { regular: 1 })];
    expect(atreidesAttackTargets(s, 's1_11')).toEqual(['s1_12']);
    expect(atreidesAttackers(s).get('s1_11')).toEqual(['s1_12']);
    s.sandworms = [{ area: 's1_12' }];
    expect(atreidesAttackTargets(s, 's1_11')).toEqual([]);
  });

  it('attacks by sandriding (p23–24): across consecutive wormsigns or sandworms, stopped by a gap or an enemy legion', () => {
    const s = base();
    s.sandworms = [];
    s.vehicles = [];
    s.legions = [legion('atreides', 'windgap', { regular: 2 }), legion('harkonnen', 'north_pole', { regular: 2 })];
    // Windgap → s7_5 → s7_4 → North Pole.
    s.wormsigns = [{ area: 's7_5' }, { area: 's7_4' }];
    expect(atreidesAttackTargets(s, 'windgap')).toEqual(['north_pole']);
    expect(atreidesAttackers(s).get('windgap')).toEqual(['north_pole']);
    expect(atreidesAttackTargets({ ...s, vehicles: [{ type: 'harvester', location: 's7_4' }] }, 'windgap')).toEqual(['north_pole']);
    expect(atreidesAttackTargets({ ...s, wormsigns: [{ area: 's7_5' }], sandworms: [{ area: 's7_4' }] }, 'windgap')).toEqual(['north_pole']);
    expect(atreidesAttackTargets({ ...s, wormsigns: [{ area: 's7_4' }] }, 'windgap')).toEqual([]);
    expect(atreidesAttackTargets({ ...s, sandworms: [{ area: 'north_pole' }] }, 'windgap')).toEqual([]);
    // A Harkonnen legion on the way can be attacked, but not crossed.
    const blocked = { ...s, legions: [...s.legions, legion('harkonnen', 's7_4', { regular: 1 })] };
    expect(atreidesAttackTargets(blocked, 'windgap')).toEqual(['s7_4']);
  });

  it('deploys 1 token + a Naib (or a named leader) on a sietch the Harkonnen do not hold', () => {
    const s = base();
    expect(atreidesDeploySietches(s)).toContain('gara_kulon');
    const a = deployAtreides(s, 'gara_kulon');
    const l = a.legions.find((x) => x.faction === 'atreides' && x.area === 'gara_kulon')!;
    const before = s.legions.find((x) => x.faction === 'atreides' && x.area === 'gara_kulon');
    expect(l.deploymentTokens).toBe((before?.deploymentTokens ?? 0) + 1);
    expect(l.leaders.length).toBe((before?.leaders.length ?? 0) + 1);
    const b = deployAtreides(s, 'gara_kulon', 'Paul Atreides');
    expect(b.legions.find((x) => x.faction === 'atreides' && x.area === 'gara_kulon')!.leaders.at(-1)).toMatchObject({ kind: 'named', name: 'Paul Atreides' });
    const held = { ...s, legions: [...s.legions, legion('harkonnen', 'gara_kulon', { regular: 1 })] };
    expect(atreidesDeploySietches(held)).not.toContain('gara_kulon');
  });

  it('Desert Power wormsigns skip sietches, wormsigns and Atreides legions', () => {
    const s = base();
    const areas = desertPowerWormsignAreas(s);
    expect(areas).not.toContain('gara_kulon');
    expect(areas).toContain('s1_14');
    s.wormsigns = [{ area: 's1_14' }];
    expect(desertPowerWormsignAreas(s)).not.toContain('s1_14');
  });

  it('moves a sandworm up to 2 desert areas into an empty one', () => {
    const s = { ...base(), legions: [] as Legion[], sandworms: [{ area: 's1_11' }] };
    const d = sandwormDestinations(s, 's1_11');
    expect(d.has('s1_12')).toBe(true); // 1 step
    expect(d.has('s1_14')).toBe(true); // 2 steps via s1_12
    expect(d.has('gara_kulon')).toBe(false); // a sietch is never empty
    expect(moveSandworm(s, 's1_11', 's1_14').sandworms).toEqual([{ area: 's1_14' }]);
  });

  it('spends dice', () => {
    const s = base();
    expect(atreidesDiceLeft(spendAtreidesDie(spendAtreidesDie(s)))).toBe(2);
  });

  it('every card shortcut refers to a real card and has a label; place targets resolve', () => {
    const ids = new Set(ATREIDES_PLANNING_CARDS.map((c) => c.id));
    for (const [id, tools] of Object.entries(ATREIDES_CARD_TOOLS)) {
      expect(ids.has(id), id).toBe(true);
      for (const t of tools) expect(toolLabel(t).length).toBeGreaterThan(3);
    }
    const s = base();
    expect(placeAreas(s, 'empty-desert').length).toBeGreaterThan(10);
    expect(placeAreas(s, 'free-plateau').length).toBeGreaterThan(0);
  });
});
