// Phase panels rendered inside the guide slot: vehicles (where to place), desert hazards
// (wormsigns + storms), and Spice Must Flow. Each keeps the "one next action" ethos — a short
// summary and a single spice CTA, engine-applied.

import { useEffect, useMemo, useState } from 'react';
import { AREAS } from '../engine/board';
import { wormsignPlacementAreas, wormsignsToDiscard, placeWormsigns } from '../engine/wormsigns';
import { stormTargets, stormHits, resolveCoriolisStorms, type StormDice, type StormOutcome } from '../engine/storms';
import { resolveSpiceHarvesting, totalHarvesterSpice } from '../engine/spiceMustFlow';
import { SUPREMACY_WIN } from '../engine/round';
import { HarvestingSectorRef } from './RoundGlance';
import type { ImperiumPower } from '../engine/state';
import { Icon } from './icons';
import { Marked, POWER_NAME, PowerMark } from './Markers';
import { RuleInfo } from './RuleInfo';
import { EqualChoice } from './EqualChoice';
import { vehicleChoices } from '../engine/equalChoices';
import type { Game } from './useGame';
import { AreaRef, AreaRefs, AzRef } from './refs';
import { areaLabel } from '../engine/describeArea';

export function VehiclesPanel({ game }: { game: Game }) {
  const { s, edit } = game;
  const [prefer, setPrefer] = useState<string[]>([]);
  const choices = useMemo(() => (s.muad ? [] : vehicleChoices(s, prefer)), [s, prefer]);
  const harvesters = s.vehicles.filter((v) => v.type === 'harvester');
  const zones = s.vehicles.filter((v) => v.type !== 'harvester');
  return (
    <div className="pp">
      {s.targetSietchId && (
        <div className="pp-row pp-tactical" data-testid="round-tactical">
          <Icon name="objective" size={16} />
          <span>
            <b>Tactical cards (faceup):</b> target sietch <AreaRef id={s.targetSietchId} />
            {s.harvestingSector && (
              <>
                {' '}· harvesting in{' '}
                <HarvestingSectorRef sector={s.harvestingSector} />
              </>
            )}
            . The Harkonnen march on the target all round.
          </span>
          <RuleInfo id="target-sietch" />
        </div>
      )}
      <div className="pp-row" data-testid="round-draws">
        <Icon name="mentat" size={16} />
        <span>
          <b>Start-of-round cards:</b> draw 1 House Atreides + 1 Fremen Ally Planning card into your
          hand; draw and reveal 2 Prescience cards faceup; put 1 Corrino Ally + 1 House Harkonnen card
          facedown on the reinforcements deck (now <b>{s.decks.reinforcements}</b>).
        </span>
        <RuleInfo id="round-start-draws" />
      </div>
      {harvesters.length > 0 && (
        <div className="pp-row">
          <Icon name="harvester" size={16} />
          <span><AreaRefs ids={harvesters.map((v) => v.location)} /></span>
        </div>
      )}
      {zones.length > 0 && (
        <div className="pp-row">
          <Icon name="ornithopter" size={16} />
          <span>
            {zones.map((v, i) => (
              <span key={i}>
                {i > 0 && ' · '}
                {v.type === 'ornithopter' ? 'Ornithopter' : 'Carryall'}: <AzRef id={v.location} />
              </span>
            ))}
          </span>
        </div>
      )}
      <EqualChoice
        id="equal-vehicles"
        options={choices}
        onPick={(c) => { setPrefer(c.prefer); edit({ ...s, vehicles: c.vehicles }, 'Vehicles: your choice of place'); }}
        note="Pick again to change more of them."
      />
      {s.vehicles.length === 0 && <div className="pp-row">No vehicles this round.</div>}
    </div>
  );
}

