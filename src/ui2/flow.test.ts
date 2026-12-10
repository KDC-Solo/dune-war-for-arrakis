import { describe, it, expect } from 'vitest';
import { newGameState } from '../engine/newGame';
import { revealStartingGarrisons, unrevealedGarrisons } from '../engine/revealTokens';
import { guideFor, setupPending } from './flow';
import { setupRound } from '../engine/round';
import { endAtreidesTurn } from '../engine/actionTurns';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';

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

describe('action phase: the current turn owns the guide', () => {
  const action = () => ({ ...setupRound(newGameState()), phase: 'action_resolution' as const });

  it('opens on the Atreides turn with no die faces, phase advance quiet', () => {
    const g = guideFor(action());
    expect(g.now).toBe('Your turn · Atreides');
    expect(g.turn).toBe('atreides');
    expect(g.showDice).toBeFalsy();
    expect(g.actionQuiet).toBe(true);
    // One instruction — never "roll for the Harkonnen" alongside "you go first".
    expect(g.detail).not.toMatch(/roll the Harkonnen/i);
  });

  it('switches to the Harkonnen roll after your turn', () => {
    const g = guideFor(endAtreidesTurn(action()));
    expect(g.now).toBe('Harkonnen turn · Roll one action die');
    expect(g.showDice).toBe(true);
    expect(g.actionQuiet).toBe(true);
  });

  it('makes "Actions done" the primary step only once the Harkonnen dice are spent', () => {
    const s = action();
    const g = guideFor({ ...s, harkonnenDiceUsed: harkonnenDiceAvailable(s) });
    expect(g.turn).toBe('over');
    expect(g.actionQuiet).toBeFalsy();
    expect(g.showDice).toBeFalsy();
  });
});
