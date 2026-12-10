// Location chips: every area / air-zone name in v2 is tappable — it closes whatever sheet is
// open, pans the stage to the spot, and pulses it (BoardMap `focus`). One context, two chips.

import { createContext, useContext, type KeyboardEvent } from 'react';
import { areaLabel } from '../ui/describeAction';

export const StageFocusContext = createContext<(id: string) => void>(() => {});
export const useStageFocus = () => useContext(StageFocusContext);

// A <button> is an atomic inline box: a long name wraps inside it and pushes the following
// punctuation onto a line of its own. These chips are inline text with button semantics, so
// they wrap like the sentence around them.
function chipProps(onActivate: () => void) {
  return {
    role: 'button' as const,
    tabIndex: 0,
    onClick: onActivate,
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onActivate();
      }
    },
  };
}

/** Tappable area name — pans/pulses the stage. */
export function AreaRef({ id, label }: { id: string; label?: string }) {
  const focus = useStageFocus();
  return (
    <span className="loc-chip" {...chipProps(() => focus(id))}>
      {label ?? areaLabel(id)}
    </span>
  );
}

/** Tappable air-zone name — pans/pulses the zone circle. */
export function AzRef({ id, label }: { id: string; label?: string }) {
  const focus = useStageFocus();
  return (
    <span className="loc-chip az" {...chipProps(() => focus(id))}>
      {label ?? id}
    </span>
  );
}

export function AreaRefs({ ids }: { ids: readonly string[] }) {
  return (
    <>
      {ids.map((id, i) => (
        <span key={`${id}-${i}`}>
          {i > 0 && ', '}
          <AreaRef id={id} />
        </span>
      ))}
    </>
  );
}
