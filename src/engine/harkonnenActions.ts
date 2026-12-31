// Harkonnen action resolver (Mahdi solo). Given the game state and a rolled action-die result,
// decide what the Harkonnen do, per the fan-summary p9 priority cascades. Pure & deterministic:
// returns a described decision the player executes on the physical board.
//
// This module covers the LEADERSHIP/STRATEGY cascade (attack a sietch → attack a legion → move)
// and its supporting state accessors. MENTAT/DEPLOYMENT/HOUSE and the full movement tie-breakers
// build on these primitives in later passes.

import { terrainOf } from "./boardChanges";
import type { GameState, Legion, UnitType, ActionResult } from "./state";
import { combatPower, fineCombatPower, outmatches } from "./combatPower";
import { unitCount } from "./state";
import {
  harkonnenAreAdjacent,
  harkonnenNeighbors,
  withinAttackReach,
  canTroopTransport,
  harkonnenDistance,
} from "./movement";
import { AREAS } from "./board";
import { stackingLimit } from "./imperiumBans";
import { applyHarkonnenAction } from "./applyAction";
import { ornithopterUsed } from "./vehiclePlacement";
import { isPreferred, noteTie, tie } from "./ties";

// ---------------------------------------------------------------------------
// State accessors
// ---------------------------------------------------------------------------

export function harkonnenLegions(s: GameState): Legion[] {
  return s.legions.filter((l) => l.faction === "harkonnen");
}

export function atreidesLegions(s: GameState): Legion[] {
  return s.legions.filter((l) => l.faction === "atreides");
}

export function legionAt(
  s: GameState,
  area: string,
  faction: Legion["faction"],
): Legion | undefined {
  return s.legions.find((l) => l.faction === faction && l.area === area);
}

/** Air-zone ids currently holding an ornithopter. */
export function ornithopterZones(s: GameState): string[] {
  return s.vehicles
    .filter((v) => v.type === "ornithopter")
    .map((v) => v.location);
}

/** Areas a legion cannot move *through* (enemy-occupied or sandworm). Harvesters/stations don't block. */
export function blockedForHarkonnen(s: GameState): (area: string) => boolean {
  const enemy = new Set(atreidesLegions(s).map((l) => l.area));
  const settlements = new Set<string>(); // Atreides settlements = sietches
  for (const si of s.sietches) if (!si.destroyed) settlements.add(si.area);
  const worms = new Set(s.sandworms.map((w) => w.area));
  return (area: string) =>
    enemy.has(area) || settlements.has(area) || worms.has(area);
}

/**
 * Whether the Harkonnen follow the solo rules to the letter (p38–41): Hard, and the fan-made
 * opponents above it. Easy and Normal move 1 legion per die, never fly to move, take one House
 * effect instead of both, and don't break Combat Power ties.
 */
export function byBook(s: GameState): boolean {
  return s.harkonnenLevel !== "normal" && s.harkonnenLevel !== "recruit";
}

/** "Must possess a Combat Power greater than" the defender (p39). */
function beats(s: GameState, a: Legion, d: Legion): boolean {
  return byBook(s) ? outmatches(a, d) : combatPower(a) > combatPower(d);
}

function leaderRank(l: Legion): number {
  return l.leaders.some((x) => x.kind === "named") ? 1 : 0;
}

/**
 * "The highest rank (even if the token has not been revealed)". The app doesn't know a facedown
 * rank, but the player may look (p37): when they name such a sietch it counts as rank 3, the highest.
 */
function sietchRank(s: GameState, area: string): number {
  const rank = s.sietches.find((x) => x.area === area)?.rank;
  if (rank) return rank;
  noteTie(area);
  return isPreferred(s, area) ? 3 : 0;
}

/** The Atreides legion defending a sietch area (empty legion if none present). */
function sietchDefender(s: GameState, area: string): Legion {
  return (
    legionAt(s, area, "atreides") ?? {
      faction: "atreides",
      area,
      units: { regular: 0, elite: 0, special_elite: 0 },
      deploymentTokens: 0,
      leaders: [],
    }
  );
}

