// The sheets menu of the docked (wide) task panel: Harkonnen, Atreides, Log and More as four
// rows that fold open in place, one at a time, between the current step and "this round at a
// glance". Each closed row carries a one-line summary; an open row shows the essentials of that
// sheet (and the controls used most) plus a link to the full sheet. Narrow screens keep the
// bottom dock instead.

import { Fragment, type ReactNode } from 'react';
import type { GameState } from '../engine/state';
import { tankSummary, tankReturned } from '../engine/regenTank';
import { DASHBOARD_SLOTS } from '../engine/state';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { atreidesDicePool, atreidesBgHeld } from '../engine/beneGesserit';
import { desertPowerStatus } from '../engine/round';
import { NAMED_LEADERS } from '../engine/leaders';
import { leaderStatus } from '../engine/leaderEntry';
import { Icon, type IconName } from './icons';
import { useRefresher } from './Refresher';
import { RuleInfo } from './RuleInfo';
import { prescienceRow, prescienceStatus, prescienceCard } from '../engine/prescienceCards';
import type { Game } from './useGame';
import { spendAtreidesDie } from '../engine/atreidesTurn';
import { rollSummary } from '../engine/atreidesDice';

export type MenuKey = 'hk' | 'at' | 'log' | 'more';

const RECENT = 5;
const FACES = ['leadership', 'strategy', 'deployment', 'mentat', 'house'] as const;
const cap = (w: string) => w[0].toUpperCase() + w.slice(1);
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** A side's row: what it holds in one line, and the essentials when folded open. */
export interface MenuSide<K extends string> { key: 'hk' | 'at'; sheet: K; icon: IconName; label: string; summary: string; body: ReactNode }

export function SideMenu<K extends string>({
  game,
  open,
  onToggle,
  sides,
  onOpenSheet,
  onSave,
  onExport,
  mode,
}: {
  game: Game;
  open: MenuKey | null;
  onToggle: (k: MenuKey) => void;
  /** The app's side first, then yours. */
  sides: MenuSide<K>[];
  onOpenSheet: (sheet: K | 'log' | 'more') => void;
  onSave: () => void;
  onExport: () => void;
  /** Named in the More row when it isn't the standard mode. */
  mode?: string;
}) {
  const { log, canUndo, undo: onUndo } = game;
  const last = log.at(-1);
  const { openGuide } = useRefresher();

  const row = (key: MenuKey, icon: IconName, label: string, summary: string, tone?: 'hk' | 'at') => (
    <button
      type="button"
      className={`sm-row${tone ? ` ${tone}` : ''}${open === key ? ' on' : ''}`}
      data-testid={`menu-${key}`}
      aria-expanded={open === key}
      aria-controls={`menu-${key}-body`}
      onClick={() => onToggle(key)}
    >
      <Icon name={icon} size={19} />
      <span className="sm-label">{label}</span>
      <span className="sm-sum">{summary}</span>
      <span className="sm-chev" aria-hidden>▾</span>
    </button>
  );
  const full = (sheet: K | 'log' | 'more', key: MenuKey, text: string) => (
    <button type="button" className="sm-full" data-testid={`menu-${key}-full`} onClick={() => onOpenSheet(sheet)}>
      {text} →
    </button>
  );

  return (
    <nav className="side-menu" aria-label="Sheets" data-testid="side-menu">
      {sides.map((x) => (
        <Fragment key={x.key}>
          {row(x.key, x.icon, x.label, x.summary, x.key)}
          {open === x.key && (
            <div className="sm-body" id={`menu-${x.key}-body`}>
              {x.body}
              {full(x.sheet, x.key, `Open the full ${x.label} sheet`)}
            </div>
          )}
        </Fragment>
      ))}

      {row('log', 'log', 'Log', last ? (last.text ? `${last.headline} — ${last.text}` : last.headline) : 'Nothing yet')}
      {open === 'log' && (
        <div className="sm-body" id="menu-log-body">
          {log.length === 0 ? (
            <p className="sheet-hint">Nothing applied yet.</p>
          ) : (
            <ol className="sm-log">
              {log.slice(-RECENT).reverse().map((e) => (
                <li key={e.id}>
                  <strong>{e.headline}</strong>
                  {e.text && <span> — {e.text}</span>}
                </li>
              ))}
            </ol>
          )}
          <div className="sm-actions">
            <button type="button" className="as-btn" disabled={!canUndo} onClick={onUndo}>
              <Icon name="undo" size={15} /> Undo last
            </button>
          </div>
          {full('log', 'log', 'Open the full log')}
        </div>
      )}

      {row('more', 'settings', 'More', `${mode ?? 'Settings'} · v${__APP_VERSION__}`)}
      {open === 'more' && (
        <div className="sm-body" id="menu-more-body">
          <div className="sm-grid">
            <button type="button" className="as-btn" disabled={!canUndo} onClick={onUndo}>
              <Icon name="undo" size={15} /> Undo last
            </button>
            <button type="button" className="as-btn" onClick={onSave}>
              <Icon name="save" size={15} /> Save game
            </button>
            <button type="button" className="as-btn" onClick={onExport}>
              <Icon name="download" size={15} /> Export game
            </button>
            <button type="button" className="as-btn" onClick={() => openGuide()}>
              <Icon name="help" size={15} /> How to play
            </button>
          </div>
          <p className="sheet-hint sm-version" data-testid="menu-version">Version {__APP_VERSION__}</p>
          {full('more', 'more', 'Settings, saves and new game')}
        </div>
      )}
    </nav>
  );
}

