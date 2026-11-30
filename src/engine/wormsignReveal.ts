// Revealing a wormsign that sits under a Harkonnen legion — when the legion enters it during
// Action Resolution (rulebook p30: "the token is revealed and resolved"), or when Desert Hazards
// flips the signs placed on Harkonnen legions (p20). Then, if a sandworm appears with the legion,
// the legion must retreat to an adjacent area the Atreides choose (p26: free, no wormsign); if it
// can't, the sandworm attacks it (p31) and leaves the board.

import { AREAS } from './board';
import type { GameState, Legion } from './state';
import { unitCount } from './state';
import { legalMoveDestinations } from './moveTargets';
import { harkonnenNeighbors } from './movement';
import { moveLegionUnits } from './applyAction';

export type WormsignResult = 'sand' | 'sandworm' | 'burrowing';

const harkonnenAt = (s: GameState, area: string): Legion | undefined =>
  s.legions.find((l) => l.faction === 'harkonnen' && l.area === area && unitCount(l) + l.leaders.length > 0);

/**
 * Flip the wormsign in `area`: the token goes back to the pool; a Sandworm result — or a
 * Burrowing Sandworm in Deep Desert — places a sandworm there. Returns whether a worm appeared.
 */
export function revealWormsign(
  s: GameState,
  area: string,
  result: WormsignResult,
): { state: GameState; worm: boolean } {
  const idx = s.wormsigns.findIndex((w) => w.area === area);
  if (idx < 0) return { state: s, worm: false };
  const worm = result === 'sandworm' || (result === 'burrowing' && !!AREAS[area]?.deep);
  const state: GameState = {
    ...s,
    wormsigns: s.wormsigns.filter((_, i) => i !== idx),
    decks: { ...s.decks, wormsignPool: s.decks.wormsignPool + 1 },
    sandworms: worm && !s.sandworms.some((w) => w.area === area) ? [...s.sandworms, { area }] : s.sandworms,
  };
  return { state, worm };
}

/** A Harkonnen legion sharing its area with a sandworm (it must retreat or be attacked). */
export function legionUnderWorm(s: GameState, area: string): Legion | undefined {
  return s.sandworms.some((w) => w.area === area) ? harkonnenAt(s, area) : undefined;
}

/** Adjacent areas the legion may retreat to: free for it, room to stack, and no wormsign (p26). */
export function wormRetreatOptions(s: GameState, area: string): string[] {
  const legion = harkonnenAt(s, area);
  if (!legion) return [];
  const legal = legalMoveDestinations(s, legion);
  const wormsigns = new Set(s.wormsigns.map((w) => w.area));
  return harkonnenNeighbors(area).filter((a) => legal.has(a) && !wormsigns.has(a));
}

/**
 * Retreat the whole legion out of the worm's area to `to`. The sandworm stays; a harvester left
 * behind with it is devoured.
 */
export function retreatFromWorm(s: GameState, area: string, to: string): GameState {
  const legion = harkonnenAt(s, area);
  if (!legion || !wormRetreatOptions(s, area).includes(to)) return s;
  const moved = moveLegionUnits(s, 'harkonnen', area, to, {
    units: { ...legion.units },
    deploymentTokens: legion.deploymentTokens,
    leaderIndices: legion.leaders.map((_, i) => i),
  });
  return {
    ...moved,
    vehicles: moved.vehicles.filter((v) => !(v.type === 'harvester' && v.location === area)),
  };
}

/** The legion can't retreat: the sandworm attacks it and is removed from the board (p20, p31). */
export function wormAttacksLegion(s: GameState, area: string): GameState {
  const idx = s.sandworms.findIndex((w) => w.area === area);
  if (idx < 0) return s;
  return { ...s, sandworms: s.sandworms.filter((_, i) => i !== idx) };
}
