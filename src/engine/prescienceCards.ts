// Prescience cards (rulebook p28; texts captured from the physical cards, docs/images/prescience-*.jpg).
// Each round the Atreides reveal 2 cards in solo (p37) and may claim up to 2 per round. A card
// names the phase it is claimed in:
//  - Action Resolution: claim the moment its requirements are met (p28 Claim Timing).
//  - End of the Round: only at the start of the round end, if met right then (p16, p28).
// The app tracks the revealed row and checks what it can from the board:
//  - 'board' cards are conditions on the board, checked live.
//  - 'spend' cards cost 1 unused Action die as the Atreides action for the turn; the app checks
//    the precondition and performs the claim (die, figures).
//  - 'event' cards are things that happen during play (an attack, a sandride); the app can't see
//    the past, so the player claims them when it happens.
//  - 'reveal' / 'remove' cards ask the Atreides to do something on the board when claiming; the
//    app checks it is possible and applies it.

import { terrainOf } from './boardChanges';
import { AREAS } from './board';
import type { GameState, Legion } from './state';
import { unitCount } from './state';
import { advancePrescience, voluntaryRevealBonus, type PrescienceTriple } from './victory';
import { spendAtreidesDie, atreidesDiceLeft } from './atreidesTurn';
import { endAtreidesTurn } from './actionTurns';
import { sendToTank } from './regenTank';

export type PrescienceId =
  | 'fremen_call_mahdi'
  | 'paul_drinks_water'
  | 'tahaddi_challenge'
  | 'stunted_worms'
  | 'ya_hya_chouhada'
  | 'mudir_sandride'
  | 'lisan_al_gaib'
  | 'jessica_trains_paul'
  | 'young_men_razzia'
  | 'hidden_wind_traps'
  | 'desert_war'
  | 'families_flee'
  | 'dew_collectors'
  | 'bloody_swords'
  | 'water_discipline'
  | 'new_sayyadina';

export type PrescienceKind = 'board' | 'spend' | 'event' | 'reveal' | 'remove';

export interface PrescienceCardDef {
  id: PrescienceId;
  title: string;
  phase: 'action' | 'end';
  /** Markers advanced on claim: Kwisatz Haderach / Sand Dwellers / Jihad. */
  advance: PrescienceTriple;
  text: string;
  kind: PrescienceKind;
}

export const PRESCIENCE_CARDS: readonly PrescienceCardDef[] = [
  { id: 'fremen_call_mahdi', title: "The Fremen Call Paul the 'Mahdi!'", phase: 'end', advance: [1, 0, 1], kind: 'reveal', text: 'Reveal a Sietch in the same Area as Paul.' },
  { id: 'paul_drinks_water', title: 'Paul Drinks the Water of Life', phase: 'action', advance: [3, 0, 0], kind: 'spend', text: 'If Paul is in a Sector not containing a Harkonnen Legion, spend 1 Action Die and place Paul in the Regeneration Tank.' },
  { id: 'tahaddi_challenge', title: 'The Tahaddi Challenge', phase: 'action', advance: [2, 0, 1], kind: 'spend', text: 'Spend 1 Action Die and remove 1 Naib Leader from a Legion with a Named Leader in a Sector not containing a Harkonnen Legion.' },
  { id: 'stunted_worms', title: 'Stunted Worms', phase: 'end', advance: [1, 2, 0], kind: 'board', text: 'There are Atreides Legions in 2 Minor Erg Areas.' },
  { id: 'ya_hya_chouhada', title: 'Ya Hya Chouhada!', phase: 'action', advance: [0, 0, 3], kind: 'event', text: 'An Atreides Legion with a Named Leader attacks a Harkonnen Legion in a Settlement.' },
  { id: 'mudir_sandride', title: 'Mudir of the Sandride', phase: 'action', advance: [1, 1, 0], kind: 'event', text: 'An Atreides Legion with a Named Leader moves to an empty Desert Area by sandriding.' },
  { id: 'lisan_al_gaib', title: 'The Lisan al-Gaib', phase: 'end', advance: [1, 1, 1], kind: 'reveal', text: 'Reveal 2 Deployment tokens in the same Area as Paul.' },
  { id: 'jessica_trains_paul', title: 'Jessica Trains Paul in the Bene Gesserit Ways', phase: 'end', advance: [2, 0, 0], kind: 'board', text: 'Jessica and Paul are in the same Sietch.' },
  { id: 'young_men_razzia', title: 'The Young Men Are Banding for a Razzia', phase: 'action', advance: [0, 0, 2], kind: 'event', text: 'Atreides Legions destroy 2 Harvesters in the same turn.' },
  { id: 'hidden_wind_traps', title: 'New Hidden Wind Traps', phase: 'end', advance: [0, 1, 1], kind: 'board', text: 'There are Atreides Legions in 3 Mountain Areas.' },
  { id: 'desert_war', title: 'The Desert War', phase: 'end', advance: [0, 1, 2], kind: 'board', text: 'There are Atreides Legions in 4 Desert Areas not containing a Sietch.' },
  { id: 'families_flee', title: 'Families Flee to the Palmaries of the South', phase: 'action', advance: [0, 1, 1], kind: 'remove', text: 'Remove 1 Deployment token from a Sietch in a Sector containing a Harkonnen Legion.' },
  { id: 'dew_collectors', title: 'Dew Collectors for the Planting', phase: 'end', advance: [0, 2, 0], kind: 'board', text: 'There are Atreides Legions in 3 Plateau Areas.' },
  { id: 'bloody_swords', title: 'Bloody Swords and Fanatic Legions', phase: 'action', advance: [1, 0, 1], kind: 'event', text: 'An Atreides Legion attacks a Harkonnen Legion not in a Settlement, causing at least 1 Hit.' },
  { id: 'water_discipline', title: 'The Water Discipline', phase: 'end', advance: [1, 1, 0], kind: 'board', text: 'Paul and Jessica are in Deep Desert Areas not containing a Sietch.' },
  { id: 'new_sayyadina', title: 'Our New Sayyadina', phase: 'action', advance: [0, 3, 0], kind: 'spend', text: 'If Jessica is in a Sector not containing a Harkonnen Legion, spend 1 Action die and place Jessica in the Regeneration Tank.' },
];