// ---------------------------------------------------------------------------
// Decision output
// ---------------------------------------------------------------------------

export interface DeployPlacement {
  settlement: string;
  units: Record<UnitType, number>;
  /** Leader deployed here (named or 'Bashar'), if any. */
  leader: string | null;
}

/** One legion's move. `ornithopter`: it flies (troop transport), which removes the ornithopter. */
export interface MoveLeg {
  legion: string;
  path: string[];
  ornithopter?: boolean;
}
export type MoveAction = { kind: "move"; /** The die's other legion, moved after this one. */ also?: MoveLeg[] } & MoveLeg;

/** Every legion a move action moves, in order. */
export function moveLegs(a: MoveAction): MoveLeg[] {
  return [{ legion: a.legion, path: a.path, ...(a.ornithopter ? { ornithopter: true } : {}) }, ...(a.also ?? [])];
}
export const legFrom = (m: MoveLeg) => m.path[0];
export const legTo = (m: MoveLeg) => m.path[m.path.length - 1];

export type HarkonnenAction =
  | {
      kind: "attack_sietch";
      attacker: string;
      sietch: string;
      useOrnithopter: boolean;
    }
  | { kind: "attack_legion"; attacker: string; defender: string }
  | MoveAction
  | { kind: "deploy"; placements: DeployPlacement[] }
  | { kind: "mentat" } // draw 2 planning cards (alternating Harkonnen/Corrino) and play immediately
  | { kind: "house_replace"; legion: string; count: number } // replace `count` regulars with elites
  | { kind: "house_place_vehicles"; prefer?: string[] } // place 1 harvester + 1 ornithopter (per vehicle rules)
  | { kind: "house_both"; swaps: { area: string; count: number }[]; prefer?: string[] } // both House effects, top one first (p40)
  | { kind: "none"; reason: string };

// ---------------------------------------------------------------------------
// 1. Attack a sietch
// ---------------------------------------------------------------------------

interface SietchAttackOption {
  attacker: Legion;
  sietchArea: string;
  rank: number;
  cpDiff: number;
  useOrnithopter: boolean;
}

/**
 * Choose a sietch attack, or null if none is possible. A Harkonnen legion can attack a sietch it
 * can reach (adjacent, or distance-2 via one ornithopter "only if necessary") when its combat
 * power exceeds the defending Atreides legion's. Selection priority (fan p9):
 *   1. highest sietch rank · 2. greatest combat-power difference · 3. no ornithopter needed ·
 *   4. the round's target sietch.
 */
export function selectSietchAttack(
  s: GameState,
  requireLeader = false,
): HarkonnenAction | null {
  const attackers = harkonnenLegions(s).filter((l) =>
    requireLeader ? l.leaders.length > 0 : true,
  );
  const options: SietchAttackOption[] = [];

  for (const attacker of attackers) {
    const transport =
      canTroopTransport(AREAS[attacker.area].sector, ornithopterZones(s)) &&
      !(byBook(s) && ornithopterUsed(s));
    for (const si of s.sietches) {
      if (si.destroyed) continue;
      const adjacent = harkonnenAreAdjacent(attacker.area, si.area);
      const reachable =
        adjacent ||
        (transport && withinAttackReach(attacker.area, si.area, true));
      if (!reachable) continue;
      const defender = sietchDefender(s, si.area);
      const cpDiff = combatPower(attacker) - combatPower(defender);
      if (!beats(s, attacker, defender)) continue; // attacker must be strictly stronger
      options.push({
        attacker,
        sietchArea: si.area,
        rank: sietchRank(s, si.area),
        cpDiff,
        useOrnithopter: !adjacent,
      });
    }
  }
  if (options.length === 0) return null;

  options.sort((a, b) => {
    if (a.rank !== b.rank) return b.rank - a.rank; // 1. highest rank
    if (a.cpDiff !== b.cpDiff) return b.cpDiff - a.cpDiff; // 2. greatest CP diff
    if (a.useOrnithopter !== b.useOrnithopter) return a.useOrnithopter ? 1 : -1; // 3. no ornithopter
    const at = a.sietchArea === s.targetSietchId ? 0 : 1; // 4. target sietch
    const bt = b.sietchArea === s.targetSietchId ? 0 : 1;
    return at - bt || tie(s, a.sietchArea, b.sietchArea) || tie(s, a.attacker.area, b.attacker.area);
  });

  const best = options[0];
  return {
    kind: "attack_sietch",
    attacker: best.attacker.area,
    sietch: best.sietchArea,
    useOrnithopter: best.useOrnithopter,
  };
}

