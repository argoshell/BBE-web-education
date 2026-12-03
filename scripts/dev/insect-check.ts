import { readFileSync } from 'node:fs';
import mixed from '../../src/sim/agents/legged/mixedWalker.json';
import { evaluateInsect, insectGait, defaultInsectRun } from '../../src/sim/agents/hexapod/insect';
import type { InsectController } from '../../src/sim/agents/hexapod/body';
const c: InsectController = process.argv[2] ? JSON.parse(readFileSync(process.argv[2], 'utf8')).controller
  : { leg: mixed.circuit, sensorWeights: mixed.sensorWeights, cross: [0, 0, 0, 0, 0], inter: [0, 0, 0, 0, 0] };
for (const seed of [1, 2, 3, 4]) { const r = evaluateInsect(c, { ...defaultInsectRun, seed }); console.log('seed', seed, 'speed', r.speed.toFixed(3), 'unsupported', r.fallen.toFixed(2)); }
const g = insectGait(c, { ...defaultInsectRun, seed: 1 }, 5);
const names = ['L1', 'L2', 'L3', 'R1', 'R2', 'R3'];
g.feet.forEach((f, l) => console.log(names[l], f.slice(200).map((x) => (x ? '.' : '#')).join('')));
