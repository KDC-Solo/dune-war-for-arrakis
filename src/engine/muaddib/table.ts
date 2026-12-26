// Muad'Dib (reverse solo, playtest 0.2): the table a headless game is played on.
//
// Mahdi solo has the app run the Harkonnen; Muad'Dib is the other way round: the player is the
// Harkonnen and the bot runs the Atreides under normal TWO-PLAYER rules. GameState only models what
// the Mahdi needs, so the bot's own pieces (hand, decks, facedown token contents, hidden ranks and
// station symbols, its coins) live here next to it. Nothing in the app imports this folder yet.

import { ADJACENCY, AREAS, AREA_IDS } from '../board';
import { ATREIDES_UNIT_TOTALS } from '../figureBudget';
import { applyHarkonnenHits, harkonnenShouldContinueAttack, type BattleSession } from '../combat';
import { commitBattle } from '../battleApply';
import { resolveCombatRoll, withSurprise, type RawRoll } from '../combatRoll';
import { combatDiceDiscardBanned } from '../imperiumBans';
import { harkonnenAreAdjacent, canTroopTransport, withinAttackReach } from '../movement';
import { revealDeploymentTokens, syncTokenPool } from '../revealTokens';
import { syncLeaderEntries } from '../leaderEntry';
import { syncTankReplacements } from '../regenTank';
import { withTrackAlerts } from '../trackTriggers';
import { takeTestingStation, gameOutcome } from '../victory';
import { atreidesLeaderByName } from '../atreidesLeaders';
import { atreidesDiceLeft } from '../atreidesTurn';
import { emptyLegion, unitCount, type ActionResult, type Faction, type GameState, type Legion, type UnitType } from '../state';

/** The numbers v0.2 marks as unplaytested guesses, plus its difficulty switches. */
export interface Tuning {
  /** Paid defenses per round (Defense coins). */
  defenseCoins: number;
  /** Paid Press actions per round (Press coins). */
  pressCoins: number;
  /** Pressing when total gap > pressFactor × Supremacy still needed. 0 = always, Infinity = never. */
  pressFactor: number;
  /** Strength a Sandworm / the Wild Maker is counted as removing when defending. */
  wormStrength: number;
  wildStrength: number;
  /** How many of the newest cards in hand are considered for actions. */
  newestCards: number;
  /** Prescience cards revealed per round. */
  prescienceReveal: number;
}
export const V02: Tuning = {
  defenseCoins: 2, pressCoins: 2, pressFactor: 2, wormStrength: 2, wildStrength: 3, newestCards: 2, prescienceReveal: 3,
};

export type DieFace = 'hit' | 'shield' | 'special';
type Units = Record<UnitType, number>;
const u = (regular: number, elite = 0, special_elite = 0): Units => ({ regular, elite, special_elite });

/**
 * Hidden component facts. The rulebook prints the counts, not the hidden sides, so only some of
 * these are known. ASSUMED ones are guesses to be replaced by reading the real pieces; the
 * simulation report varies them to show how much they matter.
 */
export interface Components {
  /** ASSUMED: the 6 faces of a Combat die (the rulebook only says there are 3 results, p24). */
  combatDie: readonly DieFace[];
  /** ASSUMED: the ranks of the 8 Sietch tokens. */
  sietchRanks: readonly (1 | 2 | 3)[];
  /** ASSUMED: the 16 Wormsign tokens. */
  wormsigns: { sand: number; sandworm: number; burrowing: number };
  /** ASSUMED: what the 16 Atreides tokens show (8 starting, 8 standard; one pool here). */
  atreidesTokens: readonly Units[];
  /** Fitted to recorded round 1 garrisons: the 6 black and 6 silver Harkonnen tokens. */
  harkonnenTokens: readonly { units: Units; bashars: number }[];
  /** Inferred: two recorded objectives are orderings of 3/5/10, and there are 6 cards and 6 orderings. */
  objectives: readonly [number, number, number][];
}
export const COMPONENTS_V1: Components = {
  combatDie: ['hit', 'hit', 'hit', 'shield', 'special', 'special'],
  sietchRanks: [1, 1, 1, 2, 2, 2, 3, 3],
  wormsigns: { sand: 6, sandworm: 6, burrowing: 4 },
  atreidesTokens: [
    u(2), u(2), u(2), u(1, 1), u(1, 1), u(1), u(1), u(0, 1),
    u(2), u(2), u(1, 1), u(1, 1), u(0, 1, 1), u(0, 1, 1), u(1, 0, 1), u(1, 0, 1),
  ],
  harkonnenTokens: [
    { units: u(1, 0, 1), bashars: 1 }, { units: u(1, 0, 1), bashars: 1 }, { units: u(1, 0, 1), bashars: 1 },
    { units: u(1, 1), bashars: 0 }, { units: u(1, 1), bashars: 0 }, { units: u(0, 0, 1), bashars: 0 },
    { units: u(2), bashars: 0 }, { units: u(2), bashars: 0 }, { units: u(3), bashars: 0 },
    { units: u(0, 2), bashars: 0 }, { units: u(0, 2), bashars: 0 }, { units: u(0, 2), bashars: 0 },
  ],
  objectives: [[3, 5, 10], [3, 10, 5], [5, 3, 10], [5, 10, 3], [10, 3, 5], [10, 5, 3]],
};

