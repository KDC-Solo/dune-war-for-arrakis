// The guide-bar flow: for any game state, the ONE next thing the player should do (PRD §6).
// M0 ships the round skeleton; M2+ deepen the action_resolution branch (die → directive → apply).

import type { GameState } from '../engine/state';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { gameOutcome } from '../engine/victory';
import { unrevealedGarrisons } from '../engine/revealTokens';
import { turnOwner, type TurnOwner } from '../engine/actionTurns';
import { atreidesDicePool } from '../engine/beneGesserit';

export interface GuideStep {
  /** Short imperative headline shown in the guide bar. */
  now: string;
  /** The open panel shows `now` as two lines when these are set: whose turn, then what to do. */
  kicker?: string;
  heading?: string;
  /** Optional supporting line. */
  detail?: string;
  /** Primary action: 'begin-round' | 'game-setup' | 'next-phase' | 'next-round' | null (die faces render instead). */
  action: 'begin-round' | 'game-setup' | 'next-phase' | 'next-round' | null;
  actionLabel?: string;
  /** Render the 5 die faces (the Harkonnen turn). */
  showDice?: boolean;
  /** Action phase: whose turn owns the interface. */
  turn?: TurnOwner;
  /** The phase-advance button is a side door, not the next step (styled quietly). */
  actionQuiet?: boolean;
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
          'Draws the harvesting sector, target sietch and 2 Harkonnen reinforcement cards, and places the vehicles. You draw your 2 Planning cards and reveal 2 Prescience cards.',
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
      const turn = turnOwner(s);
      if (turn === 'over') {
        return {
          now: 'Action phase over',
          detail: `The Harkonnen resolved their last die (${used}/${avail}) — the phase ends.`,
          action: 'next-phase',
          actionLabel: 'Actions done →',
          turn,
        };
      }
      if (turn === 'harkonnen') {
        return {
          now: 'Harkonnen turn · Roll one Action die',
          kicker: 'Harkonnen turn',
          heading: 'Roll one Action die',
          detail: `Roll 1 unused Harkonnen die and tap the face you rolled — ${avail - used} of ${avail} left.`,
          action: 'next-phase',
          actionLabel: 'Actions done →',
          actionQuiet: true,
          showDice: true,
          turn,
        };
      }
      const pool = atreidesDicePool(s);
      const left = Math.max(0, pool - (s.atreidesDiceUsed ?? 0));
      return {
        now: 'Your turn · Atreides',
        kicker: 'Your turn',
        heading: left > 0 ? 'Take one action' : 'Your dice are spent',
        detail:
          left > 0
            ? `Take 1 action — ${left} of ${pool} dice left${s.atreidesBgSlotted ? ' (Bene Gesserit included)' : ''}. The Harkonnen roll after you.`
            : 'Take Desert Power or pass to the Harkonnen.',
        action: 'next-phase',
        actionLabel: 'Actions done →',
        actionQuiet: true,
        turn,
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
