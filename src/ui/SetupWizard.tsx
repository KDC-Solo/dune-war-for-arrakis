// Guided setup: a step-by-step walkthrough for laying out a fresh Mahdi-solo game on the
// physical board, ending with the matching in-app state (`newGameState`). Every area reference
// is a clickable 📍 chip that pulses the spot on the board map, so a brand-new player can see
// exactly where each piece goes. The final steps teach how a round flows.

import { ObjectiveInputs, completeObjective } from '../ui2/ObjectiveInputs';
import { useEffect, useState } from 'react';
import { AREA_IDS, AREAS } from '../engine/board';
import { NAMED_LEADERS } from '../engine/leaders';
import { newGameState } from '../engine/newGame';
import {
  emptyGarrisonReveal,
  garrisonRevealed,
  revealStartingGarrisons,
  type GarrisonReveal,
} from '../engine/revealTokens';
import type { GameState } from '../engine/state';
import { AreaChips } from './locate';

const SIETCHES = AREA_IDS.filter((id) => AREAS[id].sietch);
const SETTLEMENTS = AREA_IDS.filter((id) => AREAS[id].settlement != null);
const STATIONS = AREA_IDS.filter((id) => AREAS[id].testingStation);
const START_LEADERS = NAMED_LEADERS.filter((l) => l.entry.kind === 'start').map((l) => l.name);

interface Step {
  title: string;
  body: React.ReactNode | ((ctx: RevealCtx) => React.ReactNode);
}

interface RevealCtx {
  reveals: Record<string, GarrisonReveal>;
  setReveal: (area: string, r: GarrisonReveal) => void;
  objective: (number | null)[];
  setObjective: (v: (number | null)[]) => void;
}

const FIGURES: { key: keyof GarrisonReveal; label: string; short: string }[] = [
  { key: 'regular', label: 'Regular', short: 'Reg' },
  { key: 'elite', label: 'Elite', short: 'Elite' },
  { key: 'special_elite', label: 'Sardaukar', short: 'Sard' },
  { key: 'bashars', label: 'Bashar', short: 'Bash' },
];

