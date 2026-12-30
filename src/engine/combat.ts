// Harkonnen combat resolution (deterministic parts): casualty application, dice count, and
// the "cease attack" rule. Dice *rolling* (random faces) is injected by the caller.
//
// Source: rulebook Battles / Remove Casualties (p25-26) + fan summary p9 Harkonnen combat
// criteria. Combat operates on revealed legions — Harkonnen deployment tokens are flipped to
// units at the start of a battle, so a legion in combat has deploymentTokens === 0.

import type { Legion, Leader, UnitType } from './state';
import { fineCombatPower } from './combatPower';
import { reserveDeltaFromCasualties, type ReserveDelta } from './reserve';

/** Max combat dice a legion can ever roll. */
export const MAX_COMBAT_DICE = 6;

/**
 * Combat dice rolled = units in the legion + planning cards discarded this round, plus the
 * defending settlement's rank when defending in a settlement. Never exceeds 6.
 * (Deployment tokens are revealed to units before combat, so they're included via `units`.)
 */
export function combatDiceCount(
  unitsInLegion: number,
  opts: { discards?: number; defendingSettlementRank?: number } = {},
): number {
  const n = unitsInLegion + (opts.discards ?? 0) + (opts.defendingSettlementRank ?? 0);
  return Math.min(MAX_COMBAT_DICE, Math.max(0, n));
}

/**
 * The Harkonnen cease attacking only when, at the start of a combat round, their combat power
 * is ≤ half the opponent's (individual-unit / fine combat power). They never retreat.
 * Returns true if the Harkonnen should keep attacking.
 */
export function harkonnenShouldContinueAttack(harkonnen: Legion, opponent: Legion): boolean {
  return fineCombatPower(harkonnen) > fineCombatPower(opponent) / 2;
}

export interface Casualties {
  /** Regular/elite/special-elite figures removed (return to deployment pool). */
  units: number;
  /** Generic leaders removed (return to pool). */
  genericLeaders: number;
  /** Named leaders removed (go to the regeneration tank). */
  namedLeaders: number;
}

function cloneLegion(l: Legion): Legion {
  return { ...l, units: { ...l.units }, leaders: l.leaders.map((x) => ({ ...x })) };
}

function totalUnits(units: Record<UnitType, number>): number {
  return units.regular + units.elite + units.special_elite;
}

/** Remove one leader, preferring generic (Bashar) so a named leader is kept last. */
function removeOneLeader(leaders: Leader[], cas: Casualties): Leader {
  const genericIdx = leaders.findIndex((l) => l.kind === 'generic');
  const idx = genericIdx >= 0 ? genericIdx : 0;
  const [removed] = leaders.splice(idx, 1);
  if (removed.kind === 'named') cas.namedLeaders++;
  else cas.genericLeaders++;
  return removed;
}

const leaderStep = (l: Leader) =>
  l.kind === 'named' ? `Remove ${l.name ?? 'named leader'} → Regeneration Tank` : 'Remove 1 Bashar → reserve';

/**
 * Collapse per-hit steps into table instructions: identical consecutive steps are merged
 * ("Swap 1 Elite → Regular" ×2 → "Swap 2 Elite → Regular").
 */
function groupSteps(steps: string[]): string[] {
  const out: { text: string; n: number }[] = [];
  for (const st of steps) {
    const last = out[out.length - 1];
    if (last && last.text === st) last.n++;
    else out.push({ text: st, n: 1 });
  }
  return out.map(({ text, n }) => (n === 1 ? text : text.replace(/\b1 /g, `${n} `).replace('Bashar', 'Bashars')));
}

/**
 * Apply `hits` to a Harkonnen legion following the solo casualty priority, one hit at a time:
 *   1. Eliminate extra leaders (Bashar first) until only 1 leader remains (named if possible).
 *   2. Replace an elite unit with a regular unit.
 *   3. Replace a Sardaukar (special elite) unit with a regular unit.
 *   4. Eliminate a regular unit — but if a leader still remains and this hit would remove the
 *      last regular, eliminate that leader instead.
 * If all units are eliminated, any surviving leaders are also removed.
 * `freeRegulars`: Regular figures left to swap in; without one the Elite is simply removed (p26).
 * Returns the resulting legion and the casualties taken.
 */