const BY_ID = new Map(PRESCIENCE_CARDS.map((c) => [c.id, c]));
export const prescienceCard = (id: string): PrescienceCardDef | undefined => BY_ID.get(id as PrescienceId);

/** Solo: 2 cards revealed per round (p37); Eyes of Ibad can keep 1 more in play (FAQ 3.1). */
export const PRESCIENCE_REVEAL_SOLO = 2;
export const PRESCIENCE_ROW_MAX = 3;
/** Claims allowed per round, from either phase (p28). */
export const PRESCIENCE_CLAIMS_PER_ROUND = 2;

// --- Board reading -------------------------------------------------------------------------

/** A card naming Paul applies to Paul Atreides or Paul-Muad'Dib; Jessica to Lady Jessica or
 *  Reverend Mother Jessica (p31). */
export const PAUL = ['Paul Atreides', "Paul-Muad'Dib"] as const;
export const JESSICA = ['Lady Jessica', 'Reverend Mother Jessica'] as const;

const hasPieces = (l: Legion) => unitCount(l) + l.leaders.length > 0;
const atreidesLegions = (s: GameState) => s.legions.filter((l) => l.faction === 'atreides' && hasPieces(l));

/** The area of a named Atreides leader on the board (not in the Regeneration Tank), or null. */
export function atreidesLeaderArea(s: GameState, names: readonly string[]): string | null {
  for (const l of atreidesLegions(s)) {
    if (l.leaders.some((ld) => ld.kind === 'named' && ld.name && names.includes(ld.name) && !ld.inRegenerationTank)) return l.area;
  }
  return null;
}

export function sectorHasHarkonnenLegion(s: GameState, sector: string): boolean {
  return s.legions.some((l) => l.faction === 'harkonnen' && hasPieces(l) && AREAS[l.area]?.sector === sector);
}

const liveSietch = (s: GameState, area: string) => {
  const si = s.sietches.find((x) => x.area === area);
  return !!si && !si.destroyed;
};

/** Distinct areas holding an Atreides legion that pass `ok`. */
function legionAreas(s: GameState, ok: (area: string) => boolean): string[] {
  return [...new Set(atreidesLegions(s).map((l) => l.area))].filter((a) => AREAS[a] && ok(a));
}

const areaName = (a: string) => AREAS[a]?.name ?? a;
const names = (as: string[]) => as.map(areaName).join(', ');

