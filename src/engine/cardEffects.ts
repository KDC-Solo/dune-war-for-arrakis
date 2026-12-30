// Planning-card effect resolution (Mahdi solo, Harkonnen decks).
//
// Turns each card's printed text into ordered, structured play STEPS the player executes on the
// board, auto-applying the unambiguous mechanical ones (see effectSteps.ts). Card DATA lives in
// planningCards.ts; this module encodes each card's effect as a step list.
//
// Cards printed with "of your choice" address the Harkonnen side — the bot. Those choices are
// made HERE by the AI (cardChoices.ts) so the player never has to pick against themselves: free
// placements are chosen and auto-applied, and move/attack choices come back as directives naming
// the exact legion, area, and target ("Mahdi's pick").

import type { GameState, Legion } from "./state";
import { emptyLegion } from "./state";
import { upsertLegion } from "./applyAction";
import { cardById } from "./planningCards";
import {
  type EffectStep,
  type EffectResolution,
  placeUnits,
  placeOneEach,
  placeVehicles,
  placeLeader,
  discardWormsigns,
  replaceUnits,
  draw,
  manual,
  applyEffectSteps,
  flagReserveShortages,
} from "./effectSteps";
import {
  chooseDeployLeader,
  harkonnenLegions,
  atreidesLegions,
  type HarkonnenAction,
} from "./harkonnenActions";
import { applyHarkonnenAction } from "./applyAction";
import { harkonnenNeighbors, harkonnenAreAdjacent } from "./movement";
import { combatPower } from "./combatPower";
import { areaLabel } from "./describeArea";
import {
  chooseFreeMountainArea,
  chooseEmptyDesertAreas,
  chooseSettlementForUnits,
  chooseWormsignDiscards,
  chooseLegionForLeader,
  chooseEliteSwaps,
  chooseTroopCarrierMove,
  chooseHunterSeekerTarget,
  chooseSpiesArea,
  chooseShigawire,
  sardaukarLegionAreas,
  recommendMove,
  recommendMoveOrAttack,
  actionText,
  actionAreas,
} from "./cardChoices";
import { enterPlay, removeFromGame, inPlay, leaderStatus, FEYD, RABBAN, THUFIR, GAIUS } from "./leaderEntry";
import { smfDieSetAside, harkonnenGainsBeneGesserit } from "./victory";
import { sendToTank } from "./regenTank";

const SHADDAM = "Emperor Shaddam IV";

export type {
  EffectStep as CardStep,
  EffectResolution as CardResolution,
} from "./effectSteps";
export { applyEffectSteps as applyCardSteps } from "./effectSteps";

// Settlement / village area ids (fixed board data).
const ARRAKEEN = "arrakeen";
const CARTHAG = "carthag";
const NORTH_POLE = "north_pole";
const VILLAGES = ["arsunt", "hagga_basin", "imperial_basin", "north_pole"];

const PICK = " (Mahdi's pick)";

/** An enemy Named Leader goes to the Atreides Regeneration Tank (auto: the app tracks the tank). */
const tankStep = (text: string, leader: string, area: string): EffectStep => ({
  text,
  auto: true,
  groundLocations: [area],
  apply: (st) => sendToTank(st, "atreides", leader),
});
const TOKEN_HINT =
  "A facedown Deployment token may hide a Sardaukar — tap the area → Reveal tokens to flip it.";

const hasSardaukar = (l: Legion) => l.units.special_elite > 0;

/** Area of the Harkonnen legion containing the named leader, if on the board. */
export function legionAreaOf(s: GameState, name: string): string | null {
  const leg = harkonnenLegions(s).find((l) =>
    l.leaders.some((ld) => ld.kind === "named" && ld.name === name && !ld.inRegenerationTank),
  );
  return leg?.area ?? null;
}

const WORM_HINT = " A wormsign is there — tap the area and reveal it.";
const SURPRISE = "It is a surprise attack.";

/**
 * "Place <named leader> in …": Place takes a piece from wherever it is — the pool, or relocated
 * from the board — but never from the Regeneration Tank (rulebook p18, "Deploy vs Place").
 */
