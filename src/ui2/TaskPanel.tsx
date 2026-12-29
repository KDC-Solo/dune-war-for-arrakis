// The task panel: the map and the current task each get their own space. Wide screens dock it
// beside the map; narrow screens dock it under the map, where it can fold down to a one-line turn
// strip (title + the one action) so the board keeps the room. Its colour says whose turn it is.
// On wide screens the docked panel can be tucked away to a slim rail on the right edge (the map
// takes the room); the rail keeps the current step's title and nudges when the step changes.
// The docked panel also carries the sheets menu (SideMenu), so wide screens need no bottom dock;
// when the panel is tucked away to the rail the dock comes back.

import { useEffect, useRef, useState, type ReactNode } from 'react';

export type PanelTone = 'atreides' | 'harkonnen' | 'neutral' | 'won';

const NARROW = '(max-width: 899px)';

const HIDDEN_KEY = 'dwfa.panelHidden';

function readHidden(): boolean {
  try {
    return localStorage.getItem(HIDDEN_KEY) === 'yes';
  } catch {
    return false;
  }
}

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
  glance,
  menu,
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
  /** Standing context for the room below the step — docked (wide) panel only. */
  glance?: ReactNode;
  /** The sheets menu (Harkonnen · Atreides · Log · More) between the step and the glance —
   *  docked (wide) panel only; it stands in for the bottom dock there. */
  menu?: ReactNode;
  children: ReactNode;
}) {
  const narrow = useNarrow();
  // The fold belongs to the step: a new step starts at its default in the same render (no
  // unfolded flash before an effect could fold it).
  const [fold, setFold] = useState({ key: wakeKey, folded: !!compact });
  const folded = fold.key === wakeKey ? fold.folded : !!compact;
  const setFolded = (f: boolean) => setFold({ key: wakeKey, folded: f });
  const showFolded = narrow && folded;
  const [hidden, setHiddenState] = useState(readHidden);
  const setHidden = (h: boolean) => {
    setHiddenState(h);
    try {
      localStorage.setItem(HIDDEN_KEY, h ? 'yes' : 'no');
    } catch {
      /* private mode: the toggle still works for this visit */
    }
  };

  // A new step starts at its top, not where the last one was scrolled to.
  const guide = useRef<HTMLDivElement>(null);
  useEffect(() => { if (guide.current) guide.current.scrollTop = 0; }, [wakeKey]);

  if (!narrow && hidden) {
    return (
      <aside className={`task-panel rail tone-${tone}`} data-testid="task-panel" aria-label="Current step">
        <button
          key={wakeKey}
          type="button"
          className="tp-rail"
          data-testid="panel-show"
          onClick={() => setHidden(false)}
          aria-label={`Show the task panel — ${title}`}
          aria-expanded={false}
          title="Show the task panel"
        >
          <span className="tp-chev" aria-hidden>‹</span>
          <span className="tp-rail-title">{title}</span>
        </button>
      </aside>
    );
  }

  return (
    <aside className={`task-panel tone-${tone}${showFolded ? ' folded' : ''}${!narrow && menu ? ' has-menu' : ''}`} data-testid="task-panel" aria-label="Current step">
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
      {!narrow && (
        <button type="button" className="tp-hide" data-testid="panel-hide" onClick={() => setHidden(true)} aria-label="Hide the task panel" aria-expanded title="Hide the task panel">
          <span aria-hidden>›</span>
        </button>
      )}
      {!showFolded && <div className="guide" ref={guide}>{children}</div>}
      {!narrow && menu}
      {!narrow && glance}
    </aside>
  );
}
