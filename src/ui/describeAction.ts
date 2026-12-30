// Human-readable rendering of a resolved Harkonnen action (the instruction shown to the player).
// Pure & testable — no React. Turns a HarkonnenAction into a plain-English directive.

import { moveLegs, legFrom, legTo, type HarkonnenAction } from "../engine/harkonnenActions";
import { areaLabel } from "../engine/describeArea";
import { IMPASSABLE } from "../engine/board";

// Re-export so existing UI imports (`./describeAction`) keep working.
export { areaLabel };

// Impassable (red) border pairs, both directions, for quick lookup.
const IMPASSABLE_PAIRS = new Set<string>(
  IMPASSABLE.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]),
);

/** True if any step of a move path crosses an impassable (red) border — which the Harkonnen ignore. */
export function pathCrossesImpassable(path: readonly string[]): boolean {
  for (let i = 1; i < path.length; i++) {
    if (IMPASSABLE_PAIRS.has(`${path[i - 1]}|${path[i]}`)) return true;
  }
  return false;
}

/** Trailing note appended to a move that crosses a red border (a Harkonnen-only privilege). */
export const IMPASSABLE_NOTE =
  "crossing an impassable border — the Harkonnen ignore these";

function unitsPhrase(u: {
  regular: number;
  elite: number;
  special_elite: number;
}): string {
  const parts: string[] = [];
  if (u.regular) parts.push(`${u.regular} regular`);
  if (u.elite) parts.push(`${u.elite} elite`);
  if (u.special_elite) parts.push(`${u.special_elite} Sardaukar`);
  return parts.length ? parts.join(" + ") : "no units";
}

export { unitsPhrase };

/** A short headline for the action (for buttons / titles). */
export function actionHeadline(a: HarkonnenAction): string {
  switch (a.kind) {
    case "attack_sietch":
      return "Attack a sietch";
    case "attack_legion":
      return "Attack a legion";
    case "move":
      return a.also?.length ? `Move ${a.also.length + 1} legions` : "Move";
    case "deploy":
      return "Deploy";
    case "mentat":
      return "Mentat";
    case "house_replace":
      return "House — upgrade units";
    case "house_place_vehicles":
      return "House — place vehicles";
    case "house_both":
      return a.swaps.length > 0 ? "House — upgrade units and place vehicles" : "House — place vehicles";
    case "none":
      return "No action";
  }
}

/** Full instruction text for the player to execute on the physical board. */
export function describeAction(a: HarkonnenAction): string {
  switch (a.kind) {
    case "attack_sietch":
      return `Attack the sietch at ${areaLabel(a.sietch)} with the Harkonnen legion in ${areaLabel(
        a.attacker,
      )}${a.useOrnithopter ? ", using an ornithopter (troop-transport)" : ""}.`;
    case "attack_legion":
      return `Attack the Atreides legion in ${areaLabel(a.defender)} with the Harkonnen legion in ${areaLabel(
        a.attacker,
      )}.`;
    case "move":
      return moveLegs(a)
        .map(
          (m, i) =>
            `${i > 0 ? "Then move" : "Move"} the Harkonnen legion from ${areaLabel(legFrom(m))} to ${areaLabel(legTo(m))}${
              m.ornithopter ? " by ornithopter (remove it)" : ""
            }.${pathCrossesImpassable(m.path) ? ` (${IMPASSABLE_NOTE})` : ""}`,
        )
        .join(" ");
    case "deploy": {
      const lines = a.placements.map((p) => {
        const where = areaLabel(p.settlement);
        const units = unitsPhrase(p.units);
        const leader = p.leader ? ` and ${p.leader}` : "";
        return `${units}${leader} in ${where}`;
      });
      return `Deploy ${lines.join("; ")}.`;
    }
    case "mentat":
      return "Mentat: draw 2 Planning cards and play them immediately, alternating decks. Pick each card below as you draw it.";
    case "house_replace":
      return `House: replace ${a.count} regular unit${a.count === 1 ? "" : "s"} with elite${
        a.count === 1 ? "" : "s"
      } in the legion at ${areaLabel(a.legion)}.`;
    case "house_place_vehicles":
      return "House: place 2 vehicles (1 harvester + 1 ornithopter), following the vehicle-placement rules.";
    case "house_both":
      return `House: ${
        a.swaps.length > 0
          ? `${a.swaps.map((x) => `replace ${x.count} regular${x.count === 1 ? "" : "s"} with ${x.count === 1 ? "an elite" : "elites"} in ${areaLabel(x.area)}`).join(", ")}, then `
          : ""
      }place 1 harvester and 1 ornithopter, following the vehicle-placement rules.`;
    case "none":
      return `No Harkonnen action is possible (${a.reason}).`;
  }
}
