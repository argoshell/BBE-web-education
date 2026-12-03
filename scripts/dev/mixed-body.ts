import { readFileSync } from 'node:fs';
import { defaultBody } from '../../src/sim/agents/legged/body';
import { defaultRun, evaluateWalker, type WalkerParams } from '../../src/sim/agents/legged/walker';
import { RandomState } from '../../src/sim/core/random';
import { WALKERS } from '../../src/ui/explore/walker/walkers';
const p: WalkerParams = JSON.parse(readFileSync(process.argv[2], 'utf8')).params;
const sp = (q: WalkerParams, body: typeof defaultBody, cut = false) => evaluateWalker({ ...q, body, sensorCut: cut }, defaultRun, new RandomState(1)).toFixed(3);
for (const r of [0.4, 0.45, 0.5236, 0.6, 0.65, 0.7]) { const b = { ...defaultBody, forwardAngleLimit: r, backwardAngleLimit: -r }; console.log('range', r, sp(p, b), sp(p, b, true), 'cpg', sp(WALKERS.beer.params(b), b), 'r1', sp(WALKERS.reflex1.params(b), b)); }
for (const t of [0.4, 0.6, 1, 1.5, 2]) { const b = { ...defaultBody, maxTorque: defaultBody.maxTorque * t }; console.log('torque', t, sp(p, b), sp(p, b, true), 'cpg', sp(WALKERS.beer.params(b), b), 'r1', sp(WALKERS.reflex1.params(b), b)); }
