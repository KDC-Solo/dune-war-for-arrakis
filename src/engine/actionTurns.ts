// Turn order in the Action Resolution phase. Players alternate 1 action each, starting with the
// Atreides (p17); in Mahdi solo the Harkonnen take their turn by rolling 1 unused die after each
// Atreides turn (p38). The phase ends once the Harkonnen have resolved their last die (p17).

import type { GameState } from './state';
import { harkonnenDiceAvailable } from './spiceMustFlow';

/** Whose turn it is now; 'over' once the Harkonnen have spent their last die. */
export type TurnOwner = 'atreides' | 'harkonnen' | 'over';

export function turnOwner(s: GameState): TurnOwner {
  const avail = harkonnenDiceAvailable(s);
  const used = s.harkonnenDiceUsed ?? 0;
  if (avail > 0 && used >= avail) return 'over';
  // No Harkonnen dice at all this round: only the Atreides can act.
  if (avail === 0) return 'atreides';
  return s.actionTurn ?? 'atreides';
}

/** The Atreides turn is done (an action recorded, or a pass): the Harkonnen roll next. */
export const endAtreidesTurn = (s: GameState): GameState => ({ ...s, actionTurn: 'harkonnen' });

/** The Harkonnen die is resolved: back to the Atreides. */
export const endHarkonnenTurn = (s: GameState): GameState => ({ ...s, actionTurn: 'atreides' });
