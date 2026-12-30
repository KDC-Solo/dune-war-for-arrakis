// The Atreides player's action turns (rulebook p17–19), made tap-first: which legions can move or
// attack, where a Deployment token can go, where Desert Power wormsigns and sandworm moves may
// land, and per-card shortcuts. The player still decides everything — these only narrow the
// board to the legal taps and apply the bookkeeping (die spent, token placed, worm moved).

import type { ActionResult, GameState, Legion } from './state';
import { takeFromRoll } from './atreidesDice';
import { emptyLegion, unitCount } from './state';
import { atreidesDicePool } from './beneGesserit';
import { ADJACENCY, AREAS } from './board';
import { legalMoveDestinations, rideReach, standardNeighbors } from './moveTargets';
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
  /** "the Legion containing Gurney Halleck" — any of these named leaders. */
  named?: readonly string[];
}

export function legionMatches(l: Legion, f: LegionFilter = {}, s?: GameState): boolean {
  if (l.faction !== 'atreides' || unitCount(l) + l.leaders.length === 0) return false;
  if (f.leader && l.leaders.length === 0) return false;
  if (f.fedaykin && l.units.special_elite === 0) return false;
  if (f.desert && !isDesertArea(l.area, s)) return false;
  if (f.named && !l.leaders.some((x) => x.kind === 'named' && f.named!.includes(x.name!))) return false;
  return true;
}

/** Atreides legions that can move, with their legal destinations ("2 different Legions": skip `exclude`). */
/** Seek Out the 'Mahdi': Paul's legion is held for your next Action turn. */
export const PAUL_NAMES: readonly string[] = ['Paul Atreides', "Paul-Muad'Dib"];
export const paulHeld = (s: GameState, l: Legion): boolean =>
  !!s.paulPinned && l.leaders.some((x) => x.kind === 'named' && PAUL_NAMES.includes(x.name!));

export function atreidesMovers(s: GameState, f: LegionFilter = {}, exclude: readonly string[] = []): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const l of s.legions) {
    if (!legionMatches(l, f, s) || exclude.includes(l.area) || paulHeld(s, l)) continue;
    const dests = legalMoveDestinations(s, l);
    if (dests.size > 0) out.set(l.area, dests);
  }
  return out;
}

/** Areas an Atreides legion in `from` may attack: enemy legions or settlements that are adjacent (white
 *  borders) or reached by sandriding (p23–24), never a sandworm's area. */
