// End-of-game scene — a full-screen faction moment (PRD §6): sigil, reason, the game's numbers,
// and the two ways out. Dismissible to keep reviewing the board; Undo naturally un-wins.

import type { GameState } from '../engine/state';
import { SUPREMACY_WIN } from '../engine/round';
import { Icon } from './icons';
import { PrescienceMark } from './Markers';

export function VictoryScene({
  s,
  winner,
  reason,
  onNewGame,
  onDismiss,
}: {
  s: GameState;
  winner: 'atreides' | 'harkonnen';
  reason: string;
  onNewGame: () => void;
  onDismiss: () => void;
}) {
  const atreides = winner === 'atreides';
  const battlesLogged = s.sietches.filter((x) => x.destroyed).length + s.settlements.filter((x) => x.destroyed).length;

  return (
    <div className={`victory ${winner}`} role="dialog" aria-label="Game over">
      <div className="vc-sigil">
        <Icon name={atreides ? 'prescience' : 'supremacy'} size={64} />
      </div>
      <h1>{atreides ? 'The Sleeper Awakens' : 'Arrakis Belongs to the Baron'}</h1>
      <p className="vc-reason">{reason}</p>
      <div className="vc-stats">
        <span><Icon name="leadership" size={16} /> Round {s.round}</span>
        <span><Icon name="supremacy" size={16} /> Supremacy {s.tracks.supremacy}/{SUPREMACY_WIN}</span>
        <span><Icon name="prescience" size={16} /> Prescience {s.tracks.prescience.map((n, i) => <span key={i} className="rb-pm"><PrescienceMark i={i} />{n}</span>)}</span>
        <span><Icon name="storm" size={16} /> {battlesLogged} strongholds fell</span>
      </div>
      <div className="vc-actions">
        <button className="g-primary" onClick={onNewGame}>Begin a new campaign</button>
        <button className="as-btn vc-review" onClick={onDismiss}>Review the board</button>
      </div>
    </div>
  );
}