export function HazardsPanel({ game, onReady, onMarks }: { game: Game; onReady?: (ready: boolean) => void; onMarks?: (areas: string[]) => void }) {
  const { s, commit } = game;
  const place = useMemo(() => wormsignPlacementAreas(s), [s]);
  const discard = useMemo(() => wormsignsToDiscard(s), [s]);
  const targets = useMemo(() => stormTargets(s), [s]);
  const [step, setStep] = useState<'signs' | 'resolve' | 'storms'>('signs');
  // Result of the last "Apply storms": what to change on the physical board, per legion.
  const [report, setReport] = useState<StormOutcome[] | null>(null);
  useEffect(() => {
    setStep('signs');
    setReport(null);
  }, [s.round, s.phase]);
  // The phase is finished once the storms are applied (or there is nothing for them to hit) —
  // until then the guide's "Hazards done" stays a secondary button so the next step leads.
  const hazardsDone = report != null || (step === 'storms' && targets.length === 0);
  useEffect(() => onReady?.(hazardsDone), [hazardsDone, onReady]);
  // The areas this step's instruction names, marked on the map.
  const markKey =
    step === 'signs'
      ? [...discard, ...place].join('|')
      : step === 'resolve'
        ? s.wormsigns.map((w) => w.area).join('|')
        : report
          ? ''
          : targets.map((t) => t.area).join('|');
  useEffect(() => {
    onMarks?.(markKey ? [...new Set(markKey.split('|'))] : []);
  }, [markKey, onMarks]);
  useEffect(() => () => onMarks?.([]), [onMarks]);

  if (step === 'signs') {
    const nothing = place.length === 0 && discard.length === 0;
    return (
      <div className="pp">
        <div className="pp-row"><Icon name="wormsign" size={16} />
          <span>
            {discard.length > 0 && <>Discard: <AreaRefs ids={discard} />. </>}
            {place.length > 0 && <>Place: <AreaRefs ids={place} />.</>}
            {nothing && 'No wormsigns to discard or place.'}
          </span>
        </div>
        <button
          className="g-primary"
          onClick={() => {
            const applied = nothing ? s : placeWormsigns(s).state;
            if (!nothing) commit(applied, { headline: 'Wormsigns', text: `−${discard.length} / +${place.length}` });
            setStep(applied.wormsigns.length > 0 ? 'resolve' : 'storms');
          }}
        >
          {!nothing ? 'Apply wormsigns →' : s.wormsigns.length > 0 ? 'Resolve signs →' : 'Continue to storms →'}
        </button>
      </div>
    );
  }

  if (step === 'resolve') {
    const signs = s.wormsigns.map((w) => w.area);
    return (
      <div className="pp">
        <div className="pp-row"><Icon name="wormsign" size={16} />
          <span className="pp-text">
            Flip every wormsign on the physical board{signs.length > 0 ? ':' : '.'}
            <RuleInfo id="wormsign-flip" />
          </span>
        </div>
        {signs.length > 0 && (
          <ul className="pp-list">
            {[...new Set(signs)].map((a) => <li key={a}><AreaRef id={a} /></li>)}
          </ul>
        )}
        <ul className="pp-legend">
          <li><b>Sand</b> — false alarm.</li>
          <li><b>Sandworm</b> — tap the area → “Sandworm appears”. <RuleInfo id="carryall-save" label="carryall" /></li>
          <li><b>Burrowing worm</b> — counts only in deep desert.</li>
          <li>At most 4 signs become worms; discard the rest.</li>
        </ul>
        <button
          className="g-primary"
          onClick={() => {
            const n = s.wormsigns.length;
            if (n > 0)
              commit(
                { ...s, wormsigns: [], decks: { ...s.decks, wormsignPool: s.decks.wormsignPool + n } },
                { headline: 'Wormsigns resolved', text: `${n} sign${n === 1 ? '' : 's'} shuffled back into the pool` },
              );
            setStep('storms');
          }}
        >
          Signs resolved → storms
        </button>
      </div>
    );
  }

  if (report) return <StormReport report={report} />;
  return <StormRoller game={game} onApplied={setReport} />;
}

export function StormReport({ report }: { report: StormOutcome[] }) {
  return (
      <div className="pp" data-testid="storm-report">
        <div className="pp-row"><Icon name="storm" size={16} />
          <span><b>Storms applied</b> — make these changes on the table:</span>
        </div>
        {report.map((o) => (
          <div key={o.legionIndex} className="pp-storm pp-storm-report">
            <span className="pp-storm-name">
              <AreaRef id={o.area} />{' '}
              <em>
                {o.swords} ⚔ + {o.specials} ✴ = {o.hits} hit{o.hits === 1 ? '' : 's'}
              </em>
            </span>
            {o.steps.length === 0 ? (
              <span className="pp-hits">No change.</span>
            ) : (
              <ul className="pp-list">
                {o.steps.map((st, i) => <li key={i}>{st}</li>)}
                {o.eliminated && <li><b>Legion wiped out</b> — clear the area.</li>}
              </ul>
            )}
          </div>
        ))}
        <p className="sheet-hint">Each legion's storm is rolled once per round — continue when the table matches.</p>
      </div>
    );
}