function placeNamedLeader(s: GameState, name: string, area: string): EffectStep {
  const st = leaderStatus(s, name);
  if (st === "pool") return placeLeader(name, area);
  if (st === "tank") return manual(`${name} is in the Regeneration Tank — he can't be placed (p18); skip him.`);
  if (st !== "board") return manual(`${name} is not in play — skip him.`);
  const from = s.legions.find((l) => l.faction === "harkonnen" && l.leaders.some((x) => x.kind === "named" && x.name === name))!;
  if (from.area === area) return manual(`${name} is already in ${areaLabel(area)}.`);
  return {
    text: `Move ${name} from ${areaLabel(from.area)} into ${areaLabel(area)} ("Place" takes him from wherever he is — p18).`,
    auto: true,
    groundLocations: [from.area, area],
    apply: (st2) => {
      const src = st2.legions.find((l) => l.faction === "harkonnen" && l.leaders.some((x) => x.kind === "named" && x.name === name));
      if (!src) return st2;
      const leader = src.leaders.find((x) => x.kind === "named" && x.name === name)!;
      const legions = st2.legions.map((l) => (l === src ? { ...l, leaders: l.leaders.filter((x) => x !== leader) } : l));
      const add = emptyLegion("harkonnen", area);
      add.leaders.push(leader);
      return { ...st2, legions: upsertLegion(legions, add) };
    },
  };
}

/** An auto-applied Harkonnen move (same engine move as the regular Move directive). */
export function autoMove(
  s: GameState,
  mv: Extract<HarkonnenAction, { kind: "move" }>,
): EffectStep {
  const dest = mv.path[mv.path.length - 1];
  const worm = s.wormsigns.some((w) => w.area === dest);
  return {
    text: `${actionText(mv)}${PICK}.${worm ? WORM_HINT : ""}`,
    auto: true,
    groundLocations: actionAreas(mv),
    apply: (st) => applyHarkonnenAction(st, mv).state,
  };
}

/** Step carrying a move recommendation (auto-applied), or the fallback text when no move helps. */
export function moveStep(
  s: GameState,
  fallback: string,
  pred?: (l: Legion) => boolean,
): EffectStep {
  const mv = recommendMove(s, pred);
  return mv ? autoMove(s, mv) : manual(fallback);
}

/** A battle the player fights in the battle screen. */
function attackStep(a: HarkonnenAction, opts: { surprise?: boolean; suffix?: string } = {}, lead = ""): EffectStep {
  const text = actionText(a) ?? "";
  const suffix = [opts.surprise ? SURPRISE : "", opts.suffix ?? ""].filter(Boolean).join(" ");
  const step = manual(`${lead}${lead ? text.charAt(0).toLowerCase() + text.slice(1) : text}${PICK}.${suffix ? ` ${suffix}` : ""}`, {
    ground: actionAreas(a),
  });
  return a.kind === "attack_sietch" || a.kind === "attack_legion"
    ? { ...step, fight: { action: a, surprise: !!opts.surprise } }
    : step;
}

/** Step carrying a move-or-attack recommendation: a move auto-applies, an attack is a battle. */
export function moveOrAttackStep(
  s: GameState,
  fallback: string,
  pred?: (l: Legion) => boolean,
  opts: { attackOnly?: boolean; surprise?: boolean; suffix?: string } = {},
): EffectStep {
  const a = recommendMoveOrAttack(s, pred, { attackOnly: opts.attackOnly });
  if (!a || !actionText(a)) return manual(fallback);
  if (a.kind === "move") return autoMove(s, a);
  return attackStep(a, opts);
}

/**
 * "Move and attack": attack at once when a battle is in reach; otherwise move toward the target
 * (auto) and then attack from the destination if a favourable target is adjacent there. A sietch
 * 2 areas away is walked up to when that puts it next door: "Use an Ornithopter only if
 * necessary" (p39).
 */
export function moveThenAttackSteps(
  s: GameState,
  fallback: string,
  pred: (l: Legion) => boolean,
  opts: { surprise?: boolean } = {},
): EffectStep[] {
  const a = recommendMoveOrAttack(s, pred);
  if (!a || !actionText(a)) return [manual(fallback)];
  if (a.kind === "attack_sietch" && a.useOrnithopter) {
    const walk = recommendMove({ ...s, targetSietchId: a.sietch }, (l) => l.area === a.attacker, true);
    if (walk) {
      const to = walk.path[walk.path.length - 1];
      const near = recommendMoveOrAttack(applyHarkonnenAction(s, walk).state, (l) => l.area === to, { attackOnly: true });
      if (near?.kind === "attack_sietch" && near.sietch === a.sietch && !near.useOrnithopter)
        return [autoMove(s, walk), attackStep(near, opts, "Then ")];
    }
  }
  if (a.kind !== "move") return [attackStep(a, opts)];
  const dest = a.path[a.path.length - 1];
  const after = applyHarkonnenAction(s, a).state;
  const atk = recommendMoveOrAttack(after, (l) => l.area === dest, { attackOnly: true });
  return [
    autoMove(s, a),
    atk
      ? attackStep(atk, opts, "Then ")
      : manual(`Then attack from ${areaLabel(dest)} — no favourable target in reach, so no attack.`),
  ];
}

