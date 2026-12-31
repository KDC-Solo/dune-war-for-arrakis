// Game-state types for the Mahdi Solo Mode (headless, pure-TS).
//
// Source: docs/Dune_Rulebook_2_web.pdf (Mahdi Solo Mode p37+) and the fan summary
// (DuneWarForArrakis_v1.pdf p9). The player runs Atreides; this engine automates the
// Harkonnen. The physical board stays the source of truth — this models the state the
// AI rules need to decide the Harkonnen's actions.
//
// Board topology (areas / adjacency / sectors / sietch & settlement & testing-station
// LOCATIONS) lives in board.ts. This file models the *mutable* game state placed on top
// of that fixed topology.

import type { SectorId } from './board';

export type Faction = 'atreides' | 'harkonnen';

// ---------------------------------------------------------------------------
// Units & leaders
// ---------------------------------------------------------------------------

/** Unit tiers. `special_elite` = Sardaukar (Harkonnen) / Fedaykin (Atreides). */
export type UnitType = 'regular' | 'elite' | 'special_elite';

/** Generic leaders are Naib (Atreides) / Bashar (Harkonnen); named leaders are unique. */
export type LeaderKind = 'generic' | 'named';

export interface Leader {
  kind: LeaderKind;
  faction: Faction;
  /** Set for named leaders (e.g. "Beast Rabban"); omitted for generic Naib/Bashar. */
  name?: string;
  /** A named leader on the board may be in the regeneration tank (special action spent). */
  inRegenerationTank?: boolean;
}

/**
 * A legion = every unit + leader of one faction in one area.
 *
 * Harkonnen deployment tokens are tracked separately from revealed units: they are
 * facedown, count as 1 unit for stacking/movement, and have a fixed combat power of 2
 * (Mahdi solo special rule). Atreides deployment tokens behave the same way on the
 * board until revealed via guerrilla training / combat.
 */
export interface Legion {
  faction: Faction;
  /** Area id (see board.ts AREAS). */
  area: string;
  units: Record<UnitType, number>;
  /** Facedown deployment tokens present (each counts as 1 unit, combat power 2). */
  deploymentTokens: number;
  leaders: Leader[];
}

/** A legion with no pieces, used as a builder base. */
export function emptyLegion(faction: Faction, area: string): Legion {
  return {
    faction,
    area,
    units: { regular: 0, elite: 0, special_elite: 0 },
    deploymentTokens: 0,
    leaders: [],
  };
}

/** Total unit figures in a legion (excludes leaders; deployment tokens count as 1 unit). */
export function unitCount(l: Legion): number {
  return l.units.regular + l.units.elite + l.units.special_elite + l.deploymentTokens;
}

// ---------------------------------------------------------------------------
// Board features that carry mutable state (locations are fixed in board.ts)
// ---------------------------------------------------------------------------

/** Harkonnen settlement token (ranks are public). 6 at setup: Arrakeen III, Carthag II, 4 Pyon I. */
export interface SettlementState {
  area: string;
  rank: 1 | 2 | 3;
  destroyed: boolean;
}

/** Atreides sietch token (rank hidden until revealed). 8 at setup. */
export interface SietchState {
  area: string;
  /** Hidden rank; null while still facedown/unknown to the Harkonnen AI. */
  rank: 1 | 2 | 3 | null;
  revealed: boolean;
  destroyed: boolean;
  /** The sietch's own name (its Tactical card) when Kitab al-Ibar moved it to another area. */
  home?: string;
}

/** Ecological testing station — 6 fixed areas (board.ts testingStation); hidden value is secret. */
export interface TestingStationState {
  area: string;
  /** Revealed when an Atreides legion enters the area (grants a prescience point). */
  revealed: boolean;
}

// ---------------------------------------------------------------------------
// Vehicles & desert hazards
// ---------------------------------------------------------------------------

export type VehicleType = 'harvester' | 'carryall' | 'ornithopter';

