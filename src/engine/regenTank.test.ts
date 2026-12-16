import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState, Legion, Leader } from './state';
import { emptyLegion } from './state';
import {
  sendToTank,
  tankSlots,
  releaseFromTank,
  syncTankReplacements,
  lostNamedLeaders,
  tankReturned,
  placeTankArrivals,
} from './regenTank';
import { endAtreidesTurn, finishHarkonnenTurn } from './actionTurns';
import { spendAtreidesDie } from './atreidesTurn';
import { claimPrescience } from './prescienceCards';
import { startNextRound } from './round';
import { leaderStatus } from './leaderEntry';

const named = (name: string, faction: Leader['faction'] = 'atreides'): Leader => ({ kind: 'named', faction, name });
function at(area: string, leaders: Leader[]): Legion {
  return { ...emptyLegion('atreides', area), units: { regular: 1, elite: 0, special_elite: 0 }, leaders };
}
function base(extra: Partial<GameState> = {}): GameState {
  return { ...newGameState(), legions: [], phase: 'action_resolution', actionTurn: 'atreides', atreidesDiceUsed: 0, harkonnenDiceUsed: 0, tankTicks: { atreides: 0, harkonnen: 0 }, ...extra };
}
/** One Atreides turn that spends a die. */
const atreidesAction = (s: GameState) => endAtreidesTurn(spendAtreidesDie(s));
/** One Harkonnen turn: a die spent, then the action resolved. */
const harkonnenAction = (s: GameState) => finishHarkonnenTurn({ ...s, harkonnenDiceUsed: (s.harkonnenDiceUsed ?? 0) + 1 });

