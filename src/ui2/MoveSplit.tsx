// Steppers for moving only part of a legion: how many of each unit, tokens and leaders go.
// Leaders can't travel alone (they ride with at least 1 unit or token).

import type { Legion } from '../engine/state';
import type { MovePick } from './AreaSheet';

export function MoveSplit({ legion, pick, onChange }: { legion: Legion; pick: MovePick; onChange: (p: MovePick) => void }) {
  const hk = legion.faction === 'harkonnen';
  type Row = { key: string; label: string; max: number; value: number; set: (n: number) => MovePick };
  const all: Row[] = [
    { key: 'regular', label: 'Regular', max: legion.units.regular, value: pick.move.units.regular, set: (n) => ({ ...pick, move: { ...pick.move, units: { ...pick.move.units, regular: n } } }) },
    { key: 'elite', label: 'Elite', max: legion.units.elite, value: pick.move.units.elite, set: (n) => ({ ...pick, move: { ...pick.move, units: { ...pick.move.units, elite: n } } }) },
    { key: 'special_elite', label: hk ? 'Sardaukar' : 'Fedaykin', max: legion.units.special_elite, value: pick.move.units.special_elite, set: (n) => ({ ...pick, move: { ...pick.move, units: { ...pick.move.units, special_elite: n } } }) },
    { key: 'tokens', label: 'Tokens', max: legion.deploymentTokens, value: pick.move.deploymentTokens, set: (n) => ({ ...pick, move: { ...pick.move, deploymentTokens: n } }) },
    { key: 'leaders', label: 'Leaders', max: legion.leaders.length, value: pick.move.leaderIndices.length, set: (n) => ({ ...pick, move: { ...pick.move, leaderIndices: legion.leaders.map((_, i) => i).slice(0, n) } }) },
  ];
  const rows = all.filter((r) => r.max > 0);
  const moving = pick.move.units.regular + pick.move.units.elite + pick.move.units.special_elite + pick.move.deploymentTokens;
  const total = legion.units.regular + legion.units.elite + legion.units.special_elite + legion.deploymentTokens;
  if (total + legion.leaders.length <= 1) return null;
  return (
    <div className="move-split" data-testid="move-split">
      <span className="ms-lbl">{moving === total && pick.move.leaderIndices.length === legion.leaders.length ? 'Whole legion' : 'Part of it'}:</span>
      {rows.map((r) => (
        <span key={r.key} className="ms-row">
          {r.label}
          <span className="mini-stepper">
            <button type="button" aria-label={`Move ${r.label} −1`} disabled={r.value <= 0} onClick={() => onChange(r.set(r.value - 1))}>−</button>
            <b>{r.value}</b>
            <button type="button" aria-label={`Move ${r.label} +1`} disabled={r.value >= r.max} onClick={() => onChange(r.set(r.value + 1))}>+</button>
          </span>
        </span>
      ))}
      {moving === 0 && <span className="ms-warn">Pick at least 1 unit — leaders can't move alone.</span>}
    </div>
  );
}
