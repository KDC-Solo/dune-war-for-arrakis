// Muad'Dib (reverse solo, playtest 0.2): the Atreides turn. "Start at 1 every turn. Do the first
// step that is possible." Page references are to the Muad'Dib playtest PDF unless they say rulebook.
//
// Each step looks for something legal and useful, pays for it and does it, or returns false and the
// next step is tried. Cards are in cards.ts; they reuse the helpers here with their own payment.

import { ADJACENCY, AREAS } from '../board';
import { terrainOf, atomicsAvailable, atomicsRefuges, detonateAtomics, type AtomicsArea } from '../boardChanges';
import { moveLegionUnits } from '../applyAction';
import { legalMoveDestinations } from '../moveTargets';
import { atreidesDeploySietches, desertPowerWormsignAreas, deployAtreides, moveSandworm, sandwormDestinations, spendAtreidesDie } from '../atreidesTurn';
import { leaderSpecialStatus, spendLeaderSpecial, aliaDiscardHarkonnenDie, WILD_MAKER } from '../atreidesLeaderSpecials';
import { claimPrescience, familiesFleeSietches, prescienceCard, prescienceRequirement, prescienceRow, prescienceClaimed, prescienceClaimsLeft, tahaddiLegions, PAUL, type PrescienceId } from '../prescienceCards';
import { dieFor, facesLeft, FACE_NAME } from '../atreidesDice';
import { endTurnTanks } from '../regenTank';
import { sandwormAttack, sandwormAttackTargets } from '../sandwormAttack';
import { sandwormPlaceAreas, standardSandworms, placeSandworm } from '../atreidesCardActions';
import { isDesertArea } from '../describeArea';
import { unitCount, type ActionResult, type GameState, type Legion } from '../state';
import {
  Table, at, diceOf, dist, harvesterIn, isNamed, legions, maxThreat, settlementAt, sietchAt, sietchRankSeen,
  sietchesAtRisk, stationAt, strength, threatensASietch, threatsTo, type Risk,
} from './table';
import { playFromHand } from './cards';
import { enterWormsign } from './round';

// --- Movement --------------------------------------------------------------------------------

export interface MoveOpt { from: string; to: string; blind: boolean; power: number; ride: boolean }
export interface MoveFilter { leader?: boolean; desert?: boolean; fedaykin?: boolean; named?: string; exclude?: readonly string[] }

/** Areas next to the chain of Wormsign/Sandworms a Legion in `from` can ride (rulebook p23). */
export function rideReach(s: GameState, from: string): Set<string> {
  const worm = new Set([...s.wormsigns, ...s.sandworms].map((w) => w.area));
  const enemy = (a: string) => !!at(s, 'harkonnen', a);
  const chain = new Set<string>();
  const q = [from];
  while (q.length) for (const n of ADJACENCY[q.shift()!] ?? []) if (worm.has(n) && !enemy(n) && !chain.has(n)) { chain.add(n); q.push(n); }
  const out = new Set<string>();
  for (const c of chain) for (const n of ADJACENCY[c] ?? []) if (n !== from) out.add(n);
  return out;
}

/** Every move the Garrisons rule allows: one Unit or token stays at a Sietch, which must not become at risk. */
export function moveOptions(t: Table, f: MoveFilter = {}): MoveOpt[] {
  const s = t.s;
  const out: MoveOpt[] = [];
  for (const l of legions(s, 'atreides')) {
    if (unitCount(l) === 0 || f.exclude?.includes(l.area)) continue;
    if (f.leader && l.leaders.length === 0) continue;
    if (f.fedaykin && l.units.special_elite === 0) continue;
    if (f.named && !isNamed(l, f.named)) continue;
    if (f.desert && !isDesertArea(l.area, s)) continue;
    let blind = false;
    let power = strength(l);
    if (sietchAt(s, l.area)) {
      const n = unitCount(l);
      if (n === 1) { if (l.deploymentTokens === 0) continue; blind = true; power = 1 + l.leaders.length; }
      const stays = l.deploymentTokens > 0 && !blind ? 2 : 1;
      if (!blind) power -= stays;
      const threat = maxThreat(s, l.area);
      const rank = sietchRankSeen(s, l.area);
      if (threat <= strength(l) + rank && threat > stays + rank) continue; // would put it at risk
    }
    const ride = rideReach(s, l.area);
    for (const to of legalMoveDestinations(s, l)) out.push({ from: l.area, to, blind, power, ride: ride.has(to) });
  }
  return out;
}