// ---------------------------------------------------------------------------
// 2. Attack a legion
// ---------------------------------------------------------------------------

/**
 * Choose an attack on an adjacent Atreides legion, or null. Ornithopters cannot attack legions
 * in solo, so only ground-adjacent targets count, and the attacker must be strictly stronger.
 * Target priority: 1. highest combat power · 2. contains a named leader.
 */
export function selectLegionAttack(
  s: GameState,
  requireLeader = false,
): HarkonnenAction | null {
  const attackers = harkonnenLegions(s).filter((l) =>
    requireLeader ? l.leaders.length > 0 : true,
  );
  const targets = atreidesLegions(s);

  // The rules rank the targets, not the attackers: any legion strong enough may do it (p37, p39).
  const best = targets
    .flatMap((target) =>
      attackers
        .filter((a) => harkonnenAreAdjacent(a.area, target.area) && beats(s, a, target))
        .map((attacker) => ({ target, attacker })),
    )
    .sort(
      (x, y) =>
        combatPower(y.target) - combatPower(x.target) ||
        leaderRank(y.target) - leaderRank(x.target) ||
        tie(s, x.target.area, y.target.area) ||
        tie(s, x.attacker.area, y.attacker.area),
    )[0];
  if (!best) return null;
  return { kind: "attack_legion", attacker: best.attacker.area, defender: best.target.area };
}

// ---------------------------------------------------------------------------
// 3. Move (basic policy: nearest legion advances toward the target sietch)
// ---------------------------------------------------------------------------

/**
 * The sietch the Harkonnen move toward this turn. Normally the round's target sietch, but if no
 * Harkonnen legion can beat its defender, a temporary target is chosen (a beatable live sietch
 * closest to the real target, then highest rank). Falls back to the round's target sietch if no
 * beatable alternative exists, so legions always advance. Null only if no target sietch is set.
 */
export function effectiveTarget(s: GameState): string | null {
  const t = s.targetSietchId;
  if (!t) return null;
  const legs = harkonnenLegions(s);
  const beatable = (area: string) =>
    legs.some((l) => combatPower(l) > combatPower(sietchDefender(s, area)));
  if (beatable(t)) return t;
  const cands = s.sietches
    .filter((si) => !si.destroyed && si.area !== t && beatable(si.area))
    .sort(
      (a, b) =>
        harkonnenDistance(a.area, t) - harkonnenDistance(b.area, t) ||
        sietchRank(s, b.area) - sietchRank(s, a.area) ||
        tie(s, a.area, b.area),
    );
  // If no beatable sietch exists yet, still advance toward the round's target sietch so that
  // legions are never stranded — they build up forces for a future attack.
  return cands.length > 0 ? cands[0].area : t;
}

