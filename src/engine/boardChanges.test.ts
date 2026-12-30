import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState, Legion } from './state';
import {
  ATOMICS,
  atomicsAvailable,
  atomicsCardDetonates,
  atomicsRefuges,
  detonateAtomics,
  kitabDestinations,
  kitabSietches,
  mahdiRefugeFor,
  moveSietch,
  sietchAreaOf,
  terrainOf,
  type AtomicsArea,
} from './boardChanges';
import { isStormVulnerable, specialHitValue, stormTargets } from './storms';
import { canPlaceWormsign } from './wormsigns';
import { sandwormAttack, sandwormAttackTargets } from './sandwormAttack';
import { sandwormDestinations } from './atreidesTurn';
import { setupRound } from './round';

const legion = (faction: Legion['faction'], area: string, regular = 1): Legion => ({
  faction,
  area,
  units: { regular, elite: 0, special_elite: 0 },
  deploymentTokens: 0,
  leaders: [],
});
const fresh = (edit: (s: GameState) => void = () => {}): GameState => {
  const s = newGameState();
  s.phase = 'action_resolution';
  s.wormsigns = [];
  s.sandworms = [];
  edit(s);
  return s;
};

describe('The Family Atomics (p28–30)', () => {
  it('available as a free action at step 8; the card detonates them at step 4', () => {
    expect(atomicsAvailable(fresh((s) => (s.tracks.prescience = [7, 0, 0])))).toBe(false);
    expect(atomicsAvailable(fresh((s) => (s.tracks.prescience = [0, 8, 0])))).toBe(true);
    expect(atomicsCardDetonates(fresh((s) => (s.tracks.prescience = [0, 0, 4])))).toBe(true);
    expect(atomicsCardDetonates(fresh((s) => (s.tracks.prescience = [3, 3, 3])))).toBe(false);
    expect(atomicsAvailable(fresh((s) => ((s.tracks.prescience = [9, 9, 9]), (s.atomicsArea = 'rimwall_west'))))).toBe(false);
  });

  it('the area becomes Desert: wormsigns may go there, storms hit it, a special scores 1', () => {
    const before = fresh();
    expect(terrainOf('hole_in_the_rock', before)).toBe('mountain');
    expect(canPlaceWormsign(before, 'hole_in_the_rock')).toBe(false);
    const s = detonateAtomics(before, 'hole_in_the_rock', null).state;
    expect(terrainOf('hole_in_the_rock', s)).toBe('desert');
    expect(canPlaceWormsign(s, 'hole_in_the_rock')).toBe(true);
    expect(isStormVulnerable('hole_in_the_rock', s)).toBe(true);
    expect(specialHitValue('hole_in_the_rock', s)).toBe(1);
  });

  it('Rimwall West exposes Imperial Basin and Arrakeen to storms and sandworms', () => {
    const s0 = fresh((s) => {
      s.legions = [legion('harkonnen', 'arrakeen'), legion('harkonnen', 'imperial_basin')];
    });
    expect(stormTargets(s0).map((t) => t.area)).toEqual([]);
    const s = detonateAtomics(s0, 'rimwall_west', null).state;
    expect(stormTargets(s).map((t) => t.area).sort()).toEqual(['arrakeen', 'imperial_basin']);
    const worm = { ...s, sandworms: [{ area: 's5_5' }] };
    expect(sandwormAttackTargets(worm, 's5_5').map((t) => t.area)).toContain('imperial_basin');
    expect(sandwormAttackTargets({ ...s0, sandworms: [{ area: 's5_5' }] }, 's5_5').map((t) => t.area)).not.toContain('imperial_basin');
  });

  it('a legion there moves to a free adjacent area chosen by its opponent, or is destroyed', () => {
    const s = fresh((st) => {
      st.legions = [legion('harkonnen', 'splintered_rock', 2)];
    });
    const refuges = atomicsRefuges(s, 'splintered_rock');
    expect(refuges.length).toBeGreaterThan(0);
    const moved = detonateAtomics(s, 'splintered_rock', refuges[0]).state;
    expect(moved.legions.find((l) => l.area === refuges[0])!.units.regular).toBe(2);
    const destroyed = detonateAtomics(s, 'splintered_rock', null).state;
    expect(destroyed.legions.some((l) => l.faction === 'harkonnen')).toBe(false);
  });

  it('your legion there: the Mahdi pushes it next to the most Harkonnen strength', () => {
    const s = fresh((st) => {
      st.legions = [legion('atreides', 'hole_in_the_rock'), legion('harkonnen', 'imperial_basin', 5)];
    });
    const to = mahdiRefugeFor(s, 'hole_in_the_rock')!;
    expect(atomicsRefuges(s, 'hole_in_the_rock')).toContain(to);
    expect(to).not.toBe('imperial_basin'); // occupied: not free
  });

  it.each([
    ['splintered_rock', ['hagga_basin']],
    ['hole_in_the_rock', ['imperial_basin']],
    ['rimwall_west', ['arrakeen', 'imperial_basin']],
  ] as [AtomicsArea, string[]][])('%s opens exactly its own settlements, and only its area turns to Desert', (site, open) => {
    const plateaus = ['arrakeen', 'arsunt', 'carthag', 'hagga_basin', 'imperial_basin'];
    const s = detonateAtomics(fresh(), site, null).state;
    expect(plateaus.filter((a) => isStormVulnerable(a, s))).toEqual(open);
    expect((Object.keys(ATOMICS) as AtomicsArea[]).filter((a) => terrainOf(a, s) === 'desert')).toEqual([site]);
    expect(open.map((a) => specialHitValue(a, s))).toEqual(open.map(() => 0)); // still Plateau
  });

  it('a sandworm can move in and hit the settlement from there; the settlement stands', () => {
    const base = fresh((s) => {
      s.legions = [legion('harkonnen', 'hagga_basin', 2)];
      s.sandworms = [{ area: 'wind_pass' }];
      s.vehicles = [];
      s.testingStations = [];
    });
    expect([...sandwormDestinations(base, 'wind_pass')]).not.toContain('splintered_rock');
    const s = detonateAtomics(base, 'splintered_rock', null).state;
    expect([...sandwormDestinations(s, 'wind_pass')]).toContain('splintered_rock');
    const there = { ...s, sandworms: [{ area: 'splintered_rock' }] };
    expect(sandwormAttackTargets(there, 'splintered_rock').map((t) => t.area)).toContain('hagga_basin');
    const hit = sandwormAttack(there, 'splintered_rock', 'hagga_basin', { swords: 2, specials: 2 }).state;
    expect(hit.legions).toEqual([]);
    expect(hit.settlements.find((x) => x.area === 'hagga_basin')!.destroyed).toBeFalsy();
  });

  it('free area (p8): never an enemy settlement or sietch, even undefended, nor a sandworm', () => {
    const mine = fresh((s) => (s.legions = [legion('atreides', 'hole_in_the_rock')]));
    expect(atomicsRefuges(mine, 'hole_in_the_rock')).not.toContain('imperial_basin');
    const razed = { ...mine, settlements: mine.settlements.map((x) => (x.area === 'imperial_basin' ? { ...x, destroyed: true } : x)) };
    expect(atomicsRefuges(razed, 'hole_in_the_rock')).toContain('imperial_basin');
    // Kitab al-Ibar can bring a sietch next door.
    const theirs = fresh((s) => {
      s.legions = [legion('harkonnen', 'splintered_rock')];
      s.sietches = s.sietches.map((x, i) => (i === 0 ? { ...x, area: 'wind_pass', home: x.area } : x));
      s.sandworms = [{ area: 's5_2' }];
    });
    const outs = atomicsRefuges(theirs, 'splintered_rock');
    expect(outs).not.toContain('wind_pass');
    expect(outs).not.toContain('s5_2');
    expect(outs).toContain('hagga_basin'); // its own settlement
  });

  it('joins a friendly legion if both fit, instead of being destroyed', () => {
    const s = fresh((st) => {
      st.legions = [legion('harkonnen', 'rimwall_west', 2), legion('harkonnen', 's5_5', 4), legion('harkonnen', 'broken_land', 5)];
    });
    const outs = atomicsRefuges(s, 'rimwall_west');
    expect(outs).toContain('s5_5');
    expect(outs).not.toContain('broken_land'); // 7 units
    const after = detonateAtomics(s, 'rimwall_west', 's5_5').state;
    expect(after.legions.filter((l) => l.area === 's5_5')).toHaveLength(1);
    expect(after.legions.find((l) => l.area === 's5_5')!.units.regular).toBe(6);
  });

  it('a destroyed legion goes back to the reserve, its Named Leaders to the Regeneration Tank', () => {
    const s = fresh((st) => {
      const l = legion('harkonnen', 'splintered_rock', 2);
      l.units.elite = 1;
      l.units.special_elite = 1;
      l.leaders = [{ kind: 'generic', faction: 'harkonnen' }, { kind: 'named', faction: 'harkonnen', name: 'Beast Rabban' }];
      st.legions = [l];
      st.harkonnenReserve = { ...st.harkonnenReserve, units: { regular: 10, elite: 5, special_elite: 3 }, bashars: 2, namedLeaders: [] };
    });
    const r = detonateAtomics(s, 'splintered_rock', null);
    expect(r.state.harkonnenReserve.units).toEqual({ regular: 12, elite: 6, special_elite: 4 });
    expect(r.state.harkonnenReserve.bashars).toBe(3);
    expect(r.state.harkonnenReserve.regenerationTank).toEqual(['Beast Rabban']);
    expect(r.note).toContain('Beast Rabban to the Regeneration Tank');
    const paul = fresh((st) => {
      st.legions = [{ ...legion('atreides', 'hole_in_the_rock'), leaders: [{ kind: 'named', faction: 'atreides', name: 'Paul Atreides' }] }];
    });
    expect(detonateAtomics(paul, 'hole_in_the_rock', null).state.atreidesTank).toEqual(['Paul Atreides']);
  });
});