export type Rng = () => number;
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Board reading ---------------------------------------------------------------------------

export const live = (l: Legion | undefined): l is Legion => !!l && unitCount(l) + l.leaders.length > 0;
export const at = (s: GameState, f: Faction, area: string) => s.legions.find((l) => l.faction === f && l.area === area && live(l));
export const legions = (s: GameState, f: Faction) => s.legions.filter((l) => l.faction === f && live(l));
export const sietchAt = (s: GameState, a: string) => s.sietches.find((x) => x.area === a && !x.destroyed);
export const settlementAt = (s: GameState, a: string) => s.settlements.find((x) => x.area === a && !x.destroyed);
export const stationAt = (s: GameState, a: string) => s.testingStations.find((x) => x.area === a && !x.revealed);
export const harvesterIn = (s: GameState, a: string) => s.vehicles.some((v) => v.type === 'harvester' && v.location === a);
export const isNamed = (l: Legion, name?: string) => l.leaders.some((x) => x.kind === 'named' && (!name || x.name === name));

/** Strength: Unit 1, Leader 1, facedown token 2 (it already counts 1 in unitCount). */
export const strength = (l: Legion | undefined) => (l ? unitCount(l) + l.deploymentTokens + l.leaders.length : 0);
/** Dice: Unit 1, token 2, Leaders 0, plus the defender's rank; nobody counts above 6. */
export const diceOf = (l: Legion | undefined, rank = 0, extra = 0) => Math.min(6, (l ? unitCount(l) + l.deploymentTokens : 0) + rank + extra);
/** What the bot counts a Sietch as: its rank once faceup, 1 while hidden. */
export const sietchRankSeen = (s: GameState, a: string) => {
  const si = sietchAt(s, a);
  return si ? (si.revealed ? (si.rank ?? 1) : 1) : 0;
};
export const sietchStrength = (s: GameState, a: string) => strength(at(s, 'atreides', a)) + sietchRankSeen(s, a);

const DIST: Record<string, Record<string, number>> = {};
for (const from of AREA_IDS) {
  const d: Record<string, number> = { [from]: 0 };
  const q = [from];
  while (q.length) {
    const c = q.shift()!;
    for (const n of ADJACENCY[c] ?? []) if (d[n] === undefined) { d[n] = d[c] + 1; q.push(n); }
  }
  DIST[from] = d;
}
/** Ground distance over passable borders. */
export const dist = (a: string, b: string) => DIST[a]?.[b] ?? 99;

/** Harkonnen Legions that could attack `area` now, from next door or by one Troop-Transport. */
export function threatsTo(s: GameState, area: string): Legion[] {
  const zones = s.vehicles.filter((v) => v.type === 'ornithopter').map((v) => v.location);
  return legions(s, 'harkonnen').filter(
    (l) => unitCount(l) > 0 && (harkonnenAreAdjacent(l.area, area) || (zones.length > 0 && canTroopTransport(AREAS[l.area].sector, zones) && withinAttackReach(l.area, area, true))),
  );
}
export const strongest = (ls: Legion[]) => ls.reduce<Legion | undefined>((m, l) => (!m || strength(l) > strength(m) ? l : m), undefined);
export const maxThreat = (s: GameState, area: string) => strength(strongest(threatsTo(s, area)));

