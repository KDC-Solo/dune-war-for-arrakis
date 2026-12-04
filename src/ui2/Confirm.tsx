// In-app confirm / prompt dialogs. They replace the browser's native confirm() and prompt(), which
// look foreign in the installed iPad app. `useConfirm()` gives
//   ask({ title, body, ok, danger }) → Promise<boolean>
//   askText({ title, label, initial, ok }) → Promise<string | null>

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Sheet } from './Sheet';

interface AskOpts {
  title: string;
  body?: ReactNode;
  ok?: string;
  cancel?: string;
  danger?: boolean;
}
interface AskTextOpts {
  title: string;
  label: string;
  initial?: string;
  ok?: string;
}
interface Pending {
  opts: AskOpts & { text?: { label: string; initial: string } };
  resolve: (v: string | null) => void;
}

const Ctx = createContext<{
  ask: (o: AskOpts) => Promise<boolean>;
  askText: (o: AskTextOpts) => Promise<string | null>;
} | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [text, setText] = useState('');
  const pendingRef = useRef<Pending | null>(null);
  pendingRef.current = pending;

  const open = useCallback((opts: Pending['opts']) => {
    pendingRef.current?.resolve(null); // a new question cancels any open one
    setText(opts.text?.initial ?? '');
    return new Promise<string | null>((resolve) => setPending({ opts, resolve }));
  }, []);
  const ask = useCallback((o: AskOpts) => open(o).then((v) => v !== null), [open]);
  const askText = useCallback(
    (o: AskTextOpts) => open({ title: o.title, ok: o.ok ?? 'Save', text: { label: o.label, initial: o.initial ?? '' } }),
    [open],
  );
  const finish = (v: string | null) => {
    pending?.resolve(v);
    setPending(null);
  };

  return (
    <Ctx.Provider value={{ ask, askText }}>
      {children}
      {pending && (
        <Sheet label={pending.opts.title} className="confirm-sheet" onClose={() => finish(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pending.opts.text && !text.trim()) return;
              finish(pending.opts.text ? text.trim() : 'ok');
            }}
          >
            <h2>{pending.opts.title}</h2>
            {pending.opts.body && <div className="sheet-hint confirm-body">{pending.opts.body}</div>}
            {pending.opts.text && (
              <label className="confirm-input">
                {pending.opts.text.label}
                <input autoFocus value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.currentTarget.select()} />
              </label>
            )}
            <div className="confirm-actions">
              <button type="button" className="g-quiet" onClick={() => finish(null)}>
                {pending.opts.cancel ?? 'Cancel'}
              </button>
              <button
                type="submit"
                className={`g-primary${pending.opts.danger ? ' danger' : ''}`}
                disabled={!!pending.opts.text && !text.trim()}
              >
                {pending.opts.ok ?? 'OK'}
              </button>
            </div>
          </form>
        </Sheet>
      )}
    </Ctx.Provider>
  );
}

export function useConfirm() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useConfirm needs a ConfirmProvider');
  return c;
}
