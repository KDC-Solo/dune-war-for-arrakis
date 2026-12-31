// Planning-card choices (Mahdi solo).
//
// Where a card says "of your choice", the solo criteria come first: placing, replacing, moving and
// attacking follow the matching Action, and any other effect happens "as close as possible" to the
// Target Sietch (p40). What they leave equal is the player's to choose, to the Harkonnen's
// disadvantage if they like ("If you can, you choose", p37): every sort here ends in `tie`.
// cardEffects.ts turns the picks into auto-applied steps or directives naming exact areas.

import { terrainOf } from "./boardChanges";
import type { GameState, Legion } from "./state";
import { unitCount } from "./state";
import { AREAS, AREA_IDS } from "./board";
import { harkonnenDistance, harkonnenNeighbors, harkonnenAreAdjacent } from "./movement";
import { combatPower } from "./combatPower";
import { stackingLimit } from "./imperiumBans";
import { areaLabel } from "./describeArea";
import { pickEqual, tie } from "./ties";
import {
  type HarkonnenAction,
  harkonnenLegions,
  atreidesLegions,
  legionAt,
  houseOrder,
  effectiveTarget,
  selectMove,
  byBook,
  type MoveAction,
  selectSietchAttack,
  selectLegionAttack,
} from "./harkonnenActions";

// ---------------------------------------------------------------------------
// Shared ranking primitives
// ---------------------------------------------------------------------------

/** Where the Harkonnen are heading: the effective target sietch, else the live sietch nearest a Harkonnen legion. */
export function marchTarget(s: GameState): string | null {
  const t = effectiveTarget(s);
  if (t) return t;
  const legs = harkonnenLegions(s);
  let best: string | null = null;
  let bestD = Infinity;
  for (const si of s.sietches) {
    if (si.destroyed) continue;
    for (const l of legs) {
      const d = harkonnenDistance(l.area, si.area);
      if (d < bestD) {
        bestD = d;
        best = si.area;
      }
    }
  }
  return best;
}

function distTo(area: string, target: string | null): number {
  if (!target) return 0;
  const d = harkonnenDistance(area, target);
  return isFinite(d) ? d : 999;
}

