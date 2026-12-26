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
import { atreidesBgHeld, canPlaceBeneGesserit, placeBeneGesserit } from '../beneGesserit';
import { ATREIDES_FACES, bgFaces, rollCount, setAtreidesRoll, ATREIDES_SLOTS_PER_RESULT, type AtreidesRoll } from '../atreidesDice';
import { recommendMoveOrAttack } from '../cardChoices';
import { commitCardPlay, mentatStartDeck, otherHarkonnenDeck, resolveCardPlay, playMoreCount, type HarkonnenDeck } from '../cardEffects';
import type { HarkonnenAction } from '../harkonnenActions';
import { decideHarkonnenAction, ensureBrainPlan, type BrainId } from '../harkonnenBrain';
import { CARD_DRAW_LEADERS, leaderSpecialFor, resolveLeaderSpecial, spendLeaderCard } from '../leaderEffects';
import { applyEffectSteps } from '../effectSteps';
import { harkonnenAreAdjacent, transportNeeded } from '../movement';
import { newGameState } from '../newGame';
import { HARKONNEN_PLANNING_CARDS } from '../planningCards';
import { endRoundPrescience, prescienceDeck } from '../prescienceCards';
import { endTurnTanks, placeTankArrivals } from '../regenTank';
import { setupRound, shuffle, TACTICAL_CARDS, SUPREMACY_WIN } from '../round';
import { sandwormAttack } from '../sandwormAttack';
import { activeBans, harkonnenDiceAvailable, totalHarvesterSpice, BOTTOM_ROW } from '../spiceMustFlow';
import { resolveCoriolisStorms, isStormVulnerable } from '../storms';
import { hasCarryallForSector, removeCarryallForSector, removeOrnithopterForSector } from '../vehiclePlacement';
import { gameOutcome } from '../victory';
import { legionUnderWorm, retreatFromWorm, revealWormsign, wormRetreatOptions } from '../wormsignReveal';
import { placeWormsigns } from '../wormsigns';
import { unitCount, type ActionResult, type GameState, type ImperiumPower } from '../state';
import { at, dist, harvesterIn, legions, live, mulberry32, sietchAt, COMPONENTS_V1, Table, V02, type Components, type Stats, type Tuning } from './table';
import { freeClaims, muaddibTurn } from './bot';

export interface SimOptions {
  brain?: BrainId;
  tuning?: Partial<Tuning>;
  parts?: Partial<Components>;
  /** Buy Supremacy with 3 spice (p21, only up to step 5) after keeping the markers, before keeping them, or never. */
  spice?: 'surplus' | 'greedy' | 'never';
  /** false: the Harkonnen take the die the brain rolls next, instead of choosing from their pool. */
  choosesDice?: boolean;
  maxRounds?: number;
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
  constructor(readonly t: Table, readonly brain: BrainId, readonly choose: boolean) {
    const of = (d: HarkonnenDeck) => shuffle(HARKONNEN_PLANNING_CARDS.filter((c) => c.deck === d).flatMap((c) => Array.from({ length: c.copies ?? 1 }, () => c.id)), t.rng);
    this.decks = { house_harkonnen: of('house_harkonnen'), corrino_ally: of('corrino_ally') };
  }
  decide(face: ActionResult): HarkonnenAction {
    this.t.s = ensureBrainPlan(this.t.s, this.brain);
    return decideHarkonnenAction(this.t.s, face, this.brain, this.t.rng);
  }
  /** A Wormsign under a Legion that just moved in is flipped at once (p30). */
  enter(area: string) {
    const t = this.t;
    if (!t.s.wormsigns.some((w) => w.area === area) || !at(t.s, 'harkonnen', area)) return;
    flip(t, area);
    if (legionUnderWorm(t.s, area)) wormMeetsLegion(t, area);
  }
  run(a: HarkonnenAction, surprise: boolean): string {
    const t = this.t;
    const count = (k: string) => { t.stats.hkActions[k] = (t.stats.hkActions[k] ?? 0) + 1; t.note(`HK ${k}`); return k; };
    if (a.kind === 'attack_sietch' || a.kind === 'attack_legion') {
      const to = a.kind === 'attack_sietch' ? a.sietch : a.defender;
      if (!at(t.s, 'harkonnen', a.attacker)) return count('none');
      if (!harkonnenAreAdjacent(a.attacker, to)) t.set(removeOrnithopterForSector(t.s, AREAS[a.attacker].sector) ?? t.s);
      t.note(`HK ${a.attacker} attacks ${to}`);
      if (t.battle('harkonnen', a.attacker, to, { surprise }).won) this.enter(to);
      return count(a.kind);
    }
    if (a.kind === 'move') {
      const [from, to] = [a.path[0], a.path[a.path.length - 1]];
      t.revealHarkonnen(from);
      const before = t.s;
      const r = applyHarkonnenAction(t.s, a);
      if (!r.applied) return count('none');
      if (transportNeeded(from, to)) r.state = removeOrnithopterForSector(r.state, AREAS[from].sector) ?? r.state;
      t.set(r.state);
      if (before.settlements.some((x) => x.area === from && !x.destroyed)) t.leaveOneBehind('harkonnen', from, to, before);
      this.enter(to);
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
      else if (this.run(a, face === 'leadership') === 'move' && a.kind === 'move') {
        const b = this.decide(face);
        if (b.kind === 'move' && b.path[0] !== a.path[a.path.length - 1] && b.path[0] !== a.path[0]) this.run(b, false);
      }
    }
    t.set(endTurnTanks({ ...t.s, harkonnenDiceUsed: (t.s.harkonnenDiceUsed ?? 0) + 1 }, 'harkonnen'));
  }
}

