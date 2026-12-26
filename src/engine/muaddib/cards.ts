// Muad'Dib: when the bot plays each of the 36 Atreides Planning cards, and how (playtest PDF p5–6).
//
// A card is looked at only on its listed steps and only while it is one of the newest in hand.
// PLAYS[id](t, step, risk) returns what to do if the condition holds now, or null to keep the card.

import { ADJACENCY, AREAS } from '../board';
import { atomicsCardDetonates, kitabDestinations, moveSietch } from '../boardChanges';
import {
  canLowerImperium, capturedOrniTargets, cielagoSietches, enemyDesertLegionAreas, enemyPushTargets, hitHarkonnenLegion, lowerImperium,
  moveEnemyLegion, ornithopterZones, placeSandworm, removeVehicle, rocketVehicles, standardSandworms, swapSietchTokens, tankEnemyLeader,
  wildMakerEnters, type VehicleRef,
} from '../atreidesCardActions';
import { ATREIDES_PLANNING_CARDS } from '../atreidesCards';
import { moveSandworm, sandwormDestinations } from '../atreidesTurn';
import { prescienceCard, prescienceDeck, prescienceRequirement, prescienceRow, prescienceClaimed, PAUL } from '../prescienceCards';
import { FACE_NAME } from '../atreidesDice';
import { sandwormAttackTargets } from '../sandwormAttack';
import { resolveCoriolisStorms, stormTargets } from '../storms';
import { terrainOf } from '../boardChanges';
import { isDesertArea } from '../describeArea';
import { unitCount, type ActionResult, type GameState, type ImperiumPower, type Legion } from '../state';
import { at, dist, harvesterIn, isNamed, legions, maxThreat, settlementAt, sietchAt, sietchStrength, stationAt, strength, threatensASietch, threatsTo, type Risk, type Table } from './table';
import {
  bestWormSpot, canDeploy, desertSetup, detonate, doAttack, draw, findAttack, freeMove, moveOptions, bestMove, buildScore, pressTarget,
  placeDeployment, sietchNearest, spendAny, usefulMove, weakestSettlement, wormStrike, desertPowerFree, type AttackMode, type MoveFilter,
} from './bot';

const CARD_NAME = new Map(ATREIDES_PLANNING_CARDS.map((c) => [c.id, c.name]));
export type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
type Play = (t: Table, step: Step, risk?: Risk) => (() => void) | null;

const next = (t: Table) => { playFromHand(t, 'any', undefined, true); };
const reg = (regular: number, elite = 0, special_elite = 0) => ({ regular, elite, special_elite });
const empty = (s: GameState, a: string) =>
  isDesertArea(a, s) && !s.legions.some((l) => l.area === a) && !sietchAt(s, a) && !harvesterIn(s, a) && !stationAt(s, a) &&
  !s.wormsigns.some((w) => w.area === a) && !s.sandworms.some((w) => w.area === a);
