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
import type { ActionResult, GameState } from '../engine/state';
import { mustReroll } from '../engine/state';
import { atreidesDicePool, atreidesBgHeld, canPlaceBeneGesserit, placeBeneGesserit } from '../engine/beneGesserit';
import { adviseAtreides } from '../engine/atreidesAdvisor';
import { AdvisorFloat } from './AdvisorFloat';
import { RuleInfo } from './RuleInfo';
import { TaskPanel, type PanelTone } from './TaskPanel';
import { RoundGlance } from './RoundGlance';
import { SideMenu, type MenuKey } from './SideMenu';
import { PrescienceList, PrescienceRowPicker } from './PrescienceCards';
import { prescienceRow, prescienceCard, prescienceStatus } from '../engine/prescienceCards';
import { setupRound, startNextRound, nextPhase, SUPREMACY_WIN, PHASE_ORDER, desertPowerStatus } from '../engine/round';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { gameOutcome, PRESCIENCE_MARKERS } from '../engine/victory';
import { legalMoveDestinations } from '../engine/moveTargets';
import { transportNeeded } from '../engine/movement';
import { removeOrnithopterForSector } from '../engine/vehiclePlacement';
import { AREAS } from '../engine/board';
import { moveLegionUnits, harvesterAt, applyHarkonnenAction, isAutoApplied, tokenPoolShortNote, WORMSIGN_ENTRY_NOTE, deployFromReserve, reserveDeployAreas } from '../engine/applyAction';
import { type HarkonnenAction } from '../engine/harkonnenActions';
import { decideHarkonnenAction, ensureBrainPlan, BRAIN_LABELS, type BrainId } from '../engine/harkonnenBrain';
import { describeAction, actionHeadline } from '../ui/describeAction';
import { areaLabel } from '../ui/describeAction';
import { syncTokenPool } from '../engine/revealTokens';
import { BoardMap, type BoardMarks } from '../ui/BoardMap';
import { Icon, type IconName } from './icons';
import { guideFor } from './flow';
import { useGame } from './useGame';
import { useFullscreen, toggleFullscreen } from './fullscreen';
import { Sheet } from './Sheet';
import { useConfirm } from './Confirm';
import { MentatPlay } from './MentatPlay';
import { LeaderSpecialPlay } from './LeaderSpecialPlay';
import { leaderSpecialFor, leaderSpecialBlocked, resolveLeaderSpecial } from '../engine/leaderEffects';
import { AreaSheet, type MovePick } from './AreaSheet';
import { StageFocusContext, AreaRef } from './refs';
import { BattleScreen } from './BattleScreen';
import { YouSheet } from './YouSheet';
import { VictoryScene } from './VictoryScene';
import { TurnSheet, type ReserveDeployPick } from './TurnSheet';
import { play } from '../ui/sound';
import { VehiclesPanel, HazardsPanel, SpicePanel } from './PhasePanels';
import { SetupFlow } from './SetupFlow';
import { turnOwner, endAtreidesTurn, endHarkonnenTurn, finishHarkonnenTurn } from '../engine/actionTurns';
import { harkonnenTankOwed, tankSlots, tankReturned, tankSummary } from '../engine/regenTank';
import { spendAtreidesDie } from '../engine/atreidesTurn';
import { sampleState } from '../ui/sampleState';
import { useAtreidesTurn } from './AtreidesTurn';
import { MoveSplit } from './MoveSplit';
import { HarkonnenTips } from './HarkonnenTips';
import { TEXT_SIZES, applyTextSize, readTextSize, type TextSize } from './textSize';
import { readKeepAwake, saveKeepAwake, useKeepAwake, wakeLockAvailable } from './wakeLock';
import { FACE_NAME, bgFaces, rollTracked, setAtreidesRoll } from '../engine/atreidesDice';
import { RollEditor } from './AtreidesRoll';
import { exportState, importState, importLog, listSaves, saveNamedGame, loadNamedGame, deleteNamedGame } from '../ui/persistence';
import { setSoundEnabled, soundEnabled } from '../ui/sound';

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

