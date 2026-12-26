// Muad'Dib at a real table: the player is the Harkonnen, the app runs the Atreides.
//
// The bot's code (bot.ts, cards.ts) runs straight through and asks for whatever it cannot know: a
// token's hidden side, a die roll. Here each piece of work is a JOB that is replayed from its start
// with the answers given so far. The first unanswered question stops it; the player answers; it is
// replayed one step further. So the app plays exactly the bot the simulator measured, and Undo and
// saving need nothing special: a job is just its answers.

import { ADJACENCY, AREAS } from '../board';
import { FREMEN_ALLY_CARDS, HOUSE_ATREIDES_CARDS } from '../atreidesCards';
import { fillHarkonnenPool } from '../figureBudget';
import { legalMoveDestinations } from '../moveTargets';
import { moveLegionUnits, type MoveUnits } from '../applyAction';
import { canTroopTransport, withinAttackReach } from '../movement';
import { scoutingBanned } from '../imperiumBans';
import { newGameState } from '../newGame';
import { endTurnTanks } from '../regenTank';
import { shuffle, SUPREMACY_WIN } from '../round';
import { BOTTOM_ROW, harkonnenDiceAvailable, KEEP_COST, RAISE_COST, TOP_ROW, totalHarvesterSpice } from '../spiceMustFlow';
import { removeOrnithopterForSector } from '../vehiclePlacement';
import { gameOutcome } from '../victory';
import { unitCount, type ActionResult, type Faction, type GameState, type ImperiumPower, type Legion } from '../state';
import { freeClaims, muaddibTurn } from './bot';
import { describeChange, legionChange, type Line } from './describe';
import { assignRoll, endRound, enterWormsign, hazards, startRound } from './round';
import { at, COMPONENTS_V1, harvesterIn, legions, mulberry32, sietchAt, stationAt, Table, type Ask } from './table';

export type Job =
  | { kind: 'turn' }
  | { kind: 'battle'; from: string; to: string; surprise: boolean }
  /** Your Legion walked onto a Wormsign. */
  | { kind: 'wormsign'; area: string }
  /** Your free Action: remove 1 Ornithopter to look under a Sietch and its tokens (p19). */
  | { kind: 'scout'; area: string }
  | { kind: 'hazards' }
  | { kind: 'end' };
export type Stage = 'setup' | 'round' | 'bot' | 'you' | 'hazards' | 'spice' | 'end' | 'over';

/** The bot's side of the table that GameState has no place for. */
interface BotPieces {
  hand: string[];
  house: string[];
  fremen: string[];
  supply: number;
  inPlay: string[];
  coins: { defense: number; press: number };
  pressing: boolean;
  pressTarget: string | null;
  tactical: string;
  /** The player's unused dice. */
  hkPool: ActionResult[];
  forcedHk: ActionResult | null;
}
export interface MuadGame {
  stage: Stage;
  /** Fixes the bot's own shuffles, so a replay always comes out the same. */
  seed: number;
  bot: BotPieces;
  job: Job | null;
  answers: unknown[];
  /** The app drew the bot's Secret Objective and keeps it hidden. */
  secret?: boolean;
}

class NeedAnswer extends Error {
  constructor(readonly question: Ask) { super(`needs ${question.kind}`); }
}

const KEYS = ['hand', 'house', 'fremen', 'supply', 'coins', 'pressing', 'pressTarget', 'tactical', 'hkPool', 'forcedHk'] as const;
/** Take back the solo garrison gift (p38: 2 tokens when a Legion leaves its Settlement), which a player
 *  does not get. Nothing else adds Harkonnen tokens, so any that appeared, or that stand where a whole
 *  Legion just left (`moved`), are that gift. */