/** Carry out a move. False if a lone token turned out to be a single Unit (it stays, faceup). */
export function doMove(t: Table, m: MoveOpt, onLegal: () => void = () => {}): boolean {
  if (m.blind) t.revealTokens(m.from, 1);
  const l = at(t.s, 'atreides', m.from);
  if (!l) return false;
  const units = { ...l.units };
  let tokens = l.deploymentTokens;
  if (sietchAt(t.s, m.from)) {
    if (unitCount(l) < 2) return false;
    if (tokens > 0) tokens--;
    else if (units.regular > 0) units.regular--;
    else if (units.elite > 0) units.elite--;
    else units.special_elite--;
  }
  onLegal();
  const named = isNamed(l);
  const empty = isDesertArea(m.to, t.s) && !at(t.s, 'atreides', m.to) && !harvesterIn(t.s, m.to) && !stationAt(t.s, m.to) && !sietchAt(t.s, m.to);
  if (harvesterIn(t.s, m.to)) { t.turn.harvesters++; t.stats.harvesters++; }
  t.set(moveLegionUnits(t.s, 'atreides', m.from, m.to, { units, deploymentTokens: tokens, leaderIndices: l.leaders.map((_, i) => i) }));
  if (named && m.ride && empty) t.turn.namedRide = true;
  t.arrive(m.to);
  t.note(`move ${m.from} > ${m.to}`);
  return true;
}

type Score = (m: MoveOpt) => number | null;
export const bestMove = (opts: MoveOpt[], score: Score): MoveOpt | null => {
  let best: MoveOpt | null = null;
  let top = -Infinity;
  for (const m of opts) {
    const v = score(m);
    if (v === null) continue;
    const x = v * 100 + m.power;
    if (x > top) { top = x; best = m; }
  }
  return best;
};

/** Closer to `goal` than where it started, or beside it. */
const approach = (goal: string): Score => (m) => (dist(m.to, goal) < dist(m.from, goal) ? 50 - dist(m.to, goal) : null);
const captureScore = (t: Table): Score => (m) => {
  if (stationAt(t.s, m.to)) return 20;
  return harvesterIn(t.s, m.to) && !at(t.s, 'harkonnen', m.to) ? 10 : null;
};

/** The weakest defended or undefended Settlement: ties nearest a bot Legion, higher rank, Tactical card. */
export function weakestSettlement(t: Table): string | null {
  const near = (a: string) => Math.min(...legions(t.s, 'atreides').map((l) => dist(l.area, a)), 99);
  const sts = t.s.settlements.filter((x) => !x.destroyed);
  const def = (a: string, r: number) => strength(at(t.s, 'harkonnen', a)) + r;
  sts.sort((a, b) => def(a.area, a.rank) - def(b.area, b.rank) || near(a.area) - near(b.area) || b.rank - a.rank || dist(t.tactical, a.area) - dist(t.tactical, b.area));
  return sts[0]?.area ?? null;
}
export function pressTarget(t: Table): string | null {
  if (!t.pressTarget || !settlementAt(t.s, t.pressTarget)) t.pressTarget = weakestSettlement(t);
  return t.pressTarget;
}
/** Movement rule: the nearest Station, then the weakest Settlement. */
export const buildScore = (t: Table): Score => {
  const stations = t.s.testingStations.filter((x) => !x.revealed).map((x) => x.area);
  const weak = weakestSettlement(t);
  return (m) => {
    const cap = captureScore(t)(m);
    if (cap !== null) return 100 + cap;
    let best: number | null = null;
    for (const a of stations) if (dist(m.to, a) < dist(m.from, a)) best = Math.max(best ?? -99, 60 - dist(m.to, a));
    if (best !== null) return best;
    return weak && dist(m.to, weak) < dist(m.from, weak) ? 30 - dist(m.to, weak) : null;
  };
};
export const pressScore = (t: Table): Score | null => { const p = pressTarget(t); return p ? approach(p) : null; };

/** "Second move": reinforce a Sietch at risk, take a Station or Harvester, join the first force, approach a Settlement. */
function secondMove(t: Table, first: MoveOpt, leader: boolean, exclude: string[]) {
  const risks = sietchesAtRisk(t.s);
  const weak = weakestSettlement(t);
  for (let tries = 0; tries < 6; tries++) {
    const m = bestMove(moveOptions(t, { leader, exclude }), (x) => {
      const r = risks.find((k) => k.area === x.to);
      if (r && r.def + x.power >= r.threat) return 200;
      const c = captureScore(t)(x);
      if (c !== null) return 100 + c;
      if (x.to === first.to) return 80;
      return weak && dist(x.to, weak) < dist(x.from, weak) ? 30 - dist(x.to, weak) : null;
    });
    if (!m) return;
    if (doMove(t, m)) { exclude.push(m.from, m.to); return; }
    exclude.push(m.from);
  }
}

// --- Paying ----------------------------------------------------------------------------------

export const ANY_DIE: ActionResult[] = ['mentat', 'deployment', 'strategy', 'leadership', 'house'];
const spend = (t: Table, face: ActionResult) => { t.set(spendAtreidesDie(t.s, dieFor(t.s, face) ?? face)); t.spentDie = true; };
export const spendAny = (t: Table): boolean => {
  const f = ANY_DIE.find((x) => facesLeft(t.s).includes(x));
  if (!f) return false;
  spend(t, f);
  return true;
};
const has = (t: Table, face: ActionResult) => t.atLeft > 0 && facesLeft(t.s).includes(face);
const canPay = (t: Table, face: ActionResult) => t.atLeft > 0 && dieFor(t.s, face) !== null;
const ready = (t: Table, name: string) => leaderSpecialStatus(t.s, name).available;

