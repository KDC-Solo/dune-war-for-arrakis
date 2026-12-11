// "This round" at a glance: the standing facts of the round that otherwise live behind the dock
// sheets — the faceup tactical cards (target sietch, harvesting sector), both sides' action dice,
// the Harkonnen reinforcements deck. Shown at the foot of the docked task panel on wide screens,
// below the sheets menu (whose Log row carries what just happened).

import type { GameState, TacticalSector } from '../engine/state';
import { atreidesDicePool, atreidesBgHeld } from '../engine/beneGesserit';
import { harkonnenDiceAvailable } from '../engine/spiceMustFlow';
import { TACTICAL_CARDS } from '../engine/round';
import { Icon } from './icons';
import { RuleInfo } from './RuleInfo';
import { AreaRef, AreaRefs } from './refs';

/** The harvesting sector as its faceup card shows it: the sector of a sietch, or the 4 central sectors. */
export function HarvestingSectorRef({ sector }: { sector: TacticalSector }) {
  if (sector === 'central') return <b>the 4 central sectors</b>;
  return (
    <>
      the sector of <AreaRefs ids={TACTICAL_CARDS.filter((c) => c.sector === sector).map((c) => c.sietchId)} />
    </>
  );
}

export function RoundGlance({ s }: { s: GameState }) {
  const avail = harkonnenDiceAvailable(s);
  const hkLeft = Math.max(0, avail - (s.harkonnenDiceUsed ?? 0));
  const pool = atreidesDicePool(s);
  const atLeft = Math.max(0, pool - (s.atreidesDiceUsed ?? 0));
  const bg = atreidesBgHeld(s);
  return (
    <section className="glance" data-testid="round-glance" aria-label="This round at a glance">
      <h3 className="tp-kicker glance-h">Round {s.round} at a glance</h3>
      <dl className="glance-facts">
        <dt><Icon name="objective" size={15} /> Target</dt>
        <dd>
          <AreaRef id={s.targetSietchId!} /> <RuleInfo id="target-sietch" />
        </dd>
        {s.harvestingSector && (
          <>
            <dt><Icon name="harvester" size={15} /> Harvesting</dt>
            <dd><HarvestingSectorRef sector={s.harvestingSector} /></dd>
          </>
        )}
        <dt><Icon name="prescience" size={15} /> Your dice</dt>
        <dd data-testid="glance-at-dice">{atLeft} of {pool} left{s.atreidesBgSlotted ? ' (Bene Gesserit included)' : ''}</dd>
        {(bg > 0 || s.atreidesBgSlotted) && (
          <>
            <dt><Icon name="token" size={15} /> Bene Gesserit</dt>
            <dd data-testid="glance-bg">
              {bg} held{s.atreidesBgSlotted ? ' · 1 on your dashboard' : ''} <RuleInfo id="bene-gesserit-atreides" />
            </dd>
          </>
        )}
        <dt><Icon name="leadership" size={15} /> Harkonnen dice</dt>
        <dd data-testid="glance-hk-dice">{hkLeft} of {avail} left</dd>
        <dt><Icon name="house" size={15} /> Reinforcements</dt>
        <dd>{s.decks.reinforcements} card{s.decks.reinforcements === 1 ? '' : 's'}</dd>
      </dl>
    </section>
  );
}
