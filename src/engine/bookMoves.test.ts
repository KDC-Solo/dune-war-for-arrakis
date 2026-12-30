// The Harkonnen on Hard move exactly as the rulebook says (p17–18, p22–23, p39–41), and what the
// easier levels do instead.
import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { AREAS } from './board';
import { applyHarkonnenAction } from './applyAction';
import { recommendMove } from './cardChoices';
import { resolveCardPlay } from './cardEffects';
import { applyEffectSteps } from './effectSteps';
import { decideHarkonnenAction } from './harkonnenBrain';
import { legFrom, legTo, moveLegs, resolveHouse, resolveLeadershipOrStrategy, selectBookMoves, selectLegionAttack, selectSietchAttack, type MoveAction } from './harkonnenActions';
import { airZonesConnectedToSector, harkonnenAreAdjacent, harkonnenDistance, harkonnenNeighbors } from './movement';
import { unitCount, type GameState, type Legion } from './state';

const B = { kind: 'generic', faction: 'harkonnen' } as const;
const hk = (area: string, regular: number, leaders: Legion['leaders'] = [], elite = 0): Legion => ({
  faction: 'harkonnen', area, units: { regular, elite, special_elite: 0 }, deploymentTokens: 0, leaders,
});
const at = (area: string, regular: number): Legion => ({ ...hk(area, regular), faction: 'atreides' });
const T = 'hobars_gap';
/** Areas at `d` from the target, stable order. */
const ring = (d: number) => Object.keys(AREAS).filter((a) => harkonnenDistance(a, T) === d && !base.sietches.some((x) => x.area === a) && !base.settlements.some((x) => x.area === a)).sort();
const base = newGameState();
const game = (legions: Legion[], over: Partial<GameState> = {}): GameState => ({
  ...base, phase: 'action_resolution', targetSietchId: T, legions, vehicles: [], wormsigns: [], sandworms: [], harkonnenDiceUsed: 1, ...over,
});
const orni = (area: string) => ({ type: 'ornithopter' as const, location: airZonesConnectedToSector(AREAS[area].sector)[0] });
const alone = { sietches: base.sietches.filter((x) => x.area === T) }; // no other sietch in reach
const legs = (a: MoveAction | null) => (a ? moveLegs(a).map((m) => [legFrom(m), legTo(m)]) : []);

