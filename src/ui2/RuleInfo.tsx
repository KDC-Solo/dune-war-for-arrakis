// ⓘ rule button: tap for a plain-language explanation of a restriction or edge-case rule and
// where it is printed in the rulebook / FAQ — so the table never stalls on a book hunt.

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { RULES, type RuleId } from '../engine/ruleRefs';
import { Marked } from './Markers';

export function RuleInfo({ id, label }: { id: RuleId; label?: string }) {
  const [open, setOpen] = useState(false);
  const rule = RULES[id];
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <>
      <button
        type="button"
        className="rule-info"
        aria-label={`Rule: ${rule.title}`}
        title={rule.title}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
      >
        ⓘ{label ? <span className="rule-info-label"> {label}</span> : null}
      </button>
      {open &&
        createPortal(
          <div className="rule-veil" onClick={() => setOpen(false)}>
            <div className="rule-card" role="dialog" aria-label={rule.title} onClick={(e) => e.stopPropagation()}>
              <header>
                <strong>{rule.title}</strong>
                <button type="button" className="ap-close" aria-label="Close rule" onClick={() => setOpen(false)}>✕</button>
              </header>
              <p><Marked>{rule.body}</Marked></p>
              <p className="rule-source">📖 {rule.source}</p>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