/**
 * Vehicles never move once placed. Harvesters sit in desert areas (location = area id);
 * carryalls and ornithopters sit in air zones (location = air-zone id, see board.ts AIR_ZONES).
 */
export interface Vehicle {
  type: VehicleType;
  location: string;
}

/** Facedown wormsign token on an area (resolved in the Desert Hazards phase). */
export interface Wormsign {
  area: string;
}

/** A sandworm placed on an area. */
export interface Sandworm {
  area: string;
  /** The Wild Maker's figure (p32): a Sandworm for every rule, rolling 6 dice when it attacks. */
  wild?: boolean;
}

// ---------------------------------------------------------------------------
// Tactical cards (solo): each card names a sector + a sietch
// ---------------------------------------------------------------------------

/** Sector reference on a tactical card. The two central cards treat all 4 central sectors as one. */
export type TacticalSector = SectorId | 'central';

export interface TacticalCard {
  id: string;
  sector: TacticalSector;
  /** Area id of the sietch named on the card. */
  sietchId: string;
}

// ---------------------------------------------------------------------------
// The Spice Must Flow board, imperium bans, and tracks
// ---------------------------------------------------------------------------

export type ImperiumPower = 'choam' | 'spacing_guild' | 'landsraad';

/**
 * The Spice Must Flow board. The 3 imperium markers sit on step rows; the lowest marker's
 * row (the "active row") sets how many Harkonnen action dice are available and how many
 * vehicles enter this round. A marker that drops to the bottom activates that power's ban.
 */
export interface SpiceMustFlow {
  /** Step (row) index of each imperium marker. Higher = better for Harkonnen. */
  markers: Record<ImperiumPower, number>;
  /** Bans currently active (a marker has reached the bottom). */
  activeBans: ImperiumPower[];
  /** Saved spice for a later round (max 1, per the spice reserve rule). */
  spiceReserve: 0 | 1;
}

export interface Tracks {
  /** Supremacy track 0..10; the Harkonnen win at 10. Advances 1/round in solo. */
  supremacy: number;
  /** The 3 prescience markers' positions (Atreides progress). */
  prescience: [number, number, number];
}

// ---------------------------------------------------------------------------
// Cards / decks (modeled as pile sizes; card identities added when resolvers need them)
// ---------------------------------------------------------------------------

export type PlanningDeck = 'house_atreides' | 'fremen_ally' | 'house_harkonnen' | 'corrino_ally';

export interface Decks {
  /** Draw-pile sizes per planning deck (exhausted decks are not reshuffled). */
  planning: Record<PlanningDeck, number>;
  planningDiscard: Record<PlanningDeck, number>;
  prescienceDeck: number;
  /** Harkonnen reinforcements deck (Corrino + Harkonnen cards fueling extra combat dice). */
  reinforcements: number;
  /** Facedown wormsign tokens available to draw. */
  wormsignPool: number;
  /** Remaining tactical cards (reshuffled each round-end in solo). */
  tacticalDeck: number;
}

// ---------------------------------------------------------------------------
// Action dice
// ---------------------------------------------------------------------------

/** The 5 action-die results. (Desert Power is an Atreides free action, not a die face.) */
export type ActionResult = 'leadership' | 'strategy' | 'mentat' | 'deployment' | 'house';

/**
 * Dashboard slot caps: 3 per result for the Harkonnen (every column on the Giedi Prime board has
 * 3 slots; the solo reroll rule p38 triggers at 3 of a result) / 2 for Atreides. The "2 for
 * Deployment and House" in the solo Truthtrance note (p42) limits only which result that card
 * may choose — it is not a dashboard cap.
 */
export const DASHBOARD_SLOTS: Record<Faction, Record<ActionResult, number>> = {
  harkonnen: { leadership: 3, strategy: 3, mentat: 3, deployment: 3, house: 3 },
  atreides: { leadership: 2, strategy: 2, mentat: 2, deployment: 2, house: 2 },
};

