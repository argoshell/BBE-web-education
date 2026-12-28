// Writes src/sim/analysis/timescaleData.json: for the timescale explorable's evolved pair, how many of 12 starting gaps end
// together when the second agent lives faster or slower (brain and body, brain only, body only), the same for the second
// pair, and what happens with a thing that answers the agent's moves by a given amount.
//   npx tsx scripts/timescale-data.ts

import { writeFileSync } from 'node:fs';
import { lockedCount, soloRun, tsPair, tsPairB } from '../src/sim/analysis/timescale';

const exps = Array.from({ length: 49 }, (_, k) => -3 + k / 8);
const rates = exps.map((e) => Number((2 ** e).toFixed(4)));
const sweep = (f: (r: number) => number) => rates.map(f);
const answers = Array.from({ length: 41 }, (_, k) => k / 20);
const data = {
  exps, rates,
  both: sweep((r) => lockedCount(tsPair, { brain: r, body: r })),
  brain: sweep((r) => lockedCount(tsPair, { brain: r, body: 1 })),
  body: sweep((r) => lockedCount(tsPair, { brain: 1, body: r })),
  pairB: sweep((r) => lockedCount(tsPairB, { brain: r, body: r })),
  answers,
  held: answers.map((m) => Math.round(soloRun(tsPair, m).held)),
  stays: answers.map((m) => soloRun(tsPair, m).stays),
};
writeFileSync(new URL('../src/sim/analysis/timescaleData.json', import.meta.url), JSON.stringify(data) + '\n');
const band = (a: number[]) => rates.filter((_, i) => a[i] === 12);
for (const k of ['both', 'brain', 'body', 'pairB'] as const) console.log(k, 'all 12 at rates', band(data[k]).join(' '), '| some at', rates.filter((_, i) => data[k][i] > 0 && data[k][i] < 12).join(' '));
console.log('stays for answers', answers.filter((_, i) => data.stays[i]).join(' '));
