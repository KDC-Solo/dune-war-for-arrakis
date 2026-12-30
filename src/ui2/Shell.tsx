// The pieces both modes (Mahdi and Muad'Dib) are built from, so they look and behave the same: the
// step title, the status ribbon, the bottom dock, the log, the milestone card and the choice of a
// new game. A change here changes both.

import type { ReactNode } from 'react';
import { PHASE_ORDER, SUPREMACY_WIN } from '../engine/round';
import type { GameState } from '../engine/state';
import { PRESCIENCE_MARKERS } from '../engine/victory';
import { useConfirm } from './Confirm';
import { Icon, type IconName } from './icons';
import { PrescienceMark } from './Markers';
import { GuideButton } from './Refresher';
import { RuleInfo } from './RuleInfo';
import type { useDisplay } from './Settings';
import type { ReportSection } from '../engine/battleReport';
import type { Game, LogEntry } from './useGame';

/** The head of every step: whose turn or which round (small), what to do (large), and a note. */
export function StepTitle({ kicker, children, detail }: { kicker?: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <div className="g-text">
      {kicker && <span className="tp-kicker">{kicker}</span>}
      <span className="g-now">{children}</span>
      {detail && <span className="g-detail">{detail}</span>}
    </div>
  );
}

/** "3 of 6", and a dot per step: the head of both guided set-ups. */
export function SetupDots({ titles, step, reach, onStep }: { titles: string[]; step: number; reach: number; onStep: (i: number) => void }) {
  return (
    <div className="sf-dots" role="group" aria-label="Setup steps">
      {titles.map((t, i) => (
        <button
          key={t}
          type="button"
          className={`wizard-dot${i === step ? ' current' : ''}${i < step ? ' done' : ''}`}
          title={t}
          aria-label={`Step ${i + 1}: ${t}`}
          disabled={i > reach}
          onClick={() => onStep(i)}
        />
      ))}
    </div>
  );
}

const PHASE_SHORT: Record<GameState['phase'], string> = {
  start: 'Setup',
  vehicle_placement: 'Vehicles',
  action_resolution: 'Actions',
  desert_hazards: 'Hazards',
  spice_harvesting: 'Spice',
  end: 'End',
};

export function Ribbon({ s, phase, display, onOpen }: { s: GameState; phase: GameState['phase']; display: ReturnType<typeof useDisplay>; onOpen: () => void }) {
  const at = PHASE_ORDER.indexOf(phase);
  const { fullscreen, flipFullscreen } = display;
  return (
    <header className="ribbon" onClick={onOpen}>
      <span className="rb-round">R{s.round}</span>
      <span className="rb-phases">
        {PHASE_ORDER.map((p, i) => (
          <span key={p} className={`rb-phase${i === at ? ' on' : i < at ? ' done' : ''}`}>{PHASE_SHORT[p]}</span>
        ))}
        <span className="rb-step" aria-hidden>{at + 1}/{PHASE_ORDER.length}</span>
      </span>
      <span className="rb-tracks">
        <span title="Supremacy — the Harkonnen win at 10" aria-label={`Supremacy ${s.tracks.supremacy} of ${SUPREMACY_WIN}`}>
          <Icon name="supremacy" size={15} /> <span className="rb-lbl">Supremacy</span> {s.tracks.supremacy}/{SUPREMACY_WIN}
        </span>
        <span
          title={PRESCIENCE_MARKERS.map((m, i) => `${m.label}: ${s.tracks.prescience[i]}`).join(' · ')}
          aria-label={`Prescience — ${PRESCIENCE_MARKERS.map((m, i) => `${m.label} ${s.tracks.prescience[i]}`).join(', ')}`}
        >
          <span className="rb-lbl">Prescience</span> {s.tracks.prescience.map((n, i) => <span key={i} className="rb-pm"><PrescienceMark i={i} />{n}</span>)}
        </span>
      </span>
      <GuideButton />
      {fullscreen.available && (
        <button
          type="button"
          className="rb-fs"
          data-testid="fullscreen-toggle"
          onClick={(e) => { e.stopPropagation(); void flipFullscreen(); }}
          aria-label={fullscreen.on ? 'Exit full screen' : 'Full screen'}
          title={fullscreen.on ? 'Exit full screen' : 'Full screen (hides the status bar)'}
        >
          <Icon name={fullscreen.on ? 'fullscreenExit' : 'fullscreen'} size={16} />
        </button>
      )}
    </header>
  );
}

