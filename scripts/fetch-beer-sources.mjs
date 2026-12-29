// Downloads Randall Beer's EvolutionaryAgents C++ sources (version 1.2) into reference/ (gitignored).
// The original code carries no license, so it is fetched rather than redistributed. Every file is checked against
// scripts/beer-sources.sha256 (the files as retrieved on 2026-10-20, still identical at the author's site on
// 2026-12-28): if the author's site ever serves something else, this fails instead of quietly changing what the
// port is compared with. With --docs it also fetches the package's documents, which nothing here needs to build.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { download } from './download.mjs';

const BASE = 'https://rdbeer.pages.iu.edu/Software/EvolutionaryAgents/';
const DOCS = ['CTRNNDoc.pdf', 'SearchDoc.pdf', 'AnimateWalk.nb'];
const dest = join(import.meta.dirname, '..', 'reference', 'beer-evolutionary-agents');
const sums = (await readFile(join(import.meta.dirname, 'beer-sources.sha256'), 'utf8')).trim().split('\n').map((l) => l.trim().split(/\s+/));

await mkdir(dest, { recursive: true });
const changed = [];
for (const [sum, f] of sums) {
  const data = await download(BASE + f);
  if (createHash('sha256').update(data).digest('hex') !== sum) { changed.push(f); continue; }
  await writeFile(join(dest, f), data);
  console.log('fetched', f);
}
if (changed.length) throw new Error(`not the files this project was checked against (SHA-256 differs): ${changed.join(', ')}`);
if (process.argv.includes('--docs')) for (const f of DOCS) { await writeFile(join(dest, f), await download(BASE + f)); console.log('fetched', f); }