export interface Risk { area: string; def: number; threat: number; by: Legion }
/** Sietches weaker than their strongest threat: largest enemy advantage first, then higher known rank. */
export function sietchesAtRisk(s: GameState): Risk[] {
  const out: Risk[] = [];
  for (const si of s.sietches) {
    if (si.destroyed) continue;
    const by = strongest(threatsTo(s, si.area));
    const def = sietchStrength(s, si.area);
    if (by && strength(by) > def) out.push({ area: si.area, def, threat: strength(by), by });
  }
  return out.sort((a, b) => b.threat - b.def - (a.threat - a.def) || sietchRankSeen(s, b.area) - sietchRankSeen(s, a.area));
}
export const threatensASietch = (s: GameState, l: Legion) => s.sietches.some((si) => !si.destroyed && threatsTo(s, si.area).some((x) => x.area === l.area));

// --- The table -------------------------------------------------------------------------------

export interface Stats {
  steps: Record<string, number>;
  cards: Record<string, number>;
  hkActions: Record<string, number>;
  pressRounds: number;
  settlementAttacks: number;
  settlementsDestroyed: number;
  sietchesDestroyed: number;
  defenses: number;
  claims: number;
  stations: number;
  harvesters: number;
  wormAttacks: number;
  spiceSupremacy: number;
}

export interface BattleOpts { surprise?: boolean; extraDie?: number; cap4?: boolean }
export interface BattleOutcome { won: boolean; hits: number }

const other = (f: Faction): Faction => (f === 'atreides' ? 'harkonnen' : 'atreides');

export class Table {
  s: GameState;
  /** The bot's hand, oldest first. */
  hand: string[] = [];
  house: string[] = [];
  fremen: string[] = [];
  /** Contents of every Atreides token still in the game, on the board or in the supply. */
  tokenBag: Units[];
  /** Standard Deployment tokens not yet deployed (8 in the box; revealed ones leave the game). */
  supply = 8;
  wormBag: ('sand' | 'sandworm' | 'burrowing')[] = [];
  /** Atreides Named Leaders whose cards are in play (on the board, in the tank or waiting). */
  inPlay = new Set<string>(['Paul Atreides', 'Lady Jessica', 'Stilgar']);
  ranks: Record<string, 1 | 2 | 3> = {};
  stations: Record<string, 0 | 1 | 2> = {};
  /** The Harkonnen's unused dice, faceup. */
  hkPool: ActionResult[] = [];
  forcedHk: ActionResult | null = null;
  coins = { defense: 0, press: 0 };
  pressing = false;
  pressTarget: string | null = null;
  /** What this turn did, for Prescience cards that name an event. */
  turn = { harvesters: 0, namedRide: false, settlementAttack: false, fieldHit: false };
  spentDie = false;
  tactical = '';
  stats: Stats = {
    steps: {}, cards: {}, hkActions: {}, pressRounds: 0, settlementAttacks: 0, settlementsDestroyed: 0, sietchesDestroyed: 0,
    defenses: 0, claims: 0, stations: 0, harvesters: 0, wormAttacks: 0, spiceSupremacy: 0,
  };
  log: string[] = [];

  constructor(s: GameState, readonly rng: Rng, readonly tuning: Tuning = V02, readonly parts: Components = COMPONENTS_V1) {
    this.s = s;
    this.tokenBag = parts.atreidesTokens.map((x) => ({ ...x }));
  }

  note(x: string) { this.log.push(`R${this.s.round} ${x}`); }
  pick<T>(xs: readonly T[]): T { return xs[Math.floor(this.rng() * xs.length)]; }
  get atLeft() { return atreidesDiceLeft(this.s); }
  get hkLeft() { return this.hkPool.length; }
  /** Desert Power needs fewer unused dice than the Harkonnen (p18). */
  get desertPower() { return this.atLeft < this.hkLeft; }

  /** Commit a new state and everything that follows from it (leaders entering play, milestones). */
  set(next: GameState) {
    const before = this.s;
    let n = syncLeaderEntries(next);
    n = { ...withTrackAlerts(before, n), trackAlerts: [] };
    const p = n.tracks.prescience;
    const swap = (from: string, to: string) => {
      if (!this.inPlay.delete(from)) return;
      this.inPlay.add(to);
      n = { ...n, legions: n.legions.map((l) => (isNamed(l, from) ? { ...l, leaders: l.leaders.map((x) => (x.name === from ? { ...x, name: to } : x)) } : l)) };
    };
    if (p[0] >= 3) swap('Paul Atreides', "Paul-Muad'Dib");
    if (p[1] >= 3) swap('Lady Jessica', 'Reverend Mother Jessica');
    if (p[2] >= 3) this.inPlay.add('Chani');
    if (Math.max(...p) >= 6) this.inPlay.add('Alia');
    this.s = syncTankReplacements(n);
    this.stats.sietchesDestroyed = this.s.sietches.filter((x) => x.destroyed).length;
    this.stats.settlementsDestroyed = this.s.settlements.filter((x) => x.destroyed).length;
  }

