// Round-1 Game setup sheet: the two pieces of setup the app must know before play (p14–15) —
// the Secret Objective's 3 target scores and the figures shown by each settlement's flipped
// Harkonnen Starting Deployment tokens. "Begin round 1" stays locked until both are saved.

import { useState } from 'react';
import { revealStartingGarrisons, garrisonRevealed, type GarrisonReveal } from '../engine/revealTokens';
import { setupPending } from './flow';
import { GarrisonEntry } from './GarrisonEntry';
import { ObjectiveInputs, completeObjective, useObjectiveDraft } from './ObjectiveInputs';
import { Icon } from './icons';
import { RuleInfo } from './RuleInfo';
import type { Game } from './useGame';

export function GameSetup({ game, onDone }: { game: Game; onDone: () => void }) {
  const { s, commit } = game;
  const pending = setupPending(s);
  // Fixed when the sheet opens so a row doesn't vanish mid-entry.
  const [areas] = useState(() => pending?.garrisons ?? []);
  const [askObjective] = useState(() => !!pending?.objective);
  const [draft, setDraft] = useObjectiveDraft(s.atreidesObjective);
  const [reveals, setReveals] = useState<Record<string, GarrisonReveal>>({});
  const objective = completeObjective(draft);
  const missing = areas.filter((a) => !garrisonRevealed(reveals[a]));
  const ready = (!askObjective || !!objective) && missing.length === 0;

  if (!pending && !askObjective && areas.length === 0) {
    return (
      <div className="game-setup" data-testid="game-setup">
        <h2><Icon name="compass" size={18} /> Game setup</h2>
        <p className="sheet-hint">Setup is complete — begin round 1 from the guide.</p>
      </div>
    );
  }

  return (
    <div className="game-setup" data-testid="game-setup">
      <h2>
        <Icon name="compass" size={18} /> Game setup <RuleInfo id="game-setup" />
      </h2>
      <p className="sheet-hint">Required before round 1.</p>

      {askObjective && (
        <section className="gs-section">
          <h3><Icon name="prescience" size={16} /> Your Secret Objective</h3>
          <p className="sheet-hint">
            Shuffle the 6 Secret Objective cards, draw 1 and keep it hidden. Enter its 3 target scores —
            you win at the end of a round when every prescience marker has reached its target.
          </p>
          <ObjectiveInputs value={draft} onChange={setDraft} />
        </section>
      )}

      {areas.length > 0 && (
        <section className="gs-section">
          <h3><Icon name="house" size={16} /> Harkonnen starting units</h3>
          <p className="sheet-hint">
            Flip the 2 Starting Deployment tokens in each settlement faceup, replace them with the
            figures they show, and enter those figures (Bashar = generic leader).
          </p>
          <GarrisonEntry areas={areas} reveals={reveals} setReveal={(a, r) => setReveals((p) => ({ ...p, [a]: r }))} />
        </section>
      )}

      <div className="dc-actions">
        <span className="sheet-hint gs-missing" data-testid="setup-missing">
          {ready
            ? 'All set.'
            : [
                askObjective && !objective && 'objective scores',
                missing.length > 0 && `${missing.length} settlement${missing.length === 1 ? '' : 's'}`,
              ]
                .filter(Boolean)
                .join(' · ') + ' still to enter'}
        </span>
        <button
          type="button"
          className="g-primary"
          disabled={!ready}
          onClick={() => {
            let next = revealStartingGarrisons(s, reveals);
            if (askObjective && objective) next = { ...next, atreidesObjective: objective };
            commit(next, {
              headline: 'Game setup',
              text: [
                askObjective && objective && `Objective ${objective.join(' / ')}`,
                areas.length > 0 && `${areas.length} garrison${areas.length === 1 ? '' : 's'} revealed`,
              ]
                .filter(Boolean)
                .join(' · '),
            });
            onDone();
          }}
        >
          Save setup
        </button>
      </div>
    </div>
  );
}