const noGift = (before: GameState, s: GameState, moved?: { from: string; to: string }): GameState => {
  const size = (x: GameState, area: string) => { const l = at(x, 'harkonnen', area); return l ? unitCount(l) : 0; };
  const allLeft = !!moved && size(s, moved.to) - size(before, moved.to) === size(before, moved.from);
  const gift = (l: Legion) =>
    l.faction === 'harkonnen' && l.deploymentTokens > 0 && unitCount(l) === l.deploymentTokens && l.leaders.length === 0 &&
    (l.deploymentTokens > (at(before, 'harkonnen', l.area)?.deploymentTokens ?? 0) || (allLeft && l.area === moved!.from));
  return { ...s, legions: s.legions.filter((l) => !gift(l)) };
};

/** A Table whose unknowns are answered by the player. */
export class LiveTable extends Table {
  lines: Line[] = [];
  private used = 0;
  constructor(s: GameState, private readonly answers: readonly unknown[] = []) {
    super(fillHarkonnenPool(s), mulberry32(s.muad!.seed));
    const b = structuredClone(s.muad!.bot);
    for (const k of KEYS) (this as Record<string, unknown>)[k] = b[k];
    this.inPlay = new Set(b.inPlay);
    this.tokenBag = [];
  }
  pieces(): BotPieces {
    const b = Object.fromEntries(KEYS.map((k) => [k, this[k]])) as unknown as BotPieces;
    return structuredClone({ ...b, inPlay: [...this.inPlay] });
  }
  override ask<T>(q: Ask): T {
    if (this.used >= this.answers.length) throw new NeedAnswer(q);
    return this.answers[this.used++] as T;
  }
  override say(text: string, areas: string[] = []) { this.lines.push({ text, areas }); }
  override set(next: GameState, told?: GameState) {
    const before = told ?? this.s;
    const had = new Set(this.inPlay);
    // The player holds their own cards, so the solo Reinforcements deck stays empty.
    super.set({ ...(told ? noGift(told, next) : next), decks: { ...next.decks, reinforcements: 0 } });
    this.lines.push(...describeChange(before, this.s));
    for (const x of supremacyNews(before.tracks.supremacy, this.s.tracks.supremacy)) this.say(x);
    for (const n of this.inPlay) if (!had.has(n) && n !== "Paul-Muad'Dib" && n !== 'Reverend Mother Jessica') this.say(`${n} enters play for the bot.`);
  }
  override drawToken(area: string) {
    const got = super.drawToken(area);
    this.say('Take the flipped token out of the game.', [area]);
    return got;
  }
  override sureStrike() { return { hits: 0, shields: 0, specials: 0 }; }
  override yourLosses(l: Legion, n: number) {
    const after = super.yourLosses(l, n);
    this.lines.push(...legionChange(l, after));
    return after;
  }
  override botLosses(l: Legion, n: number) {
    const after = super.botLosses(l, n);
    this.lines.push(...legionChange(l, after));
    return after;
  }
  override leaveOneBehind(f: Faction, home: string, to: string, before: GameState) {
    if (f === 'atreides') super.leaveOneBehind(f, home, to, before);
  }
  override followIn(f: Faction, from: string, to: string) {
    const l = at(this.s, f, from);
    if (!l || unitCount(l) === 0) return;
    if (f === 'harkonnen') {
      if (!this.ask<boolean>({ kind: 'yesno', area: to, text: 'The bot retreated. Do you advance into the Area?', yes: 'Advance', no: 'Stay' })) return;
    } else if (!(stationAt(this.s, to) || harvesterIn(this.s, to)) || (sietchAt(this.s, from) && unitCount(l) < 2)) return;
    const before = this.s;
    if (f === 'atreides' && harvesterIn(this.s, to)) this.turn.harvesters++;
    this.set(noGift(before, moveLegionUnits(this.s, f, from, to, { units: l.units, deploymentTokens: l.deploymentTokens, leaderIndices: l.leaders.map((_, i) => i) })));
    if (f === 'atreides') { if (sietchAt(this.s, from)) this.leaveOneBehind(f, from, to, before); this.arrive(to); }
  }
}