/** Roll Coriolis storms for every exposed Harkonnen legion (p20) — Desert Hazards, or a card
 *  such as Grandmother of a Storm ("Roll for Coriolis Storms following the regular rules"). */
export function StormRoller({ game, onApplied, headline = 'Coriolis storms' }: { game: Game; onApplied: (o: StormOutcome[]) => void; headline?: string }) {
  const { s, commit } = game;
  const targets = useMemo(() => stormTargets(s), [s]);
  const [dice, setDice] = useState<Record<number, StormDice>>({});
  const get = (i: number) => dice[i] ?? { swords: 0, specials: 0 };
  if (targets.length === 0) return <div className="pp"><div className="pp-row"><Icon name="storm" size={16} /><span>No Harkonnen legions are exposed to storms. <RuleInfo id="storms" /></span></div></div>;

  return (
    <div className="pp">
      <div className="pp-row" data-testid="storm-howto">
        <Icon name="storm" size={16} />
        <span>
          <b>Roll 2 Combat dice for each legion below</b> ({targets.length} legion{targets.length === 1 ? '' : 's'}, one at a time) and
          enter the swords and ✴ you get — blanks count as nothing. Each sword is 1 hit; each ✴ is 2 hits in
          deep desert, 1 in desert, 0 on plateau or minor erg.
        </span>
      </div>
      {targets.map((t) => {
        const d = get(t.legionIndex);
        const hits = stormHits(t.area, d, s);
        return (
          <div key={t.legionIndex} className="pp-storm">
            <span className="pp-storm-name"><AreaRef id={t.area} /> <em>({t.deep ? 'deep' : t.terrain}, ✴={t.specialHitValue})</em></span>
            {(['swords', 'specials'] as const).map((k) => (
              <label key={k} className="bs-count">
                {k}
                <span className="mini-stepper">
                  <button type="button" aria-label={`${k} −1`} disabled={d[k] <= 0} onClick={() => setDice({ ...dice, [t.legionIndex]: { ...d, [k]: d[k] - 1 } })}>−</button>
                  <b>{d[k]}</b>
                  <button type="button" aria-label={`${k} +1`} disabled={d.swords + d.specials >= 2} onClick={() => setDice({ ...dice, [t.legionIndex]: { ...d, [k]: d[k] + 1 } })}>+</button>
                </span>
              </label>
            ))}
            <span className={`pp-hits${hits > 0 ? ' hot' : ''}`}>{hits} hit{hits === 1 ? '' : 's'}</span>
          </div>
        );
      })}
      <button
        className="g-primary"
        onClick={() => {
          const { state, outcomes } = resolveCoriolisStorms(s, (t) => get(t.legionIndex));
          const changes = outcomes
            .filter((o) => o.steps.length > 0)
            .map((o) => `${areaLabel(o.area)}: ${o.steps.join('; ')}${o.eliminated ? ' (wiped out)' : ''}`);
          commit(state, {
            headline,
            text: `${targets.length} legion${targets.length === 1 ? '' : 's'} weathered the storm`,
            note: changes.length > 0 ? changes.join(' · ') : 'No casualties',
          });
          setDice({});
          onApplied(outcomes);
        }}
      >
        Apply storms
      </button>
      <RuleInfo id="storms" />
    </div>
  );
}

