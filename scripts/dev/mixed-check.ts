import { readFileSync } from 'node:fs';
import { defaultBody } from '../../src/sim/agents/legged/body';
import { defaultRun, evaluateWalker, type WalkerParams } from '../../src/sim/agents/legged/walker';
import { RandomState } from '../../src/sim/core/random';
import { WALKERS } from '../../src/ui/explore/walker/walkers';
const p: WalkerParams = JSON.parse(readFileSync(process.argv[2], 'utf8')).params;
const sp = (q: WalkerParams, cut: boolean, f = 1, rs = new RandomState(1), randomize = false) => evaluateWalker({ ...q, sensorCut: cut, body: { ...defaultBody, maxLegForce: defaultBody.maxLegForce * f } }, { ...defaultRun, randomize }, rs);
console.log('force  mixed(intact/cut)  cpg  reflex1');
for (const f of [0.5, 0.6, 0.7, 0.8, 0.9, 1, 1.1, 1.2, 1.3, 1.4, 1.5])
  console.log(f.toFixed(1), sp(p, false, f).toFixed(3), sp(p, true, f).toFixed(3), sp(WALKERS.beer.params(), false, f).toFixed(3), sp(WALKERS.reflex1.params(), false, f).toFixed(3));
let a = 0, b = 0, wins = 0;
for (let s = 1; s <= 50; s++) { const x = sp(p, false, 1, new RandomState(s), true), y = sp(p, true, 1, new RandomState(s), true); a += x; b += y; if (x > y) wins++; }
console.log('randomized starts (50): intact', (a / 50).toFixed(4), 'cut', (b / 50).toFixed(4), 'intact faster in', wins);
console.log(JSON.stringify(p.circuit), JSON.stringify(p.sensorWeights));
