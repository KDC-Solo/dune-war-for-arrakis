// "Your action" — the Atreides turn made tap-first (rulebook p17–19). Pick what you're doing
// with the die you spend; the board then glows only the legal taps (your legions that can move or
// attack, sietches for a Deployment token, wormsign spots, sandworm moves), and the app spends
// the die on the first thing you record. Planning cards get one-tap shortcuts into the same modes.
// The guide panel content and the map wiring (glow / selectable / tap) come from one hook so
// App2 only routes taps here first.

import { useMemo, useState } from 'react';
import type { ActionResult, GameState } from '../engine/state';
import { FACE_NAME, defaultSpend, dieFor, facesLeft, noDieFor, rollCount, rollSummary, rollTracked } from '../engine/atreidesDice';
import { atreidesDicePool } from '../engine/beneGesserit';
import {
  ATREIDES_CARD_TOOLS,
  atreidesAttackers,
  atreidesDeploySietches,
  atreidesDiceLeft,
  atreidesMovers,
  deployAtreides,
  desertPowerWormsignAreas,
  moveSandworm,
  placeAreas,
  sandwormDestinations,
  spendAtreidesDie,
  toolLabel,
  type CardTool,
  type LegionFilter,
  type PlaceWhere,
  type PickAction,
  PAUL_NAMES,
} from '../engine/atreidesTurn';
import { sandwormAttackTargets } from '../engine/sandwormAttack';
import { desertPowerStatus } from '../engine/round';
import { ATREIDES_LEADER_NAMES } from '../engine/atreidesLeaders';
import {
  ATREIDES_LEADER_SPECIALS,
  FACE_LABEL,
  WILD_MAKER,
  aliaCanDiscard,
  aliaDiscardHarkonnenDie,
  leaderSpecial,
  leaderSpecialStatus,
  spendLeaderSpecial,
} from '../engine/atreidesLeaderSpecials';
import { HOUSE_ATREIDES_CARDS, FREMEN_ALLY_CARDS } from '../engine/atreidesCards';
import { areaLabel } from '../ui/describeAction';
import {
  SANDWORM_FIGURES,
  atreidesLeaderArea,
  canLowerImperium,
  cielagoSietches,
  eliteLegionAreas,
  eliteToFedaykin,
  enemyDesertLegionAreas,
  enemyLeaderAreas,
  enemyLeadersAt,
  enemyPushTargets,
  harvesterAreas,
  lowerImperium,
  moveEnemyLegion,
  placeSandworm,
  removeHarvester,
  sandwormPlaceAreas,
  sectorOf,
  standardSandworms,
  standingSietches,
  strandedLeaderAreas,
  swapSietchTokens,
  tankEnemyLeader,
  wildMakerEnters,
  atreidesLegionAreas,
  capturedOrniTargets,
  hitHarkonnenLegion,
  ornithopterZones,
  removeVehicle,
  rocketVehicles,
} from '../engine/atreidesCardActions';
import { StormRoller } from './PhasePanels';
import {
  ATOMICS,
  atomicsAvailable,
  atomicsCardDetonates,
  atomicsRefuges,
  detonateAtomics,
  kitabDestinations,
  kitabSietches,
  legionOnAtomics,
  moveSietch,
  type AtomicsArea,
} from '../engine/boardChanges';
import { ObjectiveInputs, completeObjective } from './ObjectiveInputs';
import { prescienceCard, prescienceRow } from '../engine/prescienceCards';
import { RuleInfo } from './RuleInfo';
import { StepTitle } from './Shell';
import { Icon } from './icons';
import { POWER_NAME, POWERS, PowerName } from './Markers';
import type { MovePick } from './AreaSheet';
import type { Game } from './useGame';

type Mode =
  | { kind: 'menu' }
  | { kind: 'move'; n: number; done: string[]; filter: LegionFilter; label: string }
  | { kind: 'attack'; surprise: boolean; filter: LegionFilter; from: string | null; battleLanguage?: boolean; warPlan?: boolean }
  | { kind: 'deploy'; leader: string; tokenOnly?: boolean; draw2?: boolean }
  | { kind: 'leader-pick' }
  | { kind: 'dp' }
  | { kind: 'wormsigns'; left: number }
  | { kind: 'worm-move'; left: number; from: string | null; moved: string[]; wild?: boolean }
  | { kind: 'worm-attack'; wild?: boolean }
  | { kind: 'pick'; action: PickAction; label: string; left: number; picked: string[]; from: string | null }
  | { kind: 'imperium' }
  | { kind: 'rockets'; sector: string | null; hits: number | null; removed: number }
  | { kind: 'orni'; zone: string | null; target: string | null; hits: number }
  | { kind: 'storms' }
  | { kind: 'objective2' }
  | { kind: 'attach'; what: 'fear' | 'eyes' }
  /** The Family Atomics: `free` = the step-8 free action (no die, the turn goes on). */
  | { kind: 'atomics'; free: boolean; token: AtomicsArea | null }
  | { kind: 'place'; where: PlaceWhere; what: string; left: number; done: string[] }
  | { kind: 'card' }
  | { kind: 'spend-any' };

interface CardState {
  id: string;
  played: boolean;
  /** Played through "Then, play 1 Planning card" — no die. */
  free: boolean;
  used: number[];
  /** A Named Leader's special action (its card's shortcuts) rather than a Planning card. */
  leader?: string;
  /** The leader whose special asks for this card (Lady Jessica: "Draw 1 Planning card. Then, play 1"). */
  via?: string;
  /** Indices of the card's tools that applied when it was played (its "If … in play" branch). */
  tools?: number[];
}

interface Turn {
  mode: Mode;
  /** The die for this action is spent with the first thing recorded. */
  dieOwed: boolean;
  /** With your roll entered: the result of the die this action spends (atreidesDice.ts). */
  face?: ActionResult;
  /** Something was recorded — closing the panel ends the turn (the Harkonnen roll next). */
  acted?: boolean;
  card: CardState | null;
}

const ALL_CARDS = [...HOUSE_ATREIDES_CARDS, ...FREMEN_ALLY_CARDS];
const VEHICLE_NAME = { harvester: 'Harvester', ornithopter: 'Ornithopter', carryall: 'Carryall' } as const;
/** Leader specials taken with a die (the Wild Maker's lives under Desert Power). */
const figureSpecials = ATREIDES_LEADER_SPECIALS.filter((l) => l.leader !== WILD_MAKER);
const cardName = (id: string) => ALL_CARDS.find((c) => c.id === id)?.name ?? id;
const VARIANT: Record<string, string> = { _a: ' (A)', _b: ' (B)', _c: ' (C)' };
const optionLabel = (c: (typeof ALL_CARDS)[number]) => `${c.name}${VARIANT[c.id.slice(-2)] ?? ''}`;

