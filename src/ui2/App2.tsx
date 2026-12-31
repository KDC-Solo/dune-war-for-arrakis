// v2 app shell: status ribbon · board stage (camera-fill) · guide bar · dock sheets.
// M1: area sheet with quick edits + rule-filtered move flow. PRD.md is the spec.

import { useCallback, useEffect, useMemo, useState } from 'react';
import '@fontsource/rajdhani/500.css';
import '@fontsource/rajdhani/700.css';
// v1 stylesheet still powers BoardMap internals (extracted fully before M7);
// imported FIRST so ui2 tokens/shell win any shared selector or custom-property collisions.
import '../ui/styles.css';
import './tokens.css';
import './shell.css';
import type { ActionResult, GameState, HarkonnenLevel } from '../engine/state';
import { mustReroll } from '../engine/state';
import { atreidesDicePool, atreidesBgHeld, canPlaceBeneGesserit, placeBeneGesserit } from '../engine/beneGesserit';
import { adviseAtreides } from '../engine/atreidesAdvisor';
import { AdvisorFloat } from './AdvisorFloat';
import { RefresherLayer, RefresherProvider, RefresherRows, StepReminder, useRefresher } from './Refresher';
import { RuleInfo } from './RuleInfo';
import { Dock, LogSheet, NewGameRows, Ribbon, StepTitle, TrackAlerts, type Tab } from './Shell';
import { TaskPanel, type PanelTone } from './TaskPanel';
import { RoundGlance } from './RoundGlance';
import { mahdiSides, SideMenu, type MenuKey } from './SideMenu';
import { PrescienceList, PrescienceRowPicker } from './PrescienceCards';
import { prescienceRow, prescienceCard, prescienceStatus } from '../engine/prescienceCards';
import { setupRound, startNextRound, nextPhase, desertPowerStatus } from '../engine/round';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { gameOutcome } from '../engine/victory';
import { legalMoveDestinations } from '../engine/moveTargets';
import { transportNeeded } from '../engine/movement';
import { removeOrnithopterForSector } from '../engine/vehiclePlacement';
import { AREAS } from '../engine/board';
import { moveLegionUnits, harvesterAt, applyHarkonnenAction, isAutoApplied, tokenPoolShortNote, WORMSIGN_ENTRY_NOTE, deployFromReserve, reserveDeployAreas } from '../engine/applyAction';
import { byBook, legFrom, legTo, moveLegs, type HarkonnenAction } from '../engine/harkonnenActions';
import { decideHarkonnenAction, ensureBrainPlan } from '../engine/harkonnenBrain';
import { isLevel, levelInfo } from '../engine/difficulty';
import { DifficultyPicker } from './Difficulty';
import { describeAction, actionHeadline } from '../ui/describeAction';
import { areaLabel } from '../ui/describeAction';
import { airZoneLabel } from '../engine/describeArea';
import { syncTokenPool } from '../engine/revealTokens';
import { BoardMap, type BoardMarks } from '../ui/BoardMap';
import { Icon, type IconName } from './icons';
import { guideFor } from './flow';
import { useGame, type Game } from './useGame';
import { DisplayRows, FileRows, NamedSaves, useDisplay, useSaves } from './Settings';
import { MuadApp } from './MuadApp';
import { newMuadGame } from '../engine/muaddib/live';
import { Sheet } from './Sheet';
import { useConfirm } from './Confirm';
import { MentatPlay } from './MentatPlay';
import { LeaderSpecialPlay } from './LeaderSpecialPlay';
import { leaderSpecialFor, leaderSpecialBlocked, resolveLeaderSpecial } from '../engine/leaderEffects';
import { AreaSheet, type MovePick } from './AreaSheet';
import { StageFocusContext, AreaRef } from './refs';
import { FightContext } from './CardSteps';
import type { CardFight } from '../engine/effectSteps';
import { BattleScreen } from './BattleScreen';
import { YouSheet } from './YouSheet';
import { VictoryScene } from './VictoryScene';
import { TurnSheet, type ReserveDeployPick } from './TurnSheet';
import { play } from '../ui/sound';
import { VehiclesPanel, HazardsPanel, SpicePanel } from './PhasePanels';
import { EqualChoice } from './EqualChoice';
import { actionChoices, unknownRanks } from '../engine/equalChoices';
import { SetupFlow } from './SetupFlow';
import { turnOwner, endAtreidesTurn, endHarkonnenTurn, finishHarkonnenTurn } from '../engine/actionTurns';
import { harkonnenTankOwed, tankSlots, tankReturned, tankSummary } from '../engine/regenTank';
import { spendAtreidesDie } from '../engine/atreidesTurn';
import { sampleState } from '../ui/sampleState';
import { useAtreidesTurn } from './AtreidesTurn';
import { MoveSplit } from './MoveSplit';
import { HarkonnenTips } from './HarkonnenTips';
import { FACE_NAME, bgFaces, rollTracked, setAtreidesRoll } from '../engine/atreidesDice';
import { RollEditor } from './AtreidesRoll';

// Order mirrors the physical Harkonnen player board (…deployment before mentat).
const DIE: { face: ActionResult; icon: IconName; label: string }[] = [
  { face: 'leadership', icon: 'leadership', label: 'Leadership' },
  { face: 'strategy', icon: 'strategy', label: 'Strategy' },
  { face: 'deployment', icon: 'deployment', label: 'Deployment' },
  { face: 'mentat', icon: 'mentat', label: 'Mentat' },
  { face: 'house', icon: 'house', label: 'House' },
];

type SheetId = 'turn' | 'you' | 'log' | 'more' | null;
const SHEET_LABEL: Record<Exclude<SheetId, null>, string> = { turn: 'Harkonnen', you: 'Atreides', log: 'Log', more: 'More' };

const TABS: Tab<Exclude<SheetId, null>>[] = [
  { id: 'turn', icon: 'leadership', label: 'Harkonnen', tone: 'hk' },
  { id: 'you', icon: 'prescience', label: 'Atreides', tone: 'at' },
  { id: 'log', icon: 'log', label: 'Log' },
  { id: 'more', icon: 'settings', label: 'More' },
];

export function App2() {
  const game = useGame();
  return <RefresherProvider game={game}>{game.s.muad ? <MuadApp game={game} /> : <MahdiApp game={game} />}</RefresherProvider>;
}

