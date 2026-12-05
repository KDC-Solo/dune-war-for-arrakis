// The guide-bar flow: for any game state, the ONE next thing the player should do (PRD §6).
// M0 ships the round skeleton; M2+ deepen the action_resolution branch (die → directive → apply).

import type { GameState } from '../engine/state';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { gameOutcome } from '../engine/victory';
import { unrevealedGarrisons } from '../engine/revealTokens';

export interface GuideStep {
  /** Short imperative headline shown in the guide bar. */
  now: string;
  /** Optional supporting line. */
  detail?: string;
  /** Primary action: 'begin-round' | 'game-setup' | 'next-phase' | 'next-round' | null (die faces render instead). */
  action: 'begin-round' | 'game-setup' | 'next-phase' | 'next-round' | null;
  actionLabel?: string;
  /** Render the 5 die faces (action phase). */
  showDice?: boolean;
}

/** Setup still owed before round 1 can begin (p14–15): the Secret Objective and the flipped
 *  Harkonnen starting tokens. Both are mandatory — the bot plans with the real garrisons and the
 *  app needs the targets to announce an Atreides win. */
export function setupPending(s: GameState): { objective: boolean; garrisons: string[] } | null {
  if (s.round !== 1 || s.phase !== 'start') return null;
  const objective = !s.atreidesObjective;
  const garrisons = unrevealedGarrisons(s);
  return objective || garrisons.length > 0 ? { objective, garrisons } : null;
}

export function guideFor(s: GameState): GuideStep {
  const outcome = gameOutcome(s);
  if (outcome.winner) {
    return {
      now: outcome.winner === 'atreides' ? 'The Sleeper has awakened.' : 'The Baron rules Arrakis.',
      detail: outcome.reason,
      action: null,
    };
  }
  switch (s.phase) {
    case 'start': {
      const pending = setupPending(s);
      if (pending) {
        const owed = [
          pending.objective && 'your Secret Objective',
          pending.garrisons.length > 0 && `the Harkonnen starting units (${pending.garrisons.length} settlement${pending.garrisons.length === 1 ? '' : 's'})`,
        ].filter(Boolean);
        return {
          now: 'Finish the game setup',
          detail: `Before round 1, enter ${owed.join(' and ')}.`,
          action: 'game-setup',
          actionLabel: 'Game setup →',
        };
      }
      return {
        now: `Begin round ${s.round}`,
        detail:
          'Draws the harvesting sector, target sietch and 2 Harkonnen reinforcement cards, and places the vehicles. You draw your 2 planning cards and reveal 2 prescience cards.',
        action: 'begin-round',
        actionLabel: `Begin round ${s.round}`,
      };
    }
    case 'vehicle_placement':
      return {
        now: 'Place the Harkonnen vehicles',
        detail: 'Draw your start-of-round cards, set the harvesters, carryalls and ornithopters on the table as shown, then continue.',
        action: 'next-phase',
        actionLabel: 'Vehicles placed →',
      };
    case 'action_resolution': {
      const avail = harkonnenDiceAvailable(s);
      const used = s.harkonnenDiceUsed ?? 0;
      return {
        now: used >= avail ? 'All Harkonnen dice spent' : 'Roll the Harkonnen action die',
        detail:
          used >= avail
            ? `${used}/${avail} dice resolved this round. Record your own turns, then continue.`
            : `Tap the face you rolled — ${avail - used} of ${avail} left. You act first; track yours in the Atreides sheet.`,
        action: 'next-phase',
        actionLabel: 'Actions done →',
        showDice: true,
      };
    }
    case 'desert_hazards':
      return {
        now: 'Desert hazards',
        detail: 'Resolve wormsigns, then roll Coriolis storms for exposed Harkonnen legions.',
        action: 'next-phase',
        actionLabel: 'Hazards done →',
      };
    case 'spice_harvesting':
      return {
        now: 'The spice must flow',
        detail: 'Collect the harvest and feed the imperium markers.',
        action: 'next-phase',
        actionLabel: 'Continue to round end →',
      };
    case 'end':
      return {
        now: `Round ${s.round} complete`,
        detail: 'Supremacy advances by 1 as the next round begins.',
        action: 'next-round',
        actionLabel: `Start round ${s.round + 1} →`,
      };
    default:
      // A phase this version doesn't know (corrupt or future save) — offer a clean restart of
      // the round rather than crashing the whole app.
      return {
        now: `Round ${s.round}`,
        detail: 'This save is in a phase the app does not recognise — begin the round again.',
        action: 'begin-round',
        actionLabel: `Begin round ${s.round}`,
      };
  }
}
