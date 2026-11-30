// Named-leader special-action (red action) resolution.
//
// Each named leader occupies an action-die slot and has a special ability printed on its card
// (captured in leaders.ts `special`). This turns that ability into ordered play STEPS, reusing
// the shared effect-step machinery: deterministic steps (deck draws) auto-apply; moves, attacks,
// deployments and on-board replacements are player-resolved directives.

import type { GameState } from './state';
import { leaderByName, NAMED_LEADERS } from './leaders';
import {
  type EffectStep,
  type EffectResolution,
  drawAndPlay,
  manual,
  placeUnits,
  replaceUnits,
  applyEffectSteps,
} from './effectSteps';
import { chooseEliteSwaps, chooseRegularSwaps, chooseSettlementForUnits } from './cardChoices';
import { moveStep, moveOrAttackStep, deployLeaderStep, legionAreaOf } from './cardEffects';
import { areaLabel } from './describeArea';

type Builder = (s: GameState) => EffectStep[];

/** Steps for "replace N <from> on the board with <to>", chosen by the AI. */
function swapSteps(
  picks: { area: string; count: number }[],
  from: 'regular' | 'elite',
  to: 'elite' | 'special_elite',
  fallback: string,
): EffectStep[] {
  return picks.length > 0 ? picks.map((p) => replaceUnits(p.area, from, to, p.count)) : [manual(fallback)];
}

// Harkonnen specials resolved for the bot: the AI makes every choice (which legion moves,
// which units upgrade, where the drop lands) by the same criteria its dice follow.
const LEADER_STEPS: Record<string, Builder> = {
  'Feyd-Rautha': (s) => {
    const area = legionAreaOf(s, 'Feyd-Rautha');
    return [
      area
        ? moveOrAttackStep(s, `Move and attack with Feyd-Rautha's legion in ${areaLabel(area)} — no useful action; it holds.`, (l) => l.area === area)
        : manual('Feyd-Rautha is not on the board — no effect.'),
    ];
  },
  // Solo override (p42): "Draw 3 House Harkonnen Planning cards and play them immediately."
  'Thufir Hawat': () => [drawAndPlay('house_harkonnen', 3)],
  'Beast Rabban': (s) => {
    const area = legionAreaOf(s, 'Beast Rabban');
    if (!area) return [manual('Beast Rabban is not on the board — no effect.')];
    return [
      moveStep(s, `Rabban's legion in ${areaLabel(area)} has no useful move — it holds.`, (l) => l.area === area),
      manual("Then move Rabban's legion once more, to an adjacent Area toward the target sietch (one more step on the same path)."),
    ];
  },
  'Baron Harkonnen': (s) =>
    swapSteps(chooseRegularSwaps(s, 3), 'regular', 'elite', 'No Regular Units on the board (or no Elites in the reserve) — no effect.'),
  // Solo override (p42): "Draw 3 Corrino Ally Planning cards and play them immediately."
  'Gaius Helen Mohiam': () => [drawAndPlay('corrino_ally', 3)],
  'Captain Aramsham': (s) => {
    const area = chooseSettlementForUnits(s, 3);
    if (!area) return [manual('Deploy 2 Regular Units, 1 Sardaukar Unit, and 1 Leader in a Settlement — no Settlement has room.')];
    const steps: EffectStep[] = [placeUnits({ regular: 2, special_elite: 1 }, area, "(Mahdi's pick)")];
    steps.push(deployLeaderStep(applyEffectSteps(s, steps), area, 'No Leader left in the reserve — skip the leader placement.'));
    return steps;
  },
  'Emperor Shaddam IV': (s) =>
    swapSteps(chooseEliteSwaps(s, 3), 'elite', 'special_elite', 'No Elite Units on the board (or no Sardaukar in the reserve) — no effect.'),
};

/**
 * Resolve a named leader's special action into ordered play steps. Returns null if the name
 * isn't a known named leader. Leaders without a structured encoding fall back to a single
 * manual step carrying the printed special text.
 */
export function resolveLeaderSpecial(name: string, s: GameState): EffectResolution | null {
  const def = leaderByName(name);
  if (!def) return null;
  const build = LEADER_STEPS[name];
  const steps = build ? build(s) : [manual(def.special)];
  return { id: name, name, steps };
}

/** Whether a named leader has a structured (non-fallback) special-action encoding. */
export function hasLeaderEncoding(name: string): boolean {
  return name in LEADER_STEPS;
}

/** All named-leader names (for UI listing). */
export const NAMED_LEADER_NAMES: readonly string[] = NAMED_LEADERS.map((l) => l.name);
