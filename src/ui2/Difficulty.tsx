// The difficulty setting: Easy / Normal / Hard, what differs between them, and the fan-made
// opponents. Shown in the More sheet; the opening screen shows the picker alone.

import { FAN_MADE, LEVELS, LEVEL_DIFFERENCES, levelInfo } from '../engine/difficulty';
import type { HarkonnenLevel } from '../engine/state';
import { Icon } from './icons';
import { RuleInfo } from './RuleInfo';

export function DifficultyPicker({ level, setLevel, full = false }: { level: HarkonnenLevel; setLevel: (l: HarkonnenLevel) => void; full?: boolean }) {
  const now = levelInfo(level);
  const official = LEVELS.some((l) => l.id === level);
  return (
    <div className="more-brain diff" data-testid="difficulty">
      <span className="more-brain-lbl" id="diff-lbl"><Icon name="mentat" size={16} /> Harkonnen difficulty</span>
      <div className="seg" role="radiogroup" aria-labelledby="diff-lbl">
        {LEVELS.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={level === l.id} className={level === l.id ? 'on' : ''} onClick={() => setLevel(l.id)}>
            {l.name}
          </button>
        ))}
      </div>
      <p className="diff-about" data-testid="difficulty-about">
        {!official && <strong>{now.name} (fan-made): </strong>}
        {now.about}
        {level === 'mahdi' && <> <RuleInfo id="mahdi-moves" label="p39–41" /></>}
      </p>
      {full && (
        <>
          <details className="tip" data-testid="difficulty-compare">
            <summary>What is the difference?</summary>
            <table className="diff-table">
              <thead>
                <tr>
                  <th scope="col" aria-label="What differs" />
                  {LEVELS.map((l) => <th key={l.id} scope="col" className={level === l.id ? 'on' : ''}>{l.name}</th>)}
                </tr>
              </thead>
              {LEVEL_DIFFERENCES.map((d) => (
                <tbody key={d.what}>
                  <tr className="diff-what"><th scope="rowgroup" colSpan={4}>{d.what}</th></tr>
                  <tr>
                    <td />
                    {d.levels.map((v, i) => <td key={LEVELS[i].id} className={level === LEVELS[i].id ? 'on' : ''}>{v}</td>)}
                  </tr>
                </tbody>
              ))}
            </table>
            <div className="tip-rules">
              Hard is the rulebook: <RuleInfo id="mahdi-moves" label="moves" /> <RuleInfo id="harkonnen-attacks" label="attacks" /> <RuleInfo id="mahdi-house" label="House die" />
            </div>
          </details>
          <details className="tip" data-testid="difficulty-fan">
            <summary>Fan-made opponents</summary>
            <p className="diff-about">
              Not in the rulebook. They move 2 legions a die like Hard, but choose for themselves, so they are less predictable. In simulated games they won about as often as Normal, and less often than Hard.
            </p>
            <div className="diff-fan" role="radiogroup" aria-label="Fan-made opponents">
              {FAN_MADE.map((l) => (
                <button key={l.id} type="button" role="radio" aria-checked={level === l.id} className={level === l.id ? 'on' : ''} onClick={() => setLevel(l.id)}>
                  <strong>{l.name}</strong> <span>{l.about}</span>
                </button>
              ))}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
