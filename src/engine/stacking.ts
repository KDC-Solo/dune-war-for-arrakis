// Stacking limit clean-up for Harkonnen legions that grow in place (not by moving).
//
// Rulebook p13: "All Areas on the board can contain a maximum of 6 Units. If this limit is
// exceeded at any time, the controlling player must immediately remove any excess Units."
// Solo p42 (Harkonnen Deployment tokens): "If the stacking limit is exceeded when they are
// revealed, remove any excess Unit starting from those with the lowest Combat Power."
//
// Moves already stop at the limit (applyAction). Two things grow a legion where it stands: a
// token reveal (1 token = 1 unit for stacking, but it can show 2–3 figures) and a Harkonnen card
// that places units in a named settlement. Both trim here, lowest Combat Power first — the p42
// order, also used as the Mahdi's pick for p13's "of their choice".

import type { GameState, Legion, UnitType } from './state';
import { unitCount } from './state';
import { stackingLimit } from './imperiumBans';

export interface Excess {
  regular: number;
  tokens: number;
  elite: number;
  special_elite: number;
}

const NONE: Excess = { regular: 0, tokens: 0, elite: 0, special_elite: 0 };

/** Units over the Harkonnen stacking limit in `l`, picked lowest Combat Power first:
 *  Regular (1), facedown token (2), Elite (2), Sardaukar (3). */
export function harkonnenExcess(l: Legion | undefined, limit: number): Excess {
  if (!l) return NONE;
  let over = unitCount(l) - limit;
  if (over <= 0) return NONE;
  const take = (have: number) => {
    const n = Math.min(have, over);
    over -= n;
    return n;
  };
  const regular = take(l.units.regular);
  const tokens = take(l.deploymentTokens);
  const elite = take(l.units.elite);
  const special_elite = take(l.units.special_elite);
  return { regular, tokens, elite, special_elite };
}

export const excessTotal = (e: Excess) => e.regular + e.tokens + e.elite + e.special_elite;

/** "2 Regular and 1 Elite" — for notes. */
export function fmtExcess(e: Excess): string {
  const parts: string[] = [];
  if (e.regular) parts.push(`${e.regular} Regular`);
  if (e.tokens) parts.push(`${e.tokens} facedown token${e.tokens === 1 ? '' : 's'}`);
  if (e.elite) parts.push(`${e.elite} Elite`);
  if (e.special_elite) parts.push(`${e.special_elite} Sardaukar`);
  return parts.join(' and ');
}

/** Remove the Harkonnen legion's excess at `area` (if any): figures go back to the reserve,
 *  tokens back to the pool. Returns the new state and what was removed. */
export function trimHarkonnenStack(s: GameState, area: string): { state: GameState; removed: Excess } {
  const limit = stackingLimit(s.spice.activeBans);
  const leg = s.legions.find((l) => l.faction === 'harkonnen' && l.area === area);
  const removed = harkonnenExcess(leg, limit);
  if (!leg || excessTotal(removed) === 0) return { state: s, removed: NONE };
  const units: Record<UnitType, number> = {
    regular: leg.units.regular - removed.regular,
    elite: leg.units.elite - removed.elite,
    special_elite: leg.units.special_elite - removed.special_elite,
  };
  const r = s.harkonnenReserve;
  return {
    state: {
      ...s,
      legions: s.legions.map((l) =>
        l === leg ? { ...l, units, deploymentTokens: leg.deploymentTokens - removed.tokens } : l,
      ),
      harkonnenReserve: {
        ...r,
        units: {
          regular: r.units.regular + removed.regular,
          elite: r.units.elite + removed.elite,
          special_elite: r.units.special_elite + removed.special_elite,
        },
        deploymentTokens: r.deploymentTokens + removed.tokens,
      },
    },
    removed,
  };
}

/** Note for the log / step text when a trim happens ('' when nothing is over). */
export function excessNote(e: Excess, limit: number): string {
  if (excessTotal(e) === 0) return '';
  return `Over the stacking limit (${limit}): remove ${fmtExcess(e)} → reserve.`;
}
