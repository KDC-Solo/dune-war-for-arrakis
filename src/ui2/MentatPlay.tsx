// Draw-and-play queues for the Harkonnen planning decks. The player picks each drawn card in
// turn and the engine resolves it exactly like the Turn sheet's card picker (auto steps +
// discard / no effect).
//  - Mentat directive (solo p40): 2 cards, alternating decks from the top of the discard pile.
//  - Thufir Hawat / Gaius Helen Mohiam specials (solo p42): 3 cards from one deck.
//  - "Then, play 1 Planning card" on a card adds one more draw from the other deck (p40).

import { useMemo, useState } from 'react';
import {
  resolveCardPlay,
  commitCardPlay,
  mentatStartDeck,
  otherHarkonnenDeck,
  playMoreCount,
  type HarkonnenDeck,
} from '../engine/cardEffects';
import type { GameState } from '../engine/state';
import { cardById, HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS } from '../engine/planningCards';
import { RuleInfo } from './RuleInfo';
import { EqualChoice, usePrefer } from './EqualChoice';
import { cardChoices } from '../engine/equalChoices';
import { CardSteps, RAGE, useCardFight } from './CardSteps';
import type { Game } from './useGame';

const DECKS: Record<HarkonnenDeck, { label: string; cards: typeof HOUSE_HARKONNEN_CARDS }> = {
  house_harkonnen: { label: 'House Harkonnen', cards: HOUSE_HARKONNEN_CARDS },
  corrino_ally: { label: 'Corrino Ally', cards: CORRINO_ALLY_CARDS },
};

const byName = (cards: typeof HOUSE_HARKONNEN_CARDS) => cards.slice().sort((a, b) => a.name.localeCompare(b.name));

/** One draw: a fixed deck, or 'alt' = the other deck from the last card drawn (p40). */
export type Draw = HarkonnenDeck | 'alt';

export function CardQueue({
  game,
  draws,
  title,
  lastDeck: initialLast = null,
  onFirstCommit,
  onDone,
}: {
  game: Game;
  draws: Draw[];
  /** Log headline prefix, e.g. "Mentat card". */
  title: string;
  /** Deck of the card that queued these draws (for 'alt'). */
  lastDeck?: HarkonnenDeck | null;
  /** Folded into the first card's commit (e.g. spend the leader card that drew them). */
  onFirstCommit?: (s: GameState) => GameState;
  onDone: () => void;
}) {
  const { s, commit } = game;
  // Fixed when the queue opens so card 1's own discard doesn't shift the suggestion.
  const [startDeck] = useState<HarkonnenDeck>(() => mentatStartDeck(s));
  const [queue, setQueue] = useState<Draw[]>(draws);
  const [done, setDone] = useState(0);
  const [lastDeck, setLastDeck] = useState<HarkonnenDeck | null>(initialLast);
  const [sel, setSel] = useState('');
  const fight = useCardFight(s);
  const index = done + 1;
  const total = done + queue.length;
  const head = queue[0] ?? 'alt';
  const expected: HarkonnenDeck = head === 'alt' ? (lastDeck ? otherHarkonnenDeck(lastDeck) : startDeck) : head;
  const order: HarkonnenDeck[] = [expected, otherHarkonnenDeck(expected)];
  const { at, prefer, setPrefer } = usePrefer(s, sel);
  const resolution = useMemo(() => (sel ? resolveCardPlay(sel, at) : null), [sel, at]);
  const choices = useMemo(() => (sel ? cardChoices(s, sel, prefer) : []), [sel, s, prefer]);
  const autoCount = resolution?.steps.filter((st) => st.auto).length ?? 0;
  const more = resolution ? playMoreCount(resolution) : 0;

  const finish = (noEffect: boolean) => {
    if (!resolution) return;
    const deck = cardById(sel)?.deck as HarkonnenDeck;
    const base = done === 0 && onFirstCommit ? onFirstCommit(at) : at;
    commit(commitCardPlay(base, sel, { noEffect }), {
      headline: `${title} ${index}/${total}${noEffect ? ' — no effect' : ''}`,
      text: noEffect ? `${resolution.name} → Reinforcements deck` : resolution.name,
      note: !noEffect && autoCount > 0 ? `${autoCount} auto step${autoCount === 1 ? '' : 's'} applied` : undefined,
    });
    setSel('');
    const rest = [...(noEffect ? [] : Array<Draw>(more).fill('alt')), ...queue.slice(1)];
    fight.after(noEffect ? [] : resolution.steps, () => {
      if (rest.length === 0) {
        onDone();
        return;
      }
      setQueue(rest);
      setDone(done + 1);
      setLastDeck(deck);
    });
  };
  if (fight.panel) return <div className="mentat-play">{fight.panel}</div>;

  return (
    <div className="mentat-play">
      <label className="mp-label" htmlFor="mentat-card">
        Card {index} of {total} — draw from <b>{DECKS[expected].label}</b>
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
          <EqualChoice id="equal-mentat" options={choices} onPick={(c) => setPrefer(c.prefer)} />
          <div className="dc-actions">
            <button className="as-btn" onClick={() => finish(true)}>No effect → Reinforcements</button>
            <RuleInfo id="no-effect-card" />
            <button className="g-primary" onClick={() => finish(false)}>
              {autoCount > 0 ? `Apply ${autoCount} auto step${autoCount === 1 ? '' : 's'}` : 'Done — card resolved'}
              {index < total || more > 0 ? ` → card ${index + 1}` : ''}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/** Mentat directive: draw 2, alternating decks (p40). */
export function MentatPlay({ game, onDone }: { game: Game; onDone: () => void }) {
  return <CardQueue game={game} draws={['alt', 'alt']} title="Mentat card" onDone={onDone} />;
}