/** The strongest Atreides legion adjacent to any Harkonnen legion (or to `extraArea`). */
function artilleryTarget(s: GameState, extraArea?: string | null): string | null {
  const from = [
    ...harkonnenLegions(s).map((l) => l.area),
    ...(extraArea ? [extraArea] : []),
  ];
  const targets = atreidesLegions(s).filter((t) =>
    from.some((a) => harkonnenAreAdjacent(a, t.area)),
  );
  if (targets.length === 0) return null;
  targets.sort(
    (a, b) => combatPower(b) - combatPower(a) || a.area.localeCompare(b.area),
  );
  return targets[0].area;
}

/** Leader-placement step from the deploy priority (priority named → named → Bashar). */
export function deployLeaderStep(s: GameState, area: string, fallback: string): EffectStep {
  const leader = chooseDeployLeader(s);
  return leader ? placeLeader(leader, area) : manual(fallback);
}

/** "Then, play 1 Planning card" (solo p40): draw and play the next card at once, from the other deck. */
const PLAY_ONE_MORE = manual("Then play 1 Planning card: draw it from the other deck and play it at once (the app asks for it next).");

/** Cards whose resolution chains "play 1 Planning card" (the follow-up picker opens after). */
export function playMoreCount(res: EffectResolution | null): number {
  return res ? res.steps.filter((st) => st === PLAY_ONE_MORE).length : 0;
}

/** Leader is in play but not on the board (its figure waits in the pool). */

/**
 * "Move N Legions each containing …": the movement criteria pick each legion in turn (closest to
 * the target first, p40), skipping any that can't move; a legion moves at most once.
 */
function moveLegionsWith(s: GameState, n: number, pred: (l: Legion) => boolean, what: string): EffectStep[] {
  const steps: EffectStep[] = [];
  const moved = new Set<string>();
  let cur = s;
  for (let i = 0; i < n; i++) {
    const mv = recommendMove(cur, (l) => pred(l) && !moved.has(l.area));
    if (!mv) {
      steps.push(manual(`${i === 0 ? "Move" : "Then move"} a ${what} — none can move closer to the target sietch (the way on is full or blocked); skip.`));
      break;
    }
    steps.push(autoMove(cur, mv));
    cur = applyHarkonnenAction(cur, mv).state;
    moved.add(mv.path[mv.path.length - 1]);
  }
  return steps;
}

type CardBuilder = (s: GameState) => EffectStep[];

/** A destroyed Settlement's area "is no longer considered to contain a Settlement for any
 *  purposes" (p27), so a card that places in that Settlement places nothing there. */
const gone = (s: GameState, area: string) => s.settlements.some((st) => st.area === area && st.destroyed);
const goneStep = (area: string): EffectStep =>
  manual(`The ${areaLabel(area)} settlement is destroyed — nothing can be placed there (p27); skip.`);

/** One unit in each of the named Settlements still standing, plus a line naming the destroyed ones. */
function placeInStanding(s: GameState, type: "regular" | "elite", areas: string[], label: string): EffectStep[] {
  const up = areas.filter((a) => !gone(s, a));
  const down = areas.filter((a) => gone(s, a));
  if (down.length === 0) return [placeOneEach(type, areas, label)];
  return [
    ...(up.length > 0 ? [placeOneEach(type, up, up.map((a) => areaLabel(a)).join(", "))] : []),
    ...down.map(goneStep),
  ];
}

