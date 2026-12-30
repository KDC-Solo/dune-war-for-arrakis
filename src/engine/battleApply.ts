// Commit a finished stepwise battle (combat.ts BattleSession) back into the full GameState:
// replace/remove the two legions, replenish the Harkonnen reserve from casualties, spend the
// reinforcement cards used, and destroy a sietch whose Atreides defenders were wiped out.
//
// Pure: returns a new state. Combat rules live in combat.ts; this only maps the result onto state.

import type { GameState, Legion } from './state';
import { emptyLegion } from './state';
import { battleReserveDelta, type BattleSession } from './combat';
import { applyReserveDelta } from './reserve';
import { lostNamedLeaders, sendToTank } from './regenTank';
import { moveLegionUnits, upsertLegion, tokenPoolShortNote } from './applyAction';
import { ADJACENCY } from './board';
import { legalMoveDestinations } from './moveTargets';
import { syncTokenPool } from './revealTokens';
import { areaLabel } from './describeArea';
import { SUPREMACY_WIN, TACTICAL_CARDS, shuffle, reselectTargetSietch } from './round';

const isEmpty = (l: Legion) =>
  l.units.regular + l.units.elite + l.units.special_elite + l.deploymentTokens === 0 && l.leaders.length === 0;

/** Replace the matching legion (same faction + area) with `next`, or drop it if `next` is empty. */
function replaceLegion(legions: Legion[], faction: Legion['faction'], area: string, next: Legion): Legion[] {
  const out: Legion[] = [];
  for (const l of legions) {
    if (l.faction === faction && l.area === area) {
      if (!isEmpty(next)) out.push(next);
    } else {
      out.push(l);
    }
  }
  return out;
}

export interface CommitBattleResult {
  state: GameState;
  note: string;
}

/**
 * Fold a resolved battle into the game state. The attacker is always Harkonnen and the defender
 * Atreides (Mahdi solo). If the defender is eliminated in a sietch, that sietch is destroyed (and
 * cleared as the current target). Reinforcement cards used are removed from the deck and the
 * Harkonnen reserve is replenished with the attacker's casualties.
 * `stay`: the victorious Atreides remain where they were (p26) — a settlement then stands, and a
 * harvester or testing station there is left alone.
 */