/** Legions with a named leader and a Naib in a sector with no Harkonnen legion (Tahaddi). */
export function tahaddiLegions(s: GameState): string[] {
  return atreidesLegions(s)
    .filter(
      (l) =>
        l.leaders.some((ld) => ld.kind === 'named' && !ld.inRegenerationTank) &&
        l.leaders.some((ld) => ld.kind === 'generic') &&
        !sectorHasHarkonnenLegion(s, AREAS[l.area]?.sector ?? ''),
    )
    .map((l) => l.area);
}

/** Sietches holding an Atreides deployment token in a sector with a Harkonnen legion (Families Flee). */
export function familiesFleeSietches(s: GameState): string[] {
  return atreidesLegions(s)
    .filter((l) => l.deploymentTokens > 0 && liveSietch(s, l.area) && sectorHasHarkonnenLegion(s, AREAS[l.area]?.sector ?? ''))
    .map((l) => l.area);
}

// --- Status ----------------------------------------------------------------------------------

export type PrescienceState = 'met' | 'unmet' | 'watch' | 'claimed' | 'limit' | 'wrong-phase';

export interface PrescienceStatus {
  state: PrescienceState;
  /** Plain-words reason: what is met, what is missing, or when to claim. */
  why: string;
  /** Areas the claim acts on (for picks and board highlights). */
  areas?: string[];
}

export const prescienceRow = (s: GameState): PrescienceId[] =>
  (s.prescienceRow ?? []).filter((id): id is PrescienceId => BY_ID.has(id as PrescienceId));
export const prescienceClaimed = (s: GameState): string[] => s.prescienceClaimed ?? [];
export const prescienceClaimsLeft = (s: GameState) => Math.max(0, PRESCIENCE_CLAIMS_PER_ROUND - prescienceClaimed(s).length);