function work(t: LiveTable, job: Job) {
  switch (job.kind) {
    case 'turn': muaddibTurn(t); break;
    case 'battle':
      if (!(ADJACENCY[job.from] ?? []).includes(job.to)) t.set(removeOrnithopterForSector(t.s, AREAS[job.from].sector) ?? t.s);
      t.battle('harkonnen', job.from, job.to, { surprise: job.surprise });
      enterWormsign(t, job.to);
      break;
    case 'wormsign': enterWormsign(t, job.area); break;
    case 'scout': {
      t.set(removeOrnithopterForSector(t.s, AREAS[job.area].sector) ?? t.s);
      const si = sietchAt(t.s, job.area);
      if (si && !si.revealed) {
        const rank = t.rankOf(si.area);
        t.set({ ...t.s, sietches: t.s.sietches.map((x) => (x.area === si.area ? { ...x, revealed: true, rank } : x)) });
      }
      t.revealTokens(job.area);
      break;
    }
    case 'hazards': hazards(t); break;
    case 'end': freeClaims(t, 'end'); break;
  }
}

export interface Run {
  /** The board as far as the job got. */
  s: GameState;
  lines: Line[];
  /** What it is waiting for; null when the job is complete. */
  question: Ask | null;
  /** The step of the bot's turn (1–8), for a 'turn' job. */
  step: string;
  table: LiveTable;
}
/** Replay the current job with the answers so far. */
export function runJob(s: GameState): Run {
  const t = new LiveTable(s, s.muad!.answers);
  let question: Ask | null = null;
  try {
    if (s.muad!.job) work(t, s.muad!.job);
  } catch (e) {
    if (!(e instanceof NeedAnswer)) throw e;
    question = e.question;
  }
  return { s: { ...t.s, muad: s.muad }, lines: t.lines, question, step: t.trying, table: t };
}

const withMuad = (s: GameState, m: Partial<MuadGame>): GameState => ({ ...s, muad: { ...s.muad!, ...m } });
const start = (s: GameState, stage: Stage, job: Job | null): GameState => withMuad(s, { stage, job, answers: [] });
export const answer = (s: GameState, a: unknown): GameState => withMuad(s, { answers: [...s.muad!.answers, a] });

export const winner = (s: GameState): 'harkonnen' | 'atreides' | null => (s.muad?.stage === 'over' ? gameOutcome(s).winner : null);

/** Take a finished job's result and go where the round goes next. */
export function finishJob(s: GameState): GameState {
  const m = s.muad!;
  const r = runJob(s);
  if (!m.job || r.question) return s;
  let out = withMuad(r.s, { bot: r.table.pieces(), seed: (m.seed * 48271 + 11) % 2147483647, job: null, answers: [] });
  const has = (area: string, x: GameState) => !x.settlements.find((y) => y.area === area)?.destroyed;
  const won = gameOutcome(out).winner;
  // The Harkonnen win the moment they reach 10; the bot at the round end, or by destroying Arrakeen (p27).
  if (won === 'harkonnen' || (won === 'atreides' && (m.job.kind === 'end' || (has('arrakeen', s) && !has('arrakeen', out))))) return start(out, 'over', null);
  switch (m.job.kind) {
    case 'turn': return out.muad!.bot.hkPool.length > 0 ? start(out, 'you', null) : toHazards(out);
    case 'battle': case 'wormsign': case 'scout': return start(out, 'you', null);
    case 'hazards': return start({ ...out, phase: 'spice_harvesting' }, 'spice', null);
    case 'end': {
      const t = new LiveTable(out);
      endRound(t);
      out = withMuad(t.s, { bot: t.pieces() });
      return beginRound(out, s.round + 1);
    }
  }
}
const toHazards = (s: GameState) => start({ ...s, phase: 'desert_hazards' }, 'hazards', { kind: 'hazards' });

// --- Setting up and starting a round -----------------------------------------------------------

