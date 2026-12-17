// Board actions for Atreides Planning cards that the plain move / attack / place shortcuts can't
// express (card texts in atreidesCards.ts). Each pair is "where may I tap" + "apply the tap".

import type { GameState, ImperiumPower, Legion } from './state';
import { unitCount } from './state';
import { ADJACENCY, AREAS } from './board';
import { standardNeighbors } from './moveTargets';
import { canPlaceSandworm } from './wormsigns';
import { isDesertArea } from './describeArea';
import { sendToTank } from './regenTank';
import { atreidesDeploySietches } from './atreidesTurn';
import { BOTTOM_ROW } from './spiceMustFlow';
import { airZoneSectors, airZonesConnectedToSector } from './movement';
import { applyHarkonnenHits } from './combat';
import { applyReserveDelta, reserveDeltaFromCasualties } from './reserve';
import type { SectorId } from './board';

const atAt = (s: GameState, a: string) => s.legions.find((l) => l.faction === 'atreides' && l.area === a);
const hkAt = (s: GameState, a: string) => s.legions.find((l) => l.faction === 'harkonnen' && l.area === a);
const live = (l: Legion | undefined) => !!l && unitCount(l) + l.leaders.length > 0;
const named = (l: Legion | undefined, name: string) => !!l?.leaders.some((x) => x.kind === 'named' && x.name === name);

/** Area of the Atreides legion holding a named leader, or null. */
export const atreidesLeaderArea = (s: GameState, name: string): string | null =>
  s.legions.find((l) => l.faction === 'atreides' && named(l, name))?.area ?? null;

/** A named Atreides leader on the board (Gurney, Alia, Reverend Mother Jessica…). */
export const atreidesLeaderInPlay = (s: GameState, name: string): boolean => atreidesLeaderArea(s, name) != null;

// --- Wild Maker (p32: enters play with a Shai-Hulud card; counts as a Sandworm) -------------

/** Sandworms on the board, the Wild Maker not counted (4 figures in the box). */
export const SANDWORM_FIGURES = 4;
export const standardSandworms = (s: GameState): number => s.sandworms.filter((w) => !w.wild).length;
export const wildMakerInPlay = (s: GameState): boolean => !!s.wildMakerInPlay;

/** Shai-Hulud: the Wild Maker enters play, spent, and its figure goes on an empty Desert area. */
export function wildMakerEnters(s: GameState, area: string): GameState {
  const spent = s.atreidesSpentLeaders ?? [];
  return {
    ...s,
    wildMakerInPlay: true,
    sandworms: [...s.sandworms.filter((w) => !w.wild), { area, wild: true }],
    atreidesSpentLeaders: spent.includes('Wild Maker') ? spent : [...spent, 'Wild Maker'],
  };
}

// --- Sandworm placement (Wall of Sandworms, Thumpers) ---------------------------------------

export type WormPlace = 'empty' | 'next-to-worm' | 'next-to-atreides';

export function sandwormPlaceAreas(s: GameState, where: WormPlace): string[] {
  return Object.keys(AREAS).filter((a) => {
    if (!canPlaceSandworm(s, a)) return false;
    const near = ADJACENCY[a] ?? [];
    if (where === 'next-to-worm') return near.some((b) => s.sandworms.some((w) => w.area === b));
    if (where === 'next-to-atreides') return near.some((b) => live(atAt(s, b)));
    return true;
  });
}

export const placeSandworm = (s: GameState, area: string): GameState => ({ ...s, sandworms: [...s.sandworms, { area }] });

// --- Enemy named leaders to the Regeneration Tank (Alia, Crysknife) -------------------------

/** Areas of Harkonnen legions with a named leader; `nearFedaykin`: only next to an Atreides
 *  legion containing a Fedaykin (Crysknife: "adjacent to this Legion"). */
export function enemyLeaderAreas(s: GameState, nearFedaykin = false): string[] {
  return s.legions
    .filter((l) => l.faction === 'harkonnen' && l.leaders.some((x) => x.kind === 'named'))
    .filter((l) => !nearFedaykin || (ADJACENCY[l.area] ?? []).some((b) => (atAt(s, b)?.units.special_elite ?? 0) > 0))
    .map((l) => l.area);
}