describe('Kitab al-Ibar: a Sietch moves', () => {
  it('to an empty Desert area next to it, with your legion; the Target Sietch follows', () => {
    const s = fresh((st) => {
      st.legions = [legion('atreides', 'gara_kulon')];
      st.targetSietchId = 'gara_kulon';
      st.testingStations = [];
      st.vehicles = [];
    });
    expect(kitabSietches(s)).toContain('gara_kulon');
    const dests = kitabDestinations(s, 'gara_kulon');
    expect(dests.length).toBeGreaterThan(0);
    const n = moveSietch(s, 'gara_kulon', dests[0]);
    expect(n.sietches.find((x) => x.area === dests[0])).toMatchObject({ home: 'gara_kulon' });
    expect(n.legions.find((l) => l.faction === 'atreides')!.area).toBe(dests[0]);
    expect(n.targetSietchId).toBe(dests[0]);
    expect(sietchAreaOf(n, 'gara_kulon')).toBe(dests[0]);
  });

  it('a moved Sietch drawn as the Target Sietch is targeted where it stands now', () => {
    const s = fresh((st) => {
      st.sietches = st.sietches.map((x) => (x.area === 'gara_kulon' ? { ...x, area: 's1_12', home: 'gara_kulon' } : x));
      st.phase = 'end';
    });
    for (let i = 0; i < 40; i++) {
      const n = setupRound(s, () => (i * 0.137) % 1);
      expect(n.targetSietchId).not.toBe('gara_kulon');
    }
  });
});