/** Whether the card's requirements are met on the board right now (ignoring phase and limits). */
export function prescienceRequirement(s: GameState, id: PrescienceId): PrescienceStatus {
  const paul = atreidesLeaderArea(s, PAUL);
  const jessica = atreidesLeaderArea(s, JESSICA);
  const count = (need: number, found: string[], what: string): PrescienceStatus =>
    found.length >= need
      ? { state: 'met', why: `Legions in ${found.length} ${what}: ${names(found)}.`, areas: found }
      : { state: 'unmet', why: `Legions in ${found.length} of ${need} ${what}${found.length ? ` (${names(found)})` : ''}.`, areas: found };
  const freeSector = (area: string | null, who: string): PrescienceStatus => {
    if (!area) return { state: 'unmet', why: `${who} is not on the board.` };
    const sector = AREAS[area]?.sector ?? '';
    return sectorHasHarkonnenLegion(s, sector)
      ? { state: 'unmet', why: `A Harkonnen legion is in ${who}'s sector (${areaName(area)}).`, areas: [area] }
      : { state: 'met', why: `${who} is in ${areaName(area)}; no Harkonnen legion in that sector.`, areas: [area] };
  };

  switch (id) {
    case 'stunted_worms':
      return count(2, legionAreas(s, (a) => terrainOf(a, s) === 'minor_erg'), 'Minor Erg areas');
    case 'hidden_wind_traps':
      return count(3, legionAreas(s, (a) => terrainOf(a, s) === 'mountain'), 'Mountain areas');
    case 'dew_collectors':
      return count(3, legionAreas(s, (a) => terrainOf(a, s) === 'plateau'), 'Plateau areas');
    case 'desert_war':
      return count(4, legionAreas(s, (a) => terrainOf(a, s) === 'desert' && !liveSietch(s, a)), 'Desert areas without a sietch');
    case 'jessica_trains_paul':
      if (!paul || !jessica) return { state: 'unmet', why: `${!paul ? 'Paul' : 'Jessica'} is not on the board.` };
      if (paul !== jessica) return { state: 'unmet', why: `Paul is in ${areaName(paul)}, Jessica in ${areaName(jessica)}.`, areas: [paul, jessica] };
      return liveSietch(s, paul)
        ? { state: 'met', why: `Both are in the sietch at ${areaName(paul)}.`, areas: [paul] }
        : { state: 'unmet', why: `Both are in ${areaName(paul)}, which has no sietch.`, areas: [paul] };
    case 'water_discipline': {
      const ok = (a: string | null) => !!a && !!AREAS[a]?.deep && !liveSietch(s, a);
      if (!paul || !jessica) return { state: 'unmet', why: `${!paul ? 'Paul' : 'Jessica'} is not on the board.` };
      if (ok(paul) && ok(jessica)) return { state: 'met', why: `Paul (${areaName(paul)}) and Jessica (${areaName(jessica)}) are in Deep Desert without a sietch.`, areas: [paul, jessica] };
      const off = [!ok(paul) && `Paul (${areaName(paul)})`, !ok(jessica) && `Jessica (${areaName(jessica)})`].filter(Boolean).join(' and ');
      return { state: 'unmet', why: `${off} not in a Deep Desert area without a sietch.`, areas: [paul, jessica] };
    }
    case 'fremen_call_mahdi': {
      if (!paul) return { state: 'unmet', why: 'Paul is not on the board.' };
      const si = s.sietches.find((x) => x.area === paul && !x.destroyed);
      if (!si) return { state: 'unmet', why: `Paul is in ${areaName(paul)}, which has no sietch.`, areas: [paul] };
      return si.revealed
        ? { state: 'unmet', why: `The sietch at ${areaName(paul)} is already revealed.`, areas: [paul] }
        : { state: 'met', why: `Paul is at the unrevealed sietch ${areaName(paul)}: reveal it to claim.`, areas: [paul] };
    }
    case 'lisan_al_gaib': {
      if (!paul) return { state: 'unmet', why: 'Paul is not on the board.' };
      const tokens = atreidesLegions(s).find((l) => l.area === paul)?.deploymentTokens ?? 0;
      return tokens >= 2
        ? { state: 'met', why: `Paul's legion in ${areaName(paul)} has ${tokens} deployment tokens: reveal 2 to claim.`, areas: [paul] }
        : { state: 'unmet', why: `Paul's legion in ${areaName(paul)} has ${tokens} of 2 deployment tokens.`, areas: [paul] };
    }
    case 'paul_drinks_water':
      return freeSector(paul, 'Paul');
    case 'new_sayyadina':
      return freeSector(jessica, 'Jessica');
    case 'tahaddi_challenge': {
      const at = tahaddiLegions(s);
      return at.length
        ? { state: 'met', why: `A legion with a Named Leader and a Naib, no Harkonnen in its sector: ${names(at)}.`, areas: at }
        : { state: 'unmet', why: 'No legion with both a Named Leader and a Naib in a sector free of Harkonnen legions.' };
    }
    case 'families_flee': {
      const at = familiesFleeSietches(s);
      return at.length
        ? { state: 'met', why: `A deployment token on a sietch in a sector with Harkonnen: ${names(at)}.`, areas: at }
        : { state: 'unmet', why: 'No sietch with your deployment token in a sector containing a Harkonnen legion.' };
    }
    case 'ya_hya_chouhada':
      return { state: 'watch', why: 'Claim it right after a legion with a Named Leader attacks a Harkonnen legion in a settlement.' };
    case 'mudir_sandride':
      return { state: 'watch', why: 'Claim it right after a legion with a Named Leader sandrides into an empty Desert area.' };
    case 'young_men_razzia':
      return { state: 'watch', why: 'Claim it once your legions destroy 2 Harvesters in the same turn.' };
    case 'bloody_swords':
      return { state: 'watch', why: 'Claim it after an attack on a Harkonnen legion outside a settlement that causes at least 1 hit.' };
  }
}

/** Whether a revealed card can be claimed right now: requirements, phase, turn and the 2-per-round cap. */
export function prescienceStatus(s: GameState, id: PrescienceId): PrescienceStatus {
  const card = BY_ID.get(id)!;
  if (prescienceClaimed(s).includes(id)) return { state: 'claimed', why: 'Claimed this round.' };
  const req = prescienceRequirement(s, id);
  const phaseOk = card.phase === 'action' ? s.phase === 'action_resolution' : s.phase === 'end';
  if (!phaseOk) {
    const when = card.phase === 'action' ? 'during the Action Resolution phase' : 'at the start of the round end';
    return { ...req, state: req.state === 'unmet' ? 'unmet' : 'wrong-phase', why: `${req.why} Claimed only ${when}.` };
  }
  if (req.state === 'unmet') return req;
  if (prescienceClaimsLeft(s) === 0) return { ...req, state: 'limit', why: 'You already claimed 2 prescience cards this round.' };
  if (card.kind === 'spend' || card.kind === 'remove') {
    // Spend cards are your action for the turn; Families Flee is a free action on your turn (FAQ 3.1).
    if ((s.actionTurn ?? 'atreides') !== 'atreides') return { ...req, state: 'unmet', why: `${req.why} Claim it on your turn.` };
    if (card.kind === 'spend' && atreidesDiceLeft(s) === 0) return { ...req, state: 'unmet', why: `${req.why} You have no unused action die left.` };
  }
  return req;
}