/** The ways to pay for a move: matching dice first (Strategy, then Leadership), then House. */
function moveDice(t: Table): { face: ActionResult; leader: boolean }[] {
  const out: { face: ActionResult; leader: boolean }[] = [];
  if (has(t, 'strategy')) out.push({ face: 'strategy', leader: false });
  if (has(t, 'leadership')) out.push({ face: 'leadership', leader: true });
  if (has(t, 'house') && !has(t, 'strategy')) out.push({ face: 'strategy', leader: false });
  return out;
}

/** Spend a die to make the best-scoring move (and its second one). */
export function moveAction(t: Table, score: Score, f: MoveFilter = {}): boolean {
  for (const d of moveDice(t)) {
    const exclude = [...(f.exclude ?? [])];
    for (let tries = 0; tries < 8; tries++) {
      const m = bestMove(moveOptions(t, { ...f, leader: f.leader || d.leader, exclude }), score);
      if (!m) break;
      let moves = 2;
      let paulSpecial = false;
      const ok = doMove(t, m, () => {
        spend(t, d.face);
        if (d.face === 'strategy' && ready(t, 'Stilgar')) { moves = 3; t.set(spendLeaderSpecial(t.s, 'Stilgar')); }
        if (d.face === 'leadership' && ready(t, "Paul-Muad'Dib")) { moves = 1; paulSpecial = true; t.set(spendLeaderSpecial(t.s, "Paul-Muad'Dib")); }
      });
      if (!ok) { exclude.push(m.from); continue; }
      const used = [m.from, m.to];
      for (let i = 1; i < moves; i++) secondMove(t, m, d.leader, used);
      if (paulSpecial) desertPowerFree(t);
      return true;
    }
  }
  return false;
}
/** One free move (a card's). */
export function freeMove(t: Table, score: Score, f: MoveFilter = {}): boolean {
  const exclude = [...(f.exclude ?? [])];
  for (let tries = 0; tries < 8; tries++) {
    const m = bestMove(moveOptions(t, { ...f, exclude }), score);
    if (!m) return false;
    if (doMove(t, m)) return true;
    exclude.push(m.from);
  }
  return false;
}
export const usefulMove = (t: Table, f: MoveFilter = {}) => bestMove(moveOptions(t, f), buildScore(t));

// --- Attacks ---------------------------------------------------------------------------------

export interface AttackMode { surprise?: boolean; leader?: boolean; extraDie?: number; cap4?: boolean; bonus?: number; bonusDice?: number }
export interface AttackOpt { from: string; to: string; mode: AttackMode; edge: number }

/** Next to an enemy, or across a Sandride (rulebook p24). A Settlement needs a Unit to spare at a Sietch. */
function attackPairs(t: Table, leader?: boolean): { l: Legion; to: string }[] {
  const s = t.s;
  const out: { l: Legion; to: string }[] = [];
  for (const l of legions(s, 'atreides')) {
    if (unitCount(l) === 0 || (leader && l.leaders.length === 0)) continue;
    for (const to of new Set([...(ADJACENCY[l.area] ?? []), ...rideReach(s, l.area)])) {
      if (s.sandworms.some((w) => w.area === to)) continue;
      if (at(s, 'harkonnen', to) || settlementAt(s, to)) out.push({ l, to });
    }
  }
  return out;
}
/** Both attack tests (Strength, then Dice), with v0.2's two exceptions. */
export function passes(t: Table, l: Legion, to: string, m: AttackMode): boolean {
  const D = at(t.s, 'harkonnen', to);
  const st = settlementAt(t.s, to);
  if (!D) return !!st;
  const rank = st?.rank ?? 0;
  const mine = strength(l) + (m.bonus ?? 0);
  const theirs = strength(D) + rank;
  if (!(mine > theirs || (m.surprise && mine === theirs))) return false;
  if (st && winsWith(t, st.rank)) return true;
  const theirDice = m.cap4 ? Math.min(4, diceOf(D, rank)) : diceOf(D, rank);
  return diceOf(l, 0, (m.extraDie ?? 0) + (m.bonusDice ?? 0)) >= theirDice;
}
/** Destroying a Settlement of this rank would complete the objective. */
export const winsWith = (t: Table, rank: number) => t.gaps.every((g) => g <= rank);

