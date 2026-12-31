// "If you can, you choose" (p37): a list of the options the Harkonnen criteria rate the same. The
// first is what the app shows now; picking another replaces it.

import { useMemo, useState } from 'react';
import type { GameState } from '../engine/state';
import { RuleInfo } from './RuleInfo';
import type { Choice } from '../engine/equalChoices';

export function EqualChoice<C extends Choice>({ id, options, onPick, note }: { id: string; options: readonly C[]; onPick: (c: C) => void; note?: React.ReactNode }) {
  if (options.length < 2) return null;
  return (
    <div className="equal-choice" data-testid="equal-choice">
      <label className="mp-label" htmlFor={id}>
        <b>You choose:</b> the rules allow any of these <RuleInfo id="mahdi-picks" />
      </label>
      <select id={id} className="ts-select" value={0} onChange={(e) => onPick(options[Number(e.target.value)])}>
        {options.map((o, i) => (
          <option key={o.label + i} value={i}>{o.label}</option>
        ))}
      </select>
      {note && <p className="sheet-hint">{note}</p>}
    </div>
  );
}

/** What the player chose for one card or special (`what`), and the state that decides with it. */
export function usePrefer(s: GameState, what: string) {
  const [chosen, setChosen] = useState<{ what: string; prefer: string[] }>({ what, prefer: [] });
  const prefer = chosen.what === what ? chosen.prefer : NONE;
  const at = useMemo(() => ({ ...s, prefer }), [s, prefer]);
  return { at, prefer, setPrefer: (p: string[]) => setChosen({ what, prefer: p }) };
}
const NONE: string[] = [];