// --- Changes ---------------------------------------------------------------------------------

/** Record the revealed row (2 drawn, plus 1 kept by Eyes of Ibad at most). */
export function setPrescienceRow(s: GameState, ids: string[]): GameState {
  const row = [...new Set(ids)].filter((id) => BY_ID.has(id as PrescienceId)).slice(0, PRESCIENCE_ROW_MAX);
  return { ...s, prescienceRow: row, prescienceClaimed: prescienceClaimed(s).filter((id) => row.includes(id)) };
}

/** Cards that can still be revealed (not out of the game, not already in the row). */
export function prescienceDeck(s: GameState): PrescienceCardDef[] {
  const gone = new Set([...(s.prescienceGone ?? []), ...prescienceRow(s)]);
  return PRESCIENCE_CARDS.filter((c) => !gone.has(c.id));
}

/** Paul or Jessica (whichever version is on the board) goes to the Regeneration Tank. */
function removeLeader(s: GameState, names: readonly string[]): GameState {
  const onBoard = names.filter((n) => s.legions.some((l) => l.faction === 'atreides' && l.leaders.some((ld) => ld.kind === 'named' && ld.name === n)));
  return onBoard.reduce((acc, n) => sendToTank(acc, 'atreides', n), s);
}

export interface ClaimInput {
  /** Area the claim acts on, when more than one fits (Tahaddi, Families Flee). */
  area?: string;
  /** The revealed sietch's rank (The Fremen Call Paul the 'Mahdi!'). */
  rank?: 1 | 2 | 3;
  /** What the 2 revealed tokens show (The Lisan al-Gaib). */
  units?: { regular: number; elite: number; special_elite: number };
}

export interface ClaimResult {
  state: GameState;
  text: string;
  note?: string;
}

/**
 * Claim a revealed card: apply what the card asks (spend the die, move figures, reveal), advance
 * the markers and count the claim. Spend cards are the Atreides action, so the turn passes to the
 * Harkonnen. A voluntary reveal (sietch or token) adds 1 Harkonnen reinforcements card each,
 * unless the Spacing Guild ban is active (solo p42).
 */
