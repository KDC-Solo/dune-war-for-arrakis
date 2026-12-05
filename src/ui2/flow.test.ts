import { describe, it, expect } from 'vitest';
import { newGameState } from '../engine/newGame';
import { revealStartingGarrisons, unrevealedGarrisons } from '../engine/revealTokens';
import { guideFor, setupPending } from './flow';

const allRevealed = (s: ReturnType<typeof newGameState>) =>
  revealStartingGarrisons(
    s,
    Object.fromEntries(unrevealedGarrisons(s).map((a) => [a, { regular: 2, elite: 0, special_elite: 0, bashars: 0 }])),
  );

describe('round-1 game setup gate (p14–15)', () => {
  it('a fresh game owes the objective and all 6 garrisons, and cannot begin round 1', () => {
    const s = newGameState();
    expect(setupPending(s)).toEqual({ objective: true, garrisons: expect.any(Array) });
    expect(setupPending(s)!.garrisons).toHaveLength(6);
    const g = guideFor(s);
    expect(g.action).toBe('game-setup');
    expect(g.detail).toMatch(/Secret Objective.*6 settlements/);
  });

  it('still blocks with only the objective entered', () => {
    const s = { ...newGameState(), atreidesObjective: [3, 3, 3] as [number, number, number] };
    expect(setupPending(s)).toEqual({ objective: false, garrisons: expect.any(Array) });
    expect(guideFor(s).action).toBe('game-setup');
  });

  it('still blocks with only the garrisons revealed', () => {
    const s = allRevealed(newGameState());
    expect(setupPending(s)).toEqual({ objective: true, garrisons: [] });
    expect(guideFor(s).action).toBe('game-setup');
  });

  it('offers Begin round 1 once both are entered', () => {
    const s = { ...allRevealed(newGameState()), atreidesObjective: [3, 3, 3] as [number, number, number] };
    expect(setupPending(s)).toBeNull();
    expect(guideFor(s).action).toBe('begin-round');
  });

  it('never gates later rounds or phases', () => {
    const s = newGameState();
    expect(setupPending({ ...s, round: 2 })).toBeNull();
    expect(setupPending({ ...s, phase: 'vehicle_placement' })).toBeNull();
  });
});
