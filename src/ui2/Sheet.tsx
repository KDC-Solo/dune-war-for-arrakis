// A bottom sheet over a dimming veil: a modal dialog that takes focus, closes on Escape or a tap
// outside, and returns focus to whatever opened it.

import type { ReactNode } from 'react';
import { useDialog } from './useDialog';

export function Sheet({
  label,
  onClose,
  className,
  children,
}: {
  label: string;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const ref = useDialog<HTMLElement>(onClose);
  return (
    <div className="sheet-veil" onClick={onClose}>
      <section
        ref={ref}
        className={`sheet${className ? ` ${className}` : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-grip" />
        {children}
      </section>
    </div>
  );
}
