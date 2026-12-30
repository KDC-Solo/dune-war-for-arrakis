// Shared "effect step" machinery for resolving printed card / leader-ability text into ordered
// play STEPS. The app auto-applies the unambiguous mechanical steps (fixed-location unit
// placement, vehicle placement, deck draws) and renders the rest as player directives.
//
// Used by cardEffects.ts (planning cards) and leaderEffects.ts (named-leader specials).

import type { GameState, PlanningDeck, UnitType, VehicleType } from "./state";
import { emptyLegion, unitCount } from "./state";
import { upsertLegion } from "./applyAction";
import {
  placeHarvesters,
  placeCarryalls,
  placeOrnithopters,
} from "./vehiclePlacement";
import { areaLabel } from "./describeArea";
import { excessNote, harkonnenExcess, trimHarkonnenStack } from "./stacking";
import { stackingLimit } from "./imperiumBans";
import type { HarkonnenAction } from "./harkonnenActions";

export interface EffectStep {
  /** Human-readable directive for this step. */
  text: string;
  /** True if the engine applies it to state; false = the player resolves it on the board. */
  auto: boolean;
  /** Present iff `auto`: returns the next state. */
  apply?: (s: GameState) => GameState;
  /** Ground area ids to render as clickable chips in the UI (vehicle/unit placement steps). */
  groundLocations?: string[];
  /** Air-zone ids to render as clickable chips in the UI (carryall/ornithopter placement steps). */
  airLocations?: string[];
  /** Units a placement step asks for from the reserve (see flagReserveShortages). */
  wants?: Partial<Record<UnitType, number>>;
  /** Area a Leader goes to: skipped if no Unit is there for them to join (see placeLeader). */
  leaderArea?: string;
  /** A battle the player fights in the battle screen once the auto steps are applied. */
  fight?: CardFight;
}

/** An attack a card or leader special orders. */
export interface CardFight {
  action: Extract<HarkonnenAction, { kind: "attack_sietch" | "attack_legion" }>;
  surprise: boolean;
}

/** A Leader can't stand alone: when a Legion has no Units left, its Leaders are removed (p26). */
const hasUnits = (s: GameState, area: string) =>
  s.legions.some((l) => l.faction === 'harkonnen' && l.area === area && unitCount(l) > 0);

const UNIT_NAME: Record<UnitType, [string, string]> = {
  regular: ['Regular', 'Regulars'],
  elite: ['Elite', 'Elites'],
  special_elite: ['Sardaukar', 'Sardaukar'],
};

/** A placement that asks for more units than the reserve holds at that point places only what is
 *  there: say so in the step, so the table doesn't get figures the app never placed. */
export function flagReserveShortages(s: GameState, steps: EffectStep[]): EffectStep[] {
  let acc = s;
  return steps.map((st) => {
    let out = st;
    if (st.wants) {
      const short = (Object.keys(st.wants) as UnitType[])
        .filter((t) => (st.wants![t] ?? 0) > acc.harkonnenReserve.units[t])
        .map((t) => {
          const have = acc.harkonnenReserve.units[t];
          return `only ${have} ${UNIT_NAME[t][have === 1 ? 0 : 1]} left in the reserve`;
        });
      if (short.length > 0) out = { ...st, text: `${st.text} ⚠ The app counts ${short.join(' and ')}: place only those (if your box has more, a legion on the board is off — fix it).` };
      // p13: the area can't end above the stacking limit — say which figures come straight off.
      const area = st.groundLocations?.[0];
      if (area) {
        const here = acc.legions.find((l) => l.faction === 'harkonnen' && l.area === area) ?? emptyLegion('harkonnen', area);
        const hyp = { ...here, units: { ...here.units } };
        (Object.keys(st.wants) as UnitType[]).forEach((t) => {
          hyp.units[t] += Math.min(st.wants![t] ?? 0, acc.harkonnenReserve.units[t]);
        });
        const limit = stackingLimit(acc.spice.activeBans);
        const note = excessNote(harkonnenExcess(hyp, limit), limit);
        if (note) out = { ...out, text: `${out.text} ⚠ ${note}` };
      }
    }
    if (st.leaderArea && !hasUnits(acc, st.leaderArea))
      out = { ...st, text: `${st.text} ⚠ No Unit is there for the Leader to join (p26) — skip the Leader.` };
    if (st.auto && st.apply) acc = st.apply(acc);
    return out;
  });
}