export function atreidesAttackTargets(s: GameState, from: string): string[] {
  return [...new Set([...(ADJACENCY[from] ?? []), ...rideReach(s, from)])].filter((a) => {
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
    if (!legionMatches(l, f, s) || paulHeld(s, l)) continue;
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
  const desert = (a: string) => isDesertArea(a, s);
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
export type PlaceWhere = 'empty-desert' | 'sietch' | 'free-plateau' | 'legion' | 'gurney-legion';

/** Tap-to-apply card actions that aren't a plain move / attack / place (atreidesCardActions.ts). */
export type PickAction =
  | 'tank-enemy' // Alia: an enemy Named Leader to the Regeneration Tank
  | 'tank-enemy-fedaykin' // Crysknife: one adjacent to a Fedaykin legion
  | 'elite-to-fedaykin' // Death Commandos
  | 'worm-next-to-worm' // Wall of Sandworms
  | 'worm-next-to-atreides' // Thumpers
  | 'wild-maker' // Shai-Hulud: the Wild Maker enters play
  | 'harvester-gurney' // Smugglers: Harvesters in Gurney's Sector
  | 'harvester-deep' // Dust Chasms: Deep Desert Harvesters in one Sector
  | 'push-enemy' // Sandtides
  | 'swap-tokens' // Stillsuits
  | 'deploy-cielago' // Cielago's Piping Message
  | 'kitab'; // Kitab al-Ibar: a Sietch moves to an empty Desert area next door

type BaseTool =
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
  | { kind: 'prescience' }
  | { kind: 'pick'; action: PickAction; n: number; label: string }
  /** Bill of Particulars: 1 Imperium marker 1 step down, no Ban. */
  | { kind: 'imperium-down' }
  /** Shai-Hulud with the Wild Maker in play: move / attack with its figure. */
  | { kind: 'wild-move' }
  | { kind: 'wild-attack' }
  /** Fremen Rockets: pick a Sector of yours, roll 3 dice, remove 1 Vehicle per sword / special. */
  | { kind: 'rockets' }
  /** Captured Ornithopter: remove 1 Ornithopter, 3 dice against a legion in a connected Sector. */
  | { kind: 'captured-orni' }
  /** Grandmother of a Storm: roll Coriolis storms now. */
  | { kind: 'storms' }
  /** Tested with the Gom Jabbar: enter the second Secret Objective. */
  | { kind: 'second-objective' }
  /** Fear Is the Mind-Killer / Eyes of Ibad: attach to a revealed Prescience card. */
  | { kind: 'attach'; what: 'fear' | 'eyes' }
  /** Our Family Atomics: detonate (if any Prescience marker is on step 4+). */
  | { kind: 'atomics' }
  /** The Voice in solo (house rule): the top Reinforcements card is discarded. */
  | { kind: 'voice-discard' };

/** `or`: tools sharing a key are alternatives ("move OR attack") — using one closes the others.
 *  `show`: the tool only applies in this state (a card's "If Gurney is already in play" branch). */
export type CardTool = BaseTool & { or?: string; show?: (s: GameState) => boolean; hint?: string };

const MOVE1: CardTool = { kind: 'move', n: 1 };
const DP: CardTool = { kind: 'desert-power' };
const PLAY: CardTool = { kind: 'play-card' };

const named = (s: GameState, name: string) => s.legions.some((l) => l.faction === 'atreides' && l.leaders.some((x) => x.kind === 'named' && x.name === name));
const gurneyIn = (s: GameState) => named(s, 'Gurney Halleck');
const gurneyOut = (s: GameState) => !gurneyIn(s);
const aliaIn = (s: GameState) => named(s, 'Alia');
const PAUL = ['Paul Atreides', "Paul-Muad'Dib"] as const;
const GURNEY_ENTERS: CardTool = { kind: 'place', where: 'empty-desert', what: 'Gurney Halleck + 2 Elites', show: gurneyOut, hint: 'Gurney Halleck enters play' };

/** Board shortcuts each Atreides card offers (in printed order). Cards not listed are resolved by hand. */
export const ATREIDES_CARD_TOOLS: Record<string, CardTool[]> = {
  war_plan: [{ ...MOVE1, or: 'act' }, { kind: 'attack', or: 'act' }],
  alia_the_abomination: [
    { ...PLAY, show: (s) => !aliaIn(s), hint: 'If Reverend Mother Jessica is in play, Alia enters play first' },
    { kind: 'pick', action: 'tank-enemy', n: 1, label: 'Send 1 enemy Named Leader to the Regeneration Tank', show: aliaIn, hint: 'Alia is in play — then draw 2 Planning cards' },
  ],
  smugglers_a: [
    GURNEY_ENTERS,
    { kind: 'wormsigns', n: 2, show: gurneyIn },
    { kind: 'move', n: 1, filter: { named: ['Gurney Halleck'] }, show: gurneyIn },
  ],
  smugglers_b: [GURNEY_ENTERS, { kind: 'place', where: 'gurney-legion', what: '2 Elites with Gurney', show: gurneyIn }],
  smugglers_c: [GURNEY_ENTERS, { kind: 'pick', action: 'harvester-gurney', n: 2, label: "Remove 2 harvesters in Gurney's Sector", show: gurneyIn }],
  the_voice: [{ kind: 'voice-discard' }, PLAY],
  death_commandos: [
    { kind: 'pick', action: 'elite-to-fedaykin', n: 2, label: 'Replace 2 Elites with 2 Fedaykin' },
    { kind: 'move', n: 2, filter: { fedaykin: true } },
  ],
  chatt_the_leaper: [{ kind: 'place', where: 'sietch', what: '2 Fedaykin + 1 Naib' }],
  truthtrance: [PLAY],
  adab_the_demanding_memory: [PLAY],
  alam_al_mithal: [{ kind: 'prescience' }],
  usul_the_base_of_the_pillar: [DP, PLAY],
  voice_from_the_outer_world: [
    { kind: 'place', where: 'legion', what: 'Paul + 1 Fedaykin' },
    { kind: 'move', n: 1, filter: { named: PAUL }, or: 'act' },
    { kind: 'attack', surprise: true, filter: { named: PAUL }, or: 'act' },
  ],
  our_family_atomics: [
    { kind: 'atomics', show: (s) => !s.atomicsArea },
    { ...PLAY, show: (s) => !s.atomicsArea },
    { ...DP, show: (s) => !!s.atomicsArea, hint: 'Atomics already detonated: take 2 consecutive Desert Power actions' },
    { ...DP, show: (s) => !!s.atomicsArea },
  ],
  kitab_al_ibar: [{ kind: 'pick', action: 'kitab', n: 1, label: 'Move a sietch (and your pieces there) to an empty Desert area next to it' }],
  battle_language: [
    { kind: 'move', n: 1, filter: { leader: true }, or: 'act' },
    { kind: 'attack', surprise: true, filter: { leader: true }, or: 'act' },
  ],
  bill_of_particulars: [{ kind: 'imperium-down' }, PLAY],
  shai_hulud: [
    { kind: 'pick', action: 'wild-maker', n: 1, label: 'Place the Wild Maker in an empty Desert area', show: (s) => !s.wildMakerInPlay, hint: 'The Wild Maker enters play, spent' },
    { kind: 'wild-move', show: (s) => !!s.wildMakerInPlay && s.sandworms.some((w) => w.wild) },
    { kind: 'wild-attack', show: (s) => !!s.wildMakerInPlay && s.sandworms.some((w) => w.wild) },
  ],
  wall_of_sandworms: [{ kind: 'pick', action: 'worm-next-to-worm', n: 1, label: 'Place 1 sandworm next to another sandworm' }, DP],
  dust_chasms: [{ kind: 'pick', action: 'harvester-deep', n: 2, label: 'Remove 2 Deep Desert harvesters (same Sector)' }, DP],
  crysknife: [
    { kind: 'move', n: 1, filter: { fedaykin: true } },
    { kind: 'pick', action: 'tank-enemy-fedaykin', n: 1, label: 'Send an adjacent enemy Named Leader to the Regeneration Tank' },
  ],
  cielagos_piping_message: [{ kind: 'pick', action: 'deploy-cielago', n: 1, label: 'Place 1 Deployment token in a sietch within 2 areas of a Harkonnen legion' }],
  jubba_cloaks: [{ kind: 'move', n: 1, filter: { leader: true, desert: true } }, PLAY],
  hieregs: [{ kind: 'place', where: 'empty-desert', what: '1 Regular', n: 2 }, DP],
  stillsuits: [
    { kind: 'move', n: 1, filter: { desert: true } },
    { kind: 'pick', action: 'swap-tokens', n: 2, label: 'Swap the Deployment tokens of 2 sietches' },
  ],
  i_am_stilgar_the_fremen: [{ kind: 'place', where: 'free-plateau', what: 'Stilgar + 2 Elites + 1 Regular' }],
  thumpers: [{ kind: 'pick', action: 'worm-next-to-atreides', n: 2, label: 'Place 2 sandworms next to your legions' }],
  fremen_rockets: [{ kind: 'rockets' }],
  captured_ornithopter: [{ kind: 'captured-orni' }],
  grandmother_of_a_storm: [{ kind: 'storms' }],
  tested_with_the_gom_jabbar: [{ kind: 'second-objective', hint: 'Then, draw 2 Planning cards' }],
  fear_is_the_mind_killer: [{ kind: 'attach', what: 'fear' }],
  eyes_of_ibad: [{ kind: 'attach', what: 'eyes' }],
  sandtides: [{ kind: 'pick', action: 'push-enemy', n: 1, label: 'Move an enemy legion in a Desert area to an empty adjacent area' }, DP],
};

/** The tools of a card that apply now (its "If … already in play" branch). */
export const cardToolsFor = (s: GameState, id: string): CardTool[] => (ATREIDES_CARD_TOOLS[id] ?? []).filter((t) => !t.show || t.show(s));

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
      // Your legions only (legionMatches is Atreides-only).
      return s.legions.filter((l) => legionMatches(l)).map((l) => l.area);
    case 'gurney-legion':
      return s.legions.filter((l) => legionMatches(l, { named: ['Gurney Halleck'] })).map((l) => l.area);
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
    case 'pick':
      return t.label;
    case 'imperium-down':
      return 'Move 1 Imperium marker 1 step down';
    case 'wild-move':
      return 'Move the Wild Maker';
    case 'wild-attack':
      return 'Attack with the Wild Maker';
    case 'rockets':
      return 'Fire: pick a Sector, roll 3 Combat dice';
    case 'captured-orni':
      return 'Remove an ornithopter and attack (3 Combat dice)';
    case 'storms':
      return 'Roll Coriolis storms';
    case 'second-objective':
      return 'Enter your second Secret Objective';
    case 'atomics':
      return 'Detonate the Family Atomics (a marker on step 4+)';
    case 'voice-discard':
      return 'Discard the top Reinforcements card (house rule)';
    case 'attach':
      return t.what === 'fear' ? 'Attach to a revealed Prescience card' : 'Attach to a revealed Prescience card (stays in play)';
  }
}
