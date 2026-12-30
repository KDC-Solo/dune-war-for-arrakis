// Permanent changes to the board itself:
//  - The Family Atomics (rulebook p29–30): an Atomics token goes over one Mountain area, which
//    becomes a Desert area for the rest of the game, and exposes nearby Harkonnen settlements to
//    Coriolis Storms and Sandworms. A legion there is pushed to an adjacent free area chosen by
//    its opponent — or destroyed if there is none.
//  - Kitab al-Ibar (Fremen Ally card): a Sietch, with your pieces in its area, moves to an
//    adjacent empty Desert area. The sietch keeps its name (`home`) for the Tactical cards.

import type { GameState, Legion } from './state';
import type { Terrain } from './board';
import { unitCount } from './state';
import { ADJACENCY, AREAS } from './board';
import { combatPower } from './combatPower';
import { stackingLimitFor } from './imperiumBans';
import { harkonnenNeighbors } from './movement';
import { lostNamedLeaders, sendToTank } from './regenTank';
import { applyReserveDelta, reserveDeltaFromCasualties } from './reserve';
import { syncTokenPool } from './revealTokens';

// --- Terrain, as changed by the Atomics ------------------------------------------------------

export type AtomicsArea = 'splintered_rock' | 'hole_in_the_rock' | 'rimwall_west';

/** The 3 Family Atomics tokens and the settlements each exposes (p29–30). */
export const ATOMICS: Record<AtomicsArea, { name: string; exposes: string[] }> = {
  splintered_rock: { name: 'Splintered Rock', exposes: ['hagga_basin'] },
  hole_in_the_rock: { name: 'Hole in the Rock', exposes: ['imperial_basin'] },
  rimwall_west: { name: 'Rimwall West', exposes: ['imperial_basin', 'arrakeen'] },
};

/** An area's terrain in this game: the Atomics area has become Desert. */
export function terrainOf(area: string, s?: GameState | null): Terrain | null | undefined {
  if (s?.atomicsArea && s.atomicsArea === area) return 'desert';
  return AREAS[area]?.terrain;
}

/** A settlement area opened to Coriolis Storms and Sandworms by the Atomics (p29–30). */
export const atomicsExposed = (area: string, s?: GameState | null): boolean =>
  !!s?.atomicsArea && (ATOMICS[s.atomicsArea as AtomicsArea]?.exposes ?? []).includes(area);

// --- Detonating the Family Atomics -----------------------------------------------------------

const maxMarker = (s: GameState) => Math.max(...s.tracks.prescience);

/** Free action on your turn once any Prescience marker is on step 8+ (p28), once per game. */
export const atomicsAvailable = (s: GameState): boolean => !s.atomicsArea && maxMarker(s) >= 8;

/** Our Family Atomics: "Atomics immediately detonate if any marker is at step 4+". */
export const atomicsCardDetonates = (s: GameState): boolean => !s.atomicsArea && maxMarker(s) >= 4;

const live = (l: Legion) => unitCount(l) + l.leaders.length > 0;

/** The legion standing on an Atomics area, if any (only one faction can hold an area). */
export const legionOnAtomics = (s: GameState, area: string): Legion | undefined =>
  s.legions.find((l) => l.area === area && live(l));

/**
 * Adjacent free areas the displaced legion may go to (p8, p29): no enemy units, no enemy settlement
 * (or sietch) and no sandworm. A friendly legion doesn't stop it, if both fit the stacking limit.
 * The solo Harkonnen ignore impassable borders (p41).
 */
export function atomicsRefuges(s: GameState, area: string): string[] {
  const here = legionOnAtomics(s, area);
  if (!here) return [];
  const hk = here.faction === 'harkonnen';
  const limit = stackingLimitFor(here.faction, s.spice.activeBans);
  const enemyHomes = hk ? s.sietches : s.settlements;
  return (hk && !s.muad ? harkonnenNeighbors(area) : (ADJACENCY[area] ?? [])).filter((a) => {
    if (s.sandworms.some((w) => w.area === a) || enemyHomes.some((h) => h.area === a && !h.destroyed)) return false;
    const other = legionOnAtomics(s, a);
    return !other || (other.faction === here.faction && unitCount(other) + unitCount(here) <= limit);
  });
}

/** The Harkonnen choose where YOUR legion goes ("If you can, you choose": the best for them) —
 *  the refuge next to the most Harkonnen strength, exposed Desert first, then by name. An empty area
 *  comes before joining another of your legions, as when you retreat (p41). */
export function mahdiRefugeFor(s: GameState, area: string): string | null {
  const opts = atomicsRefuges(s, area);
  if (opts.length === 0) return null;
  const threat = (a: string) =>
    (ADJACENCY[a] ?? []).reduce((n, b) => {
      const h = s.legions.find((l) => l.faction === 'harkonnen' && l.area === b && live(l));
      return n + (h ? combatPower(h) : 0);
    }, 0);
  const sand = (a: string) => (terrainOf(a, s) === 'desert' ? 0 : 1);
  const joins = (a: string) => (legionOnAtomics(s, a) ? 1 : 0);
  return [...opts].sort((x, y) => joins(x) - joins(y) || threat(y) - threat(x) || sand(x) - sand(y) || x.localeCompare(y))[0];
}

