// Writes src/sim/analysis/reuseData.json: for each of the site's multifunctional networks, the lesion sweeps and activity
// statistics of reuseTable (src/sim/analysis/reuse.ts), rounded to four places.
//   npx tsx scripts/reuse-data.ts

import { writeFileSync } from 'node:fs';
import { REUSE_PRESETS, reuseNet, reuseTable } from '../src/sim/analysis/reuse';

const round = (v: unknown): unknown => (Array.isArray(v) ? v.map(round) : typeof v === 'number' ? Number(v.toFixed(4)) : v);
const tables = REUSE_PRESETS.map((_, k) => { const t = reuseTable(reuseNet(k)); return Object.fromEntries(Object.entries(t).map(([key, v]) => [key, round(v)])); });
writeFileSync(new URL('../src/sim/analysis/reuseData.json', import.meta.url), JSON.stringify(tables) + '\n');
console.log(tables.length, 'tables');