const emptyDeserts = (s: GameState) => Object.keys(AREAS).filter((a) => empty(s, a));
const nearestTo = (areas: string[], goals: string[]) => {
  const d = (a: string) => Math.min(...goals.map((g) => dist(a, g)), 99);
  return [...areas].sort((a, b) => d(a) - d(b) || a.localeCompare(b));
};
const stations = (s: GameState) => s.testingStations.filter((x) => !x.revealed).map((x) => x.area);
const held = (t: Table, r: Risk, add: number, cut = 0) => threatsTo(t.s, r.area).every((l) => strength(l) - (l.area === r.by.area ? cut : 0) <= r.def + add);
const goal = (t: Table) => (t.pressing ? pressTarget(t) : null) ?? weakestSettlement(t);
/** Take a Named Leader off the board or out of the waiting pool (never the tank) and put them in `area`. */
function placeLeader(t: Table, name: string, area: string) {
  t.set({ ...t.s, legions: t.s.legions.map((l) => ({ ...l, leaders: l.leaders.filter((x) => x.name !== name) })) });
  const l = at(t.s, 'atreides', area);
  if (l) t.set({ ...t.s, legions: t.s.legions.map((x) => (x === l ? { ...x, leaders: [...x.leaders, { kind: 'named', faction: 'atreides', name }] } : x)) });
}
/** Attack if the tests pass, else a useful move: War Plan and Battle Language. */
const attackOrMove = (t: Table, step: Step, mode: AttackMode, f: MoveFilter = {}) => {
  const a = step === 1 ? findAttack(t, 'exposed', mode) : (findAttack(t, 'settlement', mode) ?? findAttack(t, 'threat', mode));
  if (a) return () => doAttack(t, a);
  if (step !== 8) return null;
  return usefulMove(t, f) ? () => { freeMove(t, buildScore(t), f); } : null;
};
/** An option Desert Power has for this step: a strike at 3 and 4, a set-up at 7 and 8. */
const wormTarget = (t: Table) => t.s.sandworms.some((w) => sandwormAttackTargets(t.s, w.area).length > 0);
const desertFor = (t: Table, step: Step) => (step === 3 || step === 4 ? wormStrike(t) || desertSetup(t) : desertPowerFree(t));

function smugglers(then: Play): Play {
  return (t, step, risk) => {
    if (t.inPlay.has('Gurney Halleck')) return then(t, step, risk);
    if (step !== 8) return null;
    const spots = emptyDeserts(t.s);
    const near = spots.filter((a) => stations(t.s).some((g) => dist(a, g) === 1));
    const weak = weakestSettlement(t);
    const spot = near[0] ?? (weak ? nearestTo(spots, [weak])[0] : spots[0]);
    if (!spot || t.unitsFree().elite === 0) return null;
    return () => {
      t.inPlay.add('Gurney Halleck');
      t.addUnits(spot, reg(0, 2), [{ kind: 'named', faction: 'atreides', name: 'Gurney Halleck' }]);
    };
  };
}
const gurney = (t: Table) => legions(t.s, 'atreides').find((l) => isNamed(l, 'Gurney Halleck'));
/** Deep Desert Harvesters, other Harvesters, Ornithopters, Carryalls. */
const vehicleOrder = (a: VehicleRef, b: VehicleRef) => {
  const v = (x: VehicleRef) => (x.type === 'harvester' ? (AREAS[x.location]?.deep ? 0 : 1) : x.type === 'ornithopter' ? 2 : 3);
  return v(a) - v(b);
};