export function claimPrescience(s: GameState, id: PrescienceId, input: ClaimInput = {}): ClaimResult {
  const card = BY_ID.get(id)!;
  let next = s;
  const notes: string[] = [];
  const reveal = (n: number) => {
    const before = next.decks.reinforcements;
    for (let i = 0; i < n; i++) next = voluntaryRevealBonus(next);
    const gained = next.decks.reinforcements - before;
    notes.push(gained > 0 ? `+${gained} Harkonnen reinforcements card${gained === 1 ? '' : 's'} (voluntary reveal)` : 'Spacing Guild ban: no reinforcements card');
  };
  let what = '';
  if (s.prescienceFear === id) {
    // Fear Is the Mind-Killer: "If the Prescience card is claimed, additionally advance any
    // Prescience marker by 2 steps" — your pick, set with the dials.
    notes.push('Fear Is the Mind-Killer: also advance any Prescience marker 2 steps (set it with the dials)');
    next = { ...next, prescienceFear: null };
  }
  if (s.prescienceEyes === id) next = { ...next, prescienceEyes: null };

  switch (id) {
    case 'paul_drinks_water': {
      const area = atreidesLeaderArea(s, PAUL);
      next = removeLeader(next, PAUL);
      what = `Paul (${area ? areaName(area) : 'board'}) to the Regeneration Tank.`;
      break;
    }
    case 'new_sayyadina': {
      const area = atreidesLeaderArea(s, JESSICA);
      next = removeLeader(next, JESSICA);
      what = `Jessica (${area ? areaName(area) : 'board'}) to the Regeneration Tank.`;
      break;
    }
    case 'tahaddi_challenge': {
      const area = input.area ?? tahaddiLegions(s)[0];
      next = {
        ...next,
        legions: next.legions
          .map((l) => {
            if (l.faction !== 'atreides' || l.area !== area) return l;
            const i = l.leaders.findIndex((ld) => ld.kind === 'generic');
            return i < 0 ? l : { ...l, leaders: l.leaders.filter((_, j) => j !== i) };
          })
          .filter((l) => l.faction !== 'atreides' || hasPieces(l)),
      };
      what = `1 Naib removed from ${areaName(area)}.`;
      break;
    }
    case 'families_flee': {
      const area = input.area ?? familiesFleeSietches(s)[0];
      next = {
        ...next,
        legions: next.legions
          .map((l) => (l.faction === 'atreides' && l.area === area ? { ...l, deploymentTokens: Math.max(0, l.deploymentTokens - 1) } : l))
          .filter((l) => l.faction !== 'atreides' || hasPieces(l)),
      };
      what = `1 deployment token removed from the sietch at ${areaName(area)}.`;
      break;
    }
    case 'fremen_call_mahdi': {
      const area = atreidesLeaderArea(s, PAUL)!;
      const rank = input.rank ?? 1;
      next = { ...next, sietches: next.sietches.map((si) => (si.area === area ? { ...si, revealed: true, rank } : si)) };
      reveal(1);
      what = `Sietch at ${areaName(area)} revealed (rank ${rank}).`;
      break;
    }
    case 'lisan_al_gaib': {
      const area = atreidesLeaderArea(s, PAUL)!;
      const u = input.units ?? { regular: 0, elite: 0, special_elite: 0 };
      next = {
        ...next,
        legions: next.legions.map((l) =>
          l.faction === 'atreides' && l.area === area
            ? {
                ...l,
                deploymentTokens: Math.max(0, l.deploymentTokens - 2),
                units: { regular: l.units.regular + u.regular, elite: l.units.elite + u.elite, special_elite: l.units.special_elite + u.special_elite },
              }
            : l,
        ),
      };
      reveal(2);
      what = `2 deployment tokens revealed in ${areaName(area)}.`;
      break;
    }
    default: {
      const req = prescienceRequirement(s, id);
      what = req.state === 'met' ? req.why : card.text;
    }
  }

  next = advancePrescience(next, card.advance);
  next = { ...next, prescienceClaimed: [...prescienceClaimed(next), id] };
  if (card.kind === 'spend') next = endAtreidesTurn(spendAtreidesDie(next));

  return { state: next, text: `${card.title}: ${what} ${advanceLabel(card.advance)}`.trim(), note: notes.join(' · ') || undefined };
}

const MARKER_SHORT = ['Kwisatz Haderach', 'Sand Dwellers', 'Jihad'] as const;
export function advanceLabel(a: PrescienceTriple): string {
  return a.map((n, i) => (n ? `${MARKER_SHORT[i]} +${n}` : '')).filter(Boolean).join(' · ');
}

/** Toggle an unclaimed revealed card for removal from the game at the round end (p28). */
export function togglePrescienceDiscard(s: GameState, id: string): GameState {
  const cur = s.prescienceDiscard ?? [];
  return { ...s, prescienceDiscard: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
}

/**
 * Round end (p28 Discard or Reshuffle): claimed cards and the chosen unclaimed ones leave the
 * game; the rest go back into the deck. The next round starts with an empty row.
 */
export function endRoundPrescience(s: GameState): GameState {
  const row = prescienceRow(s);
  // Eyes of Ibad: its card "cannot be discarded in any way and remains revealed and in play".
  const eyes = s.prescienceEyes && row.includes(s.prescienceEyes as PrescienceId) && !prescienceClaimed(s).includes(s.prescienceEyes as PrescienceId) ? s.prescienceEyes : null;
  const out = [...prescienceClaimed(s), ...(s.prescienceDiscard ?? []).filter((id) => row.includes(id as PrescienceId) && id !== eyes)];
  return {
    ...s,
    prescienceGone: [...new Set([...(s.prescienceGone ?? []), ...out])],
    prescienceRow: eyes ? [eyes] : [],
    prescienceClaimed: [],
    prescienceDiscard: [],
    // Fear Is the Mind-Killer is discarded at the End of the Round.
    prescienceFear: null,
    prescienceEyes: eyes,
  };
}
