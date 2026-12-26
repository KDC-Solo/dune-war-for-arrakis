// Ordered effect steps of a planning card / leader special, badged auto (engine) vs you (board).
// Shared by the Turn sheet's card picker and the Mentat directive.

import { RuleInfo } from './RuleInfo';
import type { EffectStep } from '../engine/effectSteps';
import { AreaRefs, AzRef } from './refs';

/** Name suffixes that tell the three Rage Overcame Shaddam IV variants apart. */
export const RAGE: Record<string, string> = {
  rage_overcame_shaddam_iv_a: ' (+4 Regulars)',
  rage_overcame_shaddam_iv_b: ' (+2 Sardaukar)',
  rage_overcame_shaddam_iv_c: ' (Surprise)',
};

export function CardSteps({ steps }: { steps: readonly EffectStep[] }) {
  return (
    <ol className="ts-steps">
      {steps.map((st, i) => (
        <li key={i} className={st.auto ? 'auto' : 'manual'}>
          <span className="ts-badge">{st.auto ? 'auto' : 'you'}</span>
          {st.text}
          {st.groundLocations && st.groundLocations.length > 0 && <> — <AreaRefs ids={st.groundLocations} /></>}
          {st.airLocations && st.airLocations.length > 0 && (
            <> — {st.airLocations.map((z, zi) => (
              <span key={z}>{zi > 0 && ', '}<AzRef id={z} /></span>
            ))}</>
          )}
          {st.text.includes('is destroyed — nothing can be placed') && <RuleInfo id="settlement-gone" />}
        </li>
      ))}
    </ol>
  );
}