export function applyHarkonnenHits(
  legion: Legion,
  hits: number,
  freeRegulars = Infinity,
): { legion: Legion; casualties: Casualties; steps: string[] } {
  const l = cloneLegion(legion);
  const cas: Casualties = { units: 0, genericLeaders: 0, namedLeaders: 0 };
  const steps: string[] = [];
  let free = freeRegulars;
  const demote = (kind: 'elite' | 'special_elite', name: string) => {
    l.units[kind]--;
    if (free > 0) {
      l.units.regular++;
      free--;
      steps.push(`Swap 1 ${name} → 1 Regular`);
    } else {
      cas.units++;
      steps.push(`Remove 1 ${name} → reserve`);
    }
  };

  for (let h = 0; h < hits; h++) {
    if (totalUnits(l.units) === 0) break; // nothing left

    if (l.leaders.length > 1) {
      steps.push(leaderStep(removeOneLeader(l.leaders, cas))); // 1. shed extra leaders
    } else if (l.units.elite > 0) {
      demote('elite', 'Elite'); // 2. elite -> regular
    } else if (l.units.special_elite > 0) {
      demote('special_elite', 'Sardaukar'); // 3. sardaukar -> regular
    } else {
      // 4. remove a regular, unless a leader remains and this would clear the last regular.
      if (l.leaders.length > 0 && l.units.regular === 1) {
        steps.push(leaderStep(removeOneLeader(l.leaders, cas)));
      } else {
        l.units.regular--;
        free++;
        cas.units++;
        steps.push('Remove 1 Regular → reserve');
      }
    }
  }

  // If no units survive, remaining leaders are also removed.
  if (totalUnits(l.units) === 0 && l.leaders.length > 0) {
    while (l.leaders.length > 0) steps.push(leaderStep(removeOneLeader(l.leaders, cas)));
  }
  return { legion: l, casualties: cas, steps: groupSteps(steps) };
}

/**
 * Casualties of an Atreides legion (p26). For each Hit: replace an Elite or Fedaykin with a Regular
 * (or remove it when no Regular figure is free), remove a Regular, or remove a Leader. Which one is
 * the Atreides player's choice; this order keeps the most dice, and Named Leaders the longest. The
 * battle screen offers it as a suggestion, and the Muad'Dib bot plays by it.
 */
export function applyAtreidesHits(legion: Legion, hits: number, freeRegulars = Infinity): Legion {
  const units = { ...legion.units };
  let leaders = [...legion.leaders];
  let free = freeRegulars;
  for (let i = 0; i < hits && totalUnits(units) > 0; i++) {
    const naib = leaders.findIndex((x) => x.kind === 'generic');
    if (units.elite > 0 && free > 0) { units.elite--; units.regular++; free--; }
    else if (units.special_elite > 0 && free > 0) { units.special_elite--; units.regular++; free--; }
    else if (naib >= 0) leaders.splice(naib, 1);
    else if (units.regular > 0 && totalUnits(units) > 1) { units.regular--; free++; }
    else if (leaders.length > 0) leaders = leaders.slice(1);
    else if (units.regular > 0) units.regular--;
    else if (units.elite > 0) units.elite--;
    else units.special_elite--;
  }
  return { ...legion, units, leaders: totalUnits(units) > 0 ? leaders : [] };
}

/**
 * Do these losses use up exactly `hits` Hits (p26)? A legion without Units also loses its Leaders,
 * so a wiped-out legion only needs enough Hits for its Units.
 */
export function lossesMatch(before: Legion, after: Legion, hits: number, freeRegulars = Infinity): boolean {
  const demoted = before.units.elite - after.units.elite + before.units.special_elite - after.units.special_elite;
  const leaders = before.leaders.length - after.leaders.length;
  // Each Elite lost was replaced by a Regular (which may have been removed too), or simply removed
  // when no Regular was free.
  const least = Math.max(0, Math.min(demoted, freeRegulars), after.units.regular - before.units.regular);
  if (least > demoted) return false;
  const cost = (swapped: number) => demoted + before.units.regular + swapped - after.units.regular;
  if (totalUnits(after.units) === 0) return hits >= cost(least);
  return cost(least) + leaders <= hits && hits <= cost(demoted) + leaders;
}

// ---------------------------------------------------------------------------
// Battle loop (dice rolling injected — RNG for tests, player input for the app)
// ---------------------------------------------------------------------------

