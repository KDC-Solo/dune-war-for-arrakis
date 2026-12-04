// The guide-bar flow: for any game state, the ONE next thing the player should do (PRD §6).
// M0 ships the round skeleton; M2+ deepen the action_resolution branch (die → directive → apply).

import type { GameState } from '../engine/state';
import { availability } from '../engine/spiceMustFlow';
import { gameOutcome } from '../engine/victory';
import { unrevealedGarrisons } from '../engine/revealTokens';

export interface GuideStep {
  /** Short imperative headline shown in the guide bar. */
  now: string;
  /** Optional supporting line. */
  detail?: string;
  /** Primary action: 'begin-round' | 'next-phase' | 'next-round' | null (die faces render instead). */
  action: 'begin-round' | 'next-phase' | 'next-round' | null;
  actionLabel?: string;
  /** Render the 5 die faces (action phase). */
  showDice?: boolean;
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
    case 'start':
      return {
        now: `Begin round ${s.round}`,
        detail:
          s.round === 1 && unrevealedGarrisons(s).length > 0
            ? 'First flip the Harkonnen starting tokens faceup (p14): tap each settlement → Reveal tokens and enter the figures they show.'
            : 'Draws the harvesting sector, target sietch and 2 Harkonnen reinforcement cards, and places the vehicles. You draw your 2 planning cards and reveal 2 prescience cards.',
        action: 'begin-round',
        actionLabel: `Begin round ${s.round}`,
      };
    case 'vehicle_placement':
      return {
        now: 'Place the Harkonnen vehicles',
        detail: 'Draw your start-of-round cards, set the harvesters, carryalls and ornithopters on the table as shown, then continue.',
        action: 'next-phase',
        actionLabel: 'Vehicles placed →',
      };
    case 'action_resolution': {
      const avail = availability(s.spice.markers).diceAvailable;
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