export function commitBattle(s: GameState, session: BattleSession, rng: () => number = Math.random, stay = false): CommitBattleResult {
  const atk = session.ctx.attacker;
  const def = session.ctx.defender;
  const hkAttacking = atk.faction === 'harkonnen';

  let legions = replaceLegion(s.legions, atk.faction, atk.area, session.attacker);
  legions = replaceLegion(legions, def.faction, def.area, session.defender);

  const defenderWiped = isEmpty(session.defender);

  // Battles are fought from adjacent areas (rulebook p26): on a cease, "the surviving figures of
  // both players remain in the Areas where they were at the start of the battle" — the attacker
  // only ADVANCES into the defender's area after a victory. (When ctx areas are equal — legacy
  // co-located flows — the advance is a no-op.)
  const advanceNotes: string[] = [];
  let vehicles = s.vehicles;
  let advanced = false;
  const stays = stay && !hkAttacking;
  if (session.status === 'attacker_won' && atk.area !== def.area && !isEmpty(session.attacker) && !stays) {
    advanced = true;
    // Merge with any friendly legion already in the taken area (legacy saves / manual edits) —
    // one legion per faction per area is a state invariant.
    const advancing = legions.find((l) => l.faction === atk.faction && l.area === atk.area);
    if (advancing) {
      legions = upsertLegion(
        legions.filter((l) => l !== advancing),
        { ...advancing, area: def.area },
      );
    }
    // Solo garrison rule (Harkonnen only): fully leaving a live settlement drops 2 tokens there.
    if (hkAttacking && s.settlements.some((st) => st.area === atk.area && !st.destroyed)) {
      // Pool after this battle's reveals (tokens revealed in combat go back to the pool).
      const dropped = Math.min(2, syncTokenPool({ ...s, legions }).harkonnenReserve.deploymentTokens);
      if (dropped > 0) {
        legions = [...legions, { ...emptyLegion(atk.faction, atk.area), deploymentTokens: dropped }];
        advanceNotes.push(`${dropped} garrison token${dropped === 1 ? '' : 's'} left in ${areaLabel(atk.area)}.`);
      }
      if (dropped < 2) advanceNotes.push(tokenPoolShortNote(2 - dropped));
    }
    if (hkAttacking && s.wormsigns.some((w) => w.area === def.area)) {
      advanceNotes.push('The advance enters a wormsign: flip it now and tap what it shows (the area opens for it).');
    }
    // A victorious Atreides legion advancing into an area with a harvester removes it (rulebook).
    if (!hkAttacking && vehicles.some((v) => v.type === 'harvester' && v.location === def.area)) {
      vehicles = vehicles.filter((v) => !(v.type === 'harvester' && v.location === def.area));
      advanceNotes.push(`The harvester in ${areaLabel(def.area)} is destroyed.`);
    }
    // Advancing into an untaken testing station takes it (rulebook): the symbol is on the
    // physical token, so the player flips it and records the marker in the Atreides sheet.
    if (!hkAttacking && s.testingStations.some((t) => t.area === def.area && !t.revealed)) {
      advanceNotes.push(
        `The advance reaches the ${areaLabel(def.area)} testing station — flip its token and pick the marker it advances (Atreides sheet).`,
      );
    }
  }

  let sietches = s.sietches;
  let targetSietchId = s.targetSietchId;
  let tracks = s.tracks;
  let destroyedSietch = false;
  let destroyedSietchRank = 0;
  // Only a won battle destroys it (p27): nobody wins when both legions fall (p26).
  if (defenderWiped && def.faction === 'atreides' && !isEmpty(session.attacker)) {
    sietches = s.sietches.map((si) =>
      si.area === def.area && !si.destroyed
        ? ((destroyedSietch = true), (destroyedSietchRank = si.rank ?? 0), { ...si, destroyed: true, revealed: true })
        : si,
    );
    // A destroyed Target Sietch is replaced at once (solo p37): draw tactical cards until one
    // shows a different sector from the harvesting sector and a sietch still in play.
    if (destroyedSietch && targetSietchId === def.area) {
      const gone = (id: string) => id === def.area || s.sietches.some((x) => x.area === id && x.destroyed);
      targetSietchId = s.harvestingSector
        ? reselectTargetSietch(shuffle(TACTICAL_CARDS, rng), s.harvestingSector, gone)
        : null;
      if (targetSietchId) advanceNotes.push(`New target sietch drawn: ${areaLabel(targetSietchId)}.`);
    }
    // A destroyed sietch immediately scores supremacy equal to its rank (rulebook p27).
    if (destroyedSietch && destroyedSietchRank > 0) {
      tracks = { ...tracks, supremacy: Math.min(SUPREMACY_WIN, tracks.supremacy + destroyedSietchRank) };
    }
  }
  // An Atreides victor advancing into a settlement destroys it — prescience advances by its rank.
  let settlements = s.settlements;
  if (!hkAttacking && advanced) {
    const st = s.settlements.find((x) => x.area === def.area && !x.destroyed);
    if (st) {
      settlements = s.settlements.map((x) => (x.area === def.area ? { ...x, destroyed: true } : x));
      tracks = {
        ...tracks,
        prescience: tracks.prescience.map((v) => v + st.rank) as typeof tracks.prescience,
      };
      advanceNotes.push(`${areaLabel(def.area)} settlement destroyed — all prescience markers +${st.rank}.`);
    }
  }

  const reservedReinforcements = Math.max(0, (s.decks.reinforcements ?? 0) - session.reinforcementsUsed);
  const harkonnenReserve = applyReserveDelta(s.harkonnenReserve, battleReserveDelta(session));

  const where = areaLabel(def.area);
  const who = hkAttacking ? 'Harkonnen' : 'Atreides';
  const notes: string[] = [];
  if (session.status === 'attacker_won' && stays) notes.push(`Atreides win at ${where} and stay in ${areaLabel(atk.area)}.`);
  else if (session.status === 'attacker_won')
    notes.push(
      `${who} take ${where}` +
        (destroyedSietch
          ? ` — sietch destroyed${destroyedSietchRank > 0 ? `, supremacy +${destroyedSietchRank}` : ''}.`
          : '.'),
    );
  else if (session.status === 'attacker_eliminated' && defenderWiped) notes.push(`Both legions at ${where} are destroyed: nobody wins.`);
  else if (session.status === 'attacker_eliminated') notes.push(`${who} attack on ${where} wiped out.`);
  else notes.push(`${who} ceased the attack on ${where}.`);
  if (session.reinforcementsUsed > 0) notes.push(`${session.reinforcementsUsed} reinforcement card(s) spent.`);
  notes.push(...advanceNotes);

  // Atreides Named Leaders lost in the battle go to the Regeneration Tank (p26–27); the Harkonnen
  // ones already went there through the reserve delta.
  const atreidesLost = lostNamedLeaders(s.legions, legions, 'atreides');
  if (atreidesLost.length > 0) notes.push(`${atreidesLost.join(' and ')} to the Regeneration Tank.`);
  const hkLost = battleReserveDelta(session).namedLeaders;
  if (hkLost.length > 0) notes.push(`${hkLost.join(' and ')} to the Harkonnen Regeneration Tank.`);

  const settled = atreidesLost.reduce(
    (acc, n) => sendToTank(acc, 'atreides', n),
    {
      ...s,
      legions,
      sietches,
      settlements,
      tracks,
      vehicles,
      targetSietchId,
      decks: { ...s.decks, reinforcements: reservedReinforcements },
      harkonnenReserve,
    } as GameState,
  );
  return {
    // The token pool is derived from the board (tokens revealed in battle return, garrisons leave).
    state: syncTokenPool(settled),
    note: notes.join(' '),
  };
}

