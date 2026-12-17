// The Atreides player's action turns (rulebook p17–19), made tap-first: which legions can move or
// attack, where a Deployment token can go, where Desert Power wormsigns and sandworm moves may
// land, and per-card shortcuts. The player still decides everything — these only narrow the
// board to the legal taps and apply the bookkeeping (die spent, token placed, worm moved).

import type { ActionResult, GameState, Legion } from './state';
import { takeFromRoll } from './atreidesDice';
import { emptyLegion, unitCount } from './state';
import { atreidesDicePool } from './beneGesserit';
import { ADJACENCY, AREAS } from './board';
import { legalMoveDestinations, standardNeighbors } from './moveTargets';
import { stackingLimitFor } from './imperiumBans';
import { canPlaceSandworm, canPlaceWormsign } from './wormsigns';
import { isDesertArea } from './describeArea';

/** Which Atreides legions a move/attack may use. */
export interface LegionFilter {
  /** Leadership action / "a Legion with a Leader". */
  leader?: boolean;
  /** "a Legion containing a Fedaykin". */
  fedaykin?: boolean;
  /** "a Legion that is in a Desert Area". */
  desert?: boolean;
}

export function legionMatches(l: Legion, f: LegionFilter = {}): boolean {
  if (l.faction !== 'atreides' || unitCount(l) + l.leaders.length === 0) return false;
  if (f.leader && l.leaders.length === 0) return false;
  if (f.fedaykin && l.units.special_elite === 0) return false;
  if (f.desert && !isDesertArea(l.area)) return false;
  return true;
}

/** Atreides legions that can move, with their legal destinations ("2 different Legions": skip `exclude`). */
export function atreidesMovers(s: GameState, f: LegionFilter = {}, exclude: readonly string[] = []): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const l of s.legions) {
    if (!legionMatches(l, f) || exclude.includes(l.area)) continue;
    const dests = legalMoveDestinations(s, l);
    if (dests.size > 0) out.set(l.area, dests);
  }
  return out;
}

/** Areas an Atreides legion in `from` may attack: adjacent (white borders) enemy legions or settlements, never a sandworm. */
export function atreidesAttackTargets(s: GameState, from: string): string[] {
  return (ADJACENCY[from] ?? []).filter((a) => {
    if (s.sandworms.some((w) => w.area === a)) return false;
    const hk = s.legions.find((l) => l.faction === 'harkonnen' && l.area === a);
    const hasHk = !!hk && unitCount(hk) + hk.leaders.length > 0;
    return hasHk || s.settlements.some((st) => st.area === a && !st.destroyed);
  });
}

/** Atreides legions that can attack, with their targets. */
export function atreidesAttackers(s: GameState, f: LegionFilter = {}): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const l of s.legions) {
    if (!legionMatches(l, f)) continue;
    const t = atreidesAttackTargets(s, l.area);
    if (t.length > 0) out.set(l.area, t);
  }
  return out;
}

/** Sietches a Deployment token may go to: standing, not held by the Harkonnen, with stacking room. */
export function atreidesDeploySietches(s: GameState): string[] {
  const limit = stackingLimitFor('atreides', s.spice.activeBans);
  return s.sietches
    .filter((si) => !si.destroyed)
    .map((si) => si.area)
    .filter((a) => !s.legions.some((l) => l.faction === 'harkonnen' && l.area === a))
    .filter((a) => {
      const at = s.legions.find((l) => l.faction === 'atreides' && l.area === a);
      return !at || unitCount(at) < limit;
    });
}

/** Deployment action (p18): 1 Deployment token + 1 Leader (Naib, or a named leader) on a sietch. */
export function deployAtreides(s: GameState, area: string, leader: string | null = 'naib'): GameState {
  const existing = s.legions.find((l) => l.faction === 'atreides' && l.area === area);
  const base = existing ?? emptyLegion('atreides', area);
  const leaders = [...base.leaders];
  if (leader === 'naib') leaders.push({ kind: 'generic', faction: 'atreides' });
  else if (leader) leaders.push({ kind: 'named', faction: 'atreides', name: leader });
  const next: Legion = { ...base, deploymentTokens: base.deploymentTokens + 1, leaders };
  return {
    ...s,
    legions: existing ? s.legions.map((l) => (l === existing ? next : l)) : [...s.legions, next],
  };
}

