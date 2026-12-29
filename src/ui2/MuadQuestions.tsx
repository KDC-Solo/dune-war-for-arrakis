// Muad'Dib: the questions the bot's turn stops at. Each one asks for something only the table knows
// (a token's hidden side, a roll, a choice of yours) and hands the answer back.

import { useState, type ReactNode } from 'react';
import type { Legion, UnitType } from '../engine/state';
import { unitCount } from '../engine/state';
import { combatDiceDiscardBanned } from '../engine/imperiumBans';
import { ATREIDES_PLANNING_CARDS } from '../engine/atreidesCards';
import type { GameState } from '../engine/state';
import type { Ask } from '../engine/muaddib/table';
import { legionChange } from '../engine/muaddib/describe';
import { PRESCIENCE_MARKERS } from '../engine/victory';
import { PowerName, PrescienceName } from './Markers';
import { areaLabel } from '../engine/describeArea';
import { specialHitValue } from '../engine/storms';
import { AreaRef } from './refs';
import { ObjectiveInputs, completeObjective, useObjectiveDraft } from './ObjectiveInputs';
import { RuleInfo } from './RuleInfo';
import { RollRow } from './BattleScreen';
import type { RawRoll } from '../engine/combatRoll';

const cardName = (id: string) => ATREIDES_PLANNING_CARDS.find((c) => c.id === id)?.name ?? id;
const NO_ROLL: RawRoll = { hits: 0, shields: 0, specials: 0 };
const sum = (r: RawRoll) => r.hits + r.shields + r.specials;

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
  const n = q.discards.length;
  const botRow = <RollRow side="atreides" who="Bot" title={`Atreides · ${q.botDice} dice`} roll={bot} max={q.botDice} onChange={setBot} />;
  const yourRow = <RollRow side="harkonnen" who="Your" title={`Harkonnen · ${q.yourDice}${most > q.yourDice ? `–${most}` : ''} dice`} roll={you} max={most} onChange={setYou} />;
  return (
    <div className="bs-panel" data-testid="mq-battle">
      {n > 0 && <p className="bs-note">The bot discards {q.discards.map(cardName).join(', ')} for {n} more di{n === 1 ? 'e' : 'ce'} (counted below).</p>}
      <p className="bs-note">Roll <b>{q.botDice}</b> Atreides and <b>{q.yourDice}</b> Harkonnen dice, then enter the results: <RuleInfo id="battle-dice" /></p>
      {(most > q.yourDice || noCards || q.yourCap < 6 || q.surprise) && <p className="bs-note bs-hintline">
        {most > q.yourDice && <>You may roll 1 more die for each Planning card you discard, up to {most}. </>}
        {noCards && <>The <PowerName power="landsraad" /> Ban stops you discarding cards for dice. <RuleInfo id="imperium-bans" /> </>}
        {q.yourCap < 6 && <>Battle Language: you roll at most {q.yourCap} dice this round. <RuleInfo id="battle-language" /> </>}
        {q.surprise && <>Surprise attack: the attacker gets 1 extra ✴ Special this round — the app adds it, so enter only the dice. <RuleInfo id="muad-surprise" /> </>}
      </p>}
      {q.attacker === 'atreides' ? <>{botRow}{yourRow}</> : <>{yourRow}{botRow}</>}
      <Actions>
        {!(okBot && okYou) && <span className="sheet-hint">Enter {!okBot ? `all ${q.botDice} Atreides dice` : `at least ${q.yourDice} Harkonnen dice`}.</span>}
        <button type="button" className="g-primary" disabled={!okBot || !okYou} onClick={() => onAnswer({ bot, you })}>Apply round</button>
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
    <div className="bs-panel" data-testid="mq-losses">
      <p className="mq-text">Your legion takes <b>{q.hits} Hit{q.hits === 1 ? '' : 's'}</b>. {own ? 'Set what survives:' : 'Suggested losses:'} <RuleInfo id="harkonnen-hits" /></p>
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
          <span className="sheet-hint">{gone ? 'The whole legion is lost.' : `This takes ${taken} of ${q.hits} Hits. An Elite or Sardaukar replaced by a Regular is 1 Hit.`}</span>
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

const Choices = ({ text, options, onAnswer }: { text: ReactNode; options: { label: string; show?: ReactNode; value: unknown; main?: boolean }[]; onAnswer: (a: unknown) => void }) => (
  <>
    <p className="mq-text">{text}</p>
    <div className="dc-actions">
      {options.map((o) => <button key={o.label} type="button" className={o.main ? 'g-primary' : 'as-btn'} onClick={() => onAnswer(o.value)}>{o.show ?? o.label}</button>)}
    </div>
  </>
);

/** Questions that belong to a battle: they show on the battle screen, not in the panel. Choosing where
 *  a legion retreats needs the map, so that one stays in the panel. */
export const inBattle = (q: Ask | null): boolean => !!q && (q.kind === 'battle' || q.kind === 'losses' || (q.kind === 'yesno' && /attacking|retreat|advance/i.test(q.text)));

export function Question({ q, s, onAnswer }: { q: Ask; s: GameState; onAnswer: (a: unknown) => void }) {
  switch (q.kind) {
    case 'token': case 'hkTokens': return <Units q={q} onAnswer={onAnswer} />;
    case 'roll': return <RollQuestion q={q} s={s} onAnswer={onAnswer} />;
    case 'battle': return <BattleQuestion q={q} s={s} onAnswer={onAnswer} />;
    case 'losses': return <Losses q={q} onAnswer={onAnswer} />;
    case 'objective': return <ObjectiveQuestion onAnswer={onAnswer} />;
    case 'rank':
      return <Choices text={<>Flip the sietch token in <AreaRef id={q.area} />. What is its rank?</>} options={[1, 2, 3].map((n) => ({ label: `Rank ${n}`, value: n }))} onAnswer={onAnswer} />;
    case 'station':
      return <Choices text={<>The bot takes the Ecological Testing Station in <AreaRef id={q.area} />. Flip it: which marker does it advance? <RuleInfo id="testing-station" /></>} options={PRESCIENCE_MARKERS.map((m, i) => ({ label: m.label, show: <PrescienceName i={i} />, value: i }))} onAnswer={onAnswer} />;
    case 'wormsign':
      return <Choices text={<>Flip the wormsign in <AreaRef id={q.area} />. What does it show? <RuleInfo id="wormsign-flip" /></>} options={[{ label: 'Sand', value: 'sand' }, { label: 'Sandworm', value: 'sandworm' }, { label: 'Burrowing worm', value: 'burrowing' }]} onAnswer={onAnswer} />;
    case 'retreat':
      return <Choices text={<>The bot retreats from <AreaRef id={q.area} />. You choose where it goes: tap a marked area or pick one here. <RuleInfo id="muad-retreat" /></>} options={q.options.map((a) => ({ label: areaLabel(a), value: a }))} onAnswer={onAnswer} />;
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
