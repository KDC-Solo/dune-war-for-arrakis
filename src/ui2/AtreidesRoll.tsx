// Enter (or correct) your Atreides action dice by result — so the turn menu offers only what your
// dice allow (rulebook p17–18). Used at the start of the action phase in the guide, and in the
// You sheet to fix a mistake. See engine/atreidesDice.ts.

import { useState } from 'react';
import type { ActionResult } from '../engine/state';
import {
  ATREIDES_FACES,
  ATREIDES_SLOTS_PER_RESULT,
  FACE_NAME,
  rollCount,
  rollProblem,
  rollTotal,
  type AtreidesRoll,
} from '../engine/atreidesDice';
import { Icon } from './icons';
import { RuleInfo } from './RuleInfo';

export function RollEditor({
  initial,
  total,
  onSave,
  onSkip,
  skipLabel = 'Skip — just count dice',
  saveLabel = 'Save my roll',
}: {
  initial?: AtreidesRoll;
  /** How many dice the roll must hold (your unused dice). */
  total: number;
  onSave: (r: AtreidesRoll) => void;
  onSkip?: () => void;
  skipLabel?: string;
  saveLabel?: string;
}) {
  const [r, setR] = useState<AtreidesRoll>(initial ?? {});
  const problem = rollProblem(r, total);
  const bump = (f: ActionResult, d: number) => setR({ ...r, [f]: Math.max(0, rollCount(r, f) + d) });
  return (
    <div className="roll-editor" data-testid="roll-editor">
      <div className="roll-faces">
        {ATREIDES_FACES.map((f) => (
          <div key={f} className="roll-face">
            <span className="roll-name"><Icon name={f} size={16} /> {FACE_NAME[f]}</span>
            <span className="mini-stepper">
              <button type="button" aria-label={`${FACE_NAME[f]} −1`} disabled={rollCount(r, f) <= 0} onClick={() => bump(f, -1)}>−</button>
              <b data-testid={`roll-${f}`}>{rollCount(r, f)}</b>
              <button
                type="button"
                aria-label={`${FACE_NAME[f]} +1`}
                disabled={rollCount(r, f) >= ATREIDES_SLOTS_PER_RESULT || rollTotal(r) >= total}
                onClick={() => bump(f, 1)}
              >+</button>
            </span>
          </div>
        ))}
      </div>
      <span className="g-detail">
        {problem ?? `${total} ${total === 1 ? 'die' : 'dice'} — ready.`} Max {ATREIDES_SLOTS_PER_RESULT} per result; a House die counts as any result. <RuleInfo id="atreides-roll" />
      </span>
      <div className="dc-actions">
        {onSkip && <button type="button" className="as-btn" data-testid="roll-skip" onClick={onSkip}>{skipLabel}</button>}
        <button type="button" className="g-primary" data-testid="roll-save" disabled={!!problem} onClick={() => onSave(r)}>{saveLabel}</button>
      </div>
    </div>
  );
}