/** Choose the next step from `from` toward `target` along a shortest path, by the 5 tie-breakers. */
function pickNextStep(
  s: GameState,
  from: string,
  target: string,
): string | null {
  const blocked = blockedForHarkonnen(s);
  const d = harkonnenDistance(from, target, {
    blocked,
    allowBlockedTarget: true,
  });
  if (!isFinite(d) || d <= 0) return null;
  const hByArea = new Map(harkonnenLegions(s).map((l) => [l.area, l] as const));
  const limit = stackingLimit(s.spice.activeBans);
  // A Harkonnen legion already at the stacking limit takes no more units (p13), so its area is
  // no step at all: moving there would move nothing.
  const full = (n: string) => {
    const here = hByArea.get(n);
    return !!here && unitCount(here) >= limit;
  };

  return bestLanding(s, harkonnenNeighbors(from).filter(
    (n) =>
      n !== target && // entering the target is an attack, not a move
      !blocked(n) &&
      !full(n) &&
      harkonnenDistance(n, target, { blocked, allowBlockedTarget: true }) ===
        d - 1,
  ));
}

/** The area to end a move in, among equally short routes, by the 5 tie-breakers (p41). */
function bestLanding(s: GameState, areas: string[]): string | null {
  if (areas.length === 0) return null;
  const cands = [...areas];
  const worms = new Set(s.wormsigns.map((w) => w.area));
  const hByArea = new Map(harkonnenLegions(s).map((l) => [l.area, l] as const));
  const limit = stackingLimit(s.spice.activeBans);

  // Tie-break key: 1. merge w/ a non-full Harkonnen legion · 2. closest to a sietch ·
  // 3. mountain · 4. plateau/minor_erg · 5. desert without wormsign.
  const key = (n: string): number[] => {
    const here = hByArea.get(n);
    const merge = here && unitCount(here) < limit ? 0 : 1;
    const sietchDist = distanceToNearestSietch(s, n).dist;
    const terr = terrainOf(n, s);
    const terrainRank =
      terr === "mountain"
        ? 0
        : terr === "plateau" || terr === "minor_erg"
          ? 1
          : 2;
    const wormPenalty = terr === "desert" && worms.has(n) ? 1 : 0;
    return [merge, sietchDist, terrainRank, wormPenalty];
  };
  cands.sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++)
      if (ka[i] !== kb[i]) return ka[i] - kb[i];
    return tie(s, a, b);
  });
  return cands[0];
}

/**
 * Harkonnen movement: move the legion nearest the (effective) target sietch one area along the
 * shortest impassable-ignoring path, choosing the step by the 5 tie-breakers. A legion adjacent to
 * the target is not moved unless it is also adjacent to another Harkonnen legion, in which case it
 * merges into the adjacent legion nearest the target. Returns null if no legion should move.
 * By the book, this is the first legion `selectBookMoves` moves.
 */
export function selectMove(s: GameState, opts: MoveOptions = {}): MoveAction | null {
  if (byBook(s)) return selectBookMoves(s, 1, opts);
  const may = (l: Legion) => (!opts.requireLeader || l.leaders.length > 0) && (!opts.pred || opts.pred(l));
  const target = effectiveTarget(s);
  if (!target) return null;
  const blocked = blockedForHarkonnen(s);
  const hAreas = new Set(harkonnenLegions(s).map((l) => l.area));

  const movable = harkonnenLegions(s).filter((l) => {
    if (l.area === target || unitCount(l) === 0 || !may(l)) return false;
    const d = harkonnenDistance(l.area, target, {
      blocked,
      allowBlockedTarget: true,
    });
    if (!isFinite(d) || d === 0) return false;
    if (harkonnenAreAdjacent(l.area, target)) {
      // adjacent to target: only move (to merge) if adjacent to another Harkonnen legion
      return harkonnenNeighbors(l.area).some((n) => hAreas.has(n));
    }
    return true;
  });
  if (movable.length === 0) return null;

  // Legions move one at a time, starting from the one closest to the target (highest Combat
  // Power first at the same distance, p40). A legion whose way on is full (the next area holds a
  // Harkonnen legion at the stacking limit) can't move, so the next legion in that order moves.
  const dist = (a: string) => harkonnenDistance(a, target, { blocked, allowBlockedTarget: true });
  const ordered = [...movable].sort(
    (a, b) => dist(a.area) - dist(b.area) || combatPower(b) - combatPower(a) || tie(s, a.area, b.area),
  );
  const limit = stackingLimit(s.spice.activeBans);
  for (const chosen of ordered) {
    // Merge case: a legion adjacent to the target moves into the adjacent Harkonnen legion
    // (nearest the target) that still has room, to combine forces.
    if (harkonnenAreAdjacent(chosen.area, target)) {
      const mergeInto = harkonnenNeighbors(chosen.area)
        .filter((n) => hAreas.has(n) && n !== target && unitCount(legionAt(s, n, "harkonnen")!) < limit)
        .sort((a, b) => dist(a) - dist(b) || tie(s, a, b));
      if (mergeInto.length === 0) continue;
      return { kind: "move", legion: chosen.area, path: [chosen.area, mergeInto[0]] };
    }
    const next = pickNextStep(s, chosen.area, target);
    if (next) return { kind: "move", legion: chosen.area, path: [chosen.area, next] };
  }
  return null;
}