const PLAYS: Record<string, Play> = {
  // --- House Atreides
  war_plan: (t, step) => (step === 1 || step === 5 || step === 8 ? attackOrMove(t, step, { extraDie: 1 }) : null),
  battle_language: (t, step) => (step === 1 || step === 5 || step === 8 ? attackOrMove(t, step, { surprise: true, leader: true, cap4: true }, { leader: true }) : null),
  voice_from_the_outer_world: (t, step, risk) => {
    const paul = PAUL.find((n) => t.inPlay.has(n));
    if (!paul || (t.s.atreidesTank ?? []).includes(paul) || t.unitsFree().special_elite === 0) return null;
    const now = legions(t.s, 'atreides').find((l) => isNamed(l, paul));
    if (now && sietchAt(t.s, now.area) && maxThreat(t.s, now.area) > sietchStrength(t.s, now.area) - 1) return null;
    if (step === 3 && risk) {
      const l = at(t.s, 'atreides', risk.area);
      if (!l || unitCount(l) >= 6 || !held(t, risk, 2)) return null;
      return () => { t.addUnits(risk.area, reg(0, 0, 1)); placeLeader(t, paul, risk.area); };
    }
    if (step !== 1 && step !== 5) return null;
    const mode: AttackMode = { surprise: true, bonus: 2, bonusDice: 1 };
    const a = step === 1 ? findAttack(t, 'exposed', mode) : (findAttack(t, 'settlement', mode) ?? findAttack(t, 'threat', mode));
    if (!a || unitCount(at(t.s, 'atreides', a.from)!) >= 6) return null;
    return () => { t.addUnits(a.from, reg(0, 0, 1)); placeLeader(t, paul, a.from); doAttack(t, a); };
  },
  chatt_the_leaper: (t, step, risk) => {
    if (t.unitsFree().special_elite === 0) return null;
    const room = (a: string) => canStand(t, a) && unitCount(at(t.s, 'atreides', a) ?? ({ units: reg(0), deploymentTokens: 0 } as Legion)) < 6;
    const area = step === 3 && risk ? (room(risk.area) && held(t, risk, 3) ? risk.area : null) : step === 8 ? sietchNearest(t, [goal(t) ?? ''], room) : null;
    return area ? () => t.addUnits(area, reg(0, 0, 2), [{ kind: 'generic', faction: 'atreides' }]) : null;
  },
  death_commandos: (t, step) => {
    const elites = legions(t.s, 'atreides').filter((l) => l.units.elite > 0);
    if (step !== 8 || elites.reduce((n, l) => n + l.units.elite, 0) < 2 || t.unitsFree().special_elite < 2) return null;
    return () => {
      const near = nearestTo(elites.map((l) => l.area), t.s.settlements.filter((x) => !x.destroyed).map((x) => x.area));
      let n = 2;
      t.set({ ...t.s, legions: near.reduce((ls, a) => ls.map((l) => {
        if (l.faction !== 'atreides' || l.area !== a) return l;
        const k = Math.min(n, l.units.elite);
        n -= k;
        return { ...l, units: { ...l.units, elite: l.units.elite - k, special_elite: l.units.special_elite + k } };
      }), t.s.legions) });
      const m = bestMove(moveOptions(t, { fedaykin: true }), buildScore(t));
      freeMove(t, buildScore(t), { fedaykin: true });
      if (m) freeMove(t, buildScore(t), { fedaykin: true, exclude: [m.from, m.to] });
    };
  },
  smugglers_a: smugglers((t, step) => {
    const g = gurney(t);
    if (!g || (step !== 5 && step !== 8) || !moveOptions(t, { named: 'Gurney Halleck' }).length) return null;
    if (step === 5 && !usefulMove(t, { named: 'Gurney Halleck' })) return null;
    return () => { desertSetup(t, (l) => l.area === g.area); freeMove(t, buildScore(t), { named: 'Gurney Halleck' }); };
  }),
  smugglers_b: smugglers((t, step) => {
    const g = gurney(t);
    return g && step === 8 && unitCount(g) < 6 && t.unitsFree().elite > 0 ? () => t.addUnits(g.area, reg(0, 2)) : null;
  }),
  smugglers_c: smugglers((t, step) => {
    const g = gurney(t);
    if (!g || (step !== 4 && step !== 8)) return null;
    // "from the same Sector": Harvesters in it, and Vehicles in the Air Zones that touch it.
    const v = rocketVehicles(t.s, AREAS[g.area].sector).sort(vehicleOrder);
    return v.length >= 2 ? () => { for (const x of v.slice(0, 2)) t.set(removeVehicle(t.s, x)); } : null;
  }),
  alia_the_abomination: (t, step) => {
    if (step !== 8) return null;
    if (!t.inPlay.has('Alia')) return t.inPlay.has('Reverend Mother Jessica') ? () => { t.inPlay.add('Alia'); next(t); } : null;
    const l = legions(t.s, 'harkonnen').filter((x) => isNamed(x)).sort((a, b) => strength(b) - strength(a))[0];
    return l ? () => { t.set(tankEnemyLeader(t.s, l.leaders.find((x) => x.kind === 'named')!.name!)); draw(t, 2); } : null;
  },
  usul_the_base_of_the_pillar: (t, step) => {
    if (step === 7) return () => { desertFor(t, 7); next(t); };
    return (step === 3 || step === 4) && wormTarget(t) ? () => { wormStrike(t); next(t); } : null;
  },
  our_family_atomics: (t, step) => {
    if (step !== 8) return null;
    if (atomicsCardDetonates(t.s)) return () => { detonate(t); next(t); };
    return t.s.atomicsArea && wormTarget(t) ? () => { desertPowerFree(t); desertPowerFree(t); } : null;
  },
  fear_is_the_mind_killer: (t, step) => {
    if (step !== 2) return null;
    const c = open(t).find((x) => x.kind !== 'event' && prescienceRequirement(t.s, x.id).state === 'met');
    return c ? () => { t.say(`It goes on the Prescience card ${prescienceCard(c.id)!.title}: claiming that one advances any marker 2 more.`); t.set({ ...t.s, prescienceFear: c.id }); } : null;
  },
  adab_the_demanding_memory: (t, step) => {
    if (step !== 8) return null;
    const dead = prescienceRow(t.s).filter((id) => !prescienceClaimed(t.s).includes(id) && t.useful(prescienceCard(id)!.advance) === 0);
    if (dead.length === 0) return null;
    return () => {
      const s = { ...t.s, prescienceGone: [...(t.s.prescienceGone ?? []), ...dead], prescienceRow: prescienceRow(t.s).filter((x) => !dead.includes(x)) as string[] };
      const deck = prescienceDeck(s).map((c) => c.id as string);
      for (let i = 0; i < dead.length && deck.length > 0; i++) s.prescienceRow.push(deck.splice(Math.floor(t.rng() * deck.length), 1)[0]);
      t.set(s);
      next(t);
    };
  },
  alam_al_mithal: (t, step) => {
    const obj = t.s.atreidesObjective!;
    const p = t.s.tracks.prescience;
    const over = p.map((x, i) => x - obj[i]);
    const from = over.indexOf(Math.max(...over));
    if (step !== 2 || over[from] <= 0 || t.totalGap === 0) return null;
    return () => {
      const n = Math.min(over[from], t.gaps[t.bigGap]);
      const q = [...p] as [number, number, number];
      q[t.bigGap] += n;
      q[from] -= n;
      t.set({ ...t.s, tracks: { ...t.s.tracks, prescience: q } });
      draw(t, 2);
    };
  },
  tested_with_the_gom_jabbar: (t, step) => {
    if (step !== 8 || t.s.atreidesObjective2) return null;
    const rest = t.parts.objectives.filter((o) => o.join() !== t.s.atreidesObjective!.join());
    return () => { t.set({ ...t.s, atreidesObjective2: [...t.ask({ kind: 'objective' }, () => t.pick(rest))] as [number, number, number] }); draw(t, 2); };
  },
  // Two-player text (the app's own card data holds the Mahdi solo version, p42): "Choose 1 unused
  // opponent Action die. On the next turn, the Harkonnen player must use that die. Then, draw 2
  // Planning cards or play 1 Planning card."
  truthtrance: (t, step) => {
    if (step !== 8 || t.hkPool.length === 0) return null;
    return () => {
      t.forcedHk = (['mentat', 'deployment', 'house', 'strategy', 'leadership'] as ActionResult[]).find((f) => t.hkPool.includes(f)) ?? null;
      t.say(`On your next turn you must use a ${FACE_NAME[t.forcedHk!]} die.`);
      if (!playFromHand(t, 'any', undefined, true)) draw(t, 2);
    };
  },
  bill_of_particulars: (t, step) => {
    const p = (['choam', 'spacing_guild', 'landsraad'] as ImperiumPower[]).filter((x) => canLowerImperium(t.s, x)).sort((a, b) => t.s.spice.markers[b] - t.s.spice.markers[a])[0];
    return step === 8 && p ? () => { t.set(lowerImperium(t.s, p)); next(t); } : null;
  },
  the_voice: (t, step) =>
    step === 8 && t.ask({ kind: 'yesno', text: 'Do you hold any Planning card?' }, () => t.s.decks.reinforcements > 0)
      ? () => { t.say('Discard 1 Planning card of your choice.'); t.set({ ...t.s, decks: { ...t.s.decks, reinforcements: Math.max(0, t.s.decks.reinforcements - 1) } }); next(t); }
      : null,

  // --- Fremen Ally
  shai_hulud: (t, step) => {
    if (step !== 4 && step !== 8) return null;
    if (!t.s.wildMakerInPlay) { const a = bestWormSpot(t, 'empty'); return a ? () => t.set(wildMakerEnters(t.s, a)) : null; }
    const w = t.s.sandworms.find((x) => x.wild);
    if (!w) return null;
    const spots = [w.area, ...sandwormDestinations(t.s, w.area)];
    const a = spots.find((x) => sandwormAttackTargets(moveSandworm(t.s, w.area, x), x).length > 0);
    return a ? () => { if (a !== w.area) t.set(moveSandworm(t.s, w.area, a)); wormStrike(t); } : null;
  },
  wall_of_sandworms: (t, step) => {
    if ((step !== 3 && step !== 4 && step !== 8) || standardSandworms(t.s) >= 4) return null;
    const a = bestWormSpot(t, 'next-to-worm');
    return a ? () => { t.set(placeSandworm(t.s, a)); desertFor(t, step); } : null;
  },
  thumpers: (t, step) => {
    if ((step !== 4 && step !== 8) || standardSandworms(t.s) >= 4) return null;
    const a = bestWormSpot(t, 'next-to-atreides');
    if (!a) return null;
    return () => {
      t.set(placeSandworm(t.s, a));
      const b = standardSandworms(t.s) < 4 ? bestWormSpot(t, 'next-to-atreides', sandwormAttackTargets(t.s, a).slice(0, 1).map((x) => x.area)) : null;
      if (b) t.set(placeSandworm(t.s, b));
    };
  },
  dust_chasms: (t, step) => {
    if (step !== 4) return null;
    const by: Record<string, VehicleRef[]> = {};
    for (const v of t.s.vehicles) if (v.type === 'harvester' && AREAS[v.location]?.deep) (by[AREAS[v.location].sector] ??= []).push({ type: 'harvester', location: v.location });
    const best = Object.values(by).sort((a, b) => b.length - a.length)[0];
    return best ? () => { for (const v of best.slice(0, 2)) t.set(removeVehicle(t.s, v)); desertPowerFree(t); } : null;
  },
  fremen_rockets: (t, step) => {
    if (step !== 4 && step !== 8) return null;
    const best = [...new Set(legions(t.s, 'atreides').map((l) => AREAS[l.area].sector))].map((x) => rocketVehicles(t.s, x)).sort((a, b) => b.length - a.length)[0];
    if (!best || best.length < 2) return null;
    return () => {
      const r = t.rollCombat(3, 'Fremen Rockets');
      for (const v of best.sort(vehicleOrder).slice(0, r.hits + r.specials)) t.set(removeVehicle(t.s, v));
    };
  },
  captured_ornithopter: (t, step, risk) => {
    if (step !== 3 && step !== 4 && step !== 8) return null;
    const opts = ornithopterZones(t.s).flatMap((zone) => capturedOrniTargets(t.s, zone).map((area) => ({ zone, l: at(t.s, 'harkonnen', area)! })));
    const threat = opts.filter((o) => (risk ? o.l.area === risk.by.area : threatensASietch(t.s, o.l)));
    if (risk && !held(t, risk, 0, 1)) return null;
    const o = (threat.length || risk ? threat : opts).sort((a, b) => strength(b.l) - strength(a.l))[0];
    return o ? () => {
      t.set(removeVehicle(t.s, { type: 'ornithopter', location: o.zone }));
      const r = t.rollCombat(3, 'Captured Ornithopter', o.l.area);
      t.set(hitHarkonnenLegion(t.s, o.l.area, r.hits + r.specials).state);
    } : null;
  },
  grandmother_of_a_storm: (t, step) => {
    const x = stormTargets(t.s);
    return (step === 4 || step === 8) && (x.length >= 2 || x.some((y) => y.deep))
      ? () => t.set(resolveCoriolisStorms(t.s, (x) => { const r = t.rollCombat(2, 'Coriolis Storm', x.area); return { swords: r.hits, specials: r.specials }; }).state)
      : null;
  },
  sandtides: (t, step, risk) => {
    if (step !== 3 && step !== 8) return null;
    const from = enemyDesertLegionAreas(t.s).filter((a) => (risk ? a === risk.by.area : true)).sort((a, b) => Number(threatensASietch(t.s, at(t.s, 'harkonnen', b)!)) - Number(threatensASietch(t.s, at(t.s, 'harkonnen', a)!)))[0];
    if (!from) return null;
    const safe = enemyPushTargets(t.s, from).filter((a) => {
      const s2 = moveEnemyLegion(t.s, from, a);
      return risk ? threatsTo(s2, risk.area).every((l) => strength(l) <= risk.def) : !threatensASietch(s2, at(s2, 'harkonnen', a)!);
    });
    const to = safe[0] ?? (risk ? undefined : enemyPushTargets(t.s, from)[0]);
    return to ? () => { t.set(moveEnemyLegion(t.s, from, to)); desertFor(t, step); } : null;
  },
  crysknife: (t, step) => {
    if (step !== 8) return null;
    const m = bestMove(moveOptions(t, { fedaykin: true }), (x) => {
      const near = (ADJACENCY[x.to] ?? []).map((a) => at(t.s, 'harkonnen', a)).filter((l): l is Legion => !!l && isNamed(l));
      return near.length ? Math.max(...near.map(strength)) : null;
    });
    if (!m) return null;
    return () => {
      if (!freeMove(t, (x) => (x.from === m.from && x.to === m.to ? 1 : null), { fedaykin: true })) return;
      const l = (ADJACENCY[m.to] ?? []).map((a) => at(t.s, 'harkonnen', a)).filter((x): x is Legion => !!x && isNamed(x)).sort((a, b) => strength(b) - strength(a))[0];
      if (l) t.set(tankEnemyLeader(t.s, l.leaders.find((x) => x.kind === 'named')!.name!));
    };
  },
  cielagos_piping_message: (t, step, risk) => {
    const ok = cielagoSietches(t.s).filter((a) => canDeploy(t, a));
    const a = step === 3 && risk ? (ok.includes(risk.area) && held(t, risk, 2) ? risk.area : undefined) : step === 8 ? ok.sort((x, y) => sietchStrength(t.s, x) - sietchStrength(t.s, y))[0] : undefined;
    return a ? () => { placeDeployment(t, a, null); draw(t, 1); } : null;
  },
  kitab_al_ibar: (t, step, risk) => {
    if (step !== 3 || !risk) return null;
    const to = kitabDestinations(t.s, risk.area).map((a) => ({ a, v: maxThreat(moveSietch(t.s, risk.area, a), a) })).filter((x) => x.v < risk.threat).sort((x, y) => x.v - y.v)[0];
    return to ? () => t.set(moveSietch(t.s, risk.area, to.a)) : null;
  },
  stillsuits: (t, step, risk) => {
    if (step === 3 && risk) {
      const tok = (a: string) => at(t.s, 'atreides', a)?.deploymentTokens ?? 0;
      const mate = t.s.sietches.filter((x) => !x.destroyed && x.area !== risk.area && tok(x.area) > tok(risk.area)).find((x) => {
        const s2 = swapSietchTokens(t.s, risk.area, x.area);
        return maxThreat(s2, risk.area) <= sietchStrength(s2, risk.area) && maxThreat(s2, x.area) <= sietchStrength(s2, x.area);
      });
      return mate ? () => t.set(swapSietchTokens(t.s, risk.area, mate.area)) : null;
    }
    return (step === 5 || step === 8) && usefulMove(t, { desert: true }) ? () => { freeMove(t, buildScore(t), { desert: true }); } : null;
  },
  jubba_cloaks: (t, step) => ((step === 5 || step === 8) && usefulMove(t, { desert: true, leader: true }) ? () => { freeMove(t, buildScore(t), { desert: true, leader: true }); next(t); } : null),
  hieregs: (t, step) => {
    if ((step !== 7 && step !== 8) || t.unitsFree().regular < 2) return null;
    const spots = emptyDeserts(t.s);
    if (spots.length < 2) return null;
    return () => {
      const hs = t.s.vehicles.filter((v) => v.type === 'harvester').map((v) => v.location);
      for (const a of nearestTo(spots, stations(t.s).length ? stations(t.s) : hs).slice(0, 2)) t.addUnits(a, reg(1));
      desertPowerFree(t);
    };
  },
  i_am_stilgar_the_fremen: (t, step) => {
    if (step !== 8 || (t.s.atreidesTank ?? []).includes('Stilgar')) return null;
    const now = legions(t.s, 'atreides').find((l) => isNamed(l, 'Stilgar'));
    if (now && sietchAt(t.s, now.area) && maxThreat(t.s, now.area) > sietchStrength(t.s, now.area) - 1) return null;
    const free = Object.keys(AREAS).filter((a) => terrainOf(a, t.s) === 'plateau' && !settlementAt(t.s, a) && !at(t.s, 'harkonnen', a) && !t.s.sandworms.some((w) => w.area === a));
    const p = t.pressing ? pressTarget(t) : null;
    const a = nearestTo(free, p ? [p] : stations(t.s).length ? stations(t.s) : [weakestSettlement(t) ?? ''])[0];
    return a ? () => { t.addUnits(a, reg(1, 2)); placeLeader(t, 'Stilgar', a); draw(t, 1); } : null;
  },
  eyes_of_ibad: (t, step) => {
    if (step !== 8 || t.s.prescienceEyes) return null;
    const c = open(t).filter((x) => x.advance[t.bigGap] > 0 && prescienceRequirement(t.s, x.id).state !== 'met').sort((a, b) => b.advance[t.bigGap] - a.advance[t.bigGap])[0];
    return c ? () => t.set({ ...t.s, prescienceEyes: c.id }) : null;
  },
};
export const CARD_IDS = Object.keys(PLAYS);

