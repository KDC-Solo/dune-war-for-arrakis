// Muad'Dib self-play: the v0.2 Atreides bot against a Harkonnen brain, under two-player rules.
//
// The Harkonnen side is a stand-in for the player, and a rough one:
//  - no solo gifts: no Supremacy per round, no free garrison tokens, 1 Hit to press on at a Sietch;
//  - the dice are rolled together and a Sietch attack is always taken first when one is offered;
//  - a move die moves 2 Legions (two-player rule), as the brain would move each;
//  - Mentat plays its 2 cards at once, like the Mahdi (a player would hold them), and cards that ask
//    for a move or attack use the brain's own pick. No Scouting, no retreats, no bluffing.

import { AREAS } from '../board';
import { applyHarkonnenAction } from '../applyAction';
import { HOUSE_ATREIDES_CARDS, FREMEN_ALLY_CARDS } from '../atreidesCards';
import { ATREIDES_FACES } from '../atreidesDice';
import { recommendMoveOrAttack } from '../cardChoices';
import { commitCardPlay, mentatStartDeck, otherHarkonnenDeck, resolveCardPlay, playMoreCount, type HarkonnenDeck } from '../cardEffects';
import { legFrom, legTo, moveLegs, type HarkonnenAction } from '../harkonnenActions';
import { decideHarkonnenAction, ensureBrainPlan, type BrainId } from '../harkonnenBrain';
import { CARD_DRAW_LEADERS, leaderSpecialFor, resolveLeaderSpecial, spendLeaderCard } from '../leaderEffects';
import { applyEffectSteps } from '../effectSteps';
import { harkonnenAreAdjacent, transportNeeded } from '../movement';
import { newGameState } from '../newGame';
import { HARKONNEN_PLANNING_CARDS } from '../planningCards';
import { endTurnTanks } from '../regenTank';
import { shuffle, SUPREMACY_WIN } from '../round';
import { activeBans, harkonnenDiceAvailable, totalHarvesterSpice, BOTTOM_ROW } from '../spiceMustFlow';
import { removeOrnithopterForSector } from '../vehiclePlacement';
import { gameOutcome } from '../victory';
import { unitCount, type ActionResult, type GameState, type ImperiumPower } from '../state';
import { at, legions, live, mulberry32, COMPONENTS_V1, Table, V02, type Components, type Stats, type Tuning } from './table';
import { freeClaims, muaddibTurn } from './bot';
import { assignRoll, endRound, enterWormsign, hazards, startRound } from './round';

export interface SimOptions {
  brain?: BrainId;
  tuning?: Partial<Tuning>;
  parts?: Partial<Components>;
  /** Buy Supremacy with 3 spice (p21, only up to step 5) after keeping the markers, before keeping them, or never. */
  spice?: 'surplus' | 'greedy' | 'never';
  /** false: the Harkonnen take the die the brain rolls next, instead of choosing from their pool. */
  choosesDice?: boolean;
  maxRounds?: number;
  /** Compare the Mahdi difficulty levels: the Harkonnen play `brain` exactly as the app runs it (random
   *  dice, its own number of legions per die, 1 Supremacy a round). Without it they are the two-player
   *  stand-in the v0.2 thresholds were judged against. */
  asLevel?: boolean;
}
export interface GameResult {
  winner: 'harkonnen' | 'atreides' | null;
  rounds: number;
  supremacy: number;
  gaps: [number, number, number];
  stats: Stats;
  log: string[];
  final: GameState;
}

const FACES: ActionResult[] = ['leadership', 'strategy', 'mentat', 'deployment', 'house'];

// --- Harkonnen stand-in ----------------------------------------------------------------------