/**
 * Place the Atomics token over `area`. A legion there moves to `refuge` (chosen by its opponent),
 * or is destroyed when `refuge` is null: its figures go back to the reserve and its Named Leaders
 * to the Regeneration Tank. Returns the new state and a note.
 */
export function detonateAtomics(s: GameState, area: AtomicsArea, refuge: string | null): { state: GameState; note: string } {
  const here = legionOnAtomics(s, area);
  let state: GameState = { ...s, atomicsArea: area };
  let note = `${ATOMICS[area].name} becomes a Desert area for the rest of the game; ${ATOMICS[area].exposes
    .map((a) => AREAS[a].name)
    .join(' and ')} ${ATOMICS[area].exposes.length > 1 ? 'are' : 'is'} now exposed to Coriolis Storms and sandworms.`;
  if (!here) return { state, note };
  const hk = here.faction === 'harkonnen';
  const who = hk ? 'The Harkonnen legion' : 'Your legion';
  if (refuge) {
    const other = s.legions.find((l) => l.faction === here.faction && l.area === refuge);
    const moved: Legion = other
      ? {
          ...other,
          units: {
            regular: other.units.regular + here.units.regular,
            elite: other.units.elite + here.units.elite,
            special_elite: other.units.special_elite + here.units.special_elite,
          },
          deploymentTokens: other.deploymentTokens + here.deploymentTokens,
          leaders: [...other.leaders, ...here.leaders],
        }
      : { ...here, area: refuge };
    state = { ...state, legions: [...s.legions.filter((l) => l !== here && l !== other), moved] };
    note += ` ${who} there moves to ${AREAS[refuge]?.name ?? refuge}.`;
    if (hk && s.wormsigns.some((w) => w.area === refuge)) note += ' It enters a wormsign: flip it now.';
    // An Atreides legion ending its movement with a lone harvester removes it, and it takes a station.
    if (!hk && s.vehicles.some((v) => v.type === 'harvester' && v.location === refuge)) {
      state = { ...state, vehicles: s.vehicles.filter((v) => !(v.type === 'harvester' && v.location === refuge)) };
      note += ' The harvester there is destroyed.';
    }
    if (!hk && s.testingStations.some((t) => t.area === refuge && !t.revealed))
      note += ' It reached a testing station: flip its token and pick the marker it advances (Atreides sheet).';
    return { state, note };
  }
  const legions = s.legions.filter((l) => l !== here);
  const lost = lostNamedLeaders(s.legions, legions, here.faction);
  state = { ...state, legions };
  if (hk) {
    const none: Legion = { ...here, units: { regular: 0, elite: 0, special_elite: 0 }, deploymentTokens: 0, leaders: [] };
    state = syncTokenPool({ ...state, harkonnenReserve: applyReserveDelta(s.harkonnenReserve, reserveDeltaFromCasualties(here, none)) });
  } else state = lost.reduce((acc, n) => sendToTank(acc, 'atreides', n), state);
  note += ` ${who} there has no free area to go to and is destroyed.`;
  if (lost.length > 0) note += ` ${lost.join(' and ')} to the Regeneration Tank.`;
  return { state, note };
}

// --- Kitab al-Ibar: move a Sietch -----------------------------------------------------------

/** "Empty": no figures or tokens at all (legions, vehicles, wormsigns, sandworms, sietches,
 *  settlements, testing stations). */
function emptyDesert(s: GameState, a: string): boolean {
  return (
    terrainOf(a, s) === 'desert' &&
    !s.legions.some((l) => l.area === a && live(l)) &&
    !s.vehicles.some((v) => v.location === a) &&
    !s.wormsigns.some((w) => w.area === a) &&
    !s.sandworms.some((w) => w.area === a) &&
    !s.sietches.some((si) => si.area === a && !si.destroyed) &&
    !s.settlements.some((st) => st.area === a && !st.destroyed) &&
    !(s.testingStations ?? []).some((t) => t.area === a && !t.revealed)
  );
}

export const kitabDestinations = (s: GameState, from: string): string[] => (ADJACENCY[from] ?? []).filter((a) => emptyDesert(s, a));

/** Sietches that can move: standing, not held by the Harkonnen, with an empty Desert next door. */
export const kitabSietches = (s: GameState): string[] =>
  s.sietches
    .filter((si) => !si.destroyed && !s.legions.some((l) => l.faction === 'harkonnen' && l.area === si.area && live(l)))
    .map((si) => si.area)
    .filter((a) => kitabDestinations(s, a).length > 0);

/** Move the Sietch in `from` (and your legion there) to `to`; the Target Sietch follows it. */
export function moveSietch(s: GameState, from: string, to: string): GameState {
  return {
    ...s,
    sietches: s.sietches.map((si) => (si.area === from ? { ...si, area: to, home: si.home ?? from } : si)),
    legions: s.legions.map((l) => (l.faction === 'atreides' && l.area === from ? { ...l, area: to } : l)),
    targetSietchId: s.targetSietchId === from ? to : s.targetSietchId,
  };
}

/** Where a sietch named on a Tactical card stands now (it may have moved with Kitab al-Ibar). */
export const sietchAreaOf = (s: GameState, home: string): string =>
  s.sietches.find((si) => (si.home ?? si.area) === home)?.area ?? home;
