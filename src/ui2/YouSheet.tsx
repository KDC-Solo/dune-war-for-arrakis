// "You" (Atreides) sheet — the player-side tracker: prescience dials + secret objective,
// testing stations, sietch reveals (voluntary-reveal rule), settlement destruction, and the
// solo Bene Gesserit rule. Worm placement lives on the board (area sheets); moves start there too.

import { useState } from 'react';
import type { GameState } from '../engine/state';
import {
  PRESCIENCE_MARKERS,
  advancePrescience,
  destroySettlement,
  takeTestingStation,
  voluntaryRevealBonus,
  type PrescienceTriple,
} from '../engine/victory';
import { scoutingBanned } from '../engine/imperiumBans';
import { desertPowerStatus } from '../engine/round';
import { atreidesFigureTally } from '../engine/figureBudget';
import { atreidesDicePool, atreidesBgHeld, canPlaceBeneGesserit, placeBeneGesserit } from '../engine/beneGesserit';
import { bgFaces, clearAtreidesRoll, rollSummary, rollTracked, setAtreidesRoll } from '../engine/atreidesDice';
import { spendAtreidesDie } from '../engine/atreidesTurn';
import { RollEditor } from './AtreidesRoll';
import { HOUSE_ATREIDES_CARDS, FREMEN_ALLY_CARDS } from '../engine/atreidesCards';
import { areaLabel } from '../ui/describeAction';
import { useConfirm } from './Confirm';
import { Icon } from './icons';
import { PrescienceName } from './Markers';
import { RuleInfo } from './RuleInfo';
import { PrescienceList, PrescienceRowPicker } from './PrescienceCards';
import { RegenTank } from './RegenTank';
import { canTroopTransport } from '../engine/movement';
import { AREAS } from '../engine/board';
import type { Game } from './useGame';