export const enemyLeadersAt = (s: GameState, area: string): string[] =>
  (hkAt(s, area)?.leaders ?? []).filter((x) => x.kind === 'named').map((x) => x.name!);

export const tankEnemyLeader = (s: GameState, name: string): GameState => sendToTank(s, 'harkonnen', name);

// --- Death Commandos: replace Elites on the board with Fedaykin ----------------------------

export const eliteLegionAreas = (s: GameState): string[] =>
  s.legions.filter((l) => l.faction === 'atreides' && l.units.elite > 0).map((l) => l.area);

export function eliteToFedaykin(s: GameState, area: string): GameState {
  return {
    ...s,
    legions: s.legions.map((l) =>
      l.faction === 'atreides' && l.area === area && l.units.elite > 0
        ? { ...l, units: { ...l.units, elite: l.units.elite - 1, special_elite: l.units.special_elite + 1 } }
        : l,
    ),
  };
}

// --- Harvesters (Smugglers: same Sector as Gurney; Dust Chasms: Deep Desert, one Sector) ----

export function harvesterAreas(s: GameState, opts: { sector?: string | null; deep?: boolean } = {}): string[] {
  return s.vehicles
    .filter((v) => v.type === 'harvester')
    .map((v) => v.location)
    .filter((a) => AREAS[a] && (!opts.sector || AREAS[a].sector === opts.sector) && (!opts.deep || AREAS[a].deep));
}

export function removeHarvester(s: GameState, area: string): GameState {
  const i = s.vehicles.findIndex((v) => v.type === 'harvester' && v.location === area);
  return i < 0 ? s : { ...s, vehicles: s.vehicles.filter((_, j) => j !== i) };
}

export const sectorOf = (area: string | null): string | null => (area && AREAS[area] ? AREAS[area].sector : null);

// --- Sandtides: move an enemy legion in a Desert area to an empty adjacent area -------------

const emptyArea = (s: GameState, a: string) =>
  !s.legions.some((l) => l.area === a && live(l)) &&
  !s.sandworms.some((w) => w.area === a) &&
  !s.sietches.some((si) => si.area === a && !si.destroyed) &&
  !s.settlements.some((st) => st.area === a && !st.destroyed);

export const enemyDesertLegionAreas = (s: GameState): string[] =>
  s.legions.filter((l) => l.faction === 'harkonnen' && live(l) && isDesertArea(l.area, s) && enemyPushTargets(s, l.area).length > 0).map((l) => l.area);

export const enemyPushTargets = (s: GameState, from: string): string[] => standardNeighbors(from).filter((a) => emptyArea(s, a));

export function moveEnemyLegion(s: GameState, from: string, to: string): GameState {
  return { ...s, legions: s.legions.map((l) => (l.faction === 'harkonnen' && l.area === from ? { ...l, area: to } : l)) };
}

// --- Bill of Particulars: 1 Imperium marker down 1 step, without activating its Ban ---------

export const canLowerImperium = (s: GameState, p: ImperiumPower): boolean => s.spice.markers[p] < BOTTOM_ROW;

export function lowerImperium(s: GameState, p: ImperiumPower): GameState {
  if (!canLowerImperium(s, p)) return s;
  return { ...s, spice: { ...s.spice, markers: { ...s.spice.markers, [p]: s.spice.markers[p] + 1 } } };
}

// --- Stillsuits: swap all Deployment tokens between 2 Sietches ------------------------------

export const standingSietches = (s: GameState): string[] => s.sietches.filter((si) => !si.destroyed).map((si) => si.area);