describe('Hard: the Harkonnen Movement Criteria', () => {
  const [near] = ring(3);
  const [mid] = ring(4).filter((a) => !harkonnenAreAdjacent(a, near));
  const far = ring(5).find((a) => !harkonnenAreAdjacent(a, mid) && harkonnenDistance(a, near) > 2)!;

  it('a Strategy die moves the 2 legions closest to the target, one step each', () => {
    const s = game([hk(far, 6), hk(mid, 4), hk(near, 3)], alone);
    const a = resolveLeadershipOrStrategy(s, 'strategy') as MoveAction;
    expect(legs(a).map(([f]) => f)).toEqual([near, mid]);
    for (const [f, t] of legs(a)) {
      expect(harkonnenAreAdjacent(f, t)).toBe(true);
      expect(harkonnenDistance(t, T)).toBe(harkonnenDistance(f, T) - 1);
    }
    const after = applyHarkonnenAction(s, a);
    expect(after.applied).toBe(true);
    expect(after.state.legions.find((l) => l.area === far)).toBeTruthy();
    expect(after.state.legions.filter((l) => l.faction === 'harkonnen').reduce((n, l) => n + unitCount(l), 0)).toBe(13);
  });

  it('Easy and Normal move 1 legion, and never fly', () => {
    for (const harkonnenLevel of ['normal', 'recruit'] as const) {
      const s = game([hk(mid, 4), hk(near, 3)], { harkonnenLevel, vehicles: [orni(near)] });
      const a = decideHarkonnenAction(s, 'strategy', harkonnenLevel, () => 0) as MoveAction;
      expect(moveLegs(a)).toHaveLength(1);
      expect(a.ornithopter).toBeUndefined();
    }
  });

  it('a Leadership die moves only legions with a Leader, on every level', () => {
    const legions = [hk(near, 3), hk(mid, 4), hk(far, 4, [B])];
    for (const harkonnenLevel of ['mahdi', 'normal'] as const) {
      const a = resolveLeadershipOrStrategy(game(legions, { harkonnenLevel }), 'leadership') as MoveAction;
      expect(legs(a).map(([f]) => f)).toEqual([far]);
    }
    expect(resolveLeadershipOrStrategy(game([hk(near, 3)]), 'leadership').kind).toBe('none');
  });

  it('flies 2 areas when that gets the legion closer, with 1 ornithopter a turn, which is removed', () => {
    const s = game([hk(near, 3), hk(far, 5)], { vehicles: [orni(near), orni(far)] });
    const a = resolveLeadershipOrStrategy(s, 'strategy') as MoveAction;
    const [first, second] = moveLegs(a);
    expect(first).toMatchObject({ legion: near, ornithopter: true });
    expect(harkonnenDistance(legTo(first), T)).toBe(1);
    expect(second.ornithopter).toBeUndefined();
    const after = applyHarkonnenAction(s, a);
    expect(after.state.vehicles).toHaveLength(1);
    expect(after.note).toContain('1 ornithopter is removed');
    // The same turn (a card's next move) can't fly again; the next die can.
    const again = (st: GameState) => moveLegs(selectBookMoves({ ...st, legions: [hk(far, 5)], vehicles: [orni(far)] }, 1)!)[0].ornithopter;
    expect(again(after.state)).toBeUndefined();
    expect(again({ ...after.state, harkonnenDiceUsed: 2 })).toBe(true);
  });

  it('walks when flying gains nothing: 2 areas away, the ornithopter stays', () => {
    const [two] = ring(2);
    const a = resolveLeadershipOrStrategy(game([hk(two, 3)], { vehicles: [orni(two)], ...alone }), 'strategy');
    // An undefended sietch 2 areas away is attacked by ornithopter; a defended one is walked up to.
    expect(a).toMatchObject({ kind: 'attack_sietch', useOrnithopter: true });
    const m = selectBookMoves(game([hk(two, 3)], { vehicles: [orni(two)] }), 1)!;
    expect(m.ornithopter).toBeUndefined();
  });

  it('only legions stronger than the defenders march; otherwise to a temporary target', () => {
    const s = game([hk(near, 3), hk(mid, 6), at(T, 4)]);
    expect(legs(selectBookMoves(s, 2))[0][0]).toBe(mid);
    expect(legs(selectBookMoves(s, 2))).toHaveLength(1);
    // Nobody beats 6 defenders + the rest: they head for another sietch.
    const t = game([hk(mid, 5), at(T, 6)]);
    const [[f, to]] = legs(selectBookMoves(t, 1));
    const others = base.sietches.map((x) => x.area).filter((a) => a !== T);
    expect(others.some((a) => harkonnenDistance(to, a) < harkonnenDistance(f, a))).toBe(true);
    // Every sietch too strong: nobody moves.
    expect(selectBookMoves(game([hk(mid, 2), ...base.sietches.map((x) => at(x.area, 6))]), 2)).toBeNull();
  });

  it('next to the target a legion stays, or merges into a stronger one there, without swapping back', () => {
    const pair = ring(1).flatMap((a) => harkonnenNeighbors(a).filter((b) => harkonnenDistance(b, T) === 1).map((b) => [a, b]))[0];
    expect(pair).toBeTruthy();
    const [x, y] = pair;
    expect(selectBookMoves(game([hk(x, 3), at(T, 1)]), 2)).toBeNull();
    const s = game([hk(x, 3), hk(y, 2), at(T, 1)]);
    const a = selectBookMoves(s, 2)!;
    expect(moveLegs(a)).toHaveLength(1);
    const after = applyHarkonnenAction(s, a).state;
    expect(after.legions.filter((l) => l.faction === 'harkonnen').map(unitCount)).toEqual([5]);
    // 6 + 2 can't become anything stronger than 6.
    expect(selectBookMoves(game([hk(x, 6), hk(y, 2), at(T, 1)]), 2)).toBeNull();
  });

  it('the garrison left in a settlement does not move with the same die', () => {
    const s = game([hk('carthag', 4)]);
    const a = selectBookMoves(s, 2)!;
    expect(legs(a).map(([f]) => f)).toEqual(['carthag']);
    expect(applyHarkonnenAction(s, a).state.legions.find((l) => l.area === 'carthag')?.deploymentTokens).toBe(2);
  });

  it('a tie in Combat Power is settled by the units (p39), on Hard only', () => {
    const [x] = ring(1);
    const s = game([hk(x, 2, [], 1), at(T, 3)]);
    expect(selectSietchAttack(s)).toMatchObject({ attacker: x, sietch: T });
    expect(selectSietchAttack({ ...s, harkonnenLevel: 'normal' })).toBeNull();
    expect(selectSietchAttack(game([hk(x, 3), at(T, 3)]))).toBeNull();
    const n = harkonnenNeighbors(x).find((a) => a !== T && !base.sietches.some((q) => q.area === a))!;
    expect(selectLegionAttack(game([hk(x, 2, [], 1), at(n, 3)]))).toMatchObject({ attacker: x, defender: n });
  });
});

