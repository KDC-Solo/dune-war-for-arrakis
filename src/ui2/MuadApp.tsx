// Muad'Dib: you play the Harkonnen, the app plays the Atreides (engine/muaddib/live.ts). Same shell
// as the Mahdi mode: the board, one task panel with the next thing to do, and the sheets.

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { AIR_ZONES } from '../engine/board';
import { ATREIDES_FACES, FACE_NAME, rollCount } from '../engine/atreidesDice';
import { atreidesBgHeld } from '../engine/beneGesserit';
import { ATREIDES_PLANNING_CARDS } from '../engine/atreidesCards';
import { airZoneLabel, areaLabel, isDesertArea } from '../engine/describeArea';
import { IMPERIUM_BANS } from '../engine/imperiumBans';
import {
  answer, attackYours, beginActions, beginRound, endYourTurn, finishJob, moveYours, newMuadGame, runJob, scout, scoutable,
  secretObjective, spendSpice, spiceCost, spiceIncome, supremacyNews, winner, yourDiceAvailable, yourMoves, yourTargets, type SpicePlan, type Stage,
} from '../engine/muaddib/live';
import { prescienceCard, prescienceClaimed, prescienceRow } from '../engine/prescienceCards';
import { tankSlots } from '../engine/regenTank';
import { emptyGarrisonReveal, garrisonRevealed, revealStartingGarrisons, unrevealedGarrisons, type GarrisonReveal } from '../engine/revealTokens';
import { SUPREMACY_WIN } from '../engine/round';
import { availability, BOTTOM_ROW, TOP_ROW } from '../engine/spiceMustFlow';
import type { ActionResult, GameState, VehicleType } from '../engine/state';
import { PRESCIENCE_MARKERS } from '../engine/victory';
import { BoardMap, type BoardMarks } from '../ui/BoardMap';
import { AreaSheet, type MovePick } from './AreaSheet';
import { GarrisonEntry } from './GarrisonEntry';
import { Icon } from './icons';
import { Marked, POWERS, POWER_NAME, PowerName, PrescienceName } from './Markers';
import { MoveSplit } from './MoveSplit';
import { Stepper } from './Losses';
import { inBattle, Question } from './MuadQuestions';
import { BattleFrame, LegionCol } from './BattleScreen';
import { Dock, LogSheet, NewGameRows, Ribbon, SetupDots, StepTitle, TrackAlerts, type Tab } from './Shell';
import { plural, SideMenu, type MenuKey, type MenuSide } from './SideMenu';
import { VictoryScene } from './VictoryScene';
import { play } from '../ui/sound';
import { ObjectiveInputs, completeObjective, useObjectiveDraft } from './ObjectiveInputs';
import { AreaRef, StageFocusContext } from './refs';
import { RefresherLayer, RefresherRows, StepReminder } from './Refresher';
import { RuleInfo } from './RuleInfo';
import type { Topic } from '../engine/howToPlay';
import { DisplayRows, FileRows, NamedSaves, useDisplay, useSaves } from './Settings';
import { Sheet } from './Sheet';
import { TaskPanel, type PanelTone } from './TaskPanel';
import type { Game } from './useGame';

type SheetId = 'bot' | 'you' | 'log' | 'more';
const TABS: Tab<SheetId>[] = [
  { id: 'bot', icon: 'prescience', label: 'Atreides', tone: 'at' },
  { id: 'you', icon: 'leadership', label: 'Harkonnen', tone: 'hk' },
  { id: 'log', icon: 'log', label: 'Log' },
  { id: 'more', icon: 'settings', label: 'More' },
];
/** The ribbon's round track. */
const PHASE_OF: Record<Stage, GameState['phase']> = {
  setup: 'start', round: 'vehicle_placement', bot: 'action_resolution', you: 'action_resolution', hazards: 'desert_hazards', spice: 'spice_harvesting', end: 'end', over: 'end',
};
const STEP_NAME: Record<string, string> = {
  '1 exposed': 'It goes for an exposed settlement', '2 prescience': 'It goes for a Prescience card', '3 defend': 'It saves a sietch',
  '4 worm': 'It strikes with a sandworm', '5 raid': 'It raids', '6 press': 'It presses the attack', '7 route': 'It opens a route through the desert', '8 build': 'It builds up',
};
const DIE_USE: Record<ActionResult, string> = {
  leadership: 'Move 2 legions with a Leader, or a surprise attack',
  strategy: 'Move 2 legions, or attack with 1',
  deployment: 'Deploy 3 Regulars and 1 Leader at your settlements',
  mentat: 'Draw 2 Planning cards',
  house: 'Replace 2 Regulars with Elites, or place 2 vehicles',
};
// The app's card data holds the Mahdi solo version of Truthtrance (p42); here its own text applies.
const TRUTHTRANCE = 'Choose 1 unused opponent Action die. On the next turn, the Harkonnen player must use that die. Then, draw 2 Planning cards or play 1 Planning card.';
const cardOf = (id: string) => { const c = ATREIDES_PLANNING_CARDS.find((x) => x.id === id); return c && id === 'truthtrance' ? { ...c, text: TRUTHTRANCE } : c; };
const withBot = (s: GameState, p: Partial<NonNullable<GameState['muad']>['bot']>): GameState => ({ ...s, muad: { ...s.muad!, bot: { ...s.muad!.bot, ...p } } });


/** Counts per die result. */
function DiceEntry({ who, value, max, total, onChange }: { who: string; value: ActionResult[]; max: number; total: number; onChange: (v: ActionResult[]) => void }) {
  const n = (f: ActionResult) => value.filter((x) => x === f).length;
  const set = (f: ActionResult, k: number) => onChange([...value.filter((x) => x !== f), ...Array<ActionResult>(k).fill(f)]);
  return (
    <div className="roll-faces">
      {ATREIDES_FACES.map((f) => (
        <div key={f} className="roll-face">
          <span className="roll-name"><Icon name={f} size={16} /> {FACE_NAME[f]}</span>
          <Stepper label={`${who} ${FACE_NAME[f]}`} value={n(f)} max={Math.min(max, n(f) + total - value.length)} onChange={(k) => set(f, k)} />
        </div>
      ))}
    </div>
  );
}

