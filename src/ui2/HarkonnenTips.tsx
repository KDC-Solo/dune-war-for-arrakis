// "Beating the Harkonnen" in the More sheet: each tip opens to its points and its rules' ⓘ buttons.

import { HARKONNEN_TIPS } from '../engine/harkonnenTips';
import { RULES } from '../engine/ruleRefs';
import { RuleInfo } from './RuleInfo';

export function HarkonnenTips() {
  return (
    <div className="tips" data-testid="hk-tips">
      {HARKONNEN_TIPS.map((t, i) => (
        <details key={t.title} className="tip" data-testid={`hk-tip-${i + 1}`}>
          <summary>{t.title}</summary>
          <ul>
            {t.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <span className="tip-rules">
            <span>Rules:</span>
            {t.rules.map((id) => (
              <RuleInfo key={id} id={id} label={RULES[id].title} />
            ))}
          </span>
        </details>
      ))}
      <p className="sheet-hint">
        Tips, not rules. When the AI has several options that meet its criteria, the rulebook has the
        Harkonnen take the one best for them, and the app does that for you. <RuleInfo id="mahdi-picks" />
      </p>
    </div>
  );
}
