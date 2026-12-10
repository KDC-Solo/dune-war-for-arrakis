// Per-settlement steppers for the figures its two flipped Harkonnen Starting Deployment tokens
// show (setup step 6, p14). Shared by the guided setup and the round-1 Game setup sheet.

import type { ReactNode } from 'react';
import { AREAS } from '../engine/board';
import { emptyGarrisonReveal, garrisonRevealed, type GarrisonReveal } from '../engine/revealTokens';

const FIGURES: { key: keyof GarrisonReveal; label: string; short: string }[] = [
  { key: 'regular', label: 'Regular', short: 'Reg' },
  { key: 'elite', label: 'Elite', short: 'Elite' },
  { key: 'special_elite', label: 'Sardaukar', short: 'Sard' },
  { key: 'bashars', label: 'Bashar', short: 'Bash' },
];

export function GarrisonEntry({
  areas,
  reveals,
  setReveal,
  renderArea = (id) => AREAS[id]?.name ?? id,
  onActiveArea,
}: {
  areas: readonly string[];
  reveals: Record<string, GarrisonReveal>;
  setReveal: (area: string, r: GarrisonReveal) => void;
  renderArea?: (id: string) => ReactNode;
  /** The settlement whose row the player is entering (marked on the map). */
  onActiveArea?: (id: string) => void;
}) {
  return (
    <div className="garrison-wrap">
      <table className="garrison-entry" data-testid="garrison-entry">
        <thead>
          <tr>
            <th>Settlement</th>
            {FIGURES.map((f) => (
              <th key={f.key}><span className="gl-long">{f.label}</span><span className="gl-short">{f.short}</span></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {areas.map((area) => {
            const r = reveals[area] ?? emptyGarrisonReveal();
            return (
              <tr key={area} className={garrisonRevealed(r) ? 'done' : ''} onPointerDownCapture={() => onActiveArea?.(area)} onFocusCapture={() => onActiveArea?.(area)}>
                <td>{renderArea(area)}</td>
                {FIGURES.map((f) => (
                  <td key={f.key}>
                    <span className="mini-stepper">
                      <button
                        type="button"
                        aria-label={`${AREAS[area].name} ${f.label} −1`}
                        disabled={r[f.key] <= 0}
                        onClick={() => setReveal(area, { ...r, [f.key]: r[f.key] - 1 })}
                      >−</button>
                      <b>{r[f.key]}</b>
                      <button
                        type="button"
                        aria-label={`${AREAS[area].name} ${f.label} +1`}
                        disabled={r[f.key] >= 6}
                        onClick={() => setReveal(area, { ...r, [f.key]: r[f.key] + 1 })}
                      >+</button>
                    </span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