export interface EffectResolution {
  /** Card id or leader name. */
  id: string;
  /** Display name. */
  name: string;
  steps: EffectStep[];
}

const DECK_LABEL: Record<PlanningDeck, string> = {
  house_harkonnen: "House Harkonnen",
  corrino_ally: "Corrino Ally",
  house_atreides: "House Atreides",
  fremen_ally: "Fremen Ally",
};

const UNIT_LABEL: Record<UnitType, [string, string]> = {
  regular: ["Regular Unit", "Regular Units"],
  elite: ["Elite Unit", "Elite Units"],
  special_elite: ["Sardaukar Unit", "Sardaukar Units"],
};

export function fmtUnits(units: Partial<Record<UnitType, number>>): string {
  const parts: string[] = [];
  (Object.keys(units) as UnitType[]).forEach((t) => {
    const n = units[t] ?? 0;
    if (n > 0) parts.push(`${n} ${UNIT_LABEL[t][n === 1 ? 0 : 1]}`);
  });
  return parts.join(" and ");
}

// --- step builders ---------------------------------------------------------

/** Place a fixed mix of Harkonnen units in a known area, drawn from the reserve. Auto. */
export function placeUnits(
  units: Partial<Record<UnitType, number>>,
  area: string,
  note?: string,
): EffectStep {
  return {
    text: `Place ${fmtUnits(units)} in ${areaLabel(area)}${note ? ` ${note}` : ""}.`,
    auto: true,
    groundLocations: [area],
    wants: units,
    apply: (s) => {
      const reserve = { ...s.harkonnenReserve.units };
      const add = emptyLegion("harkonnen", area);
      (Object.keys(units) as UnitType[]).forEach((t) => {
        const n = Math.min(units[t] ?? 0, reserve[t]);
        add.units[t] = n;
        reserve[t] = Math.max(0, reserve[t] - n);
      });
      // p13: anything over the stacking limit is removed at once (lowest Combat Power first).
      return trimHarkonnenStack(
        {
          ...s,
          legions: upsertLegion(s.legions, add),
          harkonnenReserve: { ...s.harkonnenReserve, units: reserve },
        },
        area,
      ).state;
    },
  };
}

/** Place 1 unit of one type in each of several fixed areas. Auto. */
export function placeOneEach(
  type: UnitType,
  areas: string[],
  label: string,
): EffectStep {
  return {
    text: `Place 1 ${UNIT_LABEL[type][0]} in ${label}.`,
    auto: true,
    groundLocations: [...areas],
    apply: (s) => {
      let legions = s.legions;
      const reserve = { ...s.harkonnenReserve.units };
      for (const area of areas) {
        if (reserve[type] <= 0) break;
        const add = emptyLegion("harkonnen", area);
        add.units[type] = 1;
        reserve[type] -= 1;
        legions = upsertLegion(legions, add);
      }
      let out: GameState = {
        ...s,
        legions,
        harkonnenReserve: { ...s.harkonnenReserve, units: reserve },
      };
      for (const area of areas) out = trimHarkonnenStack(out, area).state;
      return out;
    },
  };
}