type Want = 'exposed' | 'settlement' | 'threat';
const wants = (t: Table, to: string, w: Want) => {
  const st = settlementAt(t.s, to);
  const D = at(t.s, 'harkonnen', to);
  if (w === 'exposed') return !!st && (!D || winsWith(t, st.rank));
  if (w === 'settlement') return !!st && !!D;
  return !st && !!D && threatensASietch(t.s, D);
};
export function findAttack(t: Table, w: Want, mode: AttackMode): AttackOpt | null {
  let best: AttackOpt | null = null;
  let top = -Infinity;
  for (const { l, to } of attackPairs(t, mode.leader)) {
    if (!wants(t, to, w) || !passes(t, l, to, mode)) continue;
    // Scoring a Settlement means walking in, so a lone Unit at a Sietch is no use (Garrisons).
    if (settlementAt(t.s, to) && sietchAt(t.s, l.area) && unitCount(l) + l.deploymentTokens < 2) continue;
    const st = settlementAt(t.s, to);
    const edge = strength(l) - strength(at(t.s, 'harkonnen', to)) - (st?.rank ?? 0);
    const v = (st?.rank ?? 0) * 100 + edge;
    if (v > top) { top = v; best = { from: l.area, to, mode, edge }; }
  }
  return best;
}
export function doAttack(t: Table, a: AttackOpt) {
  t.note(`attack ${a.from} > ${a.to}`);
  t.say(a.mode.surprise ? 'The bot makes a surprise attack.' : 'The bot attacks.', [a.from, a.to]);
  t.battle('atreides', a.from, a.to, { surprise: a.mode.surprise, extraDie: a.mode.extraDie, cap4: a.mode.cap4 });
}
function attackAction(t: Table, w: Want): boolean {
  // Leadership buys a Surprise Attack, so it goes first; House stands in for it last.
  const modes: { face: ActionResult; mode: AttackMode; ok: boolean }[] = [
    { face: 'leadership', mode: { surprise: true, leader: true }, ok: has(t, 'leadership') },
    { face: 'strategy', mode: {}, ok: has(t, 'strategy') },
    { face: 'leadership', mode: { surprise: true, leader: true }, ok: has(t, 'house') },
    { face: 'strategy', mode: {}, ok: has(t, 'house') },
  ];
  for (const m of modes) {
    if (!m.ok) continue;
    const a = findAttack(t, w, m.mode);
    if (!a) continue;
    spend(t, m.face);
    doAttack(t, a);
    return true;
  }
  return false;
}

// --- Deployment ------------------------------------------------------------------------------

export const canDeploy = (t: Table, area: string) => t.supply > 0 && atreidesDeploySietches(t.s).includes(area);
const naibsLeft = (t: Table) => 12 - t.s.legions.reduce((n, l) => n + (l.faction === 'atreides' ? l.leaders.filter((x) => x.kind === 'generic').length : 0), 0);
/** One blind token and one Leader (a named one if waiting). */
export function placeDeployment(t: Table, area: string, leader?: string | null) {
  t.say('The bot deploys: draw a Deployment token and place it facedown.', [area]);
  const who = leader !== undefined ? leader : (t.leadersWaiting()[0] ?? (naibsLeft(t) > 0 ? 'naib' : null));
  t.supply--;
  t.set(deployAtreides(t.s, area, who));
  t.note(`deploy at ${area} (${who ?? 'no leader'})`);
}
function deployAction(t: Table, area: string, leader?: string): boolean {
  if (!canDeploy(t, area) || !canPay(t, 'deployment')) return false;
  spend(t, 'deployment');
  if (ready(t, 'Chani')) t.set(spendLeaderSpecial(t.s, 'Chani'));
  placeDeployment(t, area, leader);
  return true;
}
/** The open Sietch nearest the given places. */
export function sietchNearest(t: Table, goals: readonly string[], ok: (a: string) => boolean = (a) => canDeploy(t, a)): string | null {
  const open = t.s.sietches.filter((x) => !x.destroyed && ok(x.area)).map((x) => x.area);
  const d = (a: string) => Math.min(...goals.map((g) => dist(a, g)), 99);
  return open.sort((a, b) => d(a) - d(b) || a.localeCompare(b))[0] ?? null;
}

// --- Desert Power ----------------------------------------------------------------------------

/** A Sandworm strike, in the p4 order. `only`: just that Legion (defense). */
export function wormStrike(t: Table, only?: string): boolean {
  const s = t.s;
  let best: { from: string; to: string; wild: boolean } | null = null;
  let top = 0;
  for (const w of s.sandworms) {
    for (const x of sandwormAttackTargets(s, w.area)) {
      if (only && x.area !== only) continue;
      const D = at(s, 'harkonnen', x.area);
      const deep = !!AREAS[x.area]?.deep;
      const v = (D ? (threatensASietch(s, D) ? 4000 + strength(D) * 10 : 1000 + strength(D) * 10 + (deep ? 5 : 0)) : deep ? 3000 : 2000) + (w.wild ? 1 : 0);
      if (v > top) { top = v; best = { from: w.area, to: x.area, wild: !!w.wild }; }
    }
  }
  if (!best) return false;
  t.say(`${best.wild ? 'The Wild Maker' : 'A sandworm'} attacks.`, [best.from, best.to]);
  const lone = !at(s, 'harkonnen', best.to);
  const r = lone ? t.sureStrike(best.wild ? 6 : 4) : t.rollCombat(best.wild ? 6 : 4, best.wild ? 'Wild Maker attack' : 'Sandworm attack', best.to);
  t.note(`worm ${best.from} > ${best.to}`);
  t.stats.wormAttacks++;
  t.set(sandwormAttack(s, best.from, best.to, { swords: r.hits, specials: r.specials }).state);
  return true;
}