export function YouSheet({ game, initialStationPick }: { game: Game; initialStationPick?: string | null }) {
  const { s, commit } = game;
  const { ask } = useConfirm();
  // A move/advance onto an untaken station can open this sheet with the marker pick pre-armed.
  const [stationPick, setStationPick] = useState<string | null>(() =>
    initialStationPick && game.s.testingStations.some((t) => t.area === initialStationPick && !t.revealed)
      ? initialStationPick
      : null,
  );
  const [revealPick, setRevealPick] = useState<string | null>(null);
  const [cardRef, setCardRef] = useState('');
  const refCard =
    HOUSE_ATREIDES_CARDS.find((c) => c.id === cardRef) ?? FREMEN_ALLY_CARDS.find((c) => c.id === cardRef) ?? null;
  const objective = s.atreidesObjective ?? null;

  const setMarker = (i: number, next: number) => {
    const deltas: PrescienceTriple = [0, 0, 0];
    deltas[i] = next - s.tracks.prescience[i];
    commit(advancePrescience(s, deltas), {
      headline: 'Prescience',
      text: `${PRESCIENCE_MARKERS[i].label} → ${next}`,
    });
  };
  const setObjective = (i: number, value: number) => {
    const next: PrescienceTriple = [...(objective ?? [0, 0, 0])] as PrescienceTriple;
    next[i] = Math.max(0, value);
    game.edit({ ...s, atreidesObjective: next }, 'Secret Objective');
  };

  const stations = s.testingStations.filter((t) => !t.revealed);
  const unrevealed = s.sietches.filter((si) => !si.revealed && !si.destroyed);
  const liveSettlements = s.settlements.filter((st) => !st.destroyed);
  const sgBanned = scoutingBanned(s.spice.activeBans);
  // Solo ornithopter rule (p42): no voluntary reveal in a sector connected to an air zone
  // holding an ornithopter (a forced reveal when attacked still happens).
  const orniZones = s.vehicles.filter((v) => v.type === 'ornithopter').map((v) => v.location);
  const orniCovered = (area: string) => canTroopTransport(AREAS[area].sector, orniZones);

  const reveal = (area: string, rank: 1 | 2 | 3, voluntary: boolean) => {
    let next: GameState = {
      ...s,
      sietches: s.sietches.map((si) => (si.area === area ? { ...si, revealed: true, rank } : si)),
    };
    let note: string | undefined;
    if (voluntary) {
      const before = next.decks.reinforcements;
      next = voluntaryRevealBonus(next);
      note =
        next.decks.reinforcements > before
          ? '+1 Harkonnen reinforcements card (voluntary reveal)'
          : 'Spacing Guild ban — no reinforcements card';
    }
    commit(next, { headline: 'Sietch revealed', text: `${areaLabel(area)} — rank ${rank}`, note });
    setRevealPick(null);
  };

  return (
    <>
      <h2><Icon name="prescience" size={18} /> Your side (Atreides)</h2>
      <p className="sheet-hint">
        <b>Your turns start from <em>Your action</em></b> in the guide during the action phase:
        pick move, attack, deploy, a card or Desert Power and tap the board — the die is counted for
        you. Tapping an area still opens its sheet for edits. This sheet tracks everything else.
      </p>

      <h3 className="ys-h"><Icon name="mentat" size={15} /> Your Action dice <span className="sheet-hint">(tap as you spend them)</span></h3>
      <div className="as-tools ys-dice">
        <label className="bs-count">
          Used
          <span className="mini-stepper">
            <button
              type="button"
              aria-label="Atreides dice used −1"
              disabled={(s.atreidesDiceUsed ?? 0) <= 0 || rollTracked(s)}
              title={rollTracked(s) ? 'Your roll is entered — fix it with “Edit roll” below' : undefined}
              onClick={() => game.edit({ ...s, atreidesDiceUsed: (s.atreidesDiceUsed ?? 0) - 1 }, 'Atreides dice')}
            >−</button>
            <b>{s.atreidesDiceUsed ?? 0}/{atreidesDicePool(s)}</b>
            <button
              type="button"
              aria-label="Atreides dice used +1"
              onClick={() => game.edit(rollTracked(s) ? spendAtreidesDie(s) : { ...s, atreidesDiceUsed: (s.atreidesDiceUsed ?? 0) + 1 }, 'Atreides dice')}
            >+</button>
          </span>
        </label>
        <RollRow game={game} />
        {(() => {
          const dp = desertPowerStatus(s);
          return (
            <div className={`dp-card${dp.available ? ' on' : ''}`} data-testid="desert-power">
              <span className="dp-main">
                ◈ Desert Power {dp.available ? `available — ${dp.left} left this round` : 'not available'}
                <RuleInfo id="desert-power" />
              </span>
              <span className="dp-why">Unused dice: you {dp.atUnused} · Harkonnen {dp.hkUnused}</span>
            </div>
          );
        })()}
      </div>
      <h3 className="ys-h"><Icon name="token" size={15} /> Bene Gesserit tokens <RuleInfo id="bene-gesserit-atreides" /></h3>
      <div className="as-tools ys-dice" data-testid="bg-row">
        <label className="bs-count">
          Held
          <span className="mini-stepper">
            <button
              type="button"
              aria-label="Bene Gesserit tokens −1"
              disabled={atreidesBgHeld(s) <= 0}
              onClick={() => game.edit({ ...s, beneGesserit: { atreides: atreidesBgHeld(s) - 1, reserve: s.beneGesserit.reserve + 1 } }, 'Bene Gesserit tokens')}
            >−</button>
            <b>{atreidesBgHeld(s)}</b>
            <button
              type="button"
              aria-label="Bene Gesserit tokens +1"
              disabled={s.beneGesserit.reserve <= 0}
              onClick={() => game.edit({ ...s, beneGesserit: { atreides: atreidesBgHeld(s) + 1, reserve: s.beneGesserit.reserve - 1 } }, 'Bene Gesserit tokens')}
            >+</button>
          </span>
        </label>
        <span className="sheet-hint">
          Reserve {s.beneGesserit.reserve}
          {s.atreidesBgSlotted && ' · 1 on your dashboard this round'}
        </span>
        {canPlaceBeneGesserit(s) && (
          <button type="button" className="as-btn" data-testid="bg-place-sheet" onClick={() => commit(placeBeneGesserit(s, bgFaces(s)[0]), { headline: 'Bene Gesserit token placed', text: 'An extra Action die this round' })}>
            Place on dashboard
          </button>
        )}
      </div>
      <p className="sheet-hint">
        You and the Harkonnen alternate actions (you act first). Desert Power needs fewer unused
        dice than the Harkonnen — cards granting it directly ignore that. A Bene Gesserit token placed
        on your dashboard counts as an extra die.
      </p>

      <p className="sheet-hint">How the game ends <RuleInfo id="victory" /></p>
      <div className="presc-dials">
        {PRESCIENCE_MARKERS.map((m, i) => (
          <div key={m.key} className={`dial ${m.color}`}>
            <span className="mini-stepper">
              <button type="button" aria-label={`${m.label} −1`} disabled={s.tracks.prescience[i] <= 0} onClick={() => setMarker(i, s.tracks.prescience[i] - 1)}>−</button>
              <b>{s.tracks.prescience[i]}</b>
              <button type="button" aria-label={`${m.label} +1`} onClick={() => setMarker(i, s.tracks.prescience[i] + 1)}>+</button>
            </span>
            <PrescienceName i={i} />
            <label className="dial-goal">
              goal
              <input
                type="number"
                min={0}
                value={objective ? objective[i] : ''}
                placeholder="?"
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => setObjective(i, Number(e.target.value))}
              />
            </label>
          </div>
        ))}
      </div>
      <p className="sheet-hint">
        Advance a marker when you claim a Prescience card (max 2/round). Enter your Secret
        Objective's targets — the app announces your victory when all three are met.{' '}
        <RuleInfo id="prescience-claims" />
      </p>

      <h3 className="ys-h"><Icon name="leader" size={15} /> Regeneration Tank</h3>
      <RegenTank game={game} faction="atreides" />

      <h3 className="ys-h"><Icon name="prescience" size={15} /> Prescience cards <RuleInfo id="prescience-claims" /></h3>
      <PrescienceRowPicker game={game} title="Which Prescience cards are revealed?" />
      <PrescienceList game={game} />

      <h3 className="ys-h"><Icon name="spice" size={15} /> Testing stations <RuleInfo id="testing-station" /></h3>
      {stations.length === 0 ? (
        <p className="sheet-hint">All stations taken.</p>
      ) : (
        <div className="as-tools">
          {stations.map((t) =>
            stationPick === t.area ? (
              <span key={t.area} className="ys-pick">
                {areaLabel(t.area)} →
                {PRESCIENCE_MARKERS.map((m, i) => (
                  <button
                    key={m.key}
                    className="as-btn"
                    onClick={() => {
                      commit(takeTestingStation(s, t.area, i as 0 | 1 | 2), {
                        headline: 'Station taken',
                        text: `${areaLabel(t.area)} — ${m.label} +1`,
                      });
                      setStationPick(null);
                    }}
                  >
                    <PrescienceName i={i} /> +1
                  </button>
                ))}
                <button className="ap-close" onClick={() => setStationPick(null)}>✕</button>
              </span>
            ) : (
              <button key={t.area} className="as-btn" onClick={() => setStationPick(t.area)}>
                Take {areaLabel(t.area)}
              </button>
            ),
          )}
        </div>
      )}

      <h3 className="ys-h"><Icon name="sietch" size={15} /> Reveal a sietch</h3>
      {unrevealed.length === 0 ? (
        <p className="sheet-hint">No unrevealed sietches.</p>
      ) : (
        <div className="as-tools">
          {unrevealed.map((si) =>
            revealPick === si.area ? (
              <span key={si.area} className="ys-pick">
                {areaLabel(si.area)} rank:
                {[1, 2, 3].map((r) => (
                  <button key={r} className="as-btn" onClick={() => reveal(si.area, r as 1 | 2 | 3, false)}>
                    {r}
                  </button>
                ))}
                {orniCovered(si.area) ? (
                  <span className="sheet-hint">
                    no voluntary reveal — an ornithopter covers this sector <RuleInfo id="reveal-ornithopter" />
                  </span>
                ) : (
                  <>
                    <span className="sheet-hint">voluntary:</span>
                    <RuleInfo id="voluntary-reveal" />
                    {[1, 2, 3].map((r) => (
                      <button
                        key={`v${r}`}
                        className="as-btn"
                        aria-label={`Voluntary reveal rank ${r}`}
                        title={sgBanned ? 'Spacing Guild ban — no reinforcements card' : 'Voluntary: +1 Harkonnen reinforcements card'}
                        onClick={() => reveal(si.area, r as 1 | 2 | 3, true)}
                      >
                        {r}✦
                      </button>
                    ))}
                  </>
                )}
                <button className="ap-close" onClick={() => setRevealPick(null)}>✕</button>
              </span>
            ) : (
              <button key={si.area} className="as-btn" onClick={() => setRevealPick(si.area)}>
                {areaLabel(si.area)}
              </button>
            ),
          )}
        </div>
      )}

      <h3 className="ys-h"><Icon name="settlement" size={15} /> Destroy a settlement <span className="sheet-hint">(all markers +rank)</span></h3>
      <div className="as-tools">
        {liveSettlements.map((st) => (
          <button
            key={st.area}
            className="as-btn ys-danger"
            onClick={async () => {
              const ok = await ask({
                title: `Destroy ${areaLabel(st.area)}?`,
                body: `All three prescience markers advance ${st.rank} step${st.rank === 1 ? '' : 's'} (its rank). Do this only once the settlement has actually fallen on the table.`,
                ok: 'Destroy settlement',
                danger: true,
              });
              if (ok)
                commit(destroySettlement(s, st.area), {
                  headline: 'Settlement destroyed',
                  text: `${areaLabel(st.area)} — all prescience +${st.rank}`,
                });
            }}
          >
            💥 {areaLabel(st.area)} ({st.rank})
          </button>
        ))}
      </div>

      {(() => {
        const t = atreidesFigureTally(s);
        return (
          <p className={`ts-budget${t.over.length > 0 ? ' over' : ''}`}>
            Your figures on the board: Reg {t.board.regular}/{t.max.regular} · Elite {t.board.elite}/{t.max.elite} · Fedaykin {t.board.special_elite}/{t.max.special_elite}
            {t.over.length > 0 ? ' — ⚠ more than the box contains; fix a legion' : ' ✓'}
          </p>
        );
      })()}

      <h3 className="ys-h"><Icon name="log" size={15} /> Your Planning cards <span className="sheet-hint">(reference — resolve on the board)</span></h3>
      <select className="ts-select" value={cardRef} onChange={(e) => setCardRef(e.target.value)}>
        <option value="">— look up a card —</option>
        <optgroup label="House Atreides">
          {HOUSE_ATREIDES_CARDS.slice().sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).map((c) => (
            <option key={c.id} value={c.id}>{c.name}{c.id.endsWith('_a') ? ' (Wormsigns)' : c.id.endsWith('_b') ? ' (Elites)' : c.id.endsWith('_c') ? ' (Vehicles)' : ''}</option>
          ))}
        </optgroup>
        <optgroup label="Fremen Ally">
          {FREMEN_ALLY_CARDS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
            <option key={c.id} value={c.id}>{c.name}{(c.copies ?? 1) > 1 ? ` ×${c.copies}` : ''}</option>
          ))}
        </optgroup>
      </select>
      {refCard && <p className="ys-cardtext">{refCard.text}</p>}
    </>
  );
}