// ---------------------------------------------------------------------------
// Round structure
// ---------------------------------------------------------------------------

/** Mahdi solo round sequence. */
export type RoundPhase =
  | 'start' // draw planning + 2 prescience; draw harvesting-sector & target-sietch tactical cards
  | 'vehicle_placement' // Harkonnen: harvesters, carryalls, ornithopters
  | 'action_resolution' // alternate turns; Harkonnen die rolled & resolved per AI criteria
  | 'desert_hazards' // place/resolve wormsigns, then coriolis storms
  | 'spice_harvesting' // collect spice, feed imperium markers
  | 'end'; // advance supremacy, reshuffle tactical deck

// ---------------------------------------------------------------------------
// Reserve pools (pieces off the board, available to deploy)
// ---------------------------------------------------------------------------

export interface HarkonnenReserve {
  units: Record<UnitType, number>;
  /** Facedown deployment tokens available (black+silver pool). */
  deploymentTokens: number;
  /** Generic Bashar leaders available. */
  bashars: number;
  /** Named leaders available to deploy (by name). Beast Rabban / Feyd-Rautha deploy first. */
  namedLeaders: string[];
  /**
   * Named leaders killed in battle/storms. They sit in the regeneration tank (not the deploy
   * pool) until regenerated back into play. Optional for back-compat with older saves.
   */
  regenerationTank?: string[];
  /** Slot (0 = leftmost of 5) of each leader in the tank; a name without one has just arrived
   *  and takes the leftmost slot when the tank is next settled (regenTank.ts). */
  regenerationSlots?: Record<string, number>;
  /** Named leaders permanently removed from the game (e.g. Rabban once Feyd-Rautha enters). */
  removedLeaders?: string[];
}

// ---------------------------------------------------------------------------
// Brain plans (M8 — human-like Harkonnen AI)
// ---------------------------------------------------------------------------

/** A brain's persistent intention, carried across dice and rounds until it expires or dies. */
export interface BrainPlan {
  /** Brain id that authored the plan — a different brain re-plans from scratch. */
  brain: string;
  /** 'push' = march on / assault the area; 'defend' = hold the threatened settlement there. */
  kind: 'push' | 'defend';
  /** Board area the plan is about (a sietch for pushes, a settlement for defends). */
  area: string;
  /** Round the plan was made; profiles keep a plan for `planHorizon` rounds. */
  round: number;
}

// ---------------------------------------------------------------------------
// Aggregate game state
// ---------------------------------------------------------------------------

/** 'recruit' = Easy, 'normal' = Normal, 'mahdi' = Hard (the rulebook); the rest are fan-made. */
export type HarkonnenLevel = 'recruit' | 'normal' | 'mahdi' | 'bashar' | 'baron' | 'mentat';

export interface GameState {
  /** Set only in a Muad'Dib game (the player is the Harkonnen): the bot's own pieces and the turn
   *  being worked through (muaddib/live.ts). */
  muad?: import('./muaddib/live').MuadGame;
  round: number;
  phase: RoundPhase;

  // Stateful board features (locations fixed in board.ts).
  settlements: SettlementState[];
  sietches: SietchState[];
  testingStations: TestingStationState[];

  // Pieces on the board.
  legions: Legion[];
  vehicles: Vehicle[];
  wormsigns: Wormsign[];
  sandworms: Sandworm[];
  /** The Wild Maker has entered play (a Shai-Hulud card, p32) — its card stays by your dashboard
   *  even when its figure is off the board. Optional for save-compatibility. */
  wildMakerInPlay?: boolean;
  /** Seek Out the 'Mahdi' (Corrino Ally): in your next Action turn Paul can't be placed or
   *  deployed, and his legion can't move or attack. Cleared when that turn ends. */
  paulPinned?: boolean;
  /** Where the Family Atomics token lies (p29): that Mountain area is a Desert area for the rest
   *  of the game. Null/absent = not detonated. */
  atomicsArea?: string | null;