function cmpKeys(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/** The areas with the smallest keys, up to `n`; the player chooses among equal ones. */
function nearest(s: GameState, ids: string[], key: (id: string) => number, n = 1): string[] {
  const out: string[] = [];
  for (const k of [...new Set(ids.map(key))].sort((a, b) => a - b)) {
    if (out.length >= n) break;
    out.push(...pickEqual(s, ids.filter((id) => key(id) === k), n - out.length));
  }
  return out;
}

/** A state where only the Harkonnen legions matching `pred` may act (for restricted recommendations). */
function restrictHarkonnen(s: GameState, pred: (l: Legion) => boolean): GameState {
  return { ...s, legions: s.legions.filter((l) => l.faction !== "harkonnen" || pred(l)) };
}

/** True if the named Harkonnen leader is currently in a legion on the board. */
export function harkonnenLeaderOnBoard(s: GameState, name: string): boolean {
  return harkonnenLegions(s).some((l) =>
    l.leaders.some((ld) => ld.kind === "named" && ld.name === name && !ld.inRegenerationTank),
  );
}

// ---------------------------------------------------------------------------
// Placement choices
// ---------------------------------------------------------------------------

/**
 * "…a free Mountain Area of your choice" (Moving the Battle Group): a free area holds no legion,
 * live sietch, live settlement, or sandworm. Pick the one closest to the march target — a forward
 * staging post (mountains are storm-sheltered, so terrain carries no downside).
 */
export function chooseFreeMountainArea(s: GameState): string | null {
  const occupied = new Set(s.legions.map((l) => l.area));
  const liveSietches = new Set(s.sietches.filter((si) => !si.destroyed).map((si) => si.area));
  const liveSettlements = new Set(s.settlements.filter((st) => !st.destroyed).map((st) => st.area));
  const worms = new Set(s.sandworms.map((w) => w.area));
  const target = marchTarget(s);
  const free = AREA_IDS.filter(
    (id) =>
      terrainOf(id, s) === "mountain" &&
      !occupied.has(id) &&
      !liveSietches.has(id) &&
      !liveSettlements.has(id) &&
      !worms.has(id),
  );
  if (free.length === 0) return null;
  return nearest(s, free, (id) => distTo(id, target))[0];
}

/**
 * "…empty Desert Areas of your choice" (Harkonnen Patrols): empty = no legion or sandworm.
 * The ones closest to the march target (p40). Returns up to `n` distinct areas.
 */
export function chooseEmptyDesertAreas(s: GameState, n: number): string[] {
  const occupied = new Set(s.legions.map((l) => l.area));
  const worms = new Set(s.sandworms.map((w) => w.area));
  const target = marchTarget(s);
  const cands = AREA_IDS.filter(
    (id) => terrainOf(id, s) === "desert" && !occupied.has(id) && !worms.has(id),
  );
  return nearest(s, cands, (id) => distTo(id, target), n);
}

/**
 * "…any Settlement of your choice" (unit placement): live settlement with stacking room, ranked
 * like the DEPLOYMENT priority — room for the whole drop first, then highest-CP legion, then
 * closest to the march target.
 */
export function chooseSettlementForUnits(
  s: GameState,
  count: number,
  among?: string[],
): string | null {
  const limit = stackingLimit(s.spice.activeBans);
  const target = marchTarget(s);
  const options = s.settlements
    .filter((st) => !st.destroyed && (!among || among.includes(st.area)))
    .map((st) => {
      const leg = legionAt(s, st.area, "harkonnen");
      return {
        area: st.area,
        cp: leg ? combatPower(leg) : 0,
        room: limit - (leg ? unitCount(leg) : 0),
      };
    })
    .filter((o) => o.room > 0);
  if (options.length === 0) return null;
  options.sort(
    (a, b) =>
      (a.room >= count ? 0 : 1) - (b.room >= count ? 0 : 1) ||
      b.cp - a.cp ||
      distTo(a.area, target) - distTo(b.area, target) ||
      tie(s, a.area, b.area),
  );
  return options[0].area;
}

/**
 * "Discard N Wormsigns of your choice": the ones closest to the march target (p40), which is where
 * the Harkonnen are heading. Returns up to `n` areas (one entry per token, so an area can repeat).
 */
export function chooseWormsignDiscards(s: GameState, n: number): string[] {
  const target = marchTarget(s);
  return [...s.wormsigns]
    .sort((a, b) => distTo(a.area, target) - distTo(b.area, target) || tie(s, a.area, b.area))
    .slice(0, n)
    .map((w) => w.area)
    .sort();
}

/**
 * Which legion a card's Units and Leader join: placing Units follows the House Action (p40), so the
 * legion closest to a sietch, then the strongest relative to that sietch's defenders.
 */
export function chooseLegionForLeader(
  s: GameState,
  pred: (l: Legion) => boolean = () => true,
): string | null {
  return houseOrder(s, harkonnenLegions(s).filter(pred))[0]?.area ?? null;
}

// ---------------------------------------------------------------------------
// Move / attack recommendations
// ---------------------------------------------------------------------------

/** The standard move recommendation, optionally restricted to legions matching `pred`. */
export function recommendMove(
  s: GameState,
  pred?: (l: Legion) => boolean,
  onFoot = false,
): MoveAction | null {
  // By the book the other legions stay in view: they fill areas and are merged with.
  if (byBook(s)) return selectMove(s, { pred, onFoot });
  return selectMove(pred ? restrictHarkonnen(s, pred) : s);
}

/** The full LEADERSHIP-style cascade (attack sietch → attack legion → move), optionally restricted. */
export function recommendMoveOrAttack(
  s: GameState,
  pred?: (l: Legion) => boolean,
  opts: { attackOnly?: boolean } = {},
): HarkonnenAction | null {
  const st = pred ? restrictHarkonnen(s, pred) : s;
  return (
    selectSietchAttack(st) ??
    selectLegionAttack(st) ??
    (opts.attackOnly ? null : recommendMove(s, pred))
  );
}

/** Harkonnen legions currently showing a Sardaukar unit. */
export function sardaukarLegionAreas(s: GameState): string[] {
  return harkonnenLegions(s)
    .filter((l) => l.units.special_elite > 0)
    .map((l) => l.area);
}

/** "Replace N Units on the board" with better ones follows the House Action (p40), as far as the
 *  reserve goes. */
function chooseSwaps(s: GameState, n: number, from: "regular" | "elite", to: "elite" | "special_elite"): { area: string; count: number }[] {
  let left = Math.min(n, s.harkonnenReserve.units[to]);
  const out: { area: string; count: number }[] = [];
  for (const l of houseOrder(s, harkonnenLegions(s).filter((x) => x.units[from] > 0))) {
    if (left <= 0) break;
    const count = Math.min(left, l.units[from]);
    out.push({ area: l.area, count });
    left -= count;
  }
  return out;
}
/** Elite Units → Sardaukar. */
export const chooseEliteSwaps = (s: GameState, n: number) => chooseSwaps(s, n, "elite", "special_elite");
/** Regular Units → Elite Units. */
export const chooseRegularSwaps = (s: GameState, n: number) => chooseSwaps(s, n, "regular", "elite");

/**
 * Troop Carriers: teleport a settlement legion to a friendly legion nearer the front. Only pairs
 * where the destination is strictly closer to the march target than the source qualify (moving
 * troops backwards never helps); the destination must have stacking room.
 */
export function chooseTroopCarrierMove(
  s: GameState,
): { from: string; to: string } | null {
  const target = marchTarget(s);
  const limit = stackingLimit(s.spice.activeBans);
  const liveSettlements = new Set(
    s.settlements.filter((st) => !st.destroyed).map((st) => st.area),
  );
  const legs = harkonnenLegions(s);
  const sources = legs.filter((l) => liveSettlements.has(l.area) && unitCount(l) > 0);
  const dests = legs.filter((l) => unitCount(l) < limit);
  const best = sources
    .flatMap((src) => dests.filter((d) => d.area !== src.area && distTo(d.area, target) < distTo(src.area, target)).map((dst) => ({ src, dst })))
    .sort(
      (a, b) =>
        cmpKeys([distTo(a.dst.area, target), distTo(a.src.area, target), -combatPower(a.src)], [distTo(b.dst.area, target), distTo(b.src.area, target), -combatPower(b.src)]) ||
        tie(s, a.dst.area, b.dst.area) ||
        tie(s, a.src.area, b.src.area),
    )[0];
  return best ? { from: best.src.area, to: best.dst.area } : null;
}

/**
 * Hunter-Seeker: an enemy Named Leader sharing a sector with a Harkonnen legion, the one closest to
 * the march target (p40). Which leader of a legion is the player's choice.
 */
export function chooseHunterSeekerTarget(
  s: GameState,
): { leader: string; area: string } | null {
  const harkSectors = new Set(harkonnenLegions(s).map((l) => AREAS[l.area].sector));
  const target = marchTarget(s);
  return (
    atreidesLegions(s)
      .filter((l) => harkSectors.has(AREAS[l.area].sector))
      .flatMap((l) => l.leaders.filter((x) => x.kind === "named" && x.name && !x.inRegenerationTank).map((x) => ({ leader: x.name!, area: l.area })))
      .sort((a, b) => distTo(a.area, target) - distTo(b.area, target) || tie(s, a.leader, b.leader))[0] ?? null
  );
}

/**
 * Spies All Over Arrakis ("…in an Area of your choice"): a card effect that is no regular action
 * happens "as close as possible" to the Target Sietch (p40), so the nearest area that still hides
 * something: an unrevealed sietch or facedown Atreides tokens.
 */
export function chooseSpiesArea(s: GameState): string | null {
  const hidden = new Set(atreidesLegions(s).filter((l) => l.deploymentTokens > 0).map((l) => l.area));
  for (const si of s.sietches) if (!si.destroyed && !si.revealed) hidden.add(si.area);
  const target = s.targetSietchId ?? marchTarget(s);
  return nearest(s, [...hidden], (id) => distTo(id, target))[0] ?? null;
}

/**
 * Shigawire: move a Sardaukar legion so it ends adjacent to an enemy Named Leader, then tank that
 * leader. Returns the pick when some Sardaukar legion is within reach (distance ≤ 2 — one move
 * ends adjacent); `dest` is null when the legion is already adjacent and staying put suffices.
 */
export function chooseShigawire(s: GameState): {
  legion: string;
  dest: string | null;
  leader: string;
  leaderArea: string;
} | null {
  const sard = harkonnenLegions(s).filter((l) => l.units.special_elite > 0);
  const targets: { leader: string; area: string }[] = [];
  for (const l of atreidesLegions(s))
    for (const ld of l.leaders)
      if (ld.kind === "named" && ld.name && !ld.inRegenerationTank)
        targets.push({ leader: ld.name, area: l.area });
  const best = sard
    .flatMap((a) => targets.map((x) => ({ legion: a.area, leader: x.leader, leaderArea: x.area, d: harkonnenDistance(a.area, x.area) })))
    .filter((x) => isFinite(x.d))
    .sort((a, b) => a.d - b.d || tie(s, a.leader, b.leader) || tie(s, a.legion, b.legion))[0];
  if (!best || best.d > 2) return null;
  if (best.d <= 1) return { ...best, dest: null };
  const blockedAreas = new Set([
    ...atreidesLegions(s).map((l) => l.area),
    ...s.sietches.filter((si) => !si.destroyed).map((si) => si.area),
    ...s.sandworms.map((w) => w.area),
  ]);
  const steps = harkonnenNeighbors(best.legion).filter(
    (n) => !blockedAreas.has(n) && harkonnenAreAdjacent(n, best.leaderArea),
  );
  if (steps.length === 0) return null;
  return { ...best, dest: pickEqual(s, steps, 1)[0] };
}

// ---------------------------------------------------------------------------
// Directive text for recommendations
// ---------------------------------------------------------------------------

/** One-line imperative text for a recommended action (null for none/deploy/etc.). */
export function actionText(a: HarkonnenAction | null): string | null {
  if (!a) return null;
  switch (a.kind) {
    case "move":
      return `Move the legion in ${areaLabel(a.path[0])} to ${areaLabel(a.path[a.path.length - 1])}${a.ornithopter ? " by ornithopter (remove it)" : ""}`;
    case "attack_sietch":
      return `Attack the sietch in ${areaLabel(a.sietch)} with the legion in ${areaLabel(a.attacker)}${a.useOrnithopter ? " (troop transport via ornithopter)" : ""}`;
    case "attack_legion":
      return `Attack the Atreides legion in ${areaLabel(a.defender)} with the legion in ${areaLabel(a.attacker)}`;
    default:
      return null;
  }
}

/** Board areas involved in a recommended action (for map chips). */
export function actionAreas(a: HarkonnenAction | null): string[] {
  if (!a) return [];
  switch (a.kind) {
    case "move":
      return [a.path[0], a.path[a.path.length - 1]];
    case "attack_sietch":
      return [a.attacker, a.sietch];
    case "attack_legion":
      return [a.attacker, a.defender];
    default:
      return [];
  }
}