// --- Hazards and harvest ---------------------------------------------------------------------

/** Flip a Wormsign, bringing a worm from off the board or, if none is left, the one with no target. */
function flip(t: Table, area: string): boolean {
  if (t.wormBag.length === 0) {
    const w = t.parts.wormsigns;
    t.wormBag = shuffle([...Array(w.sand).fill('sand'), ...Array(w.sandworm).fill('sandworm'), ...Array(w.burrowing).fill('burrowing')], t.rng);
  }
  const max = 4 + (t.s.wildMakerInPlay ? 1 : 0);
  const full = t.s.sandworms.length >= max;
  const r = revealWormsign(t.s, area, t.wormBag.pop()!);
  let s = r.state;
  if (r.worm) {
    if (full) s = { ...s, sandworms: s.sandworms.slice(1) };
    else if (s.sandworms.filter((w) => !w.wild).length > 4) s = { ...s, sandworms: s.sandworms.map((w) => (w.area === area ? { ...w, wild: true } : w)) };
  }
  t.set(s);
  return r.worm;
}
/** The bot sends a Legion under a worm somewhere storm-exposed, far from any Sietch; else the worm attacks it. */
function wormMeetsLegion(t: Table, area: string) {
  const alive = t.s.sietches.filter((x) => !x.destroyed).map((x) => x.area);
  const far = (a: string) => Math.min(...alive.map((b) => dist(a, b)), 99);
  const outs = wormRetreatOptions(t.s, area).filter((a) => !at(t.s, 'harkonnen', a) && !sietchAt(t.s, a));
  if (outs.length > 0) {
    const to = outs.sort((a, b) => Number(isStormVulnerable(b, t.s)) - Number(isStormVulnerable(a, t.s)) || far(b) - far(a))[0];
    t.set(retreatFromWorm(t.s, area, to));
    return;
  }
  const w = t.s.sandworms.find((x) => x.area === area)!;
  const r = t.rollCombat(w.wild ? 6 : 4);
  t.set(sandwormAttack(t.s, area, area, { swords: r.hits, specials: r.specials }).state);
}

