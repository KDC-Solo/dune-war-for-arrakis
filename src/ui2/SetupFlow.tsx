// New-game setup as one continuous flow in the task panel, beside the map. Each step gives the
// rulebook instruction for laying out the physical board and, where the app needs to know the
// result, collects it right there: the figures under each settlement's Starting Deployment tokens
// (step 6, p14) and the Secret Objective's 3 scores (step 14, p15). The areas a step names are
// marked on the map. The last step's "Start Round 1" really starts round 1.

import { useEffect, useState } from 'react';
import { AREA_IDS, AREAS } from '../engine/board';
import { NAMED_LEADERS } from '../engine/leaders';
import { setupRound } from '../engine/round';
import { revealStartingGarrisons, garrisonRevealed, unrevealedGarrisons, type GarrisonReveal } from '../engine/revealTokens';
import type { BoardMarks } from '../ui/BoardMap';
import { GarrisonEntry } from './GarrisonEntry';
import { ObjectiveInputs, completeObjective, useObjectiveDraft } from './ObjectiveInputs';
import { AreaRefs } from './refs';
import { RuleInfo } from './RuleInfo';
import type { Game } from './useGame';

const SIETCHES = AREA_IDS.filter((id) => AREAS[id].sietch);
const SETTLEMENTS = AREA_IDS.filter((id) => AREAS[id].settlement != null);
const STATIONS = AREA_IDS.filter((id) => AREAS[id].testingStation);
const START_LEADERS = NAMED_LEADERS.filter((l) => l.entry.kind === 'start').map((l) => l.name);

const STEPS = [
  { key: 'board', title: 'Boards & tracks' },
  { key: 'sietches', title: 'Your sietches' },
  { key: 'settlements', title: 'Harkonnen settlements' },
  { key: 'stations', title: 'Stations, worms & decks' },
  { key: 'objective', title: 'Your Secret Objective' },
  { key: 'start', title: 'Round 1' },
] as const;
const SETTLEMENTS_STEP = 2;
const OBJECTIVE_STEP = 4;
const START_STEP = STEPS.length - 1;