/** Desert Power (p18): wormsigns go in Desert areas without a wormsign, sandworm or sietch. */
export function desertPowerWormsignAreas(s: GameState): string[] {
  return Object.keys(AREAS).filter(
    (a) => canPlaceWormsign(s, a) && !s.sietches.some((si) => si.area === a && !si.destroyed),
  );
}

/** Sandworm movement (p31): up to 2 Desert areas; the destination must be empty (a station is fine). */
export function sandwormDestinations(s: GameState, from: string): Set<string> {
  const out = new Set<string>();
  const desert = (a: string) => isDesertArea(a);
  for (const a of standardNeighbors(from)) {
    if (!desert(a)) continue;
    if (canPlaceSandworm(s, a)) out.add(a);
    for (const b of standardNeighbors(a)) if (b !== from && desert(b) && canPlaceSandworm(s, b)) out.add(b);
  }
  return out;
}

export function moveSandworm(s: GameState, from: string, to: string): GameState {
  let done = false;
  return {
    ...s,
    sandworms: s.sandworms.map((w) => {
      if (done || w.area !== from) return w;
      done = true;
      return { ...w, area: to };
    }),
  };
}

/** Spend 1 Atreides action die (capped at the pool). With your roll entered, `face` says which
 *  result it was (default: the most plentiful, House last — see atreidesDice.ts). */
export function spendAtreidesDie(s: GameState, face?: ActionResult): GameState {
  return takeFromRoll({ ...s, atreidesDiceUsed: Math.min(atreidesDicePool(s) + 1, (s.atreidesDiceUsed ?? 0) + 1) }, face);
}

export const atreidesDiceLeft = (s: GameState): number => Math.max(0, atreidesDicePool(s) - (s.atreidesDiceUsed ?? 0));

// --- Planning-card shortcuts ---------------------------------------------------------------

/** Where a "place" shortcut lets you tap. */
export type PlaceWhere = 'empty-desert' | 'sietch' | 'free-plateau' | 'legion';

export type CardTool =
  | { kind: 'move'; n: number; filter?: LegionFilter }
  | { kind: 'attack'; surprise?: boolean; filter?: LegionFilter }
  /** `n`: how many separate areas (default 1), e.g. Hieregs: 1 Regular in each of 2 areas. */
  | { kind: 'place'; where: PlaceWhere; what: string; n?: number }
  | { kind: 'deploy-token' }
  /** Deploy a token + a Leader in a sietch (Chani: draw 2 tokens and keep 1). */
  | { kind: 'deploy'; draw2?: boolean }
  /** Alia: discard 1 unused Harkonnen die. */
  | { kind: 'hk-discard-die' }
  | { kind: 'desert-power' }
  | { kind: 'wormsigns'; n: number }
  | { kind: 'play-card' }
  | { kind: 'prescience' };

const MOVE1: CardTool = { kind: 'move', n: 1 };
const DP: CardTool = { kind: 'desert-power' };
const PLAY: CardTool = { kind: 'play-card' };