const CARD_STEPS: Record<string, CardBuilder> = {
  // --- House Harkonnen deck ---
  hard_times_and_oppression: (s) => [
    ...placeInStanding(s, "regular", VILLAGES, "each Village"),
    ...placeInStanding(s, "elite", [CARTHAG, ARRAKEEN], "both Carthag and Arrakeen"),
  ],
  forced_recruitment: (s) => gone(s, ARRAKEEN) ? [goneStep(ARRAKEEN)] : [
    placeUnits({ elite: 3 }, ARRAKEEN),
    deployLeaderStep(
      s,
      ARRAKEEN,
      "No Leader left in the reserve — skip the leader placement.",
    ),
  ],
  beloved_feyd_rautha: (s) => {
    const feydArea = legionAreaOf(s, "Feyd-Rautha");
    if (feydArea)
      return [placeUnits({ elite: 2 }, feydArea, "(Feyd-Rautha's legion)")];
    if (inPlay(s, FEYD))
      return [manual("Feyd-Rautha is in play but not on the board — no legion to reinforce.")];
    return [
      {
        text: "Feyd-Rautha enters play (into the Harkonnen pool); Beast Rabban is permanently removed from the game — take his card and figure off.",
        auto: true,
        apply: (st) => enterPlay(st, FEYD),
      },
      PLAY_ONE_MORE,
    ];
  },
  harkonnen_patrols: (s) => {
    const areas = chooseEmptyDesertAreas(s, 3);
    if (areas.length === 0)
      return [
        manual(
          "Place 3 Regular Units in empty Desert areas (1 per area) — no empty Desert area available.",
        ),
      ];
    const label = `${areas.map((a) => areaLabel(a)).join(", ")}${PICK}`;
    return [placeOneEach("regular", areas, label)];
  },
  arsunt_legion: (s) => {
    if (gone(s, "arsunt")) return [goneStep("arsunt")];
    const steps: EffectStep[] = [
      placeUnits({ elite: 1, regular: 1 }, "arsunt"),
      deployLeaderStep(
        s,
        "arsunt",
        "No Leader left in the reserve — skip the leader placement.",
      ),
    ];
    const after = applyEffectSteps(s, steps);
    steps.push(
      moveOrAttackStep(
        after,
        "Then move or attack with the legion in the Arsunt settlement.",
        (l) => l.area === "arsunt",
      ),
    );
    return steps;
  },
  barons_personal_guard: (s) => {
    const area =
      chooseSettlementForUnits(s, 2, [CARTHAG, ARRAKEEN]) ?? [CARTHAG, ARRAKEEN].find((a) => !gone(s, a));
    if (!area)
      return [goneStep(CARTHAG), goneStep(ARRAKEEN), moveStep(s, "Then move any legion — no useful move found; you may skip.")];
    const steps: EffectStep[] = [
      placeUnits({ elite: 2 }, area, "(Carthag or Arrakeen — Mahdi's pick)"),
    ];
    steps.push(placeNamedLeader(s, "Baron Harkonnen", area));
    const after = applyEffectSteps(s, steps);
    steps.push(moveStep(after, "Then move any legion — no useful move found; you may skip."));
    return steps;
  },
  // Solo override (p42): the first copy waits beside the board; the second triggers the effect.
  hawats_scheming: (s) =>
    !inPlay(s, THUFIR)
      ? [manual("Thufir Hawat is not in play — this card has no effect (p32).")]
      : (s.hawatSchemingWaiting ?? 0) > 0
      ? [
          {
            text: "A Hawat's Scheming is already waiting: discard both. Thufir Hawat is removed from the game and Gaius Helen Mohiam enters play (into the Harkonnen pool).",
            auto: true,
            apply: (st) => enterPlay(removeFromGame({ ...st, hawatSchemingWaiting: 0 }, THUFIR), GAIUS),
          },
        ]
      : [
          {
            text: "Place this card beside the board — no effect yet. The next Hawat's Scheming triggers it.",
            auto: true,
            apply: (st) => ({ ...st, hawatSchemingWaiting: 1 }),
          },
        ],
  evidence_of_rebellion: (s) => {
    const area = chooseSettlementForUnits(s, 2);
    return [
      area
        ? placeUnits({ elite: 2 }, area, PICK.trim())
        : manual("Place 2 Elite Units in any settlement — no settlement has room."),
      draw("house_harkonnen", 2),
    ];
  },
  polar_cap_factories: (s) => {
    const steps: EffectStep[] = gone(s, NORTH_POLE) ? [goneStep(NORTH_POLE)] : [
      placeUnits({ regular: 2, elite: 1 }, NORTH_POLE),
      s.harkonnenReserve.bashars > 0
        ? placeLeader("Bashar", NORTH_POLE)
        : manual("No Bashar left in the reserve — skip the leader placement."),
    ];
    if (gone(s, NORTH_POLE)) return steps; // no settlement, so no "Areas adjacent to" it either
    const adjacent = new Set(harkonnenNeighbors(NORTH_POLE));
    const signs = s.wormsigns.filter((w) => adjacent.has(w.area)).map((w) => w.area);
    steps.push(
      signs.length > 0
        ? discardWormsigns(signs)
        : manual("No wormsigns adjacent to the North Pole settlement — nothing to discard."),
    );
    return steps;
  },
  carthag_the_former_capital: (s) => gone(s, CARTHAG) ? [goneStep(CARTHAG)] : [
    placeUnits({ regular: 3, elite: 1 }, CARTHAG),
    deployLeaderStep(
      s,
      CARTHAG,
      "No Leader left in the reserve — skip the leader placement.",
    ),
  ],
  workhorse_of_arrakis: (s) => [
    placeVehicles(s, { harvester: 1, carryall: 1 }),
    draw("house_harkonnen", 2),
  ],
  spotter_control: (s) => {
    const picks = chooseWormsignDiscards(s, 3);
    return [
      picks.length > 0
        ? discardWormsigns(picks)
        : manual("No wormsigns on the board — nothing to discard."),
      draw("house_harkonnen", 2),
    ];
  },
  explosive_artillery: (s) => {
    const mv = recommendMove(s);
    const target = artilleryTarget(mv ? applyHarkonnenAction(s, mv).state : s);
    return [
      mv ? autoMove(s, mv) : manual("Move any legion — no useful move found; you may skip."),
      manual(
        `Then make a special attack against ${
          target
            ? `the Atreides legion in ${areaLabel(target)}${PICK}`
            : "an adjacent enemy legion (none in reach — skip)"
        }: roll 4 Combat dice, 1 Hit per sword and special result.`,
        target ? { ground: [target] } : undefined,
      ),
    ];
  },
  sandmasters: (s) => [
    placeVehicles(s, { harvester: 3 }),
    draw("house_harkonnen", 1),
  ],
  mudir_nahya_the_demon_ruler: (s) => {
    const area = chooseLegionForLeader(s);
    const rabban = leaderStatus(s, RABBAN);
    if (rabban === "removed") {
      // "If Rabban has been removed from play: Place 1 Leader and 2 Elite Units in any Legion."
      if (!area) return [manual("Place 1 Leader and 2 Elite Units in any legion — no Harkonnen legion on the board; skip.")];
      return [
        placeUnits({ elite: 2 }, area, "(Rabban is out of the game — Mahdi's pick)"),
        deployLeaderStep(s, area, "No Leader left in the reserve — skip the leader placement."),
      ];
    }
    if ((rabban === "pool" || rabban === "board") && area) {
      const steps: EffectStep[] = [
        placeNamedLeader(s, RABBAN, area),
        placeUnits({ elite: 1 }, area, PICK.trim()),
      ];
      const after = applyEffectSteps(s, steps);
      steps.push(
        moveOrAttackStep(
          after,
          `Make a surprise attack with the legion in ${areaLabel(area)} — no favourable target in reach, so no attack.`,
          (l) => l.area === area,
          { attackOnly: true, surprise: true },
        ),
      );
      return steps;
    }
    return [
      manual(
        `Move Beast Rabban${rabban === "board" ? " from his current legion" : ""} and 1 Elite Unit into ${
          area ? `the legion in ${areaLabel(area)} (Mahdi's pick)` : "any legion"
        }, then make a surprise attack with it. ${SURPRISE}`,
        area ? { ground: [area] } : undefined,
      ),
    ];
  },
  hunter_seeker: (s) => {
    const t = chooseHunterSeekerTarget(s);
    return [
      t
        ? tankStep(`Place ${t.leader} (in ${areaLabel(t.area)}) in the Regeneration Tank${PICK}.`, t.leader, t.area)
        : manual(
            "No enemy Named Leader shares a Sector with a Harkonnen legion — no effect.",
          ),
    ];
  },

  // --- Corrino Ally deck ---
  rage_overcame_shaddam_iv_a: (s) => {
    if (inPlay(s, SHADDAM)) {
      const area = chooseSettlementForUnits(s, 4) ?? s.settlements.find((st) => !st.destroyed)?.area;
      if (!area) return [manual("Every Harkonnen settlement is destroyed — nothing can be placed (p27); skip.")];
      return [
        placeUnits({ regular: 4 }, area, "(the Emperor is already in play — Mahdi's pick)"),
        placeNamedLeader(s, SHADDAM, area),
      ];
    }
    return [
      {
        text: "Emperor Shaddam IV enters play (into the Harkonnen pool).",
        auto: true,
        apply: (st) => enterPlay(st, SHADDAM),
      },
      PLAY_ONE_MORE,
    ];
  },
  rage_overcame_shaddam_iv_b: (s) => {
    if (inPlay(s, SHADDAM)) {
      const area = chooseLegionForLeader(s);
      if (area && leaderStatus(s, SHADDAM) !== "tank")
        return [
          placeNamedLeader(s, SHADDAM, area),
          placeUnits({ special_elite: 2 }, area, "(the Emperor is already in play — Mahdi's pick)"),
        ];
      return [
        manual(
          `Emperor Shaddam IV is already in play: place him and 2 Sardaukar Units in the legion in ${
            area ? areaLabel(area) : "any area"
          }${area ? PICK : ""}.`,
          area ? { ground: [area] } : undefined,
        ),
      ];
    }
    return [
      {
        text: "Emperor Shaddam IV enters play (into the Harkonnen pool).",
        auto: true,
        apply: (st) => enterPlay(st, SHADDAM),
      },
      PLAY_ONE_MORE,
    ];
  },
  rage_overcame_shaddam_iv_c: (s) => {
    if (inPlay(s, SHADDAM)) {
      const area = chooseLegionForLeader(s, hasSardaukar);
      if (!area)
        return [manual(`Emperor Shaddam IV is already in play: place him in a legion containing a Sardaukar — none visible. ${TOKEN_HINT}`)];
      const steps: EffectStep[] = [placeNamedLeader(s, SHADDAM, area)];
      const after = applyEffectSteps(s, steps);
      steps.push(
        ...moveThenAttackSteps(
          after,
          `Then move and make a surprise attack with the legion in ${areaLabel(area)} — no useful move; it holds.`,
          (l) => l.area === area,
          { surprise: true },
        ),
      );
      return steps;
    }
    return [
      {
        text: "Emperor Shaddam IV enters play (into the Harkonnen pool).",
        auto: true,
        apply: (st) => enterPlay(st, SHADDAM),
      },
      PLAY_ONE_MORE,
    ];
  },
  manipulation_of_others: () => [
    manual("Force your opponent to discard 2 Planning cards of their choice."),
    draw("corrino_ally", 2),
  ],
  breeding_program: (s) => [
    {
      text: smfDieSetAside(s)
        ? "Bene Gesserit token (solo p42): take 1 Action die from The Spice Must Flow board — the Harkonnen get 1 more die this round."
        : "Bene Gesserit token (solo p42): no die is set aside on The Spice Must Flow board — advance the Supremacy marker 1 step instead.",
      auto: true,
      apply: harkonnenGainsBeneGesserit,
    },
    PLAY_ONE_MORE,
  ],
  troop_carriers: (s) => {
    const mv = chooseTroopCarrierMove(s);
    return [
      mv
        ? {
            text: `Move the legion in ${areaLabel(mv.from)} directly to ${areaLabel(mv.to)}${PICK} (leaving a live settlement drops its 2 garrison tokens there).`,
            auto: true,
            groundLocations: [mv.from, mv.to],
            apply: (st: GameState) => applyHarkonnenAction(st, { kind: "move", legion: mv.from, path: [mv.from, mv.to] }).state,
          }
        : manual(
            "Move a legion from a settlement directly to an area containing one of your legions — no settlement legion is behind the front; skip.",
          ),
    ];
  },
  shigawire: (s) => {
    const pick = chooseShigawire(s);
    if (pick) {
      return [
        pick.dest
          ? autoMove(s, { kind: "move", legion: pick.legion, path: [pick.legion, pick.dest] })
          : manual(
              `The Sardaukar legion in ${areaLabel(pick.legion)} is already adjacent to ${pick.leader} — no move needed.`,
              { ground: [pick.legion] },
            ),
        tankStep(`Then place ${pick.leader} (in ${areaLabel(pick.leaderArea)}) in the Regeneration Tank${PICK}.`, pick.leader, pick.leaderArea),
      ];
    }
    return [
      manual(
        `Move a legion containing a Sardaukar — no enemy Named Leader is within reach, so Mahdi advances instead. ${TOKEN_HINT}`,
      ),
      moveStep(
        s,
        "No Sardaukar legion has a useful move — skip.",
        hasSardaukar,
      ),
      manual(
        "Then, if that legion ends adjacent to an enemy Named Leader, place that Leader in the Regeneration Tank.",
      ),
    ];
  },
  hope_clouds_observation: () => [
    manual(
      "Shuffle 1 revealed Prescience card back into the deck — Mahdi picks the one whose ongoing effect helps the Atreides most (extra dice or combat bonuses first).",
    ),
  ],
  reports_of_traitors: (s) => {
    // With your roll entered the app knows whether you hold an unused House die (atreidesDice.ts).
    if (!s.atreidesRoll) return [manual("Discard 1 of your opponent's unused Action dice showing a House result.")];
    if ((s.atreidesRoll.house ?? 0) <= 0)
      return [manual("The Atreides hold no unused House die — this card has no effect (Reinforcements deck).")];
    return [
      {
        text: "The Atreides discard 1 unused House die (removed from your dice).",
        auto: true,
        apply: (st) =>
          (st.atreidesRoll?.house ?? 0) > 0
            ? {
                ...st,
                atreidesRoll: { ...st.atreidesRoll, house: (st.atreidesRoll!.house ?? 0) - 1 },
                atreidesDiceUsed: (st.atreidesDiceUsed ?? 0) + 1,
              }
            : st,
      },
    ];
  },
  sardaukar_pogrom: (s) => {
    if (sardaukarLegionAreas(s).length === 0)
      return [
        manual(
          `Move 3 legions each containing a Sardaukar — none visible on the board. ${TOKEN_HINT} Legions without a Sardaukar don't move.`,
        ),
      ];
    const steps = moveLegionsWith(s, 3, hasSardaukar, "Legion containing a Sardaukar");
    steps.push(manual(`Up to 3 Sardaukar legions move. ${TOKEN_HINT}`));
    return steps;
  },
  sardaukars_manner: (s) => [
    moveOrAttackStep(
      s,
      `Move or make a surprise attack with a legion containing a Sardaukar — none visible with a useful action. ${TOKEN_HINT}`,
      hasSardaukar,
      { surprise: true },
    ),
  ],
  spies_all_over_arrakis: (s) => {
    const area = chooseSpiesArea(s);
    return [
      area
        ? manual(
            `Reveal the sietch and/or all Deployment tokens in ${areaLabel(area)}${PICK}.`,
            { ground: [area] },
          )
        : manual("Nothing hidden to reveal — no unrevealed sietch or facedown tokens."),
      draw("corrino_ally", 2),
    ];
  },
  full_control_of_the_air: (s) => {
    const veh = placeVehicles(s, { ornithopter: 2 });
    const after = applyEffectSteps(s, [veh]);
    return [
      veh,
      moveStep(after, "Then move a legion — no useful move found; you may skip."),
    ];
  },
  moving_the_battle_group: (s) => {
    const area = chooseFreeMountainArea(s);
    if (!area)
      return [
        manual(
          "Place 1 Bashar Leader and 2 Elite Units in a free Mountain area — no free Mountain area available.",
        ),
      ];
    return [
      placeUnits({ elite: 2 }, area, PICK.trim()),
      s.harkonnenReserve.bashars > 0
        ? placeLeader("Bashar", area)
        : manual("No Bashar left in the reserve — skip the leader placement."),
    ];
  },
  killers_without_mercy: (s) => [
    moveOrAttackStep(
      s,
      `Attack with a legion containing a Sardaukar — no favourable attack right now; Mahdi holds. ${TOKEN_HINT}`,
      hasSardaukar,
      {
        attackOnly: true,
        suffix:
          "At the end of each battle round, you may continue the battle without taking 1 Hit, even against a sietch.",
      },
    ),
  ],
  sardaukar_disguised: (s) => {
    const swaps = chooseEliteSwaps(s, 2);
    if (swaps.length === 0)
      return [
        manual(
          "Replace 2 Elite Units on the board with 2 Sardaukar Units — no Elite Units on the board (or no Sardaukar in the reserve); skip.",
        ),
        manual(`Then move 2 legions each containing a Sardaukar. ${TOKEN_HINT}`),
      ];
    const steps: EffectStep[] = swaps.map((sw) =>
      replaceUnits(sw.area, "elite", "special_elite", sw.count),
    );
    const after = applyEffectSteps(s, steps);
    steps.push(...moveLegionsWith(after, 2, hasSardaukar, "Legion containing a Sardaukar"));
    return steps;
  },
  i_decide_what_best_serves_his_majesty: (s) => {
    const area = chooseLegionForLeader(s, hasSardaukar);
    const aramsham = leaderStatus(s, "Captain Aramsham");
    if ((aramsham === "pool" || aramsham === "board") && area) {
      const steps: EffectStep[] = [placeNamedLeader(s, "Captain Aramsham", area)];
      const after = applyEffectSteps(s, steps);
      steps.push(
        moveOrAttackStep(
          after,
          `Then move or make a surprise attack with the legion in ${areaLabel(area)} — no useful action; it holds.`,
          (l) => l.area === area,
          { surprise: true },
        ),
      );
      return steps;
    }
    return [
      manual(
        `Place Captain Aramsham in a legion containing a Sardaukar${
          area ? ` — Mahdi's pick: the legion in ${areaLabel(area)}` : ""
        }, then move or make a surprise attack with it. ${TOKEN_HINT}`,
        area ? { ground: [area] } : undefined,
      ),
    ];
  },
  seek_out_the_mahdi: (s) => [
    moveStep(s, "Move a legion of your choice — no useful move found; you may skip."),
    {
      text: "In your next Action turn you cannot place or deploy Paul, nor move or attack with a legion containing him (the app holds his legion).",
      auto: true,
      apply: (st: GameState) => ({ ...st, paulPinned: true }),
    },
  ],
};

/**
 * Resolve a Harkonnen planning card into ordered play steps for the given state.
 * Returns null for an unknown id. Cards without an encoding fall back to a single
 * manual step carrying the printed text.
 */
export function resolveCardPlay(
  id: string,
  s: GameState,
): EffectResolution | null {
  const card = cardById(id);
  if (!card) return null;
  const build = CARD_STEPS[id];
  const steps = build ? build(s) : [manual(card.text)];
  return { id, name: card.name, steps: flagReserveShortages(s, steps) };
}

/**
 * Commit a played Harkonnen planning card: the card leaves its draw pile, its auto steps apply,
 * and it lands in that deck's discard pile — or, when no part of it could be resolved, on the
 * Reinforcements deck instead (solo p40: "the card has no effect and is placed on the
 * Reinforcements deck").
 */
export function commitCardPlay(
  s: GameState,
  id: string,
  opts: { noEffect?: boolean } = {},
): GameState {
  const card = cardById(id);
  const res = resolveCardPlay(id, s);
  if (!card || !res) return s;
  const deck = card.deck;
  const base = opts.noEffect ? s : applyEffectSteps(s, res.steps);
  const planning = { ...base.decks.planning, [deck]: Math.max(0, base.decks.planning[deck] - 1) };
  const decks = opts.noEffect
    ? { ...base.decks, planning, reinforcements: (base.decks.reinforcements ?? 0) + 1 }
    : {
        ...base.decks,
        planning,
        planningDiscard: { ...base.decks.planningDiscard, [deck]: base.decks.planningDiscard[deck] + 1 },
      };
  const onTop = !opts.noEffect && (deck === 'house_harkonnen' || deck === 'corrino_ally');
  return onTop ? { ...base, decks, lastHarkonnenDiscard: deck } : { ...base, decks };
}

/** Which card ids have a structured (non-fallback) step encoding. */
export function hasCardEncoding(id: string): boolean {
  return id in CARD_STEPS;
}

export type HarkonnenDeck = 'house_harkonnen' | 'corrino_ally';

/** Mentat (p40): the deck the first card is drawn from — Corrino Ally if the top discard is a
 *  House Harkonnen card, otherwise (Corrino on top, or empty pile) House Harkonnen. */
export function mentatStartDeck(s: GameState): HarkonnenDeck {
  return s.lastHarkonnenDiscard === 'house_harkonnen' ? 'corrino_ally' : 'house_harkonnen';
}

/** The other Harkonnen deck (Mentat draws alternate). */
export function otherHarkonnenDeck(d: HarkonnenDeck): HarkonnenDeck {
  return d === 'house_harkonnen' ? 'corrino_ally' : 'house_harkonnen';
}