export interface MoveOptions {
  /** Leadership moves only legions with 1+ Leaders (p39). */
  requireLeader?: boolean;
  /** Only these legions may move (cards and leader specials). */
  pred?: (l: Legion) => boolean;
  /** No troop transport (an effect that says "to an adjacent Area"). */
  onFoot?: boolean;
}

/**
 * The Harkonnen Movement Criteria to the letter (p40–41), for up to `n` different legions:
 *  - only legions with more Combat Power than the Target Sietch's defenders march; if none has, a
 *    temporary Target Sietch is used for the whole turn (closest to the real one, then highest rank);
 *  - one at a time, closest to the target first, then highest Combat Power, along the shortest path;
 *  - a legion flies (2 areas) when that brings it closer than walking: 1 ornithopter a turn;
 *  - legions next to the target only move to merge there into a stronger legion.
 */
export function selectBookMoves(s: GameState, n: number, opts: MoveOptions = {}): MoveAction | null {
  if (!s.targetSietchId) return null;
  const real = s.targetSietchId;
  const may = (l: Legion) =>
    unitCount(l) > 0 && (!opts.requireLeader || l.leaders.length > 0) && (!opts.pred || opts.pred(l));
  const strong = (l: Legion, sietch: string) => may(l) && outmatches(l, sietchDefender(s, sietch));
  const target = s.sietches
    .filter((si) => !si.destroyed && harkonnenLegions(s).some((l) => strong(l, si.area)))
    .map((si) => si.area)
    .sort(
      (a, b) =>
        harkonnenDistance(a, real) - harkonnenDistance(b, real) || sietchRank(s, b) - sietchRank(s, a) || tie(s, a, b),
    )[0];
  if (!target) return null;

  const legs: MoveLeg[] = [];
  const still = new Set<string>(); // areas whose figures already moved, or hold a fresh garrison
  let cur = s;
  while (legs.length < n) {
    const leg = nextBookMove(cur, target, (l) => strong(l, target) && !still.has(l.area), !!opts.onFoot);
    if (!leg) break;
    legs.push(leg);
    const held = (st: GameState, a: string) => (legionAt(st, a, "harkonnen") ? unitCount(legionAt(st, a, "harkonnen")!) : 0);
    const next = applyHarkonnenAction(cur, { kind: "move", ...leg }).state;
    still.add(legTo(leg));
    // Figures left behind may move as the second legion (p22); a garrison placed just now may not.
    if (held(next, legTo(leg)) - held(cur, legTo(leg)) === held(cur, legFrom(leg))) still.add(legFrom(leg));
    cur = next;
  }
  if (legs.length === 0) return null;
  return { kind: "move", ...legs[0], ...(legs.length > 1 ? { also: legs.slice(1) } : {}) };
}