/**
 * Where a defending Atreides legion may retreat to in solo play (p26, p41): an adjacent free area,
 * and an empty one if there is any. The player picks among these.
 */
export function atreidesRetreatOptions(s: GameState, defender: Legion): string[] {
  const legal = legalMoveDestinations(s, defender);
  const free = (ADJACENCY[defender.area] ?? []).filter((a) => legal.has(a));
  const empty = free.filter((a) => !s.legions.some((l) => l.area === a && !isEmpty(l)));
  return empty.length > 0 ? empty : free;
}

/**
 * The Atreides defender retreats to `to` instead of fighting another round: its casualties so far
 * stand, and the Harkonnen win the battle and advance, which destroys a sietch it was defending.
 */
export function commitRetreat(s: GameState, session: BattleSession, to: string, rng: () => number = Math.random): CommitBattleResult {
  const { area } = session.ctx.defender;
  const held = commitBattle(s, { ...session, status: 'defender_survived' }, rng);
  const l = session.defender;
  const moved = moveLegionUnits(held.state, 'atreides', area, to, {
    units: { ...l.units },
    deploymentTokens: l.deploymentTokens,
    leaderIndices: l.leaders.map((_, i) => i),
  });
  const none = emptyLegion('atreides', area);
  const won = commitBattle(
    moved,
    { ...session, ctx: { ...session.ctx, attacker: session.attacker, defender: none }, defender: none, reinforcementsUsed: 0, status: 'attacker_won' },
    rng,
  );
  const station = s.testingStations.some((t) => t.area === to && !t.revealed);
  const spent = session.reinforcementsUsed > 0 ? ` ${session.reinforcementsUsed} reinforcement card(s) spent.` : '';
  const lost = lostNamedLeaders(s.legions, held.state.legions, 'atreides');
  return {
    state: won.state,
    note: `Your legion retreats to ${areaLabel(to)}.${lost.length > 0 ? ` ${lost.join(' and ')} to the Regeneration Tank.` : ''}${spent} ${won.note}${station ? ' You reached a testing station: flip its token and pick the marker it advances (Atreides sheet).' : ''}`,
  };
}