/** Place vehicles via the placement engine (it picks the board spots). Auto. */
export function placeVehicles(
  s: GameState,
  counts: Partial<Record<VehicleType, number>>,
): EffectStep {
  // Compute positions now so the step text can name the exact spots.
  const newHarvesters = placeHarvesters(s, counts.harvester ?? 0);
  const harvesterAreas = [
    ...s.vehicles.filter((v) => v.type === "harvester").map((v) => v.location),
    ...newHarvesters,
  ];
  const newCarryalls = placeCarryalls(s, counts.carryall ?? 0, harvesterAreas);
  const newOrnithopters = placeOrnithopters(s, counts.ornithopter ?? 0);

  // Describe what the card says (from counts), not just what positions were found.
  const countParts: string[] = [];
  if (counts.harvester)
    countParts.push(
      `${counts.harvester} harvester${counts.harvester === 1 ? "" : "s"}`,
    );
  if (counts.carryall)
    countParts.push(
      `${counts.carryall} carryall${counts.carryall === 1 ? "" : "s"}`,
    );
  if (counts.ornithopter)
    countParts.push(
      `${counts.ornithopter} ornithopter${counts.ornithopter === 1 ? "" : "s"}`,
    );
  const text = countParts.length
    ? `Place ${countParts.join(" and ")} on the board:`
    : "No vehicles to place.";

  return {
    text,
    groundLocations: newHarvesters,
    airLocations: [...newCarryalls, ...newOrnithopters],
    auto: true,
    apply: (st) => {
      const vehicles = [...st.vehicles];
      const hrs = placeHarvesters(st, counts.harvester ?? 0);
      for (const loc of hrs)
        vehicles.push({ type: "harvester", location: loc });
      const hareas = [
        ...st.vehicles
          .filter((v) => v.type === "harvester")
          .map((v) => v.location),
        ...hrs,
      ];
      for (const loc of placeCarryalls(st, counts.carryall ?? 0, hareas))
        vehicles.push({ type: "carryall", location: loc });
      for (const loc of placeOrnithopters(st, counts.ornithopter ?? 0))
        vehicles.push({ type: "ornithopter", location: loc });
      return { ...st, vehicles };
    },
  };
}

/** The two Harkonnen planning decks, for the solo alternating draw. */
const HK_DECKS: PlanningDeck[] = ["house_harkonnen", "corrino_ally"];

/**
 * Take `count` cards off the Harkonnen planning piles, alternating decks starting with `first`
 * (solo p40). A pile that runs out is reshuffled from its discards (solo p42); if both are
 * exhausted, fewer cards come out. Returns the new piles and how many cards were taken.
 */
export function takeAlternating(
  s: GameState,
  first: PlanningDeck,
  count: number,
): { planning: GameState["decks"]["planning"]; discard: GameState["decks"]["planningDiscard"]; taken: number } {
  const planning = { ...s.decks.planning };
  const discard = { ...s.decks.planningDiscard };
  let i = HK_DECKS.indexOf(first);
  if (i < 0) i = 0;
  let taken = 0;
  for (let n = 0; n < count; n++) {
    let pulled = false;
    for (let tries = 0; tries < 2 && !pulled; tries++) {
      const d = HK_DECKS[(i + tries) % 2];
      if (planning[d] <= 0 && discard[d] > 0) {
        planning[d] = discard[d]; // reshuffle the discards into a new deck
        discard[d] = 0;
      }
      if (planning[d] > 0) {
        planning[d] -= 1;
        pulled = true;
      }
    }
    if (!pulled) break;
    taken += 1;
    i += 1;
  }
  return { planning, discard, taken };
}

/**
 * A card that lets the Harkonnen DRAW cards: solo rule (p40) — "draw them alternating between
 * the Harkonnen and Corrino decks and place them on the Reinforcements deck". Auto.
 */
export function draw(deck: PlanningDeck, count: number): EffectStep {
  if (deck !== "house_harkonnen" && deck !== "corrino_ally") {
    // Atreides decks never reach this path in solo; keep a plain pile decrement.
    return {
      text: `Draw ${count} ${DECK_LABEL[deck]} Planning card${count === 1 ? "" : "s"}.`,
      auto: true,
      apply: (s) => ({
        ...s,
        decks: {
          ...s.decks,
          planning: { ...s.decks.planning, [deck]: Math.max(0, s.decks.planning[deck] - count) },
        },
      }),
    };
  }
  return {
    text: `Draw ${count} Planning card${count === 1 ? "" : "s"} (alternating House Harkonnen / Corrino Ally) facedown onto the Reinforcements deck.`,
    auto: true,
    apply: (s) => {
      const { planning, discard, taken } = takeAlternating(s, deck, count);
      return {
        ...s,
        decks: {
          ...s.decks,
          planning,
          planningDiscard: discard,
          reinforcements: (s.decks.reinforcements ?? 0) + taken,
        },
      };
    },
  };
}

/**
 * "Draw N cards from <deck> and play them immediately" (solo Thufir / Gaius specials). Each card
 * is then played through the card picker, which takes it off its pile — so this step only
 * instructs (no state change here, avoiding a double count).
 */
