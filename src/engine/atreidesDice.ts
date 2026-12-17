// Your rolled Atreides action dice by result (rulebook p17–18), when you choose to enter them.
//  - At the start of the Action Resolution phase you roll 4 Action dice and place them on your
//    dashboard by result. The Atreides dashboard has 2 slots per result: a die over that must be
//    changed to another result, starting with those with the most free slots (p17).
//  - Each action spends a die showing its result; a House die counts as any result (p18).
//    Playing a Planning card spends any die (p17).
//  - A Bene Gesserit token goes on an empty slot of the result with the fewest dice (p33); it is
//    then an extra die of that result.
// Entering the roll is optional: without it the app only counts dice (atreidesDiceUsed). With it,
// `atreidesRoll` holds the UNUSED dice by result and atreidesDiceUsed stays in step with it.

import type { ActionResult, GameState } from './state';
import { atreidesDicePool } from './beneGesserit';

export type AtreidesRoll = Partial<Record<ActionResult, number>>;

/** Dashboard order. */
export const ATREIDES_FACES: readonly ActionResult[] = ['leadership', 'strategy', 'deployment', 'mentat', 'house'];
export const FACE_NAME: Record<ActionResult, string> = {
  leadership: 'Leadership',
  strategy: 'Strategy',
  deployment: 'Deployment',
  mentat: 'Mentat',
  house: 'House',
};
/** Slots per result on the Atreides dashboard (p17). */
export const ATREIDES_SLOTS_PER_RESULT = 2;

export const rollTracked = (s: GameState): boolean => !!s.atreidesRoll;
export const rollCount = (r: AtreidesRoll | undefined, f: ActionResult): number => Math.max(0, r?.[f] ?? 0);
export const rollTotal = (r: AtreidesRoll | undefined): number => ATREIDES_FACES.reduce((n, f) => n + rollCount(r, f), 0);

/** Why this roll can't be entered as it is, or null. `total` is how many dice it must hold. */
export function rollProblem(r: AtreidesRoll, total: number): string | null {
  const over = ATREIDES_FACES.find((f) => rollCount(r, f) > ATREIDES_SLOTS_PER_RESULT);
  if (over) return `Only ${ATREIDES_SLOTS_PER_RESULT} slots for ${FACE_NAME[over]} — change the extra die to another result (the ones with the most free slots first).`;
  const n = rollTotal(r);
  if (n !== total) return `Enter ${total} ${total === 1 ? 'die' : 'dice'} (${n} so far).`;
  return null;
}

/** Record the unused dice by result; dice used = the pool minus what's left. */
export function setAtreidesRoll(s: GameState, r: AtreidesRoll): GameState {
  const clean: AtreidesRoll = {};
  for (const f of ATREIDES_FACES) if (rollCount(r, f) > 0) clean[f] = rollCount(r, f);
  const used = Math.max(0, atreidesDicePool(s) - rollTotal(clean));
  return { ...s, atreidesRoll: clean, atreidesDiceUsed: used };
}

/** Stop tracking results (back to counting dice only). */
export const clearAtreidesRoll = (s: GameState): GameState => ({ ...s, atreidesRoll: undefined });

/** Which die pays for an action of result `need`: the matching die, else a House die. */
export function dieFor(s: GameState, need: ActionResult): ActionResult | null {
  const r = s.atreidesRoll;
  if (!r) return need;
  if (rollCount(r, need) > 0) return need;
  if (rollCount(r, 'house') > 0) return 'house';
  return null;
}

/** "No Strategy or House die left" — or null when a die can pay (always null when untracked). */
export function noDieFor(s: GameState, need: ActionResult): string | null {
  if (!s.atreidesRoll || dieFor(s, need)) return null;
  return need === 'house' ? 'No House die left' : `No ${FACE_NAME[need]} or House die left`;
}

/** Results you still hold, for "spend any die" choices. */
export const facesLeft = (s: GameState): ActionResult[] => ATREIDES_FACES.filter((f) => rollCount(s.atreidesRoll, f) > 0);

/** When a die is spent without saying which (a prescience card, "done on the table"): the most
 *  plentiful result, keeping House (the flexible one) for last. */
export function defaultSpend(r: AtreidesRoll): ActionResult | null {
  const order = ATREIDES_FACES.filter((f) => f !== 'house' && rollCount(r, f) > 0).sort((a, b) => rollCount(r, b) - rollCount(r, a));
  return order[0] ?? (rollCount(r, 'house') > 0 ? 'house' : null);
}

/** Take one die of result `face` out of the roll (no-op when untracked or none left). */
export function takeFromRoll(s: GameState, face?: ActionResult): GameState {
  const r = s.atreidesRoll;
  if (!r) return s;
  const f = face && rollCount(r, face) > 0 ? face : defaultSpend(r);
  if (!f) return s;
  return { ...s, atreidesRoll: { ...r, [f]: rollCount(r, f) - 1 } };
}

/** Bene Gesserit token: the results it may go on — those with the fewest dice that still have a
 *  free slot (p33; tie: you choose). Counts the dice as placed (all unused at this point). */
export function bgFaces(s: GameState): ActionResult[] {
  const r = s.atreidesRoll;
  if (!r) return [];
  const open = ATREIDES_FACES.filter((f) => rollCount(r, f) < ATREIDES_SLOTS_PER_RESULT);
  const min = Math.min(...open.map((f) => rollCount(r, f)));
  return open.filter((f) => rollCount(r, f) === min);
}

/** Short summary: "2 Strategy · 1 Mentat · 1 House". */
export function rollSummary(r: AtreidesRoll | undefined): string {
  const parts = ATREIDES_FACES.filter((f) => rollCount(r, f) > 0).map((f) => `${rollCount(r, f)} ${FACE_NAME[f]}`);
  return parts.length ? parts.join(' · ') : 'none';
}
