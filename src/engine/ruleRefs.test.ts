import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { RULES } from './ruleRefs';
import { HARKONNEN_TIPS } from './harkonnenTips';

const UI = join(__dirname, '..', 'ui2');
const uiSource = readdirSync(UI)
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => readFileSync(join(UI, f), 'utf8'))
  .join('\n');

describe('rule explanations (ⓘ buttons)', () => {
  it('every rule entry has a title, a plain-language body, and a rulebook/FAQ source', () => {
    for (const [id, r] of Object.entries(RULES)) {
      expect(r.title, id).toBeTruthy();
      expect(r.body.length, id).toBeGreaterThan(40);
      // Muad'Dib's own rules are in no book: they cite the fan-made playtest rules instead.
      expect(r.source, id).toMatch(id.startsWith('muad-') ? /Rulebook p\d+|playtest rules/ : /Rulebook p\d+|FAQ/);
    }
  });

  it('every rule entry is reachable from at least one ⓘ button in the UI', () => {
    const tipRules = new Set(HARKONNEN_TIPS.flatMap((t) => t.rules as string[]));
    const unused = Object.keys(RULES).filter((id) => !uiSource.includes(`id="${id}"`) && !uiSource.includes(`rule="${id}"`) && !tipRules.has(id));
    expect(unused).toEqual([]);
  });

  it('every ⓘ button points at a rule that exists', () => {
    const used = [...uiSource.matchAll(/<RuleInfo id="([a-z-]+)"/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(20);
    for (const id of used) expect(RULES, id).toHaveProperty(id);
  });
});