/** Wormsign (0, 1 or 2 new ones) that would let a Legion in `from` ride to beside `goal`; null if none does. */
function ridePlan(s: GameState, from: string, goal: string, place: Set<string>, max: number): string[] | null {
  const have = new Set([...s.wormsigns, ...s.sandworms].map((w) => w.area));
  const seen = new Map<string, number>();
  let layer: { a: string; add: string[] }[] = [{ a: from, add: [] }];
  for (let depth = 0; depth < 5 && layer.length > 0; depth++) {
    const next: typeof layer = [];
    for (const n of layer) {
      for (const b of ADJACENCY[n.a] ?? []) {
        if (b === goal && n.a !== from) return n.add;
        const cost = have.has(b) ? 0 : place.has(b) ? 1 : 9;
        const total = n.add.length + cost;
        if (total > max || at(s, 'harkonnen', b) || (seen.get(b) ?? 9) <= total) continue;
        seen.set(b, total);
        next.push({ a: b, add: cost ? [...n.add, b] : n.add });
      }
    }
    layer = next.sort((x, y) => x.add.length - y.add.length);
  }
  return null;
}
export function addWormsigns(t: Table, areas: string[]) {
  const put = areas.slice(0, Math.max(0, t.s.decks.wormsignPool));
  if (put.length === 0) return;
  t.set({ ...t.s, wormsigns: [...t.s.wormsigns, ...put.map((area) => ({ area }))], decks: { ...t.s.decks, wormsignPool: t.s.decks.wormsignPool - put.length } });
}
/** "Set up" (p4): Sandride routes, else walk worms into range, else Wormsign near threatened Sietches and Harvesters. */
export function desertSetup(t: Table, only?: (l: Legion) => boolean): boolean {
  const s = t.s;
  const place = new Set(desertPowerWormsignAreas(s));
  const movers = new Set(moveOptions(t).map((m) => m.from));
  for (const l of legions(s, 'atreides')) if (unitCount(l) > 1 && sietchAt(s, l.area)) movers.add(l.area);
  const from = legions(s, 'atreides').filter((l) => movers.has(l.area) && (!only || only(l)));
  const press = t.pressing ? pressTarget(t) : null;
  const groups = [
    press ? [press] : [],
    s.testingStations.filter((x) => !x.revealed).map((x) => x.area),
    s.settlements.filter((x) => !x.destroyed && !at(s, 'harkonnen', x.area)).map((x) => x.area),
    s.vehicles.filter((v) => v.type === 'harvester' && !at(s, 'harkonnen', v.location)).map((v) => v.location),
  ];
  for (const goals of groups) {
    const pairs = goals.flatMap((g) => from.map((l) => ({ g, l, d: dist(l.area, g) }))).filter((p) => p.d > 1 && p.d <= 5).sort((a, b) => a.d - b.d || strength(b.l) - strength(a.l));
    for (const p of pairs) {
      if (rideReach(s, p.l.area).has(p.g)) continue; // already open
      const plan = ridePlan(s, p.l.area, p.g, place, Math.min(2, s.decks.wormsignPool));
      if (plan && plan.length > 0) { addWormsigns(t, plan); t.note(`wormsign route ${p.l.area} > ${p.g}`); return true; }
    }
  }
  let moved = 0;
  for (const w of [...s.sandworms]) {
    if (moved === 2 || sandwormAttackTargets(t.s, w.area).length > 0) continue;
    const to = [...sandwormDestinations(t.s, w.area)].find((a) => sandwormAttackTargets(moveSandworm(t.s, w.area, a), a).length > 0);
    if (to) { t.set(moveSandworm(t.s, w.area, to)); moved++; }
  }
  if (moved > 0) return true;
  const near: string[] = [];
  for (const si of s.sietches) {
    if (si.destroyed) continue;
    const by = threatsTo(s, si.area)[0];
    if (by) near.push(...(ADJACENCY[si.area] ?? []).filter((a) => place.has(a)).sort((a, b) => dist(a, by.area) - dist(b, by.area)));
  }
  for (const v of s.vehicles) if (v.type === 'harvester') near.push(...(ADJACENCY[v.location] ?? []).filter((a) => place.has(a)));
  const put = [...new Set(near)].slice(0, 2);
  addWormsigns(t, put);
  return put.length > 0;
}
export const desertPowerFree = (t: Table) => wormStrike(t) || desertSetup(t);