export function newMuadGame(seed: number): GameState {
  const rng = mulberry32(seed);
  const ids = (cs: readonly { id: string; copies?: number }[]) => shuffle(cs.flatMap((c) => Array.from({ length: c.copies ?? 1 }, () => c.id)), rng);
  return {
    ...newGameState(),
    muad: {
      stage: 'setup', seed, job: null, answers: [],
      bot: {
        hand: [], house: ids(HOUSE_ATREIDES_CARDS), fremen: ids(FREMEN_ALLY_CARDS), supply: 8,
        inPlay: ['Paul Atreides', 'Lady Jessica', 'Stilgar'],
        coins: { defense: 0, press: 0 }, pressing: false, pressTarget: null, tactical: '', hkPool: [], forcedHk: null,
      },
    },
  };
}
/** The app draws the bot's objective and hides it: 3, 5 and 10 in some order, as on the cards seen so far. */
export function secretObjective(s: GameState): GameState {
  const deck = COMPONENTS_V1.objectives;
  return withMuad({ ...s, atreidesObjective: [...deck[Math.floor(mulberry32(s.muad!.seed + 7)() * deck.length)]] }, { secret: true });
}
/** Deal the bot's cards for a round; the player places Vehicles and enters the dice next. */
export function beginRound(s: GameState, round: number): GameState {
  const t = new LiveTable(s);
  startRound(t, round);
  // startRound's solo gifts to the Harkonnen: their Vehicles and cards are the player's own business here.
  const next: GameState = { ...t.s, vehicles: [], decks: { ...t.s.decks, reinforcements: 0 }, targetSietchId: null, harvestingSector: null };
  return start(withMuad(next, { bot: { ...t.pieces(), hkPool: [], forcedHk: null }, seed: (s.muad!.seed * 48271 + 11) % 2147483647 }), 'round', null);
}
/** Both rolls are in: the bot takes the first turn. */
export function beginActions(s: GameState, botFaces: readonly ActionResult[], yours: readonly ActionResult[]): GameState {
  const t = new LiveTable(s);
  assignRoll(t, botFaces);
  t.hkPool = [...yours];
  return start(withMuad(t.s, { bot: t.pieces() }), 'bot', { kind: 'turn' });
}
export const yourDiceAvailable = (s: GameState) => harkonnenDiceAvailable(s);

// --- The player's turn -------------------------------------------------------------------------

const zones = (s: GameState) => s.vehicles.filter((v) => v.type === 'ornithopter').map((v) => v.location);
const ornis = (s: GameState, area: string) => zones(s).length > 0 && canTroopTransport(AREAS[area].sector, zones(s));

/** Areas a Harkonnen Legion may move to by the two-player rules (impassable borders need a Troop-Transport). */
export const yourMoves = (s: GameState, l: Legion): Set<string> =>
  new Set([...legalMoveDestinations(s, l)].filter((a) => ((ADJACENCY[l.area] ?? []).includes(a) || ornis(s, l.area)) && !sietchAt(s, a)));
export function moveYours(s: GameState, from: string, to: string, m: MoveUnits): GameState {
  let next = noGift(s, moveLegionUnits(s, 'harkonnen', from, to, m), { from, to });
  if (!(ADJACENCY[from] ?? []).includes(to)) next = removeOrnithopterForSector(next, AREAS[from].sector) ?? next;
  return next.wormsigns.some((w) => w.area === to) ? start(next, 'you', { kind: 'wormsign', area: to }) : next;
}
/** What a Legion can attack: bot Legions and Sietches next door, or one Troop-Transport away. */
export function yourTargets(s: GameState, from: string): string[] {
  const l = at(s, 'harkonnen', from);
  if (!l || unitCount(l) === 0) return [];
  const prey = new Set([...legions(s, 'atreides').map((x) => x.area), ...s.sietches.filter((x) => !x.destroyed).map((x) => x.area)]);
  return [...prey].filter((a) => a !== from && ((ADJACENCY[from] ?? []).includes(a) || (ornis(s, from) && withinAttackReach(from, a, true))));
}
export const yourAttackers = (s: GameState): string[] => legions(s, 'harkonnen').map((l) => l.area).filter((a) => yourTargets(s, a).length > 0);
export const attackYours = (s: GameState, from: string, to: string, surprise: boolean) => start(s, 'you', { kind: 'battle', from, to, surprise });