export function SetupFlow({ game, onMarks }: { game: Game; onMarks: (m: BoardMarks | null) => void }) {
  const { s, commit } = game;
  // Settlements still showing facedown tokens when the flow opened — fixed so rows don't vanish.
  const [areas] = useState(() => unrevealedGarrisons(s));
  const [reveals, setReveals] = useState<Record<string, GarrisonReveal>>({});
  const [draft, setDraft] = useObjectiveDraft(s.atreidesObjective);
  const objective = completeObjective(draft);
  const garrisonsDone = unrevealedGarrisons(s).length === 0;
  const missing = areas.filter((a) => !garrisonRevealed(reveals[a]));
  const objectiveDone = !!s.atreidesObjective;
  // Resume where a reload left off: the first step still owing data, or the start.
  const [step, setStep] = useState(() => (garrisonsDone ? (objectiveDone ? START_STEP : OBJECTIVE_STEP) : 0));
  const [active, setActive] = useState<string | null>(null);
  // Furthest step reachable: a step that collects data blocks the ones after it until saved.
  const reach = !garrisonsDone ? SETTLEMENTS_STEP : !objectiveDone ? OBJECTIVE_STEP : START_STEP;

  useEffect(() => {
    const key = STEPS[step].key;
    onMarks(
      key === 'sietches'
        ? { areas: SIETCHES }
        : key === 'settlements'
          ? { areas: active ? [active] : SETTLEMENTS }
          : key === 'stations'
            ? { areas: STATIONS }
            : null,
    );
  }, [step, active, onMarks]);
  useEffect(() => () => onMarks(null), [onMarks]);

  const key = STEPS[step].key;
  const next = () => {
    if (key === 'settlements' && !garrisonsDone) {
      commit(revealStartingGarrisons(s, reveals), {
        headline: 'Harkonnen starting units',
        text: `${areas.length} settlement${areas.length === 1 ? '' : 's'} entered`,
      });
    }
    if (key === 'objective' && objective) {
      const same = s.atreidesObjective && s.atreidesObjective.every((v, i) => v === objective[i]);
      if (!same) commit({ ...s, atreidesObjective: objective }, { headline: 'Secret Objective set', text: objective.join(' / ') });
    }
    setActive(null);
    setStep(step + 1);
  };
  // What stops "Next" on a data step.
  const blocked =
    key === 'settlements' && !garrisonsDone && missing.length > 0
      ? `Enter ${missing.length} more settlement${missing.length === 1 ? '' : 's'} to continue.`
      : key === 'objective' && !objective
        ? 'Enter all 3 target scores to continue.'
        : null;

  return (
    <div className="setup-flow" data-testid="setup-flow">
      <div className="g-text">
        <span className="sf-kicker">New game · step {step + 1} of {STEPS.length}</span>
        <span className="g-now">{STEPS[step].title}</span>
      </div>
      <div className="sf-dots" role="group" aria-label="Setup steps">
        {STEPS.map((st, i) => (
          <button
            key={st.key}
            type="button"
            className={`wizard-dot${i === step ? ' current' : ''}${i < step ? ' done' : ''}`}
            title={st.title}
            aria-label={`Step ${i + 1}: ${st.title}`}
            disabled={i > reach}
            onClick={() => { setActive(null); setStep(i); }}
          />
        ))}
      </div>

      <div className="sf-body">
        {key === 'board' && (
          <>
            <p>
              Lay out the main board and The Spice Must Flow board. Put the 3 <b>imperium markers</b>{' '}
              (CHOAM, Spacing Guild, Landsraad) on the <b>top row</b> and set the 8 Harkonnen action dice
              beside it.
            </p>
            <p>
              Place the <b>supremacy marker on 0</b> and the 3 <b>prescience markers</b> (Kwisatz Haderach,
              Sand Dwellers, Jihad) on 0 of the prescience track.
            </p>
          </>
        )}
        {key === 'sietches' && (
          <>
            <p>
              In each of the 8 marked sietches place <b>1 facedown Atreides Deployment token and 1 Naib</b>:
            </p>
            <p><AreaRefs ids={SIETCHES} /></p>
            <p className="sheet-hint">Sietch rank tokens stay facedown — the app shows a rank as “?” until it's revealed.</p>
          </>
        )}
        {key === 'settlements' && (
          garrisonsDone ? (
            <p>The Harkonnen starting units are entered. ✓</p>
          ) : (
            <>
              <p>
                Place 1 of each type of Harkonnen <b>Starting Deployment token</b> facedown in each of the
                6 settlements. Then <b>flip them and replace them with the figures they show</b>, and enter
                those figures here (Bashar = generic leader). <RuleInfo id="game-setup" />
              </p>
              <GarrisonEntry
                areas={areas}
                reveals={reveals}
                setReveal={(a, r) => { setActive(a); setReveals((p) => ({ ...p, [a]: r })); }}
                renderArea={(id) => <AreaRefs ids={[id]} />}
                onActiveArea={setActive}
              />
            </>
          )
        )}
        {key === 'stations' && (
          <>
            <p>Place the 6 <b>ecological testing station</b> tokens facedown on their marked areas:</p>
            <p><AreaRefs ids={STATIONS} /></p>
            <p>
              Shuffle the <b>16 wormsign tokens</b> into a facedown pool. Set up the planning decks (House
              Harkonnen + Corrino Ally for the AI), the prescience deck and the 8 solo Tactical cards, and
              leave room for the Harkonnen <b>reinforcements deck</b>.
            </p>
            <p className="sheet-hint">Harkonnen named leaders in play from the start: {START_LEADERS.join(', ')}.</p>
          </>
        )}
        {key === 'objective' && (
          <>
            <p>
              Shuffle the 6 <b>Secret Objective</b> cards, draw 1 and keep it hidden. Enter its 3 target
              scores — you win at the end of a round when every prescience marker has reached its target.{' '}
              <RuleInfo id="game-setup" />
            </p>
            <ObjectiveInputs value={draft} onChange={setDraft} />
          </>
        )}
        {key === 'start' && (
          <>
            <p>The board is set. <b>Start Round 1</b> draws the Harkonnen's harvesting sector and target sietch, places their vehicles and adds 2 cards to their reinforcements deck.</p>
            <p>Then you draw <b>1 House Atreides + 1 Fremen Ally</b> planning card and reveal <b>2 prescience cards</b>.</p>
            <p className="sheet-hint">Each round: vehicles → actions (you go first, then the Harkonnen roll one die, in turn) → hazards → spice → end.</p>
          </>
        )}
      </div>

      {blocked && <span className="sheet-hint sf-blocked" data-testid="setup-missing">{blocked}</span>}
      <div className="dc-actions">
        {step > 0 && (
          <button type="button" className="as-btn" onClick={() => { setActive(null); setStep(step - 1); }}>
            ← Back
          </button>
        )}
        {key === 'start' ? (
          <button
            type="button"
            className="g-primary"
            disabled={!garrisonsDone || !objectiveDone}
            onClick={() => commit(setupRound(s), { headline: 'Round 1 begun' })}
          >
            Start Round 1
          </button>
        ) : (
          <button type="button" className="g-primary" disabled={!!blocked} onClick={next}>
            Next →
          </button>
        )}
      </div>
    </div>
  );
}
