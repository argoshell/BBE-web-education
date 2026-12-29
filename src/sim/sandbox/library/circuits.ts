// The sandbox library's circuits: the site's neural circuits (CTRNNs) opened as equations. Every text is built from
// the parameter objects the pages themselves use, so an entry cannot drift from the site; each is checked against the
// site's own implementation in tests/sandboxLibraryCircuits.test.ts.

import type { CTRNNParams } from '../../core/ctrnn';
import { beerCpg, chielCpg } from '../../agents/legged';
import { defaultRun as walkerRun } from '../../agents/legged/walker';
import { centerCrossingBiases, simpleOscillator } from '../../agents/oscillator';
import { TS_DT, TS_OBJECTS, TS_RING, TS_SHADOW, TS_SPEED } from '../../agents/timescale/body';
import { ADAPT_RADIUS, DEFAULT_DT, envCorner } from '../../agents/ultrastable/model';
import { paperFigure4 } from '../../agents/ultrastable/presets';
import { circuitAt } from '../../analysis/biasMap';
import { LB, LIMIT, loneNeuron, PAIRS, PAIR_HP, UB } from '../../analysis/homeorhythm';
import { seqNet, TRIGGER_LEN } from '../../analysis/sequence';
import { tsPair, WORLD_START } from '../../analysis/timescale';
import { DRIVEN_OSCILLATOR } from '../../../ui/explore/ctrnn/circuits';
import { circuitText, num } from '../circuit';
import type { LibraryEntry } from './types';

// ------------------------------------------------------------------ writing a circuit out, where circuitText has no option for it

const list = (a: ArrayLike<number>) => `[${Array.from(a, num).join(', ')}]`;

/** The weights as circuitText writes them: one row for each sending neuron. */
function weightLines(c: CTRNNParams): string[] {
  const n = c.size;
  return [
    '# w[from, to]: one row for each sending neuron',
    'w = [',
    ...Array.from({ length: n }, (_, i) => `  ${list(c.weights.slice(i * n, (i + 1) * n))}${i < n - 1 ? ',' : ''}`),
    ']',
  ];
}

/** Title, notes, and a circuit's numbers, in circuitText's order. */
const head = (title: string, notes: string[], c: CTRNNParams): string[] => [
  `# ${title}`, ...notes.map((s) => `# ${s}`), `N = ${c.size}`, `tau = ${list(c.taus)}`, `theta = ${list(c.biases)}`, `g = ${list(c.gains)}`, ...weightLines(c),
];

const settings = (method: 'euler' | 'rk4' | null, step: number, duration: number): string[] =>
  ['', ...(method ? [`method ${method}`] : []), `step ${num(step)}`, `duration ${num(duration)}`];

const join = (lines: string[]) => `${lines.join('\n')}\n`;

// ------------------------------------------------------------------ 1. the oscillator lab's two neurons

// The lab's own run: Euler at 0.01 for 250 time units from states drawn in [-0.5, 0.5] (seed 1)
const oscText = circuitText(simpleOscillator, {
  title: 'A rhythm from two neurons',
  notes: ['Each neuron excites itself; neuron 1 inhibits neuron 2, and neuron 2 excites neuron 1.'],
  randomStart: [-0.5, 0.5], step: 0.01, duration: 250,
});

// ------------------------------------------------------------------ 2. one self-connected neuron

/** The neuron of the CTRNN page's memory figure: self-weight 6 with the bias that centers it (-3). */
export const MEMORY_NEURON: CTRNNParams = (() => {
  const c: CTRNNParams = { size: 1, taus: [1], biases: [0], gains: [1], weights: [6] };
  return { ...c, biases: centerCrossingBiases(c) };
})();

// One neuron reads better without indices, and its sliders cover the ranges of the page's own controls
const neuronText = join([
  '# A switch from one neuron',
  '# A neuron that excites itself with weight w; theta is its bias.',
  `tau = ${num(MEMORY_NEURON.taus[0])}`,
  `w = ${num(MEMORY_NEURON.weights[0])} in -6..10`,
  `theta = ${num(MEMORY_NEURON.biases[0])} in -8..4`,
  '# A steady input from outside',
  'I = 0 in -3..3',
  '',
  'o = sigma(y + theta)',
  "y' = (-y + w*o + I) / tau",
  ...settings('euler', 0.02, 24),
]);

