// A faction's Regeneration Tank (rulebook p27): its slots left to right, who came back last time
// it moved, and corrections (send a leader in, take one out) for effects resolved by hand. The
// engine (regenTank.ts) moves the tanks at the end of each turn.

import { useState } from 'react';
import { tankSlots, tankReturned, sendToTank, releaseFromTank, TANK_SIZE, type TankFaction } from '../engine/regenTank';
import { RuleInfo } from './RuleInfo';
import type { Game } from './useGame';

const OWNER: Record<TankFaction, string> = { atreides: 'Sietch Tabr', harkonnen: 'Giedi Prime' };

/** Named leaders that could be sent in: on the board (and, for the Harkonnen, in the pool). */
function candidates(game: Game, f: TankFaction): string[] {
  const { s } = game;
  const onBoard = s.legions
    .filter((l) => l.faction === f)
    .flatMap((l) => l.leaders.filter((ld) => ld.kind === 'named' && ld.name).map((ld) => ld.name!));
  const pool = f === 'harkonnen' ? s.harkonnenReserve.namedLeaders : [];
  return [...new Set([...onBoard, ...pool])];
}

export function RegenTank({ game, faction }: { game: Game; faction: TankFaction }) {
  const { s, commit } = game;
  const slots = tankSlots(s, faction);
  const back = tankReturned(s, faction);
  const options = candidates(game, faction);
  const [pick, setPick] = useState('');
  const mine = faction === 'atreides';

  return (
    <div className="rt" data-testid={`tank-${faction}`}>
      <ol className="rt-slots" aria-label={`${OWNER[faction]} Regeneration Tank, ${TANK_SIZE[faction]} slots`}>
        {slots.map((name, i) => (
          <li key={i} className={`rt-slot${name ? ' on' : ''}`} data-testid={`tank-${faction}-slot-${i + 1}`}>
            <span className="rt-n">{i + 1}</span>
            <span className="rt-name">{name ?? '—'}</span>
            {name && (
              <button
                type="button"
                className="rt-out"
                aria-label={`Take ${name} out of the tank`}
                title="Take out (a correction, or a card that frees the leader)"
                onClick={() =>
                  commit(releaseFromTank(s, faction, name), {
                    headline: `${name} leaves the Regeneration Tank`,
                    text: mine ? 'Available to place or deploy again.' : 'Back in the Harkonnen pool.',
                  })
                }
              >
                ✕
              </button>
            )}
          </li>
        ))}
      </ol>
      <span className="sheet-hint">
        {mine
          ? 'Moves 1 step at the end of each of your turns that spends a die (not Desert Power). Off the last slot, the leader is back.'
          : 'Moves 1 step after each Harkonnen die. Off the last slot, the leader goes back to the pool and the AI deploys them again.'}{' '}
        <RuleInfo id="regeneration-tank" />
      </span>
      {back.length > 0 && (
        <span className="rt-back" data-testid={`tank-${faction}-back`}>
          {mine
            ? `Back from the tank: ${back.join(', ')}. Place them with a Deployment action (a Leader on a sietch) or a card.`
            : `Back in the pool: ${back.join(', ')}.`}
        </span>
      )}
      {options.length > 0 && (
        <div className="rt-send">
          <select value={pick} aria-label="Leader to send to the tank" data-testid={`tank-${faction}-pick`} onChange={(e) => setPick(e.target.value)}>
            <option value="">Send a leader to the tank…</option>
            {options.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          <button
            type="button"
            className="as-btn"
            disabled={!pick}
            data-testid={`tank-${faction}-send`}
            onClick={() => {
              commit(sendToTank(s, faction, pick), { headline: `${pick} to the Regeneration Tank`, text: 'Leftmost slot; the figure leaves the board.' });
              setPick('');
            }}
          >
            Send
          </button>
        </div>
      )}
    </div>
  );
}
