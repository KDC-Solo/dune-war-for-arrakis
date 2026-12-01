import { describe, it, expect } from 'vitest';
import { AREAS, ADJACENCY } from './board';
import { sandwormAttackTargets, sandwormAttack } from './sandwormAttack';
import { newGameState } from './newGame';
import { emptyLegion, type GameState } from './state';

// A desert area with a desert neighbour that itself has a further non-mountain neighbour.
const desert = Object.keys(AREAS).filter((id) => AREAS[id].terrain === 'desert' && !AREAS[id].sietch);
const from = desert.find((id) => (ADJACENCY[id] ?? []).some((n) => AREAS[n].terrain === 'desert' && !AREAS[n].sietch))!;
const near = ADJACENCY[from].find((n) => AREAS[n].terrain === 'desert' && !AREAS[n].sietch)!;
const far = ADJACENCY[near].find((m) => m !== from && !ADJACENCY[from].includes(m) && AREAS[m].terrain === 'desert')!;

const base = (): GameState => ({ ...newGameState(), legions: [], vehicles: [], sandworms: [{ area: from }], phase: 'action_resolution' });

describe('sandworm attack (p31)', () => {
  it('a lone harvester 1 or 2 areas away (through desert) is a target; both pieces are removed, no roll', () => {
    const s = { ...base(), vehicles: [{ type: 'harvester' as const, location: far }] };
    expect(sandwormAttackTargets(s, from)).toEqual([{ area: far, kind: 'harvester', distance: 2 }]);
    const { state } = sandwormAttack(s, from, far);
    expect(state.vehicles).toHaveLength(0);
    expect(state.sandworms).toHaveLength(0);
  });

  it('a legion takes sword + terrain-weighted special hits; a wiped legion loses its harvester', () => {
    const legion = { ...emptyLegion('harkonnen', near), units: { regular: 2, elite: 0, special_elite: 0 } };
    const s = { ...base(), legions: [legion], vehicles: [{ type: 'harvester' as const, location: near }] };
    expect(sandwormAttackTargets(s, from)[0]).toMatchObject({ area: near, kind: 'legion', distance: 1 });
    const { state } = sandwormAttack(s, from, near, { swords: 2, specials: 0 });
    expect(state.legions.some((l) => l.area === near)).toBe(false);
    expect(state.vehicles).toHaveLength(0);
    expect(state.sandworms).toHaveLength(0);
  });

  it('a surviving legion keeps its harvester', () => {
    const legion = { ...emptyLegion('harkonnen', near), units: { regular: 4, elite: 0, special_elite: 0 } };
    const s = { ...base(), legions: [legion], vehicles: [{ type: 'harvester' as const, location: near }] };
    const { state } = sandwormAttack(s, from, near, { swords: 1, specials: 0 });
    expect(state.legions.find((l) => l.area === near)?.units.regular).toBe(3);
    expect(state.vehicles).toHaveLength(1);
  });

  it('never targets mountains or live settlements', () => {
    const s = { ...base(), sandworms: [{ area: 'carthag' }] };
    const targets = sandwormAttackTargets(
      { ...s, legions: s.legions },
      'carthag',
    );
    for (const t of targets) {
      expect(AREAS[t.area].terrain).not.toBe('mountain');
      expect(s.settlements.some((st) => st.area === t.area && !st.destroyed)).toBe(false);
    }
  });
});

describe('sandwormAttack table steps', () => {
  it('lists the unit changes and the worm removal', () => {
    const s = newGameState();
    const g: GameState = {
      ...s,
      sandworms: [{ area: 's1_9' }],
      legions: [
        ...s.legions,
        { faction: 'harkonnen', area: 's1_13', deploymentTokens: 0, units: { regular: 2, elite: 1, special_elite: 0 }, leaders: [] },
      ],
    };
    const res = sandwormAttack(g, 's1_9', 's1_13', { swords: 2, specials: 0 });
    expect(res.tableSteps).toEqual(['Swap 1 Elite → 1 Regular', 'Remove 1 Regular → reserve', expect.stringMatching(/^Remove the sandworm/)]);
  });
});
