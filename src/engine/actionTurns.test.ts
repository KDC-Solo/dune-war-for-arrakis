import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { setupRound } from './round';
import { harkonnenDiceAvailable } from './spiceMustFlow';
import { turnOwner, endAtreidesTurn, endHarkonnenTurn } from './actionTurns';

describe('action turns', () => {
  const round = () => ({ ...setupRound(newGameState()), phase: 'action_resolution' as const });

  it('starts with the Atreides and alternates (p17, solo p38)', () => {
    const s = round();
    expect(s.actionTurn).toBe('atreides');
    expect(turnOwner(s)).toBe('atreides');
    const h = endAtreidesTurn(s);
    expect(turnOwner(h)).toBe('harkonnen');
    expect(turnOwner(endHarkonnenTurn(h))).toBe('atreides');
  });

  it('old saves without a turn marker start with the Atreides', () => {
    const s = { ...round(), actionTurn: undefined };
    expect(turnOwner(s)).toBe('atreides');
  });

  it('ends once the Harkonnen resolve their last die', () => {
    const s = round();
    const avail = harkonnenDiceAvailable(s);
    expect(avail).toBeGreaterThan(0);
    expect(turnOwner({ ...s, harkonnenDiceUsed: avail - 1, actionTurn: 'harkonnen' })).toBe('harkonnen');
    expect(turnOwner({ ...s, harkonnenDiceUsed: avail, actionTurn: 'atreides' })).toBe('over');
  });

  it('a new round resets the turn to the Atreides', () => {
    const s = endAtreidesTurn(round());
    expect(setupRound({ ...s, phase: 'start' }).actionTurn).toBe('atreides');
  });
});
