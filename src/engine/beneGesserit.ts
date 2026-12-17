// Atreides Bene Gesserit tokens (rulebook p33; setup step 16, p14; Supremacy track, p10).
//  - You start with 1; the other 4 form the reserve. Each time the Supremacy marker reaches a
//    step with the Bene Gesserit symbol (4 and 7) you take 1 from the reserve.
//  - At the start of the Action Resolution phase, after rolling, you may place 1 token (only 1)
//    on an empty dashboard slot of the result with the fewest of your dice. It is a temporary
//    action die for the round, for every rule about action dice (actions, playing a card, Desert
//    Power counts). Once used it is removed from play.
// The app can't see your dice faces, so it tracks the token as one extra die in this round's pool.
// If the round ends with a die still unused, the token wasn't used: it comes back to you.
// (The solo Harkonnen never hold tokens — they take a die instead, see victory.ts, p42.)

import type { ActionResult, GameState } from './state';
import { ATREIDES_ACTION_DICE } from './state';

/** Your action dice this round: the 4 dice, plus a Bene Gesserit token placed on the dashboard. */
export function atreidesDicePool(s: GameState): number {
  return ATREIDES_ACTION_DICE + (s.atreidesBgSlotted ? 1 : 0);
}

/** Tokens in your supply (not counting one already on the dashboard this round). */
export const atreidesBgHeld = (s: GameState): number => s.beneGesserit?.atreides ?? 0;

/** Whether you may place a token now: the start of the action phase, before anyone has acted. */
export function canPlaceBeneGesserit(s: GameState): boolean {
  return (
    s.phase === 'action_resolution' &&
    atreidesBgHeld(s) > 0 &&
    !s.atreidesBgSlotted &&
    (s.atreidesDiceUsed ?? 0) === 0 &&
    (s.harkonnenDiceUsed ?? 0) === 0 &&
    (s.actionTurn ?? 'atreides') === 'atreides'
  );
}

/** Place 1 token on your dashboard: one more action die this round. With your roll entered,
 *  `face` is the result it goes on (one of bgFaces, atreidesDice.ts). */
export function placeBeneGesserit(s: GameState, face?: ActionResult): GameState {
  if (!canPlaceBeneGesserit(s)) return s;
  const roll = s.atreidesRoll && face ? { ...s.atreidesRoll, [face]: (s.atreidesRoll[face] ?? 0) + 1 } : s.atreidesRoll;
  return { ...s, atreidesBgSlotted: true, atreidesRoll: roll, beneGesserit: { ...s.beneGesserit, atreides: atreidesBgHeld(s) - 1 } };
}

/** Take 1 token from the reserve (a Supremacy milestone); nothing if the reserve is empty. */
export function gainBeneGesserit(s: GameState): GameState {
  const reserve = s.beneGesserit?.reserve ?? 0;
  if (reserve <= 0) return s;
  return { ...s, beneGesserit: { atreides: atreidesBgHeld(s) + 1, reserve: reserve - 1 } };
}

/** Round end: a placed token that was never used (a die left over) comes back to you. */
export function returnUnusedBeneGesserit(s: GameState): GameState {
  if (!s.atreidesBgSlotted) return s;
  const unused = (s.atreidesDiceUsed ?? 0) < atreidesDicePool(s);
  return {
    ...s,
    atreidesBgSlotted: false,
    beneGesserit: unused ? { ...s.beneGesserit, atreides: atreidesBgHeld(s) + 1 } : s.beneGesserit,
  };
}