// ------------------------------------------------------------------ 3. a rhythm that starts at folds

/** The weights of the CTRNN pages' opening circuit (7, -5, 5, 7) at their center-crossing biases (-6, -1): where the
 *  two-neuron map page puts its dot, on the line theta[2] = -1 along which it varies theta[1]. */
export const FOLD_RHYTHM: CTRNNParams = (() => {
  const c = circuitAt(DRIVEN_OSCILLATOR, 0, 0);
  const [t1, t2] = centerCrossingBiases(c);
  return circuitAt(DRIVEN_OSCILLATOR, t1, t2);
})();

const foldText = circuitText(FOLD_RHYTHM, {
  title: 'A rhythm that begins at full size',
  notes: ['Each neuron excites itself; neuron 1 inhibits neuron 2, and neuron 2 excites neuron 1.', 'The biases are at the center-crossing point: change theta[1] to walk across the map.'],
  start: [1, 1], step: 0.05, duration: 150,
});

// ------------------------------------------------------------------ 4, 5. the walker's pattern generators, without the leg

const cpg5Text = circuitText(beerCpg, {
  title: 'A five-neuron walking rhythm',
  notes: ['In the walker, neuron 1 puts the foot down (output above 0.5), neuron 2 swings the leg backward', 'and neuron 3 swings it forward; neurons 4 and 5 drive nothing.'],
  step: walkerRun.dt, duration: walkerRun.duration,
});

const cpg3Text = circuitText(chielCpg, {
  title: 'A walking rhythm made of switches',
  notes: ['Neuron 1 is FT (foot down when its output is above 0.5), neuron 2 is BS (backward swing),', 'neuron 3 is FS (forward swing).'],
  step: walkerRun.dt, duration: walkerRun.duration,
});

// ------------------------------------------------------------------ 6. the ultrastable pair

/** The environment the entry opens in: the paper's environment 3, whose corner of output space is (1, 1). */
export const ULTRASTABLE_ENV = 2;

const ultraText = (() => {
  const u = paperFigure4, c = u.circuit;
  return join([
    ...head('A circuit that searches until it is adapted', ['Two neurons and a slow variable E that rises while the circuit is not adapted and pushes on both.'], c),
    '# gw: how strongly E pushes each neuron',
    `gw = ${list(u.proxyWeights)}`,
    `tauE = ${num(u.tauE)}`,
    '# The environment: the corner of output space the circuit should be near, and how near counts as adapted',
    `corner = ${list(envCorner(ULTRASTABLE_ENV, u.constrained))}`,
    `radius = ${num(ADAPT_RADIUS)} in 0..1.5`,
    '',
    'o[i] = sigma(g[i]*(y[i] + theta[i])) for i in 1..N',
    "y[i]' = (-y[i] + sum(j in 1..N, w[j, i]*o[j]) + gw[i]*E) / tau[i] for i in 1..N",
    '# a is 0 while the circuit is adapted and 1 while it is not; E follows a slowly',
    'distance = sqrt(sum(i in 1..N, (o[i] - corner[i])^2))',
    'a = distance >= radius',
    "E' = (a - E) / tauE",
    ...settings('euler', DEFAULT_DT, 1000),
  ]);
})();

// ------------------------------------------------------------------ 7. homeostatic plasticity: a bias that looks after its neuron's output

/** The lone neuron of the rhythm page with a self-weight above the threshold, starting at the page's bias. */
export const LONE_NEURON = loneNeuron(8, 4);
export const NEEDS_PAIR = PAIRS.find((p) => p.id === 'needs')!.circuit;
/** The step of the page's live figures. */
export const HOMEOSTATIC_DT = 0.02;