/** The empty Desert Area from which a new worm would have the best target. */
export function bestWormSpot(t: Table, where: 'empty' | 'next-to-worm' | 'next-to-atreides', not: string[] = []): string | null {
  let best: string | null = null;
  let top = -1;
  for (const a of sandwormPlaceAreas(t.s, where)) {
    const sim: GameState = { ...t.s, sandworms: [{ area: a }] };
    const v = Math.max(0, ...sandwormAttackTargets(sim, a).filter((x) => !not.includes(x.area)).map((x) => {
      const D = at(t.s, 'harkonnen', x.area);
      return D ? (threatensASietch(t.s, D) ? 400 : 100) + strength(D) : AREAS[x.area]?.deep ? 300 : 200;
    }));
    if (v > top) { top = v; best = a; }
  }
  return best;
}

// --- Prescience ------------------------------------------------------------------------------

const eventMet = (t: Table, id: PrescienceId) =>
  (id === 'ya_hya_chouhada' && t.turn.settlementAttack) || (id === 'mudir_sandride' && t.turn.namedRide) ||
  (id === 'young_men_razzia' && t.turn.harvesters >= 2) || (id === 'bloody_swords' && t.turn.fieldHit);
/** Families Flee must leave a Unit or token at the Sietch (Garrisons). */
const fleeArea = (t: Table) => familiesFleeSietches(t.s).filter((a) => unitCount(at(t.s, 'atreides', a)!) > 1)[0];

const openCards = (t: Table) =>
  prescienceRow(t.s)
    .filter((id) => !prescienceClaimed(t.s).includes(id))
    .map((id) => prescienceCard(id)!)
    .filter((c) => t.useful(c.advance) > 0)
    .sort((a, b) => b.advance[t.bigGap] - a.advance[t.bigGap] || t.useful(b.advance) - t.useful(a.advance));

function claim(t: Table, id: PrescienceId) {
  t.say(`The bot claims the Prescience card ${prescienceCard(id)!.title}.`);
  const fear = t.s.prescienceFear === id;
  const paul = legions(t.s, 'atreides').find((l) => PAUL.some((n) => isNamed(l, n)));
  if (id === 'lisan_al_gaib' && paul) t.revealTokens(paul.area, 2);
  if (id === 'families_flee') t.tokenBag.splice(Math.floor(t.rng() * t.tokenBag.length), 1);
  const si = paul && sietchAt(t.s, paul.area);
  const actionTurn = t.s.actionTurn;
  const r = claimPrescience(t.s, id, {
    area: id === 'families_flee' ? fleeArea(t) : id === 'tahaddi_challenge' ? tahaddiLegions(t.s)[0] : undefined,
    rank: si ? t.rankOf(si.area) : undefined,
  });
  // The solo rule gives the Harkonnen a card for a voluntary reveal; in two-player nothing happens.
  let next: GameState = { ...r.state, actionTurn, decks: { ...r.state.decks, reinforcements: t.s.decks.reinforcements } };
  if (prescienceCard(id)!.kind === 'spend') {
    // An "any die" cost: Mentat, Deployment, Strategy, Leadership, then House.
    const paid = spendAtreidesDie(t.s, ANY_DIE.find((f) => facesLeft(t.s).includes(f)));
    next = { ...next, atreidesRoll: paid.atreidesRoll, atreidesDiceUsed: paid.atreidesDiceUsed };
  }
  if (fear) {
    const p = [...next.tracks.prescience] as [number, number, number];
    p[t.bigGap] += 2;
    next = { ...next, tracks: { ...next.tracks, prescience: p } };
  }
  t.set(next);
  t.stats.claims++;
  t.note(`claim ${id}`);
}
/** Free claims, taken as soon as they are legal. */
export function freeClaims(t: Table, phase: 'action' | 'end') {
  for (const c of openCards(t)) {
    if (prescienceClaimsLeft(t.s) === 0) return;
    if (c.phase !== phase || c.kind === 'spend') continue;
    const met = c.kind === 'event' ? eventMet(t, c.id) : c.kind === 'remove' ? !!fleeArea(t) : prescienceRequirement(t.s, c.id).state === 'met';
    if (met) claim(t, c.id);
  }
}

const progress = (s: GameState, id: PrescienceId) => {
  const r = prescienceRequirement(s, id);
  return r.state === 'met' ? 1000 : (r.areas?.length ?? 0);
};
/** The state after a move, as far as the bot can know it without flipping a blind token. */
function preview(s: GameState, m: MoveOpt): GameState {
  const l = at(s, 'atreides', m.from)!;
  const stay = sietchAt(s, m.from);
  const ghost: Legion = { ...l, area: m.to, deploymentTokens: 0, units: { regular: 1, elite: 0, special_elite: 0 } };
  const rest = stay ? [{ ...l, leaders: [], deploymentTokens: 1, units: { regular: 0, elite: 0, special_elite: 0 } }] : [];
  const there = at(s, 'atreides', m.to);
  return { ...s, legions: [...s.legions.filter((x) => x !== l && x !== there), ...rest, there ? { ...there, leaders: [...there.leaders, ...l.leaders] } : ghost] };
}

