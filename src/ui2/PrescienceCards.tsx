// Prescience cards in the guide: the start-of-round pick of the revealed row, and the live list
// that checks each card's requirements against the board and claims it (rulebook p28). The
// engine (prescienceCards.ts) decides what is met; this file only shows it and gathers the few
// inputs a claim needs (a sietch rank, what 2 tokens show, which legion).

import { useState } from 'react';
import {
  PRESCIENCE_CARDS,
  PRESCIENCE_REVEAL_SOLO,
  PRESCIENCE_ROW_MAX,
  PRESCIENCE_CLAIMS_PER_ROUND,
  prescienceRow,
  prescienceClaimed,
  prescienceStatus,
  prescienceCard,
  prescienceDeck,
  setPrescienceRow,
  claimPrescience,
  togglePrescienceDiscard,
  type PrescienceCardDef,
  type PrescienceId,
  type ClaimInput,
} from '../engine/prescienceCards';
import { RuleInfo } from './RuleInfo';
import { AreaRef } from './refs';
import { areaLabel } from '../engine/describeArea';
import type { Game } from './useGame';

const MARKER_CLASS = ['k', 's', 'j'] as const;
const MARKER_NAME = ['Kwisatz Haderach', 'Sand Dwellers', 'Jihad'] as const;

/** The markers a card advances, as small colored badges (green / orange / red like the track). */
export function AdvanceBadges({ card }: { card: PrescienceCardDef }) {
  return (
    <span className="pc-adv" aria-label={card.advance.map((n, i) => (n ? `${MARKER_NAME[i]} +${n}` : '')).filter(Boolean).join(', ')}>
      {card.advance.map((n, i) => (n ? <b key={i} className={MARKER_CLASS[i]}>{n}</b> : null))}
    </span>
  );
}

const phaseTag = (c: PrescienceCardDef) => (c.phase === 'action' ? 'Action phase' : 'End of round');

/**
 * Pick the revealed prescience cards: 2 dropdowns in solo (p37), plus a 3rd only when Eyes of
 * Ibad keeps a card in play (FAQ 3.1). Cards already out of the game are not offered.
 */
export function PrescienceRowPicker({ game, title = 'Which prescience cards did you reveal?' }: { game: Game; title?: string }) {
  const { s } = game;
  const all = prescienceRow(s);
  // A card kept by Eyes of Ibad (attached in the app) holds its own slot, round after round.
  const eyes = s.prescienceEyes && all.includes(s.prescienceEyes as PrescienceId) ? (s.prescienceEyes as PrescienceId) : null;
  const row = eyes ? all.filter((id) => id !== eyes) : all;
  const [extra, setExtra] = useState(row.length > PRESCIENCE_REVEAL_SOLO);
  const slots = eyes ? PRESCIENCE_REVEAL_SOLO : extra ? PRESCIENCE_ROW_MAX : PRESCIENCE_REVEAL_SOLO;
  const deck = prescienceDeck(s);
  const pick = (i: number, id: string) => {
    const next = [...row];
    if (id) next[i] = id as PrescienceId;
    else next.splice(i, 1);
    game.edit(setPrescienceRow(s, [...next.filter(Boolean), ...(eyes ? [eyes] : [])]), 'Prescience cards revealed');
  };
  return (
    <div className="pc-picker" data-testid="prescience-picker">
      <span className="g-detail">
        <b>{title}</b> The app then tells you when each one can be claimed. <RuleInfo id="prescience-claims" />
      </span>
      <div className="pc-selects">
        {Array.from({ length: slots }, (_, i) => {
          const cur = row[i] ? prescienceCard(row[i]) : undefined;
          const options = (cur ? [cur, ...deck] : deck).sort((a, b) => PRESCIENCE_CARDS.indexOf(a) - PRESCIENCE_CARDS.indexOf(b));
          return (
            <label key={i} className="pc-select">
              <span className="pc-select-n">{i === PRESCIENCE_REVEAL_SOLO ? 'Eyes of Ibad' : `Card ${i + 1}`}</span>
              <select
                value={cur?.id ?? ''}
                disabled={i > row.length}
                data-testid={`pc-select-${i}`}
                onChange={(e) => pick(i, e.target.value)}
              >
                <option value="">— not entered —</option>
                {(['action', 'end'] as const).map((phase) => (
                  <optgroup key={phase} label={phase === 'action' ? 'Action Resolution phase' : 'End of the Round phase'}>
                    {options
                      .filter((c) => c.phase === phase)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title} ({c.advance.map((n, k) => (n ? `${'KSJ'[k]}+${n}` : '')).filter(Boolean).join(' ')})
                        </option>
                      ))}
                  </optgroup>
                ))}
              </select>
              {cur && <AdvanceBadges card={cur} />}
            </label>
          );
        })}
      </div>
      {eyes && (
        <p className="pc-select" data-testid="pc-eyes">
          <span className="pc-select-n">Eyes of Ibad</span> {prescienceCard(eyes)?.title} — stays revealed until claimed
        </p>
      )}
      {!eyes && !extra && row.length >= PRESCIENCE_REVEAL_SOLO && (
        <button type="button" className="pc-link" onClick={() => setExtra(true)}>
          + a card kept in play by Eyes of Ibad
        </button>
      )}
    </div>
  );
}

