import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { revealStartingGarrisons, unrevealedGarrisons, HARKONNEN_TOKEN_POOL } from './revealTokens';
import { harkonnenFigureTally } from './figureBudget';

const legionAt = (s: ReturnType<typeof newGameState>, area: string) =>
  s.legions.find((l) => l.faction === 'harkonnen' && l.area === area)!;

describe('starting garrisons flipped faceup at setup (p14)', () => {
  it('a fresh game has all 6 settlements still holding facedown tokens', () => {
    expect(unrevealedGarrisons(newGameState())).toHaveLength(6);
  });

  it('replaces the tokens with the entered figures, from the reserve', () => {
    const s0 = newGameState();
    const s = revealStartingGarrisons(s0, {
      arrakeen: { regular: 1, elite: 0, special_elite: 1, bashars: 1 },
      carthag: { regular: 2, elite: 1, special_elite: 0, bashars: 0 },
    });
    const ark = legionAt(s, 'arrakeen');
    expect(ark.deploymentTokens).toBe(0);
    expect(ark.units).toEqual({ regular: 1, elite: 0, special_elite: 1 });
    expect(ark.leaders.filter((l) => l.kind === 'generic')).toHaveLength(1);
    expect(legionAt(s, 'carthag').units).toEqual({ regular: 2, elite: 1, special_elite: 0 });
    expect(s.harkonnenReserve.units).toEqual({
      regular: s0.harkonnenReserve.units.regular - 3,
      elite: s0.harkonnenReserve.units.elite - 1,
      special_elite: s0.harkonnenReserve.units.special_elite - 1,
    });
    expect(s.harkonnenReserve.bashars).toBe(s0.harkonnenReserve.bashars - 1);
    expect(harkonnenFigureTally(s).over).toEqual([]);
    expect(s.harkonnenReserve.deploymentTokens).toBe(4);
    expect(unrevealedGarrisons(s)).toHaveLength(4);
  });

  it('settlements left blank keep their tokens; the token pool never exceeds 12', () => {
    const s0 = newGameState();
    const all = Object.fromEntries(
      unrevealedGarrisons(s0).map((a) => [a, { regular: 1, elite: 0, special_elite: 0, bashars: 0 }]),
    );
    const s = revealStartingGarrisons(s0, all);
    expect(unrevealedGarrisons(s)).toEqual([]);
    expect(s.harkonnenReserve.deploymentTokens).toBe(HARKONNEN_TOKEN_POOL);
    expect(revealStartingGarrisons(s0, {})).toEqual(s0);
  });
});