export function SpicePanel({ game, onReady }: { game: Game; onReady?: (ready: boolean) => void }) {
  const { s, commit } = game;
  const harvesters = useMemo(
    () => s.vehicles.filter((v) => v.type === 'harvester').map((v) => ({ deep: !!AREAS[v.location]?.deep })),
    [s.vehicles],
  );
  const auto = useMemo(() => totalHarvesterSpice(harvesters), [harvesters]);
  const [collected, setCollected] = useState(auto);
  // Once applied, the panel shows what to change on the table instead of the form, so the
  // harvest can't be spent twice. Cleared when the round or phase moves on.
  const [report, setReport] = useState<string[] | null>(null);
  useEffect(() => setReport(null), [s.round, s.phase]);
  useEffect(() => onReady?.(report != null), [report, onReady]);
  useEffect(() => {
    if (!report) setCollected(auto);
  }, [auto, report]);
  const outcome = useMemo(
    () => resolveSpiceHarvesting(s.spice.markers, collected, s.spice.spiceReserve),
    [s.spice.markers, s.spice.spiceReserve, collected],
  );

  if (report) {
    return (
      <div className="pp" data-testid="spice-report">
        <div className="pp-row">
          <Icon name="spice" size={16} />
          <span><b>Harvest applied</b> — make these changes on The Spice Must Flow board:</span>
          <RuleInfo id="spice-harvest" />
        </div>
        <ul className="pp-list">
          {report.map((line, i) => <li key={i}><Marked>{line}</Marked></li>)}
        </ul>
      </div>
    );
  }

  const apply = () => {
    const lines: string[] = [];
    if (harvesters.length > 0)
      lines.push(`Remove all ${harvesters.length} harvester${harvesters.length === 1 ? '' : 's'} from the board.`);
    lines.push(`Spend ${collected + s.spice.spiceReserve} spice (${collected} harvested${s.spice.spiceReserve ? ' + 1 from the reserve' : ''}).`);
    for (const p of Object.keys(s.spice.markers) as ImperiumPower[]) {
      const before = s.spice.markers[p];
      const after = outcome.markers[p];
      const ban = outcome.activeBans.includes(p) ? ' — its Ban is active until the next harvest' : '';
      lines.push(
        after < before
          ? `${POWER_NAME[p]} marker: move UP 1 step (row ${before} → ${after}).`
          : after > before
            ? `${POWER_NAME[p]} marker: move DOWN 1 step (row ${before} → ${after})${ban}.`
            : `${POWER_NAME[p]} marker: stays on row ${before}${ban}.`,
      );
    }
    lines.push(outcome.reserve ? 'Put 1 spice in the reserve.' : 'The spice reserve is empty.');
    if (outcome.supremacyGained) lines.push(`Advance the Supremacy marker ${outcome.supremacyGained} step.`);
    commit(
      {
        ...s,
        vehicles: s.vehicles.filter((v) => v.type !== 'harvester'),
        spice: { ...s.spice, markers: outcome.markers, spiceReserve: outcome.reserve, activeBans: outcome.activeBans },
        tracks: { ...s.tracks, supremacy: Math.min(SUPREMACY_WIN, s.tracks.supremacy + outcome.supremacyGained) },
      },
      {
        headline: 'The spice flowed',
        text: `Spent ${collected + s.spice.spiceReserve}; reserve ${outcome.reserve}${outcome.supremacyGained ? `; supremacy +${outcome.supremacyGained}` : ''}`,
        note: lines.join(' '),
      },
    );
    setReport(lines);
  };

  return (
    <div className="pp">
      <div className="pp-row">
        <Icon name="spice" size={16} />
        <RuleInfo id="spice-harvest" />
        <label className="bs-count pp-spice">
          Spice collected
          <span className="mini-stepper">
            <button type="button" disabled={collected <= 0} onClick={() => setCollected(collected - 1)}>−</button>
            <b>{collected}</b>
            <button type="button" onClick={() => setCollected(collected + 1)}>+</button>
          </span>
        </label>
        <span className="pp-markers">
          {(Object.keys(s.spice.markers) as ImperiumPower[]).map((p) => {
            const before = s.spice.markers[p];
            const after = outcome.markers[p];
            return (
              <span key={p} className={`pp-marker${outcome.activeBans.includes(p) ? ' ban' : ''}`}>
                <PowerMark power={p} /> {POWER_NAME[p]}: {after < before ? `▲ up to row ${after}` : after > before ? `▼ down to row ${after}` : `stays on row ${after}`}{outcome.activeBans.includes(p) && ', Ban'}
              </span>
            );
          })}
        </span>
      </div>
      <button className="g-primary" onClick={apply}>
        Apply harvest →
      </button>
    </div>
  );
}
