// The six named markers, drawn like the pieces on the table so they can be matched at a glance:
// the 3 Imperium markers are arrows (The Spice Must Flow board, rulebook p21) and the 3 prescience
// markers are round tokens (rulebook p27). Own drawings, same colours and emblem shapes.

import type { ReactNode } from 'react';
import type { ImperiumPower } from '../engine/state';
import { PRESCIENCE_MARKERS } from '../engine/victory';

export const POWERS: { id: ImperiumPower; label: string }[] = [
  { id: 'choam', label: 'CHOAM' },
  { id: 'spacing_guild', label: 'Spacing Guild' },
  { id: 'landsraad', label: 'Landsraad' },
];
export const POWER_NAME = Object.fromEntries(POWERS.map((p) => [p.id, p.label])) as Record<ImperiumPower, string>;

const EMBLEM: Record<ImperiumPower, ReactNode> = {
  choam: (
    <>
      <circle cx="17" cy="12" r="7" fill="#1c1a1a" />
      <path d="M11 12a6 6 0 0 1 12 0h-1.6v3.6h-1.5V12h-2.1v4.8h-1.6V12h-2.1v3.6h-1.5V12Z" fill="#c4202f" />
    </>
  ),
  spacing_guild: (
    <g stroke="#fff" strokeWidth="1.1" fill="none">
      <circle cx="16.8" cy="12" r="5.8" />
      <circle cx="16.8" cy="12" r="3.1" fill="#fff" />
      <circle cx="20.2" cy="8.2" r="2.8" fill="#22262a" />
      <circle cx="13.6" cy="15.2" r="3" fill="#22262a" />
    </g>
  ),
  landsraad: (
    <>
      <circle cx="16.4" cy="11.6" r="7" fill="#fff" />
      <circle cx="18" cy="13" r="5.3" fill="#1f2326" />
      <path d="M18.6 6.5v12.2M12.6 14.4h10.8" stroke="#53a4b9" strokeWidth="1.1" />
    </>
  ),
};

export function PowerMark({ power }: { power: ImperiumPower }) {
  return (
    <svg className="mk mk-power" data-mark={power} viewBox="0 0 30 24" aria-hidden focusable="false">
      <path className={`mk-${power}`} d="M1.5 1.5h21l6 10.5-6 10.5h-21l5.5-10.5Z" />
      {EMBLEM[power]}
    </svg>
  );
}

const TOKEN = [
  // Kwisatz Haderach: green eye. Sand Dwellers: orange diamond. Jihad: red banner.
  <path key="k" className="mk-kwisatz" d="M3 12c4.6-7.6 13.4-7.6 18 0-4.6 7.6-13.4 7.6-18 0Z" />,
  <path key="s" className="mk-dwellers" d="M12 3.6 20.4 12 12 20.4 3.6 12Z" />,
  <path key="j" className="mk-jihad" d="M6.4 4.6h11.2v14.8L12 16.2l-5.6 3.2Z" />,
];

export function PrescienceMark({ i }: { i: number }) {
  return (
    <svg className="mk" data-mark={PRESCIENCE_MARKERS[i].key} viewBox="0 0 24 24" aria-hidden focusable="false">
      <circle cx="12" cy="12" r="11.5" fill="#16211f" />
      <g stroke="#eac666" strokeWidth="1.3" strokeLinejoin="round">{TOKEN[i]}</g>
      <path d="M12 14.8 8.2 9.6l2.6 1L12 9l1.2 1.6 2.6-1Z" fill="#eac666" />
    </svg>
  );
}

export const PowerName = ({ power }: { power: ImperiumPower }) => (
  <span className="mk-name"><PowerMark power={power} /> {POWER_NAME[power]}</span>
);
export const PrescienceName = ({ i }: { i: number }) => (
  <span className="mk-name"><PrescienceMark i={i} /> {PRESCIENCE_MARKERS[i].label}</span>
);

const NAMES = /(CHOAM|Spacing Guild|Landsraad|Kwisatz Haderach|Sand Dwellers|Jihad)/;

/** Text with the marker drawn in front of each marker's name. */
export function Marked({ children }: { children: string }) {
  return (
    <>
      {children.split(NAMES).map((part, k) => {
        const power = POWERS.find((p) => p.label === part);
        if (power) return <PowerName key={k} power={power.id} />;
        const i = PRESCIENCE_MARKERS.findIndex((m) => m.label === part);
        return i >= 0 ? <PrescienceName key={k} i={i} /> : part;
      })}
    </>
  );
}