class Harkonnen {
  decks: Record<HarkonnenDeck, string[]>;
  constructor(readonly t: Table, readonly brain: BrainId, readonly choose: boolean, readonly asLevel = false) {
    const of = (d: HarkonnenDeck) => shuffle(HARKONNEN_PLANNING_CARDS.filter((c) => c.deck === d).flatMap((c) => Array.from({ length: c.copies ?? 1 }, () => c.id)), t.rng);
    this.decks = { house_harkonnen: of('house_harkonnen'), corrino_ally: of('corrino_ally') };
  }
  decide(face: ActionResult): HarkonnenAction {
    this.t.s = ensureBrainPlan(this.t.s, this.brain);
    return decideHarkonnenAction(this.t.s, face, this.brain, this.t.rng);
  }
  run(a: HarkonnenAction, surprise: boolean): string {
    const t = this.t;
    const count = (k: string) => { t.stats.hkActions[k] = (t.stats.hkActions[k] ?? 0) + 1; t.note(`HK ${k}`); return k; };
    if (a.kind === 'attack_sietch' || a.kind === 'attack_legion') {
      const to = a.kind === 'attack_sietch' ? a.sietch : a.defender;
      if (!at(t.s, 'harkonnen', a.attacker)) return count('none');
      if (!harkonnenAreAdjacent(a.attacker, to)) t.set(removeOrnithopterForSector(t.s, AREAS[a.attacker].sector) ?? t.s);
      t.note(`HK ${a.attacker} attacks ${to}`);
      if (t.battle('harkonnen', a.attacker, to, { surprise }).won) enterWormsign(t, to);
      return count(a.kind);
    }
    if (a.kind === 'move') {
      const [leg, ...more] = moveLegs(a);
      const [from, to] = [legFrom(leg), legTo(leg)];
      t.revealHarkonnen(from);
      const before = t.s;
      const r = applyHarkonnenAction(t.s, { kind: 'move', ...leg });
      if (!r.applied) return count('none');
      if (!leg.ornithopter && transportNeeded(from, to)) r.state = removeOrnithopterForSector(r.state, AREAS[from].sector) ?? r.state;
      t.set(r.state);
      if (before.settlements.some((x) => x.area === from && !x.destroyed)) t.leaveOneBehind('harkonnen', from, to, before);
      enterWormsign(t, to);
      for (const m of more) if (at(t.s, 'harkonnen', legFrom(m))) this.run({ kind: 'move', ...m }, false);
      return count('move');
    }
    const r = applyHarkonnenAction(t.s, a);
    if (r.applied) t.set(r.state);
    return count(a.kind);
  }
  playCards(n: number, only?: HarkonnenDeck, depth = 0) {
    const t = this.t;
    let deck = only ?? mentatStartDeck(t.s);
    for (let i = 0; i < n && depth < 6; i++) {
      const pile = this.decks[deck].length || only ? deck : otherHarkonnenDeck(deck);
      const id = this.decks[pile].shift();
      if (!only) deck = otherHarkonnenDeck(deck);
      if (!id) continue;
      const res = resolveCardPlay(id, t.s);
      const more = playMoreCount(res);
      const fight = res?.steps.some((x) => !x.auto && /attack/i.test(x.text) && (x.groundLocations?.length ?? 0) > 0);
      t.set(commitCardPlay(t.s, id));
      if (fight) { const a = recommendMoveOrAttack(t.s, undefined, { attackOnly: true }); if (a) this.run(a, false); }
      if (more > 0) this.playCards(more, undefined, depth + 1);
    }
  }
  turn() {
    const t = this.t;
    if (t.hkPool.length === 0) return;
    let face = t.forcedHk && t.hkPool.includes(t.forcedHk) ? t.forcedHk : null;
    t.forcedHk = null;
    if (!face) {
      face = t.pick(t.hkPool);
      if (this.choose) {
        const rank = (f: ActionResult) => {
          if (f !== 'leadership' && f !== 'strategy') return 0;
          const k = this.decide(f).kind;
          return k === 'attack_sietch' ? 3 : k === 'attack_legion' ? 1 : 0;
        };
        const best = [...new Set(t.hkPool)].map((f) => ({ f, r: rank(f) })).sort((a, b) => b.r - a.r)[0];
        if (best.r > 0) face = best.f;
      }
    }
    t.hkPool.splice(t.hkPool.indexOf(face), 1);
    // An open Sietch falls to anyone who walks up (p27).
    const mover = face === 'leadership' || face === 'strategy';
    const open = mover ? t.s.sietches.find((x) => !x.destroyed && !at(t.s, 'atreides', x.area)) : undefined;
    const taker = open && legions(t.s, 'harkonnen').find((l) => unitCount(l) > 0 && harkonnenAreAdjacent(l.area, open.area) && (face === 'strategy' || l.leaders.length > 0));
    const special = leaderSpecialFor(t.s, face);
    if (open && taker) {
      const rank = t.ranks[open.home ?? open.area] ?? 1;
      t.set({ ...t.s, sietches: t.s.sietches.map((x) => (x === open ? { ...x, rank, revealed: true } : x)) });
      this.run({ kind: 'attack_sietch', attacker: taker.area, sietch: open.area, useOrnithopter: false }, false);
    } else if (special && !mover) {
      t.set(spendLeaderCard(t.s, special));
      if (CARD_DRAW_LEADERS[special]) this.playCards(3, CARD_DRAW_LEADERS[special]);
      else t.set(applyEffectSteps(t.s, resolveLeaderSpecial(special, t.s)?.steps ?? []));
      t.stats.hkActions.special = (t.stats.hkActions.special ?? 0) + 1;
      t.note(`HK special ${special}`);
    } else {
      const a = this.decide(face);
      if (a.kind === 'mentat') { this.playCards(2); t.stats.hkActions.mentat = (t.stats.hkActions.mentat ?? 0) + 1; t.note('HK mentat'); }
      else if (this.run(a, face === 'leadership') === 'move' && a.kind === 'move' && !this.asLevel) {
        const b = this.decide(face);
        if (b.kind === 'move' && b.path[0] !== a.path[a.path.length - 1] && b.path[0] !== a.path[0]) this.run(b, false);
      }
    }
    t.set(endTurnTanks({ ...t.s, harkonnenDiceUsed: (t.s.harkonnenDiceUsed ?? 0) + 1 }, 'harkonnen'));
  }
}