  /** Points each track still needs; with two objectives, the closer one. */
  get gaps(): [number, number, number] {
    const g = (o: readonly number[]) => o.map((x, i) => Math.max(0, x - this.s.tracks.prescience[i])) as [number, number, number];
    const a = g(this.s.atreidesObjective ?? [99, 99, 99]);
    if (!this.s.atreidesObjective2) return a;
    const b = g(this.s.atreidesObjective2);
    return b[0] + b[1] + b[2] < a[0] + a[1] + a[2] ? b : a;
  }
  get totalGap() { return this.gaps.reduce((x, y) => x + y, 0); }
  /** How much of a card's advance closes a gap. */
  useful(adv: readonly number[]) { return adv.reduce((n, x, i) => n + Math.min(x, this.gaps[i]), 0); }
  get bigGap(): 0 | 1 | 2 { const g = this.gaps; return g.indexOf(Math.max(...g)) as 0 | 1 | 2; }
  get bestObjectiveMet() { return gameOutcome(this.s).winner === 'atreides'; }

  // --- Tokens and figures

  unitsFree(): Units {
    const free = { ...ATREIDES_UNIT_TOTALS };
    for (const l of this.s.legions) if (l.faction === 'atreides') for (const k of ['regular', 'elite', 'special_elite'] as const) free[k] -= l.units[k];
    return free;
  }
  drawToken(): Units {
    const i = Math.floor(this.rng() * this.tokenBag.length);
    return this.tokenBag.splice(i, 1)[0] ?? u(1);
  }
  /** Units added to an Atreides Legion: capped by the figures left and the stacking limit (weakest go first). */
  addUnits(area: string, add: Units, leaders: Legion['leaders'] = []) {
    const free = this.unitsFree();
    const l = at(this.s, 'atreides', area) ?? emptyLegion('atreides', area);
    const units = { ...l.units };
    for (const k of ['regular', 'elite', 'special_elite'] as const) units[k] += Math.max(0, Math.min(add[k], free[k]));
    let over = units.regular + units.elite + units.special_elite + l.deploymentTokens - 6;
    for (const k of ['regular', 'elite', 'special_elite'] as const) { const n = Math.max(0, Math.min(over, units[k])); units[k] -= n; over -= n; }
    const next: Legion = { ...l, units, leaders: [...l.leaders, ...leaders] };
    this.set({ ...this.s, legions: [...this.s.legions.filter((x) => !(x.faction === 'atreides' && x.area === area)), ...(unitCount(next) > 0 ? [next] : [])] });
  }
  /** Flip `n` Atreides tokens (Guerrilla Training, a battle, a claim). */
  revealTokens(area: string, n = 99) {
    for (let i = 0; i < n; i++) {
      const l = at(this.s, 'atreides', area);
      if (!l || l.deploymentTokens === 0) return;
      const got = this.drawToken();
      this.s = { ...this.s, legions: this.s.legions.map((x) => (x === l ? { ...x, deploymentTokens: x.deploymentTokens - 1 } : x)) };
      this.addUnits(area, got);
    }
  }
  revealHarkonnen(area: string) {
    const l = at(this.s, 'harkonnen', area);
    if (!l || l.deploymentTokens === 0) return;
    const sum = u(0);
    let bashars = 0;
    for (let i = 0; i < l.deploymentTokens; i++) {
      const t = this.pick(this.parts.harkonnenTokens);
      for (const k of ['regular', 'elite', 'special_elite'] as const) sum[k] += t.units[k];
      bashars += t.bashars;
    }
    const r = this.s.harkonnenReserve.units;
    for (const k of ['regular', 'elite', 'special_elite'] as const) sum[k] = Math.min(sum[k], r[k]);
    if (unitCount(l) - l.deploymentTokens + sum.regular + sum.elite + sum.special_elite === 0) sum.regular = 1;
    this.set(revealDeploymentTokens(this.s, area, 'harkonnen', sum, bashars));
  }
  /** Named Leaders ready to deploy, most Hits per Special first. */
  leadersWaiting(): string[] {
    const board = new Set(this.s.legions.flatMap((l) => l.leaders.map((x) => x.name)));
    return [...this.inPlay]
      .filter((n) => !board.has(n) && !(this.s.atreidesTank ?? []).includes(n))
      .sort((a, b) => (atreidesLeaderByName(b)?.combatAbility.hits ?? 0) - (atreidesLeaderByName(a)?.combatAbility.hits ?? 0) || a.localeCompare(b));
  }
  /** After any Atreides move or advance into `area`. */
  arrive(area: string) {
    if (!at(this.s, 'atreides', area) || !stationAt(this.s, area)) return;
    this.set(takeTestingStation(this.s, area, this.stations[area] ?? 0));
    this.stats.stations++;
  }