const PHASE_SHORT: Record<GameState['phase'], string> = {
  start: 'Setup',
  vehicle_placement: 'Vehicles',
  action_resolution: 'Actions',
  desert_hazards: 'Hazards',
  spice_harvesting: 'Spice',
  end: 'End',
};

export function App2() {
  const game = useGame();
  const { s, commit, undo, canUndo, toast, setToast, startNew } = game;
  const [sheet, setSheet] = useState<SheetId>(null);
  // The docked panel's sheets menu (wide screens): which row is folded open.
  const [menuOpen, setMenuOpen] = useState<MenuKey | null>(null);
  const openSheetFromMenu = (id: Exclude<SheetId, null>) => {
    setMenuOpen(null);
    setSheet(id);
  };
  const { ask, askText } = useConfirm();
  const exportGame = () => {
    const blob = new Blob([exportState(s, game.log)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dwfa-round${s.round}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const saveGame = async () => {
    const name = await askText({ title: 'Save this game', label: 'Name', initial: `Round ${s.round}` });
    if (name === null) return false; // cancelled
    saveNamedGame(name.trim(), s);
    setToast(`Saved "${name.trim()}"`);
    return true;
  };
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
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('dwfa.theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [atmosphere, setAtmosphere] = useState(() => {
    try {
      return localStorage.getItem('dwfa.atmosphere') !== 'off';
    } catch {
      return true;
    }
  });
  const [textSize, setTextSize] = useState<TextSize>(readTextSize);
  useEffect(() => applyTextSize(textSize), [textSize]);
  const [keepAwake, setKeepAwake] = useState(readKeepAwake);
  /** Round in which you chose not to enter your Atreides roll (the offer stays closed). */
  const [rollSkipped, setRollSkipped] = useState<number | null>(null);
  const awakeHeld = useKeepAwake(keepAwake);
  const [sound, setSound] = useState(soundEnabled());
  const fullscreen = useFullscreen();
  const flipFullscreen = async () => {
    if (!(await toggleFullscreen())) setToast('Full screen is not available here');
  };
  // Which Harkonnen brain resolves the dice — Mahdi (official bot) or a human-like difficulty.
  const [brain, setBrain] = useState<BrainId>(() => {
    try {
      const v = localStorage.getItem('dwfa.aiBrain');
      return v === 'recruit' || v === 'bashar' || v === 'baron' || v === 'mentat' ? v : 'mahdi';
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

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('dwfa.theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);
  useEffect(() => {
    try {
      localStorage.setItem('dwfa.atmosphere', atmosphere ? 'on' : 'off');
    } catch {
      /* ignore */
    }
  }, [atmosphere]);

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
        return [directive.path[0], directive.path[directive.path.length - 1]];
      case 'deploy':
        return directive.placements.map((p) => p.settlement);
      case 'house_replace':
        return [directive.legion];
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
    }
  };
  // The player found the special impossible on the real board: take the face's regular action.
  const leaderToRegular = () => {
    if (!leaderTurn) return;
    setDirectiveNote(`${leaderTurn.leader}'s special couldn't be carried out — regular action instead.`);
    setDirective(decideHarkonnenAction(s, leaderTurn.face, brain));
    setLeaderTurn(null);
  };

  const confirmDirective = () => {
    if (!directive) return;
    const res = applyHarkonnenAction(s, directive);
    if (res.applied) {
      // An AI move onto a wormsign: open the destination so the sign is revealed at once (p30).
      const dest = directive.kind === 'move' ? directive.path[directive.path.length - 1] : null;
      const intoWorm = !!dest && s.wormsigns.some((w) => w.area === dest);
      commit(res.state, {
        headline: intoWorm ? `${actionHeadline(directive)} — reveal the wormsign` : actionHeadline(directive),
        text: describeAction(directive),
        note: res.note,
      });
      if (intoWorm && dest) setAreaOpen(dest);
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
    // A 2-area sietch attack rides an ornithopter, and the transport consumes it — pay up
    // front (the ornithopter is spent even if the attack is later ceased).
    if (directive.kind === 'attack_sietch' && directive.useOrnithopter) {
      const paid = removeOrnithopterForSector(s, AREAS[directive.attacker].sector);
      if (paid)
        commit(paid, {
          headline: 'Troop transport',
          text: `1 ornithopter removed for the 2-area attack from ${areaLabel(directive.attacker)}`,
          quiet: true,
        });
    }
    setBattlePair({ atk: directive.attacker, def: defArea, faction: 'harkonnen' });
    setDirective(null);
  };
  const [battlePair, setBattlePair] = useState<{ atk: string; def: string; faction: 'harkonnen' | 'atreides'; surprise?: boolean; battleLanguage?: boolean; warPlan?: boolean } | null>(null);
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
    startBattle: (atk, def, surprise, battleLanguage, warPlan) => setBattlePair({ atk, def, faction: 'atreides', surprise, battleLanguage, warPlan }),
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

  const marks: BoardMarks | null = (() => {
    if (inSetup) return setupMarks;
    if (movePick) return { pieces: [{ area: movePick.from, faction: movePick.faction }] };
    if (deployPick) return null;
    if (leaderTurn) return directiveGlow && directiveGlow.length > 0 ? { areas: directiveGlow } : null;
    if (directive) {
      switch (directive.kind) {
        case 'move': {
          const to = directive.path[directive.path.length - 1];
          return { areas: [to], pieces: [{ area: directive.path[0], faction: 'harkonnen' }], arrows: [{ from: directive.path[0], to, faction: 'harkonnen' }] };
        }
        case 'attack_sietch':
          return { areas: [directive.sietch], pieces: [{ area: directive.attacker, faction: 'harkonnen' }], arrows: [{ from: directive.attacker, to: directive.sietch, faction: 'harkonnen' }] };
        case 'attack_legion':
          return { areas: [directive.defender], pieces: [{ area: directive.attacker, faction: 'harkonnen' }], arrows: [{ from: directive.attacker, to: directive.defender, faction: 'harkonnen' }] };
        case 'deploy':
          return { areas: directive.placements.map((p) => p.settlement) };
        case 'house_replace':
          return { areas: [directive.legion], pieces: [{ area: directive.legion, faction: 'harkonnen' }] };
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
            <span className="tp-kicker">Harkonnen turn</span>
      <div className="directive-card">
        <div className="dc-head">
          <Icon name="leadership" size={16} /> {actionHeadline(directive)}
        </div>
        <p className="dc-text">
          {directive.kind === 'attack_sietch' ? (
            <>Attack the sietch at <AreaRef id={directive.sietch} /> with the legion in <AreaRef id={directive.attacker} />{directive.useOrnithopter ? ' (troop-transport)' : ''}.</>
          ) : directive.kind === 'attack_legion' ? (
            <>Attack the Atreides legion in <AreaRef id={directive.defender} /> with the legion in <AreaRef id={directive.attacker} />.</>
          ) : directive.kind === 'move' ? (
            <>Move the legion from <AreaRef id={directive.path[0]} /> to <AreaRef id={directive.path[directive.path.length - 1]} />.</>
          ) : directive.kind === 'deploy' ? (
            <>Deploy{directive.placements.map((pl, i) => (
              <span key={i}>{i > 0 ? ';' : ''} in <AreaRef id={pl.settlement} /></span>
            ))} — {describeAction(directive)}</>
          ) : directive.kind === 'house_replace' ? (
            <>
              House: upgrade {directive.count} regular{directive.count === 1 ? '' : 's'} to elite in <AreaRef id={directive.legion} />.{' '}
              <span data-testid="upgrade-reserve">
                The app counts {s.harkonnenReserve.units.elite} Elite{s.harkonnenReserve.units.elite === 1 ? '' : 's'} in the Harkonnen reserve — if you have fewer figures, upgrade only as many as you have (then a legion on the table holds Elites the app doesn't show: tap its area to fix it).
              </span>
            </>
          ) : (
            describeAction(directive)
          )}
          {directive.kind === 'attack_sietch' && directive.useOrnithopter && <RuleInfo id="troop-transport" />}
          {(directive.kind === 'attack_sietch' || directive.kind === 'attack_legion') && <RuleInfo id="harkonnen-cease" label="attack rules" />}
          {directive.kind === 'move' && <RuleInfo id="target-sietch" label="why here" />}
          {directive.kind === 'none' && <RuleInfo id="target-sietch" />}
        </p>
        {directiveNote && (
          <p className="sheet-hint dc-note" data-testid="leader-note">
            {directiveNote} <RuleInfo id="leader-special" />
          </p>
        )}
        {directive.kind === 'mentat' && <MentatPlay game={game} onDone={() => { setDirective(null); setHkTurnOver(true); }} />}
        <div className="dc-actions">
          {directive.kind === 'attack_sietch' || directive.kind === 'attack_legion' ? (
            <button className="g-primary dc-battle" onClick={directiveToBattle}>⚔ To battle</button>
          ) : isAutoApplied(directive) ? (
            <button className="g-primary" onClick={confirmDirective}>Confirm &amp; apply</button>
          ) : directive.kind === 'none' || directive.kind === 'mentat' ? null : (
            <span className="dc-manual">Resolve this on the board, then record any changes.</span>
          )}
          <button className="as-btn" onClick={() => { setDirective(null); setHkTurnOver(true); }}>Dismiss</button>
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
            <span className="tp-kicker">Harkonnen turn</span>
      <div className="directive-card">
        <div className="dc-head">
          <Icon name="leader" size={16} /> {leaderTurn.leader}: special action
          <RuleInfo id="leader-special" />
        </div>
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
        strip: <button className="g-primary" onClick={() => setDeployPick(null)}>Cancel</button>,
        body: (
      <>
        <div className="g-text">
          <span className="g-now">Choose where to deploy</span>
          <span className="g-detail">
            Glowing areas can take the reserve units: live settlements or existing Harkonnen
            legions with stacking room.
            <RuleInfo id="move-rules" label="stacking" />
          </span>
        </div>
        <button className="g-primary" onClick={() => setDeployPick(null)}>
          Cancel
        </button>
      </>
        ),
      };
    }
    if (movePick) {
      return {
        key: 'move',
        tone: movePick.faction === 'atreides' ? 'atreides' : 'harkonnen',
        title: 'Choose a destination',
        strip: <button className="g-primary" onClick={() => setMovePick(null)}>Cancel</button>,
        body: (
      <>
        <div className="g-text">
          <span className="g-now">Choose a destination</span>
          <span className="g-detail">
            Glowing areas are the legal moves for the {movePick.faction === 'harkonnen' ? 'Harkonnen' : 'Atreides'} legion at{' '}
            <AreaRef id={movePick.from} /> (ground, transport or sandride, with stacking room).
            <RuleInfo id="move-rules" />
            {movePick.faction === 'harkonnen' && <RuleInfo id="troop-transport" label="transport" />}
          </span>
        </div>
        {(() => {
          const l = s.legions.find((x) => x.faction === movePick.faction && x.area === movePick.from);
          return l ? <MoveSplit legion={l} pick={movePick} onChange={setMovePick} /> : null;
        })()}
        <button className="g-primary" onClick={() => setMovePick(null)}>
          Cancel
        </button>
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
      <div className="g-text">
        <span className="g-now">{guide.now}</span>
        {guide.detail && (
          <span className="g-detail">
            {guide.detail}
            {turn === 'harkonnen' && <> <RuleInfo id="harkonnen-dice" /></>}
            {(turn === 'atreides' || turn === 'over') && <> <RuleInfo id="action-turns" /></>}
          </span>
        )}
      </div>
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
        compact: !rollOffer && !bgOffer && !pcReady,
        strip: takeAction(true),
        body: (
          <>
            {head}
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
                    onClick={() => commit(placeBeneGesserit(s), { headline: 'Bene Gesserit token placed', text: `An extra action die this round (${atreidesDicePool(s) + 1} dice)` })}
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
        compact: true,
        strip: diceFaces(true),
        body: (
          <>
            {head}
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
    return {
      key: `phase-${s.phase}-${turn ?? ''}`,
      tone: outcome.winner ? 'won' : 'neutral',
      title: guide.now,
      compact: !panelPhase && s.phase !== 'vehicle_placement' && s.phase !== 'end',
      strip: quiet ? undefined : guideButton(false),
      body: (
        <>
          {head}
          {s.phase === 'end' && !outcome.winner && (
            <div className="bg-offer" data-testid="prescience-reminder">
              <span className="g-detail">
                <b>End of the Round prescience cards</b> — claim any whose requirements are met now
                (max 2 claims a round, counting the action phase). Your Secret Objective is checked right
                after. Claimed cards and any you remove leave the game; the rest are shuffled back.{' '}
                {prescienceRow(s).length === 0 && <RuleInfo id="prescience-claims" />}
              </span>
              {prescienceRow(s).length > 0 ? (
                <PrescienceList game={game} discard compact />
              ) : (
                <PrescienceRowPicker game={game} title="Enter this round's prescience cards to check them." />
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

  const phaseIndex = PHASE_ORDER.indexOf(s.phase);

  return (
    <StageFocusContext.Provider value={focusStage}>
    <div className="ui2">
      {atmosphere && <div className="dunes" aria-hidden />}

      <header className="ribbon" onClick={() => setSheet('turn')}>
        <span className="rb-round">R{s.round}</span>
        <span className="rb-phases">
          {PHASE_ORDER.map((p, i) => (
            <span key={p} className={`rb-phase${i === phaseIndex ? ' on' : i < phaseIndex ? ' done' : ''}`}>
              {PHASE_SHORT[p]}
            </span>
          ))}
          <span className="rb-step" aria-hidden>{phaseIndex + 1}/{PHASE_ORDER.length}</span>
        </span>
        <span className="rb-tracks">
          <span
            title="Supremacy — the Harkonnen win at 10"
            aria-label={`Supremacy ${s.tracks.supremacy} of ${SUPREMACY_WIN}`}
          >
            <Icon name="supremacy" size={15} /> <span className="rb-lbl">Supremacy</span> {s.tracks.supremacy}/{SUPREMACY_WIN}
          </span>
          <span
            title={PRESCIENCE_MARKERS.map((m, i) => `${m.label}: ${s.tracks.prescience[i]}`).join(' · ')}
            aria-label={`Prescience — ${PRESCIENCE_MARKERS.map((m, i) => `${m.label} ${s.tracks.prescience[i]}`).join(', ')}`}
          >
            <Icon name="prescience" size={15} /> <span className="rb-lbl">Prescience</span> {s.tracks.prescience.join('·')}
          </span>
        </span>
        {fullscreen.available && (
          <button
            type="button"
            className="rb-fs"
            data-testid="fullscreen-toggle"
            onClick={(e) => { e.stopPropagation(); void flipFullscreen(); }}
            aria-label={fullscreen.on ? 'Exit full screen' : 'Full screen'}
            title={fullscreen.on ? 'Exit full screen' : 'Full screen (hides the status bar)'}
          >
            <Icon name={fullscreen.on ? 'fullscreenExit' : 'fullscreen'} size={16} />
          </button>
        )}
      </header>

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
            onOpenSheet={openSheetFromMenu}
            canUndo={canUndo}
            onUndo={undo}
            onSave={() => void saveGame()}
            onExport={exportGame}
          />
        }
      >
        {task.body}
      </TaskPanel>
      </div>

      <nav className="dock">
        <DockBtn icon="leadership" label="Harkonnen" tone="hk" on={sheet === 'turn'} onClick={() => setSheet(sheet === 'turn' ? null : 'turn')} />
        <DockBtn icon="prescience" label="Atreides" tone="at" on={sheet === 'you'} onClick={() => setSheet(sheet === 'you' ? null : 'you')} />
        <DockBtn icon="log" label="Log" on={sheet === 'log'} onClick={() => setSheet(sheet === 'log' ? null : 'log')} />
        <DockBtn icon="settings" label="More" on={sheet === 'more'} onClick={() => setSheet(sheet === 'more' ? null : 'more')} />
      </nav>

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
            {sheet === 'log' && (
              <>
                <h2><Icon name="log" size={18} /> Log</h2>
                <button className="as-btn" disabled={!canUndo} onClick={undo}>
                  <Icon name="undo" size={15} /> Undo last
                </button>
                {game.log.length === 0 ? (
                  <p className="sheet-hint">Nothing applied yet.</p>
                ) : (
                  <ol className="chron">
                    {[...game.log].reverse().map((e) => (
                      <li key={e.id}>
                        <span className="chron-round">R{e.round}</span>
                        <div>
                          <strong>{e.headline}</strong>
                          {e.text && <div className="chron-text">{e.text}</div>}
                          {e.note && <div className="chron-note">{e.note}</div>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
            {sheet === 'more' && (
              <>
                <h2><Icon name="settings" size={18} /> More</h2>
                <div className="more-rows">
                  <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                    <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={16} /> {theme === 'dark' ? 'Day theme' : 'Night on Arrakis'}
                  </button>
                  <div className="more-brain">
                    <span className="more-brain-lbl" id="text-size-lbl"><Icon name="log" size={16} /> Text size</span>
                    <div className="seg" role="radiogroup" aria-labelledby="text-size-lbl" data-testid="text-size">
                      {TEXT_SIZES.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          role="radio"
                          aria-checked={textSize === t.id}
                          className={textSize === t.id ? 'on' : ''}
                          style={{ fontSize: `${t.scale}em` }}
                          onClick={() => setTextSize(t.id)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button onClick={() => { setSoundEnabled(!sound); setSound(!sound); }}>
                    <Icon name="sound" size={16} /> Sound {sound ? 'on' : 'off'}
                  </button>
                  {fullscreen.available && (
                    <button onClick={() => void flipFullscreen()}>
                      <Icon name={fullscreen.on ? 'fullscreenExit' : 'fullscreen'} size={16} /> Full screen {fullscreen.on ? 'on' : 'off'}
                    </button>
                  )}
                  {wakeLockAvailable() && (
                    <button
                      data-testid="keep-awake"
                      aria-pressed={keepAwake}
                      onClick={() => {
                        saveKeepAwake(!keepAwake);
                        setKeepAwake(!keepAwake);
                        setToast(keepAwake ? 'The screen can sleep again' : 'The screen stays awake while the app is open');
                      }}
                    >
                      <Icon name="sun" size={16} /> Keep screen awake {keepAwake ? (awakeHeld ? 'on' : 'on (tap anywhere to apply)') : 'off'}
                    </button>
                  )}
                  <button onClick={() => setAtmosphere(!atmosphere)}>
                    <Icon name="wormsign" size={16} /> Atmosphere {atmosphere ? 'on' : 'off'}
                  </button>
                  <label className="more-brain">
                    <span className="more-brain-lbl"><Icon name="mentat" size={16} /> Harkonnen AI</span>
                    <select
                      className="ts-select"
                      value={brain}
                      onChange={(e) => {
                        setBrain(e.target.value as BrainId);
                        setToast(`Harkonnen AI: ${BRAIN_LABELS[e.target.value as BrainId]}`);
                      }}
                    >
                      {(Object.keys(BRAIN_LABELS) as BrainId[]).map((id) => (
                        <option key={id} value={id}>{BRAIN_LABELS[id]}</option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() => {
                      setAdvisorOn(!advisorOn);
                      setToast(advisorOn ? 'Advisor off' : 'Advisor on — it suggests a move during the action phase');
                    }}
                  >
                    <Icon name="prescience" size={16} /> Advisor (suggest my move) {advisorOn ? 'on' : 'off'}
                  </button>
                  <button
                    onClick={async () => {
                      const ok = await ask({
                        title: 'Set up a new game?',
                        body: 'This replaces the current game. Save it first under Named saves if you want to come back to it.',
                        ok: 'Set up a new game',
                        danger: true,
                      });
                      if (ok) { clearOverlays(); startNew(); }
                    }}
                  >
                    <Icon name="objective" size={16} /> New game
                  </button>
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
                  <button
                    onClick={exportGame}
                  >
                    <Icon name="download" size={16} /> Export game
                  </button>
                  <label className="more-import">
                    <Icon name="upload" size={16} /> Import game
                    <input
                      type="file"
                      accept="application/json,.json"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const text = await f.text();
                        const next = importState(text);
                        if (next) {
                          game.loadGame(next, importLog(text));
                          clearOverlays();
                        } else setToast('Not a valid saved game file');
                      }}
                    />
                  </label>
                </div>
                <h3 className="ys-h"><Icon name="log" size={15} /> Named saves</h3>
                <div className="more-rows">
                  <button
                    onClick={async () => {
                      if (await saveGame()) setSheet(null);
                    }}
                  >
                    <Icon name="save" size={16} /> Save current game
                  </button>
                  {listSaves().map((sv) => (
                    <div key={sv.name} className="more-save">
                      <span>{sv.name}</span>
                      <button
                        className="as-btn"
                        onClick={() => {
                          const st = loadNamedGame(sv.name);
                          if (st) {
                            game.loadGame(st);
                            clearOverlays();
                          }
                        }}
                      >
                        Load
                      </button>
                      <button
                        className="as-btn ys-danger"
                        onClick={async () => {
                          if (await ask({ title: `Delete "${sv.name}"?`, body: 'This saved game is removed from this device.', ok: 'Delete', danger: true })) {
                            deleteNamedGame(sv.name);
                            setToast('Deleted');
                            setSheet(null);
                          }
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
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
          onClose={(revealAt) => {
            if (battlePair.faction === 'harkonnen') setHkTurnOver(true);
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
            <p className="opening-sub">Mahdi solo companion</p>
            <p>
              You play the Atreides on your physical board. This app runs the Harkonnen and always shows
              the one next thing to do.
            </p>
            <div className="opening-choices">
              <button
                type="button"
                className="g-primary"
                onClick={() => {
                  dismissWelcome();
                  clearOverlays();
                  startNew();
                }}
              >
                Set up a new game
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
          onNewGame={() => {
            setSceneDismissed(false);
            clearOverlays();
            startNew();
          }}
          onDismiss={() => setSceneDismissed(true)}
        />
      )}

      {!outcome.winner && (s.trackAlerts?.length ?? 0) > 0 && (() => {
        // One milestone at a time so the card never buries the dice bar.
        const a = s.trackAlerts![0];
        const more = s.trackAlerts!.length - 1;
        return (
          <div className="track-alerts" role="alert" data-testid="track-alerts">
            <div key={a.id} className={`track-alert ${a.track}`}>
              <div className="ta-head">
                <Icon name={a.track === 'supremacy' ? 'supremacy' : 'prescience'} size={16} />
                <b>{a.title}</b>
                <RuleInfo id="track-triggers" />
              </div>
              <p>{a.text}</p>
              <button type="button" className="g-primary" onClick={() => game.dismissAlert(a.id)}>
                {more > 0 ? `Done (${more} more)` : 'Done'}
              </button>
            </div>
          </div>
        );
      })()}

      {toast && <div className="toast2" role="status">✓ {toast}</div>}
    </div>
    </StageFocusContext.Provider>
  );
}

function DockBtn({ icon, label, on, onClick, tone }: { icon: IconName; label: string; on: boolean; onClick: () => void; tone?: 'hk' | 'at' }) {
  return (
    <button className={`dock-btn${on ? ' on' : ''}${tone ? ` ${tone}` : ''}`} onClick={onClick}>
      <Icon name={icon} size={22} />
      <span>{label}</span>
    </button>
  );
}
