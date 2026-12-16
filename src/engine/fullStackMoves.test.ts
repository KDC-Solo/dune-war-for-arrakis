// Harkonnen movement and the stacking limit: a legion never "moves" into an area whose Harkonnen
// legion is already full (rulebook p13, p40–41). Scenario from a played game (round 1, Target
// Sietch Rock Outcroppings): Rabban's legion in Broken Land holds 6 units, and the Arrakeen and
// Carthag legions' shortest way on runs through it.
import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { selectMove } from './harkonnenActions';
import { resolveCardPlay } from './cardEffects';
import { applyEffectSteps } from './effectSteps';
import type { GameState, Legion } from './state';

const hk = (area: string, regular: number, elite: number, sard: number, leaders: Legion['leaders'] = []): Legion => ({
  faction: 'harkonnen', area, units: { regular, elite, special_elite: sard }, deploymentTokens: 0, leaders,
});
const B = { kind: 'generic', faction: 'harkonnen' } as const;

function game(): GameState {
  const s = newGameState();
  return {
    ...s,
    phase: 'action_resolution',
    targetSietchId: 'rock_outcroppings',
    legions: [
      ...s.legions.filter((l) => l.faction === 'atreides'),
      hk('arrakeen', 1, 1, 1),
      hk('carthag', 3, 0, 1, [{ kind: 'named', faction: 'harkonnen', name: 'Baron Harkonnen' }]),
      hk('imperial_basin', 1, 3, 0),
      hk('north_pole', 1, 2, 1, [B]),
      hk('s8_2', 4, 0, 1, [B]),
      hk('broken_land', 4, 0, 2, [B, { kind: 'named', faction: 'harkonnen', name: 'Beast Rabban' }]),
    ],
  };
}


describe('Harkonnen moves respect a full legion in the way', () => {
  it('never picks a step into a Harkonnen legion at the stacking limit', () => {
    const s = game();
    const mv = selectMove(s) as Extract<ReturnType<typeof selectMove>, { kind: 'move' }>;
    expect(mv.path[1]).not.toBe('broken_land');
    // The legion closest to the target (Broken Land, 3 areas) moves first.
    expect(mv.legion).toBe('broken_land');
  });

  it('a full legion that is itself stuck lets the next legion move', () => {
    const s = game();
    const onlyBehind = { ...s, legions: s.legions.filter((l) => l.area !== 'broken_land' || l.faction !== 'harkonnen').concat(hk('broken_land', 4, 0, 2)) };
    const mv = selectMove(onlyBehind) as Extract<ReturnType<typeof selectMove>, { kind: 'move' }> | null;
    expect(mv?.path[1]).not.toBe('broken_land');
  });

  it('Sardaukar Disguised moves 2 Sardaukar legions that can really move, and the board changes', () => {
    const s = game();
    const r = resolveCardPlay('sardaukar_disguised', s)!;
    const moves = r.steps.filter((st) => st.text.startsWith('Move the legion'));
    expect(moves).toHaveLength(2);
    // Rabban's legion (closest to the target) moves on first, out of Broken Land.
    expect(moves[0].text).toContain('legion in Broken Land');
    const after = applyEffectSteps(s, r.steps);
    expect(after.legions.some((l) => l.leaders.some((ld) => ld.name === 'Beast Rabban') && l.area !== 'broken_land')).toBe(true);
    // No area ends over the stacking limit.
    for (const l of after.legions.filter((x) => x.faction === 'harkonnen')) expect(l.units.regular + l.units.elite + l.units.special_elite).toBeLessThanOrEqual(6);
    // Every move step changed the board.
    let cur = s;
    for (const st of r.steps) {
      const next = st.apply ? st.apply(cur) : cur;
      if (st.text.startsWith('Move the legion')) expect(next.legions).not.toEqual(cur.legions);
      cur = next;
    }
  });

  it('Sardaukar Pogrom moves up to 3 Sardaukar legions, each one a real move', () => {
    const s = game();
    const r = resolveCardPlay('sardaukar_pogrom', s)!;
    let cur = s;
    let moved = 0;
    for (const st of r.steps) {
      const next = st.apply ? st.apply(cur) : cur;
      if (st.text.startsWith('Move the legion')) {
        moved++;
        expect(next.legions).not.toEqual(cur.legions);
      }
      cur = next;
    }
    expect(moved).toBeGreaterThanOrEqual(2);
  });
});
