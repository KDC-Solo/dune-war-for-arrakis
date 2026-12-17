// Sandworm attack — an Atreides Desert Power option (rulebook p18): "Attack with 1 Sandworm".
//
// Rulebook p31: remove the sandworm's figure and target an Area up to 2 Areas away; at distance
// 2 the first Area must be a Desert. Targets: a Harkonnen Legion and/or a Harvester in a Desert
// Area, or a Legion in a Plateau / Minor Erg Area — never a Mountain.
//  - Only a Harvester there → Harvester and Sandworm are removed, no roll (no carryall rescue
//    outside Desert Hazards).
//  - A Legion there → roll 4 Combat dice (6 for the Wild Maker): 1 Hit per sword, plus per
//    special 2 Hits in Deep Desert / 1 in Desert / 0 on Minor Erg or Plateau. If the attack wipes
//    the Legion out and the Area holds a Harvester, the Harvester is removed too.
// Settlement areas are out of reach unless the Family Atomics were detonated (not tracked here),
// so they are never offered as targets.

import { atomicsExposed, terrainOf } from './boardChanges';
import { AREAS } from './board';
import { neighbors } from './graph';
import type { GameState, Legion } from './state';
import { applyHarkonnenHits } from './combat';
import { applyReserveDelta, reserveDeltaFromCasualties } from './reserve';
import { specialHitValue, type StormDice } from './storms';
import { areaLabel } from './describeArea';

export interface SandwormTarget {
  area: string;
  /** What is there: a lone harvester (no roll) or a Harkonnen legion (dice). */
  kind: 'harvester' | 'legion';
  /** 1 = adjacent, 2 = through a desert area. */
  distance: 1 | 2;
}

const hkLegionAt = (s: GameState, area: string) =>
  s.legions.find((l) => l.faction === 'harkonnen' && l.area === area);
const harvesterAt = (s: GameState, area: string) =>
  s.vehicles.findIndex((v) => v.type === 'harvester' && v.location === area);

const isEmpty = (l: Legion) =>
  l.units.regular + l.units.elite + l.units.special_elite + l.deploymentTokens === 0 && l.leaders.length === 0;

/** Areas a sandworm in `from` can attack, nearest first. */
export function sandwormAttackTargets(s: GameState, from: string): SandwormTarget[] {
  if (!s.sandworms.some((w) => w.area === from)) return [];
  const dist = new Map<string, 1 | 2>();
  for (const n of neighbors(from)) dist.set(n, 1);
  for (const n of neighbors(from)) {
    if (terrainOf(n, s) !== 'desert') continue; // at distance 2 the first area must be a Desert
    for (const m of neighbors(n)) if (m !== from && !dist.has(m)) dist.set(m, 2);
  }
  const out: SandwormTarget[] = [];
  for (const [area, distance] of dist) {
    const a = AREAS[area];
    if (!a || terrainOf(area, s) === 'mountain') continue;
    // Settlements are out of reach — unless the Family Atomics exposed them (p29–30).
    if (s.settlements.some((st) => st.area === area && !st.destroyed) && !atomicsExposed(area, s)) continue;
    const legion = hkLegionAt(s, area);
    if (legion) out.push({ area, kind: 'legion', distance });
    else if (terrainOf(area, s) === 'desert' && harvesterAt(s, area) >= 0) out.push({ area, kind: 'harvester', distance });
  }
  return out.sort((x, y) => x.distance - y.distance || x.area.localeCompare(y.area));
}

export interface SandwormAttackResult {
  state: GameState;
  note: string;
  /** What to do on the physical board, in order. */
  tableSteps: string[];
}

/**
 * Resolve a sandworm attack from `from` on `target`. The sandworm always leaves the board. A lone
 * harvester is simply devoured; a legion takes hits from `dice` (required for a legion target).
 */
export function sandwormAttack(
  s: GameState,
  from: string,
  target: string,
  dice?: StormDice,
): SandwormAttackResult {
  const wormIdx = s.sandworms.findIndex((w) => w.area === from);
  if (wormIdx < 0) return { state: s, note: 'No sandworm there.', tableSteps: [] };
  let next: GameState = { ...s, sandworms: s.sandworms.filter((_, i) => i !== wormIdx) };
  const where = areaLabel(target);
  const legion = hkLegionAt(next, target);
  const hv = harvesterAt(next, target);

  if (!legion) {
    if (hv < 0) return { state: s, note: 'Nothing to attack there.', tableSteps: [] };
    next = { ...next, vehicles: next.vehicles.filter((_, i) => i !== hv) };
    return {
      state: next,
      note: `The sandworm devours the harvester in ${where}; the worm leaves the board.`,
      tableSteps: [`Remove the harvester in ${where}.`, `Remove the sandworm from ${areaLabel(from)}.`],
    };
  }

  const roll = dice ?? { swords: 0, specials: 0 };
  const hits = roll.swords + roll.specials * specialHitValue(target, s);
  const { legion: after, steps } = applyHarkonnenHits(legion, hits);
  const wiped = isEmpty(after);
  next = {
    ...next,
    legions: wiped ? next.legions.filter((l) => l !== legion) : next.legions.map((l) => (l === legion ? after : l)),
    harkonnenReserve: applyReserveDelta(next.harkonnenReserve, reserveDeltaFromCasualties(legion, after)),
  };
  let note = `${hits} hit${hits === 1 ? '' : 's'} on the Harkonnen legion in ${where}${wiped ? ' — wiped out' : ''}.`;
  if (steps.length > 0) note += ` On the table: ${steps.join('; ')}.`;
  const tableSteps = steps.length > 0 ? [...steps] : ['No casualties — the legion is unchanged.'];
  if (wiped) tableSteps.push(`The legion in ${where} is wiped out — clear the area.`);
  if (wiped && hv >= 0) {
    next = { ...next, vehicles: next.vehicles.filter((_, i) => i !== hv) };
    note += ' Its harvester is destroyed too.';
    tableSteps.push(`Remove the harvester in ${where}.`);
  }
  tableSteps.push(`Remove the sandworm from ${areaLabel(from)}.`);
  return { state: next, note: `${note} The sandworm leaves the board.`, tableSteps };
}
