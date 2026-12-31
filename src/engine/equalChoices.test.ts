// "If you can, you choose" (p37): what the criteria leave equal is the player's to pick.

import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { setupRound } from './round';
import { mulberry32 } from './rng';
import { resolveAction } from './harkonnenActions';
import { harkonnenNeighbors } from './movement';
import { applyHarkonnenAction } from './applyAction';
import { commitCardPlay } from './cardEffects';
import { actionChoices, cardChoices, unknownRanks, vehicleChoices } from './equalChoices';
import { HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS } from './planningCards';
import { availability } from './spiceMustFlow';
import { emptyLegion, type ActionResult, type Faction, type GameState, type Vehicle } from './state';

const FACES: ActionResult[] = ['leadership', 'strategy', 'deployment', 'house', 'mentat'];
const game = (seed = 1): GameState => ({ ...setupRound(newGameState(), mulberry32(seed)), harkonnenLevel: 'mahdi' });
const vehicleCounts = (v: Vehicle[]) => ({
  harvester: v.filter((x) => x.type === 'harvester').length,
  carryall: v.filter((x) => x.type === 'carryall').length,
  ornithopter: v.filter((x) => x.type === 'ornithopter').length,
});
const leg = (faction: Faction, area: string, regular: number) => ({ ...emptyLegion(faction, area), units: { regular, elite: 0, special_elite: 0 } });

describe('Action dice', () => {
  it('offers every legion strong enough to attack the same target, whatever its Combat Power', () => {
    const [x, y] = harkonnenNeighbors('hole_in_the_rock');
    const s = { ...game(), sietches: [], legions: [leg('atreides', 'hole_in_the_rock', 1), leg('harkonnen', x, 5), leg('harkonnen', y, 2)] };
    const a = resolveAction(s, 'strategy');
    if (a.kind !== 'attack_legion') return expect(a.kind).toBe('attack_legion');
    const opts = actionChoices(s, 'strategy', a, []);
    const by = opts.map((o) => (o.action.kind === 'attack_legion' ? o.action.attacker : ''));
    expect(by[0]).toBe(a.attacker);
    expect([...by].sort()).toEqual([x, y].sort());
  });

  it('a choice sticks: choosing it again from the list gives that same action first', () => {
    let offered = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = game(seed);
      for (const face of FACES) {
        const opts = actionChoices(s, face, resolveAction(s, face), []);
        offered += opts.length;
        for (const o of opts) {
          expect(resolveAction({ ...s, prefer: o.prefer }, face)).toEqual(o.action);
          expect(applyHarkonnenAction(s, o.action).state.legions.length).toBeGreaterThan(0);
        }
        expect(new Set(opts.map((o) => o.label)).size).toBe(opts.length);
      }
    }
    expect(offered).toBeGreaterThan(0);
  });

  it('offers nothing when the shown action no longer fits the board', () => {
    const s = game();
    expect(actionChoices(s, 'house', { kind: 'none', reason: '' }, [])).toEqual([]);
  });

  it('names the facedown sietches whose rank the player has to look at', () => {
    const s = game();
    const [a, b] = s.sietches;
    const at = { ...s, sietches: [{ ...a, rank: null }, { ...b, rank: 2 as const }] };
    const opts = [a, b, a].map((x) => ({ prefer: [x.area], label: '' }));
    expect(unknownRanks(at, opts)).toEqual([a.area]);
    expect(unknownRanks(at, opts.slice(0, 2))).toEqual([]); // the first is the one shown already
  });
});

describe('vehicles of the round', () => {
  it('every option holds as many vehicles, and choosing again reaches others', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = game(seed);
      const opts = vehicleChoices(s, []);
      for (const o of opts) {
        expect(vehicleCounts(o.vehicles)).toEqual(vehicleCounts(s.vehicles));
        const after = vehicleChoices({ ...s, vehicles: o.vehicles }, o.prefer);
        expect(after[0].vehicles).toEqual(o.vehicles);
      }
    }
    expect(vehicleCounts(game().vehicles).harvester).toBeLessThanOrEqual(availability(game().spice.markers).harvesters);
  });

  it('leaves vehicles the player moved on the map alone', () => {
    const s = game();
    expect(vehicleChoices({ ...s, vehicles: s.vehicles.slice(1) }, [])).toEqual([]);
  });
});

describe('cards', () => {
  it('Harkonnen Patrols: the chosen Desert areas are the ones that get the Units', () => {
    const s = game();
    const opts = cardChoices(s, 'harkonnen_patrols', []);
    for (const o of opts) {
      const n = commitCardPlay({ ...s, prefer: o.prefer }, 'harkonnen_patrols');
      const fresh = n.legions.filter((l) => l.faction === 'harkonnen' && !s.legions.some((x) => x.faction === 'harkonnen' && x.area === l.area));
      expect(fresh).toHaveLength(3);
    }
  });

  it('every card lists its options without failing, each with its own label', () => {
    const s = game(3);
    for (const c of [...HOUSE_HARKONNEN_CARDS, ...CORRINO_ALLY_CARDS]) {
      const labels = cardChoices(s, c.id, []).map((o) => o.label);
      expect(new Set(labels).size, c.name).toBe(labels.length);
      expect(labels.every(Boolean), c.name).toBe(true);
    }
  });
});