  // This round's solo draws.
  harvestingSector: TacticalSector | null;
  /** Area id of the current target sietch (may switch to a temporary one during movement). */
  targetSietchId: string | null;

  // Economy & tracks.
  spice: SpiceMustFlow;
  tracks: Tracks;
  decks: Decks;

  /** Harkonnen pieces off the board, available to deploy. */
  harkonnenReserve: HarkonnenReserve;

  /** Bene Gesserit tokens: held by Atreides + the shared reserve (5 total at start). */
  beneGesserit: { atreides: number; reserve: number };

  /**
   * The Secret Objective card's 3 target scores (same order as `tracks.prescience`: Kwisatz
   * Haderach / Sand Dwellers / Jihad). The card is physical and secret, so the player enters it;
   * the Atreides win when every marker reaches its target. Optional for save-compatibility —
   * absent/null means "not entered yet".
   */
  atreidesObjective?: [number, number, number] | null;
  /** A second Secret Objective (Tested with the Gom Jabbar): completing either one wins. */
  atreidesObjective2?: [number, number, number] | null;
  /** Revealed Prescience card with Fear Is the Mind-Killer attached (claiming it: +2 to any
   *  marker); the card is discarded at the End of the Round. */
  prescienceFear?: string | null;
  /** Revealed Prescience card with Eyes of Ibad attached: it stays revealed and in play, round
   *  after round, until it is claimed. */
  prescienceEyes?: string | null;
  /** Hawat's Scheming cards set aside beside the board, waiting for a second copy (solo). */
  hawatSchemingWaiting?: number;
  /** Track milestones reached but not yet acknowledged by the player (see trackTriggers). */
  trackAlerts?: import('./trackTriggers').TrackTrigger[];

  /**
   * The current multi-round plan of a human-like Harkonnen brain (M8): a committed push toward
   * an objective or a defensive stand at a settlement. Written by `ensureBrainPlan`, read by
   * `decideHarkonnenAction` to bias candidates; ignored (and left untouched) by the Mahdi bot.
   * Optional for save-compatibility.
   */
  brainPlan?: BrainPlan | null;
  /** Who runs the Harkonnen (the difficulty setting, stamped on by the app). Missing = the rulebook. */
  harkonnenLevel?: HarkonnenLevel;
  /** The Harkonnen turn (round-die) that already used its 1 ornithopter (p41). */
  ornithopterTurn?: string;