const STATE_MARK: Record<string, string> = { met: '✓', claimed: '★', watch: '◎', unmet: '·', limit: '·', 'wrong-phase': '◷' };

/**
 * The revealed cards with their live status and a Claim button. `phase` narrows it to one claim
 * phase (your turn shows the action cards first; the round end shows the end cards); `discard`
 * adds the round-end choice to remove unclaimed cards from the game.
 */
export function PrescienceList({
  game,
  phase,
  discard = false,
  compact = false,
}: {
  game: Game;
  phase?: 'action' | 'end';
  discard?: boolean;
  compact?: boolean;
}) {
  const { s, commit } = game;
  const row = prescienceRow(s).map((id) => prescienceCard(id)!);
  const shown = phase ? row.filter((c) => c.phase === phase) : row;
  const claimed = prescienceClaimed(s).length;
  const [input, setInput] = useState<{ id: PrescienceId; units: { regular: number; elite: number; special_elite: number } } | null>(null);

  if (shown.length === 0) return null;
  const claim = (id: PrescienceId, extra: ClaimInput = {}) => {
    const r = claimPrescience(s, id, extra);
    commit(r.state, { headline: 'Prescience card claimed', text: r.text, note: r.note });
    setInput(null);
  };

  return (
    <div className={`pc-list${compact ? ' compact' : ''}`} data-testid={`prescience-list${phase ? `-${phase}` : ''}`}>
      <span className="pc-count">
        Claims this round: {claimed} of {PRESCIENCE_CLAIMS_PER_ROUND} <RuleInfo id="prescience-claims" />
      </span>
      {shown.map((c) => {
        const st = prescienceStatus(s, c.id);
        const can = st.state === 'met' || st.state === 'watch';
        const gone = (s.prescienceDiscard ?? []).includes(c.id);
        return (
          <div key={c.id} className={`pc-card ${st.state}`} data-testid={`pc-${c.id}`}>
            <div className="pc-head">
              <span className="pc-mark" aria-hidden>{STATE_MARK[st.state]}</span>
              <span className="pc-title">{c.title}</span>
              <AdvanceBadges card={c} />
            </div>
            {!compact && <span className="pc-text">{c.text} <em>({phaseTag(c)})</em></span>}
            <span className="pc-why">
              {st.why}
              {st.areas && st.areas.length > 0 && st.state !== 'claimed' && (
                <>
                  {' '}
                  {st.areas.slice(0, 4).map((a, i) => (
                    <span key={a}>{i > 0 && ' · '}<AreaRef id={a} /></span>
                  ))}
                </>
              )}
            </span>
            {can && <ClaimControls card={c} areas={st.areas ?? []} onClaim={claim} input={input?.id === c.id ? input : null} setInput={setInput} />}
            {discard && st.state !== 'claimed' && (
              <label className="pc-discard">
                <input type="checkbox" checked={gone} onChange={() => game.edit(togglePrescienceDiscard(s, c.id), 'Prescience discard')} />
                Remove from the game (otherwise shuffled back)
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ClaimControls({
  card,
  areas,
  onClaim,
  input,
  setInput,
}: {
  card: PrescienceCardDef;
  areas: string[];
  onClaim: (id: PrescienceId, extra?: ClaimInput) => void;
  input: { id: PrescienceId; units: { regular: number; elite: number; special_elite: number } } | null;
  setInput: (v: { id: PrescienceId; units: { regular: number; elite: number; special_elite: number } } | null) => void;
}) {
  const label = card.kind === 'spend' ? 'Claim · uses your action die' : card.kind === 'event' ? 'It happened · claim' : 'Claim';
  if (card.id === 'fremen_call_mahdi') {
    return (
      <div className="pc-actions">
        <span className="g-detail">Reveal the sietch. Its rank:</span>
        {([1, 2, 3] as const).map((r) => (
          <button key={r} type="button" className="as-btn" data-testid={`pc-claim-${card.id}-${r}`} onClick={() => onClaim(card.id, { rank: r })}>
            {r}
          </button>
        ))}
        <RuleInfo id="voluntary-reveal" />
      </div>
    );
  }
  if (card.id === 'lisan_al_gaib') {
    if (!input) {
      return (
        <div className="pc-actions">
          <button type="button" className="as-btn" data-testid={`pc-claim-${card.id}`} onClick={() => setInput({ id: card.id, units: { regular: 0, elite: 0, special_elite: 0 } })}>
            Claim · reveal 2 tokens
          </button>
          <RuleInfo id="voluntary-reveal" />
        </div>
      );
    }
    const u = input.units;
    const set = (k: keyof typeof u, d: number) => setInput({ ...input, units: { ...u, [k]: Math.max(0, u[k] + d) } });
    return (
      <div className="pc-actions pc-reveal">
        <span className="g-detail">Flip the 2 tokens. What do they show together?</span>
        {(['regular', 'elite', 'special_elite'] as const).map((k) => (
          <span key={k} className="mini-stepper">
            {k === 'special_elite' ? 'Fedaykin' : k === 'elite' ? 'Elite' : 'Regular'}
            <button type="button" aria-label={`${k} −1`} onClick={() => set(k, -1)}>−</button>
            <b>{u[k]}</b>
            <button type="button" aria-label={`${k} +1`} onClick={() => set(k, 1)}>+</button>
          </span>
        ))}
        <button type="button" className="as-btn" disabled={u.regular + u.elite + u.special_elite === 0} data-testid={`pc-confirm-${card.id}`} onClick={() => onClaim(card.id, { units: u })}>
          Reveal and claim
        </button>
        <button type="button" className="ap-close" onClick={() => setInput(null)}>✕</button>
      </div>
    );
  }
  if ((card.id === 'tahaddi_challenge' || card.id === 'families_flee') && areas.length > 1) {
    return (
      <div className="pc-actions">
        <span className="g-detail">{card.kind === 'spend' ? 'Uses your action die. ' : ''}Which one?</span>
        {areas.map((a) => (
          <button key={a} type="button" className="as-btn" data-testid={`pc-claim-${card.id}-${a}`} onClick={() => onClaim(card.id, { area: a })}>
            {areaLabel(a)}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="pc-actions">
      <button type="button" className="as-btn pc-claim" data-testid={`pc-claim-${card.id}`} onClick={() => onClaim(card.id, areas[0] ? { area: areas[0] } : {})}>
        {label}
      </button>
    </div>
  );
}