export interface Tab<K extends string> { id: K; icon: IconName; label: string; tone?: 'hk' | 'at' }

/** The bottom dock (phones, or when the docked panel is tucked away). */
export function Dock<K extends string>({ tabs, open, onOpen }: { tabs: Tab<K>[]; open: K | null; onOpen: (id: K | null) => void }) {
  return (
    <nav className="dock">
      {tabs.map((t) => (
        <button key={t.id} type="button" className={`dock-btn${open === t.id ? ' on' : ''}${t.tone ? ` ${t.tone}` : ''}`} onClick={() => onOpen(open === t.id ? null : t.id)}>
          <Icon name={t.icon} size={22} />
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Titled lists of table changes: a battle's result, or its line in the log. */
export const Report = ({ sections }: { sections: ReportSection[] }) => (
  <div className="report">
    {sections.map((x) => (
      <section key={x.title}>
        <h4>{x.title}</h4>
        <ul className="pp-list">{x.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      </section>
    ))}
  </div>
);

const EntryText = ({ e }: { e: LogEntry }) => (
  <>
    <strong>{e.headline}</strong>
    {e.text && <div className="chron-text">{e.text}</div>}
    {e.note && <div className="chron-note">{e.note}</div>}
  </>
);

export function LogSheet({ game }: { game: Game }) {
  return (
    <>
      <h2><Icon name="log" size={18} /> Log</h2>
      <button type="button" className="as-btn" disabled={!game.canUndo} onClick={game.undo}>
        <Icon name="undo" size={15} /> Undo last
      </button>
      {game.log.length === 0 ? (
        <p className="sheet-hint">Nothing applied yet.</p>
      ) : (
        <ol className="chron">
          {[...game.log].reverse().map((e) => (
            <li key={e.id}>
              <span className="chron-round">R{e.round}</span>
              {e.details ? (
                <details className="chron-more">
                  <summary>
                    <EntryText e={e} />
                    <span className="chron-open">What changed</span>
                  </summary>
                  <Report sections={e.details} />
                </details>
              ) : (
                <div><EntryText e={e} /></div>
              )}
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

/** A track reached a milestone. One card at a time, so it never buries the dice. */
export function TrackAlerts({ alerts, onDone }: { alerts: { id: string; track: string; title: string; text: string }[]; onDone: (id: string) => void }) {
  const a = alerts[0];
  if (!a) return null;
  const more = alerts.length - 1;
  return (
    <div className="track-alerts" role="alert" data-testid="track-alerts">
      <div key={a.id} className={`track-alert ${a.track}`}>
        <div className="ta-head">
          <Icon name={a.track === 'supremacy' ? 'supremacy' : 'prescience'} size={16} />
          <b>{a.title}</b>
          <RuleInfo id="track-triggers" />
        </div>
        <p>{a.text}</p>
        <div className="dc-actions">
          <button type="button" className="g-primary" onClick={() => onDone(a.id)}>{more > 0 ? `Done (${more} more)` : 'Done'}</button>
        </div>
      </div>
    </div>
  );
}

const REPLACES = 'This replaces the current game. Save it first under Named saves if you want to come back to it.';

/** The two sides you can play, offered the same way in both modes' More sheet. */
export function NewGameRows({ onAtreides, onHarkonnen }: { onAtreides: () => void; onHarkonnen: () => void }) {
  const { ask } = useConfirm();
  return (
    <>
      <button
        type="button"
        data-testid="new-mahdi"
        onClick={async () => {
          if (await ask({ title: 'Play the Atreides?', body: `The app runs the Harkonnen (the official Mahdi solo mode). ${REPLACES}`, ok: 'Set up a new game', danger: true })) onAtreides();
        }}
      >
        <Icon name="prescience" size={16} /> New game as the Atreides (Mahdi)
      </button>
      <button
        type="button"
        data-testid="new-muad"
        onClick={async () => {
          if (await ask({ title: 'Play the Harkonnen?', body: `The app plays the Atreides (Muad'Dib, an experimental fan-made mode). ${REPLACES}`, ok: 'Set up a new game', danger: true })) onHarkonnen();
        }}
      >
        <Icon name="leadership" size={16} /> New game as the Harkonnen (Muad'Dib, experimental)
      </button>
    </>
  );
}