/** Step 2: pay for a claim, or take one action that by itself meets a visible card. */
export function securePrescience(t: Table): boolean {
  if (prescienceClaimsLeft(t.s) === 0) return false;
  const cards = openCards(t);
  if (t.atLeft > 0)
    for (const c of cards) if (c.kind === 'spend' && prescienceRequirement(t.s, c.id).state === 'met') {
      claim(t, c.id); // spends the die itself
      t.spentDie = true;
      return true;
    }
  for (const c of cards) {
    if (c.kind === 'event') {
      if (c.id === 'mudir_sandride') {
        const named = (m: MoveOpt) => m.ride && isNamed(at(t.s, 'atreides', m.from)!) && isDesertArea(m.to, t.s) && !at(t.s, 'atreides', m.to) && !harvesterIn(t.s, m.to) && !stationAt(t.s, m.to) && !sietchAt(t.s, m.to);
        if (moveAction(t, (m) => (named(m) ? 1 : null))) return true;
      }
      if (c.id === 'ya_hya_chouhada') {
        for (const face of ['leadership', 'strategy'] as const) {
          if (!canPay(t, face)) continue;
          const mode: AttackMode = face === 'leadership' ? { surprise: true, leader: true } : { leader: true };
          const a = findAttack(t, 'settlement', mode);
          if (a && isNamed(at(t.s, 'atreides', a.from)!)) { spend(t, face); doAttack(t, a); return true; }
        }
      }
      if (c.id === 'young_men_razzia') {
        const onto = (m: MoveOpt) => harvesterIn(t.s, m.to) && !at(t.s, 'harkonnen', m.to);
        const opts = moveOptions(t).filter(onto);
        if (opts.some((a) => opts.some((b) => b.from !== a.from && b.to !== a.to)) && moveAction(t, (m) => (onto(m) ? 1 : null))) return true;
      }
      continue;
    }
    if (c.kind === 'remove' || progress(t.s, c.id) >= 1000) continue;
    // Deploying a waiting Leader (Paul, Jessica) or a token.
    if (canPay(t, 'deployment')) {
      for (const who of t.leadersWaiting()) for (const area of atreidesDeploySietches(t.s)) {
        if (!canDeploy(t, area)) continue;
        if (progress(deployAtreides(t.s, area, who), c.id) >= 1000) return deployAction(t, area, who);
      }
      const paul = legions(t.s, 'atreides').find((l) => PAUL.some((n) => isNamed(l, n)));
      if (c.id === 'lisan_al_gaib' && paul && canDeploy(t, paul.area) && paul.deploymentTokens === 1) return deployAction(t, paul.area);
    }
    // One or two moves.
    const now = progress(t.s, c.id);
    for (const d of moveDice(t)) {
      const opts = moveOptions(t, { leader: d.leader }).filter((m) => !m.blind || m.power > 1);
      const one = opts.find((m) => progress(preview(t.s, m), c.id) >= 1000);
      if (one && moveAction(t, (m) => (m.from === one.from && m.to === one.to ? 1 : null))) return true;
      for (const a of opts) {
        const s1 = preview(t.s, a);
        if (progress(s1, c.id) <= now) continue;
        const b = opts.find((m) => m.from !== a.from && m.from !== a.to && m.to !== a.to && progress(preview(s1, m), c.id) >= 1000);
        if (!b) continue;
        let done = false;
        if (doMove(t, a, () => { spend(t, d.face); done = true; })) { doMove(t, b); return true; }
        if (done) return true;
        break; // the blind token was a lone Unit: look again next turn
      }
    }
  }
  return false;
}

// --- Step 3: save a Sietch --------------------------------------------------------------------

/** After `strike` strength is knocked off its strongest threat, does the Sietch match every threat? */
const heldAfter = (t: Table, r: Risk, cut: number, add = 0) =>
  threatsTo(t.s, r.area).every((l) => strength(l) - (l.area === r.by.area ? cut : 0) <= r.def + add);

export function saveSietch(t: Table): boolean {
  for (const r of sietchesAtRisk(t.s)) {
    if (t.desertPower) {
      const w = t.s.sandworms.find((x) => sandwormAttackTargets(t.s, x.area).some((y) => y.area === r.by.area));
      if (w && heldAfter(t, r, w.wild ? t.tuning.wildStrength : t.tuning.wormStrength)) { t.stats.defenses++; return wormStrike(t, r.by.area); }
    }
    if (t.coins.defense <= 0 || t.atLeft <= 0) continue;
    const done = () => { t.coins.defense--; t.stats.defenses++; return true; };
    if (heldAfter(t, r, 0, 3) && deployAction(t, r.area)) return done();
    if (moveAction(t, (m) => (m.to === r.area && heldAfter(t, r, 0, m.power) ? 1 : null))) return done();
    if (playFromHand(t, 3, r)) return done();
  }
  return false;
}

// --- The turn --------------------------------------------------------------------------------