describe('Regeneration Tank', () => {
  it('a leader leaves the board for the leftmost slot; a second one bumps the first right', () => {
    let s = base({ legions: [at('gara_kulon', [named('Paul Atreides'), named('Stilgar')])] });
    s = sendToTank(s, 'atreides', 'Paul Atreides');
    expect(s.legions[0].leaders.map((l) => l.name)).toEqual(['Stilgar']);
    expect(tankSlots(s, 'atreides')).toEqual(['Paul Atreides', null, null]);
    s = sendToTank(s, 'atreides', 'Stilgar');
    expect(tankSlots(s, 'atreides')).toEqual(['Stilgar', 'Paul Atreides', null]);
    // Stilgar's legion still has a unit, so it stays on the board.
    expect(s.legions).toHaveLength(1);
  });

  it('moves 1 step at the end of a turn that spends a die, not on Desert Power, and not the leader who just arrived', () => {
    let s = placeTankArrivals(sendToTank(base(), 'atreides', 'Stilgar'));
    // Desert Power: a turn with no die.
    s = endAtreidesTurn(s);
    expect(tankSlots(s, 'atreides')).toEqual(['Stilgar', null, null]);
    s = { ...s, actionTurn: 'atreides' };
    // Paul arrives during this turn (e.g. a battle), then the die is spent.
    s = sendToTank(s, 'atreides', 'Paul Atreides');
    s = atreidesAction(s);
    expect(tankSlots(s, 'atreides')).toEqual(['Paul Atreides', null, 'Stilgar']);
    // The Harkonnen turns don't move the Atreides tank.
    s = harkonnenAction(s);
    expect(tankSlots(s, 'atreides')).toEqual(['Paul Atreides', null, 'Stilgar']);
    // Next die: Stilgar leaves the rightmost slot and is back.
    s = atreidesAction(s);
    expect(tankSlots(s, 'atreides')).toEqual([null, 'Paul Atreides', null]);
    expect(tankReturned(s, 'atreides')).toEqual(['Stilgar']);
    // The list clears the next time the tank moves.
    s = atreidesAction(s);
    expect(tankReturned(s, 'atreides')).toEqual([]);
  });

  it('a leader tanked on the opponent turn is "already in" by your next turn', () => {
    // Killed while the Harkonnen attack.
    let s = sendToTank(base({ actionTurn: 'harkonnen' }), 'atreides', 'Stilgar');
    s = harkonnenAction(s);
    s = atreidesAction(s);
    expect(tankSlots(s, 'atreides')).toEqual([null, 'Stilgar', null]);
  });

  it('a bump off the rightmost slot frees that leader', () => {
    let s = base();
    for (const n of ['Chani', 'Stilgar', 'Gurney Halleck']) s = placeTankArrivals(sendToTank(s, 'atreides', n));
    expect(tankSlots(s, 'atreides')).toEqual(['Gurney Halleck', 'Stilgar', 'Chani']);
    s = placeTankArrivals(sendToTank(s, 'atreides', 'Alia'));
    expect(tankSlots(s, 'atreides')).toEqual(['Alia', 'Gurney Halleck', 'Stilgar']);
  });

  it('Harkonnen: 5 slots, moves after each Harkonnen die, and the leader goes back to the AI pool', () => {
    let s = base({ legions: [{ ...emptyLegion('harkonnen', 'carthag'), units: { regular: 2, elite: 0, special_elite: 0 }, leaders: [named('Beast Rabban', 'harkonnen')] }] });
    s = { ...s, harkonnenReserve: { ...s.harkonnenReserve, namedLeaders: [] } };
    s = sendToTank(s, 'harkonnen', 'Beast Rabban');
    expect(leaderStatus(s, 'Beast Rabban')).toBe('tank');
    s = atreidesAction(s); // places him; the Atreides die doesn't move this tank
    expect(tankSlots(s, 'harkonnen')).toEqual(['Beast Rabban', null, null, null, null]);
    for (let i = 0; i < 4; i++) s = harkonnenAction(s);
    expect(tankSlots(s, 'harkonnen')).toEqual([null, null, null, null, 'Beast Rabban']);
    s = harkonnenAction(s);
    expect(tankSlots(s, 'harkonnen').every((n) => n === null)).toBe(true);
    expect(s.harkonnenReserve.namedLeaders).toContain('Beast Rabban');
    expect(leaderStatus(s, 'Beast Rabban')).toBe('pool');
  });

  it('counts each die once, however often the turn end is recorded', () => {
    let s = placeTankArrivals(sendToTank(base(), 'harkonnen', 'Feyd-Rautha'));
    s = harkonnenAction(s);
    s = finishHarkonnenTurn(s);
    expect(tankSlots(s, 'harkonnen')[1]).toBe('Feyd-Rautha');
  });

  it('a correction takes a leader out; Paul-Muad\'Dib and Reverend Mother Jessica replace their earlier selves in the tank', () => {
    let s = placeTankArrivals(sendToTank(sendToTank(base(), 'atreides', 'Paul Atreides'), 'atreides', 'Lady Jessica'));
    s = syncTankReplacements({ ...s, tracks: { ...s.tracks, prescience: [3, 1, 0] } });
    expect(tankSlots(s, 'atreides')).toEqual(['Lady Jessica', "Paul-Muad'Dib", null]);
    s = syncTankReplacements({ ...s, tracks: { ...s.tracks, prescience: [3, 3, 0] } });
    expect(tankSlots(s, 'atreides')).toEqual(['Reverend Mother Jessica', "Paul-Muad'Dib", null]);
    s = releaseFromTank(s, 'atreides', "Paul-Muad'Dib");
    expect(tankSlots(s, 'atreides')).toEqual(['Reverend Mother Jessica', null, null]);
  });

  it('Our New Sayyadina puts Jessica on the first slot; she stays there at the end of that turn', () => {
    const s = base({ prescienceRow: ['new_sayyadina'], legions: [at('gara_kulon', [named('Lady Jessica')])] });
    const r = claimPrescience(s, 'new_sayyadina').state;
    expect(tankSlots(r, 'atreides')).toEqual(['Lady Jessica', null, null]);
    expect(r.actionTurn).toBe('harkonnen');
  });

  it('finds Named Leaders lost from the board, and the round end places arrivals and resets the count', () => {
    const before = [at('gara_kulon', [named('Stilgar'), named('Chani')])];
    const after = [at('gara_kulon', [named('Chani')])];
    expect(lostNamedLeaders(before, after, 'atreides')).toEqual(['Stilgar']);
    let s = sendToTank(base({ phase: 'end', atreidesDiceUsed: 3, tankTicks: { atreides: 3, harkonnen: 0 } }), 'atreides', 'Stilgar');
    s = startNextRound(s, () => 0.3).state;
    expect(s.atreidesTankSlots).toEqual({ Stilgar: 0 });
    expect(s.tankTicks).toEqual({ atreides: 0, harkonnen: 0 });
  });
});
