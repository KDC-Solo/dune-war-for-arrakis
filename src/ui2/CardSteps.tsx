// Ordered effect steps of a planning card / leader special, badged auto (engine) vs you (board).
// Shared by the Turn sheet's card picker and the Mentat directive.

import { createContext, useContext, useState } from 'react';
import { RuleInfo } from './RuleInfo';
import type { CardFight, EffectStep } from '../engine/effectSteps';
import type { GameState } from '../engine/state';
import { actionText } from '../engine/cardChoices';
import { areaLabel } from '../ui/describeAction';
import { AreaRefs, AzRef } from './refs';

/** Name suffixes that tell the three Rage Overcame Shaddam IV variants apart. */
export const RAGE: Record<string, string> = {
  rage_overcame_shaddam_iv_a: ' (+4 Regulars)',
  rage_overcame_shaddam_iv_b: ' (+2 Sardaukar)',
  rage_overcame_shaddam_iv_c: ' (Surprise)',
};

/** Opens the battle screen for an attack a card orders; `settled` runs once its result is applied. */
export const FightContext = createContext<(f: CardFight, settled: () => void) => void>(() => {});

/** After a card or special is applied: hold what comes `next` until the attack it orders is fought
 *  (or skipped). Closing the battle screen comes back here, so the attack can't get lost. */
export function useCardFight(s: GameState) {
  const startFight = useContext(FightContext);
  const [pending, setPending] = useState<{ fight: CardFight; next: () => void } | null>(null);
  const after = (steps: readonly EffectStep[], next: () => void) => {
    const fight = steps.find((st) => st.fight)?.fight;
    if (fight) setPending({ fight, next });
    else next();
  };
  const done = () => {
    setPending(null);
    pending?.next();
  };
  const a = pending?.fight.action;
  const panel = pending && a && (
    <div data-testid="card-fight">
      <p className="mp-label">
        <b>Now fight it:</b> {actionText(a)}.{pending.fight.surprise && ' It is a surprise attack.'}{' '}
        <RuleInfo id="harkonnen-cease" label="attack rules" />
        {a.kind === 'attack_sietch' && a.useOrnithopter && <RuleInfo id="troop-transport" />}
      </p>
      {s.wormsigns.some((w) => w.area === a.attacker) && (
        <p className="sheet-hint">First flip the wormsign in {areaLabel(a.attacker)}: tap the area.</p>
      )}
      <div className="dc-actions">
        <button type="button" className="as-btn" onClick={done}>Skip the attack</button>
        <button type="button" className="g-primary dc-battle" onClick={() => startFight(pending.fight, done)}>⚔ To battle</button>
      </div>
    </div>
  );
  return { after, panel };
}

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