// --- Harvest ----------------------------------------------------------------------------------

/** Spice by the two-player rules (p21): 2 keeps a marker, 3 raises it, 3 buys 1 Supremacy up to step 5. */
export function harvest(t: Table, policy: 'surplus' | 'greedy' | 'never') {
  const m = { ...t.s.spice.markers };
  let spice = totalHarvesterSpice(t.s.vehicles.filter((v) => v.type === 'harvester').map((v) => ({ deep: !!AREAS[v.location]?.deep }))) + t.s.spice.spiceReserve;
  let supremacy = t.s.tracks.supremacy;
  const buy = () => { if (supremacy <= 5 && spice >= 3) { spice -= 3; supremacy++; t.stats.spiceSupremacy++; } };
  if (policy === 'greedy') buy();
  const order = (Object.keys(m) as ImperiumPower[]).sort((a, b) => m[b] - m[a]);
  const kept: ImperiumPower[] = [];
  const fell: ImperiumPower[] = [];
  for (const p of order) {
    if (spice >= 2) { spice -= 2; kept.push(p); }
    else { if (m[p] < BOTTOM_ROW) m[p]++; fell.push(p); }
  }
  if (policy === 'surplus') buy();
  for (const p of kept) if (spice >= 1 && m[p] > 1) { spice--; m[p]--; } // 1 more on top of the 2 = 3 to raise
  const bans = [...new Set([...fell, ...activeBans(m)])];
  t.set({ ...t.s, tracks: { ...t.s.tracks, supremacy: Math.min(SUPREMACY_WIN, supremacy) }, spice: { markers: m, spiceReserve: spice >= 1 ? 1 : 0, activeBans: bans } });
}

// --- A game ----------------------------------------------------------------------------------

function rollHarkonnen(t: Table) {
  t.hkPool = [];
  for (let i = harkonnenDiceAvailable(t.s); i > 0; i--) {
    let f = t.pick(FACES);
    while (t.hkPool.filter((x) => x === f).length >= 3) f = t.pick(FACES);
    t.hkPool.push(f);
  }
}

function setUp(t: Table) {
  const p = t.parts;
  shuffle(p.sietchRanks, t.rng).forEach((r, i) => { t.ranks[t.s.sietches[i].area] = r; });
  shuffle([0, 0, 1, 1, 2, 2] as (0 | 1 | 2)[], t.rng).forEach((m, i) => { t.stations[t.s.testingStations[i].area] = m; });
  const black = shuffle(p.harkonnenTokens.slice(0, 6), t.rng);
  const silver = shuffle(p.harkonnenTokens.slice(6), t.rng);
  const r = { ...t.s.harkonnenReserve, units: { ...t.s.harkonnenReserve.units } };
  t.s = {
    ...t.s,
    phase: 'action_resolution',
    atreidesObjective: [...t.pick(p.objectives)],
    legions: t.s.legions.map((l) => {
      const i = t.s.settlements.findIndex((x) => x.area === l.area);
      if (l.faction !== 'harkonnen' || i < 0) return l;
      const units = { regular: 0, elite: 0, special_elite: 0 };
      let b = 0;
      for (const k of [black[i], silver[i]]) { b += k.bashars; for (const n of ['regular', 'elite', 'special_elite'] as const) { units[n] += k.units[n]; r.units[n] -= k.units[n]; } }
      r.bashars -= b;
      return { ...l, units, deploymentTokens: 0, leaders: Array.from({ length: b }, () => ({ kind: 'generic' as const, faction: 'harkonnen' as const })) };
    }),
    harkonnenReserve: r,
  };
  const ids = (cs: readonly { id: string; copies?: number }[]) => shuffle(cs.flatMap((c) => Array.from({ length: c.copies ?? 1 }, () => c.id)), t.rng);
  t.house = ids(HOUSE_ATREIDES_CARDS);
  t.fremen = ids(FREMEN_ALLY_CARDS);
}