const pushLines = [
  '# How hard a bias is pushed: up when the output is below the target range, down when above, not at all inside',
  'push(x) = if(x < lb, (lb - x)/lb, if(x > ub, (ub - x)/(1 - ub), 0))',
];
const rangeLines = ['# The target range of the output, and the limit on the bias', `lb = ${num(LB)} in 0..0.5`, `ub = ${num(UB)} in 0.5..1`, `limit = ${num(LIMIT)}`];

const loneText = join([
  '# A neuron that keeps its output in range',
  '# It excites itself with weight w; its bias b changes slowly whenever its output leaves the target range.',
  `w = ${num(LONE_NEURON.weights[0])} in 0..12`,
  `tau = ${num(LONE_NEURON.taus[0])}`,
  `tauB = ${num(PAIR_HP.tauBias)} in 5..60`,
  ...rangeLines,
  '',
  'o = sigma(y + b)',
  "y' = (w*o - y) / tau",
  ...pushLines,
  "b' = push(o) / tauB",
  `b(0) = ${num(LONE_NEURON.biases[0])}`,
  'when b > limit: b = limit',
  'when b < -limit: b = -limit',
  ...settings('euler', HOMEOSTATIC_DT, 600),
]);

const pairText = (() => {
  const c = NEEDS_PAIR;
  return join([
    '# A rhythm that needs its homeostasis',
    '# Two neurons; the bias b of neuron 1 changes slowly whenever its output leaves the target range.',
    `N = ${c.size}`,
    `tau = ${list(c.taus)}`,
    '# Where the bias of neuron 1 starts, and the bias of neuron 2, which is fixed',
    `b0 = ${num(c.biases[0])} in -16..16`,
    `theta2 = ${num(c.biases[1])}`,
    ...weightLines(c),
    '# plastic = 0 holds the bias where it starts',
    'plastic = 1 in 0..1',
    `tauB = ${num(PAIR_HP.tauBias)} in 5..80`,
    ...rangeLines,
    '',
    'o[1] = sigma(y[1] + b)',
    'o[2] = sigma(y[2] + theta2)',
    "y[i]' = (-y[i] + sum(j in 1..N, w[j, i]*o[j])) / tau[i] for i in 1..N",
    ...pushLines,
    "b' = plastic*push(o[1]) / tauB",
    'b(0) = b0',
    'when b > limit: b = limit',
    'when b < -limit: b = -limit',
    ...settings('euler', HOMEOSTATIC_DT, 600),
  ]);
})();

// ------------------------------------------------------------------ 8. the toggle

export const TOGGLE = seqNet('toggle');
/** Steps before the first trigger, and between triggers, as in the page's evenly timed runs. */
export const TOGGLE_LEAD = 20;
export const TOGGLE_GAP = 25;

const toggleText = join([
  ...head('A circuit that flips each time it is triggered', ['Three neurons stepped once per time unit (an Euler step of 1), as the paper and this site run them.'], TOGGLE.circuit),
  '# sw: the weight from the trigger to each neuron',
  `sw = ${list(TOGGLE.sensor[0])}`,
  `# The trigger: on for ${TRIGGER_LEN} steps, then off for gap steps, from step ${TOGGLE_LEAD} (pulses = 0: never on);`,
  '# trigger holds it at a level for as long as the run lasts',
  'pulses = 1 in 0..1',
  `gap = ${TOGGLE_GAP} in 5..200`,
  'trigger = 0 in 0..1',
  `pulse = t >= ${TOGGLE_LEAD} and mod(t - ${TOGGLE_LEAD}, ${TRIGGER_LEN} + gap) < ${TRIGGER_LEN}`,
  'signal = max(trigger, pulses*pulse)',
  '',
  'o[i] = sigma(g[i]*(y[i] + theta[i])) for i in 1..N',
  'y[i](t+1) = y[i] + (-y[i] + sum(j in 1..N, w[j, i]*o[j]) + sw[i]*signal) / tau[i] for i in 1..N',
  ...settings(null, 1, 300),
]);

// ------------------------------------------------------------------ 9. two agents on a ring

