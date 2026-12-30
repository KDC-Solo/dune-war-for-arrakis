// Battle screen — a full-screen night-palette takeover for one fight (PRD §6). The two legions
// face off as icon rows; facedown tokens flip to units first; each round is entered with big
// tap counters; the engine applies casualty priority, leader strips, reinforcements, and the
// taken sietch. Commit lands in the chronicle like every other action.
//
// Works both ways: the Harkonnen AI attacking (auto-cease when outmatched, reinforcement
// discards) and the Atreides player attacking (no auto-cease — a "Cease the attack" button;
// taking a settlement destroys it and advances the prescience markers).

import { useState, type ReactNode } from 'react';
import type { GameState, Legion } from '../engine/state';
import { emptyLegion, unitCount } from '../engine/state';
import { ATREIDES_UNIT_TOTALS } from '../engine/figureBudget';
import { aftermath, battleReport, lossSections, lossText } from '../engine/battleReport';
import { mulberry32 } from '../engine/rng';
import {
  beginBattle,
  battleRoundSetup,
  resolveBattleRound,
  ceaseAttack,
  continueCostDue,
  freeRegularsNow,
  payToContinue,
  suggestedLosses,
  type BattleContext,
  type BattleSession,
  type RollResult,
} from '../engine/combat';
import { resolveCombatRoll, withSurprise, type RawRoll } from '../engine/combatRoll';
import { atreidesRetreatOptions, commitBattle, commitRetreat } from '../engine/battleApply';
import { revealDeploymentTokensNoted } from '../engine/revealTokens';
import { combatDiceDiscardBanned } from '../engine/imperiumBans';
import { areaLabel } from '../ui/describeAction';
import { Icon } from './icons';
import { Losses } from './Losses';
import { PowerName } from './Markers';
import { StepReminder } from './Refresher';
import { RuleInfo } from './RuleInfo';
import { Report } from './Shell';
import type { Game } from './useGame';

const emptyRaw = (): RawRoll => ({ hits: 0, shields: 0, specials: 0 });
const NAME: Record<Legion['faction'], string> = { harkonnen: 'Harkonnen', atreides: 'Atreides' };

/** The full-screen battle, in both modes. */
export function BattleFrame({ area, from, onClose, closeLabel = 'Close', children }: { area: string; from?: string; onClose: () => void; closeLabel?: string; children: ReactNode }) {
  return (
    <div className="battle-screen" role="dialog" aria-label={`Battle at ${areaLabel(area)}`}>
      <header className="bs-head">
        <Icon name="strategy" size={20} />
        <h2>
          Battle — {areaLabel(area)}
          {from && <span className="bs-from"> ⚔ {from}</span>}
        </h2>
        <button type="button" className="ap-close bs-close" onClick={onClose} aria-label={closeLabel}>✕</button>
      </header>
      {children}
    </div>
  );
}

/** One side's combat dice, as rolled. `who` prefixes the steppers' names when both sides have the same. */
export function RollRow({ side, title, roll, max, who, onChange }: { side: Legion['faction']; title: string; roll: RawRoll; max?: number; who?: string; onChange: (r: RawRoll) => void }) {
  const left = max === undefined ? undefined : max - roll.hits - roll.shields - roll.specials;
  return (
    <div className={`bs-rollrow ${side}`}>
      <strong>{title}</strong>
      {([['Swords', 'hits'], ['Shields', 'shields'], ['Specials', 'specials']] as const).map(([label, k]) => (
        <Count key={k} label={label} aria={who && `${who} ${label}`} value={roll[k]} max={left === undefined ? undefined : roll[k] + left} onChange={(n) => onChange({ ...roll, [k]: n })} />
      ))}
    </div>
  );
}

