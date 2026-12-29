// Reminders for someone who comes back after a while, the same in both modes: a "Welcome back"
// card with where the game stands, a short reminder at each step (open the first time in a
// sitting, folded after), and the "How to play" guide with every rule note.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { guideFor, modeOf, REMINDERS, searchRules, type Point, type Topic } from '../engine/howToPlay';
import { RULES } from '../engine/ruleRefs';
import { SUPREMACY_WIN } from '../engine/round';
import { gameOutcome, PRESCIENCE_MARKERS } from '../engine/victory';
import { Icon } from './icons';
import { Marked, PrescienceName } from './Markers';
import { RuleInfo } from './RuleInfo';
import { Sheet } from './Sheet';
import { isBreak, readSitting, remindersOn, saveReminders, saveSitting, sinceText } from './sitting';
import { useDialog } from './useDialog';
import type { Game } from './useGame';

interface Refresher {
  on: boolean;
  setOn: (on: boolean) => void;
  /** This step's reminder has not been shown yet in this sitting. */
  fresh: (t: Topic) => boolean;
  shown: (t: Topic) => void;
  /** Changes with each sitting, so a step on screen explains itself again. */
  sitting: number;
  /** When the last sitting ended; null when there is no one to welcome back. */
  away: number | null;
  welcomed: () => void;
  /** The guide: closed (null), or open at a chapter ('' = from the top). */
  guide: string | null;
  openGuide: (chapter?: string) => void;
  closeGuide: () => void;
}
const Ctx = createContext<Refresher | null>(null);
export function useRefresher(): Refresher {
  const c = useContext(Ctx);
  if (!c) throw new Error('useRefresher needs a RefresherProvider');
  return c;
}

export function RefresherProvider({ game, children }: { game: Game; children: ReactNode }) {
  const [on, setOnState] = useState(remindersOn);
  // Games from before this was recorded: the log knows when they were last played.
  const [record] = useState(() => { const r = readSitting(); return { last: r.last ?? game.log.at(-1)?.time ?? null, seen: r.seen }; });
  const now = useRef(record);
  const [away, setAway] = useState<number | null>(null);
  const [sitting, setSitting] = useState(0);
  const [guide, setGuide] = useState<string | null>(null);

  const save = (last: number | null, seen: string[]) => {
    now.current = { last, seen };
    saveSitting(now.current);
  };
  const check = useCallback(() => {
    const { last } = now.current;
    if (!isBreak(last, Date.now())) return;
    // The clock restarts only when the player does something, so a glance at the app uses nothing up.
    now.current = { last, seen: [] };
    setAway(last);
    setSitting((n) => n + 1);
  }, []);
  // On opening, on coming back to the app, and while it lies open on the table.
  const first = useRef(true);
  if (first.current) {
    first.current = false;
    if (isBreak(record.last, Date.now())) now.current = { last: record.last, seen: [] };
  }
  useEffect(() => {
    if (isBreak(now.current.last, Date.now())) setAway(now.current.last);
    const back = () => { if (document.visibilityState === 'visible') check(); };
    const timer = setInterval(back, 60_000);
    // Capture: a tap that wakes a forgotten app must count as a return before it counts as play.
    const used = () => {
      check();
      if (Date.now() - (now.current.last ?? 0) > 20_000) save(Date.now(), now.current.seen);
    };
    document.addEventListener('visibilitychange', back);
    document.addEventListener('pointerdown', used, true);
    document.addEventListener('keydown', used, true);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      document.removeEventListener('pointerdown', used, true);
      document.removeEventListener('keydown', used, true);
    };
  }, [check]);

  const value: Refresher = {
    on,
    setOn: (x) => { setOnState(x); saveReminders(x); },
    fresh: (t) => on && !now.current.seen.includes(t),
    shown: useCallback((t) => { if (!now.current.seen.includes(t)) save(now.current.last, [...now.current.seen, t]); }, []),
    sitting,
    away: on ? away : null,
    welcomed: () => setAway(null),
    guide,
    openGuide: (c = '') => setGuide(c),
    closeGuide: () => setGuide(null),
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

function PointText({ p }: { p: Point }) {
  return (
    <>
      {p.lead && <b><Marked>{p.lead}</Marked> </b>}
      <Marked>{p.text}</Marked>
      {p.rule && <> <RuleInfo id={p.rule} /></>}
    </>
  );
}

/** What to remember at this step. Open the first time in a sitting; one line after that, and once
 *  the step is well under way (`later`). */
export function StepReminder({ topic, later = false }: { topic: Topic; later?: boolean }) {
  const { sitting } = useRefresher();
  return <Reminder key={`${topic}-${sitting}-${later}`} topic={topic} later={later} />;
}
function Reminder({ topic, later }: { topic: Topic; later: boolean }) {
  const { fresh, shown, openGuide } = useRefresher();
  const [open, setOpen] = useState(() => !later && fresh(topic));
  // Counted as shown once the step is left, so a reload in the middle keeps it open.
  useEffect(() => () => shown(topic), [topic, shown]);
  const r = REMINDERS[topic];
  return (
    <section className={`reminder${open ? ' open' : ''}`} data-testid="step-reminder">
      <button type="button" className="rem-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{open ? 'Remember' : 'How this step works'}</span>
        <span className="tp-chev" aria-hidden>{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <>
          <ul>{r.points.map((p) => <li key={p.text}><PointText p={p} /></li>)}</ul>
          <button type="button" className="rem-more" onClick={() => openGuide(r.chapter)}>How to play →</button>
        </>
      )}
    </section>
  );
}

