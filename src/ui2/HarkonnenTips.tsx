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
        Tips, not rules. When several options meet the Harkonnen criteria equally well, you choose, and you
        may pick the one that hurts them most: look for “You choose” on their turn. <RuleInfo id="mahdi-picks" />
      </p>
    </div>
  );
}
