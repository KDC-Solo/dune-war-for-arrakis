// Named-leader special-action (red action) resolution.
//
// Each named leader occupies an action-die slot and has a special ability printed on its card
// (captured in leaders.ts `special`). This turns that ability into ordered play STEPS, reusing
// the shared effect-step machinery: deterministic steps (deck draws) auto-apply; moves, attacks,
// deployments and on-board replacements are player-resolved directives.

import type { ActionResult, GameState } from './state';
import { leaderByName, NAMED_LEADERS } from './leaders';
import { leaderStatus } from './leaderEntry';
import {
  type EffectStep,
  type EffectResolution,
  drawAndPlay,
  manual,
  placeUnits,
  replaceUnits,
  applyEffectSteps,
  flagReserveShortages,
} from './effectSteps';
import {
  chooseEliteSwaps,
  chooseRegularSwaps,
  chooseSettlementForUnits,
  recommendMove,
  recommendMoveOrAttack,
} from './cardChoices';
import { autoMove, moveThenAttackSteps, deployLeaderStep, legionAreaOf } from './cardEffects';
import { applyHarkonnenAction } from './applyAction';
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
    if (!area) return [manual('Feyd-Rautha is not on the board — no effect.')];
    return moveThenAttackSteps(
      s,
      `Move and attack with Feyd-Rautha's legion in ${areaLabel(area)} — no useful action; it holds.`,
      (l) => l.area === area,
    );
  },
  // Solo override (p42): "Draw 3 House Harkonnen Planning cards and play them immediately."
  'Thufir Hawat': () => [drawAndPlay('house_harkonnen', 3)],
  // "Move the Legion containing Beast Rabban, then move this Legion to an Adjacent Area." Rabban
  // must be part of each movement (FAQ 3.1); both moves follow the movement criteria.
  'Beast Rabban': (s) => {
    const area = legionAreaOf(s, 'Beast Rabban');
    if (!area) return [manual('Beast Rabban is not on the board — no effect.')];
    const mv = recommendMove(s, (l) => l.area === area);
    if (!mv) return [manual(`Rabban's legion in ${areaLabel(area)} has no useful move — it holds.`)];
    const after = applyHarkonnenAction(s, mv).state;
    const at = legionAreaOf(after, 'Beast Rabban');
    const next = at ? recommendMove(after, (l) => l.area === at, true) : null;
    return [
      autoMove(s, mv),
      at && next
        ? autoMove(after, { kind: 'move', legion: at, path: [at, next.path[1]] })
        : manual("Then move Rabban's legion to an adjacent area — no useful step from there; it holds."),
    ];
  },
  'Baron Harkonnen': (s) =>
    swapSteps(chooseRegularSwaps(s, 3), 'regular', 'elite', 'No Regular Units on the board (or no Elites in the reserve) — no effect.'),
  // Solo override (p42): "Draw 3 Corrino Ally Planning cards and play them immediately."
  'Gaius Helen Mohiam': () => [drawAndPlay('corrino_ally', 3)],
  'Captain Aramsham': (s) => {
    const area = chooseSettlementForUnits(s, 3);
    if (!area) return [manual('Deploy 2 Regular Units, 1 Sardaukar Unit, and 1 Leader in a settlement — no settlement has room.')];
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
  return { id: name, name, steps: flagReserveShortages(s, steps) };
}

/** Whether a named leader has a structured (non-fallback) special-action encoding. */
export function hasLeaderEncoding(name: string): boolean {
  return name in LEADER_STEPS;
}

/** All named-leader names (for UI listing). */
export const NAMED_LEADER_NAMES: readonly string[] = NAMED_LEADERS.map((l) => l.name);

// ---------------------------------------------------------------------------
// When the bot uses a special (solo p39: "always activate a Named Leader's Special Action
// instead of the regular ones, if possible. The Leader card is then spent, as usual.")
// ---------------------------------------------------------------------------

/** Leaders whose special is a solo "draw 3 and play them" (p42). */
export const CARD_DRAW_LEADERS: Record<string, 'house_harkonnen' | 'corrino_ally'> = {
  'Thufir Hawat': 'house_harkonnen',
  'Gaius Helen Mohiam': 'corrino_ally',
};

/**
 * The leader card is faceup on the dashboard: the leader is in play (in the pool or on the
 * board — the card sits on its Action box from the moment it enters play, p31), not in the
 * Regeneration Tank (p27), and its special hasn't been used yet this round (p19).
 */
export function leaderCardReady(s: GameState, name: string): boolean {
  const st = leaderStatus(s, name);
  if (st !== 'pool' && st !== 'board') return false;
  return !(s.harkonnenSpentLeaders ?? []).includes(name);
}

const reserveUnits = (s: GameState) => {
  const u = s.harkonnenReserve.units;
  return u.regular + u.elite + u.special_elite;
};

/** Whether the special would actually do something right now ("if possible"). */
export function leaderSpecialPossible(s: GameState, name: string): boolean {
  switch (name) {
    case 'Feyd-Rautha': {
      const area = legionAreaOf(s, name);
      return !!area && recommendMoveOrAttack(s, (l) => l.area === area) !== null;
    }
    case 'Beast Rabban': {
      const area = legionAreaOf(s, name);
      return !!area && recommendMove(s, (l) => l.area === area) !== null;
    }
    case 'Thufir Hawat':
    case 'Gaius Helen Mohiam':
      return true; // a deck that runs out is reshuffled from its discards (p42)
    case 'Baron Harkonnen':
      return chooseRegularSwaps(s, 3).length > 0;
    case 'Captain Aramsham':
      return reserveUnits(s) > 0 && chooseSettlementForUnits(s, 3) !== null;
    case 'Emperor Shaddam IV':
      return chooseEliteSwaps(s, 3).length > 0;
    default:
      return false;
  }
}

/** Why a leader on this die face can't use its special right now (null when it can, or when no
 *  leader sits on that face). Shown under the regular directive. */
export function leaderSpecialBlocked(s: GameState, face: ActionResult): string | null {
  for (const l of NAMED_LEADERS) {
    if (l.slot !== face) continue;
    const st = leaderStatus(s, l.name);
    if (st === 'removed' || st === 'out') continue;
    if (st === 'tank') return `${l.name} is in the Regeneration Tank — no special action.`;
    if ((s.harkonnenSpentLeaders ?? []).includes(l.name)) return `${l.name}'s card is already spent this round.`;
    if (!leaderSpecialPossible(s, l.name)) {
      const onBoard = st === 'board';
      return l.name === 'Feyd-Rautha' || l.name === 'Beast Rabban'
        ? onBoard
          ? `${l.name}'s legion has no useful move — the regular action instead.`
          : `${l.name} is not on the board — the regular action instead.`
        : `${l.name}'s special would do nothing right now — the regular action instead.`;
    }
  }
  return null;
}

/** The named leader whose special the bot uses on this die face, or null (regular action). */
export function leaderSpecialFor(s: GameState, face: ActionResult): string | null {
  for (const l of NAMED_LEADERS) {
    if (l.slot === face && leaderCardReady(s, l.name) && leaderSpecialPossible(s, l.name)) return l.name;
  }
  return null;
}

/** Flip a leader card facedown: its special is spent until the next round (p19). */
export function spendLeaderCard(s: GameState, name: string): GameState {
  const spent = s.harkonnenSpentLeaders ?? [];
  return spent.includes(name) ? s : { ...s, harkonnenSpentLeaders: [...spent, name] };
}