/** Hidden bot pieces an Ornithopter can scout: a facedown Sietch or tokens in a connected Sector. */
export const scoutable = (s: GameState, area: string): boolean =>
  !scoutingBanned(s.spice.activeBans) && ornis(s, area) && (sietchAt(s, area)?.revealed === false || (at(s, 'atreides', area)?.deploymentTokens ?? 0) > 0);
export const scout = (s: GameState, area: string) => start(s, 'you', { kind: 'scout', area });

/** What a step on the Supremacy track brings (rulebook p10, p33), told to the Harkonnen player. */
export function supremacyNews(before: number, after: number): string[] {
  const NEWS: [number, string][] = [
    [1, 'Thufir Hawat enters play for you.'],
    [4, 'The bot takes 1 Bene Gesserit token from the reserve.'],
    [6, 'Feyd-Rautha enters play for you. Remove Beast Rabban from the game.'],
    [7, 'The bot takes 1 Bene Gesserit token from the reserve.'],
  ];
  return NEWS.filter(([at]) => before < at && after >= at).map(([, x]) => x);
}

/** The player is done: a die is spent, their tank moves, and the bot goes next. */
export function endYourTurn(s: GameState, face: ActionResult): GameState {
  const b = s.muad!.bot;
  const i = b.hkPool.indexOf(face);
  if (i < 0) return s;
  const hkPool = b.hkPool.filter((_, k) => k !== i);
  const next = withMuad(endTurnTanks({ ...s, harkonnenDiceUsed: (s.harkonnenDiceUsed ?? 0) + 1 }, 'harkonnen'), { bot: { ...b, hkPool, forcedHk: null } });
  if (next.tracks.supremacy >= SUPREMACY_WIN) return start(next, 'over', null);
  return hkPool.length > 0 ? start(next, 'bot', { kind: 'turn' }) : toHazards(next);
}

// --- Spice (rulebook p21) ----------------------------------------------------------------------

export interface SpicePlan { markers: Record<ImperiumPower, 'raise' | 'keep' | 'fall'>; supremacy: boolean }
export const spiceIncome = (s: GameState) =>
  s.spice.spiceReserve + totalHarvesterSpice(s.vehicles.filter((v) => v.type === 'harvester').map((v) => ({ deep: !!AREAS[v.location]?.deep })));
const SUPREMACY_SPICE = 3;
export const spiceCost = (p: SpicePlan) =>
  Object.values(p.markers).reduce((n, x) => n + (x === 'raise' ? RAISE_COST : x === 'keep' ? KEEP_COST : 0), 0) + (p.supremacy ? SUPREMACY_SPICE : 0);
export function spendSpice(s: GameState, p: SpicePlan): GameState {
  const left = spiceIncome(s) - spiceCost(p);
  if (left < 0 || (p.supremacy && s.tracks.supremacy > 5)) return s;
  const markers = { ...s.spice.markers };
  const bans: ImperiumPower[] = [];
  for (const k of Object.keys(markers) as ImperiumPower[]) {
    if (p.markers[k] === 'raise') markers[k] = Math.max(TOP_ROW, markers[k] - 1);
    if (p.markers[k] === 'fall') markers[k] = Math.min(BOTTOM_ROW, markers[k] + 1);
    if (p.markers[k] === 'fall' || markers[k] === BOTTOM_ROW) bans.push(k);
  }
  const next: GameState = {
    ...s, phase: 'end', vehicles: s.vehicles.filter((v) => v.type !== 'harvester'),
    tracks: { ...s.tracks, supremacy: s.tracks.supremacy + (p.supremacy ? 1 : 0) },
    spice: { markers, activeBans: bans, spiceReserve: left > 0 ? 1 : 0 },
  };
  return next.tracks.supremacy >= SUPREMACY_WIN ? start(next, 'over', null) : start(next, 'end', { kind: 'end' });
}