function nextBookMove(s: GameState, target: string, may: (l: Legion) => boolean, onFoot: boolean): MoveLeg | null {
  const blocked = blockedForHarkonnen(s);
  const dist = (a: string) => harkonnenDistance(a, target, { blocked, allowBlockedTarget: true });
  const limit = stackingLimit(s.spice.activeBans);
  const at = (a: string) => legionAt(s, a, "harkonnen");
  const room = (a: string) => !at(a) || unitCount(at(a)!) < limit;
  const ordered = harkonnenLegions(s)
    .filter((l) => l.area !== target && may(l))
    .sort(
      (a, b) =>
        // Infinity - Infinity is NaN: two legions cut off by land tie on distance.
        (dist(a.area) === dist(b.area) ? 0 : dist(a.area) - dist(b.area)) ||
        combatPower(b) - combatPower(a) ||
        fineCombatPower(b) - fineCombatPower(a) ||
        tie(s, a.area, b.area),
    );
  for (const l of ordered) {
    const from = l.area;
    if (harkonnenAreAdjacent(from, target)) {
      const merged = harkonnenNeighbors(from)
        .filter((n) => at(n) && n !== target && harkonnenAreAdjacent(n, target) && room(n))
        .map((n) => ({ n, legion: legionAt(applyHarkonnenAction(s, { kind: "move", legion: from, path: [from, n] }).state, n, "harkonnen")! }))
        .filter((m) => outmatches(m.legion, l) && outmatches(m.legion, at(m.n)!))
        .sort((a, b) => (outmatches(a.legion, b.legion) ? -1 : outmatches(b.legion, a.legion) ? 1 : tie(s, a.n, b.n)));
      if (merged.length > 0) return { legion: from, path: [from, merged[0].n] };
      continue;
    }
    const step = pickNextStep(s, from, target);
    const walked = step ? dist(step) : dist(from);
    if (!onFoot && !ornithopterUsed(s) && canTroopTransport(AREAS[from].sector, ornithopterZones(s))) {
      // The flight jumps whatever is in between; only the landing area must be free (p23).
      const landings = [...new Set(harkonnenNeighbors(from).flatMap((m) => harkonnenNeighbors(m)))].filter(
        (a) => a !== from && a !== target && !blocked(a) && room(a) && dist(a) < walked,
      );
      const best = Math.min(...landings.map(dist));
      const land = bestLanding(s, landings.filter((a) => dist(a) === best));
      if (land) return { legion: from, path: [from, land], ornithopter: true };
    }
    if (step) return { legion: from, path: [from, step] };
  }
  return null;
}

// ---------------------------------------------------------------------------
// DEPLOYMENT action
// ---------------------------------------------------------------------------

/** A standard Harkonnen deployment places 3 units + 1 leader. */
export const DEPLOY_UNITS = 3;
/** Base max units per area (CHOAM ban reduces this to 5 — see imperiumBans.stackingLimit). */
export const STACKING_LIMIT = 6;

/** Named leaders that must be deployed before any other named leader. */
const PRIORITY_NAMED = ["Beast Rabban", "Feyd-Rautha"];

/** Pick the leader to deploy: priority named first, then any named, then a Bashar, else null. */
export function chooseDeployLeader(s: GameState): string | null {
  const named = s.harkonnenReserve.namedLeaders;
  for (const p of PRIORITY_NAMED) if (named.includes(p)) return p;
  if (named.length > 0) return [...named].sort((a, b) => tie(s, a, b))[0];
  if (s.harkonnenReserve.bashars > 0) return "Bashar";
  return null;
}

/**
 * Pick `count` units from the reserve, substituting a missing tier with the next-higher combat
 * power (regular→elite→special_elite); nothing is lower than regular. Mutates a working copy.
 */
function pickUnits(
  reserve: Record<UnitType, number>,
  count: number,
): Record<UnitType, number> {
  const out: Record<UnitType, number> = {
    regular: 0,
    elite: 0,
    special_elite: 0,
  };
  const order: UnitType[] = ["regular", "elite", "special_elite"];
  let need = count;
  for (const t of order) {
    if (need <= 0) break;
    const take = Math.min(need, reserve[t]);
    out[t] += take;
    reserve[t] -= take;
    need -= take;
  }
  return out;
}

