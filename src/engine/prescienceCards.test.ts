import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import type { GameState, Legion, Leader } from './state';
import { emptyLegion } from './state';
import { AREAS } from './board';
import {
  PRESCIENCE_CARDS,
  prescienceRequirement,
  prescienceStatus,
  claimPrescience,
  setPrescienceRow,
  prescienceDeck,
  endRoundPrescience,
  togglePrescienceDiscard,
} from './prescienceCards';
import { startNextRound } from './round';

const named = (name: string): Leader => ({ kind: 'named', faction: 'atreides', name });
const naib: Leader = { kind: 'generic', faction: 'atreides' };

/** A bare board: no legions, action phase, Atreides turn, 4 dice. */
function base(extra: Partial<GameState> = {}): GameState {
  return { ...newGameState(), legions: [], phase: 'action_resolution', actionTurn: 'atreides', atreidesDiceUsed: 0, ...extra };
}
function at(area: string, opts: Partial<Legion> = {}): Legion {
  return { ...emptyLegion('atreides', area), units: { regular: 1, elite: 0, special_elite: 0 }, ...opts };
}
function hk(area: string): Legion {
  return { ...emptyLegion('harkonnen', area), units: { regular: 1, elite: 0, special_elite: 0 } };
}

describe('prescience cards', () => {
  it('has all 16 cards: 8 per phase, every card advancing at least one marker', () => {
    expect(PRESCIENCE_CARDS).toHaveLength(16);
    expect(PRESCIENCE_CARDS.filter((c) => c.phase === 'action')).toHaveLength(8);
    expect(PRESCIENCE_CARDS.every((c) => c.advance.some((n) => n > 0))).toBe(true);
    expect(PRESCIENCE_CARDS.find((c) => c.id === 'new_sayyadina')).toMatchObject({ phase: 'action', advance: [0, 3, 0], kind: 'spend' });
  });

  it('counts legions by terrain (Stunted Worms, Wind Traps, Dew Collectors, Desert War)', () => {
    const s = base({ legions: [at('harg_pass'), at('s5_7')] });
    expect(prescienceRequirement(s, 'stunted_worms').state).toBe('met');
    expect(prescienceRequirement(base({ legions: [at('harg_pass')] }), 'stunted_worms').state).toBe('unmet');
    const deserts = Object.values(AREAS).filter((a) => a.terrain === 'desert' && !a.sietch).slice(0, 4).map((a) => a.id);
    expect(prescienceRequirement(base({ legions: deserts.map((a) => at(a)) }), 'desert_war').state).toBe('met');
    // A sietch area does not count for The Desert War.
    expect(prescienceRequirement(base({ legions: [...deserts.slice(0, 3), 'gara_kulon'].map((a) => at(a)) }), 'desert_war').state).toBe('unmet');
  });

  it('reads Paul and Jessica, either version (Jessica Trains Paul, Water Discipline)', () => {
    const same = base({ legions: [at('gara_kulon', { leaders: [named("Paul-Muad'Dib"), named('Lady Jessica')] })] });
    expect(prescienceRequirement(same, 'jessica_trains_paul').state).toBe('met');
    const deep = Object.values(AREAS).filter((a) => a.deep && !a.sietch).map((a) => a.id);
    const apart = base({ legions: [at(deep[0], { leaders: [named('Paul Atreides')] }), at(deep[1], { leaders: [named('Reverend Mother Jessica')] })] });
    expect(prescienceRequirement(apart, 'water_discipline').state).toBe('met');
    expect(prescienceRequirement(apart, 'jessica_trains_paul').state).toBe('unmet');
  });

  it('Our New Sayyadina: Jessica in a sector free of Harkonnen legions, then spend a die and tank her', () => {
    const s = base({ prescienceRow: ['new_sayyadina'], legions: [at('gara_kulon', { leaders: [named('Lady Jessica'), naib] })] });
    expect(prescienceStatus(s, 'new_sayyadina').state).toBe('met');
    const blocked = { ...s, legions: [...s.legions, hk('s1_1')] };
    expect(AREAS.s1_1.sector).toBe(AREAS.gara_kulon.sector);
    expect(prescienceStatus(blocked, 'new_sayyadina').state).toBe('unmet');

    const r = claimPrescience(s, 'new_sayyadina');
    expect(r.state.tracks.prescience).toEqual([0, 3, 0]);
    expect(r.state.atreidesDiceUsed).toBe(1);
    expect(r.state.actionTurn).toBe('harkonnen');
    expect(r.state.legions[0].leaders).toEqual([naib]);
    expect(r.state.prescienceClaimed).toEqual(['new_sayyadina']);
    expect(prescienceStatus(r.state, 'new_sayyadina').state).toBe('claimed');
  });

  it('only on its phase, on your turn, with a die, and 2 claims a round', () => {
    const s = base({ prescienceRow: ['paul_drinks_water', 'stunted_worms'], legions: [at('gara_kulon', { leaders: [named('Paul Atreides')] }), at('harg_pass'), at('s5_7')] });
    expect(prescienceStatus(s, 'stunted_worms').state).toBe('wrong-phase');
    expect(prescienceStatus({ ...s, phase: 'end' }, 'stunted_worms').state).toBe('met');
    expect(prescienceStatus({ ...s, actionTurn: 'harkonnen' }, 'paul_drinks_water').state).toBe('unmet');
    expect(prescienceStatus({ ...s, atreidesDiceUsed: 4 }, 'paul_drinks_water').state).toBe('unmet');
    expect(prescienceStatus({ ...s, prescienceClaimed: ['a', 'b'] }, 'paul_drinks_water').state).toBe('limit');
  });

  it('The Lisan al-Gaib reveals 2 of Paul\'s tokens into units and feeds the Harkonnen reinforcements', () => {
    const s = base({ phase: 'end', prescienceRow: ['lisan_al_gaib'], legions: [at('gara_kulon', { deploymentTokens: 2, leaders: [named('Paul Atreides')] })] });
    expect(prescienceStatus(s, 'lisan_al_gaib').state).toBe('met');
    const before = s.decks.reinforcements;
    const r = claimPrescience(s, 'lisan_al_gaib', { units: { regular: 1, elite: 2, special_elite: 0 } });
    expect(r.state.legions[0]).toMatchObject({ deploymentTokens: 0, units: { regular: 2, elite: 2, special_elite: 0 } });
    expect(r.state.decks.reinforcements).toBe(before + 2);
    expect(r.state.tracks.prescience).toEqual([1, 1, 1]);
  });

  it('Families Flee removes a token from a sietch in a Harkonnen sector, without spending a die', () => {
    const s = base({ prescienceRow: ['families_flee'], legions: [at('gara_kulon', { deploymentTokens: 2 }), hk('s1_1')] });
    expect(prescienceStatus(s, 'families_flee').state).toBe('met');
    const r = claimPrescience(s, 'families_flee');
    expect(r.state.legions.find((l) => l.area === 'gara_kulon')?.deploymentTokens).toBe(1);
    expect(r.state.atreidesDiceUsed).toBe(0);
    expect(r.state.actionTurn).toBe('atreides');
  });

  it('the row, the deck and the round end: claimed and chosen cards leave the game', () => {
    let s = setPrescienceRow(base(), ['stunted_worms', 'desert_war', 'desert_war', 'nope']);
    expect(s.prescienceRow).toEqual(['stunted_worms', 'desert_war']);
    expect(prescienceDeck(s)).toHaveLength(14);
    s = { ...s, prescienceClaimed: ['stunted_worms'] };
    s = togglePrescienceDiscard(s, 'desert_war');
    const ended = endRoundPrescience(s);
    expect(ended.prescienceGone).toEqual(['stunted_worms', 'desert_war']);
    expect(ended.prescienceRow).toEqual([]);
    expect(prescienceDeck(ended)).toHaveLength(14);
    // startNextRound applies it.
    const next = startNextRound({ ...s, phase: 'end' }, () => 0.3).state;
    expect(next.prescienceGone).toEqual(['stunted_worms', 'desert_war']);
    expect(next.prescienceClaimed).toEqual([]);
  });
});

describe('Fear Is the Mind-Killer and Eyes of Ibad', () => {
  it('Eyes keeps its card in the row at the round end; Fear is discarded', () => {
    const s = { ...newGameState(), prescienceRow: ['dew_collectors', 'desert_war'], prescienceEyes: 'desert_war', prescienceFear: 'dew_collectors' };
    const next = endRoundPrescience(s);
    expect(next.prescienceRow).toEqual(['desert_war']);
    expect(next.prescienceEyes).toBe('desert_war');
    expect(next.prescienceFear).toBeNull();
    expect(next.prescienceGone ?? []).not.toContain('desert_war');
  });
});