/** Per-side outcome of one combat roll: hits scored and shields rolled (after leader/Special
 *  abilities and Sardaukar/Fedaykin cancellation, which the provider accounts for). */
export interface RollResult {
  hits: number;
  shields: number;
}

/**
 * Rolls one combat round. `attackerDice`/`defenderDice` are how many dice each side rolls;
 * returns each side's hits & shields. For the app, the player enters their physical dice; for
 * tests, inject a deterministic function.
 */
export type DiceProvider = (
  round: number,
  attackerDice: number,
  defenderDice: number,
) => { attacker: RollResult; defender: RollResult };

export interface BattleContext {
  /** Attacking legion — either faction (the Harkonnen AI, or the Atreides player attacking). */
  attacker: Legion;
  /** Defending legion (the opposite faction). */
  defender: Legion;
  /** Rank of the settlement/sietch the defender occupies (extra defender dice + continue cost). */
  defenderSettlementRank?: number;
  /** First-round Surprise Attack: the attacker adds 1 Special result to that roll (p24) — not a die. */
  surprise?: boolean;
  /** Harkonnen reinforcement cards available to discard for extra dice. */
  reinforcements?: number;
  /** Landsraad ban active → Harkonnen cannot discard reinforcements for dice. */
  landsraadBan?: boolean;
  /** First-round cap on the Harkonnen's combat dice (Battle Language: "in the first round, your
   *  opponent cannot roll more than 4 Combat dice"). */
  harkonnenRound1Cap?: number;
  /** Regular figures off the board when the battle starts: what an Elite can be replaced with. */
  freeRegulars?: Partial<Record<Legion['faction'], number>>;
}

export interface BattleResult {
  attacker: Legion;
  defender: Legion;
  rounds: number;
  /** 'attacker_won' (defender eliminated), 'defender_survived' (Harkonnen ceased), or 'attacker_eliminated'. */
  outcome: 'attacker_won' | 'defender_survived' | 'attacker_eliminated';
  reinforcementsUsed: number;
  /** Harkonnen casualties to fold back into the reserve (units/bashars returned, named → tank). */
  harkonnenReserveDelta: ReserveDelta;
}

const liveUnits = (l: Legion) => l.units.regular + l.units.elite + l.units.special_elite + l.deploymentTokens;
const eliminated = (l: Legion) => liveUnits(l) === 0 && l.leaders.length === 0;

// ---------------------------------------------------------------------------
// Stepwise battle (drives one round at a time — for an interactive UI). The whole-battle
// `resolveBattle` below is a thin loop over these, so both share one set of combat rules.
// ---------------------------------------------------------------------------

export type BattleStatus = 'ongoing' | 'attacker_won' | 'defender_survived' | 'attacker_eliminated';

/** A battle paused between rounds. Pure data — every helper returns a new session. */
export interface BattleSession {
  ctx: BattleContext;
  attacker: Legion;
  defender: Legion;
  rounds: number;
  /** Reinforcement cards still available to discard. */
  reinforcements: number;
  reinforcementsUsed: number;
  status: BattleStatus;
  /** The Hit an Atreides attacker owes to press on at a settlement was paid for this round (index). */
  paidRound?: number;
  /** What each side lost, in order, for the table instructions and the log. */
  losses?: BattleLoss[];
}

/** One side's casualties at one moment of a battle. */
export interface BattleLoss {
  round: number;
  /** The combat roll, or the price of attacking a settlement for another round. */
  why: 'roll' | 'continue';
  hits: number;
  before: Legion;
  after: Legion;
}

/** Dice each side rolls in the upcoming round (plus what the Harkonnen are spending). */
export interface RoundSetup {
  attackerDice: number;
  defenderDice: number;
  /** Reinforcement cards the Harkonnen discard this round to reach 6 dice. */
  discards: number;
  /** First-round surprise bonus is in effect. */
  surprise: boolean;
  /** The most dice the Harkonnen may roll this round (6, or a first-round card cap). */
  harkonnenCap: number;
}