/**
 * Resolve a DEPLOYMENT action: deploy 3 units + 1 leader into Harkonnen settlement(s), choosing
 * by priority — the settlement whose legion has the highest combat power, then the settlement
 * closest to the target sietch. Units overflow into the next settlement when the stacking limit
 * (6 units/area) is reached. Returns a `none` action if there is nothing to deploy.
 *
 * `settlementOrder` (M8 brains) overrides the priority: listed areas first, in that order;
 * unlisted live settlements follow under the standard Mahdi sort. Unit picking, leader choice,
 * capacity, and overflow are unchanged — only WHERE the drop lands differs.
 */
export function resolveDeployment(s: GameState, settlementOrder?: readonly string[]): HarkonnenAction {
  const reserve = { ...s.harkonnenReserve.units };
  const leader = chooseDeployLeader(s);
  const totalAvail = reserve.regular + reserve.elite + reserve.special_elite;
  if (totalAvail === 0 && !leader)
    return { kind: "none", reason: "nothing to deploy" };

  // Ordered settlements: highest-CP legion first, then closest to the target sietch.
  const rankIn = (area: string): number => {
    const i = settlementOrder?.indexOf(area) ?? -1;
    return i === -1 ? Infinity : i;
  };
  const settlements = s.settlements
    .filter((st) => !st.destroyed)
    .map((st) => {
      const leg = legionAt(s, st.area, "harkonnen");
      const dist = s.targetSietchId
        ? harkonnenDistance(st.area, s.targetSietchId)
        : Infinity;
      return {
        area: st.area,
        cp: leg ? combatPower(leg) : 0,
        dist,
        used: leg ? unitCount(leg) : 0,
      };
    })
    .sort(
      (a, b) =>
        rankIn(a.area) - rankIn(b.area) ||
        (b.cp !== a.cp ? b.cp - a.cp : a.dist === b.dist ? 0 : a.dist - b.dist) ||
        tie(s, a.area, b.area),
    );

  if (settlements.length === 0)
    return { kind: "none", reason: "no settlements to deploy into" };

  const placements: DeployPlacement[] = [];
  let toPlace = Math.min(DEPLOY_UNITS, totalAvail);
  let leaderPlaced = false;
  const limit = stackingLimit(s.spice.activeBans);

  for (const st of settlements) {
    if (toPlace <= 0 && (leaderPlaced || !leader)) break;
    const capacity = limit - st.used;
    if (capacity <= 0) continue;
    const units = pickUnits(reserve, Math.min(toPlace, capacity));
    const n = units.regular + units.elite + units.special_elite;
    const placeLeaderHere =
      !leaderPlaced && leader !== null && (n > 0 || placements.length === 0);
    if (n === 0 && !placeLeaderHere) continue;
    placements.push({
      settlement: st.area,
      units,
      leader: placeLeaderHere ? leader : null,
    });
    toPlace -= n;
    if (placeLeaderHere) leaderPlaced = true;
  }

  if (placements.length === 0)
    return { kind: "none", reason: "no capacity to deploy" };
  return { kind: "deploy", placements };
}

// ---------------------------------------------------------------------------
// LEADERSHIP / STRATEGY cascade
// ---------------------------------------------------------------------------

/**
 * Resolve a LEADERSHIP or STRATEGY result: attack a sietch, else attack a legion, else move.
 * LEADERSHIP only considers legions containing at least one leader.
 */
export function resolveLeadershipOrStrategy(
  s: GameState,
  result: "leadership" | "strategy",
): HarkonnenAction {
  const requireLeader = result === "leadership";
  return (
    selectSietchAttack(s, requireLeader) ??
    selectLegionAttack(s, requireLeader) ??
    (byBook(s) ? selectBookMoves(s, 2, { requireLeader }) : selectMove(s, { requireLeader })) ?? {
      kind: "none",
      reason: requireLeader
        ? "no legion with a Leader can attack or move closer to a sietch it could take"
        : "no legion can attack or move closer to a sietch it could take",
    }
  );
}