/** Things that must stay true whatever the bot does. */
export function problems(t: Table): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const where = new Set<string>();
  for (const l of t.s.legions) {
    if (!live(l)) continue;
    const k = `${l.faction}@${l.area}`;
    if (seen.has(k)) out.push(`two legions ${k}`);
    seen.add(k);
    if (where.has(l.area)) out.push(`both sides in ${l.area}`);
    where.add(l.area);
    if (Object.values(l.units).some((n) => n < 0) || l.deploymentTokens < 0) out.push(`negative ${k}`);
    if (l.faction === 'atreides' && unitCount(l) > 6) out.push(`overstacked ${k} ${unitCount(l)}`);
    if (l.faction === 'atreides' && t.s.settlements.some((x) => x.area === l.area && !x.destroyed)) out.push(`in a live Settlement ${k}`);
  }
  const free = t.unitsFree();
  if (Object.values(free).some((n) => n < 0)) out.push(`more figures than the box holds ${JSON.stringify(free)}`);
  const tokens = legions(t.s, 'atreides').reduce((n, l) => n + l.deploymentTokens, 0);
  if (tokens + t.supply > t.tokenBag.length) out.push(`tokens ${tokens}+${t.supply} > ${t.tokenBag.length}`);
  if (t.s.sandworms.length > 5) out.push(`${t.s.sandworms.length} sandworms`);
  if (t.atLeft < 0) out.push('negative dice');
  return out;
}

export function playGame(seed: number, o: SimOptions = {}, check?: (t: Table) => void): GameResult {
  const rng = mulberry32(seed);
  const tuning = { ...V02, ...o.tuning };
  const t = new Table(newGameState(), rng, tuning, { ...COMPONENTS_V1, ...o.parts });
  setUp(t);
  t.s = { ...t.s, harkonnenLevel: o.asLevel ? (o.brain ?? 'mahdi') : 'normal' };
  const hk = new Harkonnen(t, o.brain ?? 'baron', o.choosesDice ?? !o.asLevel, o.asLevel);
  const over = () => gameOutcome(t.s).winner;
  const done = (winner: GameResult['winner']): GameResult => ({ winner, rounds: t.s.round, supremacy: t.s.tracks.supremacy, gaps: t.gaps, stats: t.stats, log: t.log, final: t.s });
  const arrakeen = () => !t.s.settlements.find((x) => x.area === 'arrakeen')!.destroyed;

  for (let round = 1; round <= (o.maxRounds ?? 25); round++) {
    // 1 Draw, Vehicles. 2 Mood.
    startRound(t, round);
    if (t.pressing) t.stats.pressRounds++;
    // 3 Roll.
    assignRoll(t, Array.from({ length: 4 }, () => t.pick(ATREIDES_FACES)));
    rollHarkonnen(t);
    t.note(`round start: supremacy ${t.s.tracks.supremacy}, gaps ${t.gaps}, ${t.hkLeft} Harkonnen dice${t.pressing ? ', pressing' : ''}`);
    // 4 Alternate.
    while (t.hkLeft > 0) {
      const stood = arrakeen();
      muaddibTurn(t);
      check?.(t);
      if (stood && !arrakeen() && over() === 'atreides') return done('atreides'); // Arrakeen: at once (p27)
      if (t.hkLeft === 0) break;
      hk.turn();
      check?.(t);
      if (t.s.tracks.supremacy >= SUPREMACY_WIN) return done('harkonnen');
    }
    // 5 Resolve.
    t.s = { ...t.s, phase: 'desert_hazards' };
    hazards(t);
    harvest(t, o.spice ?? 'surplus');
    if (t.s.tracks.supremacy >= SUPREMACY_WIN) return done('harkonnen');
    t.s = { ...t.s, phase: 'end' };
    freeClaims(t, 'end');
    check?.(t);
    if (over() === 'atreides') return done('atreides');
    // 6 Reset.
    if (o.asLevel) t.set({ ...t.s, tracks: { ...t.s.tracks, supremacy: Math.min(SUPREMACY_WIN, t.s.tracks.supremacy + 1) } });
    if (t.s.tracks.supremacy >= SUPREMACY_WIN) return done('harkonnen');
    endRound(t);
  }
  return done(null);
}
