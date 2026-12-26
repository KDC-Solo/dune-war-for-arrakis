// Muad'Dib: the questions the bot's turn stops at. Each one asks for something only the table knows
// (a token's hidden side, a roll, a choice of yours) and hands the answer back.

import { useState, type ReactNode } from 'react';
import type { Legion, UnitType } from '../engine/state';
import { unitCount } from '../engine/state';
import { combatDiceDiscardBanned } from '../engine/imperiumBans';
import { ATREIDES_PLANNING_CARDS } from '../engine/atreidesCards';
import type { GameState } from '../engine/state';
import type { Ask } from '../engine/muaddib/table';
import { legionChange, legionText } from '../engine/muaddib/describe';
import { PRESCIENCE_MARKERS } from '../engine/victory';
import { areaLabel } from '../engine/describeArea';
import { specialHitValue } from '../engine/storms';
import { AreaRef } from './refs';
import { ObjectiveInputs, completeObjective, useObjectiveDraft } from './ObjectiveInputs';
import { RuleInfo } from './RuleInfo';

const cardName = (id: string) => ATREIDES_PLANNING_CARDS.find((c) => c.id === id)?.name ?? id;
type Roll = { hits: number; shields: number; specials: number };
const NO_ROLL: Roll = { hits: 0, shields: 0, specials: 0 };
const sum = (r: Roll) => r.hits + r.shields + r.specials;

