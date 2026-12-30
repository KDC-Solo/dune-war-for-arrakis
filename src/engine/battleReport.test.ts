import { describe, expect, it } from 'vitest';
import { battleReport, lossSections } from './battleReport';
import { commitBattle, commitRetreat } from './battleApply';
import { beginBattle, resolveBattleRound } from './combat';
import { newGameState } from './newGame';
import type { GameState, Leader, Legion } from './state';

const legion = (faction: Legion['faction'], area: string, [regular, elite, special_elite]: number[], leaders: Leader[] = []): Legion =>
  ({ faction, area, units: { regular, elite, special_elite }, deploymentTokens: 0, leaders });
const feyd: Leader = { kind: 'named', faction: 'harkonnen', name: 'Feyd-Rautha' };
const shaddam: Leader = { kind: 'named', faction: 'harkonnen', name: 'Emperor Shaddam IV' };
const game = (legions: Legion[]): GameState => {
  const s = newGameState();
  return { ...s, legions, harvestingSector: 's1', targetSietchId: 'hobars_gap', wormsigns: [], sandworms: [], sietches: s.sietches.map((x) => (x.area === 'hobars_gap' ? { ...x, revealed: true, rank: 3 as const } : x)) };
};
const all = (r: { title: string; lines: string[] }[], title: string) => r.find((x) => x.title === title)!.lines;

describe('battle report', () => {
  it('names every piece to move when the Harkonnen take a sietch', () => {
    const atk = legion('harkonnen', 's6_3', [2, 3, 1], [shaddam, feyd]);
    const def = legion('atreides', 'hobars_gap', [1, 0, 0]);
    const s = game([atk, def]);
    const battle = resolveBattleRound(beginBattle({ attacker: atk, defender: def, defenderSettlementRank: 3, reinforcements: 0 }), { attacker: { hits: 1, shields: 0 }, defender: { hits: 2, shields: 0 } });
    expect(battle.status).toBe('attacker_won');
    const { state } = commitBattle(s, battle, () => 0.5);
    const r = battleReport(s, battle, state);
    expect(r.map((x) => x.title)).toEqual(['Before the battle', 'Round 1', 'After the battle', 'On the board now']);
    expect(all(r, 'Round 1')[0]).toMatch(/^Harkonnen, 2 Hits: replace 1 Elite with 1 Regular in .*Remove (Feyd-Rautha|Emperor Shaddam IV)/);
    expect(all(r, 'Round 1')[1]).toBe('Atreides, 1 Hit: remove the whole legion from Hobars Gap: 1 Regular.');
    const then = all(r, 'After the battle').join('\n');
    expect(then).toContain('Remove the destroyed sietch from Hobars Gap.');
    expect(then).toMatch(/Harkonnen: move 3 Regulars, 2 Elites, 1 Sardaukar, .* to Hobars Gap\./);
    expect(then).toMatch(/Supremacy: \d+ → \d+\./);
    expect(then).toContain('the leftmost slot of the Harkonnen Regeneration Tank');
    expect(then).toMatch(/New Target Sietch: /);
    expect(all(r, 'On the board now').join()).toContain('Harkonnen in Hobars Gap: 3 Regulars');
  });

  it('tells you where your retreating legion goes', () => {
    const atk = legion('harkonnen', 's1_11', [6, 0, 0]);
    const def = legion('atreides', 'gara_kulon', [2, 1, 0]);
    const s = game([atk, def]);
    const battle = resolveBattleRound(beginBattle({ attacker: atk, defender: def }), { attacker: { hits: 1, shields: 0 }, defender: { hits: 0, shields: 0 } });
    const { state } = commitRetreat(s, battle, 's1_12', () => 0.5);
    const r = battleReport(s, battle, state);
    expect(all(r, 'After the battle').join('\n')).toMatch(/You: move 3 Regulars from Gara Kulon to /);
  });

  it('says so when nothing else changes', () => {
    const atk = legion('harkonnen', 's1_11', [1, 0, 0]);
    const def = legion('atreides', 'gara_kulon', [4, 0, 0]);
    const s = game([atk, def]);
    const battle = beginBattle({ attacker: atk, defender: def });
    expect(battle.status).toBe('defender_survived');
    expect(lossSections(battle)).toEqual([]);
    expect(all(battleReport(s, battle, commitBattle(s, battle).state), 'After the battle')).toEqual(['Nothing else changes.']);
  });
});