export function drawAndPlay(deck: PlanningDeck, count: number): EffectStep {
  return manual(
    `Draw ${count} ${DECK_LABEL[deck]} Planning card${count === 1 ? "" : "s"} and play ${count === 1 ? "it" : "each"} immediately — pick ${count === 1 ? "it" : "each one"} under “Play a card”.`,
  );
}

/** A step the player resolves on the board (move / attack / choice). Not auto-applied. */
export function manual(
  text: string,
  locations?: { ground?: string[]; air?: string[] },
): EffectStep {
  return {
    text,
    auto: false,
    groundLocations: locations?.ground,
    airLocations: locations?.air,
  };
}

/** Place a leader ("Bashar" or a named leader) from the reserve into the legion in `area`. Auto. */
export function placeLeader(leader: string, area: string): EffectStep {
  const label = leader === "Bashar" ? "1 Bashar Leader" : leader;
  return {
    text: `Place ${label} in ${areaLabel(area)}.`,
    auto: true,
    groundLocations: [area],
    leaderArea: area,
    apply: (s) => {
      if (!hasUnits(s, area)) return s;
      const r = s.harkonnenReserve;
      let reserve = r;
      if (leader === "Bashar") {
        if (r.bashars <= 0) return s;
        reserve = { ...r, bashars: r.bashars - 1 };
      } else {
        if (!r.namedLeaders.includes(leader)) return s;
        reserve = { ...r, namedLeaders: r.namedLeaders.filter((n) => n !== leader) };
      }
      // upsertLegion MERGES contents, so hand it only the newly-added leader.
      const add = emptyLegion("harkonnen", area);
      add.leaders.push(
        leader === "Bashar"
          ? { kind: "generic", faction: "harkonnen" }
          : { kind: "named", faction: "harkonnen", name: leader },
      );
      return {
        ...s,
        legions: upsertLegion(s.legions, add),
        harkonnenReserve: reserve,
      };
    },
  };
}

/**
 * Discard one wormsign token per listed area (tokens return to the draw pool, matching the
 * hazard-phase rule). Areas may repeat when an area holds several tokens.
 */
export function discardWormsigns(areas: string[]): EffectStep {
  const labels = areas.map((a) => areaLabel(a)).join(", ");
  return {
    text: `Discard ${areas.length} wormsign${areas.length === 1 ? "" : "s"}: ${labels}.`,
    auto: true,
    groundLocations: [...new Set(areas)],
    apply: (s) => {
      const remaining = [...s.wormsigns];
      let removed = 0;
      for (const area of areas) {
        const i = remaining.findIndex((w) => w.area === area);
        if (i >= 0) {
          remaining.splice(i, 1);
          removed += 1;
        }
      }
      if (removed === 0) return s;
      return {
        ...s,
        wormsigns: remaining,
        decks: { ...s.decks, wormsignPool: s.decks.wormsignPool + removed },
      };
    },
  };
}

/** Swap up to `count` units of one type in the legion at `area` for another type from the reserve. Auto. */
export function replaceUnits(
  area: string,
  from: UnitType,
  to: UnitType,
  count: number,
): EffectStep {
  return {
    text: `Replace ${fmtUnits({ [from]: count })} in ${areaLabel(area)} with ${fmtUnits({ [to]: count })}.`,
    auto: true,
    groundLocations: [area],
    apply: (s) => {
      const leg = s.legions.find((l) => l.faction === "harkonnen" && l.area === area);
      if (!leg) return s;
      const n = Math.min(count, leg.units[from], s.harkonnenReserve.units[to]);
      if (n <= 0) return s;
      const updated = {
        ...leg,
        units: { ...leg.units, [from]: leg.units[from] - n, [to]: leg.units[to] + n },
      };
      const reserve = { ...s.harkonnenReserve.units };
      reserve[to] -= n;
      reserve[from] += n;
      return {
        ...s,
        // in-place swap: upsertLegion would MERGE and double the legion's contents
        legions: s.legions.map((l) => (l === leg ? updated : l)),
        harkonnenReserve: { ...s.harkonnenReserve, units: reserve },
      };
    },
  };
}

/** Apply every auto step in order, returning the resulting state. */
export function applyEffectSteps(s: GameState, steps: EffectStep[]): GameState {
  return steps.reduce(
    (acc, step) => (step.auto && step.apply ? step.apply(acc) : acc),
    s,
  );
}