// The page's pair, from where the two start in its opening figure
const ringText = join([
  '# Two agents that find and hold each other on a ring',
  '# Two copies of one three-neuron circuit, facing opposite ways. x[a] is where agent a is; y[a, i] are its neurons.',
  '# Each feels the nearest of: the other agent, the shadow of the other, and a fixed object of its own.',
  'N = 3',
  `tau = ${list(tsPair.taus)}`,
  `theta = ${list(tsPair.biases)}`,
  ...weightLines({ size: 3, taus: [], biases: [], gains: [], weights: Array.from(tsPair.w) }),
  '# sw: the weight from the touch sensor to each neuron',
  `sw = ${list(tsPair.sensorW)}`,
  `ring = ${num(TS_RING)}`,
  `speed = ${num(TS_SPEED)}`,
  'facing = [1, -1]',
  '# Each shadow is this far round the ring from its agent; shadows = 0 and objects = 0 take them away',
  `shadow = ${num(TS_SHADOW)}`,
  `object = ${list(TS_OBJECTS)}`,
  'shadows = 1 in 0..1',
  'objects = 1 in 0..1',
  '# How fast each agent lives: its neurons, and how far it moves for the same motor outputs',
  'brain = [1, 1]',
  'body = [1, 1]',
  `dt = ${num(TS_DT)}`,
  '',
  '# The touch sensor: distance round the ring to the nearest thing, and the reading it gives',
  'apart(p, q) = min(abs(p - q), ring - abs(p - q))',
  'd[a] = min(apart(x[a], x[3 - a]),',
  '  if(shadows > 0, apart(x[a], mod(x[3 - a] + shadow, ring)), ring),',
  '  if(objects > 0, apart(x[a], object[a]), ring)) for a in 1..2',
  's[a] = 1/(1 + exp(8*(d[a] - 1))) for a in 1..2',
  '',
  '# One step: the neurons move first, and the body then moves by the new outputs',
  'o[a, i] = sigma(y[a, i] + theta[i]) for a in 1..2, i in 1..N',
  'ynew[a, i] = y[a, i] + brain[a]*dt*(1/tau[i])*(s[a]*sw[i] + sum(j in 1..N, w[j, i]*o[a, j]) - y[a, i]) for a in 1..2, i in 1..N',
  'onew[a, i] = sigma(ynew[a, i] + theta[i]) for a in 1..2, i in 1..N',
  'y[a, i](t+1) = ynew[a, i] for a in 1..2, i in 1..N',
  'x[a](t+1) = mod(x[a] + dt*body[a]*facing[a]*speed*(onew[a, 2] - onew[a, 1]), ring) for a in 1..2',
  `x(0) = ${list(WORLD_START)}`,
  ...settings(null, TS_DT, 700),
]);

// ------------------------------------------------------------------ 10. the three-neuron walking rhythm under a modulator

const modText = join([
  ...head('A walking rhythm under a modulator', ['The three-neuron walking circuit (FT, BS, FS) with a signal M that scales the state of every neuron', 'before its bias is added. M = 1 is the circuit as it evolved.'], chielCpg),
  'M = 1 in 0.3..1.5',
  '',
  'o[i] = sigma(g[i]*(M*y[i] + theta[i])) for i in 1..N',
  "y[i]' = (-y[i] + sum(j in 1..N, w[j, i]*o[j])) / tau[i] for i in 1..N",
  ...settings('euler', walkerRun.dt, 2 * walkerRun.duration),
]);


// ------------------------------------------------------------------ the entries

const LEG_LEFT_OUT = 'The leg and body are left out. In the walker, neuron 1 puts the foot down when its output is above 0.5 and neurons 2 and 3 set the forces that swing the leg. Nothing comes back from the leg to this circuit, so its states here are the walker’s own.';

