import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import { atreidesDicePool, canPlaceBeneGesserit, placeBeneGesserit, returnUnusedBeneGesserit } from './beneGesserit';
import { atreidesDiceLeft, spendAtreidesDie } from './atreidesTurn';
import { desertPowerStatus, setupRound } from './round';
import { withTrackAlerts } from './trackTriggers';
import type { GameState } from './state';

const actionPhase = (patch: Partial<GameState> = {}): GameState => ({
  ...newGameState(),
  phase: 'action_resolution',
  atreidesDiceUsed: 0,
  harkonnenDiceUsed: 0,
  actionTurn: 'atreides',
  ...patch,
});

describe('Atreides Bene Gesserit tokens (p33)', () => {
  it('a new game starts the Atreides with 1 token and 4 in the reserve (setup step 16)', () => {
    expect(newGameState().beneGesserit).toEqual({ atreides: 1, reserve: 4 });
  });

  it('placing a token adds a 5th die this round — for dice left and for Desert Power', () => {
    const s = actionPhase();
    expect(canPlaceBeneGesserit(s)).toBe(true);
    const placed = placeBeneGesserit(s);
    expect(placed.beneGesserit.atreides).toBe(0);
    expect(atreidesDicePool(placed)).toBe(5);
    expect(atreidesDiceLeft(placed)).toBe(5);
    expect(desertPowerStatus(placed).atUnused).toBe(desertPowerStatus(s).atUnused + 1);
    // Only one per round.
    expect(canPlaceBeneGesserit(placed)).toBe(false);
  });

  it('can only be placed at the start of the phase, before anyone acts', () => {
    expect(canPlaceBeneGesserit(actionPhase({ atreidesDiceUsed: 1 }))).toBe(false);
    expect(canPlaceBeneGesserit(actionPhase({ harkonnenDiceUsed: 1 }))).toBe(false);
    expect(canPlaceBeneGesserit(actionPhase({ phase: 'vehicle_placement' }))).toBe(false);
    expect(canPlaceBeneGesserit(actionPhase({ beneGesserit: { atreides: 0, reserve: 5 } }))).toBe(false);
  });

  it('a used token is gone at round end; an unused one comes back', () => {
    let used = placeBeneGesserit(actionPhase());
    for (let i = 0; i < 5; i++) used = spendAtreidesDie(used);
    expect(returnUnusedBeneGesserit(used).beneGesserit.atreides).toBe(0);
    const unused = spendAtreidesDie(placeBeneGesserit(actionPhase()));
    expect(returnUnusedBeneGesserit(unused).beneGesserit.atreides).toBe(1);
    // setupRound clears the dashboard token for the new round.
    const next = setupRound(unused, () => 0.3);
    expect(next.atreidesBgSlotted).toBe(false);
    expect(next.beneGesserit.atreides).toBe(1);
  });

  it('Supremacy 4 and 7 each give the Atreides a token from the reserve', () => {
    const s = newGameState();
    const at4 = withTrackAlerts(s, { ...s, tracks: { ...s.tracks, supremacy: 4 } });
    expect(at4.beneGesserit).toEqual({ atreides: 2, reserve: 3 });
    const at7 = withTrackAlerts(at4, { ...at4, tracks: { ...at4.tracks, supremacy: 7 } });
    expect(at7.beneGesserit).toEqual({ atreides: 3, reserve: 2 });
    // Jumping past both at once gives both.
    const jump = withTrackAlerts(s, { ...s, tracks: { ...s.tracks, supremacy: 8 } });
    expect(jump.beneGesserit).toEqual({ atreides: 3, reserve: 2 });
  });
});