// --- Set-up ------------------------------------------------------------------------------------

function MuadSetup({ game }: { game: Game }) {
  const { s, commit } = game;
  const [areas] = useState(() => unrevealedGarrisons(s));
  const [reveals, setReveals] = useState<Record<string, GarrisonReveal>>({});
  const [draft, setDraft] = useObjectiveDraft(s.atreidesObjective);
  const garrisons = unrevealedGarrisons(s).length === 0;
  const [step, setStep] = useState(garrisons ? (s.atreidesObjective ? 3 : 2) : 0);
  const objective = completeObjective(draft);
  const missing = areas.filter((a) => !garrisonRevealed(reveals[a] ?? emptyGarrisonReveal())).length;
  const titles = ['Lay out the board', 'Your starting units', "The bot's Secret Objective", 'Round 1'];
  const back = step > 0 && <button type="button" className="as-btn" onClick={() => setStep(step - 1)}>← Back</button>;
  return (
    <div className="setup-flow" data-testid="muad-setup">
      <StepTitle kicker={`New game · step ${step + 1} of 4`}>{titles[step]} <RuleInfo id="muad-mode" /></StepTitle>
      <SetupDots titles={titles} step={step} reach={!garrisons ? 1 : s.atreidesObjective ? 3 : 2} onStep={setStep} />
      <div className="sf-body">
        {step === 0 && (
          <>
            <p>You play the <b>Harkonnen</b>. The app plays the <b>Atreides</b>. Set up a normal two-player game (rulebook p14–15).</p>
            <p>Place the sietch, Station and Atreides Starting Deployment tokens facedown at random, without looking, with a Naib at each sietch.</p>
            <p>Keep your own Planning cards and dice. The app deals the bot's Planning, Prescience and Tactical cards, so its decks can stay in the box. Keep its figures, tokens, 4 Action dice and Secret Objective cards nearby.</p>
          </>
        )}
        {step === 1 && (garrisons ? <p>Your starting units are entered. ✓</p> : (
          <>
            <p>Put 1 token of each Harkonnen Starting Deployment set in each settlement. Flip them, replace them with their figures and enter those here. <RuleInfo id="muad-setup" /></p>
            <GarrisonEntry areas={areas} reveals={reveals} setReveal={(a, r) => setReveals((p) => ({ ...p, [a]: r }))} renderArea={(id) => <AreaRef id={id} />} />
          </>
        ))}
        {step === 2 && (
          <>
            <p>Draw 1 Secret Objective for the bot, faceup, and enter its 3 scores. The bot wins at a round end when every marker has reached its score.</p>
            <ObjectiveInputs value={draft} onChange={setDraft} />
            <p className="sheet-hint">Or let the app draw one and keep it hidden from you. It uses 3, 5 and 10 in a random order, as on the cards seen so far.</p>
            <button type="button" className="as-btn" data-testid="muad-secret" onClick={() => { commit(secretObjective(s), { headline: 'The bot has a hidden Secret Objective' }); setStep(3); }}>Draw it and keep it hidden</button>
          </>
        )}
        {step === 3 && <p>The app now draws the bot's cards. Then you place your vehicles and both sides roll. The bot takes the first turn.</p>}
      </div>
      {step === 1 && missing > 0 && !garrisons && <span className="sheet-hint sf-blocked">Enter {missing} more settlement{missing === 1 ? '' : 's'} to continue.</span>}
      {step === 2 && !objective && <span className="sheet-hint sf-blocked">Enter all 3 target scores, or let the app draw them.</span>}
      <div className="dc-actions">
        {back}
        {step === 3 ? (
          <button type="button" className="g-primary" disabled={!garrisons || !s.atreidesObjective} onClick={() => commit(beginRound(s, 1), { headline: 'Round 1 begun' })}>Start Round 1</button>
        ) : (
          <button
            type="button"
            className="g-primary"
            disabled={(step === 1 && !garrisons && missing > 0) || (step === 2 && !objective)}
            onClick={() => {
              if (step === 1 && !garrisons) commit(revealStartingGarrisons(s, reveals), { headline: 'Harkonnen starting units' });
              if (step === 2 && objective) commit({ ...s, atreidesObjective: objective, muad: { ...s.muad!, secret: false } }, { headline: "The bot's Secret Objective", text: objective.join(' / ') });
              setStep(step + 1);
            }}
          >Next →</button>
        )}
      </div>
    </div>
  );
}

// --- Start of the round --------------------------------------------------------------------------

function RoundStart({ game, step, setStep }: { game: Game; step: number; setStep: (n: number) => void }) {
  const { s, commit, edit } = game;
  const { bot } = s.muad!;
  const have = yourDiceAvailable(s);
  const [botDice, setBotDice] = useState<ActionResult[]>([]);
  const [yours, setYours] = useState<ActionResult[]>([]);
  const may = availability(s.spice.markers);
  const count = (t: VehicleType) => s.vehicles.filter((v) => v.type === t).length;
  const inZone = (z: string) => s.vehicles.find((v) => v.type !== 'harvester' && v.location === z)?.type ?? '';
  const setZone = (z: string, t: string) =>
    edit({ ...s, vehicles: [...s.vehicles.filter((v) => v.type === 'harvester' || v.location !== z), ...(t ? [{ type: t as VehicleType, location: z }] : [])] }, 'Placed vehicles');
  if (step === 0)
    return (
      <>
        <StepTitle kicker={`Round ${s.round}`}>Draw cards</StepTitle>
        <StepReminder topic="m-draw" />
        <div className="sf-body">
          <p><b>You:</b> draw 1 House Harkonnen and 1 Corrino Ally card.</p>
          <p><b>The bot</b> has its cards. It holds {bot.hand.length} Planning card{bot.hand.length === 1 ? '' : 's'} (faceup, under "Atreides") and these Prescience cards:</p>
          <ul className="pp-list">{prescienceRow(s).map((id) => <li key={id}><b>{prescienceCard(id)!.title}.</b> {prescienceCard(id)!.text}</li>)}</ul>
          <p>{bot.pressing ? <><b>It is Pressing this round:</b> its objective is far off and you are close to 10 Supremacy, so it goes for your settlements.</> : 'It is not Pressing this round.'}</p>
        </div>
        <div className="dc-actions"><button type="button" className="g-primary" onClick={() => setStep(1)}>Place vehicles →</button></div>
      </>
    );
  if (step === 1)
    return (
      <>
        <StepTitle kicker={`Round ${s.round}`}>Place your vehicles</StepTitle>
        <StepReminder topic="m-vehicles" />
        <p className="mq-text"><b>Harvesters {count('harvester')} of {may.harvesters}:</b> tap Desert areas on the map to add or remove one. <RuleInfo id="muad-harvester" /></p>
        <p className="mq-text"><b>Ornithopters {count('ornithopter')} of {may.ornithopters}, carryalls {count('carryall')} of {may.carryalls}:</b> <RuleInfo id="muad-air" /></p>
        <div className="mq-zones">
          {AIR_ZONES.map((z) => (
            <label key={z.id}>
              <span>{airZoneLabel(z.id).replace(/^Air zone /, '')}</span>
              <select className="ts-select" value={inZone(z.id)} onChange={(e) => setZone(z.id, e.target.value)}>
                <option value="">Empty</option>
                <option value="ornithopter" disabled={count('ornithopter') >= may.ornithopters && inZone(z.id) !== 'ornithopter'}>Ornithopter</option>
                <option value="carryall" disabled={count('carryall') >= may.carryalls && inZone(z.id) !== 'carryall'}>Carryall</option>
              </select>
            </label>
          ))}
        </div>
        <div className="dc-actions steps">
          <button type="button" className="as-btn" onClick={() => setStep(0)}>← Back</button>
          <button type="button" className="g-primary" onClick={() => setStep(2)}>Roll the dice →</button>
        </div>
      </>
    );
  return (
    <>
      <StepTitle kicker={`Round ${s.round}`}>Roll the Action dice</StepTitle>
      <p className="mq-text"><b>The bot's 4 dice,</b> as rolled: <RuleInfo id="muad-dice" /></p>
      <DiceEntry who="Bot" value={botDice} max={4} total={4} onChange={setBotDice} />
      <p className="mq-text"><b>Your {have} dice,</b> after changing any above 3 of one result. Add 1 for a Bene Gesserit token you place.</p>
      <DiceEntry who="Your" value={yours} max={3} total={have + 1} onChange={setYours} />
      {(botDice.length !== 4 || yours.length < have) && <span className="sheet-hint sf-blocked">Entered: bot {botDice.length} of 4, you {yours.length} of {have}.</span>}
      <div className="dc-actions steps">
        <button type="button" className="as-btn" onClick={() => setStep(1)}>← Back</button>
        <button
          type="button"
          className="g-primary"
          disabled={botDice.length !== 4 || yours.length < have}
          onClick={() => {
            const next = beginActions(s, botDice, yours);
            commit(next, { headline: 'Dice rolled', text: `Bot: ${ATREIDES_FACES.filter((f) => rollCount(next.atreidesRoll, f) > 0).map((f) => `${rollCount(next.atreidesRoll, f)} ${FACE_NAME[f]}`).join(', ')}` });
          }}
        >Start the actions →</button>
      </div>
    </>
  );
}

// --- Spice ---------------------------------------------------------------------------------------

function MuadSpice({ game }: { game: Game }) {
  const { s, commit } = game;
  const [plan, setPlan] = useState<SpicePlan>({ markers: { choam: 'fall', spacing_guild: 'fall', landsraad: 'fall' }, supremacy: false });
  const have = spiceIncome(s);
  const cost = spiceCost(plan);
  const left = have - cost;
  return (
    <div className="mq-step" data-testid="muad-spice">
      <StepTitle kicker={`Round ${s.round}`}>Spend your spice</StepTitle>
      <StepReminder topic="m-spice" />
      <p className="mq-text">You have <b>{have} spice</b>{s.spice.spiceReserve > 0 && ' (1 from the reserve)'}. Left: <b>{left}</b>{left > 0 && ', of which you keep 1'}. <RuleInfo id="muad-spice" /></p>
      {POWERS.map((p) => (
        <div key={p.id} className="mq-power">
          <span><b><PowerName power={p.id} /></b> <span className="sheet-hint">row {s.spice.markers[p.id]} of {BOTTOM_ROW}</span></span>
          <div className="seg mq-seg" role="radiogroup" aria-label={p.label}>
            {([['fall', 'Drop'], ['keep', 'Keep 2'], ['raise', 'Raise 3']] as const).map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={plan.markers[p.id] === k} className={plan.markers[p.id] === k ? 'on' : ''}
                disabled={k === 'raise' && s.spice.markers[p.id] === TOP_ROW}
                onClick={() => setPlan({ ...plan, markers: { ...plan.markers, [p.id]: k } })}>{label}</button>
            ))}
          </div>
        </div>
      ))}
      <label className="bs-surprise">
        <input type="checkbox" checked={plan.supremacy} disabled={s.tracks.supremacy > 5} onChange={() => setPlan({ ...plan, supremacy: !plan.supremacy })} />
        Buy 1 Supremacy for 3 spice{s.tracks.supremacy > 5 && ' (only up to step 5)'}
      </label>
      <span className="sheet-hint">Then remove your harvesters from the board.</span>
      <div className="dc-actions">
        {left < 0 && <span className="sheet-hint sf-blocked">That costs {-left} too much.</span>}
        <button type="button" className="g-primary" disabled={left < 0}
          onClick={() => { const next = spendSpice(s, plan); commit(next, { headline: 'Spice spent', text: next.spice.activeBans.length ? `Bans: ${next.spice.activeBans.map((b) => POWER_NAME[b]).join(', ')}` : 'No Bans' }); }}>
          Spend it →
        </button>
      </div>
    </div>
  );
}

