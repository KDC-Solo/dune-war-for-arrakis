import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState } from './state';
import { bgFaces, dieFor, noDieFor, rollProblem, setAtreidesRoll, takeFromRoll } from './atreidesDice';
import { spendAtreidesDie } from './atreidesTurn';
import { placeBeneGesserit } from './beneGesserit';
import { applyCardSteps, resolveCardPlay } from './cardEffects';
import { setupRound } from './round';

const actionPhase = (): GameState => ({ ...newGameState(), phase: 'action_resolution', atreidesDiceUsed: 0, harkonnenDiceUsed: 0 });

describe('Atreides roll by result (p17–18)', () => {
  it('needs exactly the unused dice and at most 2 per result', () => {
    expect(rollProblem({ strategy: 2, mentat: 2 }, 4)).toBeNull();
    expect(rollProblem({ strategy: 3, mentat: 1 }, 4)).toMatch(/Only 2 slots for Strategy/);
    expect(rollProblem({ strategy: 2 }, 4)).toMatch(/Enter 4 dice/);
  });

  it('an action spends its result, else a House die; nothing when neither is left', () => {
    let s = setAtreidesRoll(actionPhase(), { strategy: 1, house: 1, mentat: 2 });
    expect(s.atreidesDiceUsed).toBe(0);
    expect(dieFor(s, 'strategy')).toBe('strategy');
    s = spendAtreidesDie(s, dieFor(s, 'strategy')!);
    expect(s.atreidesRoll?.strategy).toBe(0);
    expect(s.atreidesDiceUsed).toBe(1);
    expect(dieFor(s, 'strategy')).toBe('house');
    s = spendAtreidesDie(s, dieFor(s, 'strategy')!);
    expect(dieFor(s, 'leadership')).toBeNull();
    expect(noDieFor(s, 'leadership')).toBe('No Leadership or House die left');
    expect(noDieFor(s, 'mentat')).toBeNull();
  });

  it('an unspecified spend takes the most plentiful result, House last', () => {
    const s = setAtreidesRoll(actionPhase(), { leadership: 1, deployment: 2, house: 1 });
    expect(takeFromRoll(s).atreidesRoll).toEqual({ leadership: 1, deployment: 1, house: 1 });
    const h = setAtreidesRoll(actionPhase(), { house: 1 });
    expect(takeFromRoll(h).atreidesRoll).toEqual({ house: 0 });
  });

  it('untracked dice still just count', () => {
    const s = spendAtreidesDie(actionPhase());
    expect(s.atreidesRoll).toBeUndefined();
    expect(s.atreidesDiceUsed).toBe(1);
    expect(dieFor(s, 'deployment')).toBe('deployment');
  });

  it('the Bene Gesserit token goes on a result with the fewest dice (p33)', () => {
    const s = setAtreidesRoll({ ...actionPhase(), beneGesserit: { atreides: 1, reserve: 4 } }, { leadership: 2, strategy: 1, deployment: 1 });
    expect(bgFaces(s)).toEqual(['mentat', 'house']);
    const p = placeBeneGesserit(s, 'mentat');
    expect(p.atreidesRoll?.mentat).toBe(1);
    expect(p.atreidesBgSlotted).toBe(true);
    expect(dieFor(p, 'mentat')).toBe('mentat');
  });

  it('Reports of Traitors discards an unused House die when the roll is known', () => {
    const s = setAtreidesRoll(actionPhase(), { strategy: 2, house: 2 });
    const r = resolveCardPlay('reports_of_traitors', s)!;
    expect(r.steps[0].auto).toBe(true);
    const next = applyCardSteps(s, r.steps);
    expect(next.atreidesRoll?.house).toBe(1);
    expect(next.atreidesDiceUsed).toBe(1);
    const none = setAtreidesRoll(actionPhase(), { strategy: 2, mentat: 2 });
    const r2 = resolveCardPlay('reports_of_traitors', none)!;
    expect(r2.steps[0].auto).toBe(false);
    expect(r2.steps[0].text).toMatch(/no unused House die/);
  });

  it('a new round clears the roll', () => {
    const s = setAtreidesRoll({ ...actionPhase(), phase: 'end' }, { strategy: 2, mentat: 2 });
    expect(setupRound(s).atreidesRoll).toBeUndefined();
  });
});