/** Outcome once the defender is eliminated: 'attacker_won', etc. (the cease check runs each round). */
function evalStatus(attacker: Legion, defender: Legion): BattleStatus {
  // "If both Legions are destroyed, nobody wins the battle" (p26).
  if (eliminated(attacker)) return 'attacker_eliminated';
  if (eliminated(defender)) return 'attacker_won';
  // The auto-cease criterion is Mahdi AI behavior: it only governs HARKONNEN attacks. A player
  // (Atreides) attacker decides each round whether to continue — see `ceaseAttack`.
  if (attacker.faction === 'harkonnen' && !harkonnenShouldContinueAttack(attacker, defender)) {
    return 'defender_survived';
  }
  return 'ongoing';
}

/** The losses `hits` cause: the Harkonnen priority (p41), or a suggestion for the Atreides player. */
export function suggestedLosses(legion: Legion, hits: number, freeRegulars = Infinity): Legion {
  return legion.faction === 'harkonnen' ? applyHarkonnenHits(legion, hits, freeRegulars).legion : applyAtreidesHits(legion, hits, freeRegulars);
}

/** Regular figures off the board right now, for one side of a battle. */
export function freeRegularsNow(session: BattleSession, faction: Legion['faction']): number {
  const start = session.ctx.freeRegulars?.[faction];
  if (start === undefined) return Infinity;
  const [was, now] = session.ctx.attacker.faction === faction ? [session.ctx.attacker, session.attacker] : [session.ctx.defender, session.defender];
  return Math.max(0, start + was.units.regular - now.units.regular);
}
const lossesFor = (session: BattleSession, l: Legion, hits: number) => suggestedLosses(l, hits, freeRegularsNow(session, l.faction));

/**
 * Attacking a defended settlement, the attacker pays 1 Hit to CONTINUE the battle, before every
 * round after the first (ceasing instead costs nothing). Solo exception (p41): "The Harkonnens do
 * not need to take 1 Hit to continue the battle when attacking a Sietch when playing solo" — so
 * only an Atreides attacker ever pays.
 */
export function continueCostDue(session: BattleSession): boolean {
  return (
    session.status === 'ongoing' && !!session.ctx.defenderSettlementRank && session.rounds > 0 &&
    session.ctx.attacker.faction === 'atreides' && session.paidRound !== session.rounds
  );
}

/** Take that Hit. `survivors`: what the player keeps (the suggested losses otherwise). */
export function payToContinue(session: BattleSession, survivors?: Legion): BattleSession {
  if (!continueCostDue(session)) return session;
  const attacker = survivors ?? lossesFor(session, session.attacker, 1);
  return {
    ...session,
    attacker,
    paidRound: session.rounds,
    losses: [...(session.losses ?? []), { round: session.rounds + 1, why: 'continue', hits: 1, before: session.attacker, after: attacker }],
    status: evalStatus(attacker, session.defender),
  };
}

/** The Hits that get through each side's shields. */
export function roundHits(r: RollOutcome): { onAttacker: number; onDefender: number } {
  return {
    onAttacker: Math.max(0, r.defender.hits - r.attacker.shields),
    onDefender: Math.max(0, r.attacker.hits - r.defender.shields),
  };
}

/** The (player) attacker chooses to stop: the battle ends, survivors keep their positions. */
export function ceaseAttack(session: BattleSession): BattleSession {
  if (session.status !== 'ongoing') return session;
  return { ...session, status: 'defender_survived' };
}

/** Open a battle. The status reflects an immediate decision (e.g. the Harkonnen never engage). */
export function beginBattle(ctx: BattleContext): BattleSession {
  return {
    ctx,
    attacker: ctx.attacker,
    defender: ctx.defender,
    rounds: 0,
    reinforcements: ctx.reinforcements ?? 0,
    reinforcementsUsed: 0,
    status: evalStatus(ctx.attacker, ctx.defender),
  };
}

