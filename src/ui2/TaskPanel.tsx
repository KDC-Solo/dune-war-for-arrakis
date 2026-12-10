// The task panel: the map and the current task each get their own space. Wide screens dock it
// beside the map; narrow screens dock it under the map, where it can fold down to a one-line turn
// strip (title + the one action) so the board keeps the room. Its colour says whose turn it is.

import { useEffect, useState, type ReactNode } from 'react';

export type PanelTone = 'atreides' | 'harkonnen' | 'neutral' | 'won';

const NARROW = '(max-width: 899px)';

function useNarrow(): boolean {
  const get = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW).matches : false);
  const [narrow, setNarrow] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(NARROW);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return narrow;
}

export function TaskPanel({
  tone,
  title,
  strip,
  compact,
  wakeKey,
  children,
}: {
  tone: PanelTone;
  /** One-line summary for the folded strip. */
  title: string;
  /** The one action the folded strip offers (e.g. the die faces, or "Take your action"). */
  strip?: ReactNode;
  /** Narrow screens open this step folded to the strip. */
  compact?: boolean;
  /** A new step: re-apply the step's default fold. */
  wakeKey: string;
  children: ReactNode;
}) {
  const narrow = useNarrow();
  // The fold belongs to the step: a new step starts at its default in the same render (no
  // unfolded flash before an effect could fold it).
  const [fold, setFold] = useState({ key: wakeKey, folded: !!compact });
  const folded = fold.key === wakeKey ? fold.folded : !!compact;
  const setFolded = (f: boolean) => setFold({ key: wakeKey, folded: f });
  const showFolded = narrow && folded;

  return (
    <aside className={`task-panel tone-${tone}${showFolded ? ' folded' : ''}`} data-testid="task-panel" aria-label="Current step">
      {narrow && (
        showFolded ? (
          <div className="tp-strip" data-testid="turn-strip">
            <button type="button" className="tp-title" onClick={() => setFolded(false)} aria-label={`${title} — show details`} aria-expanded={false}>
              <span>{title}</span>
              <span className="tp-chev" aria-hidden>▴</span>
            </button>
            {strip && <div className="tp-strip-act">{strip}</div>}
          </div>
        ) : (
          <button type="button" className="tp-fold" onClick={() => setFolded(true)} aria-label="Fold to the turn strip" aria-expanded>
            <span className="tp-chev" aria-hidden>▾</span>
          </button>
        )
      )}
      {!showFolded && <div className="guide">{children}</div>}
    </aside>
  );
}