/** The ribbon's "?" button. */
export function GuideButton() {
  const { openGuide } = useRefresher();
  return (
    <button type="button" className="rb-fs" data-testid="open-guide" aria-label="How to play" title="How to play" onClick={(e) => { e.stopPropagation(); openGuide(); }}>
      <Icon name="help" size={16} />
    </button>
  );
}

/** The More sheet's rows. */
export function RefresherRows() {
  const { on, setOn, openGuide } = useRefresher();
  return (
    <>
      <button type="button" onClick={() => openGuide()}><Icon name="help" size={16} /> How to play</button>
      <button type="button" aria-pressed={on} data-testid="reminders-toggle" onClick={() => setOn(!on)}>
        <Icon name="log" size={16} /> Rule reminders {on ? 'on' : 'off'}
      </button>
    </>
  );
}

/** The guide and the welcome card, above whatever else is on screen. */
export function RefresherLayer({ game, next }: { game: Game; next: { title: string; detail?: string } }) {
  const { guide, closeGuide, away, welcomed } = useRefresher();
  if (guide !== null) return <Guide key={guide} game={game} chapter={guide} onClose={closeGuide} />;
  if (away === null || gameOutcome(game.s).winner) return null;
  return <WelcomeBack game={game} away={away} next={next} onClose={welcomed} />;
}