  // --- Dice and battles

  rollCombat(n: number): RawRoll {
    const r = { hits: 0, shields: 0, specials: 0 };
    for (let i = 0; i < n; i++) {
      const f = this.pick(this.parts.combatDie);
      if (f === 'hit') r.hits++; else if (f === 'shield') r.shields++; else r.specials++;
    }
    return r;
  }

  /** Casualties by v0.2: Elite, Fedaykin (if a Regular is free), Naib, Regulars to the last Unit, Named Leaders, the rest. */
  atreidesHits(l: Legion, hits: number, freeRegulars: number): Legion {
    const units = { ...l.units };
    let leaders = [...l.leaders];
    let free = freeRegulars;
    const total = () => units.regular + units.elite + units.special_elite;
    for (let i = 0; i < hits && total() > 0; i++) {
      const naib = leaders.findIndex((x) => x.kind === 'generic');
      if (units.elite > 0 && free > 0) { units.elite--; units.regular++; free--; }
      else if (units.special_elite > 0 && free > 0) { units.special_elite--; units.regular++; free--; }
      else if (naib >= 0) leaders.splice(naib, 1);
      else if (units.regular > 0 && total() > 1) { units.regular--; free++; }
      else if (leaders.length > 0) leaders = leaders.slice(1);
      else if (units.regular > 0) units.regular--;
      else if (units.elite > 0) units.elite--;
      else units.special_elite--;
    }
    return { ...l, units, leaders: total() > 0 ? leaders : [] };
  }