export interface AtreidesTurnHost {
  startMove: (pick: MovePick) => void;
  startBattle: (attacker: string, defender: string, surprise: boolean, battleLanguage?: boolean, warPlan?: boolean) => void;
  openArea: (area: string, edit?: 'atreides') => void;
  openPrescience: () => void;
  toast: (msg: string) => void;
  /** Your action turn is over: hand the turn to the Harkonnen. */
  turnDone: () => void;
}

/** The sandworms that can attack, and their targets with facedown tokens (to reveal first, p42). */
function wormAttackAreas(s: GameState, wild: boolean): string[] {
  const worms = s.sandworms.filter((w) => !wild || w.wild).map((w) => w.area);
  const hidden = worms
    .flatMap((a) => sandwormAttackTargets(s, a).map((t) => t.area))
    .filter((a) => s.legions.some((l) => l.faction === 'harkonnen' && l.area === a && l.deploymentTokens > 0));
  return [...new Set([...worms, ...hidden])];
}

export function useAtreidesTurn(game: Game, host: AtreidesTurnHost) {
  const { s, commit } = game;
  const [turn, setTurn] = useState<Turn | null>(null);
  const [obj2, setObj2] = useState<(number | null)[]>([null, null, null]);
  const mode = turn?.mode ?? null;

  /** Record something for this turn: the die is spent with the first record. */
  const charge = (next: GameState): GameState => {
    const owed = !!turn?.dieOwed;
    setTurn((t) => (t ? { ...t, dieOwed: false, acted: true } : t));
    return owed ? spendAtreidesDie(next, turn?.face) : next;
  };
  const setMode = (m: Mode) => setTurn((t) => (t ? { ...t, mode: m } : t));
  /** Close the panel; if anything was recorded, your turn is over. */
  const end = (acted = !!turn?.acted) => {
    setTurn(null);
    if (acted) host.turnDone();
  };
  /** A step finished: back to the card's shortcuts, or the turn is over. */
  const finish = (msg?: string) => {
    if (msg) host.toast(msg);
    if (turn?.card) setMode({ kind: 'card' });
    else end(true);
  };
  /** Start an action; `need` is the die result it takes (a House die stands in for any). */
  const start = (m: Mode, dieOwed = true, need?: ActionResult) =>
    setTurn({ mode: m, dieOwed, card: null, face: need ? dieFor(s, need) ?? undefined : undefined });
  /** Take a leader's special: spend the die (not for the Wild Maker — that's Desert Power), flip
   *  the card for the round, and show its shortcuts. */
  const takeLeader = (leader: string, die: boolean) => {
    const face = leaderSpecial(leader)?.face;
    const next = spendLeaderSpecial(die ? spendAtreidesDie(s, face && face !== 'desert_power' ? dieFor(s, face) ?? undefined : undefined) : s, leader);
    const sp = leaderSpecial(leader);
    commit(next, { headline: `${leader} — special action`, text: sp?.text ?? '' });
    // A special that is only "draw, then play 1 Planning card" (Lady Jessica, Reverend Mother
    // Jessica) goes straight to picking the card to play.
    if (sp && sp.tools.length === 1 && sp.tools[0].kind === 'play-card')
      setTurn({ mode: { kind: 'card' }, dieOwed: false, acted: true, card: { id: '', played: false, free: true, used: [], via: leader } });
    else setTurn({ mode: { kind: 'card' }, dieOwed: false, acted: true, card: { id: '', played: true, free: false, used: [], leader } });
  };

  // --- board wiring --------------------------------------------------------------------------
  const movers = useMemo(
    () => (mode?.kind === 'move' ? atreidesMovers(s, mode.filter, mode.done) : null),
    [mode, s],
  );
  const attackers = useMemo(() => (mode?.kind === 'attack' ? atreidesAttackers(s, mode.filter) : null), [mode, s]);
  const targets: string[] | null = useMemo(() => {
    if (!mode) return null;
    switch (mode.kind) {
      case 'move':
        return movers ? [...movers.keys()] : [];
      case 'attack':
        return mode.from ? attackers?.get(mode.from) ?? [] : [...(attackers?.keys() ?? [])];
      case 'deploy':
        return atreidesDeploySietches(s);
      case 'wormsigns':
        return desertPowerWormsignAreas(s);
      case 'worm-move':
        return mode.from
          ? [...sandwormDestinations(s, mode.from)]
          : s.sandworms.filter((w) => !mode.wild || w.wild).map((w) => w.area).filter((a) => !mode.moved.includes(a) && sandwormDestinations(s, a).size > 0);
      case 'worm-attack':
        return wormAttackAreas(s, !!mode.wild);
      case 'pick':
        return pickTargets(mode);
      case 'rockets':
        return mode.sector ? [] : atreidesLegionAreas(s);
      case 'orni':
        return mode.zone && !mode.target ? capturedOrniTargets(s, mode.zone) : [];
      case 'atomics':
        return mode.token ? atomicsRefuges(s, mode.token) : [];
      case 'place':
        return placeAreas(s, mode.where).filter((a) => !mode.done.includes(a));
      default:
        return null;
    }
  }, [mode, movers, attackers, s]);

  /** Where a card's tap-to-apply action may go (atreidesCardActions.ts). */
  function pickTargets(m: Extract<Mode, { kind: 'pick' }>): string[] {
    switch (m.action) {
      case 'tank-enemy':
        return m.from ? [] : enemyLeaderAreas(s);
      case 'tank-enemy-fedaykin':
        return m.from ? [] : enemyLeaderAreas(s, true);
      case 'elite-to-fedaykin':
        return eliteLegionAreas(s);
      case 'worm-next-to-worm':
        return sandwormPlaceAreas(s, 'next-to-worm');
      case 'worm-next-to-atreides':
        return sandwormPlaceAreas(s, 'next-to-atreides');
      case 'wild-maker':
        return sandwormPlaceAreas(s, 'empty');
      case 'harvester-gurney':
        return harvesterAreas(s, { sector: sectorOf(atreidesLeaderArea(s, 'Gurney Halleck')) });
      case 'harvester-deep':
        return harvesterAreas(s, { deep: true, sector: m.picked[0] ? sectorOf(m.picked[0]) : null });
      case 'push-enemy':
        return m.from ? enemyPushTargets(s, m.from) : enemyDesertLegionAreas(s);
      case 'swap-tokens':
        return standingSietches(s).filter((a) => !m.picked.includes(a));
      case 'deploy-cielago':
        return cielagoSietches(s);
      case 'kitab':
        return m.from ? kitabDestinations(s, m.from) : kitabSietches(s);
    }
  }

  /** Record one tap of a card action; stay for the next, or back to the card. */
  const pickDone = (m: Extract<Mode, { kind: 'pick' }>, next: GameState, text: string, id: string) => {
    commit(charge(next), { headline: m.label, text });
    if (m.left <= 1) finish();
    else setMode({ ...m, left: m.left - 1, picked: [...m.picked, id], from: null });
  };
  const tankLeader = (m: Extract<Mode, { kind: 'pick' }>, name: string, id: string) =>
    pickDone(m, tankEnemyLeader(s, name), `${name} → Harkonnen Regeneration Tank`, id);

  function onPick(m: Extract<Mode, { kind: 'pick' }>, id: string) {
    switch (m.action) {
      case 'tank-enemy':
      case 'tank-enemy-fedaykin': {
        const names = enemyLeadersAt(s, id);
        if (names.length === 1) tankLeader(m, names[0], id);
        else setMode({ ...m, from: id });
        return;
      }
      case 'elite-to-fedaykin':
        return pickDone(m, eliteToFedaykin(s, id), `${areaLabel(id)}: 1 Elite → 1 Fedaykin`, id);
      case 'worm-next-to-worm':
      case 'worm-next-to-atreides':
        if (standardSandworms(s) >= SANDWORM_FIGURES) {
          host.toast(`All ${SANDWORM_FIGURES} Sandworms are on the board — take one from elsewhere with the area sheet`);
          return;
        }
        return pickDone(m, placeSandworm(s, id), `Sandworm → ${areaLabel(id)}`, id);
      case 'wild-maker':
        return pickDone(m, wildMakerEnters(s, id), `The Wild Maker enters play (spent) → ${areaLabel(id)}`, id);
      case 'harvester-gurney':
      case 'harvester-deep':
        return pickDone(m, removeHarvester(s, id), `Harvester removed — ${areaLabel(id)}`, id);
      case 'push-enemy':
        if (!m.from) return setMode({ ...m, from: id });
        return pickDone(m, moveEnemyLegion(s, m.from, id), `Harkonnen legion ${areaLabel(m.from)} → ${areaLabel(id)}`, id);
      case 'swap-tokens': {
        if (m.picked.length === 0) return setMode({ ...m, left: 1, picked: [id] });
        const next = swapSietchTokens(s, m.picked[0], id);
        const stranded = strandedLeaderAreas(next);
        if (stranded.length > 0) host.toast(`Leaders left with no Unit or token in ${stranded.map(areaLabel).join(', ')} — they are removed (p26); fix it in the area sheet`);
        return pickDone(m, next, `Deployment tokens swapped: ${areaLabel(m.picked[0])} ↔ ${areaLabel(id)}`, id);
      }
      case 'deploy-cielago':
        return pickDone(m, deployAtreides(s, id, null), `1 Deployment token → ${areaLabel(id)}`, id);
      case 'kitab':
        if (!m.from) return setMode({ ...m, from: id });
        return pickDone(m, moveSietch(s, m.from, id), `The sietch at ${areaLabel(m.from)} (and your pieces there) → ${areaLabel(id)}`, id);
    }
  }

  /** Place the Atomics token; a legion there goes to `refuge` (or is destroyed when null). */
  const detonate = (m: Extract<Mode, { kind: 'atomics' }>, token: AtomicsArea, refuge: string | null) => {
    const r = detonateAtomics(s, token, refuge);
    // The step-8 free action costs no die and doesn't end your turn (p28).
    commit(m.free ? r.state : charge(r.state), { headline: 'The Family Atomics', text: `Detonated on ${ATOMICS[token].name}`, note: r.note });
    // Pushed onto a wormsign: it is flipped at once (p30), in the area's sheet.
    if (refuge && legionOnAtomics(s, token)?.faction === 'harkonnen' && s.wormsigns.some((w) => w.area === refuge)) host.openArea(refuge);
    if (m.free) setMode({ kind: 'menu' });
    else finish();
  };
  /** Token chosen: its opponent moves a legion there to a free area. You choose for the Harkonnen
   *  too ("If you can, you choose", p37), so either way: tap a glowing area. Nobody there, it's done. */
  const chooseAtomics = (m: Extract<Mode, { kind: 'atomics' }>, token: AtomicsArea) => {
    const here = legionOnAtomics(s, token);
    if (!here) return detonate(m, token, null);
    if (atomicsRefuges(s, token).length === 0) return detonate(m, token, null);
    setMode({ ...m, token });
  };

  /** Route a board tap; true when the turn consumed it. */
  const onSelect = (id: string): boolean => {
    if (!mode || !targets) return false;
    if (!targets.includes(id)) return true; // dimmed area: ignore while picking
    switch (mode.kind) {
      case 'move': {
        const l = s.legions.find((x) => x.faction === 'atreides' && x.area === id)!;
        host.startMove({
          from: id,
          faction: 'atreides',
          move: { units: { ...l.units }, deploymentTokens: l.deploymentTokens, leaderIndices: l.leaders.map((_, i) => i) },
        });
        return true;
      }
      case 'attack': {
        if (!mode.from) {
          setMode({ ...mode, from: id });
          return true;
        }
        // The die is spent and the turn ends once the battle is applied (chargeBattle, afterBattle).
        host.startBattle(mode.from, id, mode.surprise, mode.battleLanguage, mode.warPlan);
        return true;
      }
      case 'deploy': {
        const who = mode.tokenOnly ? '' : ` + ${mode.leader === 'naib' ? 'Naib' : mode.leader}`;
        commit(charge(deployAtreides(s, id, mode.tokenOnly ? null : mode.leader)), {
          headline: 'Atreides deployment',
          text: `1 Deployment token${who} → ${areaLabel(id)}`,
          note: 'Draw a random Deployment token, look at it and place it facedown there.',
        });
        finish();
        return true;
      }
      case 'wormsigns': {
        commit(charge({ ...s, wormsigns: [...s.wormsigns, { area: id }] }), { headline: 'Wormsign placed', text: `${areaLabel(id)} (Desert Power)` });
        if (mode.left <= 1) finish('Desert Power: wormsigns placed');
        else setMode({ ...mode, left: mode.left - 1 });
        return true;
      }
      case 'worm-move': {
        if (!mode.from) {
          setMode({ ...mode, from: id });
          return true;
        }
        commit(charge(moveSandworm(s, mode.from, id)), { headline: 'Sandworm moved', text: `${areaLabel(mode.from)} → ${areaLabel(id)} (Desert Power)` });
        if (mode.left <= 1) finish('Desert Power: sandworms moved');
        else setMode({ ...mode, left: mode.left - 1, from: null, moved: [...mode.moved, id] });
        return true;
      }
      case 'worm-attack': {
        // The turn ends once the attack is applied in the area's sheet (afterWormAttack).
        host.openArea(id);
        return true;
      }
      case 'pick':
        onPick(mode, id);
        return true;
      case 'rockets':
        setMode({ ...mode, sector: sectorOf(id) });
        return true;
      case 'orni':
        setMode({ ...mode, target: id });
        return true;
      case 'atomics':
        detonate(mode, mode.token!, id);
        return true;
      case 'place': {
        host.openArea(id, 'atreides');
        setTurn((t) => (t ? { ...t, acted: true } : t));
        // Several areas (Hieregs: 1 Regular in each of 2 empty Desert areas): stay for the next.
        if (mode.left > 1) setMode({ ...mode, left: mode.left - 1, done: [...mode.done, id] });
        else finish();
        return true;
      }
      default:
        return false;
    }
  };

  /** Folded into App2's move commit while a move step is live. */
  const chargeMove = (next: GameState) => (mode?.kind === 'move' ? charge(next) : next);
  const afterMove = (to: string) => {
    if (mode?.kind !== 'move') return;
    const done = [...mode.done, to];
    if (done.length >= mode.n || atreidesMovers(s, mode.filter, done).size === 0) finish();
    else setMode({ ...mode, done });
  };

  /** Folded into the battle's result: the die the attack takes. */
  const chargeBattle = (next: GameState) => (mode?.kind === 'attack' ? charge(next) : next);
  const afterBattle = () => {
    if (mode?.kind === 'attack') finish();
  };
  /** The battle screen was closed without a result: choose another attack, or cancel. */
  const battleCancelled = () => {
    if (mode?.kind === 'attack') setMode({ ...mode, from: null });
  };
  const afterWormAttack = () => {
    if (mode?.kind === 'worm-attack') finish();
  };

  // --- tool launcher (menu + card shortcuts) -------------------------------------------------
  const runTool = (t: CardTool, idx: number) => {
    setTurn((cur) => (cur?.card ? { ...cur, card: { ...cur.card, used: [...cur.card.used, idx] } } : cur));
    if (t.hint) host.toast(t.hint);
    switch (t.kind) {
      case 'move':
        return setMode({ kind: 'move', n: t.n, done: [], filter: t.filter ?? {}, label: toolLabel(t) });
      case 'attack':
        return setMode({ kind: 'attack', surprise: !!t.surprise, filter: t.filter ?? {}, from: null, battleLanguage: turn?.card?.id === 'battle_language', warPlan: turn?.card?.id === 'war_plan' });
      case 'place':
        return setMode({ kind: 'place', where: t.where, what: t.what, left: t.n ?? 1, done: [] });
      case 'deploy-token':
        return setMode({ kind: 'deploy', leader: '', tokenOnly: true });
      case 'deploy':
        return setMode({ kind: 'deploy', leader: 'naib', draw2: t.draw2 });
      case 'hk-discard-die':
        commit(aliaDiscardHarkonnenDie(s), { headline: 'Alia', text: 'Discarded 1 unused Harkonnen die' });
        return;
      case 'desert-power':
        return setMode({ kind: 'dp' });
      case 'wormsigns':
        return setMode({ kind: 'wormsigns', left: t.n });
      case 'play-card':
        return setTurn((cur) => (cur ? { ...cur, mode: { kind: 'card' }, card: { id: '', played: false, free: true, used: [] } } : cur));
      case 'prescience':
        host.openPrescience();
        return;
      case 'pick':
        return setMode({ kind: 'pick', action: t.action, label: t.label, left: t.n, picked: [], from: null });
      case 'imperium-down':
        return setMode({ kind: 'imperium' });
      case 'wild-move':
        return setMode({ kind: 'worm-move', left: 1, from: null, moved: [], wild: true });
      case 'wild-attack':
        return setMode({ kind: 'worm-attack', wild: true });
      case 'rockets':
        return setMode({ kind: 'rockets', sector: null, hits: null, removed: 0 });
      case 'captured-orni':
        return setMode({ kind: 'orni', zone: null, target: null, hits: 0 });
      case 'storms':
        return setMode({ kind: 'storms' });
      case 'second-objective':
        return setMode({ kind: 'objective2' });
      case 'attach':
        return setMode({ kind: 'attach', what: t.what });
      case 'atomics':
        if (!atomicsCardDetonates(s)) {
          host.toast('No prescience marker is on step 4+ — the Atomics do not detonate');
          return;
        }
        return setMode({ kind: 'atomics', free: false, token: null });
      case 'voice-discard': {
        const n = s.decks.reinforcements ?? 0;
        if (n <= 0) {
          host.toast('The Reinforcements deck is empty — nothing to discard');
          return;
        }
        commit(charge({ ...s, decks: { ...s.decks, reinforcements: n - 1 } }), {
          headline: 'The Voice',
          text: 'Top Reinforcements card discarded (solo house rule)',
          note: 'Take the top card of the Reinforcements deck and put it in its discard pile.',
        });
        return;
      }
    }
  };

  const diceLeft = atreidesDiceLeft(s);
  const dp = desertPowerStatus(s);
  const anyMovers = (f: LegionFilter) => atreidesMovers(s, f).size > 0;
  const anyAttack = (f: LegionFilter) => atreidesAttackers(s, f).size > 0;

  // --- panel ---------------------------------------------------------------------------------
  const acted = !!turn?.acted || !!turn?.card?.played;
  const cancel = (
    <button type="button" className="as-btn" onClick={() => end(acted)}>
      {acted ? 'Done' : 'Cancel'}
    </button>
  );

  const menuBtn = (label: string, sub: string, onClick: () => void, disabled: string | false, testid?: string) => (
    <button type="button" className="at-opt" onClick={onClick} disabled={!!disabled} title={disabled || undefined} data-testid={testid}>
      <b>{label}</b>
      <span>{disabled || sub}</span>
    </button>
  );

  let panel: React.ReactNode = null;
  if (mode) {
    const head = (title: string, detail?: React.ReactNode) => (
      <StepTitle kicker="Your turn" detail={detail}>{title}</StepTitle>
    );
    switch (mode.kind) {
      case 'menu': {
        const noDie = diceLeft <= 0 ? 'No Action dice left' : false;
        const tracked = rollTracked(s);
        /** Disabled reason for an action needing result `f` (no die, or no die of that result). */
        const need = (f: ActionResult) => noDie || noDieFor(s, f) || false;
        /** "Strategy" — or "Strategy (House die)" when only a House die can pay. */
        const via = (f: ActionResult) => (tracked && rollCount(s.atreidesRoll, f) === 0 && dieFor(s, f) === 'house' ? `${FACE_NAME[f]} (House die)` : FACE_NAME[f]);
        const leaderOk = figureSpecials.some((l) => leaderSpecialStatus(s, l.leader).available && (l.face === 'desert_power' || !!dieFor(s, l.face)));
        panel = (
          <>
            {head(
              'Take one action',
              tracked ? (
                <>Your dice: <b data-testid="at-roll-left">{rollSummary(s.atreidesRoll)}</b>. Only what they allow is open; a House die counts as any result. The Harkonnen roll once you're done. <RuleInfo id="atreides-roll" /></>
              ) : (
                <>Pick what your die does — {diceLeft} of {atreidesDicePool(s)} left. A House result counts as any of these. The Harkonnen roll once you're done.</>
              ),
            )}
            {s.paulPinned && (
              <p className="sheet-hint" data-testid="at-paul-pinned">
                Seek Out the 'Mahdi': this turn Paul can't be placed or deployed, and his legion can't move or attack.
              </p>
            )}
            <div className="at-menu" data-testid="at-menu">
              {menuBtn('Move', `${via('strategy')} · 2 different legions`, () => start({ kind: 'move', n: 2, done: [], filter: {}, label: 'Strategy: move 2 legions' }, true, 'strategy'), need('strategy') || (!anyMovers({}) && 'No legion can move'), 'at-move')}
              {menuBtn('Move with leaders', `${via('leadership')} · 2 legions with a Leader`, () => start({ kind: 'move', n: 2, done: [], filter: { leader: true }, label: 'Leadership: move 2 legions with a Leader' }, true, 'leadership'), need('leadership') || (!anyMovers({ leader: true }) && 'No legion with a Leader can move'), 'at-move-leaders')}
              {menuBtn('Attack', `${via('strategy')} · 1 legion`, () => start({ kind: 'attack', surprise: false, filter: {}, from: null }, true, 'strategy'), need('strategy') || (!anyAttack({}) && 'Nothing in reach'), 'at-attack')}
              {menuBtn('Surprise attack', `${via('leadership')} · legion with a Leader`, () => start({ kind: 'attack', surprise: true, filter: { leader: true }, from: null }, true, 'leadership'), need('leadership') || (!anyAttack({ leader: true }) && 'No legion with a Leader in reach'), 'at-surprise')}
              {menuBtn('Deploy', `${via('deployment')} · token + Naib on a sietch`, () => start({ kind: 'deploy', leader: 'naib' }, true, 'deployment'), need('deployment') || (atreidesDeploySietches(s).length === 0 && 'No sietch has room'), 'at-deploy')}
              {menuBtn('Draw 2 cards', via('mentat'), () => {
                commit(spendAtreidesDie(s, dieFor(s, 'mentat') ?? undefined), { headline: 'Atreides: Mentat', text: 'Draw 2 Planning cards (same deck or 1 from each — choose before drawing)' });
                end(true);
              }, need('mentat'), 'at-mentat')}
              {menuBtn(
                'Leader special',
                'Matching die (or House) · a leader card\'s special action',
                () => setMode({ kind: 'leader-pick' }),
                noDie || (!leaderOk && (tracked ? 'No leader special your dice allow' : 'No leader special available')),
                'at-leader',
              )}
              {menuBtn('Play a card', 'Any die · Planning card', () => setTurn({ mode: { kind: 'card' }, dieOwed: true, card: { id: '', played: false, free: false, used: [] }, face: s.atreidesRoll ? defaultSpend(s.atreidesRoll) ?? undefined : undefined }), noDie, 'at-card')}
              {atomicsAvailable(s) &&
                menuBtn('Detonate the Family Atomics', 'Free action · a prescience marker on step 8+', () => setMode({ kind: 'atomics', free: true, token: null }), false, 'at-atomics-free')}
              {menuBtn('Desert Power', `No die · ${dp.available ? `${dp.left} available` : 'needs fewer unused dice than the Harkonnen'}`, () => start({ kind: 'dp' }, false), !dp.available && 'Not available — you need fewer unused dice than the Harkonnen', 'at-dp')}
            </div>
            <div className="dc-actions">
              <button
                type="button"
                className="as-btn"
                disabled={!!noDie}
                data-testid="at-other"
                title="Spend a die on something you resolve by hand (e.g. a leader's special action)"
                onClick={() => {
                  if (tracked && facesLeft(s).length > 1) {
                    setMode({ kind: 'spend-any' });
                    return;
                  }
                  commit(spendAtreidesDie(s), { headline: 'Atreides action', text: 'Die spent (resolved by hand)' });
                  end(true);
                }}
              >
                Other — just spend a die
              </button>
              {cancel}
            </div>
          </>
        );
        break;
      }
      case 'spend-any':
        panel = (
          <>
            {head('Spend which die?', 'Tap the result of the die you used on the table.')}
            <div className="at-tools" data-testid="at-spend-any">
              {facesLeft(s).map((f) => (
                <button
                  key={f}
                  type="button"
                  className="as-btn"
                  onClick={() => {
                    commit(spendAtreidesDie(s, f), { headline: 'Atreides action', text: `${FACE_NAME[f]} die spent (resolved by hand)` });
                    end(true);
                  }}
                >
                  {FACE_NAME[f]} ({rollCount(s.atreidesRoll, f)})
                </button>
              ))}
            </div>
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => setMode({ kind: 'menu' })}>← Back</button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'move': {
        const n = mode.n - mode.done.length;
        panel = (
          <>
            {head(mode.label, <>Tap a glowing legion, then its destination{mode.n > 1 ? ` — ${n} move${n === 1 ? '' : 's'} left` : ''}. You can move only part of it. <RuleInfo id="move-rules" /></>)}
            <div className="dc-actions">
              {mode.done.length > 0 && <button type="button" className="g-primary" onClick={() => finish()}>Done moving</button>}
              {cancel}
            </div>
          </>
        );
        break;
      }
      case 'attack':
        panel = (
          <>
            {head(
              mode.surprise ? 'Surprise attack' : 'Attack',
              mode.from ? <>Tap a glowing target: next to {areaLabel(mode.from)}, or reached by sandriding over wormsigns and sandworms. <RuleInfo id="sandriding" /></> : <>Tap the attacking legion{mode.filter.leader ? ' (with a Leader)' : ''}.{mode.surprise && <> <RuleInfo id="surprise" /></>}</>,
            )}
            <div className="dc-actions">
              {mode.from && <button type="button" className="as-btn" onClick={() => setMode({ ...mode, from: null })}>← Other legion</button>}
              {cancel}
            </div>
          </>
        );
        break;
      case 'deploy':
        panel = (
          <>
            {head(
              mode.tokenOnly ? 'Place a Deployment token' : 'Deploy',
              mode.tokenOnly
                ? 'Draw a random Deployment token, then tap the sietch.'
                : mode.draw2
                  ? 'Draw 2 Deployment tokens, keep 1 and shuffle the other back. Choose the leader, then tap the sietch.'
                  : 'Draw a random Deployment token and look at it. Choose the leader, then tap the sietch.',
            )}
            {!mode.tokenOnly && <label className="at-leader">
              Leader
              <select className="ts-select" value={mode.leader} onChange={(e) => setMode({ ...mode, leader: e.target.value })}>
                <option value="naib">Naib (generic)</option>
                {ATREIDES_LEADER_NAMES.filter((n) => !s.legions.some((l) => l.leaders.some((x) => x.name === n)) && !(s.paulPinned && PAUL_NAMES.includes(n))).map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </label>}
            <div className="dc-actions">{cancel}</div>
          </>
        );
        break;
      case 'dp': {
        const worms = s.sandworms.length;
        panel = (
          <>
            {head('Desert Power', <>Choose one. <RuleInfo id="desert-power" /></>)}
            <div className="at-menu">
              {menuBtn('Place 2 wormsigns', 'Desert areas without wormsign, sandworm or sietch', () => setMode({ kind: 'wormsigns', left: 2 }), desertPowerWormsignAreas(s).length === 0 && 'No legal area', 'at-dp-worms')}
              {menuBtn('Move 2 sandworms', 'Up to 2 desert areas each', () => setMode({ kind: 'worm-move', left: Math.min(2, worms), from: null, moved: [] }), worms === 0 && 'No sandworm on the board')}
              {menuBtn('Sandworm attack', 'Target up to 2 areas away', () => setMode({ kind: 'worm-attack' }), worms === 0 && 'No sandworm on the board')}
              {menuBtn('Wild Maker special', 'If the Wild Maker is in play: place 1 sandworm in an empty Desert area', () => takeLeader(WILD_MAKER, false), leaderSpecialStatus(s, WILD_MAKER).reason ?? false, 'at-dp-wildmaker')}
            </div>
            <div className="dc-actions">{cancel}</div>
          </>
        );
        break;
      }
      case 'wormsigns':
        panel = (
          <>
            {head('Place wormsigns', `Tap a glowing desert area — ${mode.left} left.`)}
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => finish()}>Done</button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'worm-move':
        panel = (
          <>
            {head('Move sandworms', mode.from ? `Tap where the sandworm in ${areaLabel(mode.from)} goes (up to 2 desert areas, empty).` : `Tap a sandworm to move — ${mode.left} left.`)}
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => finish()}>Done</button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'worm-attack':
        panel = (
          <>
            {head('Sandworm attack', targets!.some((a) => !s.sandworms.some((w) => w.area === a))
              ? 'Tap the sandworm that attacks — its area opens with the targets. A legion with facedown tokens glows too: tap it first to reveal them.'
              : 'Tap the sandworm that attacks — its area opens with the targets.')}
            <div className="dc-actions">{cancel}</div>
          </>
        );
        break;
      case 'place':
        panel = (
          <>
            {head(
              `Place ${mode.what}`,
              mode.left > 1 || mode.done.length > 0
                ? `Tap a glowing area — its Atreides editor opens so you can add the pieces. ${mode.left} area${mode.left === 1 ? '' : 's'} to go (each a different area).`
                : 'Tap a glowing area — its Atreides editor opens so you can add the pieces.',
            )}
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => finish()}>Skip</button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'pick': {
        const names = mode.from ? enemyLeadersAt(s, mode.from) : [];
        const twoStep = mode.action === 'push-enemy' || mode.action === 'swap-tokens';
        panel = (
          <>
            {head(
              mode.label,
              names.length > 1
                ? `Which leader in ${areaLabel(mode.from!)}?`
                : mode.from && mode.action === 'push-enemy'
                  ? `Tap the empty area next to ${areaLabel(mode.from)} it moves to.`
                  : twoStep && mode.picked.length === 1
                    ? `Now tap the second sietch (swapping with ${areaLabel(mode.picked[0])}).`
                    : `Tap a glowing area${mode.left > 1 ? ` — ${mode.left} to go` : ''}.`,
            )}
            {names.length > 1 && (
              <div className="at-tools">
                {names.map((n) => (
                  <button key={n} type="button" className="as-btn" onClick={() => tankLeader(mode, n, mode.from!)}>{n}</button>
                ))}
              </div>
            )}
            {(pickTargets(mode).length === 0 && names.length === 0) && <p className="sheet-hint" data-testid="at-pick-none">Nothing on the board fits — skip this part.</p>}
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => finish()}>{mode.picked.length > 0 ? 'Done' : 'Skip'}</button>
              {cancel}
            </div>
          </>
        );
        break;
      }
      case 'atomics': {
        const opts = Object.keys(ATOMICS) as AtomicsArea[];
        panel = (
          <>
            {head(
              'The Family Atomics',
              mode.token
                ? legionOnAtomics(s, mode.token)?.faction === 'atreides'
                  ? <>Tap where your legion on {ATOMICS[mode.token].name} goes: an adjacent free area. The Harkonnen choose it, so you choose for them. <RuleInfo id="mahdi-picks" /></>
                  : `Tap where the Harkonnen legion on ${ATOMICS[mode.token].name} goes — an adjacent free area (you choose for them).`
                : <>Choose the Atomics token. Its Mountain area becomes Desert for the rest of the game and nearby settlements become exposed to storms and sandworms. <RuleInfo id="atomics" /></>,
            )}
            {!mode.token && (
              <div className="at-tools" data-testid="at-atomics">
                {opts.map((a) => (
                  <button key={a} type="button" className="as-btn" onClick={() => chooseAtomics(mode, a)}>
                    {ATOMICS[a].name} <span className="sheet-hint">— exposes {ATOMICS[a].exposes.map(areaLabel).join(' & ')}</span>
                  </button>
                ))}
              </div>
            )}
            <div className="dc-actions">
              {mode.token ? (
                <button type="button" className="as-btn" onClick={() => setMode({ ...mode, token: null })}>← Other token</button>
              ) : mode.free ? (
                <button type="button" className="as-btn" onClick={() => setMode({ kind: 'menu' })}>← Back</button>
              ) : null}
              {cancel}
            </div>
          </>
        );
        break;
      }
      case 'rockets': {
        const options = mode.sector ? rocketVehicles(s, mode.sector) : [];
        const left = (mode.hits ?? 0) - mode.removed;
        panel = (
          <>
            {head(
              'Fremen Rockets',
              !mode.sector
                ? 'Tap one of your legions — its Sector is the target.'
                : mode.hits == null
                  ? 'Roll 3 Combat dice. How many Swords and Specials (together)?'
                  : left > 0
                    ? `Remove ${left} more Harkonnen vehicle${left === 1 ? '' : 's'} — in that Sector or a connected Air Zone.`
                    : 'Done — the rockets have hit.',
            )}
            {mode.sector && mode.hits == null && (
              <div className="at-tools" data-testid="at-rockets-hits">
                {[0, 1, 2, 3].map((n) => (
                  <button key={n} type="button" className="as-btn" onClick={() => setMode({ ...mode, hits: n })}>{n}</button>
                ))}
              </div>
            )}
            {mode.hits != null && left > 0 && (
              <div className="at-tools" data-testid="at-rockets-vehicles">
                {options.length === 0 && <span className="sheet-hint">No Harkonnen vehicle there.</span>}
                {options.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    className="as-btn"
                    onClick={() => {
                      commit(charge(removeVehicle(s, v)), { headline: 'Fremen Rockets', text: `${VEHICLE_NAME[v.type]} removed — ${v.type === 'harvester' ? areaLabel(v.location) : `air zone ${v.location.replace('az', '')}`}` });
                      if (left <= 1) finish();
                      else setMode({ ...mode, removed: mode.removed + 1 });
                    }}
                  >
                    {VEHICLE_NAME[v.type]} · {v.type === 'harvester' ? areaLabel(v.location) : `air zone ${v.location.replace('az', '')}`}
                  </button>
                ))}
              </div>
            )}
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => finish()}>Done</button>
              {cancel}
            </div>
          </>
        );
        break;
      }
      case 'orni': {
        const zones = ornithopterZones(s);
        panel = (
          <>
            {head(
              'Captured Ornithopter',
              !mode.zone
                ? 'Which ornithopter do you take? (It leaves the board.)'
                : !mode.target
                  ? 'Tap the Harkonnen legion you attack — in a Sector connected to that Air Zone.'
                  : `Roll 3 Combat dice: 1 hit for every Sword and Special. How many?`,
            )}
            {!mode.zone && (
              <div className="at-tools" data-testid="at-orni-zones">
                {zones.length === 0 && <span className="sheet-hint">No Harkonnen ornithopter on the board.</span>}
                {zones.map((z) => (
                  <button key={z} type="button" className="as-btn" onClick={() => setMode({ ...mode, zone: z })}>Air zone {z.replace('az', '')}</button>
                ))}
              </div>
            )}
            {mode.zone && mode.target && (
              <div className="at-tools" data-testid="at-orni-hits">
                {[0, 1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className="as-btn"
                    onClick={() => {
                      const r = hitHarkonnenLegion(removeVehicle(s, { type: 'ornithopter', location: mode.zone! }), mode.target!, n);
                      commit(charge(r.state), {
                        headline: 'Captured Ornithopter',
                        text: `${n} hit${n === 1 ? '' : 's'} on the Harkonnen legion in ${areaLabel(mode.target!)}${r.wiped ? ' — wiped out' : ''}`,
                        note: [`Remove the Ornithopter from air zone ${mode.zone!.replace('az', '')}.`, ...r.steps].join(' · '),
                      });
                      finish();
                    }}
                  >
                    {n}
                  </button>
                ))}
              </div>
            )}
            <div className="dc-actions">{cancel}</div>
          </>
        );
        break;
      }
      case 'storms':
        panel = (
          <>
            {head('Grandmother of a Storm', <>Roll Coriolis storms following the regular rules. <RuleInfo id="storms" /></>)}
            <StormRoller game={game} headline="Grandmother of a Storm" onApplied={() => finish('Storms applied — make the changes on the table')} />
            <div className="dc-actions">{cancel}</div>
          </>
        );
        break;
      case 'objective2':
        panel = (
          <>
            {head('Tested with the Gom Jabbar', 'Draw a second Secret Objective card and enter its 3 scores. Completing either card wins the game.')}
            <ObjectiveInputs value={obj2} onChange={setObj2} />
            <div className="dc-actions">
              <button
                type="button"
                className="g-primary"
                data-testid="at-objective2-save"
                disabled={!completeObjective(obj2)}
                onClick={() => {
                  const o = completeObjective(obj2)!;
                  commit(charge({ ...s, atreidesObjective2: o }), { headline: 'Second Secret Objective', text: o.join(' / ') });
                  finish('Then, draw 2 Planning cards');
                }}
              >
                Save second objective
              </button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'attach': {
        const row = prescienceRow(s);
        panel = (
          <>
            {head(
              mode.what === 'fear' ? 'Fear Is the Mind-Killer' : 'Eyes of Ibad',
              mode.what === 'fear'
                ? 'Attach it to a revealed Prescience card: claiming that card also advances any marker 2 steps. Discarded at the End of the Round.'
                : 'Attach it to a revealed Prescience card: that card stays revealed and in play, round after round, until claimed.',
            )}
            <div className="at-tools" data-testid="at-attach">
              {row.length === 0 && <span className="sheet-hint">No Prescience card is revealed.</span>}
              {row.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="as-btn"
                  onClick={() => {
                    const next = mode.what === 'fear' ? { ...s, prescienceFear: id } : { ...s, prescienceEyes: id };
                    commit(charge(next), { headline: mode.what === 'fear' ? 'Fear Is the Mind-Killer' : 'Eyes of Ibad', text: `Attached to ${prescienceCard(id)?.title ?? id}` });
                    finish();
                  }}
                >
                  {prescienceCard(id)?.title ?? id}
                </button>
              ))}
            </div>
            <div className="dc-actions">{cancel}</div>
          </>
        );
        break;
      }
      case 'imperium':
        panel = (
          <>
            {head('Bill of Particulars', <>Move 1 Imperium marker 1 step down on The Spice Must Flow board — its Ban is not activated. <RuleInfo id="imperium-bans" /></>)}
            <div className="at-tools" data-testid="at-imperium">
              {POWERS.map(({ id: p }) => (
                <button
                  key={p}
                  type="button"
                  className="as-btn"
                  disabled={!canLowerImperium(s, p)}
                  onClick={() => {
                    commit(charge(lowerImperium(s, p)), { headline: 'Bill of Particulars', text: `${POWER_NAME[p]} marker 1 step down (no Ban)` });
                    finish();
                  }}
                >
                  <PowerName power={p} /> ↓
                </button>
              ))}
            </div>
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => finish()}>Skip</button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'leader-pick':
        panel = (
          <>
            {head('Leader special', <>Spend the die showing the leader's result (or a House die). The card is then spent until next round. <RuleInfo id="leader-specials" /></>)}
            <div className="at-menu" data-testid="at-leader-menu">
              {figureSpecials.map((l) => {
                const st = leaderSpecialStatus(s, l.leader);
                const noFace = l.face !== 'desert_power' ? noDieFor(s, l.face) : null;
                return (
                  <span key={l.leader} style={{ display: 'contents' }}>
                    {menuBtn(`${l.leader} · ${FACE_LABEL[l.face]}`, l.text, () => takeLeader(l.leader, true), (!st.available && st.reason!) || noFace || false, `at-leader-${l.leader.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}`)}
                  </span>
                );
              })}
            </div>
            <div className="dc-actions">
              <button type="button" className="as-btn" onClick={() => setMode({ kind: 'menu' })}>← Back</button>
              {cancel}
            </div>
          </>
        );
        break;
      case 'card': {
        const card = turn!.card!;
        if (card.leader) {
          const sp = leaderSpecial(card.leader)!;
          panel = (
            <>
              {head(`${card.leader} — special action`, <>{FACE_LABEL[sp.face]} card, now spent until next round. <RuleInfo id="leader-specials" /></>)}
              <p className="ys-cardtext">{sp.text}</p>
              <div className="at-tools" data-testid="at-card-tools">
                {sp.tools.map((t, i) => {
                  const blocked = t.kind === 'hk-discard-die' && !aliaCanDiscard(s) ? 'Not now: you need fewer unused dice than the Harkonnen' : '';
                  return (
                    <button key={i} type="button" className={`as-btn${card.used.includes(i) ? ' used' : ''}`} disabled={!!blocked || (t.kind === 'hk-discard-die' && card.used.includes(i))} title={blocked || undefined} onClick={() => runTool(t, i)}>
                      {card.used.includes(i) ? '✓ ' : ''}{toolLabel(t)}
                    </button>
                  );
                })}
              </div>
              <div className="dc-actions">
                <button type="button" className="g-primary" onClick={() => end(true)}>Special resolved</button>
              </div>
            </>
          );
          break;
        }
        const allTools = card.id ? ATREIDES_CARD_TOOLS[card.id] ?? [] : [];
        // The branch that applied when the card was played (Smugglers: Gurney entering vs already in play).
        const shown = card.tools ?? allTools.map((t, i) => (!t.show || t.show(s) ? i : -1)).filter((i) => i >= 0);
        /** Closed: used, or an alternative ("move OR attack") to one already used. */
        const closed = (i: number) => card.used.some((u) => u === i || (!!allTools[i].or && allTools[u]?.or === allTools[i].or));
        const def = ALL_CARDS.find((c) => c.id === card.id);
        panel = (
          <>
            {head(
              card.via ? `${card.via} — play 1 Planning card` : card.free ? 'Play 1 more Planning card' : 'Play a Planning card',
              card.via
                ? <>{leaderSpecial(card.via)?.text.split('. Then')[0]} first, then pick the card you play (no extra die). <RuleInfo id="leader-specials" /></>
                : card.free ? 'Free — no die for this one.' : 'Spends 1 die of any result.',
            )}
            {!card.played && (
              <select
                className="ts-select"
                data-testid="at-card-pick"
                value={card.id}
                onChange={(e) => setTurn((t) => (t ? { ...t, card: { ...card, id: e.target.value } } : t))}
              >
                <option value="">— which card? —</option>
                <optgroup label="House Atreides">
                  {HOUSE_ATREIDES_CARDS.slice().sort((a, b) => optionLabel(a).localeCompare(optionLabel(b))).map((c) => (
                    <option key={c.id} value={c.id}>{optionLabel(c)}</option>
                  ))}
                </optgroup>
                <optgroup label="Fremen Ally">
                  {FREMEN_ALLY_CARDS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </optgroup>
              </select>
            )}
            {def && <p className="ys-cardtext">{card.played && <b>{def.name}: </b>}{def.text}</p>}
            {!card.played && !card.free && rollTracked(s) && (
              <fieldset className="die-pick" data-testid="at-card-die">
                <legend>Pay with which die? <span className="sheet-hint">(a card takes any result)</span></legend>
                {facesLeft(s).map((f) => (
                  <label key={f} className={turn?.face === f ? 'on' : ''}>
                    <input
                      type="radio"
                      name="card-die"
                      value={f}
                      checked={turn?.face === f}
                      onChange={() => setTurn((t) => (t ? { ...t, face: f } : t))}
                    />
                    <Icon name={f} size={16} /> {FACE_NAME[f]} <span className="die-pick-n">×{rollCount(s.atreidesRoll, f)}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {!card.played && !card.free && !rollTracked(s) && (
              <p className="sheet-hint">Spend any 1 of your dice for it — enter your roll (start of the action phase or the You sheet) and the app asks which.</p>
            )}
            {def && !card.played && (
              <div className="dc-actions">
                <button
                  type="button"
                  className="g-primary"
                  data-testid="at-card-play"
                  onClick={() => {
                    commit(card.free ? s : charge(s), { headline: 'Atreides card', text: def.name, quiet: card.free });
                    setTurn((t) => (t ? { ...t, dieOwed: false, acted: true, card: { ...card, played: true, tools: shown } } : t));
                  }}
                >
                  Play {def.name}
                </button>
                {cancel}
              </div>
            )}
            {card.played && (
              <>
                {shown.length > 0 ? (
                  <div className="at-tools" data-testid="at-card-tools">
                    {shown.map((i) => {
                      const t = allTools[i];
                      const alt = !card.used.includes(i) && closed(i);
                      return (
                        <button
                          key={i}
                          type="button"
                          className={`as-btn${card.used.includes(i) ? ' used' : ''}`}
                          disabled={alt}
                          title={alt ? 'The card lets you do one or the other' : undefined}
                          onClick={() => runTool(t, i)}
                        >
                          {card.used.includes(i) ? '✓ ' : ''}{toolLabel(t)}{t.or && !alt && !card.used.includes(i) ? ' (or)' : ''}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="sheet-hint">Resolve this one on the table — nothing to tap on the board.</p>
                )}
                {card.id === 'the_voice' && (
                  <p className="sheet-hint" data-testid="voice-note">
                    Solo: the Harkonnen hold no hand, so the discard becomes a house rule — discard the top card of the
                    Reinforcements deck. <RuleInfo id="the-voice-solo" />
                  </p>
                )}
                <div className="dc-actions">
                  <button type="button" className="g-primary" onClick={() => end(true)}>Card resolved</button>
                </div>
              </>
            )}
          </>
        );
        break;
      }
    }
  }

  const pill = !mode ? null : mode.kind === 'card' && turn?.card?.leader ? turn.card.leader : mode.kind === 'card' && turn?.card?.id ? cardName(turn.card.id) : 'Your action';
  return {
    active: !!turn,
    open: () => setTurn({ mode: { kind: 'menu' }, dieOwed: true, card: null }),
    close: () => setTurn(null),
    panel,
    pill,
    glow: targets,
    /** The legion / sandworm already picked this step (ringed on the map). */
    from: mode && (mode.kind === 'attack' || mode.kind === 'worm-move') ? mode.from : null,
    fromKind: mode?.kind === 'worm-move' ? ('worm' as const) : ('legion' as const),
    picking: !!targets,
    onSelect,
    chargeMove,
    afterMove,
    chargeBattle,
    afterBattle,
    battleCancelled,
    afterWormAttack,
    diceLeft,
  };
}
