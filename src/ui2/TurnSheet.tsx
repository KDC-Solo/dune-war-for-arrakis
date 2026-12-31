// Turn sheet — this round at a glance, the imperium markers, the Harkonnen reserve, and
// planning-card / named-leader special resolution (auto steps applied by the engine).

import { useMemo, useState } from 'react';
import { SOLO_BANS } from '../engine/imperiumBans';
import type { ImperiumPower, UnitType } from '../engine/state';
import { availability, BOTTOM_ROW, harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { harkonnenFigureTally } from '../engine/figureBudget';
import { resolveCardPlay, commitCardPlay, playMoreCount, type HarkonnenDeck } from '../engine/cardEffects';
import { HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS, cardById } from '../engine/planningCards';
import { NAMED_LEADERS } from '../engine/leaders';
import { harkonnenGainsBeneGesserit, smfDieSetAside } from '../engine/victory';
import { DASHBOARD_SLOTS } from '../engine/state';
import { leaderStatus, enterPlay, type LeaderStatus } from '../engine/leaderEntry';

const LEADER_STATUS: Record<LeaderStatus, string> = {
  pool: 'in the pool',
  board: 'on the board',
  tank: 'regeneration tank',
  removed: 'removed from the game',
  out: 'not in play yet',
};
import { Icon } from './icons';
import { POWERS, POWER_NAME, PowerName } from './Markers';
import { RuleInfo } from './RuleInfo';
import type { Game } from './useGame';
import { AreaRef } from './refs';
import { CardSteps, RAGE, useCardFight } from './CardSteps';
import { CardQueue } from './MentatPlay';
import { EqualChoice, usePrefer } from './EqualChoice';
import { cardChoices } from '../engine/equalChoices';
import { leaderCardReady } from '../engine/leaderEffects';
import { LeaderSpecialPlay } from './LeaderSpecialPlay';
import { RegenTank } from './RegenTank';
import { tankSlots, TANK_SIZE } from '../engine/regenTank';

const UNITS: { key: UnitType; label: string }[] = [
  { key: 'regular', label: 'Regular' },
  { key: 'elite', label: 'Elite' },
  { key: 'special_elite', label: 'Sardaukar' },
];

export interface ReserveDeployPick {
  units: Record<UnitType, number>;
  leader: string | null;
}

export function TurnSheet({ game, onStartDeploy }: { game: Game; onStartDeploy?: (pick: ReserveDeployPick) => void }) {
  const { s, commit, edit } = game;
  const avail = useMemo(() => availability(s.spice.markers), [s.spice.markers]);
  const [sel, setSel] = useState('');
  const tally = useMemo(() => harkonnenFigureTally(s), [s]);
  const [dep, setDep] = useState<Record<UnitType, number>>({ regular: 0, elite: 0, special_elite: 0 });
  const [depLeader, setDepLeader] = useState('');
  const depTotal = dep.regular + dep.elite + dep.special_elite;
  const fight = useCardFight(s);
  const { at, prefer, setPrefer } = usePrefer(s, sel);
  const resolution = useMemo(() => (sel.startsWith('card:') ? resolveCardPlay(sel.slice(5), at) : null), [sel, at]);
  const choices = useMemo(() => (sel.startsWith('card:') ? cardChoices(s, sel.slice(5), prefer) : []), [sel, s, prefer]);
  // "Then, play 1 Planning card" on the card just played: draw the next one from the other deck.
  const [followUp, setFollowUp] = useState<{ deck: HarkonnenDeck; from: string } | null>(null);
  const autoCount = resolution?.steps.filter((st) => st.auto).length ?? 0;
  const r = s.harkonnenReserve;

  const setMarker = (key: ImperiumPower, value: number) => {
    const markers = { ...s.spice.markers, [key]: Math.max(1, Math.min(5, value)) };
    edit({ ...s, spice: { ...s.spice, markers, activeBans: withBan(key, markers[key] >= BOTTOM_ROW || (s.spice.markers[key] < BOTTOM_ROW && s.spice.activeBans.includes(key))) } }, 'Imperium markers');
  };
  const withBan = (key: ImperiumPower, on: boolean) => POWERS.map((p) => p.id).filter((p) => (p === key ? on : s.spice.activeBans.includes(p)));
  const setReserve = (key: UnitType, value: number) =>
    edit({ ...s, harkonnenReserve: { ...r, units: { ...r.units, [key]: Math.max(0, Math.min(16, value)) } } }, 'Harkonnen reserve');

  return (
    <>
      <h2><Icon name="leadership" size={18} /> Harkonnen — this round</h2>
      <div className="kv2">
        <span><Icon name="mentat" size={16} /> Dice</span>
        <b>
          {s.harkonnenDiceUsed ?? 0}/{harkonnenDiceAvailable(s)} used
          <span className="mini-stepper ts-dicefix">
            <button
              type="button"
              aria-label="Dice used −1"
              disabled={(s.harkonnenDiceUsed ?? 0) <= 0}
              // Un-spending a die also frees its dashboard slot, or the reroll rule would keep
              // blocking that face (the slots fill from harkonnenSpentFaces, not the counter).
              onClick={() => edit({ ...s, harkonnenDiceUsed: (s.harkonnenDiceUsed ?? 0) - 1, harkonnenSpentFaces: (s.harkonnenSpentFaces ?? []).slice(0, -1) }, 'Dice used')}
            >−</button>
            <button
              type="button"
              aria-label="Dice used +1"
              onClick={() => edit({ ...s, harkonnenDiceUsed: (s.harkonnenDiceUsed ?? 0) + 1 }, 'Dice used')}
            >+</button>
          </span>
        </b>
        <span><Icon name="deployment" size={16} /> Dashboard</span>
        <b data-testid="hk-spent">
          {(s.harkonnenSpentFaces ?? []).length === 0
            ? 'no dice spent'
            : (['leadership', 'strategy', 'deployment', 'mentat', 'house'] as const)
                .map((f) => ({ f, n: (s.harkonnenSpentFaces ?? []).filter((x) => x === f).length }))
                .filter(({ n }) => n > 0)
                .map(({ f, n }) => `${f[0].toUpperCase()}${f.slice(1)} ${n}/${DASHBOARD_SLOTS.harkonnen[f]}`)
                .join(' · ')}{' '}
          <RuleInfo id="reroll" />
        </b>
        <span><Icon name="harvester" size={16} /> Vehicles</span>
        <b>{avail.harvesters}·{avail.ornithopters}·{avail.carryalls}</b>
        <span><Icon name="objective" size={16} /> Target</span>
        <b>{s.targetSietchId ? <AreaRef id={s.targetSietchId} /> : '—'} <RuleInfo id="target-sietch" /></b>
        <span><Icon name="ban" size={16} /> Bans</span>
        <b>{s.spice.activeBans.length ? <span className="mk-list">{s.spice.activeBans.map((p) => <PowerName key={p} power={p} />)}</span> : 'none'} <RuleInfo id="imperium-bans" /></b>
      </div>

      <h3 className="ys-h"><Icon name="spice" size={15} /> Imperium markers <span className="sheet-hint">(row 1 top, row 5 bottom)</span></h3>
      <div className="as-tools">
        {POWERS.map(({ id: key }) => (
          <div key={key} className="bs-count">
            <PowerName power={key} />
            <span className="mini-stepper">
              <button type="button" aria-label={`${POWER_NAME[key]} row −1`} disabled={s.spice.markers[key] <= 1} onClick={() => setMarker(key, s.spice.markers[key] - 1)}>−</button>
              <b>{s.spice.markers[key]}</b>
              <button type="button" aria-label={`${POWER_NAME[key]} row +1`} disabled={s.spice.markers[key] >= 5} onClick={() => setMarker(key, s.spice.markers[key] + 1)}>+</button>
            </span>
            <button
              type="button"
              className="as-btn ban-tog"
              aria-pressed={s.spice.activeBans.includes(key)}
              aria-label={`${POWER_NAME[key]} Ban`}
              disabled={s.spice.markers[key] >= BOTTOM_ROW && s.spice.activeBans.includes(key)}
              onClick={() => edit({ ...s, spice: { ...s.spice, activeBans: withBan(key, !s.spice.activeBans.includes(key)) } }, 'Imperium Bans')}
            >
              {s.spice.activeBans.includes(key) ? 'Ban active' : 'No Ban'}
            </button>
          </div>
        ))}
      </div>
      {s.spice.activeBans.map((p) => <p key={p} className="sheet-hint"><PowerName power={p} /> Ban: {SOLO_BANS[p]}</p>)}

      <h3 className="ys-h"><Icon name="token" size={15} /> Harkonnen reserve</h3>
      <div className="as-tools">
        {UNITS.map(({ key, label }) => (
          <label key={key} className="bs-count">
            {label}
            <span className="mini-stepper">
              <button type="button" disabled={r.units[key] <= 0} onClick={() => setReserve(key, r.units[key] - 1)}>−</button>
              <b>{r.units[key]}</b>
              <button type="button" onClick={() => setReserve(key, r.units[key] + 1)}>+</button>
            </span>
          </label>
        ))}
        <label className="bs-count" title="12 minus the facedown Harkonnen tokens on the board — set automatically">
          Tokens in pool
          <span className="mini-stepper">
            <b>{r.deploymentTokens}</b>
            <RuleInfo id="garrison" />
          </span>
        </label>
        <label className="bs-count">
          Bashars
          <span className="mini-stepper">
            <button type="button" disabled={r.bashars <= 0} onClick={() => edit({ ...s, harkonnenReserve: { ...r, bashars: r.bashars - 1 } }, 'Harkonnen reserve')}>−</button>
            <b>{r.bashars}</b>
            <button type="button" onClick={() => edit({ ...s, harkonnenReserve: { ...r, bashars: r.bashars + 1 } }, 'Harkonnen reserve')}>+</button>
          </span>
        </label>
      </div>
      <h3 className="ys-h"><Icon name="mentat" size={15} /> Gain a Bene Gesserit token <RuleInfo id="bene-gesserit" /></h3>
      <p className="sheet-hint">
        {smfDieSetAside(s)
          ? `A die is set aside on The Spice Must Flow board: it joins this round's Harkonnen dice (${harkonnenDiceAvailable(s)} → ${harkonnenDiceAvailable(s) + 1}).`
          : 'No die is set aside on The Spice Must Flow board: Supremacy advances 1 step instead.'}
      </p>
      <div className="as-tools">
        <button
          className="as-btn"
          data-testid="hk-bene-gesserit"
          onClick={() =>
            commit(harkonnenGainsBeneGesserit(s), {
              headline: 'Bene Gesserit',
              text: smfDieSetAside(s) ? 'SMF die → Harkonnen dice this round' : 'No die set aside — supremacy +1',
            })
          }
        >
          {smfDieSetAside(s) ? 'Take the die' : 'Supremacy +1'}
        </button>
      </div>

      <h3 className="ys-h"><Icon name="leader" size={15} /> Named leaders <RuleInfo id="leader-entry" /></h3>
      <ul className="ts-leaders" data-testid="hk-leaders">
        {NAMED_LEADERS.map((l) => {
          const st = leaderStatus(s, l.name);
          const spent = (st === 'pool' || st === 'board') && (s.harkonnenSpentLeaders ?? []).includes(l.name);
          return (
            <li key={l.name}>
              <span>{l.name} <span className="sheet-hint">· {l.slot}</span></span>
              <span className="sheet-hint">
                {LEADER_STATUS[st]}
                {st === 'tank' && (() => {
                  const i = tankSlots(s, 'harkonnen').indexOf(l.name);
                  return i >= 0 ? ` · slot ${i + 1} of ${TANK_SIZE.harkonnen}` : '';
                })()}
                {spent ? ' · card spent this round' : ''}
              </span>
              {st === 'out' && (
                <button
                  type="button"
                  className="as-btn"
                  onClick={() => commit(enterPlay(s, l.name), { headline: `${l.name} enters play`, text: l.name === 'Feyd-Rautha' ? 'Beast Rabban removed from the game' : '' })}
                >
                  Enters play
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <h3 className="ys-h"><Icon name="leader" size={15} /> Regeneration Tank</h3>
      <RegenTank game={game} faction="harkonnen" />
      <p className={`ts-budget${tally.over.length > 0 ? ' over' : ''}`}>
        Figures (board + reserve): Reg {tally.total.regular}/{tally.max.regular} · Elite {tally.total.elite}/{tally.max.elite} · Sardaukar {tally.total.special_elite}/{tally.max.special_elite}
        {tally.over.length > 0
          ? ' — ⚠ more than the box contains; fix a legion or the reserve'
          : ' ✓'}
      </p>

      {onStartDeploy && (
        <>
          <h3 className="ys-h"><Icon name="deployment" size={15} /> Deploy from the reserve <span className="sheet-hint">(keeps totals in sync)</span></h3>
          <div className="as-tools">
            {UNITS.map(({ key, label }) => (
              <label key={key} className="bs-count">
                {label}
                <span className="mini-stepper">
                  <button type="button" aria-label={`Deploy ${label} −1`} disabled={dep[key] <= 0} onClick={() => setDep({ ...dep, [key]: dep[key] - 1 })}>−</button>
                  <b>{dep[key]}</b>
                  <button type="button" aria-label={`Deploy ${label} +1`} disabled={dep[key] >= r.units[key]} onClick={() => setDep({ ...dep, [key]: dep[key] + 1 })}>+</button>
                </span>
              </label>
            ))}
            <select className="ts-select ts-depleader" value={depLeader} onChange={(e) => setDepLeader(e.target.value)}>
              <option value="">no leader</option>
              {r.bashars > 0 && <option value="Bashar">Bashar (generic)</option>}
              {r.namedLeaders.map((n) => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <button
              type="button"
              className="g-primary"
              disabled={depTotal === 0 && !depLeader}
              onClick={() => {
                onStartDeploy({ units: dep, leader: depLeader || null });
                setDep({ regular: 0, elite: 0, special_elite: 0 });
                setDepLeader('');
              }}
            >
              Choose where →
            </button>
          </div>
        </>
      )}

      <h3 className="ys-h"><Icon name="log" size={15} /> Play a card or leader special <RuleInfo id="mahdi-picks" /> <RuleInfo id="card-draws" label="draws" /></h3>
      <select className="ts-select" value={sel} onChange={(e) => setSel(e.target.value)}>
        <option value="">— choose —</option>
        <optgroup label="House Harkonnen">
          {HOUSE_HARKONNEN_CARDS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
            <option key={c.id} value={`card:${c.id}`}>{c.name}{RAGE[c.id] ?? ''}</option>
          ))}
        </optgroup>
        <optgroup label="Corrino Ally">
          {CORRINO_ALLY_CARDS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
            <option key={c.id} value={`card:${c.id}`}>{c.name}{RAGE[c.id] ?? ''}</option>
          ))}
        </optgroup>
        <optgroup label="Named-leader specials">
          {NAMED_LEADERS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((l) => (
            <option key={l.name} value={`leader:${l.name}`}>
              {l.name} ({l.slot}){leaderCardReady(s, l.name) ? '' : ' — card not available'}
            </option>
          ))}
        </optgroup>
      </select>
      {sel.startsWith('leader:') && (
        <LeaderSpecialPlay key={sel} game={game} leader={sel.slice(7)} onDone={() => setSel('')} />
      )}
      {fight.panel}
      {followUp && !fight.panel && (
        <>
          <p className="sheet-hint">{followUp.from} says “Then, play 1 Planning card”:</p>
          <CardQueue
            game={game}
            draws={['alt']}
            lastDeck={followUp.deck}
            title="Follow-up card"
            onDone={() => setFollowUp(null)}
          />
        </>
      )}
      {resolution && sel.startsWith('card:') && (
        <>
          <CardSteps steps={resolution.steps} />
          <EqualChoice id="equal-card" options={choices} onPick={(c) => setPrefer(c.prefer)} />
          <div className="as-tools">
            <button
              className="g-primary"
              onClick={() => {
                const id = sel.slice(5);
                commit(commitCardPlay(at, id), {
                  headline: 'Card played',
                  text: resolution.name,
                  note: autoCount > 0 ? `${autoCount} auto step${autoCount === 1 ? '' : 's'} applied` : undefined,
                });
                const deck = cardById(id)?.deck;
                if (playMoreCount(resolution) > 0 && (deck === 'house_harkonnen' || deck === 'corrino_ally'))
                  setFollowUp({ deck, from: resolution.name });
                setSel('');
                fight.after(resolution.steps, () => {});
              }}
            >
              {autoCount > 0 ? `Apply ${autoCount} auto step${autoCount === 1 ? '' : 's'}` : 'Done — card resolved'}
            </button>
            {sel.startsWith('card:') && (
              <button
                className="as-btn"
                onClick={() => {
                  commit(commitCardPlay(s, sel.slice(5), { noEffect: true }), {
                    headline: 'Card had no effect',
                    text: `${resolution.name} → Reinforcements deck`,
                  });
                  setSel('');
                }}
              >
                No effect → Reinforcements
              </button>
            )}
            {sel.startsWith('card:') && <RuleInfo id="no-effect-card" />}
            {sel === 'card:hawats_scheming' && <RuleInfo id="hawats-scheming" />}
          </div>
          {autoCount === 0 && <p className="sheet-hint">All steps are yours to resolve on the board.</p>}
        </>
      )}
    </>
  );
}