// ---------------------------------------------------------------------------
// MENTAT action
// ---------------------------------------------------------------------------

/** Resolve MENTAT: draw 2 planning cards (alternating Harkonnen/Corrino) and play them at once. */
export function resolveMentat(_s: GameState): HarkonnenAction {
  return { kind: "mentat" };
}

// ---------------------------------------------------------------------------
// HOUSE action
// ---------------------------------------------------------------------------

/** Distance from an area to the nearest live sietch (Infinity if none reachable). */
function distanceToNearestSietch(
  s: GameState,
  area: string,
): { dist: number; sietch: string | null } {
  let best = Infinity;
  let which: string | null = null;
  for (const si of s.sietches) {
    if (si.destroyed) continue;
    const d = harkonnenDistance(area, si.area);
    if (d < best) {
      best = d;
      which = si.area;
    }
  }
  return { dist: best, sietch: which };
}

/**
 * The order in which legions get placed or upgraded Units (House Action, p40; also for cards):
 * closest to a sietch, then the highest Combat Power relative to that sietch's defender, then
 * closest to the Target Sietch.
 */
export function houseOrder(s: GameState, legions: Legion[]): Legion[] {
  const far = (d: number) => (isFinite(d) ? d : 999);
  return legions
    .map((legion) => {
      const near = distanceToNearestSietch(s, legion.area);
      const defCp = near.sietch ? combatPower(sietchDefender(s, near.sietch)) : 0;
      const targetDist = s.targetSietchId ? harkonnenDistance(legion.area, s.targetSietchId) : Infinity;
      return { legion, key: [far(near.dist), defCp - combatPower(legion), far(targetDist)] };
    })
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2] || tie(s, a.legion.area, b.legion.area))
    .map((x) => x.legion);
}

/**
 * Resolve HOUSE: prefer "replace 2 regular units with 2 elite units", choosing the legion by
 * priority — closest to a sietch, then highest combat power relative to that sietch's defender,
 * then closest to the target sietch. If no replacement is possible, place vehicles instead
 * (1 harvester + 1 ornithopter, per the vehicle rules).
 * By the book: "Apply both effects … starting from the top one" (p40), and the 2 upgrades spill
 * over to the next legion in that order.
 */
export function resolveHouse(s: GameState): HarkonnenAction {
  const elitesAvail = s.harkonnenReserve.units.elite;
  // The vehicles' places are worked out when the action is applied: pass the player's choice on.
  const chosen = s.prefer?.length ? { prefer: s.prefer } : {};
  const candidates = harkonnenLegions(s).filter((l) => l.units.regular > 0);

  if (elitesAvail > 0 && candidates.length > 0) {
    const ranked = houseOrder(s, candidates);
    if (byBook(s)) {
      const swaps: { area: string; count: number }[] = [];
      let left = Math.min(2, elitesAvail);
      for (const legion of ranked) {
        const count = Math.min(left, legion.units.regular);
        if (count > 0) swaps.push({ area: legion.area, count });
        left -= count;
      }
      return { kind: "house_both", swaps, ...chosen };
    }
    const best = ranked[0];
    const count = Math.min(2, best.units.regular, elitesAvail);
    return { kind: "house_replace", legion: best.area, count };
  }
  return { kind: "house_place_vehicles", ...chosen };
}

// ---------------------------------------------------------------------------
// Top-level dispatch
// ---------------------------------------------------------------------------

/** Resolve a rolled Harkonnen action-die result into a concrete decision. */
export function resolveAction(
  s: GameState,
  result: ActionResult,
): HarkonnenAction {
  switch (result) {
    case "leadership":
    case "strategy":
      return resolveLeadershipOrStrategy(s, result);
    case "deployment":
      return resolveDeployment(s);
    case "mentat":
      return resolveMentat(s);
    case "house":
      return resolveHouse(s);
  }
}