/** How many dice each side rolls in `session`'s next round (and the Harkonnen discard plan). */
export function battleRoundSetup(session: BattleSession): RoundSetup {
  const { ctx } = session;
  const attUnits = liveUnits(session.attacker);
  const defUnits = liveUnits(session.defender);
  const harkAttacking = ctx.attacker.faction === 'harkonnen';
  // Reinforcement discards are a Harkonnen-AI mechanic and apply to WHICHEVER side the bot is
  // fighting on (solo criteria: "If a battle starts and there are cards in the reinforcements
  // deck, during each round of the battle, discard as many cards … as necessary for the
  // Harkonnens to reach 6 combat dice") — blocked by the Landsraad ban.
  // A first-round cap (Battle Language) limits what they may roll, so they only discard up to it.
  const harkonnenCap =
    session.rounds === 0 && ctx.harkonnenRound1Cap != null ? Math.min(MAX_COMBAT_DICE, ctx.harkonnenRound1Cap) : MAX_COMBAT_DICE;
  let discards = 0;
  if (!ctx.landsraadBan && session.reinforcements > 0) {
    const harkBase = harkAttacking
      ? combatDiceCount(attUnits)
      : combatDiceCount(defUnits, { defendingSettlementRank: ctx.defenderSettlementRank });
    discards = Math.max(0, Math.min(session.reinforcements, harkonnenCap - harkBase));
  }
  const surprise = !!ctx.surprise && session.rounds === 0;
  // A Surprise Attack adds a Special *result*, not a die (p24): see withSurprise in combatRoll.
  let attackerDice = combatDiceCount(attUnits, { discards: harkAttacking ? discards : 0 });
  let defenderDice = combatDiceCount(defUnits, {
    defendingSettlementRank: ctx.defenderSettlementRank,
    discards: harkAttacking ? 0 : discards,
  });
  if (harkAttacking) attackerDice = Math.min(attackerDice, harkonnenCap);
  else defenderDice = Math.min(defenderDice, harkonnenCap);
  return { attackerDice, defenderDice, discards, surprise, harkonnenCap };
}

/**
 * Apply one round's roll and return the next session. No-op once the battle is over. The Harkonnen
 * follow their casualty priority; `survivors` is what the Atreides player chose to keep of their
 * legion (the suggested losses otherwise). An unpaid Hit for continuing is taken first.
 */
export function resolveBattleRound(battle: BattleSession, r: RollOutcome, survivors?: Legion): BattleSession {
  const session = payToContinue(battle);
  if (session.status !== 'ongoing') return session;
  const { discards } = battleRoundSetup(session);
  const { onAttacker, onDefender } = roundHits(r);
  const after = (l: Legion, hits: number) => (survivors && l.faction === survivors.faction ? survivors : lossesFor(session, l, hits));
  const attacker = after(session.attacker, onAttacker);
  const defender = after(session.defender, onDefender);
  const round = session.rounds + 1;

  return {
    ...session,
    attacker,
    defender,
    rounds: round,
    reinforcements: session.reinforcements - discards,
    reinforcementsUsed: session.reinforcementsUsed + discards,
    losses: [
      ...(session.losses ?? []),
      { round, why: 'roll', hits: onAttacker, before: session.attacker, after: attacker },
      { round, why: 'roll', hits: onDefender, before: session.defender, after: defender },
    ],
    status: evalStatus(attacker, defender),
  };
}

/** The Harkonnen reserve replenishment for the casualties taken so far in `session` — computed
 *  from whichever side is the Harkonnen (they can be the defender when the Atreides attack). */
export function battleReserveDelta(session: BattleSession): ReserveDelta {
  if (session.ctx.attacker.faction === 'harkonnen') {
    return reserveDeltaFromCasualties(session.ctx.attacker, session.attacker);
  }
  return reserveDeltaFromCasualties(session.ctx.defender, session.defender);
}

/** Per-round roll once shields/leaders are resolved (see combatRoll.resolveCombatRoll). */
interface RollOutcome {
  attacker: RollResult;
  defender: RollResult;
}

/**
 * Resolve a full battle of the Harkonnen attacking an Atreides legion. The Harkonnen never
 * retreat and cease only when their fine combat power drops to ≤ half the defender's (checked at
 * the start of each round). Dice are produced by the injected `roll` provider. Reinforcement
 * cards are spent to bring the Harkonnen to 6 dice each round (unless the Landsraad ban is active).
 */
export function resolveBattle(ctx: BattleContext, roll: DiceProvider): BattleResult {
  let session = beginBattle(ctx);
  for (;;) {
    session = payToContinue(session);
    if (session.status !== 'ongoing') break;
    const setup = battleRoundSetup(session);
    const r = roll(session.rounds, setup.attackerDice, setup.defenderDice);
    session = resolveBattleRound(session, r);
  }
  return {
    attacker: session.attacker,
    defender: session.defender,
    rounds: session.rounds,
    outcome: session.status as BattleResult['outcome'],
    reinforcementsUsed: session.reinforcementsUsed,
    harkonnenReserveDelta: battleReserveDelta(session),
  };
}