export const circuitEntries: LibraryEntry[] = [
  {
    id: 'osc-two-neurons', group: 'circuits', title: 'A rhythm from two neurons',
    about: 'The two-neuron circuit of the oscillator lab: each neuron excites itself, neuron 1 inhibits neuron 2, and neuron 2 excites neuron 1. Its only resting state is unstable, so every start ends on the same rhythm.',
    text: oscText,
    from: { kind: 'lab', id: 'oscillator' },
    tryIt: [
      { view: 'series', text: 'Run it: after a short start both outputs swing between 0.19 and 0.81, once every 29 time units.' },
      { view: 'equilibria', text: 'There is one resting state, at y = (2.75, 1.75), where both outputs are 0.5. It is an unstable spiral (eigenvalues 0.125 ± 0.25i): states near it wind away.' },
      { view: 'rhythm', text: 'The rhythm has period 29.00 and is stable. Its second multiplier is 0.002: a state knocked off the rhythm loses 99.8% of its distance from it in one turn.' },
      { view: 'bifurcation', text: 'Over theta[1] the resting state is stable below −3.0016 and above −2.4984. At those two values (Hopf points) the rhythm starts from nothing; it is largest midway between them.' },
    ],
    open: { view: 'portrait', x: 'y[1]', y: 'y[2]', xr: [0, 5.5], yr: [-1, 4.5], series: ['o[1]', 'o[2]'], param: 'theta[1]', range: [-5.5, 0], of: 'o[1]' },
  },
  {
    id: 'one-neuron', group: 'circuits', title: 'A switch from one neuron',
    about: 'One neuron that excites itself. With a strong enough self-weight it has two resting states, low and high, and an input that lasts long enough flips it from one to the other for good: the smallest memory.',
    text: neuronText,
    from: { kind: 'explorable', id: 'ctrnn' },
    tryIt: [
      { view: 'equilibria', text: 'There are three resting states: y = 0.42 (output 0.07) and y = 5.58 (output 0.93) are stable, and y = 3 (output 0.5) between them is unstable.' },
      { view: 'series', text: 'Start below y = 3 and the neuron settles low; start above and it settles high. Then set I to 0.5: only the high state is left, at y = 6.28, and a start at 0 climbs to it.' },
      { view: 'bifurcation', text: 'Over I the resting states trace an S with folds at −0.415 and 0.415: two stable states between them, one outside. With w = 8 and theta = −4 the folds move out to ±1.066.' },
      { view: 'bifurcation', text: 'Set w to 3.9 and draw it again: no folds. With a self-weight below 4 the neuron has one resting state whatever the input and the bias are.' },
    ],
    open: { view: 'bifurcation', param: 'I', range: [-3, 3], of: 'y', series: ['y', 'o'] },
  },
  {
    id: 'fold-rhythm', group: 'circuits', title: 'A rhythm that begins at full size',
    about: 'Two neurons with the weights 7, −5, 5 and 7 that the CTRNN pages open with, at the biases (−6, −1) where the two-neuron map page puts its dot. Moving theta[1] either way ends the rhythm at a fold: it keeps its full size up to the edge and only slows down.',
    text: foldText,
    from: { kind: 'explorable', id: 'ctrnn-maps' },
    differs: 'The two-neuron map page walks along this same line (theta[2] = −1, theta[1] from −12 to 0). The CTRNN page uses the same weights with biases −8.5 and −3.5 plus a drive added to both; along that line the rhythm starts at a Hopf point instead, small at first.',
    tryIt: [
      { view: 'rhythm', text: 'At these biases the rhythm has period 9.56 and both outputs swing almost all the way, from 0.015 to 0.985.' },
      { view: 'bifurcation', text: 'Over theta[1] from −12 to 0 there are four folds, at −8.401, −7.745, −4.255 and −3.599. The rhythm lives between the inner two.' },
      { view: 'rhythm', text: 'Set theta[1] to −7.7, just inside the fold at −7.745: the swing is still 0.90, but a turn now takes 30 time units, and 85 at −7.74. At −7.8, just outside, the circuit rests.' },
      { view: 'equilibria', text: 'Set theta[1] to −8, between two folds: three resting states, one stable, one a saddle and one an unstable spiral, and no rhythm.' },
    ],
    open: { view: 'bifurcation', param: 'theta[1]', range: [-12, 0], of: 'o[1]', x: 'y[1]', y: 'y[2]', xr: [0, 12], yr: [-5, 7], series: ['o[1]', 'o[2]'] },
  },
  {
    id: 'walker-cpg-five', group: 'circuits', title: 'A five-neuron walking rhythm',
    about: 'The evolved five-neuron circuit that drives this site’s default one-legged walker, running by itself. It takes nothing from the leg, so the rhythm is the circuit’s own.',
    text: cpg5Text,
    from: { kind: 'lab', id: 'walker' },
    differs: LEG_LEFT_OUT,
    tryIt: [
      { view: 'series', text: 'Run it: neuron 1, which sets the foot, rises through 0.5 once every 44.3 time units.' },
      { view: 'rhythm', text: 'The rhythm of the equations themselves has period 43.76 and is stable (its second multiplier is 0.005). The run’s 44.3 comes from its step of 0.1: with step 0.01 it is 43.8.' },
      { view: 'equilibria', text: 'There is a single resting state, a saddle: three directions lead into it and a spiral (eigenvalues 0.247 ± 0.327i) leads out.' },
    ],
    open: { view: 'series', series: ['o[1]', 'o[2]', 'o[3]'], x: 'y[1]', y: 'y[2]' },
  },
  {
    id: 'walker-cpg-three', group: 'circuits', title: 'A walking rhythm made of switches',
    about: 'The best three-neuron walking circuit of Chiel, Beer and Gallagher, running without its leg. Its rhythm is a chain of switches: the backward-swing neuron (BS) is a switch of its own, and the other two flip it by pushing its input past one fold or the other.',
    text: cpg3Text,
    from: { kind: 'lab', id: 'walker' },
    source: 'Chiel, Beer and Gallagher (1999), Table 1',
    differs: LEG_LEFT_OUT,
    tryIt: [
      { view: 'series', text: 'Run it: FT rises through 0.5 once every 45.5 time units at this step of 0.1. The rhythm view gives 44.90 for the equations themselves.' },
      { view: 'bifurcation', text: 'Cut BS off from the other two (set w[1, 2] and w[3, 2] to 0) and draw the diagram over I[2]. The outer folds, at −2.298 and 5.898, are the edges of BS’s switch; the two between them belong to FT and FS, which BS drives. In the whole circuit FT, when it is on, sends BS −3.21, below the lower fold, so BS can only turn off; FS sends it 11.59, above the upper fold, so BS can only turn on.' },
      { view: 'rhythm', text: 'Bring the weight from FT to BS, w[1, 2], toward the lower fold: at −2.6 a turn takes 72 time units, and at −2.31 it takes 330.' },
      { view: 'series', text: 'Set w[1, 2] to −2.29, short of the fold: BS never turns off and the circuit rests with FT and BS on and FS off, the stance a walker would be stuck in.' },
    ],
    open: { view: 'series', series: ['o[1]', 'o[2]', 'o[3]'], param: 'I[2]', range: [-8, 14], of: 'o[2]' },
  },
  {
    id: 'ultrastable-pair', group: 'circuits', title: 'A circuit that searches until it is adapted',
    about: 'Two neurons and a slow variable E that rises while the circuit is not adapted, that is, while its outputs are not near the corner its environment asks for. E pushes on both neurons: unadapted, the pair cannot rest and travels through every corner; once in the right one, E falls and the pair settles there.',
    text: ultraText,
    from: { kind: 'explorable', id: 'ultrastable' },
    source: 'Izquierdo, Aguilera and Beer (2013); the numbers are this site’s reading of the paper’s Figure 4',
    differs: 'On the page the environment changes every 200 time units. Here it is fixed: the parameter corner.',
    tryIt: [
      { view: 'series', text: 'Run it: the circuit is adapted from t = 68 to t = 108, loses its place, and from t = 114 stays adapted, settling at outputs (0.84, 0.85) while E falls to 0.' },
      { view: 'series', text: 'Set corner to [1, 0]: it never settles. It crosses that corner’s region for about 14 time units in every 224, too briefly for E to fall far (E stays above 0.17).' },
      { view: 'equilibria', text: 'Set radius to 1.5, so that everything counts as adapted and E stays at 0: three stable resting states, near the corners (0, 0), (0, 1) and (1, 1), and two saddles. Set radius to 0, so that nothing does: one resting state, which the two neurons spiral away from.' },
      { view: 'rhythm', text: 'With radius 0 the pair circles through the regions of all four corners with period 241 (the run, at its step of 0.1, takes 249).' },
    ],
    open: { view: 'series', series: ['o[1]', 'o[2]', 'E'], x: 'y[1]', y: 'y[2]', xr: [-5, 17], yr: [-5, 12] },
  },
  {
    id: 'homeostatic-neuron', group: 'circuits', title: 'A neuron that keeps its output in range',
    about: 'A neuron that excites itself and slowly changes its own bias whenever its output leaves a target range, 0.25 to 0.75. With a strong self-weight no resting state fits inside the range, so the regulation that should quiet the neuron makes it swing forever.',
    text: loneText,
    from: { kind: 'explorable', id: 'rhythm' },
    source: 'Homeostatic plasticity after Williams (2004), as in Stolting, Beer and Izquierdo (2023)',
    differs: 'The page starts at a self-weight of 3, where the neuron settles; this starts at 8.',
    tryIt: [
      { view: 'series', text: 'Run it: the output jumps between 0.01 and 0.99, a full turn every 125 time units, while the bias creeps between −5.2 and −2.8.' },
      { view: 'series', text: 'Lower w to 4.5 or less: the neuron comes to rest with its output in the range (at 0.73 for w = 4.5). At 5.5 or more it never does.' },
      { view: 'rhythm', text: 'The rhythm is stable, with period 125. Double tauB to 40 and the period becomes 232: the slow bias sets the pace.' },
      { view: 'portrait', text: 'Plot y against b. The curve where y stands still is an S, and the neuron can rest only on its two outer arms. For w above 16/3 those arms lie outside the target range, where the bias keeps moving, so the state goes round the S, turning just past its folds at b = −5.07 and −2.93.' },
    ],
    open: { view: 'series', series: ['o', 'b'], x: 'b', y: 'y', xr: [-8, 2], yr: [-1, 9] },
  },
  {
    id: 'homeostatic-pair', group: 'circuits', title: 'A rhythm that needs its homeostasis',
    about: 'Two neurons that have no rhythm at any setting of neuron 1’s bias, and still oscillate once that bias regulates itself to keep neuron 1’s output in range. The regulation makes the rhythm, and the rhythm stops without it.',
    text: pairText,
    from: { kind: 'explorable', id: 'rhythm' },
    source: 'Homeostatic plasticity after Williams (2004), as in Stolting, Beer and Izquierdo (2023)',
    differs: 'This is the first of the page’s three pairs. On the page the plasticity is switched off while the circuit runs; here plastic = 0 holds the bias at b0 from the start.',
    tryIt: [
      { view: 'series', text: 'Run it: neuron 1’s output swings between 0.02 and 1.00 once every 48 time units, while its bias moves between −3.94 and −3.10.' },
      { view: 'series', text: 'Set plastic to 0: wherever the bias b0 is held, the two neurons come to rest.' },
      { view: 'rhythm', text: 'The rhythm is stable, with period 48. Raise tauB from 20 to 80 and the period becomes 137: this rhythm keeps the pace of the plasticity, not of the neurons.' },
    ],
    open: { view: 'series', series: ['o[1]', 'o[2]', 'b'], x: 'b', y: 'y[1]' },
  },
  {
    id: 'sequence-toggle', group: 'circuits', title: 'A circuit that flips each time it is triggered',
    about: 'Three neurons that hold one bit and flip it every time a trigger pulse arrives. The circuit has two resting states, and each pulse carries it from one to the other. Time moves in whole steps here, as in the paper and on the page.',
    text: toggleText,
    from: { kind: 'explorable', id: 'sequence' },
    source: 'The task of Yamauchi and Beer (1994); the circuit was evolved by this site',
    differs: 'The page also times its triggers at random, 10 to 40 steps apart. Here they come evenly, gap steps apart.',
    tryIt: [
      { view: 'series', text: 'Run it: o[1] is high all through the first trigger, low through the second, and so on. It flips only once each trigger is over, then rests at 0.014 or at 0.999 until the next.' },
      { view: 'series', text: 'Set gap to 8: the circuit has not settled when the next trigger comes, and it stops alternating (two low answers in a row). At 150 it still alternates.' },
      { view: 'equilibria', text: 'Set pulses to 0: three resting states, two of them stable (o[1] = 0.013 and 0.999). Now hold the trigger on (trigger = 1): a single resting state is left (o[1] = 0.09), which is neither of the two memories.' },
      { view: 'bifurcation', text: 'Over trigger, with pulses at 0: the high memory ends at a fold at 0.707 and the low one at a fold at 0.757. From there to 0.859 nothing rests and the circuit keeps swinging; above 0.859 the single state that is left is stable.' },
    ],
    open: { view: 'series', series: ['signal', 'o[1]'], param: 'trigger', range: [0, 1], of: 'o[1]', x: 'y[1]', y: 'y[2]' },
  },
  {
    id: 'timescale-pair', group: 'circuits', title: 'Two agents that find and hold each other on a ring',
    about: 'Two copies of one three-neuron circuit on a ring, facing opposite ways, each with a single touch sensor. They find each other among shadows and fixed objects and then stay together by a shared rhythm, each backing off and returning at the edge of the other’s sensor.',
    text: ringText,
    from: { kind: 'explorable', id: 'timescale' },
    source: 'The model of Severino, Winkler and Barwich (2025); the pair was evolved by this site',
    differs: 'Written as a map with a step of 0.01, because each body moves by its neurons’ new outputs within the step. The page changes the pace of the second agent only; here brain and body are lists, so either agent’s can be set.',
    tryIt: [
      { view: 'series', text: 'Run it: from 350 and 50 the two first come within 2 of each other at t = 267, and from then on stay between 0.2 and 1.4 apart, each one’s third neuron going up and down every 28 time units.' },
      { view: 'series', text: 'Set shadows and objects to 0 and start at x(0) = [250, 350]: with nothing else on the ring they meet at t = 84 and hold the same rhythm.' },
      { view: 'series', text: 'Make the second agent live twice as fast (brain[2] = 2 and body[2] = 2): they still hold each other, with a rhythm of 21. At 2.4 they meet and then part.' },
      { view: 'series', text: 'Speed up only its neurons (brain[2] = 2, body[2] = 1), or slow only its body (body[2] = 0.5): they lose each other.' },
    ],
    open: { view: 'series', series: ['x[1]', 'x[2]'] },
  },
  {
    id: 'neuromodulated-cpg', group: 'circuits', title: 'A walking rhythm under a modulator',
    about: 'The three-neuron walking circuit with a signal M that scales the state of every neuron before its bias is added, as a neuromodulator might. M = 1 is the circuit as it evolved; its rhythm survives a good deal of dampening and very little amplifying.',
    text: modText,
    from: { kind: 'explorable', id: 'neuromod' },
    source: 'Modulation as in Yoder and Izquierdo (2018), on the circuit of Chiel, Beer and Gallagher (1999)',
    differs: 'This is the circuit without its leg, and M is a constant. On the page M rises and falls once in 2200 time units. A rhythm in the circuit is not yet a walk: with M at 0.9 the circuit still cycles, but the walker it drives covers about half the ground.',
    tryIt: [
      { view: 'bifurcation', text: 'Over M there are folds at 0.458, 0.564 and 1.081 and a Hopf point at 0.554. The rhythm lives from the Hopf point, where it starts small, to the last fold, where it stops at full size.' },
      { view: 'rhythm', text: 'Toward the fold at 1.081 the turns take longer and longer: 45 time units at M = 1, 68 at 1.05, 149 at 1.075. The period is shortest, about 28, near M = 0.72.' },
      { view: 'series', text: 'Set M to 1.1: the circuit rests with FT and BS on and FS off, and the walker it drives stands still.' },
      { view: 'series', text: 'Set M to 0.56, just above the Hopf point: this run comes to rest all the same, with FT off and FS on, in a second resting state that lasts up to the fold at 0.564. At 0.57 it swings.' },
    ],
    open: { view: 'bifurcation', param: 'M', range: [0.3, 1.5], of: 'o[1]', series: ['o[1]', 'o[2]', 'o[3]'] },
  },
];