const ATOMIC_ORDER: AtomicsArea[] = ['rimwall_west', 'hole_in_the_rock', 'splintered_rock'];
export function detonate(t: Table) {
  const site = ATOMIC_ORDER.find((a) => !at(t.s, 'atreides', a)) ?? 'rimwall_west';
  const here = at(t.s, 'harkonnen', site) ?? at(t.s, 'atreides', site);
  const outs = here ? atomicsRefuges(t.s, site) : [];
  const to = outs.sort((a, b) => Number(terrainOf(b, t.s) !== 'mountain') - Number(terrainOf(a, t.s) !== 'mountain'))[0] ?? null;
  t.set(detonateAtomics(t.s, site, to).state);
  if (to && here?.faction === 'harkonnen') enterWormsign(t, to);
  t.note(`atomics at ${site}`);
}

function press(t: Table): boolean {
  if (!t.pressing || t.coins.press <= 0 || t.atLeft <= 0) return false;
  const target = pressTarget(t);
  const score = pressScore(t);
  if (!target || !score) return false;
  const near = sietchNearest(t, [target]);
  if (moveAction(t, score) || (near !== null && deployAction(t, near)) || playFromHand(t, 6)) { t.coins.press--; return true; }
  return false;
}

/** Take Desert Power to set up. The Wild Maker's own special adds a worm where it has a target. */
function openRoute(t: Table): boolean {
  if (!t.desertPower) return false;
  if (ready(t, WILD_MAKER) && standardSandworms(t.s) < 4) {
    const a = bestWormSpot(t, 'empty');
    if (a) { t.set(spendLeaderSpecial(placeSandworm(t.s, a), WILD_MAKER)); return true; }
  }
  desertSetup(t);
  return true; // "If nothing is useful, take Desert Power with no effect."
}

function build(t: Table): boolean {
  if (t.atLeft <= 0) return false;
  if (moveAction(t, buildScore(t))) return true;
  const spot = sietchNearest(t, t.s.testingStations.filter((x) => !x.revealed).map((x) => x.area)) ?? null;
  if (spot && deployAction(t, spot)) return true;
  if (playFromHand(t, 8)) return true;
  if (canPay(t, 'mentat')) {
    spend(t, 'mentat');
    const j = ['Reverend Mother Jessica', 'Lady Jessica'].find((n) => ready(t, n));
    if (j) {
      t.set(spendLeaderSpecial(t.s, j));
      draw(t, j === 'Lady Jessica' ? 1 : 2);
      playFromHand(t, 'any', undefined, true);
    } else draw(t, 2);
    return true;
  }
  if (has(t, 'house') && ready(t, 'Alia') && t.desertPower) {
    spend(t, 'house');
    t.set(aliaDiscardHarkonnenDie(spendLeaderSpecial(t.s, 'Alia')));
    const gone = t.hkPool.shift();
    if (gone) t.say(`Alia discards one of your unused dice: ${FACE_NAME[gone]}.`);
    playFromHand(t, 'any', undefined, true);
    return true;
  }
  return spendAny(t);
}

/** Draw from the two decks in turn, House first. */
export function draw(t: Table, n: number) {
  t.say(`The bot draws ${n} Planning card${n === 1 ? '' : 's'}. The app deals ${n === 1 ? 'it' : 'them'}.`);
  for (let i = 0; i < n; i++) {
    const deck = i % 2 === 0 ? (t.house.length ? t.house : t.fremen) : t.fremen.length ? t.fremen : t.house;
    const c = deck.shift();
    if (c) t.hand.push(c);
  }
}

const STEPS: [string, (t: Table) => boolean][] = [
  ['1 exposed', (t) => attackAction(t, 'exposed') || playFromHand(t, 1)],
  ['2 prescience', (t) => securePrescience(t) || playFromHand(t, 2)],
  ['3 defend', saveSietch],
  ['4 worm', (t) => (t.desertPower && wormStrike(t)) || playFromHand(t, 4)],
  ['5 raid', (t) => attackAction(t, 'settlement') || moveAction(t, captureScore(t)) || attackAction(t, 'threat') || playFromHand(t, 5)],
  ['6 press', press],
  ['7 route', (t) => openRoute(t) || playFromHand(t, 7)],
  ['8 build', build],
];

/** One Atreides turn. Returns the step that was taken. */
export function muaddibTurn(t: Table): string {
  t.turn = { harvesters: 0, namedRide: false, settlementAttack: false, fieldHit: false };
  t.spentDie = false;
  if (atomicsAvailable(t.s)) detonate(t);
  freeClaims(t, 'action');
  let took = 'pass';
  for (const [name, run] of STEPS) { t.trying = name; if (run(t)) { took = name; break; } }
  t.trying = took;
  t.stats.steps[took] = (t.stats.steps[took] ?? 0) + 1;
  t.note(`— ${took}`);
  freeClaims(t, 'action');
  if (t.spentDie) t.set(endTurnTanks(t.s, 'atreides'));
  return took;
}