/** The official solo mode: you play the Atreides, the app runs the Harkonnen. */
function MahdiApp({ game: saved }: { game: Game }) {
  // Who runs the Harkonnen: the difficulty setting. It belongs to this device, not to a saved game,
  // and is stamped on the state so dice, cards and leader specials all play at that level.
  const [brain, setBrain] = useState<HarkonnenLevel>(() => {
    try {
      const v = localStorage.getItem('dwfa.aiBrain');
      return isLevel(v) ? v : 'mahdi';
    } catch {
      return 'mahdi';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('dwfa.aiBrain', brain);
    } catch {
      /* ignore */
    }
  }, [brain]);
  const state = useMemo(() => ({ ...saved.s, harkonnenLevel: brain }), [saved.s, brain]);
  const game: Game = { ...saved, s: state };
  const { s, commit, toast, setToast, startNew } = game;
  const [sheet, setSheet] = useState<SheetId>(null);
  // The docked panel's sheets menu (wide screens): which row is folded open.
  const [menuOpen, setMenuOpen] = useState<MenuKey | null>(null);
  const openSheetFromMenu = (id: Exclude<SheetId, null>) => {
    setMenuOpen(null);
    setSheet(id);
  };
  const { ask } = useConfirm();
  const { fresh } = useRefresher();
  const display = useDisplay(setToast);
  const { atmosphere } = display;
  const { exportGame, saveGame } = useSaves(game);
  // Area of an untaken testing station an Atreides move just landed on — arms the You sheet's
  // marker pick when it opens; cleared once consumed so later opens start clean.
  const [stationPrompt, setStationPrompt] = useState<string | null>(null);
  useEffect(() => {
    if (sheet !== 'you') setStationPrompt(null);
  }, [sheet]);
  const [areaOpen, setAreaOpen] = useState<string | null>(null);
  const [movePick, setMovePick] = useState<MovePick | null>(null);
  // Deploy-from-reserve: units chosen in the Turn sheet, destination picked on the stage.
  const [deployPick, setDeployPick] = useState<ReserveDeployPick | null>(null);
  // The Harkonnen directive being reviewed (die tapped → AI order → confirm/battle/done).
  const [directive, setDirective] = useState<HarkonnenAction | null>(null);
  // A named leader's special replaces the regular action when it can act (solo p39).
  const [leaderTurn, setLeaderTurn] = useState<{ leader: string; face: ActionResult } | null>(null);
  // Why the leader on the rolled face sat this one out (shown under the regular directive).
  const [directiveNote, setDirectiveNote] = useState<string | null>(null);
  // The die face behind the directive, and what the player chose where the rules leave it open (p37).
  const [picked, setPicked] = useState<{ face: ActionResult; prefer: string[] } | null>(null);
  const equals = useMemo(
    () => (directive && picked && (brain === 'mahdi' || brain === 'normal') ? actionChoices(s, picked.face, directive, picked.prefer) : []),
    [s, directive, picked, brain],
  );
  const hiddenRanks = useMemo(() => unknownRanks(s, equals), [s, equals]);
  /** Round in which you chose not to enter your Atreides roll (the offer stays closed). */
  const [rollSkipped, setRollSkipped] = useState<number | null>(null);
  // The player Advisor: optional suggested move during the action phase (off by default).
  const [advisorOn, setAdvisorOn] = useState(() => {
    try {
      return localStorage.getItem('dwfa.advisor') === 'on';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('dwfa.advisor', advisorOn ? 'on' : 'off');
    } catch {
      /* ignore */
    }
  }, [advisorOn]);
  const advice = useMemo(
    () =>
      advisorOn && s.phase === 'action_resolution' && (s.atreidesDiceUsed ?? 0) < atreidesDicePool(s)
        ? adviseAtreides(s)
        : null,
    [advisorOn, s],
  );

  const guide = useMemo(() => guideFor(s), [s]);
  // Hazards / Spice panels have their own "apply" step; until it's done the phase-advance button
  // is secondary so there's only ever one spice-orange call to action.
  const [panelReady, setPanelReady] = useState(false);
  useEffect(() => setPanelReady(false), [s.round, s.phase]);
  const panelPhase = s.phase === 'desert_hazards' || s.phase === 'spice_harvesting';
  const winner = gameOutcome(s).winner;
  useEffect(() => {
    if (!winner) setSceneDismissed(false);
    else play('win');
  }, [winner]);
  const outcome = gameOutcome(s);

  // Move flow: legal destinations glow; tapping one applies the move.
  const moveDests = useMemo(() => {
    if (!movePick) return null;
    const legion = s.legions.find((l) => l.faction === movePick.faction && l.area === movePick.from);
    return legion ? legalMoveDestinations(s, legion) : new Set<string>();
  }, [movePick, s]);
  const deployDests = useMemo(() => (deployPick ? reserveDeployAreas(s) : null), [deployPick, s]);

  // Areas a pending directive touches — glowed on the stage behind the card.
  const directiveGlow = useMemo(() => {
    if (leaderTurn) {
      const res = resolveLeaderSpecial(leaderTurn.leader, s);
      return res ? [...new Set(res.steps.flatMap((st) => st.groundLocations ?? []))] : [];
    }
    if (!directive) return null;
    switch (directive.kind) {
      case 'attack_sietch':
        return [directive.attacker, directive.sietch];
      case 'attack_legion':
        return [directive.attacker, directive.defender];
      case 'move':
        return moveLegs(directive).flatMap((m) => [legFrom(m), legTo(m)]);
      case 'deploy':
        return directive.placements.map((p) => p.settlement);
      case 'house_replace':
        return [directive.legion];
      case 'house_both':
        return directive.swaps.map((x) => x.area);
      default:
        return [];
    }
  }, [directive, leaderTurn, s]);

  // Tapping a face = one physical die spent: count it (quiet commit → chronicle line + undo).
  const diceUsed = s.harkonnenDiceUsed ?? 0;
  const diceAvail = harkonnenDiceAvailable(s);
  const rollDie = (face: ActionResult) => {
    // Refresh the brain's multi-round plan alongside the die spend so it rides the same
    // quiet commit (and therefore save/undo) as the dice accounting.
    // Rolling the die IS the Harkonnen turn: once it's resolved, it's the Atreides' turn again.
    // The previous Harkonnen turn's tank step, if its end wasn't recorded (p27).
    const base = harkonnenTankOwed(s) ? finishHarkonnenTurn(s) : s;
    const next = ensureBrainPlan(
      endHarkonnenTurn({ ...base, harkonnenDiceUsed: diceUsed + 1, harkonnenSpentFaces: [...(s.harkonnenSpentFaces ?? []), face] }),
      brain,
    );
    commit(next, { headline: `Harkonnen die ${diceUsed + 1}/${diceAvail}: ${face}`, quiet: true });
    const leader = leaderSpecialFor(next, face);
    if (leader) {
      setDirective(null);
      setDirectiveNote(null);
      setLeaderTurn({ leader, face });
    } else {
      setLeaderTurn(null);
      setDirectiveNote(leaderSpecialBlocked(next, face));
      setDirective(decideHarkonnenAction(next, face, brain));
      setPicked({ face, prefer: [] });
    }
  };
  // The player found the special impossible on the real board: take the face's regular action.
  const leaderToRegular = () => {
    if (!leaderTurn) return;
    setDirectiveNote(`${leaderTurn.leader}'s special couldn't be carried out — regular action instead.`);
    setDirective(decideHarkonnenAction(s, leaderTurn.face, brain));
    setPicked({ face: leaderTurn.face, prefer: [] });
    setLeaderTurn(null);
  };

  // Both legions of a move entered a wormsign: the second area opens when the first one closes.
  const [wormsNext, setWormsNext] = useState<string[]>([]);
  const confirmDirective = () => {
    if (!directive) return;
    const res = applyHarkonnenAction(s, directive);
    if (res.applied) {
      // An AI move onto a wormsign: open the destination so the sign is revealed at once (p30).
      const worms = directive.kind === 'move' ? moveLegs(directive).map(legTo).filter((a) => s.wormsigns.some((w) => w.area === a)) : [];
      commit(res.state, {
        headline: worms.length > 0 ? `${actionHeadline(directive)} — reveal the wormsign${worms.length > 1 ? 's' : ''}` : actionHeadline(directive),
        text: describeAction(directive),
        note: res.note,
      });
      if (worms.length > 0) setAreaOpen(worms[0]);
      setWormsNext(worms.slice(1));
    } else {
      setToast(res.note ?? 'Nothing to apply');
    }
    setDirective(null);
    setHkTurnOver(true);
  };

  // An attack directive: battles are fought from the attacker's area (rulebook) — no pre-move.
  // Survivors stay put on a cease; the engine advances the victor.
  const directiveToBattle = () => {
    if (!directive || (directive.kind !== 'attack_sietch' && directive.kind !== 'attack_legion')) return;
    const defArea = directive.kind === 'attack_sietch' ? directive.sietch : directive.defender;
    setBattlePair({ atk: directive.attacker, def: defArea, faction: 'harkonnen', directive });
    setDirective(null);
  };
  /** What the attack costs, paid with its result; closing the battle screen before that is free. */
  const settleBattle = (next: GameState): { state: GameState; note?: string } => {
    if (battlePair?.faction === 'atreides') return { state: battlePair.ofTurn ? atTurn.chargeBattle(next) : next };
    // A 2-area sietch attack rides an ornithopter, and the transport consumes it (even if the
    // attack is ceased).
    const d = battlePair?.directive;
    const paid = d?.kind === 'attack_sietch' && d.useOrnithopter ? removeOrnithopterForSector(next, AREAS[d.attacker].sector) : null;
    return paid ? { state: paid, note: 'Troop transport: 1 ornithopter is removed.' } : { state: next };
  };
  const [battlePair, setBattlePair] = useState<{ atk: string; def: string; faction: 'harkonnen' | 'atreides'; surprise?: boolean; battleLanguage?: boolean; warPlan?: boolean; /** Attack started from your turn panel (it takes the die). */ ofTurn?: boolean; /** The Harkonnen action being fought. */ directive?: HarkonnenAction; /** Ordered by a card or special: runs once the result is applied. */ settled?: () => void } | null>(null);
  useEffect(() => {
    if (areaOpen || battlePair || wormsNext.length === 0) return;
    const [next, ...rest] = wormsNext;
    setWormsNext(rest);
    if (s.wormsigns.some((w) => w.area === next)) setAreaOpen(next);
  }, [areaOpen, battlePair, wormsNext, s.wormsigns]);
  const startFight = (f: CardFight, settled: () => void) => {
    const { action } = f;
    setBattlePair({ atk: action.attacker, def: action.kind === 'attack_sietch' ? action.sietch : action.defender, faction: 'harkonnen', surprise: f.surprise, directive: action, settled });
  };
  // Your action turn ended: hand the turn to the Harkonnen once this render's commits have landed
  // (the action's own commit and the hand-off are separate undo steps).
  const [turnHandoff, setTurnHandoff] = useState(false);
  useEffect(() => {
    if (!turnHandoff) return;
    setTurnHandoff(false);
    if (s.phase === 'action_resolution' && turnOwner(s) === 'atreides') commit(endAtreidesTurn(s), { headline: 'Harkonnen turn', quiet: true, glue: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnHandoff]);
  // The Harkonnen action is fully resolved (applied, fought, dismissed): their Regeneration Tank
  // moves for the die (p27, FAQ: at the end of the Action turn). Only worth a step when a tank
  // holds someone; otherwise the next roll catches the bookkeeping up.
  const [hkTurnOver, setHkTurnOver] = useState(false);
  useEffect(() => {
    if (!hkTurnOver) return;
    setHkTurnOver(false);
    const busy = tankSlots(s, 'harkonnen').some(Boolean) || tankSlots(s, 'atreides').some(Boolean);
    if (!busy || !harkonnenTankOwed(s)) return;
    const next = finishHarkonnenTurn(s);
    // The tank just moved, so its "returned" list is this step's leavers.
    const back = tankReturned(next, 'harkonnen');
    commit(next, {
      headline: 'Harkonnen Regeneration Tank',
      text: back.length > 0 ? `${back.join(' and ')} leave${back.length === 1 ? 's' : ''} the tank — back in the Harkonnen pool.` : 'Leaders in the tank move 1 step.',
      quiet: back.length === 0,
      glue: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hkTurnOver]);
  // An area sheet opened by a card's "place" shortcut starts with the Atreides editor open.
  const [areaEdit, setAreaEdit] = useState<'atreides' | null>(null);
  const atTurn = useAtreidesTurn(game, {
    startMove: (pick) => setMovePick(pick),
    startBattle: (atk, def, surprise, battleLanguage, warPlan) => setBattlePair({ atk, def, faction: 'atreides', surprise, battleLanguage, warPlan, ofTurn: true }),
    openArea: (id, edit) => {
      setAreaEdit(edit ?? null);
      setAreaOpen(id);
    },
    openPrescience: () => setSheet('you'),
    toast: (msg) => setToast(msg),
    turnDone: () => setTurnHandoff(true),
  });
  const [sceneDismissed, setSceneDismissed] = useState(false);
  // One-shot stage focus (pan + pulse) driven by location chips anywhere in the UI.
  const [stageFocus, setStageFocus] = useState<{ id: string; nonce: number } | null>(null);
  const focusStage = (id: string) => {
    setSheet(null);
    setAreaOpen(null);
    setStageFocus({ id, nonce: Date.now() });
  };
  // Entering a different game (new campaign, load, import): drop every transient surface so the
  // fresh board isn't covered by a sheet/pick/battle left over from the previous one.
  const clearOverlays = () => {
    setSheet(null);
    setAreaOpen(null);
    setMovePick(null);
    setDeployPick(null);
    setDirective(null);
    setLeaderTurn(null);
    setBattlePair(null);
    setWormsNext([]);
    atTurn.close();
  };
  // First visit (no saved game yet): open on the choice between a new game and the demo.
  const [welcome, setWelcome] = useState(() => {
    try {
      return !localStorage.getItem('dwfa.state.v1') && !localStorage.getItem('dwfa.v2.welcomed');
    } catch {
      return false;
    }
  });
  const loadDemo = () => {
    game.loadGame(sampleState());
    setToast('Round 3 demo loaded');
  };
  const startMuad = () => game.loadGame(newMuadGame(Math.floor(Math.random() * 2147483646) + 1));
  const dismissWelcome = () => {
    setWelcome(false);
    try {
      localStorage.setItem('dwfa.v2.welcomed', 'yes');
    } catch {
      /* ignore */
    }
  };

  const onStageSelect = (id: string) => {
    if (deployPick && deployDests) {
      if (!deployDests.has(id)) return;
      const n = deployPick.units.regular + deployPick.units.elite + deployPick.units.special_elite;
      commit(deployFromReserve(s, { settlement: id, units: deployPick.units, leader: deployPick.leader }), {
        headline: 'Deployed from reserve',
        text: `${n} unit${n === 1 ? '' : 's'}${deployPick.leader ? ` + ${deployPick.leader}` : ''} → ${areaLabel(id)}`,
      });
      setDeployPick(null);
      return;
    }
    if (movePick && moveDests) {
      if (!moveDests.has(id)) return;
      let next = moveLegionUnits(s, movePick.faction, movePick.from, id, movePick.move);
      // Physical-table reminders the engine can't resolve: a Harkonnen legion entering a
      // wormsign reveals it, and a garrison drop from an empty token pool needs board reveals.
      const notes: string[] = [];
      if (movePick.faction === 'harkonnen') {
        // Troop transport consumes the ornithopter ("Remove the ornithopter and either move
        // or attack with the legion up to 1 additional area away").
        if (transportNeeded(movePick.from, id)) {
          const paid = removeOrnithopterForSector(next, AREAS[movePick.from].sector);
          if (paid) {
            next = paid;
            notes.push('Troop transport: 1 ornithopter is removed.');
          }
        }
        if (s.wormsigns.some((w) => w.area === id)) notes.push(WORMSIGN_ENTRY_NOTE);
        const fullyLeft = !next.legions.some(
          (l) =>
            l.faction === 'harkonnen' &&
            l.area === movePick.from &&
            l.units.regular + l.units.elite + l.units.special_elite + l.leaders.length > 0,
        );
        const fromSettlement = s.settlements.some((st) => st.area === movePick.from && !st.destroyed);
        if (fullyLeft && fromSettlement) {
          const pool = syncTokenPool(s).harkonnenReserve.deploymentTokens;
          if (pool < 2) notes.push(tokenPoolShortNote(2 - pool));
          else notes.push(`2 deployment tokens left in ${areaLabel(movePick.from)} (garrison).`);
        }
      }
      // An Atreides legion ending its move on an untaken testing station takes it immediately
      // (rulebook): flip the physical token, then record which marker it advanced.
      const ontoStation =
        movePick.faction === 'atreides' &&
        s.testingStations.some((t) => t.area === id && !t.revealed);
      if (ontoStation)
        notes.push('Testing station: flip its token and pick the marker it advances.');
      if (movePick.faction === 'atreides' && harvesterAt(s, id))
        notes.push(`The harvester in ${areaLabel(id)} is destroyed — remove it from the board.`);
      // Entering a wormsign reveals it at once (p30): open the area so it can be resolved.
      const enteredWormsign = movePick.faction === 'harkonnen' && s.wormsigns.some((w) => w.area === id);
      if (movePick.faction === 'atreides') next = atTurn.chargeMove(next);
      commit(next, {
        headline:
          movePick.faction === 'atreides' && harvesterAt(s, id)
            ? 'Legion moved — harvester destroyed'
            : enteredWormsign
              ? 'Legion moved — reveal the wormsign'
              : 'Legion moved',
        text: `${movePick.faction === 'harkonnen' ? 'Harkonnen' : 'Atreides'}: ${areaLabel(movePick.from)} → ${areaLabel(id)}`,
        note: notes.length > 0 ? notes.join(' ') : undefined,
      });
      setMovePick(null);
      if (enteredWormsign) setAreaOpen(id);
      if (ontoStation) {
        setStationPrompt(id);
        setSheet('you');
      }
      if (movePick.faction === 'atreides') atTurn.afterMove(id);
      return;
    }
    if (atTurn.onSelect(id)) return;
    setAreaEdit(null);
    setAreaOpen(id);
  };

  const onGuideAction = () => {
    if (guide.action === 'game-setup') return; // the setup flow owns the panel until round 1 starts
    else if (guide.action === 'begin-round') commit(setupRound(s), { headline: `Round ${s.round} begun` });
    else if (guide.action === 'next-phase') {
      const n = nextPhase(s.phase);
      // A quiet commit (not a silent edit): the step lands in the chronicle and undoes cleanly.
      // Leaving the Action phase: the last Harkonnen die's tank step, if not taken yet (p27).
      const base = s.phase === 'action_resolution' && harkonnenTankOwed(s) ? finishHarkonnenTurn(s) : s;
      if (n) commit({ ...base, phase: n }, { headline: guide.actionLabel?.replace(/\s*→$/, '') ?? 'Next phase', quiet: true });
    } else if (guide.action === 'next-round') {
      commit(startNextRound(s).state, { headline: `Round ${s.round + 1} begun` });
    }
  };


  // --- the task panel: who owns the moment, and its one primary action ----------------------
  const turn = s.phase === 'action_resolution' && !outcome.winner ? turnOwner(s) : null;
  const inSetup = s.round === 1 && s.phase === 'start' && !outcome.winner;
  // Areas the current instruction names (setup steps, hazards), marked on the map.
  const [setupMarks, setSetupMarks] = useState<BoardMarks | null>(null);
  const onSetupMarks = useCallback((m: BoardMarks | null) => setSetupMarks(m), []);
  const [hazardMarks, setHazardMarks] = useState<string[]>([]);
  const onHazardMarks = useCallback((a: string[]) => setHazardMarks(a), []);

  /** Your turn, recorded on the table rather than through "Take your action" (or a pass). When
   *  Desert Power is open, ask first: it takes a turn but spends no die (p33), so a blind "spend 1
   *  die" would leave you a die short. */
  const [tableAsk, setTableAsk] = useState(false);
  const passTurn = () => {
    if (atTurn.diceLeft > 0 && desertPowerStatus(s).available && !tableAsk) return setTableAsk(true);
    setTableAsk(false);
    if (atTurn.diceLeft > 0) commit(endAtreidesTurn(spendAtreidesDie(s)), { headline: 'Atreides action', text: 'Resolved on the table (1 die) — Harkonnen turn' });
    else commit(endAtreidesTurn(s), { headline: 'Atreides pass', text: 'Harkonnen turn' });
  };
  const passDesertPower = () => {
    setTableAsk(false);
    commit(endAtreidesTurn(s), { headline: 'Atreides: Desert Power', text: 'Resolved on the table (no die) — Harkonnen turn' });
  };
  // The question belongs to this turn only.
  useEffect(() => setTableAsk(false), [s.actionTurn, s.phase, s.round]);

  // Where the House die puts its vehicles, named before you confirm.
  const housePlaces = (() => {
    if (directive?.kind !== 'house_both' && directive?.kind !== 'house_place_vehicles') return null;
    const fresh = applyHarkonnenAction(s, directive).state.vehicles.slice(s.vehicles.length);
    if (fresh.length === 0) return <>place no vehicles: there is no legal place for them</>;
    return (
      <span data-testid="house-vehicles">
        place {fresh.map((v, i) => (
          <span key={v.type}>{i > 0 ? ' and ' : ''}1 {v.type} in {v.type === 'harvester' ? <AreaRef id={v.location} /> : airZoneLabel(v.location)}</span>
        ))}
      </span>
    );
  })();

  const marks: BoardMarks | null = (() => {
    if (inSetup) return setupMarks;
    if (movePick) return { pieces: [{ area: movePick.from, faction: movePick.faction }] };
    if (deployPick) return null;
    if (leaderTurn) return directiveGlow && directiveGlow.length > 0 ? { areas: directiveGlow } : null;
    if (directive) {
      switch (directive.kind) {
        case 'move': {
          const legs = moveLegs(directive);
          return {
            areas: legs.map(legTo),
            pieces: legs.map((m) => ({ area: legFrom(m), faction: 'harkonnen' as const })),
            arrows: legs.map((m) => ({ from: legFrom(m), to: legTo(m), faction: 'harkonnen' as const })),
          };
        }
        case 'attack_sietch':
          return { areas: [directive.sietch], pieces: [{ area: directive.attacker, faction: 'harkonnen' }], arrows: [{ from: directive.attacker, to: directive.sietch, faction: 'harkonnen' }] };
        case 'attack_legion':
          return { areas: [directive.defender], pieces: [{ area: directive.attacker, faction: 'harkonnen' }], arrows: [{ from: directive.attacker, to: directive.defender, faction: 'harkonnen' }] };
        case 'deploy':
          return { areas: directive.placements.map((p) => p.settlement) };
        case 'house_replace':
          return { areas: [directive.legion], pieces: [{ area: directive.legion, faction: 'harkonnen' }] };
        case 'house_both':
          return { areas: directive.swaps.map((x) => x.area), pieces: directive.swaps.map((x) => ({ area: x.area, faction: 'harkonnen' as const })) };
        default:
          return null;
      }
    }
    if (atTurn.from) return atTurn.fromKind === 'legion' ? { pieces: [{ area: atTurn.from, faction: 'atreides' }] } : { areas: [atTurn.from] };
    if (s.phase === 'vehicle_placement') {
      const hv = s.vehicles.filter((v) => v.type === 'harvester').map((v) => v.location);
      return hv.length > 0 ? { areas: [...new Set(hv)] } : null;
    }
    if (s.phase === 'desert_hazards' && hazardMarks.length > 0) return { areas: hazardMarks };
    return null;
  })();

  const diceFaces = (compact: boolean) => (
    <div className={`g-dice${compact ? ' compact' : ''}`} role="group" aria-label="Harkonnen die result">
      {DIE.map((d) => (
        <button
          key={d.face}
          className="g-die"
          aria-label={d.label}
          disabled={diceUsed >= diceAvail || mustReroll(s, d.face)}
          title={
            diceUsed >= diceAvail
              ? 'All Harkonnen dice for this round are spent (adjust in the Harkonnen sheet if needed)'
              : mustReroll(s, d.face)
                ? `${d.label} slots are full — roll the die again (solo reroll rule)`
                : d.label
          }
          onClick={() => rollDie(d.face)}
        >
          <Icon name={d.icon} size={compact ? 18 : 20} />
          {!compact && <span>{d.label}</span>}
        </button>
      ))}
    </div>
  );
  const takeAction = (compact: boolean) => (
    <button type="button" className={`g-primary at-open${compact ? ' compact' : ''}`} data-testid="at-open" onClick={atTurn.open}>
      <Icon name="prescience" size={16} /> Take your action
      {!compact && (
        <span className="at-open-sub">{atTurn.diceLeft > 0 ? `${atTurn.diceLeft} di${atTurn.diceLeft === 1 ? 'e' : 'ce'} left` : 'no dice — Desert Power?'}</span>
      )}
    </button>
  );
  const guideButton = (quiet: boolean) =>
    guide.action ? (
      <button className={quiet ? 'g-quiet' : 'g-primary'} onClick={onGuideAction}>
        {guide.actionLabel}
      </button>
    ) : null;

  const task: { key: string; tone: PanelTone; title: string; strip?: React.ReactNode; compact?: boolean; body: React.ReactNode } = (() => {
    if (directive) {
      return {
        key: 'directive',
        tone: 'harkonnen',
        title: `Harkonnen · ${actionHeadline(directive)}`,
        body: (
          <>
            <StepTitle kicker="Harkonnen turn">{actionHeadline(directive)}</StepTitle>
      <div className="directive-card">
        <p className="dc-text">
          {directive.kind === 'attack_sietch' ? (
            <>Attack the sietch at <AreaRef id={directive.sietch} /> with the legion in <AreaRef id={directive.attacker} />{directive.useOrnithopter ? ' (troop-transport)' : ''}.</>
          ) : directive.kind === 'attack_legion' ? (
            <>Attack the Atreides legion in <AreaRef id={directive.defender} /> with the legion in <AreaRef id={directive.attacker} />.</>
          ) : directive.kind === 'move' ? (
            moveLegs(directive).map((m, i) => (
              <span key={i} className="dc-leg" data-testid="move-leg">
                {i > 0 ? 'Then move' : 'Move'} the legion from <AreaRef id={legFrom(m)} /> to <AreaRef id={legTo(m)} />
                {m.ornithopter ? <> by ornithopter, and remove the ornithopter <RuleInfo id="troop-transport" /></> : null}.
              </span>
            ))
          ) : directive.kind === 'deploy' ? (
            <>Deploy{directive.placements.map((pl, i) => (
              <span key={i}>{i > 0 ? ';' : ''} in <AreaRef id={pl.settlement} /></span>
            ))} — {describeAction(directive)}</>
          ) : directive.kind === 'house_replace' || (directive.kind === 'house_both' && directive.swaps.length > 0) ? (
            <>
              House: {(directive.kind === 'house_both' ? directive.swaps : [{ area: directive.legion, count: directive.count }]).map((x, i) => (
                <span key={x.area}>{i > 0 ? ', and ' : 'upgrade '}{x.count} regular{x.count === 1 ? '' : 's'} to elite in <AreaRef id={x.area} /></span>
              ))}
              {'. '}{directive.kind === 'house_both' && <>Then {housePlaces}. </>}
              <span data-testid="upgrade-reserve">
                The app counts {s.harkonnenReserve.units.elite} Elite{s.harkonnenReserve.units.elite === 1 ? '' : 's'} in the Harkonnen reserve — if you have fewer figures, upgrade only as many as you have (then a legion on the table holds Elites the app doesn't show: tap its area to fix it).
              </span>
            </>
          ) : directive.kind === 'house_both' || directive.kind === 'house_place_vehicles' ? (
            <>House: {housePlaces}.</>
          ) : (
            describeAction(directive)
          )}
          {directive.kind === 'attack_sietch' && directive.useOrnithopter && <RuleInfo id="troop-transport" />}
          {(directive.kind === 'attack_sietch' || directive.kind === 'attack_legion') && <RuleInfo id="harkonnen-cease" label="attack rules" />}
          {directive.kind === 'move' && <RuleInfo id={byBook(s) ? 'mahdi-moves' : 'target-sietch'} label="why here" />}
          {directive.kind === 'house_both' && <RuleInfo id="mahdi-house" />}
          {directive.kind === 'none' && <RuleInfo id={byBook(s) ? 'mahdi-moves' : 'target-sietch'} />}
        </p>
        {directiveNote && (
          <p className="sheet-hint dc-note" data-testid="leader-note">
            {directiveNote} <RuleInfo id="leader-special" />
          </p>
        )}
        <EqualChoice
          id="equal-action"
          options={equals}
          onPick={(c) => { setDirective(c.action); setPicked((p) => p && { ...p, prefer: c.prefer }); }}
          note={hiddenRanks.length > 0 && <>The sietch with the highest rank goes first, even facedown, and the app can&apos;t see the rank of {hiddenRanks.map(areaLabel).join(', ')}. You may look at the tokens.</>}
        />
        {directive.kind === 'mentat' && <MentatPlay game={game} onDone={() => { setDirective(null); setHkTurnOver(true); }} />}
        <div className="dc-actions">
          <button className="as-btn" onClick={() => { setDirective(null); setHkTurnOver(true); }}>Dismiss</button>
          {directive.kind === 'attack_sietch' || directive.kind === 'attack_legion' ? (
            <button className="g-primary dc-battle" onClick={directiveToBattle}>⚔ To battle</button>
          ) : isAutoApplied(directive) ? (
            <button className="g-primary" onClick={confirmDirective}>Confirm &amp; apply</button>
          ) : directive.kind === 'none' || directive.kind === 'mentat' ? null : (
            <span className="dc-manual">Resolve this on the board, then record any changes.</span>
          )}
        </div>
      </div>
          </>
        ),
      };
    }
    if (leaderTurn) {
      return {
        key: 'leader',
        tone: 'harkonnen',
        title: `Harkonnen · ${leaderTurn.leader}`,
        body: (
          <>
            <StepTitle kicker="Harkonnen turn">{leaderTurn.leader}: special action <RuleInfo id="leader-special" /></StepTitle>
      <div className="directive-card">
        <LeaderSpecialPlay
          key={leaderTurn.leader}
          game={game}
          leader={leaderTurn.leader}
          onDone={() => { setLeaderTurn(null); setHkTurnOver(true); }}
          onRegular={leaderToRegular}
        />
        <div className="dc-actions">
          <button className="as-btn" onClick={() => { setLeaderTurn(null); setHkTurnOver(true); }}>Dismiss</button>
        </div>
      </div>
          </>
        ),
      };
    }
    if (deployPick) {
      return {
        key: 'deploy',
        tone: 'harkonnen',
        title: 'Choose where to deploy',
        strip: <button type="button" className="as-btn" onClick={() => setDeployPick(null)}>Cancel</button>,
        body: (
      <>
        <StepTitle
          kicker="Harkonnen turn"
          detail={<>Tap a glowing area. The reserve units can go to a live settlement or join a Harkonnen legion with stacking room. <RuleInfo id="move-rules" label="stacking" /></>}
        >
          Choose where to deploy
        </StepTitle>
        <div className="dc-actions"><button type="button" className="as-btn" onClick={() => setDeployPick(null)}>Cancel</button></div>
      </>
        ),
      };
    }
    if (movePick) {
      return {
        key: 'move',
        tone: movePick.faction === 'atreides' ? 'atreides' : 'harkonnen',
        title: 'Choose a destination',
        strip: <button type="button" className="as-btn" onClick={() => setMovePick(null)}>Cancel</button>,
        body: (
      <>
        <StepTitle
          kicker={movePick.faction === 'harkonnen' ? 'Harkonnen turn' : 'Your turn'}
          detail={
            <>
              Tap a glowing area: a legal move for the {movePick.faction === 'harkonnen' ? 'Harkonnen' : 'Atreides'} legion at{' '}
              <AreaRef id={movePick.from} /> (ground, transport or sandride, with stacking room).{' '}
              <RuleInfo id="move-rules" />
              {movePick.faction === 'harkonnen' && <RuleInfo id="troop-transport" label="transport" />}
            </>
          }
        >
          Choose a destination
        </StepTitle>
        {(() => {
          const l = s.legions.find((x) => x.faction === movePick.faction && x.area === movePick.from);
          return l ? <MoveSplit legion={l} pick={movePick} onChange={setMovePick} /> : null;
        })()}
        <div className="dc-actions"><button type="button" className="as-btn" onClick={() => setMovePick(null)}>Cancel</button></div>
      </>
        ),
      };
    }
    if (atTurn.panel) {
      return {
        key: 'at-turn',
        tone: 'atreides',
        title: atTurn.pill ?? 'Your turn · Atreides',
        body: <div className="at-turn" data-testid="at-turn">{atTurn.panel}</div>,
      };
    }
    if (inSetup) {
      return { key: 'setup', tone: 'neutral', title: 'New game setup', body: <SetupFlow game={game} onMarks={onSetupMarks} /> };
    }
    const head = (
      <StepTitle
        kicker={guide.kicker ?? (s.phase === 'start' ? 'New round' : `Round ${s.round}`)}
        detail={guide.detail && (
          <>
            {guide.detail}
            {turn === 'harkonnen' && <> <RuleInfo id="harkonnen-dice" /></>}
            {(turn === 'atreides' || turn === 'over') && <> <RuleInfo id="action-turns" /></>}
          </>
        )}
      >
        {guide.heading ?? guide.now}
      </StepTitle>
    );
    if (turn === 'atreides') {
      // The Bene Gesserit offer is only open before your first action: show the whole panel then
      // (a phone otherwise folds your turn to the strip and the offer would go unseen).
      // Enter your roll first (p17: roll, place the dice, then Bene Gesserit tokens).
      const rollOffer =
        !rollTracked(s) && (s.atreidesDiceUsed ?? 0) === 0 && (s.harkonnenDiceUsed ?? 0) === 0 && rollSkipped !== s.round;
      const bgOffer = !rollOffer && canPlaceBeneGesserit(s);
      // A revealed action-phase prescience card you can claim now opens the whole step too.
      const pcReady = prescienceRow(s).some((id) => prescienceCard(id)?.phase === 'action' && prescienceStatus(s, id).state === 'met');
      return {
        key: rollOffer ? 'turn-atreides-roll' : bgOffer ? 'turn-atreides-bg' : pcReady ? 'turn-atreides-pc' : 'turn-atreides',
        tone: 'atreides',
        title: guide.now,
        compact: !rollOffer && !bgOffer && !pcReady && !fresh('turn'),
        strip: takeAction(true),
        body: (
          <>
            {head}
            {!rollOffer && <StepReminder topic="turn" />}
            {rollOffer && (
              <div className="bg-offer" data-testid="roll-offer">
                <span className="g-detail">
                  <b>Your roll</b> — enter your {atreidesDicePool(s)} Action dice by result, and the app offers only
                  the actions they allow (optional).
                </span>
                <RollEditor
                  total={Math.max(0, atreidesDicePool(s) - (s.atreidesDiceUsed ?? 0))}
                  onSave={(r) => commit(setAtreidesRoll(s, r), { headline: 'Atreides roll', text: Object.entries(r).filter(([, n]) => n).map(([f, n]) => `${n} ${FACE_NAME[f as keyof typeof FACE_NAME]}`).join(' · '), quiet: true })}
                  onSkip={() => setRollSkipped(s.round)}
                />
              </div>
            )}
            {bgOffer && (
              <div className="bg-offer" data-testid="bg-offer">
                <span className="g-detail">
                  <b>Bene Gesserit token</b> — you hold {atreidesBgHeld(s)}. Before your first action you may
                  place 1 on your dashboard, on the result with the fewest of your dice: an extra die
                  this round. <RuleInfo id="bene-gesserit-atreides" />
                </span>
                {rollTracked(s) ? (
                  <div className="dc-actions">
                    {bgFaces(s).map((f) => (
                      <button
                        key={f}
                        type="button"
                        className="as-btn"
                        data-testid={`bg-place-${f}`}
                        onClick={() => commit(placeBeneGesserit(s, f), { headline: 'Bene Gesserit token placed', text: `An extra ${FACE_NAME[f]} die this round` })}
                      >
                        Place on {FACE_NAME[f]}
                      </button>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    className="as-btn"
                    data-testid="bg-place"
                    onClick={() => commit(placeBeneGesserit(s), { headline: 'Bene Gesserit token placed', text: `An extra Action die this round (${atreidesDicePool(s) + 1} dice)` })}
                  >
                    Place Bene Gesserit token
                  </button>
                )}
              </div>
            )}
            {takeAction(false)}
            {tableAsk ? (
              <div className="table-ask" data-testid="table-ask">
                <span className="g-detail">
                  What did you do on the table? Desert Power takes your turn but spends no die.{' '}
                  <RuleInfo id="desert-power" />
                </span>
                <div className="dc-actions">
                  <button type="button" className="as-btn" onClick={() => setTableAsk(false)}>Cancel</button>
                  <button type="button" className="as-btn" data-testid="at-pass-dp" onClick={passDesertPower}>Desert Power · no die</button>
                  <button type="button" className="as-btn" data-testid="at-pass-die" onClick={passTurn}>Used a die</button>
                </div>
              </div>
            ) : (
              <div className="dc-actions tp-secondary">
                <button
                  type="button"
                  className="as-btn"
                  data-testid="at-pass"
                  title={atTurn.diceLeft > 0 ? 'You resolved your action on the table: hand the turn to the Harkonnen' : 'No dice left: hand the turn to the Harkonnen'}
                  onClick={passTurn}
                >
                  {atTurn.diceLeft > 0 ? 'Done on the table →' : 'Pass →'}
                </button>
                {guideButton(true)}
              </div>
            )}
            {(tankSummary(s, 'atreides').length > 0 || tankReturned(s, 'atreides').length > 0) && (
              <span className="g-detail" data-testid="turn-tank">
                {tankReturned(s, 'atreides').length > 0 && <b>Back from the Regeneration Tank: {tankReturned(s, 'atreides').join(', ')}. </b>}
                {tankSummary(s, 'atreides').length > 0 && <>In the tank: {tankSummary(s, 'atreides').join(', ')}. It moves when this turn spends a die. </>}
                <RuleInfo id="regeneration-tank" />
              </span>
            )}
            <PrescienceList game={game} phase="action" compact />
          </>
        ),
      };
    }
    if (turn === 'harkonnen') {
      return {
        key: `turn-harkonnen-${diceUsed}`,
        tone: 'harkonnen',
        title: guide.now,
        compact: !fresh('harkonnen'),
        strip: diceFaces(true),
        body: (
          <>
            {head}
            <StepReminder topic="harkonnen" />
            {diceFaces(false)}
            {DIE.some((d) => mustReroll(s, d.face)) && (
              <span className="g-detail">
                A face whose slots are full must be rolled again. <RuleInfo id="reroll" label="reroll" />
              </span>
            )}
            <div className="dc-actions tp-secondary">
              <button
                type="button"
                className="as-btn"
                onClick={() => commit(endHarkonnenTurn(s), { headline: 'Back to your turn', quiet: true })}
              >
                ← Back to my turn
              </button>
              {guideButton(true)}
            </div>
          </>
        ),
      };
    }
    const quiet = (panelPhase && !panelReady) || !!guide.actionQuiet;
    const phaseTopic = ({ vehicle_placement: 'vehicles', desert_hazards: 'hazards', spice_harvesting: 'spice', end: 'end' } as const)[s.phase as 'end'];
    return {
      key: `phase-${s.phase}-${turn ?? ''}`,
      tone: outcome.winner ? 'won' : 'neutral',
      title: guide.now,
      compact: !panelPhase && s.phase !== 'vehicle_placement' && s.phase !== 'end',
      strip: quiet ? undefined : guideButton(false),
      body: (
        <>
          {head}
          {phaseTopic && !outcome.winner && <StepReminder topic={phaseTopic} />}
          {s.phase === 'end' && !outcome.winner && (
            <div className="bg-offer" data-testid="prescience-reminder">
              <span className="g-detail">
                <b>End of the Round Prescience cards</b> — claim any whose requirements are met now
                (max 2 claims a round, counting the action phase). Your Secret Objective is checked right
                after. Claimed cards and any you remove leave the game; the rest are shuffled back.{' '}
                {prescienceRow(s).length === 0 && <RuleInfo id="prescience-claims" />}
              </span>
              {prescienceRow(s).length > 0 ? (
                <PrescienceList game={game} discard compact />
              ) : (
                <PrescienceRowPicker game={game} title="Enter this round's Prescience cards to check them." />
              )}
              <button type="button" className="as-btn" data-testid="prescience-reminder-open" onClick={() => setSheet('you')}>
                Advance prescience markers →
              </button>
            </div>
          )}
          {s.phase === 'vehicle_placement' && <VehiclesPanel game={game} />}
          {s.phase === 'vehicle_placement' && <PrescienceRowPicker game={game} />}
          {s.phase === 'desert_hazards' && <HazardsPanel game={game} onReady={setPanelReady} onMarks={onHazardMarks} />}
          {s.phase === 'spice_harvesting' && <SpicePanel game={game} onReady={setPanelReady} />}
          {guideButton(quiet)}
        </>
      ),
    };
  })();

  return (
    <StageFocusContext.Provider value={focusStage}>
    <FightContext.Provider value={startFight}>
    <div className="ui2">
      {atmosphere && <div className="dunes" aria-hidden />}

      <Ribbon s={s} phase={s.phase} display={display} onOpen={() => setSheet('turn')} />

      <div className="workspace">
      <main className="stage">
        <BoardMap
          state={s}
          fill
          center={s.targetSietchId}
          focus={stageFocus}
          highlight={areaOpen}
          glow={deployDests ? [...deployDests] : moveDests ? [...moveDests] : atTurn.glow ?? undefined}
          marks={marks}
          picking={!!movePick || !!deployPick || atTurn.picking}
          selectable={deployDests ? (id) => deployDests.has(id) : moveDests ? (id) => moveDests.has(id) : atTurn.glow ? (id) => atTurn.glow!.includes(id) : undefined}
          onSelect={onStageSelect}
        />

        {/* The Advisor floats over the map — Atreides business, kept out of the Harkonnen bar. */}
        <AdvisorFloat advice={advice} />

        {/* The task panel: docked beside the map (wide) or under it (narrow, foldable to a turn
            strip). Whatever owns the moment — a directive, a pick, your turn, the Harkonnen roll,
            a phase step or the new-game setup — fills it, with exactly one primary action. */}
      </main>
      <TaskPanel
        tone={task.tone}
        title={task.title}
        strip={task.strip}
        compact={task.compact}
        wakeKey={task.key}
        glance={s.targetSietchId && s.phase !== 'start' && !outcome.winner ? <RoundGlance s={s} /> : undefined}
        menu={
          <SideMenu
            game={game}
            open={menuOpen}
            onToggle={(k) => setMenuOpen(menuOpen === k ? null : k)}
            sides={mahdiSides(game)}
            onOpenSheet={openSheetFromMenu}
            onSave={() => void saveGame()}
            onExport={exportGame}
          />
        }
      >
        {task.body}
      </TaskPanel>
      </div>

      <Dock tabs={TABS} open={sheet} onOpen={setSheet} />

      {areaOpen && (
        <AreaSheet
          key={`${areaOpen}-${areaEdit ?? ''}`}
          game={game}
          area={areaOpen}
          initialEdit={areaEdit}
          onClose={() => setAreaOpen(null)}
          onStartMove={(pick) => {
            setAreaOpen(null);
            setMovePick(pick);
          }}
          onBattleHere={(atk, def, faction) => {
            setAreaOpen(null);
            setBattlePair({ atk, def, faction });
          }}
          onWormAttack={atTurn.afterWormAttack}
        />
      )}

      {sheet && (
        <Sheet label={SHEET_LABEL[sheet]} onClose={() => setSheet(null)}>
            {sheet === 'turn' && (
              <TurnSheet
                game={game}
                onStartDeploy={(pick) => {
                  setSheet(null);
                  setDeployPick(pick);
                }}
              />
            )}
            {sheet === 'you' && <YouSheet game={game} initialStationPick={stationPrompt} />}
            {sheet === 'log' && <LogSheet game={game} />}
            {sheet === 'more' && (
              <>
                <h2><Icon name="settings" size={18} /> More</h2>
                <div className="more-rows">
                  <RefresherRows />
                  <DisplayRows display={display} />
                  <DifficultyPicker
                    full
                    level={brain}
                    setLevel={(l) => {
                      setBrain(l);
                      setToast(`Harkonnen difficulty: ${levelInfo(l).name}. It applies from their next die.`);
                    }}
                  />
                  <button
                    onClick={() => {
                      setAdvisorOn(!advisorOn);
                      setToast(advisorOn ? 'Advisor off' : 'Advisor on — it suggests a move during the action phase');
                    }}
                  >
                    <Icon name="prescience" size={16} /> Advisor (suggest my move) {advisorOn ? 'on' : 'off'}
                  </button>
                  <NewGameRows onAtreides={() => { clearOverlays(); startNew(); }} onHarkonnen={startMuad} />
                  <button
                    onClick={async () => {
                      const ok = await ask({
                        title: 'Load the Round 3 demo?',
                        body: 'This replaces the current game with a game already in progress, to try the app. Save your game first under Named saves if you want to come back to it.',
                        ok: 'Load the demo',
                        danger: true,
                      });
                      if (ok) { clearOverlays(); loadDemo(); }
                    }}
                  >
                    <Icon name="compass" size={16} /> Round 3 demo
                  </button>
                  <FileRows game={game} onLoaded={clearOverlays} />
                </div>
                <NamedSaves game={game} onLoaded={clearOverlays} onDone={() => setSheet(null)} />
                <h3 className="ys-h"><Icon name="supremacy" size={15} /> Beating the Harkonnen</h3>
                <HarkonnenTips />
                <p className="sheet-hint">
                  Unofficial fan companion — not affiliated with CMON, Gale Force Nine, or Herbert
                  Properties LLC. v{__APP_VERSION__}.
                </p>
              </>
            )}
        </Sheet>
      )}

      {battlePair && (
        <BattleScreen
          game={game}
          attackerArea={battlePair.atk}
          area={battlePair.def}
          attackerFaction={battlePair.faction}
          initialSurprise={battlePair.surprise}
          initialBattleLanguage={battlePair.battleLanguage}
          initialWarPlan={battlePair.warPlan}
          settle={settleBattle}
          onCancel={() => {
            // Nothing happened: back to the Harkonnen action, or to choosing your attack.
            if (battlePair.directive && !battlePair.settled) setDirective(battlePair.directive);
            if (battlePair.ofTurn) atTurn.battleCancelled();
            setBattlePair(null);
            setToast('Attack cancelled');
          }}
          onClose={(revealAt) => {
            // A card's battle in the middle of the turn: more cards may follow.
            if (battlePair.faction === 'harkonnen' && !directive && !leaderTurn) setHkTurnOver(true);
            battlePair.settled?.();
            if (battlePair.ofTurn) atTurn.afterBattle();
            setBattlePair(null);
            // The victors advanced onto a wormsign: open the area so it is flipped now (p30).
            if (revealAt) setAreaOpen(revealAt);
          }}
        />
      )}


      {welcome && (
        <div className="opening-veil">
          <div className="opening" role="dialog" aria-label="Start">
            <Icon name="prescience" size={28} />
            <h1>Dune: War for Arrakis</h1>
            <p className="opening-sub">Solo companion</p>
            <p>
              Play one side on your physical board. This app runs the other and always shows the one next
              thing to do.
            </p>
            <DifficultyPicker level={brain} setLevel={setBrain} />
            <div className="opening-choices">
              <button
                type="button"
                className="g-primary"
                data-testid="start-mahdi"
                onClick={() => {
                  dismissWelcome();
                  clearOverlays();
                  startNew();
                }}
              >
                Play the Atreides (Mahdi)
              </button>
              <button
                type="button"
                className="as-btn"
                data-testid="start-muad"
                onClick={() => {
                  dismissWelcome();
                  startMuad();
                }}
              >
                Play the Harkonnen (Muad'Dib, experimental)
              </button>
              <button
                type="button"
                className="as-btn"
                onClick={() => {
                  dismissWelcome();
                  clearOverlays();
                  loadDemo();
                }}
              >
                Try the Round 3 demo
              </button>
            </div>
          </div>
        </div>
      )}

      {outcome.winner && !sceneDismissed && (
        <VictoryScene
          s={s}
          winner={outcome.winner}
          reason={outcome.reason}
          onNewGame={() => {
            setSceneDismissed(false);
            clearOverlays();
            startNew();
          }}
          onDismiss={() => setSceneDismissed(true)}
        />
      )}

      {!outcome.winner && <TrackAlerts alerts={s.trackAlerts ?? []} onDone={game.dismissAlert} />}

      {!welcome && <RefresherLayer game={game} next={{ title: guide.now.replace(' · ', ': '), detail: guide.detail }} />}

      {toast && <div className="toast2" role="status">✓ {toast}</div>}
    </div>
    </FightContext.Provider>
    </StageFocusContext.Provider>
  );
}