/** Both sides' rows in the Mahdi mode. */
export function mahdiSides(game: Game): MenuSide<'turn' | 'you'>[] {
  const { s } = game;
  const hkAvail = harkonnenDiceAvailable(s);
  const hkLeft = Math.max(0, hkAvail - (s.harkonnenDiceUsed ?? 0));
  const pool = atreidesDicePool(s);
  const atLeft = Math.max(0, pool - (s.atreidesDiceUsed ?? 0));
  const bg = atreidesBgHeld(s);
  const pcReady = prescienceRow(s).filter((id) => prescienceStatus(s, id).state === 'met').length;
  return [
    { key: 'hk', sheet: 'turn', icon: 'leadership', label: 'Harkonnen', summary: `${hkLeft} of ${hkAvail} dice · ${plural(s.decks.reinforcements, 'card')}`, body: <HarkonnenGlance s={s} /> },
    {
      key: 'at',
      sheet: 'you',
      icon: 'prescience',
      label: 'Atreides',
      summary: `${atLeft} of ${pool} dice${s.atreidesBgSlotted ? ' · BG placed' : bg > 0 ? ` · ${bg} BG` : ''}${pcReady > 0 ? ` · ${pcReady} prescience ready` : ''}`,
      body: <AtreidesGlance game={game} />,
    },
  ];
}

function HarkonnenGlance({ s }: { s: GameState }) {
  const r = s.harkonnenReserve;
  const spent = s.harkonnenSpentFaces ?? [];
  const leaders = NAMED_LEADERS.map((l) => ({ l, st: leaderStatus(s, l.name) })).filter(({ st }) => st !== 'out' && st !== 'removed');
  return (
    <>
      <div className="sm-line">
        <span className="sm-k">Spent</span>
        {spent.length === 0 ? (
          <span className="sheet-hint">no dice yet</span>
        ) : (
          FACES.map((f) => ({ f, n: spent.filter((x) => x === f).length }))
            .filter(({ n }) => n > 0)
            .map(({ f, n }) => (
              <span key={f} className="sm-chip hk">{cap(f)} {n}/{DASHBOARD_SLOTS.harkonnen[f]}</span>
            ))
        )}
        <RuleInfo id="reroll" />
      </div>
      <div className="sm-reserve" aria-label="Harkonnen reserve">
        <span><b>{r.units.regular}</b>Regular</span>
        <span><b>{r.units.elite}</b>Elite</span>
        <span><b>{r.units.special_elite}</b>Sardaukar</span>
        <span><b>{r.deploymentTokens}</b>Tokens</span>
      </div>
      {leaders.length > 0 && (
        <ul className="sm-leaders">
          {leaders.map(({ l, st }) => {
            const cardSpent = (s.harkonnenSpentLeaders ?? []).includes(l.name);
            const status = st === 'tank' ? 'regeneration tank' : cardSpent ? 'spent this round' : st === 'board' ? 'on the board · ready' : 'in the pool · ready';
            return (
              <li key={l.name}>
                <span>{l.name}</span>
                <span className={cardSpent || st === 'tank' ? 'sheet-hint' : 'sm-ready'}>{status}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

function AtreidesGlance({ game }: { game: Game }) {
  const { s } = game;
  const pool = atreidesDicePool(s);
  const used = s.atreidesDiceUsed ?? 0;
  const dp = desertPowerStatus(s);
  return (
    <>
      <div className="sm-line">
        <span className="sm-k">Dice used</span>
        <span className="mini-stepper">
          <button
            type="button"
            aria-label="Atreides dice used −1"
            disabled={used <= 0 || !!s.atreidesRoll}
            title={s.atreidesRoll ? 'Your roll is entered — fix it in the You sheet' : undefined}
            onClick={() => game.edit({ ...s, atreidesDiceUsed: used - 1 }, 'Atreides dice')}
          >−</button>
          <b>{used}/{pool}</b>
          <button
            type="button"
            aria-label="Atreides dice used +1"
            onClick={() => game.edit(s.atreidesRoll ? spendAtreidesDie(s) : { ...s, atreidesDiceUsed: used + 1 }, 'Atreides dice')}
          >+</button>
        </span>
      </div>
      {s.atreidesRoll && (
        <div className="sm-line" data-testid="sm-roll">
          <span className="sm-k">Dice left</span>
          <span>{rollSummary(s.atreidesRoll)}</span>
        </div>
      )}
      <div className="sm-line">
        <span className="sm-k">Desert Power</span>
        <span>{dp.available ? `available · ${dp.left} left` : 'not available'}</span>
        <RuleInfo id="desert-power" />
      </div>
      <div className="sm-line">
        <span className="sm-k">Bene Gesserit</span>
        <span>
          {atreidesBgHeld(s)} held{s.atreidesBgSlotted ? ' · 1 on dashboard' : ''} · {s.beneGesserit.reserve} in reserve
        </span>
        <RuleInfo id="bene-gesserit-atreides" />
      </div>
      {(tankSummary(s, 'atreides').length > 0 || tankReturned(s, 'atreides').length > 0) && (
        <div className="sm-line" data-testid="glance-tank">
          <span className="sm-k">Regen. Tank</span>
          <span>
            {[...tankSummary(s, 'atreides'), ...tankReturned(s, 'atreides').map((n) => `${n} is back`)].join(' · ')}
          </span>
          <RuleInfo id="regeneration-tank" />
        </div>
      )}
      {prescienceRow(s).length > 0 && (
        <div className="sm-line">
          <span className="sm-k">Prescience</span>
          <span>
            {prescienceRow(s)
              .map((id) => `${prescienceStatus(s, id).state === 'met' ? '✓ ' : prescienceStatus(s, id).state === 'claimed' ? '★ ' : ''}${prescienceCard(id)!.title}`)
              .join(' · ')}
          </span>
          <RuleInfo id="prescience-claims" />
        </div>
      )}
    </>
  );
}
