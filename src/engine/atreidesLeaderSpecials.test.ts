import { describe, expect, it } from 'vitest';
import { newGameState } from './newGame';
import { setupRound } from './round';
import type { GameState } from './state';
import {
  ATREIDES_LEADER_SPECIALS,
  aliaCanDiscard,
  aliaDiscardHarkonnenDie,
  leaderSpecial,
  leaderSpecialStatus,
  spendLeaderSpecial,
} from './atreidesLeaderSpecials';

const withLeader = (name: string, inTank = false): GameState => {
  const s = newGameState();
  return {
    ...s,
    phase: 'action_resolution',
    legions: [
      ...s.legions,
      { faction: 'atreides', area: 's1_11', units: { regular: 1, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [{ kind: 'named', faction: 'atreides', name, inRegenerationTank: inTank }] },
    ],
  };
};

describe('Atreides leader special actions (p18–19)', () => {
  it('Lady Jessica (Mentat): draw 1, then play 1 Planning card', () => {
    const j = leaderSpecial('Lady Jessica')!;
    expect(j.face).toBe('mentat');
    expect(j.tools.map((t) => t.kind)).toEqual(['play-card']);
  });

  it('covers every named leader with a special — not Gurney Halleck', () => {
    const names = ATREIDES_LEADER_SPECIALS.map((l) => l.leader);
    expect(names).toEqual(expect.arrayContaining(['Lady Jessica', 'Reverend Mother Jessica', 'Paul Atreides', "Paul-Muad'Dib", 'Stilgar', 'Chani', 'Alia', 'Wild Maker']));
    expect(names).not.toContain('Gurney Halleck');
  });

  it('is available only for a leader on the board, out of the tank, not yet spent this round', () => {
    expect(leaderSpecialStatus(newGameState(), 'Alia')).toEqual({ available: false, reason: 'Not on the board' });
    expect(leaderSpecialStatus(withLeader('Lady Jessica', true), 'Lady Jessica').reason).toBe('In the Regeneration Tank');
    const s = withLeader('Lady Jessica');
    expect(leaderSpecialStatus(s, 'Lady Jessica').available).toBe(true);
    const spent = spendLeaderSpecial(s, 'Lady Jessica');
    expect(leaderSpecialStatus(spent, 'Lady Jessica')).toEqual({ available: false, reason: 'Spent this round' });
    // A new round flips the card back up.
    expect(leaderSpecialStatus(setupRound(spent, () => 0.3), 'Lady Jessica').available).toBe(true);
  });

  it('Alia discards an unused Harkonnen die only when you have fewer unused dice', () => {
    const s = { ...withLeader('Alia'), atreidesDiceUsed: 2, harkonnenDiceUsed: 0 };
    expect(aliaCanDiscard(s)).toBe(true);
    expect(aliaDiscardHarkonnenDie(s).harkonnenDiceUsed).toBe(1);
    const even = { ...s, atreidesDiceUsed: 0, harkonnenDiceUsed: 99 };
    expect(aliaCanDiscard(even)).toBe(false);
    expect(aliaDiscardHarkonnenDie(even)).toBe(even);
  });
});