export function Stepper({ label, value, max = 9, min = 0, onChange }: { label: string; value: number; max?: number; min?: number; onChange: (n: number) => void }) {
  return (
    <span className="mini-stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`${label} −1`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <b>{value}</b>
      <button type="button" aria-label={`${label} +1`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}
function Counts({ rows }: { rows: { label: string; value: number; max?: number; onChange: (n: number) => void; aria?: string }[] }) {
  return (
    <div className="roll-faces">
      {rows.map((r) => (
        <div key={r.label} className="roll-face">
          <span className="roll-name">{r.label}</span>
          <Stepper label={r.aria ?? r.label} value={r.value} max={r.max} onChange={r.onChange} />
        </div>
      ))}
    </div>
  );
}
const Actions = ({ children }: { children: ReactNode }) => <div className="dc-actions">{children}</div>;

function Units({ q, onAnswer }: { q: Extract<Ask, { kind: 'token' | 'hkTokens' }>; onAnswer: (a: unknown) => void }) {
  const [u, setU] = useState<Record<UnitType, number>>({ regular: 0, elite: 0, special_elite: 0 });
  const [bashars, setBashars] = useState(0);
  const yours = q.kind === 'hkTokens';
  const none = u.regular + u.elite + u.special_elite === 0;
  return (
    <>
      <p className="mq-text">
        {yours ? <>Flip your {q.n} facedown token{q.n === 1 ? '' : 's'} in <AreaRef id={q.area} />. What do they show?</> : <>Flip one of the bot's facedown tokens in <AreaRef id={q.area} />. What does it show?</>}
      </p>
      <Counts
        rows={[
          { label: 'Regular', value: u.regular, onChange: (n) => setU({ ...u, regular: n }) },
          { label: 'Elite', value: u.elite, onChange: (n) => setU({ ...u, elite: n }) },
          { label: yours ? 'Sardaukar' : 'Fedaykin', value: u.special_elite, onChange: (n) => setU({ ...u, special_elite: n }) },
          ...(yours ? [{ label: 'Bashar', value: bashars, onChange: setBashars }] : []),
        ]}
      />
      <Actions><button type="button" className="g-primary" disabled={none} onClick={() => onAnswer(yours ? { units: u, bashars } : u)}>Continue</button></Actions>
    </>
  );
}

function RollQuestion({ q, s, onAnswer }: { q: Extract<Ask, { kind: 'roll' }>; s: GameState; onAnswer: (a: unknown) => void }) {
  const [r, setR] = useState(NO_ROLL);
  const left = q.dice - r.hits - r.specials;
  const worth = q.area ? specialHitValue(q.area, s) : null;
  return (
    <>
      <p className="mq-text">
        <b>{q.why}</b>{q.area && <> in <AreaRef id={q.area} /></>}: roll <b>{q.dice} Combat dice</b> for the bot. Enter the swords and Specials.
        {worth !== null && <> A Special counts {worth} Hit{worth === 1 ? '' : 's'} here.</>}
      </p>
      <Counts
        rows={[
          { label: 'Swords', value: r.hits, max: r.hits + left, onChange: (n) => setR({ ...r, hits: n }) },
          { label: 'Specials', value: r.specials, max: r.specials + left, onChange: (n) => setR({ ...r, specials: n }) },
        ]}
      />
      <Actions><button type="button" className="g-primary" onClick={() => onAnswer({ ...r, shields: left })}>Continue</button></Actions>
    </>
  );
}

function BattleQuestion({ q, s, onAnswer }: { q: Extract<Ask, { kind: 'battle' }>; s: GameState; onAnswer: (a: unknown) => void }) {
  const [bot, setBot] = useState(NO_ROLL);
  const [you, setYou] = useState(NO_ROLL);
  const noCards = combatDiceDiscardBanned(s.spice.activeBans);
  const most = noCards ? q.yourDice : q.yourCap;
  const okBot = sum(bot) === q.botDice;
  const okYou = sum(you) >= q.yourDice && sum(you) <= most;
  const rows = (who: string, r: Roll, set: (r: Roll) => void, max: number) =>
    ([['Swords', 'hits'], ['Shields', 'shields'], ['Specials', 'specials']] as const).map(([label, k]) => ({
      label, aria: `${who} ${label}`, value: r[k], max: r[k] + max - sum(r), onChange: (n: number) => set({ ...r, [k]: n }),
    }));
  const yourAttack = q.attacker === 'harkonnen';
  return (
    <div data-testid="mq-battle">
      <p className="mq-text">
        <b>{yourAttack ? 'Your attack on' : 'The bot attacks'} <AreaRef id={q.area} /></b>, combat round {q.round}
        {q.surprise && <> (Surprise Attack: the app adds the extra Special) <RuleInfo id="muad-surprise" /></>}
      </p>
      <div className="mq-side at">
        <b>Bot: roll {q.botDice} Combat dice</b>
        <span className="sheet-hint">{legionText(q.bot)}{q.discards.length > 0 && <> · it discards {q.discards.map(cardName).join(', ')} for {q.discards.length} more dice (counted)</>}</span>
        <Counts rows={rows('Bot', bot, setBot, q.botDice)} />
      </div>
      <div className="mq-side hk">
        <b>You: roll {q.yourDice} Combat dice</b>
        <span className="sheet-hint">
          {legionText(q.you)}
          {most > q.yourDice && <> · plus 1 die for each Planning card you discard, up to {most}</>}
          {noCards && <> · the Landsraad Ban stops you discarding cards for dice <RuleInfo id="imperium-bans" /></>}
          {q.yourCap < 6 && <> · Battle Language: at most {q.yourCap} dice for you this round <RuleInfo id="battle-language" /></>}
        </span>
        <Counts rows={rows('Your', you, setYou, most)} />
      </div>
      <Actions>
        {!(okBot && okYou) && <span className="sheet-hint">Enter {!okBot ? `the bot's ${q.botDice} dice` : `at least ${q.yourDice} of your dice`}.</span>}
        <button type="button" className="g-primary" disabled={!okBot || !okYou} onClick={() => onAnswer({ bot, you })}>Work out the Hits</button>
      </Actions>
    </div>
  );
}

const worthOf = (l: Legion) => l.units.regular + l.deploymentTokens + 2 * (l.units.elite + l.units.special_elite) + l.leaders.length;
function Losses({ q, onAnswer }: { q: Extract<Ask, { kind: 'losses' }>; onAnswer: (a: unknown) => void }) {
  const [own, setOwn] = useState<Legion | null>(null);
  const l = own ?? q.suggested;
  const named = (x: Legion) => x.leaders.filter((y) => y.kind === 'named').map((y) => y.name);
  const generic = (x: Legion) => x.leaders.filter((y) => y.kind === 'generic').length;
  const taken = worthOf(q.legion) - worthOf(l);
  const gone = unitCount(l) === 0;
  const set = (p: Partial<Legion>) => setOwn({ ...l, ...p });
  return (
    <div data-testid="mq-losses">
      <p className="mq-text">Your Legion takes <b>{q.hits} Hit{q.hits === 1 ? '' : 's'}</b>. {own ? 'Set what survives:' : 'Suggested losses:'} <RuleInfo id="harkonnen-hits" /></p>
      {!own ? (
        <ul className="pp-list">{legionChange(q.legion, q.suggested).map((x, i) => <li key={i}>{x.text}</li>)}</ul>
      ) : (
        <>
          <Counts
            rows={[
              { label: 'Regular', value: l.units.regular, max: q.legion.units.regular + q.legion.units.elite + q.legion.units.special_elite, onChange: (n) => set({ units: { ...l.units, regular: n } }) },
              { label: 'Elite', value: l.units.elite, max: q.legion.units.elite, onChange: (n) => set({ units: { ...l.units, elite: n } }) },
              { label: 'Sardaukar', value: l.units.special_elite, max: q.legion.units.special_elite, onChange: (n) => set({ units: { ...l.units, special_elite: n } }) },
              { label: 'Bashar', value: generic(l), max: generic(q.legion), onChange: (n) => set({ leaders: [...q.legion.leaders.filter((x) => x.kind === 'generic').slice(0, n), ...l.leaders.filter((x) => x.kind === 'named')] }) },
            ]}
          />
          {named(q.legion).length > 0 && (
            <div className="as-chips" role="group" aria-label="Named Leaders that survive">
              {q.legion.leaders.filter((x) => x.kind === 'named').map((x) => {
                const on = named(l).includes(x.name);
                return <button key={x.name} type="button" aria-pressed={on} className={`as-chip${on ? ' on' : ''}`} onClick={() => set({ leaders: on ? l.leaders.filter((y) => y.name !== x.name) : [...l.leaders, x] })}>{x.name}</button>;
              })}
            </div>
          )}
          <span className="sheet-hint">{gone ? 'The whole Legion is lost.' : `This takes ${taken} of ${q.hits} Hits. An Elite or Sardaukar replaced by a Regular is 1 Hit.`}</span>
        </>
      )}
      <Actions>
        <button type="button" className="as-btn" onClick={() => setOwn(own ? null : q.suggested)}>{own ? 'Use the suggestion' : 'Choose others'}</button>
        <button type="button" className="g-primary" disabled={!!own && !gone && taken !== q.hits} onClick={() => onAnswer(gone ? { ...l, leaders: [] } : l)}>Take these losses</button>
      </Actions>
    </div>
  );
}

function ObjectiveQuestion({ onAnswer }: { onAnswer: (a: unknown) => void }) {
  const [d, setD] = useObjectiveDraft(null);
  const done = completeObjective(d);
  return (
    <>
      <p className="mq-text">Draw another Secret Objective card for the bot and enter its 3 scores. Completing either one wins.</p>
      <ObjectiveInputs value={d} onChange={setD} />
      <Actions><button type="button" className="g-primary" disabled={!done} onClick={() => onAnswer(done)}>Continue</button></Actions>
    </>
  );
}

const Choices = ({ text, options, onAnswer }: { text: ReactNode; options: { label: string; value: unknown; main?: boolean }[]; onAnswer: (a: unknown) => void }) => (
  <>
    <p className="mq-text">{text}</p>
    <div className="dc-actions mq-choices">
      {options.map((o) => <button key={o.label} type="button" className={o.main ? 'g-primary' : 'as-btn'} onClick={() => onAnswer(o.value)}>{o.label}</button>)}
    </div>
  </>
);

export function Question({ q, s, onAnswer }: { q: Ask; s: GameState; onAnswer: (a: unknown) => void }) {
  switch (q.kind) {
    case 'token': case 'hkTokens': return <Units q={q} onAnswer={onAnswer} />;
    case 'roll': return <RollQuestion q={q} s={s} onAnswer={onAnswer} />;
    case 'battle': return <BattleQuestion q={q} s={s} onAnswer={onAnswer} />;
    case 'losses': return <Losses q={q} onAnswer={onAnswer} />;
    case 'objective': return <ObjectiveQuestion onAnswer={onAnswer} />;
    case 'rank':
      return <Choices text={<>Flip the Sietch token in <AreaRef id={q.area} />. What is its rank?</>} options={[1, 2, 3].map((n) => ({ label: `Rank ${n}`, value: n }))} onAnswer={onAnswer} />;
    case 'station':
      return <Choices text={<>The bot takes the Ecological Testing Station in <AreaRef id={q.area} />. Flip it: which marker does it advance? <RuleInfo id="testing-station" /></>} options={PRESCIENCE_MARKERS.map((m, i) => ({ label: `${m.label} (${m.color})`, value: i }))} onAnswer={onAnswer} />;
    case 'wormsign':
      return <Choices text={<>Flip the Wormsign in <AreaRef id={q.area} />. What does it show? <RuleInfo id="wormsign-flip" /></>} options={[{ label: 'Sand', value: 'sand' }, { label: 'Sandworm', value: 'sandworm' }, { label: 'Burrowing worm', value: 'burrowing' }]} onAnswer={onAnswer} />;
    case 'retreat':
      return <Choices text={<>The bot retreats from <AreaRef id={q.area} />. You choose where it goes: tap a marked Area or pick one here. <RuleInfo id="muad-retreat" /></>} options={q.options.map((a) => ({ label: areaLabel(a), value: a }))} onAnswer={onAnswer} />;
    case 'yesno':
      return (
        <Choices
          text={<>{q.text}{q.area && <> (<AreaRef id={q.area} />)</>} {/attacking|retreat/i.test(q.text) ? <RuleInfo id="muad-retreat" /> : /Carryall/.test(q.text) ? <RuleInfo id="carryall-save" /> : null}</>}
          options={[{ label: q.no ?? 'No', value: false }, { label: q.yes ?? 'Yes', value: true, main: true }]}
          onAnswer={onAnswer}
        />
      );
  }
}
