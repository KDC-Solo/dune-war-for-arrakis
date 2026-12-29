import { describe, expect, it } from 'vitest';
import { BREAK_MS, isBreak, readSitting, saveSitting, sinceText, SITTING_KEY } from './sitting';

const fake = (v: string | null = null) => { let x = v; return { getItem: () => x, setItem: (_: string, n: string) => { x = n; } }; };

describe('a sitting', () => {
  it('ends after a break, and never on a first visit', () => {
    expect(isBreak(null, 1e12)).toBe(false);
    expect(isBreak(1e12, 1e12 + BREAK_MS)).toBe(false);
    expect(isBreak(1e12, 1e12 + BREAK_MS + 1)).toBe(true);
  });

  it('survives a reload, and a damaged or missing record', () => {
    const s = fake();
    saveSitting({ last: 5, seen: ['turn'] }, s);
    expect(readSitting(s)).toEqual({ last: 5, seen: ['turn'] });
    expect(SITTING_KEY).toMatch(/^dwfa\./);
    for (const bad of [null, 'x{', '7', '{"last":"a","seen":[1]}']) expect(readSitting(fake(bad))).toEqual({ last: null, seen: [] });
  });

  it('says how long ago in words', () => {
    const now = new Date(2026, 11, 30, 20, 0).getTime();
    const ago = (days: number, h = 20) => sinceText(new Date(2026, 11, 30 - days, h, 0).getTime(), now);
    expect([ago(0, 9), ago(1, 23), ago(5), ago(21), ago(90)]).toEqual(['earlier today', 'yesterday', '5 days ago', '3 weeks ago', '3 months ago']);
  });
});
