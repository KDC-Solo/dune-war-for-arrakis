// Which figures a legion of yours loses to Hits: a suggestion you can take or change (rulebook p26).

import { useState, type ReactNode } from 'react';
import type { Legion } from '../engine/state';
import { unitCount } from '../engine/state';
import { lossesMatch } from '../engine/combat';
import { legionChange } from '../engine/muaddib/describe';
import type { RuleId } from '../engine/ruleRefs';
import { RuleInfo } from './RuleInfo';

export function Stepper({ label, value, max = 9, min = 0, onChange }: { label: string; value: number; max?: number; min?: number; onChange: (n: number) => void }) {
  return (
    <span className="mini-stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`${label} −1`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <b>{value}</b>
      <button type="button" aria-label={`${label} +1`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}
export function Counts({ rows }: { rows: { label: string; value: number; max?: number; onChange: (n: number) => void; aria?: string }[] }) {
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

const named = (x: Legion) => x.leaders.filter((y) => y.kind === 'named').map((y) => y.name);
const generic = (x: Legion) => x.leaders.filter((y) => y.kind === 'generic').length;

export function Losses({ legion, hits, suggested, freeRegulars, rule, lead, actions, onTake }: {
  legion: Legion;
  hits: number;
  suggested: Legion;
  /** Regular figures left to replace an Elite with. */
  freeRegulars?: number;
  rule: RuleId;
  /** Instead of "Your legion takes N Hits." */
  lead?: ReactNode;
  /** More buttons, before "Take these losses". */
  actions?: ReactNode;
  onTake: (after: Legion) => void;
}) {
  const [own, setOwn] = useState<Legion | null>(null);
  const l = own ?? suggested;
  const gone = unitCount(l) === 0;
  const fits = !own || lossesMatch(legion, l, hits, freeRegulars);
  const set = (p: Partial<Legion>) => setOwn({ ...l, ...p });
  const special = legion.faction === 'harkonnen' ? 'Sardaukar' : 'Fedaykin';
  return (
    <>
      <p className="mq-text">{lead ?? <>Your legion takes <b>{hits} Hit{hits === 1 ? '' : 's'}</b>.</>} {own ? 'Set what survives:' : 'Suggested losses:'} <RuleInfo id={rule} /></p>
      {!own ? (
        <ul className="pp-list">{legionChange(legion, suggested, legion.faction === 'harkonnen' ? 'muad' : 'none', freeRegulars).map((x, i) => <li key={i}>{x.text}</li>)}</ul>
      ) : (
        <>
          <Counts
            rows={[
              { label: 'Regular', value: l.units.regular, max: legion.units.regular + legion.units.elite + legion.units.special_elite, onChange: (n) => set({ units: { ...l.units, regular: n } }) },
              { label: 'Elite', value: l.units.elite, max: legion.units.elite, onChange: (n) => set({ units: { ...l.units, elite: n } }) },
              { label: special, value: l.units.special_elite, max: legion.units.special_elite, onChange: (n) => set({ units: { ...l.units, special_elite: n } }) },
              { label: legion.faction === 'harkonnen' ? 'Bashar' : 'Naib', value: generic(l), max: generic(legion), onChange: (n) => set({ leaders: [...legion.leaders.filter((x) => x.kind === 'generic').slice(0, n), ...l.leaders.filter((x) => x.kind === 'named')] }) },
            ]}
          />
          {named(legion).length > 0 && (
            <div className="as-chips" role="group" aria-label="Named Leaders that survive">
              {legion.leaders.filter((x) => x.kind === 'named').map((x) => {
                const on = named(l).includes(x.name);
                return <button key={x.name} type="button" aria-pressed={on} className={`as-chip${on ? ' on' : ''}`} onClick={() => set({ leaders: on ? l.leaders.filter((y) => y.name !== x.name) : [...l.leaders, x] })}>{x.name}</button>;
              })}
            </div>
          )}
          <span className="sheet-hint">
            {fits ? (gone ? 'The whole legion is lost.' : `This takes exactly ${hits} Hit${hits === 1 ? '' : 's'}.`) : `This is not ${hits} Hit${hits === 1 ? '' : 's'}. A Regular or a Leader removed is 1 Hit, an Elite or ${special} replaced by a Regular is 1 Hit.`}
          </span>
        </>
      )}
      <div className="dc-actions">
        {actions}
        <button type="button" className="as-btn" onClick={() => setOwn(own ? null : suggested)}>{own ? 'Use the suggestion' : 'Choose others'}</button>
        <button type="button" className="g-primary" disabled={!fits} onClick={() => onTake(gone ? { ...l, leaders: [] } : l)}>Take these losses</button>
      </div>
    </>
  );
}