/** Your roll by result (optional): enter it, fix it, or stop tracking results. */
function RollRow({ game }: { game: Game }) {
  const { s } = game;
  const [editing, setEditing] = useState(false);
  const left = Math.max(0, atreidesDicePool(s) - (s.atreidesDiceUsed ?? 0));
  const tracked = rollTracked(s);
  if (s.phase !== 'action_resolution') return null;
  return (
    <div className="ys-roll" data-testid="ys-roll">
      <span className="g-detail">
        {tracked ? <>Unused dice: <b>{rollSummary(s.atreidesRoll)}</b></> : 'Results not entered — the app only counts your dice.'}{' '}
        <RuleInfo id="atreides-roll" />
      </span>
      {editing ? (
        <RollEditor
          initial={s.atreidesRoll}
          total={left}
          onSave={(r) => {
            game.edit(setAtreidesRoll(s, r), 'Atreides roll');
            setEditing(false);
          }}
          onSkip={() => setEditing(false)}
          skipLabel="Cancel"
        />
      ) : (
        <div className="dc-actions">
          <button type="button" className="as-btn" data-testid="ys-roll-edit" disabled={left === 0} onClick={() => setEditing(true)}>
            {tracked ? 'Edit roll' : 'Enter my roll'}
          </button>
          {tracked && (
            <button type="button" className="as-btn" onClick={() => game.edit(clearAtreidesRoll(s), 'Atreides roll')}>
              Stop tracking results
            </button>
          )}
        </div>
      )}
    </div>
  );
}
