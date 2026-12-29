// Secret Objective entry: the 3 target scores printed on the Atreides' secret card, one per
// prescience marker (Kwisatz Haderach / Sand Dwellers / Jihad). Shared by the guided setup and
// the round-1 start panel so the app knows the Atreides win condition from the first turn.

import { useState } from 'react';
import { PRESCIENCE_MARKERS, type PrescienceTriple } from '../engine/victory';
import { PrescienceName } from './Markers';

export function ObjectiveInputs({
  value,
  onChange,
}: {
  value: (number | null)[];
  onChange: (next: (number | null)[]) => void;
}) {
  return (
    <div className="obj-inputs" data-testid="objective-inputs">
      {PRESCIENCE_MARKERS.map((m, i) => (
        <label key={m.key} className={`obj-input ${m.color}`}>
          <PrescienceName i={i} />
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={10}
            aria-label={`${m.label} target`}
            placeholder="?"
            value={value[i] ?? ''}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => {
              const next = [...value];
              const n = e.target.value === '' ? null : Math.max(0, Math.min(10, Number(e.target.value)));
              next[i] = n;
              onChange(next);
            }}
          />
        </label>
      ))}
    </div>
  );
}

/** The three targets as a triple, or null until every one is a positive number. */
export function completeObjective(v: (number | null)[]): PrescienceTriple | null {
  return v.length === 3 && v.every((n) => n != null && n >= 1) ? (v as PrescienceTriple) : null;
}

/** Local draft state for the inputs, seeded from a saved objective. */
export function useObjectiveDraft(saved: PrescienceTriple | null | undefined) {
  return useState<(number | null)[]>(() => (saved ? [...saved] : [null, null, null]));
}