export function hazards(t: Table) {
  t.set(placeWormsigns(t.s).state);
  let worms = 0;
  const max = 4 + (t.s.wildMakerInPlay ? 1 : 0);
  // Legions and Harvesters first: those are the ones a worm hurts, if more than the limit turn up.
  const order = [...t.s.wormsigns].map((w) => w.area).sort((a, b) => Number(!!at(t.s, 'harkonnen', b)) + Number(harvesterIn(t.s, b)) - Number(!!at(t.s, 'harkonnen', a)) - Number(harvesterIn(t.s, a)));
  const saved: GameState['vehicles'] = [];
  for (const area of order) {
    if (!t.s.wormsigns.some((w) => w.area === area)) continue;
    if (worms >= max) { t.set({ ...t.s, wormsigns: t.s.wormsigns.filter((w) => w.area !== area), decks: { ...t.s.decks, wormsignPool: t.s.decks.wormsignPool + 1 } }); continue; }
    if (!flip(t, area)) continue;
    worms++;
    if (harvesterIn(t.s, area)) {
      const sector = AREAS[area].sector;
      if (hasCarryallForSector(t.s, sector)) { t.set(removeCarryallForSector(t.s, sector)!); saved.push({ type: 'harvester', location: area }); }
      t.set({ ...t.s, vehicles: t.s.vehicles.filter((v) => !(v.type === 'harvester' && v.location === area)) });
    }
    if (legionUnderWorm(t.s, area)) wormMeetsLegion(t, area);
  }
  t.set({ ...t.s, vehicles: [...t.s.vehicles, ...saved] });
  t.set(resolveCoriolisStorms(t.s, () => { const r = t.rollCombat(2); return { swords: r.hits, specials: r.specials }; }).state);
}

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

function rollAtreides(t: Table) {
  const r: AtreidesRoll = {};
  let extra = 0;
  for (let i = 0; i < 4; i++) { const f = t.pick(ATREIDES_FACES); if (rollCount(r, f) < ATREIDES_SLOTS_PER_RESULT) r[f] = rollCount(r, f) + 1; else extra++; }
  const TIE: ActionResult[] = ['house', 'leadership', 'strategy', 'deployment', 'mentat'];
  const freest = () => [...TIE].sort((a, b) => rollCount(r, a) - rollCount(r, b))[0];
  for (; extra > 0; extra--) { const f = freest(); r[f] = rollCount(r, f) + 1; }
  t.set(setAtreidesRoll(t.s, r));
  if (atreidesBgHeld(t.s) > 0 && canPlaceBeneGesserit(t.s)) {
    const f = TIE.find((x) => bgFaces(t.s).includes(x));
    if (f) t.set(placeBeneGesserit(t.s, f));
  }
}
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
    if (seen.has(k)) out.push(`two Legions ${k}`);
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
  const hk = new Harkonnen(t, o.brain ?? 'baron', o.choosesDice ?? true);
  const over = () => gameOutcome(t.s).winner;
  const done = (winner: GameResult['winner']): GameResult => ({ winner, rounds: t.s.round, supremacy: t.s.tracks.supremacy, gaps: t.gaps, stats: t.stats, log: t.log, final: t.s });
  const arrakeen = () => !t.s.settlements.find((x) => x.area === 'arrakeen')!.destroyed;

  for (let round = 1; round <= (o.maxRounds ?? 25); round++) {
    // 1 Draw, Vehicles. setupRound is the solo one: it also gives the Harkonnen their 2 cards.
    t.s = { ...setupRound(t.s, rng), round, phase: 'action_resolution' };
    if (t.house[0]) t.hand.push(t.house.shift()!);
    if (t.fremen[0]) t.hand.push(t.fremen.shift()!);
    const row = [...(t.s.prescienceRow ?? [])];
    const fresh = shuffle(prescienceDeck(t.s).map((c) => c.id as string), rng).slice(0, tuning.prescienceReveal);
    t.s = { ...t.s, prescienceRow: [...row, ...fresh] };
    t.tactical = t.pick(TACTICAL_CARDS).sietchId;
    // 2 Mood.
    t.pressing = t.totalGap > tuning.pressFactor * (SUPREMACY_WIN - t.s.tracks.supremacy);
    t.pressTarget = null;
    if (t.pressing) t.stats.pressRounds++;
    t.coins = { defense: tuning.defenseCoins, press: tuning.pressCoins };
    // 3 Roll.
    rollAtreides(t);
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
    t.hand = t.hand.slice(-6);
    t.set({ ...endRoundPrescience(placeTankArrivals(t.s)), vehicles: [] });
  }
  return done(null);
}