const canStand = (t: Table, a: string) => !!sietchAt(t.s, a) && !at(t.s, 'harkonnen', a);
const open = (t: Table) => prescienceRow(t.s).filter((id) => !prescienceClaimed(t.s).includes(id)).map((id) => prescienceCard(id)!).filter((c) => t.useful(c.advance) > 0);

/** Play the newer qualifying card of the newest few. `free`: "Then, play 1 Planning card" costs no die. */
export function playFromHand(t: Table, step: Step | 'any', risk?: Risk, free = false): boolean {
  if (!free && t.atLeft <= 0) return false;
  for (let k = 1; k <= Math.min(t.tuning.newestCards, t.hand.length); k++) {
    const id = t.hand[t.hand.length - k];
    const steps: Step[] = step === 'any' ? [1, 2, 4, 5, 6, 7, 8] : [step];
    for (const x of steps) {
      const run = PLAYS[id]?.(t, x, risk);
      if (!run) continue;
      if (!free && !spendAny(t)) return false;
      t.hand.splice(t.hand.lastIndexOf(id), 1);
      t.stats.cards[id] = (t.stats.cards[id] ?? 0) + 1;
      t.note(`card ${id} (step ${x})`);
      t.say(`The bot plays ${CARD_NAME.get(id) ?? id}.`);
      run();
      return true;
    }
  }
  return false;
}
