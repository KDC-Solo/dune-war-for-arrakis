// Muad'Dib balance report: npm run sim:muaddib -- [games per row] [workers]
// Plays every row below with the same seeds and prints a table (and JSON to MUADDIB_OUT, if set).
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { writeFileSync } from 'node:fs';
import { playGame, type GameResult, type SimOptions } from '../src/engine/muaddib/sim';

const D = (h: number, s: number, x: number) => [...Array(h).fill('hit'), ...Array(s).fill('shield'), ...Array(x).fill('special')];
const both = (name: string, o: SimOptions): [string, SimOptions][] => [[`${name} | mahdi`, { ...o, brain: 'mahdi' }], [`${name} | baron`, { ...o, brain: 'baron' }]];
const u = (regular: number, elite = 0, special_elite = 0) => ({ regular, elite, special_elite });
const rows: [string, SimOptions][] = [
  // How strong the Harkonnen stand-in is.
  ['v0.2 | mahdi', { brain: 'mahdi' }], ['v0.2 | recruit', { brain: 'recruit' }], ['v0.2 | bashar', { brain: 'bashar' }], ['v0.2 | baron', { brain: 'baron' }],
  ...both('HK random dice', { choosesDice: false }), ...both('HK greedy spice', { spice: 'greedy' }),
  // The three guesses in v0.2.
  ...both('defense 0', { tuning: { defenseCoins: 0 } }), ...both('defense 1', { tuning: { defenseCoins: 1 } }), ...both('defense 3', { tuning: { defenseCoins: 3 } }), ...both('defense 99', { tuning: { defenseCoins: 99 } }),
  ...both('never press', { tuning: { pressFactor: Infinity } }), ...both('press x1.5', { tuning: { pressFactor: 1.5 } }), ...both('press x1', { tuning: { pressFactor: 1 } }), ...both('always press', { tuning: { pressFactor: 0 } }),
  ...both('always press, 4 coins', { tuning: { pressFactor: 0, pressCoins: 4 } }),
  ...both('worm 1', { tuning: { wormStrength: 1, wildStrength: 2 } }), ...both('worm 3', { tuning: { wormStrength: 3, wildStrength: 4 } }),
  // Difficulty switches.
  ...both('whole hand', { tuning: { newestCards: 99 } }), ...both('reveal 2', { tuning: { prescienceReveal: 2 } }),
  // The unknown components.
  ...both('dice 2/2/2', { parts: { combatDie: D(2, 2, 2) } }), ...both('dice 3/2/1', { parts: { combatDie: D(3, 2, 1) } }), ...both('dice 2/1/3', { parts: { combatDie: D(2, 1, 3) } }),
  ...both('low sietches', { parts: { sietchRanks: [1, 1, 1, 1, 2, 2, 2, 3] } }), ...both('high sietches', { parts: { sietchRanks: [1, 1, 2, 2, 2, 3, 3, 3] } }),
  ...both('few worms', { parts: { wormsigns: { sand: 9, sandworm: 4, burrowing: 3 } } }), ...both('many worms', { parts: { wormsigns: { sand: 4, sandworm: 8, burrowing: 4 } } }),
  ...both('weak tokens', { parts: { atreidesTokens: [...Array(6).fill(u(1)), ...Array(4).fill(u(0, 1)), ...Array(4).fill(u(2)), ...Array(2).fill(u(1, 1))] } }),
  ...both('strong tokens', { parts: { atreidesTokens: [...Array(6).fill(u(2)), ...Array(5).fill(u(1, 1)), ...Array(5).fill(u(1, 0, 1))] } }),
];

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
function summary(rs: GameResult[]) {
  const n = rs.length;
  const at = rs.filter((r) => r.winner === 'atreides').length;
  const p = at / n;
  const per = (f: (r: GameResult) => number) => +mean(rs.map(f)).toFixed(2);
  const sum = (k: 'steps' | 'cards') => rs.reduce<Record<string, number>>((m, r) => { for (const [a, b] of Object.entries(r.stats[k])) m[a] = (m[a] ?? 0) + b / n; return m; }, {});
  const hist: Record<number, number> = {};
  for (const r of rs) hist[r.rounds] = (hist[r.rounds] ?? 0) + 1;
  return {
    n, atreides: p, se: Math.sqrt((p * (1 - p)) / n), unfinished: rs.filter((r) => !r.winner).length, rounds: per((r) => r.rounds), hist,
    roundsWhenAtreides: +mean(rs.filter((r) => r.winner === 'atreides').map((r) => r.rounds)).toFixed(2),
    roundsWhenHarkonnen: +mean(rs.filter((r) => r.winner === 'harkonnen').map((r) => r.rounds)).toFixed(2),
    supremacy: per((r) => r.supremacy), gapWhenLost: +mean(rs.filter((r) => r.winner === 'harkonnen').map((r) => r.gaps[0] + r.gaps[1] + r.gaps[2])).toFixed(2),
    pressRounds: per((r) => r.stats.pressRounds), pressedGames: +(rs.filter((r) => r.stats.pressRounds > 0).length / n).toFixed(3), winWhenPressed: +mean(rs.filter((r) => r.stats.pressRounds > 0).map((r) => Number(r.winner === 'atreides'))).toFixed(3),
    settlementAttacks: per((r) => r.stats.settlementAttacks), settlementsDestroyed: per((r) => r.stats.settlementsDestroyed), sietchesDestroyed: per((r) => r.stats.sietchesDestroyed),
    defenses: per((r) => r.stats.defenses), claims: per((r) => r.stats.claims), stations: per((r) => r.stats.stations), harvesters: per((r) => r.stats.harvesters), wormAttacks: per((r) => r.stats.wormAttacks), spice: per((r) => r.stats.spiceSupremacy),
    steps: sum('steps'), cards: sum('cards'),
  };
}
if (!isMainThread) {
  parentPort!.on('message', (i: number) => {
    const rs = Array.from({ length: workerData as number }, (_, k) => playGame(k + 1, rows[i][1]));
    parentPort!.postMessage([i, summary(rs)]);
  });
} else {
  const games = Number(process.argv[2] ?? 300);
  const workers = Number(process.argv[3] ?? 3);
  const out: Record<string, ReturnType<typeof summary>> = {};
  let next = 0;
  let left = rows.length;
  for (let w = 0; w < workers; w++) {
    const wk = new Worker(process.argv[1], { workerData: games });
    const feed = () => { if (next < rows.length) wk.postMessage(next++); else wk.terminate(); };
    wk.on('message', ([i, r]: [number, ReturnType<typeof summary>]) => {
      out[rows[i][0]] = r;
      feed();
      if (--left === 0) {
        for (const [name] of rows) { const x = out[name]; console.log(`${name.padEnd(32)} Atreides ${(x.atreides * 100).toFixed(1).padStart(5)}% ±${(x.se * 196).toFixed(1)}  rounds ${x.rounds}  press ${x.pressRounds}  settl ${x.settlementAttacks}/${x.settlementsDestroyed}  sietch ${x.sietchesDestroyed}  def ${x.defenses}`); }
        if (process.env.MUADDIB_OUT) writeFileSync(process.env.MUADDIB_OUT, JSON.stringify(out, null, 1));
      }
    });
    feed();
  }
}