  // Action-die pools (counts; faces are assigned as dice are rolled/placed).
  harkonnenUnusedDice: number;
  atreidesUnusedDice: number;
  /** What the player chose where the Harkonnen criteria leave options equal (p37, ties.ts). Lives only
   *  while an action is decided; it is never saved. */
  prefer?: string[];
  /** Harkonnen action dice resolved so far this round (reset by setupRound). Optional for
   *  save-compatibility — absent means 0. The SMF active row caps how many are available. */
  harkonnenDiceUsed?: number;
  /** Faces of the Harkonnen dice spent this round, in order (reset by setupRound). Drives the
   *  solo reroll rule: a face whose dashboard slots are full must be rolled again. Optional
   *  for save-compatibility. */
  harkonnenSpentFaces?: ActionResult[];
  /** Deck of the card on top of the Harkonnen planning discard pile (last card played with an
   *  effect). Drives the Mentat alternation start (p40). Optional for save-compatibility —
   *  absent means the pile is empty / unknown. */
  lastHarkonnenDiscard?: 'house_harkonnen' | 'corrino_ally';
  /** Atreides action dice spent so far this round (reset by setupRound). Optional for
   *  save-compatibility — absent means 0. The pool is atreidesDicePool: the 4 dice, plus a placed
   *  Bene Gesserit token (beneGesserit.ts). */
  atreidesDiceUsed?: number;
  /** Your UNUSED action dice by result, when you entered your roll (atreidesDice.ts, p17). Absent
   *  = not tracked (the app only counts dice). Reset by setupRound. */
  atreidesRoll?: Partial<Record<ActionResult, number>>;
  /** Whose action turn it is in the Action Resolution phase (p17: alternate, Atreides first; solo
   *  p38: one Harkonnen die after each Atreides turn). Reset by setupRound. Optional for
   *  save-compatibility — absent means the Atreides. */
  actionTurn?: 'atreides' | 'harkonnen';
  /** Named-leader cards whose special action was used this round — flipped facedown until the
   *  round ends (p19). Reset by setupRound. Optional for save-compatibility. */
  harkonnenSpentLeaders?: string[];
  /** Extra Harkonnen action dice taken this round from The Spice Must Flow board when the
   *  Harkonnen gain a Bene Gesserit token (solo p42). Reset by setupRound. */
  harkonnenBonusDice?: number;
  /** A Bene Gesserit token sits on your dashboard this round as an extra action die (p33).
   *  Reset by setupRound (an unused one comes back). Optional for save-compatibility. */
  atreidesBgSlotted?: boolean;
  /** Atreides leader cards whose special action was used this round — flipped facedown until the
   *  round ends (p19). Reset by setupRound. Optional for save-compatibility. */
  atreidesSpentLeaders?: string[];
  /** Prescience cards revealed this round (ids from prescienceCards.ts; the player enters them —
   *  the deck is physical). Cleared at the round end. Optional for save-compatibility. */
  prescienceRow?: string[];
  /** Revealed cards claimed this round (max 2, p28). Cleared at the round end. */
  prescienceClaimed?: string[];
  /** Unclaimed revealed cards the player chose to remove from the game at this round end (p28). */
  prescienceDiscard?: string[];
  /** Prescience cards out of the game (claimed, or removed at a round end). */
  prescienceGone?: string[];
  /** Atreides Named Leaders in the Regeneration Tank (Sietch Tabr, 3 slots), in arrival order,
   *  and their slots (regenTank.ts). Optional for save-compatibility. */
  atreidesTank?: string[];
  atreidesTankSlots?: Record<string, number>;
  /** Dice per faction that have already moved its tank this round (reset by setupRound). */
  tankTicks?: { atreides: number; harkonnen: number };
  /** Leaders that came out of each tank when it last moved. */
  tankReturned?: { atreides: string[]; harkonnen: string[] };
}

/** Total Harkonnen action dice (component list). */
export const HARKONNEN_ACTION_DICE = 8;

/** The Atreides action-dice pool (component list: 4 dice; the Harkonnen pool comes from SMF). */
export const ATREIDES_ACTION_DICE = 4;

/**
 * Solo reroll rule (p38): "if there are ever 3 spent Action dice on the Harkonnen dashboard
 * showing the same result and you get that result rolling an unused Action die, you must roll
 * it again" — the same 3 for every result.
 */
export function mustReroll(s: GameState, face: ActionResult): boolean {
  const spent = (s.harkonnenSpentFaces ?? []).filter((f) => f === face).length;
  return spent >= DASHBOARD_SLOTS.harkonnen[face];
}

// ---------------------------------------------------------------------------
// Component reference counts (from the rulebook component list)
// ---------------------------------------------------------------------------

export const COMPONENTS = {
  vehicles: { harvester: 8, carryall: 3, ornithopter: 6 },
  harkonnenUnits: { regular: 24, elite: 12, sardaukar: 8 },
  harkonnenBashars: 6,
  atreidesUnits: { regular: 16, elite: 8, fedaykin: 6 },
  wormsignTokens: 16,
  imperiumMarkers: 3,
  prescienceMarkers: 3,
  beneGesseritTokens: 5,
  testingStations: 6,
  sietches: 8,
  harkonnenSettlements: 6,
  harkonnenStartingDeploymentTokens: 12,
  tacticalCards: 8,
} as const;
