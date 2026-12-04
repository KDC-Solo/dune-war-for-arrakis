// Dialog behaviour for the bottom sheets: move keyboard focus into the sheet when it opens,
// close it on Escape, and hand focus back to whatever opened it when it closes.

import { useEffect, useRef } from 'react';

// Open dialogs, oldest first — Escape only closes the top one.
const stack: object[] = [];

export function useDialog<T extends HTMLElement>(onClose: () => void) {
  const ref = useRef<T>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const me = {};
    stack.push(me);
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || stack[stack.length - 1] !== me) return;
      // A rule popover open inside the sheet closes first.
      if (document.querySelector('.rule-card')) return;
      e.stopImmediatePropagation();
      close.current();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(me), 1);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, []);

  return ref;
}
