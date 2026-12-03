import { defaultBody } from '../../src/sim/agents/legged/body';
import { defaultRun, evaluateWalker, type WalkerParams } from '../../src/sim/agents/legged/walker';
import { RandomState } from '../../src/sim/core/random';
import { WALKERS } from '../../src/ui/explore/walker/walkers';
const sp = (q: WalkerParams, g: number, cut = false) => evaluateWalker({ ...q, sensorCut: cut, body: { ...defaultBody, legLength: 15 * g, jointHeight: 12.5 * g, instabilityDistance: 20 * g } }, defaultRun, new RandomState(1)).toFixed(3);
for (const g of [0.7, 0.8, 0.9, 1, 1.1, 1.25, 1.4]) console.log(g, 'mixed', sp(WALKERS.mixed.params(), g), sp(WALKERS.mixed.params(), g, true), 'cpg', sp(WALKERS.beer.params(), g), 'r1', sp(WALKERS.reflex1.params(), g));