  /** Fight a whole battle by the two-player rules. The attacker always pays 1 Hit to press on at a Settlement. */
  battle(f: Faction, from: string, to: string, o: BattleOpts = {}): BattleOutcome {
    const df = other(f);
    const si = df === 'atreides' ? sietchAt(this.s, to) : undefined;
    if (si && !si.revealed) {
      const rank = this.ranks[si.home ?? si.area] ?? 1;
      this.set({ ...this.s, sietches: this.s.sietches.map((x) => (x === si ? { ...x, revealed: true, rank } : x)) });
    }
    const attackerHadNamed = f === 'atreides' && isNamed(at(this.s, f, from)!);
    const inSettlement = !!(df === 'atreides' ? si : settlementAt(this.s, to));
    const defended = !!at(this.s, df, to);
    this.revealTokens(f === 'atreides' ? from : to);
    this.revealHarkonnen(f === 'atreides' ? to : from);
    let A = at(this.s, f, from);
    let D = at(this.s, df, to) ?? emptyLegion(df, to);
    if (!A) return { won: false, hits: 0 };
    const ctx = { attacker: A, defender: D };
    const rank = df === 'atreides' ? (sietchAt(this.s, to)?.rank ?? 0) : (settlementAt(this.s, to)?.rank ?? 0);
    if (f === 'atreides' && inSettlement && defended) this.stats.settlementAttacks++;
    let hits = 0;
    let used = 0;
    let retreat = false;
    const canDiscard = !combatDiceDiscardBanned(this.s.spice.activeBans);
    const hit = (l: Legion, n: number) => (l.faction === 'harkonnen' ? applyHarkonnenHits(l, n).legion : this.atreidesHits(l, n, this.unitsFree().regular));
    const se = (l: Legion) => l.units.special_elite;
    const sorted = (l: Legion) => [...l.leaders].sort((a, b) => (atreidesLeaderByName(b.name ?? '')?.combatAbility.hits ?? 1) - (atreidesLeaderByName(a.name ?? '')?.combatAbility.hits ?? 1));
    for (let r = 0; r < 20 && unitCount(D) > 0 && unitCount(A) > 0; r++) {
      if (r > 0) {
        // Continue? The Harkonnen use the Mahdi's rule; the bot must survive the cost and still match.
        const next = inSettlement ? hit(A, 1) : A;
        if (unitCount(next) === 0) break;
        if (f === 'harkonnen' ? !harkonnenShouldContinueAttack(next, D) : strength(next) < strength(D) + rank) break;
        A = next;
        if (df === 'atreides' && !inSettlement && strength(D) < strength(A)) { retreat = true; break; }
      }
      const dice = (l: Legion, bonusRank: number) => {
        let n = Math.min(6, unitCount(l) + bonusRank);
        if (l.faction === 'atreides') {
          if (o.extraDie) n = Math.min(6, n + o.extraDie);
          let more = inSettlement ? 6 - n : Math.min(1, 6 - n);
          while (more-- > 0 && this.hand.length > 0) { this.hand.shift(); n++; }
        } else {
          const cap = o.cap4 && r === 0 ? 4 : 6;
          n = Math.min(cap, n);
          if (canDiscard) { const k = Math.min(cap - n, this.s.decks.reinforcements - used); if (k > 0) { used += k; n += k; } }
        }
        return n;
      };
      const ra = resolveCombatRoll(withSurprise(this.rollCombat(dice(A, 0)), !!o.surprise && r === 0), sorted(A), se(D));
      const rd = resolveCombatRoll(this.rollCombat(dice(D, rank)), sorted(D), se(A));
      const onD = Math.max(0, ra.hits - rd.shields);
      const onA = Math.max(0, rd.hits - ra.shields);
      hits += onD;
      const nextD = hit(D, onD);
      A = hit(A, onA);
      D = nextD;
    }
    const wiped = unitCount(D) === 0 && unitCount(A) > 0;
    const worth = f === 'harkonnen' || !!settlementAt(this.s, to) || !!stationAt(this.s, to) || harvesterIn(this.s, to);
    // The bot never empties a Sietch: one Unit stays behind, so a lone Unit cannot advance.
    const home = f === 'atreides' ? sietchAt(this.s, from) : settlementAt(this.s, from);
    const advance = wiped && worth && (!home || unitCount(A) > 1 || f === 'harkonnen');
    const razed = f === 'atreides' && advance && harvesterIn(this.s, to);
    const strip = (l: Legion): Legion => (unitCount(l) === 0 ? { ...l, leaders: [] } : l);
    const session: BattleSession = {
      ctx, attacker: strip(A), defender: strip(D), rounds: 1, reinforcements: 0, reinforcementsUsed: used,
      status: advance ? 'attacker_won' : unitCount(A) === 0 ? 'attacker_eliminated' : 'defender_survived',
    };
    const before = this.s;
    this.set(commitBattle(this.s, session, this.rng).state);
    if (advance && home) this.leaveOneBehind(f, from, to, before);
    if (razed) { this.turn.harvesters++; this.stats.harvesters++; }
    if (f === 'atreides') {
      if (advance) this.arrive(to);
      if (inSettlement && defended && attackerHadNamed) this.turn.settlementAttack = true;
      if (!inSettlement && hits > 0) this.turn.fieldHit = true;
    }
    if (retreat) {
      const outs = (ADJACENCY[to] ?? []).filter((a) => !at(this.s, 'harkonnen', a) && !settlementAt(this.s, a) && !this.s.sandworms.some((w) => w.area === a) && !at(this.s, 'atreides', a));
      if (outs.length > 0) {
        const where = this.pick(outs);
        this.set({ ...this.s, legions: this.s.legions.map((l) => (l.faction === 'atreides' && l.area === to ? { ...l, area: where } : l)) });
      }
    }
    return { won: wiped, hits };
  }

  /**
   * Two-player garrisons: nobody gets the solo Harkonnen's 2 free tokens for walking out of a
   * Settlement. A Legion that would empty its home leaves its weakest Unit there instead.
   */
  leaveOneBehind(f: Faction, home: string, to: string, before: GameState) {
    const mover = at(this.s, f, to);
    if (!mover) return;
    const had = at(before, f, home)?.deploymentTokens ?? 0;
    const left = at(this.s, f, home);
    const dropped = left && unitCount(left) === left.deploymentTokens && left.leaders.length === 0 && had !== left.deploymentTokens;
    if (left && !dropped) return;
    const keep = (['regular', 'elite', 'special_elite'] as const).find((k) => mover.units[k] > 0);
    let ls = this.s.legions.filter((l) => !(l.faction === f && l.area === home));
    if (keep && unitCount(mover) > 1) {
      ls = ls.map((l) => (l === mover ? { ...l, units: { ...l.units, [keep]: l.units[keep] - 1 } } : l));
      const stay = emptyLegion(f, home);
      stay.units[keep] = 1;
      ls = [...ls, stay];
    }
    this.set(syncTokenPool({ ...this.s, legions: ls }));
  }
}