/** Per-settlement steppers for the figures its two flipped Starting Deployment tokens show. */
function GarrisonEntry({ reveals, setReveal }: RevealCtx) {
  return (
    <div className="garrison-wrap">
    <table className="garrison-entry">
      <thead>
        <tr>
          <th>Settlement</th>
          {FIGURES.map((f) => (
            <th key={f.key}><span className="gl-long">{f.label}</span><span className="gl-short">{f.short}</span></th>
          ))}
        </tr>
      </thead>
      <tbody>
        {SETTLEMENTS.map((area) => {
          const r = reveals[area] ?? emptyGarrisonReveal();
          return (
            <tr key={area} className={garrisonRevealed(r) ? 'done' : ''}>
              <td><AreaChips ids={[area]} /></td>
              {FIGURES.map((f) => (
                <td key={f.key}>
                  <span className="mini-stepper">
                    <button
                      type="button"
                      aria-label={`${AREAS[area].name} ${f.label} −1`}
                      disabled={r[f.key] <= 0}
                      onClick={() => setReveal(area, { ...r, [f.key]: r[f.key] - 1 })}
                    >−</button>
                    <b>{r[f.key]}</b>
                    <button
                      type="button"
                      aria-label={`${AREAS[area].name} ${f.label} +1`}
                      disabled={r[f.key] >= 6}
                      onClick={() => setReveal(area, { ...r, [f.key]: r[f.key] + 1 })}
                    >+</button>
                  </span>
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
    </div>
  );
}

const STEPS: Step[] = [
  {
    title: 'Welcome to Mahdi solo',
    body: (
      <>
        <p>
          You play the <strong>Atreides</strong> on the physical board. This app runs the{' '}
          <strong>Harkonnen AI</strong>: each Harkonnen turn it reads the board state you keep in
          sync and tells you exactly what the Harkonnen do — you execute it on the table.
        </p>
        <p className="hint">
          The physical board is always the source of truth; the app is a co-processor. Tap any 📍
          area name in this walkthrough to see the spot pulse on the board map.
        </p>
      </>
    ),
  },
  {
    title: 'Board & The Spice Must Flow',
    body: (
      <>
        <p>
          Lay out the main board and The Spice Must Flow board. Put the 3{' '}
          <strong>imperium markers</strong> (CHOAM, Spacing Guild, Landsraad) on the <strong>top
          row</strong>, and set the 8 Harkonnen action dice beside it — the top row makes all 8
          available.
        </p>
        <p>
          Place the <strong>supremacy marker on 0</strong> and the 3 <strong>prescience
          markers</strong> (Kwisatz Haderach, Sand Dwellers, Jihad) on 0 of the prescience track.
        </p>
      </>
    ),
  },
  {
    title: 'Your sietches (Atreides)',
    body: (
      <>
        <p>
          In each of the 8 sietches place <strong>1 facedown Atreides deployment token and 1 Naib
          leader</strong>:
        </p>
        <p>
          <AreaChips ids={[...SIETCHES]} />
        </p>
        <p className="hint">
          Sietch rank tokens stay facedown — the app tracks a rank as “?” until it's revealed.
        </p>
      </>
    ),
  },
  {
    title: 'Harkonnen settlements',
    body: (ctx) => (
      <>
        <p>
          Shuffle the 2 sets of Harkonnen <strong>Starting Deployment tokens</strong> and place 1 of
          each type facedown in each of the 6 Harkonnen settlements. Then <strong>flip them faceup
          and replace them with the figures they show</strong> (rulebook p14), and enter those
          figures here:
        </p>
        <GarrisonEntry {...ctx} />
        <p className="hint">
          Bashar counts generic leaders. A settlement left at 0 keeps 2 facedown tokens in the app
          (combat power 2 each) — you can flip them later from its area sheet → Reveal tokens. The
          rest of the Harkonnen units wait in the reserve for the AI's Deployment action.
        </p>
      </>
    ),
  },
  {
    title: 'Stations, worms & decks',
    body: (
      <>
        <p>
          Place the 6 <strong>ecological testing station</strong> tokens facedown on their marked
          areas:
        </p>
        <p>
          <AreaChips ids={[...STATIONS]} />
        </p>
        <p>
          Shuffle the <strong>16 wormsign tokens</strong> into a facedown pool. Set up the planning
          decks (House Harkonnen + Corrino Ally for the AI), the prescience deck, and the 8 solo
          tactical cards. Leave space for the Harkonnen <strong>reinforcements deck</strong> — it
          gets 1 card from each Harkonnen deck at the start of every round (the AI spends these
          for combat dice).
        </p>
        <p className="hint">
          Named leaders that start in play for the Harkonnen: {START_LEADERS.join(', ')} — they sit
          in the AI's pool until deployed.
        </p>
      </>
    ),
  },
  {
    title: 'Your secret objective',
    body: (ctx) => (
      <>
        <p>
          Shuffle the 6 <strong>Secret Objective</strong> cards and draw 1 — keep it secret and set
          the other 5 aside. You win when all 3 prescience markers reach the card's scores. Enter
          the card's 3 target scores:
        </p>
        <ObjectiveInputs value={ctx.objective} onChange={ctx.setObjective} />
        <p className="hint">
          The app uses these to announce your victory. You can change them later in the Atreides
          sheet (the "goal" boxes).
        </p>
      </>
    ),
  },
  {
    title: 'How a round flows',
    body: (
      <>
        <ol className="wizard-flow">
          <li>
            <strong>Start of round</strong> — “Begin round” draws the harvesting sector + target
            sietch for the AI. Then draw your cards: <strong>1 House Atreides + 1 Fremen Ally
            planning card</strong> into your hand, and <strong>reveal 2 prescience cards</strong>.
            Put 1 Corrino + 1 House Harkonnen card facedown on the reinforcements deck.
          </li>
          <li>
            <strong>Vehicles</strong> — place the Harkonnen harvesters / carryalls / ornithopters
            where the app says.
          </li>
          <li>
            <strong>Actions</strong> — alternate turns. On the Harkonnen turn, roll their action
            die and tap the matching face; the app decides everything. On your turns, tap an
            area on the board to move a legion or place worm tokens, and use the Atreides sheet
            for prescience, stations and reveals.
          </li>
          <li>
            <strong>Hazards</strong> — wormsigns, then Coriolis storms (enter your dice).
          </li>
          <li>
            <strong>Spice</strong> — enter the harvest; the app spends it the solo way.
          </li>
          <li>
            <strong>End</strong> — supremacy +1, next round. The Harkonnen win at 10; you win on
            your objective.
          </li>
        </ol>
        <p className="hint">Mis-tap? ↶ Undo reverts any applied action. Ready?</p>
      </>
    ),
  },
];

export function SetupWizard({
  open,
  onClose,
  onFinish,
}: {
  open: boolean;
  onClose: () => void;
  onFinish: (s: GameState) => void;
}) {
  const [step, setStep] = useState(0);
  const [reveals, setReveals] = useState<Record<string, GarrisonReveal>>({});
  const setReveal = (area: string, r: GarrisonReveal) => setReveals((prev) => ({ ...prev, [area]: r }));
  const [objective, setObjective] = useState<(number | null)[]>([null, null, null]);
  const last = step === STEPS.length - 1;
  const close = () => {
    setStep(0);
    setReveals({});
    setObjective([null, null, null]);
    onClose();
  };
  const body = STEPS[step].body;
  // Escape closes the wizard (matching the map/history overlays).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!open) return null;

  return (
    <div className="map-modal-overlay wizard-overlay" onClick={close}>
      <div className="map-modal panel wizard" role="dialog" aria-label="Guided setup" onClick={(e) => e.stopPropagation()}>
        <div className="map-modal-head">
          <h2>Guided setup — {STEPS[step].title}</h2>
          <button className="map-close" onClick={close} title="Close" aria-label="Close">
            ✕
          </button>
        </div>
        <div className="wizard-progress">
          {STEPS.map((st, i) => (
            <button
              key={st.title}
              type="button"
              className={`wizard-dot${i === step ? ' current' : ''}${i < step ? ' done' : ''}`}
              title={st.title}
              onClick={() => setStep(i)}
              aria-label={`Step ${i + 1}: ${st.title}`}
            />
          ))}
        </div>
        <div className="wizard-body">{typeof body === 'function' ? body({ reveals, setReveal, objective, setObjective }) : body}</div>
        <div className="directive-actions wizard-nav">
          <button className="die" disabled={step === 0} onClick={() => setStep(step - 1)}>
            ← Back
          </button>
          {last ? (
            <button
              className="confirm-btn"
              onClick={() => {
                const fresh = revealStartingGarrisons(newGameState(), reveals);
                onFinish({ ...fresh, atreidesObjective: completeObjective(objective) ?? fresh.atreidesObjective ?? null });
                close();
              }}
            >
              Start the game
            </button>
          ) : (
            <button className="confirm-btn" onClick={() => setStep(step + 1)}>
              Next →
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
