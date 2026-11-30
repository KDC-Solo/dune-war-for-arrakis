// Mentat directive (solo p40): the Harkonnen draw 2 planning cards and play them immediately,
// alternating decks. The player picks each drawn card in turn — card 1, then card 2 — and the
// engine resolves it exactly like the Turn sheet's card picker (auto steps + discard / no effect).

import { useMemo, useState } from 'react';
import {
  resolveCardPlay,
  commitCardPlay,
  mentatStartDeck,
  otherHarkonnenDeck,
  type HarkonnenDeck,
} from '../engine/cardEffects';
import { cardById, HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS } from '../engine/planningCards';
import { RuleInfo } from './RuleInfo';
import { CardSteps, RAGE } from './CardSteps';
import type { Game } from './useGame';

const DECKS: Record<HarkonnenDeck, { label: string; cards: typeof HOUSE_HARKONNEN_CARDS }> = {
  house_harkonnen: { label: 'House Harkonnen', cards: HOUSE_HARKONNEN_CARDS },
  corrino_ally: { label: 'Corrino Ally', cards: CORRINO_ALLY_CARDS },
};

const byName = (cards: typeof HOUSE_HARKONNEN_CARDS) => cards.slice().sort((a, b) => a.name.localeCompare(b.name));

export function MentatPlay({ game, onDone }: { game: Game; onDone: () => void }) {
  const { s, commit } = game;
  // Fixed when the directive opens so card 1's own discard doesn't shift the suggestion.
  const [startDeck] = useState<HarkonnenDeck>(() => mentatStartDeck(s));
  const [firstDeck, setFirstDeck] = useState<HarkonnenDeck | null>(null);
  const [sel, setSel] = useState('');
  const index = firstDeck ? 2 : 1;
  const expected = firstDeck ? otherHarkonnenDeck(firstDeck) : startDeck;
  const order: HarkonnenDeck[] = [expected, otherHarkonnenDeck(expected)];
  const resolution = useMemo(() => (sel ? resolveCardPlay(sel, s) : null), [sel, s]);
  const autoCount = resolution?.steps.filter((st) => st.auto).length ?? 0;

  const finish = (noEffect: boolean) => {
    if (!resolution) return;
    const deck = cardById(sel)?.deck as HarkonnenDeck;
    commit(commitCardPlay(s, sel, { noEffect }), {
      headline: `Mentat card ${index}/2${noEffect ? ' — no effect' : ''}`,
      text: noEffect ? `${resolution.name} → Reinforcements deck` : resolution.name,
      note: !noEffect && autoCount > 0 ? `${autoCount} auto step${autoCount === 1 ? '' : 's'} applied` : undefined,
    });
    setSel('');
    if (index === 1) setFirstDeck(deck);
    else onDone();
  };

  return (
    <div className="mentat-play">
      <label className="mp-label" htmlFor="mentat-card">
        Card {index} of 2 — draw from <b>{DECKS[expected].label}</b>
        <RuleInfo id="mentat" />
      </label>
      <select id="mentat-card" className="ts-select" value={sel} onChange={(e) => setSel(e.target.value)}>
        <option value="">— which card did you draw? —</option>
        {order.map((d) => (
          <optgroup key={d} label={d === expected ? `${DECKS[d].label} (this draw)` : DECKS[d].label}>
            {byName(DECKS[d].cards).map((c) => (
              <option key={c.id} value={c.id}>{c.name}{RAGE[c.id] ?? ''}</option>
            ))}
          </optgroup>
        ))}
      </select>
      {resolution && (
        <>
          <CardSteps steps={resolution.steps} />
          <div className="dc-actions">
            <button className="as-btn" onClick={() => finish(true)}>No effect → Reinforcements</button>
            <RuleInfo id="no-effect-card" />
            <button className="g-primary" onClick={() => finish(false)}>
              {autoCount > 0 ? `Apply ${autoCount} auto step${autoCount === 1 ? '' : 's'}` : 'Done — card resolved'}
              {index === 1 ? ' → card 2' : ''}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
