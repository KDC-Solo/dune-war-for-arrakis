import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { moveLegionUnits, harvesterAt } from './applyAction';
import { emptyLegion, type GameState } from './state';

function withLegion(faction: 'atreides' | 'harkonnen', area: string): GameState {
  const s = newGameState();
  s.legions = [{ ...emptyLegion(faction, area), units: { regular: 2, elite: 0, special_elite: 0 } }];
  s.vehicles = [
    { type: 'harvester', location: 's1_12' },
    { type: 'harvester', location: 's1_13' },
  ] as GameState['vehicles'];
  return s;
}
const all = { units: { regular: 2, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaderIndices: [] };

describe('Atreides legion ending its move on a harvester (p33)', () => {
  it('removes that harvester only', () => {
    const next = moveLegionUnits(withLegion('atreides', 's1_11'), 'atreides', 's1_11', 's1_12', all);
    expect(harvesterAt(next, 's1_12')).toBe(false);
    expect(harvesterAt(next, 's1_13')).toBe(true);
    expect(next.legions.find((l) => l.area === 's1_12')?.faction).toBe('atreides');
  });

  it('a Harkonnen legion moving onto its own harvester leaves it', () => {
    const next = moveLegionUnits(withLegion('harkonnen', 's1_11'), 'harkonnen', 's1_11', 's1_12', all);
    expect(harvesterAt(next, 's1_12')).toBe(true);
  });

  it('a move that goes nowhere removes nothing', () => {
    const s = withLegion('atreides', 's1_11');
    expect(moveLegionUnits(s, 'atreides', 's1_11', 's1_11', all)).toBe(s);
  });
});
