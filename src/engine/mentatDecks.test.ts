import { describe, it, expect } from 'vitest';
import { newGameState } from './newGame';
import { commitCardPlay, mentatStartDeck, otherHarkonnenDeck } from './cardEffects';
import { HOUSE_HARKONNEN_CARDS, CORRINO_ALLY_CARDS } from './planningCards';

describe('Mentat deck alternation (p40)', () => {
  it('starts with House Harkonnen when the discard pile is empty', () => {
    expect(mentatStartDeck(newGameState())).toBe('house_harkonnen');
  });

  it('starts with Corrino Ally when a House Harkonnen card is on top of the discards', () => {
    const s = commitCardPlay(newGameState(), HOUSE_HARKONNEN_CARDS[0].id);
    expect(s.lastHarkonnenDiscard).toBe('house_harkonnen');
    expect(mentatStartDeck(s)).toBe('corrino_ally');
  });

  it('starts with House Harkonnen when a Corrino card is on top', () => {
    const s = commitCardPlay(newGameState(), CORRINO_ALLY_CARDS[0].id);
    expect(mentatStartDeck(s)).toBe('house_harkonnen');
  });

  it('a no-effect card goes to Reinforcements and leaves the top discard unchanged', () => {
    const base = commitCardPlay(newGameState(), CORRINO_ALLY_CARDS[0].id);
    const s = commitCardPlay(base, HOUSE_HARKONNEN_CARDS[0].id, { noEffect: true });
    expect(s.lastHarkonnenDiscard).toBe('corrino_ally');
    expect(s.decks.reinforcements).toBe((base.decks.reinforcements ?? 0) + 1);
  });

  it('alternates decks between the two draws', () => {
    expect(otherHarkonnenDeck('house_harkonnen')).toBe('corrino_ally');
    expect(otherHarkonnenDeck('corrino_ally')).toBe('house_harkonnen');
  });
});