/** Board shortcuts each Atreides card offers (in printed order). Cards not listed are resolved by hand. */
export const ATREIDES_CARD_TOOLS: Record<string, CardTool[]> = {
  war_plan: [MOVE1, { kind: 'attack' }],
  alia_the_abomination: [PLAY],
  smugglers_a: [{ kind: 'place', where: 'empty-desert', what: 'Gurney Halleck + 2 Elites' }, { kind: 'wormsigns', n: 2 }, MOVE1],
  smugglers_b: [{ kind: 'place', where: 'empty-desert', what: 'Gurney Halleck + 2 Elites' }, { kind: 'place', where: 'legion', what: '2 Elites with Gurney' }],
  smugglers_c: [{ kind: 'place', where: 'empty-desert', what: 'Gurney Halleck + 2 Elites' }],
  the_voice: [PLAY],
  death_commandos: [{ kind: 'place', where: 'legion', what: 'swap 2 Elites for 2 Fedaykin' }, { kind: 'move', n: 2, filter: { fedaykin: true } }],
  chatt_the_leaper: [{ kind: 'place', where: 'sietch', what: '2 Fedaykin + 1 Naib' }],
  truthtrance: [PLAY],
  adab_the_demanding_memory: [PLAY],
  alam_al_mithal: [{ kind: 'prescience' }],
  usul_the_base_of_the_pillar: [DP, PLAY],
  voice_from_the_outer_world: [{ kind: 'place', where: 'legion', what: 'Paul + 1 Fedaykin' }, MOVE1, { kind: 'attack', surprise: true }],
  our_family_atomics: [PLAY, DP],
  battle_language: [{ kind: 'move', n: 1, filter: { leader: true } }, { kind: 'attack', surprise: true, filter: { leader: true } }],
  bill_of_particulars: [PLAY],
  shai_hulud: [{ kind: 'place', where: 'empty-desert', what: 'the Wild Maker (sandworm)' }],
  wall_of_sandworms: [{ kind: 'place', where: 'empty-desert', what: '1 Sandworm next to another' }, DP],
  dust_chasms: [DP],
  crysknife: [{ kind: 'move', n: 1, filter: { fedaykin: true } }],
  cielagos_piping_message: [{ kind: 'deploy-token' }],
  jubba_cloaks: [{ kind: 'move', n: 1, filter: { leader: true, desert: true } }, PLAY],
  hieregs: [{ kind: 'place', where: 'empty-desert', what: '1 Regular', n: 2 }, DP],
  stillsuits: [{ kind: 'move', n: 1, filter: { desert: true } }],
  i_am_stilgar_the_fremen: [{ kind: 'place', where: 'free-plateau', what: 'Stilgar + 2 Elites + 1 Regular' }],
  sandtides: [DP],
};

/** Candidate areas for a "place" shortcut. */
export function placeAreas(s: GameState, where: PlaceWhere): string[] {
  const occupied = (a: string) => s.legions.some((l) => l.area === a && unitCount(l) + l.leaders.length > 0);
  switch (where) {
    case 'empty-desert':
      // "Empty": no figures or tokens — the same test as a sandworm's destination.
      return Object.keys(AREAS).filter((a) => canPlaceSandworm(s, a));
    case 'sietch':
      return atreidesDeploySietches(s);
    case 'free-plateau':
      return Object.keys(AREAS).filter(
        (a) => AREAS[a].terrain === 'plateau' && !occupied(a) && !s.settlements.some((st) => st.area === a && !st.destroyed) && !s.sandworms.some((w) => w.area === a),
      );
    case 'legion':
      return s.legions.filter((l) => legionMatches(l)).map((l) => l.area);
  }
}

export function toolLabel(t: CardTool): string {
  switch (t.kind) {
    case 'move': {
      const who = [t.filter?.leader && 'with a Leader', t.filter?.fedaykin && 'with a Fedaykin', t.filter?.desert && 'in a Desert area'].filter(Boolean).join(', ');
      return `Move ${t.n === 1 ? 'a legion' : `${t.n} legions`}${who ? ` ${who}` : ''}`;
    }
    case 'attack':
      return `${t.surprise ? 'Surprise attack' : 'Attack'}${t.filter?.leader ? ' (legion with a Leader)' : ''}`;
    case 'place':
      return t.n && t.n > 1 ? `Place ${t.what} in each of ${t.n} areas` : `Place ${t.what}`;
    case 'deploy-token':
      return 'Place 1 Deployment token in a sietch';
    case 'deploy':
      return t.draw2 ? 'Deploy 1 of 2 drawn tokens + a Leader' : 'Deploy a token + a Leader';
    case 'hk-discard-die':
      return 'Discard 1 unused Harkonnen die';
    case 'desert-power':
      return 'Take a Desert Power action';
    case 'wormsigns':
      return `Place ${t.n} wormsigns`;
    case 'play-card':
      return 'Then, play 1 Planning card (no die)';
    case 'prescience':
      return 'Adjust prescience markers';
  }
}