describe('Hard: House applies both effects (p40)', () => {
  it('upgrades 2 Regulars across legions and places a harvester and an ornithopter', () => {
    const [a, b] = [ring(1)[0], ring(4)[0]];
    const s = game([hk(a, 1), hk(b, 3)], { harvestingSector: 'central' });
    const act = resolveHouse(s);
    expect(act).toMatchObject({ kind: 'house_both' });
    const r = applyHarkonnenAction(s, act);
    expect(r.applied).toBe(true);
    expect(r.state.legions.reduce((n, l) => n + l.units.elite, 0)).toBe(2);
    expect(r.state.vehicles.map((v) => v.type).sort()).toEqual(['harvester', 'ornithopter']);
    expect(r.note).toMatch(/Upgraded 2 regulars.*1 harvester in .* and 1 ornithopter in/);
  });
});

describe('Hard: cards move by the same criteria', () => {
  it('a card that moves several legions flies at most one of them', () => {
    const [n1, n2] = ring(3).filter((a, _, all) => a === all[0] || harkonnenDistance(a, all[0]) > 2);
    const sard = (area: string): Legion => ({ ...hk(area, 2), units: { regular: 2, elite: 1, special_elite: 1 } });
    const s = game([sard(n1), sard(n2)], { vehicles: [orni(n1), orni(n2)], ...alone });
    const r = resolveCardPlay('sardaukar_disguised', s)!;
    const moves = r.steps.filter((x) => x.text.startsWith('Move the legion'));
    expect(moves).toHaveLength(2);
    expect(moves.filter((x) => x.text.includes('by ornithopter'))).toHaveLength(1);
    expect(applyEffectSteps(s, r.steps).vehicles.filter((v) => v.type === 'ornithopter')).toHaveLength(1);
  });

  it('a move restricted to some legions still sees the others (a full one blocks the way)', () => {
    const [from] = ring(3);
    const s = game([hk(from, 3), ...ring(2).map((a) => hk(a, 6))]);
    expect(recommendMove(s, (l) => l.area === from)).toBeNull();
  });
});

describe('fan-made opponents', () => {
  it('move 2 different legions a die too', () => {
    const s = game([hk(ring(3)[0], 3), hk(ring(5)[0], 4)], { harkonnenLevel: 'baron' });
    const m = moveLegs(decideHarkonnenAction(s, 'strategy', 'baron', () => 0) as MoveAction);
    expect(m).toHaveLength(2);
    expect(m[1].legion).not.toBe(legTo(m[0]));
  });
});