/** Swap the Atreides Deployment tokens of two sietch areas (a side may have none). */
export function swapSietchTokens(s: GameState, a: string, b: string): GameState {
  const ta = atAt(s, a)?.deploymentTokens ?? 0;
  const tb = atAt(s, b)?.deploymentTokens ?? 0;
  let legions = s.legions.map((l) => {
    if (l.faction !== 'atreides') return l;
    if (l.area === a) return { ...l, deploymentTokens: tb };
    if (l.area === b) return { ...l, deploymentTokens: ta };
    return l;
  });
  for (const [area, n] of [[a, tb], [b, ta]] as const)
    if (n > 0 && !legions.some((l) => l.faction === 'atreides' && l.area === area))
      legions = [...legions, { faction: 'atreides', area, units: { regular: 0, elite: 0, special_elite: 0 }, deploymentTokens: n, leaders: [] }];
  return { ...s, legions: legions.filter((l) => l.faction !== 'atreides' || unitCount(l) + l.leaders.length > 0) };
}

/** Leaders left with no Unit or token after a swap (they would be removed — p26). */
export const strandedLeaderAreas = (s: GameState): string[] =>
  s.legions.filter((l) => l.faction === 'atreides' && l.leaders.length > 0 && unitCount(l) === 0).map((l) => l.area);

// --- Cielago's Piping Message: a sietch within 2 Areas of a Harkonnen legion ----------------

export function cielagoSietches(s: GameState): string[] {
  const hk = s.legions.filter((l) => l.faction === 'harkonnen' && live(l)).map((l) => l.area);
  const within2 = (a: string) =>
    hk.some((h) => h === a || (ADJACENCY[a] ?? []).some((b) => b === h || (ADJACENCY[b] ?? []).includes(h)));
  return atreidesDeploySietches(s).filter(within2);
}

// --- Fremen Rockets: remove Harkonnen Vehicles in a Sector of yours or a connected Air Zone ---

export interface VehicleRef { type: 'harvester' | 'ornithopter' | 'carryall'; location: string }

/** Sectors holding one of your legions ("Choose a Sector containing any of your Legions"). */
export const atreidesLegionAreas = (s: GameState): string[] => s.legions.filter((l) => l.faction === 'atreides' && live(l)).map((l) => l.area);

export function rocketVehicles(s: GameState, sector: string): VehicleRef[] {
  const zones = new Set(airZonesConnectedToSector(sector as SectorId));
  return s.vehicles
    .filter((v) => (v.type === 'harvester' ? AREAS[v.location]?.sector === sector : zones.has(v.location)))
    .map((v) => ({ type: v.type as VehicleRef['type'], location: v.location }));
}

export function removeVehicle(s: GameState, v: VehicleRef): GameState {
  const i = s.vehicles.findIndex((x) => x.type === v.type && x.location === v.location);
  return i < 0 ? s : { ...s, vehicles: s.vehicles.filter((_, j) => j !== i) };
}

// --- Captured Ornithopter: remove 1 Ornithopter, then 3 dice against a legion in a connected Sector

export const ornithopterZones = (s: GameState): string[] => [...new Set(s.vehicles.filter((v) => v.type === 'ornithopter').map((v) => v.location))];

export function capturedOrniTargets(s: GameState, zone: string): string[] {
  const secs = new Set<string>(airZoneSectors(zone));
  return s.legions.filter((l) => l.faction === 'harkonnen' && live(l) && secs.has(AREAS[l.area]?.sector ?? '')).map((l) => l.area);
}

/** `hits` on the Harkonnen legion in `area` (their casualty order), casualties back to the reserve. */
export function hitHarkonnenLegion(s: GameState, area: string, hits: number): { state: GameState; steps: string[]; wiped: boolean } {
  const legion = hkAt(s, area);
  if (!legion || hits <= 0) return { state: s, steps: [], wiped: false };
  const { legion: after, steps } = applyHarkonnenHits(legion, hits);
  const wiped = unitCount(after) + after.leaders.length === 0;
  return {
    state: {
      ...s,
      legions: wiped ? s.legions.filter((l) => l !== legion) : s.legions.map((l) => (l === legion ? after : l)),
      harkonnenReserve: applyReserveDelta(s.harkonnenReserve, reserveDeltaFromCasualties(legion, after)),
    },
    steps,
    wiped,
  };
}
