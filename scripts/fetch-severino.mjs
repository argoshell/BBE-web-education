// Downloads Gabriel Severino's Evolving_Interaction C++ (perceptual crossing, after Eduardo Izquierdo) into
// reference/evolving-interaction/ (gitignored). It is BSD-3-Clause, but it carries copies of Beer's TSearch, CTRNN and
// random classes, so like the other sources it is fetched at a pinned commit rather than redistributed.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const REPO = 'GJSeverino/Evolving_Interaction';
const SHA = '30b5d078a5fdb3de4cee5858c1f61147f175b047';
const FILES = ['CTRNN.cpp', 'CTRNN.h', 'LICENSE', 'PerceptualCrosser.cpp', 'PerceptualCrosser.h', 'README.md', 'TSearch.cpp', 'TSearch.h', 'VectorMatrix.h', 'main.cpp', 'random.cpp', 'random.h'];
const dest = join(import.meta.dirname, '..', 'reference', 'evolving-interaction');

await mkdir(dest, { recursive: true });
for (const f of FILES) {
  const res = await fetch(`https://raw.githubusercontent.com/${REPO}/${SHA}/${f}`);
  if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
  await writeFile(join(dest, f), Buffer.from(await res.arrayBuffer()));
  console.log('fetched', f);
}
