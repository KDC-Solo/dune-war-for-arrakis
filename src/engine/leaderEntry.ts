// Harkonnen named leaders entering and leaving play.
//
// Rules: a named leader that "enters play" joins the Harkonnen pool (available to deploy).
//  - Feyd-Rautha enters at Supremacy step 6 or via "Beloved Feyd-Rautha"; when he enters, Beast
//    Rabban is immediately removed from the game — card and figure (rulebook p32).
//  - Thufir Hawat enters at Supremacy step 1; Hawat's Scheming removes him from the game and
//    Gaius Helen Mohiam enters play (FAQ 3.1).
//  - Emperor Shaddam IV enters via "Rage Overcame Shaddam IV".
// A leader removed from the game never comes back. syncLeaderEntries() runs after every state
// change so supremacy-step entries happen on their own and the Feyd ⇒ no-Rabban rule always holds.

import type { GameState } from './state';
import { NAMED_LEADERS } from './leaders';

export const FEYD = 'Feyd-Rautha';
export const RABBAN = 'Beast Rabban';
export const THUFIR = 'Thufir Hawat';
export const GAIUS = 'Gaius Helen Mohiam';

/** Leaders that, once in play, push another leader out of the game. */
const REPLACES: Record<string, string> = { [FEYD]: RABBAN, [GAIUS]: THUFIR };

export type LeaderStatus = 'pool' | 'board' | 'tank' | 'removed' | 'out';

const onBoard = (s: GameState, name: string) =>
  s.legions.some((l) => l.faction === 'harkonnen' && l.leaders.some((ld) => ld.kind === 'named' && ld.name === name));

/** Where a Harkonnen named leader is: in the pool, on the board, in the tank, removed, or not yet in play. */
export function leaderStatus(s: GameState, name: string): LeaderStatus {
  const r = s.harkonnenReserve;
  if (r.removedLeaders?.includes(name)) return 'removed';
  if (onBoard(s, name)) return 'board';
  if (r.namedLeaders.includes(name)) return 'pool';
  if (r.regenerationTank?.includes(name)) return 'tank';
  return 'out';
}

export const inPlay = (s: GameState, name: string) => {
  const st = leaderStatus(s, name);
  return st === 'pool' || st === 'board' || st === 'tank';
};

/** Permanently remove a named leader from the game: pool, regeneration tank and board figure. */
export function removeFromGame(s: GameState, name: string): GameState {
  const r = s.harkonnenReserve;
  if (r.removedLeaders?.includes(name)) return s;
  return {
    ...s,
    legions: s.legions
      .map((l) =>
        l.faction === 'harkonnen'
          ? { ...l, leaders: l.leaders.filter((ld) => !(ld.kind === 'named' && ld.name === name)) }
          : l,
      )
      .filter(
        (l) =>
          l.leaders.length > 0 ||
          l.deploymentTokens > 0 ||
          l.units.regular + l.units.elite + l.units.special_elite > 0,
      ),
    harkonnenReserve: {
      ...r,
      namedLeaders: r.namedLeaders.filter((n) => n !== name),
      regenerationTank: (r.regenerationTank ?? []).filter((n) => n !== name),
      regenerationSlots: Object.fromEntries(Object.entries(r.regenerationSlots ?? {}).filter(([n]) => n !== name)),
      removedLeaders: [...(r.removedLeaders ?? []), name],
    },
  };
}

/**
 * A named leader enters play: it joins the Harkonnen pool (ready to deploy). No-op if it is
 * already in play or was removed from the game. Feyd-Rautha / Gaius push out Rabban / Thufir.
 */
export function enterPlay(s: GameState, name: string): GameState {
  if (leaderStatus(s, name) !== 'out') return s;
  let next: GameState = {
    ...s,
    harkonnenReserve: { ...s.harkonnenReserve, namedLeaders: [...s.harkonnenReserve.namedLeaders, name] },
  };
  const replaced = REPLACES[name];
  if (replaced) next = removeFromGame(next, replaced);
  return next;
}

/**
 * Keep leader entries consistent with the rules after any change:
 *  - supremacy-step leaders (Thufir at 1, Feyd at 6) enter once the marker reaches their step;
 *  - while Feyd-Rautha / Gaius are in play, Rabban / Thufir are out of the game (this also heals
 *    saves where the entering leader was added by hand).
 * A leader replaced by another (Thufir once Gaius is in) never re-enters from the track.
 */
export function syncLeaderEntries(s: GameState): GameState {
  let next = s;
  for (const [by, replaced] of Object.entries(REPLACES)) {
    if (inPlay(next, by) && leaderStatus(next, replaced) !== 'removed') next = removeFromGame(next, replaced);
  }
  for (const l of NAMED_LEADERS) {
    if (l.entry.kind !== 'supremacy_step') continue;
    if (next.tracks.supremacy >= l.entry.step) next = enterPlay(next, l.name);
  }
  return next;
}
