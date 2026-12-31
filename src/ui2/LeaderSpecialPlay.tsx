// A Harkonnen named leader's special action (red action), resolved for the bot. Solo p39: the
// Harkonnen always use a Named Leader's special instead of the regular action when possible,
// and the leader card is then spent until the next round (p19).
//  - Thufir Hawat / Gaius Helen Mohiam: draw 3 cards from their deck and play them (solo p42).
//  - Everyone else: ordered steps — placements, upgrades and moves apply on confirm; attacks
//    are fought in the battle screen.

import { useMemo } from 'react';
import { resolveLeaderSpecial, spendLeaderCard, CARD_DRAW_LEADERS } from '../engine/leaderEffects';
import { applyEffectSteps } from '../engine/effectSteps';
import { leaderByName } from '../engine/leaders';
import { CardSteps, useCardFight } from './CardSteps';
import { CardQueue } from './MentatPlay';
import { EqualChoice, usePrefer } from './EqualChoice';
import { leaderChoices } from '../engine/equalChoices';
import type { Game } from './useGame';

export function LeaderSpecialPlay({
  game,
  leader,
  onDone,
  onRegular,
}: {
  game: Game;
  leader: string;
  onDone: () => void;
  /** Offered when the player sees the special can't actually be carried out on the board. */
  onRegular?: () => void;
}) {
  const { s, commit } = game;
  const def = leaderByName(leader);
  const { at, prefer, setPrefer } = usePrefer(s, leader);
  const res = useMemo(() => resolveLeaderSpecial(leader, at), [leader, at]);
  const choices = useMemo(() => leaderChoices(s, leader, prefer), [leader, s, prefer]);
  const drawDeck = CARD_DRAW_LEADERS[leader];
  const fight = useCardFight(s);
  if (fight.panel) return <div className="leader-special" data-testid="leader-special">{fight.panel}</div>;
  if (!def || !res) return null;
  const autoCount = res.steps.filter((st) => st.auto).length;

  return (
    <div className="leader-special" data-testid="leader-special">
      <p className="ls-printed">
        <b>{leader}</b> · {def.special}
        {drawDeck && <span className="sheet-hint"> Solo: draw 3 and play each at once (p42).</span>}
      </p>
      {drawDeck ? (
        <CardQueue
          game={game}
          draws={[drawDeck, drawDeck, drawDeck]}
          title={`${leader} card`}
          onFirstCommit={(st) => spendLeaderCard(st, leader)}
          onDone={onDone}
        />
      ) : (
        <>
          <CardSteps steps={res.steps} />
          <EqualChoice id="equal-leader" options={choices} onPick={(c) => setPrefer(c.prefer)} />
          <div className="dc-actions">
            <button
              className="g-primary"
              onClick={() => {
                commit(spendLeaderCard(applyEffectSteps(at, res.steps), leader), {
                  headline: `${leader}: special action`,
                  text: def.special,
                  note: `Leader card spent until next round${autoCount > 0 ? ` · ${autoCount} auto step${autoCount === 1 ? '' : 's'} applied` : ''}`,
                });
                fight.after(res.steps, onDone);
              }}
            >
              {autoCount > 0 ? `Apply ${autoCount} auto step${autoCount === 1 ? '' : 's'}` : 'Done — special resolved'}
            </button>
          </div>
        </>
      )}
      {onRegular && !drawDeck && (
        <button type="button" className="as-btn ls-regular" onClick={onRegular} title="The special can't be carried out on the real board — take the regular action instead">
          Not possible → regular action
        </button>
      )}
    </div>
  );
}