export function Count({ label, aria = label, value, onChange, max = 8 }: { label: string; aria?: string; value: number; onChange: (n: number) => void; max?: number }) {
  return (
    <label className="bs-count">
      {label}
      <span className="mini-stepper">
        <button type="button" aria-label={`${aria} −1`} disabled={value <= 0} onClick={() => onChange(value - 1)}>−</button>
        <b>{value}</b>
        <button type="button" aria-label={`${aria} +1`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </label>
  );
}

export function LegionCol({ l, side }: { l: Legion; side: 'harkonnen' | 'atreides' }) {
  const special = side === 'harkonnen' ? 'Sardaukar' : 'Fedaykin';
  const named = l.leaders.filter((x) => x.kind === 'named' && x.name && x.name !== 'Named').map((x) => x.name);
  const generic = l.leaders.filter((x) => x.kind === 'generic').length;
  return (
    <div className={`bs-col ${side}`}>
      <h3>{NAME[side]}</h3>
      <div className="bs-units">
        {l.units.regular > 0 && <span><Icon name="trooper" size={16} /> {l.units.regular} <em>Regular</em></span>}
        {l.units.elite > 0 && <span><Icon name="elite" size={16} /> {l.units.elite} <em>Elite</em></span>}
        {l.units.special_elite > 0 && <span><Icon name="specialElite" size={16} /> {l.units.special_elite} <em>{special}</em></span>}
        {l.deploymentTokens > 0 && <span><Icon name="token" size={16} /> {l.deploymentTokens} <em>Token{l.deploymentTokens === 1 ? '' : 's'}</em></span>}
        {generic > 0 && <span><Icon name="leader" size={16} /> {generic} <em>{side === 'harkonnen' ? 'Bashar' : 'Naib'}</em></span>}
      </div>
      {named.length > 0 && <div className="bs-named">{named.join(' · ')}</div>}
    </div>
  );
}

/** Battle Language: "in the first round, your opponent cannot roll more than 4 Combat dice". */
const BATTLE_LANGUAGE_CAP = 4;

export function BattleScreen({
  game,
  attackerArea,
  area,
  attackerFaction = 'harkonnen',
  initialSurprise = false,
  initialBattleLanguage = false,
  initialWarPlan = false,
  settle = (next) => ({ state: next }),
  onClose,
  onCancel,
}: {
  game: Game;
  /** Where the attack comes FROM (adjacent per the rules; equal to `area` only for legacy
   *  co-located states). Survivors return here on a cease; victors advance into `area`. */
  attackerArea: string;
  area: string;
  /** Which side is attacking — the Harkonnen AI or the Atreides player. */
  attackerFaction?: Legion['faction'];
  /** Pre-tick Surprise (a Leadership surprise attack or a card that grants one). */
  initialSurprise?: boolean;
  /** Pre-tick Battle Language (the attack came from that card): Harkonnen max 4 dice in round 1. */
  initialBattleLanguage?: boolean;
  /** Pre-tick War Plan (the attack came from that card): +1 Atreides Combat die every round. */
  initialWarPlan?: boolean;
  /** What the attack costs (your die, their ornithopter): paid with the battle's result, in the
   *  same undo step, so a cancelled attack costs nothing. */
  settle?: (next: GameState) => { state: GameState; note?: string };
  /** ✕ before the result is applied: the attack didn't happen. */
  onCancel: () => void;
  /** The battle was applied. `revealAt`: a victorious Harkonnen legion advanced onto a wormsign there — open that area
   *  so the token is revealed at once (p30, "even if it advances after a victorious battle"). */
  onClose: (revealAt?: string) => void;
}) {
  const { s, commit } = game;
  const defenderFaction: Legion['faction'] = attackerFaction === 'harkonnen' ? 'atreides' : 'harkonnen';
  const attacker = s.legions.find((l) => l.faction === attackerFaction && l.area === attackerArea);
  const realDefender = s.legions.find((l) => l.faction === defenderFaction && l.area === area);
  // An undefended stronghold can still be attacked: the battle is automatically won (rulebook
  // p27, "no combat roll is required") — model it as a fight against an empty legion.
  const defendedStronghold =
    defenderFaction === 'atreides'
      ? s.sietches.some((si) => si.area === area && !si.destroyed)
      : s.settlements.some((st) => st.area === area && !st.destroyed);
  const undefended = !realDefender && defendedStronghold;
  const defender = realDefender ?? (undefended ? emptyLegion(defenderFaction, area) : undefined);

  const needReveal = (attacker?.deploymentTokens ?? 0) > 0 || (defender?.deploymentTokens ?? 0) > 0;
  const [reveal, setReveal] = useState(
    needReveal
      ? {
          atk: { regular: attacker?.deploymentTokens ?? 0, elite: 0, special_elite: 0 },
          def: { regular: defender?.deploymentTokens ?? 0, elite: 0, special_elite: 0 },
          // Harkonnen tokens can also hide a Bashar Leader (rulebook p15 token symbols).
          atkBashars: 0,
          defBashars: 0,
        }
      : null,
  );
  const [session, setSession] = useState<BattleSession | null>(null);
  const [surprise, setSurprise] = useState(initialSurprise);
  const [battleLanguage, setBattleLanguage] = useState(initialBattleLanguage);
  /** War Plan: "If a battle starts, gain 1 Combat die during each battle round" (Atreides only). */
  const [warPlan, setWarPlan] = useState(initialWarPlan);
  /** Battle Language only exists for the Atreides player; the cap lives on the session's context
   *  so it can still be ticked once round 1's dice are shown (nothing is rolled yet). */
  const toggleBattleLanguage = (on: boolean) => {
    setBattleLanguage(on);
    setSession((cur) => (cur && cur.rounds === 0 ? { ...cur, ctx: { ...cur.ctx, harkonnenRound1Cap: on ? BATTLE_LANGUAGE_CAP : undefined } } : cur));
  };
  const [att, setAtt] = useState<RawRoll>(emptyRaw);
  const [def, setDef] = useState<RawRoll>(emptyRaw);
  // Planning cards the Atreides player discards from hand this round (+1 die each, rulebook
  // battle sequence step 1). The hand is physical — this only raises the dice count to roll.
  const [atCards, setAtCards] = useState(0);
  /** This round's dice, entered but not applied: the losses are taken off the board first. */
  const [rolled, setRolled] = useState<{ attacker: RollResult; defender: RollResult } | null>(null);
  /** You are picking where your defending legion retreats to. */
  const [retreating, setRetreating] = useState(false);
  /** …and where it goes: shown with everything else that moves before it is applied. */
  const [retreatArea, setRetreatArea] = useState<string | null>(null);
  /** The same draw for what is shown and what is applied (a new Target Sietch is random). */
  const [drawSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));
  /** ✕ tapped with rounds already entered: ask before throwing them away. */
  const [leaving, setLeaving] = useState(false);
  const fought = !!session && (!!rolled || session.rounds > 0 || session.status !== 'ongoing');
  const applyBattle = (sess: BattleSession, result: { state: GameState; note?: string }, headline: string, text: string) => {
    const paid = settle(result.state);
    commit(paid.state, {
      headline,
      text,
      note: [result.note, paid.note].filter(Boolean).join(' · ') || undefined,
      details: battleReport(s, sess, result.state, paid.note),
    });
    return paid.state;
  };

  const sietch = s.sietches.find((si) => si.area === area && !si.destroyed);
  const settlement = s.settlements.find((st) => st.area === area && !st.destroyed);
  // The defender's stronghold rank: a sietch shields an Atreides defender, a settlement a
  // Harkonnen one (extra defender dice + the attacker's continue cost).
  const defenseRank = defenderFaction === 'atreides' ? sietch?.rank : settlement?.rank;
  // Attacking a sietch flips its rank token (rulebook): an unrevealed rank must be entered
  // before the battle starts — the defender adds it to their combat dice.
  const needRank = attackerFaction === 'harkonnen' && !!sietch && !sietch.revealed;
  const chooseRank = (rank: 1 | 2 | 3) => {
    commit(
      { ...s, sietches: s.sietches.map((si) => (si.area === area ? { ...si, revealed: true, rank } : si)) },
      { headline: 'Sietch revealed', text: `${areaLabel(area)} — rank ${rank}` },
    );
  };

  const start = (atkL: Legion, defL: Legion) => {
    const ctx: BattleContext = {
      attacker: atkL,
      defender: defL,
      defenderSettlementRank: defenseRank ?? undefined,
      surprise,
      // The bot spends reinforcement cards to reach 6 dice on WHICHEVER side it fights
      // (solo combat criteria: "If a battle starts…"), so pass the deck for both directions.
      reinforcements: s.decks.reinforcements,
      landsraadBan: combatDiceDiscardBanned(s.spice.activeBans),
      harkonnenRound1Cap: attackerFaction === 'atreides' && battleLanguage ? BATTLE_LANGUAGE_CAP : undefined,
      freeRegulars: {
        harkonnen: s.harkonnenReserve.units.regular,
        atreides: ATREIDES_UNIT_TOTALS.regular - s.legions.reduce((n, l) => n + (l.faction === 'atreides' ? l.units.regular : 0), 0),
      },
    };
    setSession(beginBattle(ctx));
    setAtt(emptyRaw());
    setDef(emptyRaw());
    setAtCards(0);
  };

  const confirmReveal = () => {
    if (!reveal || !attacker || !defender) return;
    let next = s;
    const notes: string[] = [];
    if (attacker.deploymentTokens > 0) {
      const r = revealDeploymentTokensNoted(next, attackerArea, attackerFaction, reveal.atk, reveal.atkBashars);
      next = r.state;
      if (r.note) notes.push(`${areaLabel(attackerArea)}: ${r.note}`);
    }
    if (defender.deploymentTokens > 0) {
      const r = revealDeploymentTokensNoted(next, area, defenderFaction, reveal.def, reveal.defBashars);
      next = r.state;
      if (r.note) notes.push(`${areaLabel(area)}: ${r.note}`);
    }
    commit(next, { headline: 'Tokens revealed', text: areaLabel(area), ...(notes.length ? { note: notes.join(' · ') } : {}) });
    const a = next.legions.find((l) => l.faction === attackerFaction && l.area === attackerArea)!;
    const d = next.legions.find((l) => l.faction === defenderFaction && l.area === area) ?? emptyLegion(defenderFaction, area);
    setReveal(null);
    start(a, d);
  };

  const enterRoll = () => {
    if (!session) return;
    setRolled({
      attacker: resolveCombatRoll(withSurprise(att, battleRoundSetup(session).surprise), session.attacker.leaders, session.defender.units.special_elite),
      defender: resolveCombatRoll(def, session.defender.leaders, session.attacker.units.special_elite),
    });
    setRetreating(false);
  };
  /** `mine`: what is left of your legion, when it took Hits. */
  const takeLosses = (mine?: Legion) => {
    if (!session || !rolled) return;
    setSession(resolveBattleRound(session, rolled, mine));
    setRolled(null);
    setAtt(emptyRaw());
    setDef(emptyRaw());
    setAtCards(0); // hand discards are chosen anew each round
  };

  const wormsignAfter = (state: typeof s) =>
    attackerFaction === 'harkonnen' &&
    state.wormsigns.some((w) => w.area === area) &&
    state.legions.some((l) => l.faction === 'harkonnen' && l.area === area)
      ? area
      : undefined;

  const retreatResult = session && retreatArea ? commitRetreat(s, session, retreatArea, mulberry32(drawSeed)) : null;
  const retreat = () => {
    if (!session || !retreatArea || !retreatResult) return;
    const state = applyBattle(session, retreatResult, 'You retreat', `${areaLabel(area)} → ${areaLabel(retreatArea)}`);
    onClose(wormsignAfter(state));
  };

  /** Your attack won from next door (or by sandriding): move in, or stay (p26). */
  const mayStay =
    session?.status === 'attacker_won' && attackerFaction === 'atreides' && attackerArea !== area &&
    unitCount(session.attacker) > 0;
  const leavesSietch = s.sietches.some((x) => x.area === attackerArea && !x.destroyed);

  const resultOf = (sess: BattleSession, stay = false) => commitBattle(s, sess, mulberry32(drawSeed), stay);
  const nobodyLeft = !!session && unitCount(session.attacker) === 0 && unitCount(session.defender) === 0;
  const finish = (stay = false) => {
    if (!session) return;
    const who = NAME[attackerFaction];
    const outcomes: Record<Exclude<BattleSession['status'], 'ongoing'>, string> = {
      attacker_won: `${who} victory — defender eliminated`,
      defender_survived: `${who} cease the attack`,
      attacker_eliminated: nobodyLeft ? 'both legions destroyed, nobody wins' : `${who} attackers wiped out`,
    };
    const state = applyBattle(
      session,
      resultOf(session, stay),
      'Battle',
      `${attackerArea !== area ? `${areaLabel(attackerArea)} → ` : ''}${areaLabel(area)} — ${outcomes[session.status as Exclude<BattleSession['status'], 'ongoing'>] ?? 'resolved'}`,
    );
    onClose(session.status === 'attacker_won' ? wormsignAfter(state) : undefined);
  };

  const owes = !!session && continueCostDue(session);
  const setup = session && session.status === 'ongoing' && !rolled && !owes && !retreatArea ? battleRoundSetup(session) : null;
  /** The round as entered, with the usual losses: what each side loses. */
  const outcome = session && rolled ? resolveBattleRound(session, rolled).losses!.slice(-2) : [];
  const yourLoss = outcome.find((l) => l.before.faction === 'atreides' && l.hits > 0 && unitCount(l.before) > 0);
  const steps = session && session.status !== 'ongoing' ? aftermath(s, session, resultOf(session).state) : [];
  const atkName = NAME[attackerFaction];
  const defName = NAME[defenderFaction];

  return (
    <BattleFrame area={area} from={attackerArea !== area ? `${atkName} from ${areaLabel(attackerArea)}` : undefined} onClose={() => (fought ? setLeaving(true) : onCancel())} closeLabel="Cancel the attack">
      {leaving && (
        <div className="bs-panel" role="alertdialog" aria-label="Cancel this attack?" data-testid="bs-leave">
          <p className="bs-note">
            Cancel this attack? The rounds you entered are thrown away and nothing is spent. Put any casualties back on the board.
          </p>
          <div className="bs-advance">
            <button type="button" className="g-primary" onClick={() => setLeaving(false)}>Keep fighting</button>
            <button type="button" className="as-btn" onClick={onCancel}>Cancel the attack</button>
          </div>
        </div>
      )}
      {!attacker || !defender ? (
        <p className="bs-note">The attacking {atkName} legion or the {defName} defenders are missing.</p>
      ) : (
        <>
          <div className="bs-cols">
            <LegionCol l={session?.attacker ?? attacker} side={attackerFaction} />
            <div className="bs-vs">
              {session ? <span className="bs-round">R{session.rounds + (session.status === 'ongoing' ? 1 : 0)}</span> : 'VS'}
              {sietch && <span className="bs-sietch"><Icon name="sietch" size={14} /> rank {sietch.revealed ? sietch.rank ?? '?' : '?'}</span>}
              {settlement && defenderFaction === 'harkonnen' && (
                <span className="bs-sietch"><Icon name="settlement" size={14} /> rank {settlement.rank}</span>
              )}
            </div>
            <LegionCol l={session?.defender ?? defender} side={defenderFaction} />
          </div>

          {session?.status !== 'attacker_won' && <StepReminder topic="battle" later={(session?.rounds ?? 0) > 0} />}

          {needRank && (
            <div className="bs-panel">
              <p className="bs-note">
                The attack flips the sietch's rank token — what does it show? (The defender adds
                the rank to their Combat dice.)
              </p>
              <div className="bs-rankrow">
                {[1, 2, 3].map((r) => (
                  <button key={r} type="button" className="as-btn bs-rank" onClick={() => chooseRank(r as 1 | 2 | 3)}>
                    Rank {r}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!needRank && reveal && (
            <div className="bs-panel">
              <p className="bs-note">Flip the facedown tokens — enter the units they reveal.</p>
              <label className="bs-surprise">
                <input type="checkbox" checked={surprise} onChange={(e) => setSurprise(e.target.checked)} />
                Surprise attack (+1 attacker result, first round)
              </label>
              <RuleInfo id="surprise" />
              {attacker.deploymentTokens > 0 && (
                <div className="bs-rollrow">
                  <strong>{atkName} ×{attacker.deploymentTokens}</strong>
                  <Count label="Regular" value={reveal.atk.regular} onChange={(n) => setReveal({ ...reveal, atk: { ...reveal.atk, regular: n } })} />
                  <Count label="Elite" value={reveal.atk.elite} onChange={(n) => setReveal({ ...reveal, atk: { ...reveal.atk, elite: n } })} />
                  <Count label={attackerFaction === 'harkonnen' ? 'Sardaukar' : 'Fedaykin'} value={reveal.atk.special_elite} onChange={(n) => setReveal({ ...reveal, atk: { ...reveal.atk, special_elite: n } })} />
                  {attackerFaction === 'harkonnen' && (
                    <Count label="Bashar" value={reveal.atkBashars} onChange={(n) => setReveal({ ...reveal, atkBashars: n })} />
                  )}
                </div>
              )}
              {defender.deploymentTokens > 0 && (
                <div className="bs-rollrow">
                  <strong>{defName} ×{defender.deploymentTokens}</strong>
                  <Count label="Regular" value={reveal.def.regular} onChange={(n) => setReveal({ ...reveal, def: { ...reveal.def, regular: n } })} />
                  <Count label="Elite" value={reveal.def.elite} onChange={(n) => setReveal({ ...reveal, def: { ...reveal.def, elite: n } })} />
                  <Count label={defenderFaction === 'harkonnen' ? 'Sardaukar' : 'Fedaykin'} value={reveal.def.special_elite} onChange={(n) => setReveal({ ...reveal, def: { ...reveal.def, special_elite: n } })} />
                  {defenderFaction === 'harkonnen' && (
                    <Count label="Bashar" value={reveal.defBashars} onChange={(n) => setReveal({ ...reveal, defBashars: n })} />
                  )}
                </div>
              )}
              <button className="g-primary" onClick={confirmReveal}>Reveal &amp; begin</button>
            </div>
          )}

          {!needRank && !reveal && !session && (
            <div className="bs-panel">
              {undefended ? (
                <p className="bs-note">
                  The {defenderFaction === 'atreides' ? 'sietch' : 'settlement'} is undefended — the
                  battle is automatically won, no combat roll required (rulebook p27).
                  <RuleInfo id="undefended" />
                </p>
              ) : (
                <label className="bs-surprise">
                  <input type="checkbox" checked={surprise} onChange={(e) => setSurprise(e.target.checked)} />
                  Surprise attack (+1 attacker result, first round)
                </label>
              )}
              <button className="g-primary" onClick={() => start(attacker, defender)}>
                {undefended ? '⚔ Take it' : '⚔ Begin battle'}
              </button>
            </div>
          )}

          {session && setup && (() => {
            // The Atreides side may discard planning cards from hand for +1 die each (cap 6).
            const atkIsAt = attackerFaction === 'atreides';
            const atBase = atkIsAt ? setup.attackerDice : setup.defenderDice;
            const atBonus = atkIsAt && warPlan ? 1 : 0;
            const atDice = Math.min(6, atBase + atBonus + atCards);
            const attackerDice = atkIsAt ? atDice : setup.attackerDice;
            const defenderDice = atkIsAt ? setup.defenderDice : atDice;
            const banned = !!session.ctx.landsraadBan;
            return (
            <div className="bs-panel">
              <p className="bs-note">
                <Icon name="mentat" size={14} /> Harkonnen reinforcements deck: <b>{session.reinforcements}</b> card{session.reinforcements === 1 ? '' : 's'}
                {banned
                  ? <> — <PowerName power="landsraad" /> Ban: no discards. </>
                  : setup.discards > 0
                    ? ` — discards ${setup.discards} this round to reach ${setup.harkonnenCap} dice (remove ${setup.discards === 1 ? 'it' : 'them'} from the physical deck).`
                    : session.reinforcements > 0
                      ? ' — none needed this round.'
                      : ' — empty.'}
                <RuleInfo id="reinforcements" />
              </p>
              {atkIsAt && session.rounds === 0 && (
                <label className="bs-surprise" data-testid="bs-battle-language">
                  <input type="checkbox" checked={battleLanguage} onChange={(e) => toggleBattleLanguage(e.target.checked)} />
                  Battle Language played — the Harkonnen roll at most {BATTLE_LANGUAGE_CAP} dice this round
                  <RuleInfo id="battle-language" />
                </label>
              )}
              {atkIsAt && (
                <label className="bs-surprise" data-testid="bs-war-plan">
                  <input type="checkbox" checked={warPlan} onChange={(e) => setWarPlan(e.target.checked)} />
                  War Plan played — +1 Combat die for you every round of this battle (max 6)
                  <RuleInfo id="war-plan" />
                </label>
              )}
              <div className="bs-rollrow atreides">
                <strong>Your Planning cards</strong>
                <Count label="Discards" value={atCards} onChange={setAtCards} max={Math.max(0, 6 - atBase - atBonus)} />
                <span className="bs-note">+1 die each — discard them from your hand</span>
                <RuleInfo id="hand-discards" />
              </div>
              <p className="bs-note">
                Roll <b>{attackerDice}</b> {atkName} and <b>{defenderDice}</b> {defName} dice, then enter the results:
              </p>
              <p className="bs-note bs-hintline">
                Dice = units in the legion + discarded cards{atBonus ? ' (+1 War Plan for you)' : ''}, max 6. Leaders add no dice — each converts 1 ✴ Special
                you roll into its combat strip (a generic Naib/Bashar = 1 hit).
                {defenseRank ? ` The defender rolls +${defenseRank} for the ${defenderFaction === 'atreides' ? 'sietch' : 'settlement'} rank.` : ''}
                {setup.surprise ? ' Surprise attack: the attacker gets 1 extra ✴ Special this round — the app adds it, so enter only the dice.' : ''}
                {setup.harkonnenCap < 6 ? ` Battle Language: the Harkonnen roll at most ${setup.harkonnenCap} this round.` : ''}
                <RuleInfo id="battle-dice" />
                <RuleInfo id="harkonnen-hits" label="bot casualties" />
                {attackerFaction === 'harkonnen' && <RuleInfo id="harkonnen-cease" label="when it stops" />}
                {attackerFaction === 'harkonnen' && sietch && <RuleInfo id="continue-hit" label="no continue cost" />}
              </p>
              <RollRow side={attackerFaction} title={atkName} roll={att} onChange={setAtt} />
              <RollRow side={defenderFaction} title={defName} roll={def} onChange={setDef} />
              <button className="g-primary" onClick={enterRoll}>Apply round</button>
              {attackerFaction === 'atreides' && session.rounds > 0 && session.paidRound !== session.rounds && (
                <button className="as-btn bs-cease" onClick={() => setSession(ceaseAttack(session))}>
                  🏳 Cease the attack
                </button>
              )}
              {attackerFaction === 'harkonnen' && session.rounds > 0 && (() => {
                const outs = atreidesRetreatOptions(s, session.defender);
                if (outs.length === 0) return null;
                return retreating ? (
                  <div className="bs-retreat" data-testid="bs-retreat">
                    <p className="bs-note">
                      Where does your legion go? The Harkonnen then move in{sietch ? ', and the sietch is destroyed' : ''}. <RuleInfo id="retreat-solo" />
                    </p>
                    <div className="at-tools">
                      {outs.map((a) => <button key={a} type="button" className="as-btn" onClick={() => { setRetreatArea(a); setRetreating(false); }}>{areaLabel(a)}</button>)}
                    </div>
                    <button type="button" className="as-btn" onClick={() => setRetreating(false)}>Stay and fight</button>
                  </div>
                ) : (
                  <button type="button" className="as-btn bs-cease" data-testid="bs-retreat-open" onClick={() => setRetreating(true)}>Retreat instead…</button>
                );
              })()}
              {attackerFaction === 'atreides' && defenseRank && (
                <p className="bs-note bs-hintline">
                  After each round here, your legion takes 1 Hit to keep attacking, or ceases.
                  <RuleInfo id="continue-hit" />
                </p>
              )}
            </div>
            );
          })()}

          {session && rolled && (
            <div className="bs-panel" data-testid="bs-losses">
              <p className="bs-note"><b>Round {session.rounds + 1}: take these figures off the board now.</b> {outcome.some((l) => l.before.faction === 'harkonnen' && l.hits > 0) && <RuleInfo id="harkonnen-hits" />}</p>
              <ul className="pp-list">
                {outcome.filter((l) => l !== yourLoss).map((l) => <li key={l.before.faction}>{lossText(l)}</li>)}
              </ul>
              {yourLoss ? (
                <Losses
                  legion={yourLoss.before}
                  hits={yourLoss.hits}
                  suggested={yourLoss.after}
                  freeRegulars={freeRegularsNow(session, 'atreides')}
                  rule="taking-hits"
                  actions={<button type="button" className="as-btn" onClick={() => setRolled(null)}>← Change the dice</button>}
                  onTake={takeLosses}
                />
              ) : (
                <div className="dc-actions">
                  <button type="button" className="as-btn" onClick={() => setRolled(null)}>← Change the dice</button>
                  <button type="button" className="g-primary" onClick={() => takeLosses()}>Continue</button>
                </div>
              )}
            </div>
          )}

          {session && owes && !rolled && (
            <div className="bs-panel" data-testid="bs-pay">
              <Losses
                legion={session.attacker}
                hits={1}
                suggested={suggestedLosses(session.attacker, 1, freeRegularsNow(session, 'atreides'))}
                freeRegulars={freeRegularsNow(session, 'atreides')}
                rule="continue-hit"
                lead={<>Attack again? At a settlement your legion takes <b>1 Hit</b> first.</>}
                actions={<button type="button" className="as-btn" onClick={() => setSession(ceaseAttack(session))}>🏳 Cease the attack</button>}
                onTake={(mine) => setSession(payToContinue(session, mine))}
              />
            </div>
          )}

          {session && retreatResult && retreatArea && (
            <div className="bs-panel bs-outcome" data-testid="bs-retreat-plan">
              <h3 className="at">You retreat to {areaLabel(retreatArea)}</h3>
              <Report sections={[{ title: 'Now on the table', lines: aftermath(s, session, retreatResult.state) }]} />
              <div className="bs-advance">
                <button type="button" className="as-btn" onClick={() => setRetreatArea(null)}>Back</button>
                <button type="button" className="g-primary" onClick={retreat}>Retreat</button>
              </div>
            </div>
          )}

          {session && session.status !== 'ongoing' && (
            <div className="bs-panel bs-outcome" data-testid="bs-outcome">
              <h3 className={session.status === 'attacker_won' ? (attackerFaction === 'harkonnen' ? 'hk' : 'at') : session.status === 'attacker_eliminated' ? (attackerFaction === 'harkonnen' ? 'at' : 'hk') : 'at'}>
                {session.status === 'attacker_won'
                  ? `☠ The ${atkName} take the field`
                  : session.status === 'attacker_eliminated'
                    ? nobodyLeft ? 'Both legions are destroyed: nobody wins' : '☀ The attackers are wiped out'
                    : '🛡 The defenders hold'}
              </h3>
              <Report sections={[{ title: mayStay ? 'If you move in' : 'Now on the table', lines: steps.length > 0 ? steps : ['Nothing else changes: both legions stay where they are.'] }]} />
              {(session.losses?.length ?? 0) > 0 && (
                <details className="bs-lost">
                  <summary>All losses of this battle</summary>
                  <Report sections={lossSections(session)} />
                </details>
              )}
              {mayStay && leavesSietch && (
                <p className="bs-note">Moving in leaves your sietch at {areaLabel(attackerArea)} undefended.</p>
              )}
              {mayStay ? (
                <div className="bs-advance" data-testid="bs-advance">
                  <button className="g-primary" onClick={() => finish()}>Move into {areaLabel(area)}</button>
                  <button type="button" className="as-btn" onClick={() => finish(true)}>Stay in {areaLabel(attackerArea)}</button>
                  <RuleInfo id="advance" />
                </div>
              ) : (
                <button className="g-primary" onClick={() => finish()}>Apply to the game</button>
              )}
            </div>
          )}
        </>
      )}
    </BattleFrame>
  );
}