function WelcomeBack({ game, away, next, onClose }: { game: Game; away: number; next: { title: string; detail?: string }; onClose: () => void }) {
  const { openGuide } = useRefresher();
  const ref = useDialog<HTMLDivElement>(onClose);
  const { s, log } = game;
  const muad = modeOf(s) === 'muad';
  const goal = muad && s.muad!.secret ? null : s.atreidesObjective;
  const started = s.phase !== 'start' || s.round > 1;
  const recent = log.filter((e) => e.text && !e.headline.startsWith('Answered')).slice(-3);
  const markers = (
    <ul className="wb-markers">
      {PRESCIENCE_MARKERS.map((m, i) => (
        <li key={m.key}><PrescienceName i={i} /> <b>{s.tracks.prescience[i]}{goal ? ` of ${goal[i]}` : ''}</b>{goal && s.tracks.prescience[i] >= goal[i] ? ' ✓' : ''}</li>
      ))}
    </ul>
  );
  const atreides = (
    <div className="wb-side at">
      <h2>{muad ? 'The bot (Atreides) wins' : 'You (Atreides) win'}</h2>
      <p>at the end of a round, when all 3 prescience markers reach {muad ? 'its' : 'your'} Secret Objective{goal ? ':' : muad && s.muad!.secret ? ', which is hidden:' : '.'}</p>
      {started && markers}
    </div>
  );
  const harkonnen = (
    <div className="wb-side hk">
      <h2>{muad ? 'You (Harkonnen) win' : 'The Harkonnen win'}</h2>
      <p>
        as soon as Supremacy reaches {SUPREMACY_WIN}. It is at <b>{s.tracks.supremacy}</b>
        {muad ? '. Destroy sietches to raise it.' : ' and rises 1 every round, plus the rank of each sietch they destroy.'}
      </p>
    </div>
  );
  return (
    <div className="opening-veil welcome-veil" data-testid="welcome-back">
      <div className="opening welcome" role="dialog" aria-modal="true" aria-label="Welcome back" ref={ref} tabIndex={-1}>
        <h1>Welcome back</h1>
        <p className="opening-sub">Round {s.round} · last played {sinceText(away, Date.now())}</p>
        <div className="wb-goals">{muad ? <>{harkonnen}{atreides}</> : <>{atreides}{harkonnen}</>}</div>
        {recent.length > 0 && (
          <div className="wb-block">
            <h2>What happened last</h2>
            <ol>{recent.map((e) => <li key={e.id}><b>{e.headline}.</b> {e.text}</li>)}</ol>
          </div>
        )}
        <div className="wb-block wb-next">
          <h2>What to do now</h2>
          <p><b>{next.title}.</b> {next.detail}</p>
        </div>
        <p className="sheet-hint">Each step reminds you of its rules once today. Tap ? at the top for more.</p>
        <div className="opening-choices">
          <button type="button" className="as-btn" onClick={() => openGuide()}>How to play</button>
          <button type="button" className="g-primary" data-testid="welcome-continue" onClick={onClose}>Continue</button>
        </div>
      </div>
    </div>
  );
}

function Guide({ game, chapter, onClose }: { game: Game; chapter: string; onClose: () => void }) {
  const { s } = game;
  const mode = modeOf(s);
  const [query, setQuery] = useState('');
  const at = useRef<HTMLDetailsElement>(null);
  useEffect(() => { at.current?.scrollIntoView({ block: 'start' }); }, []);
  const first = chapter || 'goal';
  const found = searchRules(mode, query);
  return (
    <Sheet label="How to play" className="guide-sheet" onClose={onClose}>
      <div className="gd-head">
        <h2><Icon name="help" size={18} /> How to play</h2>
        <button type="button" className="ap-close" aria-label="Close" onClick={onClose}>✕</button>
      </div>
      <p className="sheet-hint">{mode === 'muad' ? "You play the Harkonnen, the app plays the Atreides (Muad'Dib, a fan-made mode)." : 'You play the Atreides, the app runs the Harkonnen (the official Mahdi solo mode).'} Tap ⓘ for the full rule and its page.</p>
      <input type="search" className="gd-search" placeholder="Search the rules, for example storm" aria-label="Search the rules" value={query} onChange={(e) => setQuery(e.target.value)} />
      {!query.trim() && (
        <div className="tips">
          {guideFor(mode).map((c) => {
            const List = c.ordered ? 'ol' : 'ul';
            return (
              <details key={c.id} className="tip" open={c.id === first} ref={c.id === chapter ? at : undefined} data-testid={`guide-${c.id}`}>
                <summary>{c.title}</summary>
                <List>
                  {c.points.map((p) => {
                    const here = p.phase === s.phase;
                    return <li key={p.text} className={here ? 'here' : undefined}><PointText p={p} />{here && <span className="gd-here"> You are here</span>}</li>;
                  })}
                </List>
              </details>
            );
          })}
        </div>
      )}
      <h3 className="ys-h"><Icon name="log" size={15} /> {query.trim() ? `Rules found: ${found.length}` : 'All rule notes'}</h3>
      <div className="tips" data-testid="guide-rules">
        {found.map((id) => (
          <details key={id} className="tip gd-rule">
            <summary>{RULES[id].title}</summary>
            <p><Marked>{RULES[id].body}</Marked></p>
            <p className="rule-source">📖 {RULES[id].source}</p>
          </details>
        ))}
        {found.length === 0 && <p className="sheet-hint">No rule note has that word. Try a shorter one.</p>}
      </div>
    </Sheet>
  );
}