// --- The app -------------------------------------------------------------------------------------

export function MuadApp({ game }: { game: Game }) {
  const { s, commit, undo, canUndo, toast, setToast } = game;
  const m = s.muad!;
  const { bot } = m;
  const display = useDisplay(setToast);
  const { exportGame, saveGame } = useSaves(game);
  const [menuOpen, setMenuOpen] = useState<MenuKey | null>(null);
  const [sceneDismissed, setSceneDismissed] = useState(false);
  /** The battle screen is put aside to look at the map; the next question brings it back. */
  const [mapFirst, setMapFirst] = useState(false);
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [areaOpen, setAreaOpen] = useState<string | null>(null);
  const [movePick, setMovePick] = useState<MovePick | null>(null);
  const [attack, setAttack] = useState<{ from: string; to: string } | null>(null);
  const [roundStep, setRoundStep] = useState(0);
  const [focus, setFocus] = useState<{ id: string; nonce: number } | null>(null);
  const focusStage = useCallback((id: string) => { setSheet(null); setAreaOpen(null); setFocus({ id, nonce: Date.now() }); }, []);

  // The current job, as far as the answers go; and how much of it was already told before the last answer.
  const run = useMemo(() => (m.job ? runJob(s) : null), [s, m.job]);
  const told = useMemo(() => (m.job && m.answers.length > 0 ? runJob({ ...s, muad: { ...m, answers: m.answers.slice(0, -1) } }).lines.length : 0), [s, m]);
  const board = run?.s ?? s;
  const q = run?.question ?? null;
  // Once a job has answers, changing the board would no longer match them.
  const locked = !!m.job && m.answers.length > 0;
  useEffect(() => { setMovePick(null); setAttack(null); setRoundStep(0); }, [m.stage, s.round]);
  useEffect(() => { setAreaOpen(null); setSheet(null); }, [m.stage]);
  useEffect(() => setMapFirst(false), [m.job, m.answers.length]);
  const won = winner(s);
  useEffect(() => { if (won) play('win'); else setSceneDismissed(false); }, [won]);

  const reset = () => { setSheet(null); setAreaOpen(null); setMovePick(null); setAttack(null); setRoundStep(0); };
  const newMuad = () => { reset(); setSceneDismissed(false); game.loadGame(newMuadGame(Math.floor(Math.random() * 2147483646) + 1)); };
  const wonBy = won === 'harkonnen'
    ? `The supremacy marker reached ${SUPREMACY_WIN}.`
    : `Every prescience marker reached the bot's Secret Objective (${(s.atreidesObjective ?? []).join(' / ')}).`;
  const reply = (a: unknown) => commit(answer(s, a), { headline: 'Answered the bot', quiet: true });
  const finish = () => {
    if (!run) return;
    const what = { turn: 'The bot\'s turn', battle: 'Your attack', wormsign: 'Wormsign', scout: 'Scouting', hazards: 'Desert hazards', end: `Round ${s.round} over` }[m.job!.kind];
    commit(finishJob(s), { headline: what, text: run.lines.map((l) => l.text).join(' ') });
  };

  const moveDests = useMemo(() => {
    const l = movePick && s.legions.find((x) => x.faction === 'harkonnen' && x.area === movePick.from);
    return l ? yourMoves(s, l) : null;
  }, [movePick, s]);
  const harvesterSpots = m.stage === 'round' && roundStep === 1;
  const mayHarvest = (id: string) => isDesertArea(id, s) && !s.legions.some((l) => l.faction === 'atreides' && l.area === id) && !s.sietches.some((x) => x.area === id && !x.destroyed) && !s.sandworms.some((w) => w.area === id);

  const onSelect = (id: string) => {
    if (q?.kind === 'retreat') { if (q.options.includes(id)) reply(id); return; }
    if (harvesterSpots) {
      const has = s.vehicles.some((v) => v.type === 'harvester' && v.location === id);
      if (!has && s.vehicles.filter((v) => v.type === 'harvester').length >= availability(s.spice.markers).harvesters) return setToast('All your harvesters are placed. Tap one to take it back.');
      game.edit({ ...s, vehicles: has ? s.vehicles.filter((v) => !(v.type === 'harvester' && v.location === id)) : [...s.vehicles, { type: 'harvester', location: id }] }, 'Placed vehicles');
      return;
    }
    if (movePick && moveDests) {
      if (!moveDests.has(id)) return;
      commit(moveYours(s, movePick.from, id, movePick.move), { headline: 'You moved a legion', text: `${areaLabel(movePick.from)} → ${areaLabel(id)}` });
      setMovePick(null);
      return;
    }
    if (locked) return setToast('Finish this step first, then edit the board');
    setAreaOpen(id);
  };

  const lines = (from = 0, tappable = true) => run && run.lines.length > 0 && (
    <ol className="mq-lines" data-testid="muad-lines">
      {run.lines.map((l, i) => (
        <li key={i} className={i < from ? 'old' : ''}>
          {tappable && l.areas.length > 0 ? <button type="button" onClick={() => focusStage(l.areas[l.areas.length - 1])}><Marked>{l.text}</Marked></button> : <Marked>{l.text}</Marked>}
        </li>
      ))}
    </ol>
  );
  const undoAnswer = m.answers.length > 0 && canUndo && <button type="button" className="as-btn" onClick={undo}><Icon name="undo" size={15} /> Change last answer</button>;
  const fighting = inBattle(q);
  const fightArea = m.job?.kind === 'battle' ? m.job.to : q?.kind === 'losses' ? q.legion.area : q?.kind === 'yesno' ? q.area : undefined;
  const jobPanel = (kicker: string, title: string, empty: string, done: string, topic?: Topic) => (
    <>
      <StepTitle kicker={kicker}>{title}</StepTitle>
      {topic && <StepReminder topic={topic} />}
      {lines(told) || (!q && <p className="mq-text">{empty}</p>)}
      {fighting && <p className="mq-text">The battle waits for you.</p>}
      {q && !fighting && <div className="mq-ask" key={m.answers.length} data-testid="muad-question"><Question q={q} s={board} onAnswer={reply} /></div>}
      <div className="dc-actions">
        {undoAnswer}
        {fighting && <button type="button" className="g-primary" onClick={() => setMapFirst(false)}>Back to the battle →</button>}
        {!q && <button type="button" className="g-primary" data-testid="muad-done" onClick={finish}>{done}</button>}
      </div>
    </>
  );

  const cancel = (onClick: () => void) => <button type="button" className="as-btn" onClick={onClick}>Cancel</button>;
  const task: { key: string; tone: PanelTone; title: string; strip?: ReactNode; body: ReactNode } = (() => {
    const k = `${m.stage}-${s.round}-${m.job?.kind ?? ''}-${bot.hkPool.length}`;
    if (won)
      return { key: k, tone: 'won', title: 'Game over', body: (
        <>
          <StepTitle kicker={`Round ${s.round}`} detail={wonBy}>{won === 'harkonnen' ? 'The Baron rules Arrakis.' : 'The Sleeper has awakened.'}</StepTitle>
          <div className="dc-actions">
            {canUndo && <button type="button" className="as-btn" onClick={undo}><Icon name="undo" size={15} /> Undo last</button>}
            <button type="button" className="g-primary" onClick={newMuad}>Begin a new campaign</button>
          </div>
        </>
      ) };
    if (m.stage === 'setup') return { key: k, tone: 'neutral', title: 'New game setup', body: <MuadSetup game={game} /> };
    if (m.stage === 'round') return { key: `${k}-${roundStep}`, tone: 'neutral', title: `Round ${s.round}`, body: <RoundStart game={game} step={roundStep} setStep={setRoundStep} /> };
    if (m.stage === 'bot')
      return { key: k, tone: 'atreides', title: 'Atreides turn', body: jobPanel('Atreides turn', STEP_NAME[run?.step ?? ''] ?? 'It checks its Prescience cards', 'The bot finds nothing to do.', bot.hkPool.length > 0 ? 'Done, my turn →' : 'Desert hazards →', 'm-bot') };
    if (m.stage === 'hazards')
      return { key: k, tone: 'neutral', title: 'Desert hazards', body: jobPanel(`Round ${s.round}`, 'Desert hazards', 'No wormsign and no storm hits you.', 'Harvest spice →', 'm-hazards') };
    if (m.stage === 'end')
      return { key: k, tone: 'neutral', title: 'End of the round', body: (
        <>
          {jobPanel(`Round ${s.round}`, 'End of the round', 'The bot claims no Prescience card.', 'Next round →', 'm-end')}
          <span className="sheet-hint">You: discard down to 6 Planning cards, flip your spent Leader cards back, and take your ornithopters and carryalls off the board. The app cleans up for the bot.</span>
        </>
      ) };
    if (m.stage === 'spice') return { key: k, tone: 'neutral', title: 'Spend your spice', body: <MuadSpice game={game} /> };
    if (m.job) return { key: k, tone: 'harkonnen', title: 'Your turn', body: jobPanel('Your turn', { battle: 'Battle', wormsign: 'You entered a wormsign', scout: 'Scouting' }[m.job.kind as 'battle' | 'wormsign' | 'scout'], 'Nothing changes.', 'Back to my turn →') };
    if (movePick) {
      const l = s.legions.find((x) => x.faction === 'harkonnen' && x.area === movePick.from);
      return { key: `${k}-move`, tone: 'harkonnen', title: 'Choose a destination', strip: cancel(() => setMovePick(null)), body: (
        <>
          <StepTitle kicker="Your turn" detail={<>Tap a glowing area: a legal move for the Harkonnen legion at <AreaRef id={movePick.from} />. <RuleInfo id="muad-moves" /></>}>Choose a destination</StepTitle>
          {l && <MoveSplit legion={l} pick={movePick} onChange={setMovePick} />}
          <div className="dc-actions">{cancel(() => setMovePick(null))}</div>
        </>
      ) };
    }
    if (attack) {
      const leader = (s.legions.find((x) => x.faction === 'harkonnen' && x.area === attack.from)?.leaders.length ?? 0) > 0;
      const go = (surprise: boolean) => { commit(attackYours(s, attack.from, attack.to, surprise), { headline: surprise ? 'Surprise attack' : 'You attack', text: `${areaLabel(attack.from)} → ${areaLabel(attack.to)}` }); setAttack(null); };
      return { key: `${k}-attack`, tone: 'harkonnen', title: 'Attack', strip: cancel(() => setAttack(null)), body: (
        <>
          <StepTitle kicker="Your turn" detail={<>From <AreaRef id={attack.from} />. {leader ? 'With a Leadership die this can be a surprise attack.' : 'No Leader here, so no surprise attack.'} <RuleInfo id="muad-surprise" /></>}>Attack {areaLabel(attack.to)}</StepTitle>
          <div className="dc-actions">
            {cancel(() => setAttack(null))}
            <button type="button" className="as-btn" disabled={!leader} onClick={() => go(true)}>Surprise attack</button>
            <button type="button" className="g-primary" onClick={() => go(false)}>Attack</button>
          </div>
        </>
      ) };
    }
    const forced = bot.forcedHk && bot.hkPool.includes(bot.forcedHk) ? bot.forcedHk : null;
    return { key: k, tone: 'harkonnen', title: 'Your turn', body: (
      <>
        <StepTitle kicker="Your turn">Take one action</StepTitle>
        <StepReminder topic="m-turn" />
        <p className="mq-text">Do it on the table and on the map: <b>tap one of your legions</b> to move or change it, or <b>tap a target</b> to attack it. <RuleInfo id="muad-moves" /></p>
        <p className="mq-text">Then tap the die you used, for its action or to play a card:</p>
        {forced && <p className="mq-text">The bot's card makes you use a <b>{FACE_NAME[forced]}</b> die. <RuleInfo id="muad-forced" /></p>}
        <div className="at-menu" data-testid="muad-dice">
          {ATREIDES_FACES.filter((f) => bot.hkPool.includes(f)).map((f) => (
            <button key={f} type="button" className="at-opt hk" disabled={!!forced && forced !== f} onClick={() => commit(endYourTurn(s, f), { headline: `You used a ${FACE_NAME[f]} die` })}>
              <b><Icon name={f} size={16} /> {FACE_NAME[f]} × {bot.hkPool.filter((x) => x === f).length}</b>
              <span>{DIE_USE[f]}</span>
            </button>
          ))}
        </div>
      </>
    ) };
  })();

  // What the panel is talking about, on the map.
  const marks: BoardMarks | null = useMemo(() => {
    if (movePick) return { pieces: [{ area: movePick.from, faction: 'harkonnen' }] };
    if (attack) return { areas: [attack.to], pieces: [{ area: attack.from, faction: 'harkonnen' }], arrows: [{ from: attack.from, to: attack.to, faction: 'harkonnen' }] };
    if (!run) return null;
    const areas = new Set(run.lines.slice(told).flatMap((l) => l.areas));
    if (q && 'area' in q && q.area) areas.add(q.area);
    return areas.size > 0 ? { areas: [...areas] } : null;
  }, [movePick, attack, run, told, q]);
  const picks = q?.kind === 'retreat' ? q.options : moveDests ? [...moveDests] : null;
  const news = (s.trackAlerts ?? []).filter((a) => a.track === 'supremacy').map((a) => ({ ...a, text: supremacyNews(a.step - 1, a.step).join(' ') }));

  return (
    <StageFocusContext.Provider value={focusStage}>
      <div className="ui2">
        {display.atmosphere && <div className="dunes" aria-hidden />}
        <Ribbon s={s} phase={PHASE_OF[m.stage]} display={display} onOpen={() => setSheet('bot')} />
        <div className="workspace">
          <main className="stage">
            <BoardMap
              state={board}
              fill
              focus={focus}
              highlight={areaOpen}
              glow={picks ?? undefined}
              marks={marks}
              picking={!!picks || harvesterSpots}
              selectable={picks ? (id) => picks.includes(id) : harvesterSpots ? mayHarvest : undefined}
              onSelect={onSelect}
            />
          </main>
          <TaskPanel
            tone={task.tone}
            title={task.title}
            strip={task.strip}
            wakeKey={task.key}
            glance={m.stage !== 'setup' && !won ? <MuadGlance s={board} /> : undefined}
            menu={
              <SideMenu
                game={game}
                open={menuOpen}
                onToggle={(id) => setMenuOpen(menuOpen === id ? null : id)}
                sides={muadSides(board)}
                onOpenSheet={(id) => { setMenuOpen(null); setSheet(id); }}
                onSave={() => void saveGame()}
                onExport={exportGame}
                mode="Muad'Dib"
              />
            }
          >
            {task.body}
          </TaskPanel>
        </div>
        <Dock tabs={TABS} open={sheet} onOpen={setSheet} />

        {areaOpen && (
          <AreaSheet
            key={areaOpen}
            game={game}
            area={areaOpen}
            onClose={() => setAreaOpen(null)}
            onStartMove={(pick) => { setAreaOpen(null); if (m.stage === 'you') setMovePick(pick); else setToast('You move on your own turn'); }}
            onBattleHere={(from, to) => { setAreaOpen(null); if (m.stage === 'you' && yourTargets(s, from).includes(to)) setAttack({ from, to }); else setToast('You attack on your own turn'); }}
            extra={m.stage === 'you' && scoutable(s, areaOpen) && (
              <div className="as-tools">
                <button type="button" className="as-btn" onClick={() => { commit(scout(s, areaOpen), { headline: 'Scouting', text: areaLabel(areaOpen) }); setAreaOpen(null); }}>
                  <Icon name="ornithopter" size={15} /> Scout with an ornithopter
                </button>
                <RuleInfo id="muad-scout" />
              </div>
            )}
          />
        )}

        {sheet && (
          <Sheet label={TABS.find((t) => t.id === sheet)!.label} onClose={() => setSheet(null)}>
            {sheet === 'bot' && <BotSheet game={game} board={board} locked={!!m.job} />}
            {sheet === 'you' && <YourSheet game={game} locked={locked} />}
            {sheet === 'log' && <LogSheet game={game} />}
            {sheet === 'more' && (
              <>
                <h2><Icon name="settings" size={18} /> More</h2>
                <div className="more-rows">
                  <RefresherRows />
                  <DisplayRows display={display} />
                  <NewGameRows onAtreides={() => { reset(); game.startNew(); }} onHarkonnen={newMuad} />
                  <FileRows game={game} onLoaded={reset} />
                </div>
                <NamedSaves game={game} onLoaded={reset} onDone={() => setSheet(null)} />
                <p className="sheet-hint">Muad'Dib is an experimental fan-made mode, playtest rules v0.2. <RuleInfo id="muad-mode" /> Unofficial companion, not affiliated with CMON, Gale Force Nine, or Herbert Properties LLC. v{__APP_VERSION__}.</p>
              </>
            )}
          </Sheet>
        )}

        {q && fighting && !mapFirst && (
          <BattleFrame
            area={q.kind === 'battle' ? q.area : fightArea ?? ''}
            from={q.kind !== 'battle' ? undefined : m.job?.kind === 'battle' ? `Harkonnen from ${areaLabel(m.job.from)}` : `${q.attacker === 'atreides' ? 'Atreides' : 'Harkonnen'} attack`}
            onClose={() => setMapFirst(true)}
            closeLabel="See the map"
          >
            {q.kind === 'battle' && (
              <div className="bs-cols">
                <LegionCol l={q.attacker === 'atreides' ? q.bot : q.you} side={q.attacker} />
                <div className="bs-vs">
                  <span className="bs-round">R{q.round}</span>
                  {q.rank > 0 && <span className="bs-sietch"><Icon name={q.attacker === 'harkonnen' ? 'sietch' : 'settlement'} size={14} /> rank {q.rank}</span>}
                </div>
                <LegionCol l={q.attacker === 'atreides' ? q.you : q.bot} side={q.attacker === 'atreides' ? 'harkonnen' : 'atreides'} />
              </div>
            )}
            <StepReminder topic="m-battle" later={m.answers.some((a) => !!a && typeof a === 'object' && 'bot' in a)} />
            {run && run.lines.length > 0 && <div className="bs-panel"><p className="bs-note"><b>So far, on the table:</b></p>{lines(told, false)}</div>}
            <div key={m.answers.length} className="mq-ask in-battle" data-testid="muad-question"><Question q={q} s={board} onAnswer={reply} /></div>
            {undoAnswer && <div className="dc-actions">{undoAnswer}</div>}
          </BattleFrame>
        )}

        {won && !sceneDismissed && (
          <VictoryScene s={s} winner={won} reason={wonBy} onNewGame={newMuad} onDismiss={() => setSceneDismissed(true)} />
        )}

        {!won && <TrackAlerts alerts={news} onDone={game.dismissAlert} />}
        <RefresherLayer game={game} next={{ title: { setup: 'Finish the game setup', round: `Start round ${s.round}`, bot: "The bot's turn", you: 'Your turn: take one action', hazards: 'Desert hazards', spice: 'Spend your spice', end: 'End of the round', over: 'Game over' }[m.stage], detail: { bot: 'Do the listed changes on the table.', you: `${plural(bot.hkPool.length, 'die').replace('dies', 'dice')} left. The bot goes after you.` }[m.stage as 'bot' | 'you'] }} />
        {toast && <div className="toast2" role="status">✓ {toast}</div>}
      </div>
    </StageFocusContext.Provider>
  );
}

// --- Sheets --------------------------------------------------------------------------------------

/** Both sides' rows of the menu, the bot's first. */
function muadSides(s: GameState): MenuSide<'bot' | 'you'>[] {
  const { bot } = s.muad!;
  const dice = ATREIDES_FACES.reduce((n, f) => n + rollCount(s.atreidesRoll, f), 0);
  const list = (count: (f: ActionResult) => number) => ATREIDES_FACES.filter((f) => count(f) > 0).map((f) => `${count(f)} ${FACE_NAME[f]}`).join(' · ') || 'none';
  const line = (label: string, value: ReactNode, rule?: Parameters<typeof RuleInfo>[0]['id']) => (
    <div className="sm-line"><span className="sm-k">{label}</span><span>{value}</span>{rule && <RuleInfo id={rule} />}</div>
  );
  const tank = (f: 'atreides' | 'harkonnen') => tankSlots(s, f).filter(Boolean).join(', ') || 'empty';
  return [
    {
      key: 'at', sheet: 'bot', icon: 'prescience', label: 'Atreides', summary: `${plural(dice, 'die').replace('dies', 'dice')} · ${plural(bot.hand.length, 'card')}`,
      body: (
        <>
          {line('Dice left', list((f) => rollCount(s.atreidesRoll, f)))}
          {line('Bene Gesserit', `${atreidesBgHeld(s)} held`)}
          {line('Prescience', prescienceRow(s).map((id) => `${prescienceClaimed(s).includes(id) ? '★ ' : ''}${prescienceCard(id)!.title}`).join(' · ') || 'none')}
          {line('Regen. Tank', tank('atreides'), 'regeneration-tank')}
        </>
      ),
    },
    {
      key: 'hk', sheet: 'you', icon: 'leadership', label: 'Harkonnen', summary: `${plural(bot.hkPool.length, 'die').replace('dies', 'dice')} left`,
      body: (
        <>
          {line('Dice left', list((f) => bot.hkPool.filter((x) => x === f).length))}
          {line('Bans', s.spice.activeBans.length ? <span className="mk-list">{s.spice.activeBans.map((b) => <PowerName key={b} power={b} />)}</span> : 'none', 'imperium-bans')}
          {line('Regen. Tank', tank('harkonnen'), 'regeneration-tank')}
        </>
      ),
    },
  ];
}

/** The round's standing facts, at the foot of the docked panel. */
function MuadGlance({ s }: { s: GameState }) {
  const { bot } = s.muad!;
  const count = (t: VehicleType) => s.vehicles.filter((v) => v.type === t).length;
  return (
    <section className="glance" data-testid="round-glance" aria-label="This round at a glance">
      <h3 className="tp-kicker glance-h">Round {s.round} at a glance</h3>
      <dl className="glance-facts">
        <dt><Icon name="objective" size={15} /> The bot</dt>
        <dd>{bot.pressing ? 'is Pressing: it goes for your settlements' : 'is not Pressing'}</dd>
        <dt><Icon name="prescience" size={15} /> Atreides dice</dt>
        <dd>{ATREIDES_FACES.reduce((n, f) => n + rollCount(s.atreidesRoll, f), 0)} left</dd>
        <dt><Icon name="leadership" size={15} /> Your dice</dt>
        <dd>{bot.hkPool.length} left</dd>
        <dt><Icon name="harvester" size={15} /> Your vehicles</dt>
        <dd>{plural(count('harvester'), 'harvester')} · {plural(count('ornithopter'), 'ornithopter')} · {plural(count('carryall'), 'carryall')}</dd>
      </dl>
    </section>
  );
}

/** Everything the bot holds. Your cards can take some of it away, so each part can be changed. */
function BotSheet({ game, board, locked }: { game: Game; board: GameState; locked: boolean }) {
  const { s, commit } = game;
  const m = s.muad!;
  const { bot } = m;
  const bg = atreidesBgHeld(board);
  const objective = m.secret && m.stage !== 'over' ? null : s.atreidesObjective;
  const drop = (label: string, next: GameState, headline: string) =>
    !locked && <button type="button" className="as-btn" aria-label={label} onClick={() => commit(next, { headline })}>Discard</button>;
  const claimed = prescienceClaimed(board);
  return (
    <>
      <h2><Icon name="prescience" size={18} /> Atreides — the bot</h2>
      {!locked && <p className="sheet-hint">If one of your cards makes the bot lose something, take it away here.</p>}
      <h3 className="ys-h">Secret Objective</h3>
      {objective ? (
        <p>{PRESCIENCE_MARKERS.map((x, i) => <span key={x.key} className="mk-item"><PrescienceName i={i} /> <b>{board.tracks.prescience[i]} of {objective[i]}</b></span>)}{board.atreidesObjective2 && ` · or ${board.atreidesObjective2.join(' / ')}`}</p>
      ) : s.atreidesObjective ? (
        <p>Hidden. <button type="button" className="as-btn" onClick={() => commit({ ...s, muad: { ...m, secret: false } }, { headline: "Revealed the bot's objective" })}>Reveal it</button></p>
      ) : <p className="sheet-hint">Not drawn yet.</p>}
      <h3 className="ys-h">Unused dice</h3>
      <div className="as-chips">
        {ATREIDES_FACES.filter((f) => rollCount(board.atreidesRoll, f) > 0).map((f) => (
          <span key={f} className="mq-chip"><Icon name={f} size={15} /> {FACE_NAME[f]} × {rollCount(board.atreidesRoll, f)}{' '}
            {!locked && <button type="button" className="as-btn" aria-label={`Remove a bot ${FACE_NAME[f]} die`} onClick={() => commit({ ...s, atreidesDiceUsed: (s.atreidesDiceUsed ?? 0) + 1, atreidesRoll: { ...s.atreidesRoll, [f]: rollCount(s.atreidesRoll, f) - 1 } }, { headline: `The bot loses a ${FACE_NAME[f]} die` })}>−</button>}
          </span>
        ))}
      </div>
      <p className="sheet-hint">Bene Gesserit tokens held: {bg}. This round it can still pay for {bot.coins.defense} defense{bot.coins.defense === 1 ? '' : 's'}{bot.pressing ? ` and press ${bot.coins.press} more time${bot.coins.press === 1 ? '' : 's'}` : ''}.</p>
      <h3 className="ys-h">Prescience cards</h3>
      <ul className="mq-cards">
        {prescienceRow(board).map((id) => (
          <li key={id}><div><b>{prescienceCard(id)!.title}</b>{claimed.includes(id) && ' (claimed)'}<br /><span className="sheet-hint">{prescienceCard(id)!.text}</span></div>
            {!claimed.includes(id) && drop(`Discard ${prescienceCard(id)!.title}`, { ...s, prescienceRow: (s.prescienceRow ?? []).filter((x) => x !== id) }, 'Prescience card discarded')}</li>
        ))}
      </ul>
      <h3 className="ys-h">Planning cards, newest first</h3>
      {locked && <p className="sheet-hint">As they were when this step began.</p>}
      <ul className="mq-cards">
        {bot.hand.map((id, i) => ({ id, i })).reverse().map(({ id, i }) => (
          <li key={i}><div><b>{cardOf(id)?.name}</b><br /><span className="sheet-hint">{cardOf(id)?.text}</span></div>
            {drop(`Discard ${cardOf(id)?.name}`, withBot(s, { hand: bot.hand.filter((_, k) => k !== i) }), 'The bot discards a Planning card')}</li>
        ))}
      </ul>
      <p className="sheet-hint">In play: {bot.inPlay.join(', ')}. Regeneration Tank: {tankSlots(board, 'atreides').filter(Boolean).join(', ') || 'empty'}. Tokens left to deploy: {bot.supply}.</p>
    </>
  );
}

/** Your side and the tracks: for what your own cards and Leaders do. */
function YourSheet({ game, locked }: { game: Game; locked: boolean }) {
  const { s, edit } = game;
  const pool = s.muad!.bot.hkPool;
  const max = (n: number) => (locked ? n : undefined);
  return (
    <>
      <h2><Icon name="leadership" size={18} /> Your side (Harkonnen)</h2>
      <p className="sheet-hint">{locked ? 'Finish this step first, then change these.' : 'Change these for what your cards and Leaders do.'}</p>
      <h3 className="ys-h">Tracks</h3>
      <div className="mq-rows">
        <label>Supremacy <Stepper label="Supremacy" value={s.tracks.supremacy} min={locked ? s.tracks.supremacy : 0} max={max(s.tracks.supremacy) ?? SUPREMACY_WIN} onChange={(n) => edit({ ...s, tracks: { ...s.tracks, supremacy: n } }, 'Supremacy changed')} /></label>
        {PRESCIENCE_MARKERS.map((p, i) => (
          <label key={p.key}><PrescienceName i={i} /> <Stepper label={p.label} value={s.tracks.prescience[i]} min={locked ? s.tracks.prescience[i] : 0} max={max(s.tracks.prescience[i]) ?? 12}
            onChange={(n) => edit({ ...s, tracks: { ...s.tracks, prescience: s.tracks.prescience.map((x, k) => (k === i ? n : x)) as [number, number, number] } }, 'Prescience changed')} /></label>
        ))}
        {POWERS.map((p) => (
          <label key={p.id}><span><PowerName power={p.id} /> row</span> <Stepper label={`${p.label} row`} value={s.spice.markers[p.id]} min={locked ? s.spice.markers[p.id] : TOP_ROW} max={max(s.spice.markers[p.id]) ?? BOTTOM_ROW}
            onChange={(n) => edit({ ...s, spice: { ...s.spice, markers: { ...s.spice.markers, [p.id]: n } } }, 'Imperium marker changed')} /></label>
        ))}
      </div>
      {s.spice.activeBans.map((b) => <p key={b} className="sheet-hint"><PowerName power={b} /> Ban on you: {IMPERIUM_BANS[b].effect} <RuleInfo id="imperium-bans" /></p>)}
      <h3 className="ys-h">Unused dice</h3>
      <div className="mq-rows">
        {ATREIDES_FACES.map((f) => {
          const n = pool.filter((x) => x === f).length;
          return (
            <label key={f}><span><Icon name={f} size={15} /> {FACE_NAME[f]}</span>
              <Stepper label={`Your ${FACE_NAME[f]} dice`} value={n} min={locked ? n : 0} max={max(n) ?? 3}
                onChange={(k) => edit(withBot(s, { hkPool: k > n ? [...pool, f] : pool.filter((_, i) => i !== pool.indexOf(f)) }), 'Your dice changed')} /></label>
          );
        })}
      </div>
      <p className="sheet-hint">Regeneration Tank, left to right: {tankSlots(s, 'harkonnen').map((x) => x ?? '–').join(' · ')} <RuleInfo id="regeneration-tank" /></p>
    </>
  );
}
