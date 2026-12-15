// The analyses of Beer & Williams (2015) as plain data for the lab page (run as named jobs in a worker).

import { chO, chS, chX, chY, cueEnsemble, probeEnsemble, sizesBetween } from './ensemble';
import { entropyCurves, gainMap, infoCurve, specificMap, synergyCurve, transferMap } from './flow';
import { frozenEquilibria, probeRace } from './dynamics';
import { DT, INTER, InfoAgent, makeObject, runCue, STAGE_STEPS, type InfoNet } from './model';

const arr = (a: ArrayLike<number>) => Array.from(a);
const maps = (m: Float64Array[]) => m;

/** The ray pairs, from the center out: the paper's S3/S5, S2/S6, S1/S7 (and S4 alone). */
export const PAIRS = [{ label: 'S4', ray: 3 }, { label: 'S3/S5', ray: 2 }, { label: 'S2/S6', ray: 1 }, { label: 'S1/S7', ray: 0 }];

export interface CueAnalysis {
  t: number[];
  sizes: number[];
  /** I(Zcue; S(t)) / H(Zcue) for each pair (PAIRS order), each interneuron output, and the position. */
  sensors: number[][];
  inter: number[][];
  x: number[];
  /** Per interneuron: specific information, its gain, and the transfer into it from each ray pair (S3/S5, S2/S6,
   * S1/S7) and from each other interneuron. Indexed [sample][size]. */
  specific: Float64Array[][];
  gain: Float64Array[][];
  transfer: { from: string; to: number; map: Float64Array[] }[];
  /** H(O_i), H(O_i | Zcue) and I over H(Zcue), per interneuron. */
  entropy: { hY: number[]; hYgivenX: number[]; mi: number[] }[];
  /** Per pair (1-3: S3/S5, S2/S6, S1/S7): when it first meets each size, and the interneuron state then. */
  crossings: { pair: number; size: number; t: number; state: number[] }[];
  /** Interneuron states and outputs per size, per sample: [size][sample][neuron]. */
  states: number[][][];
  outputs: number[][][];
  /** Position per size, per sample: [size][sample]. */
  xs: number[][];
  /** Largest distance moved during any cue. */
  maxMove: number;
}

export function cueAnalysis(net: InfoNet, nSizes = 61): CueAnalysis {
  const e = cueEnsemble(net, sizesBetween(nSizes));
  const T = e.t.length;
  const sensors = PAIRS.map((p) => arr(infoCurve(e, 'cue', chS(p.ray))));
  const inter = [0, 1, 2].map((i) => arr(infoCurve(e, 'cue', chO(i))));
  const specific = [0, 1, 2].map((i) => maps(specificMap(e, 'cue', chO(i)).map));
  const gain = [0, 1, 2].map((i) => maps(gainMap(e, 'cue', chO(i))));
  const transfer: CueAnalysis['transfer'] = [];
  for (let to = 0; to < INTER; to++) {
    for (const p of PAIRS.slice(1)) transfer.push({ from: p.label, to, map: maps(transferMap(e, 'cue', chS(p.ray), chO(to))) });
    for (let from = 0; from < INTER; from++) if (from !== to) transfer.push({ from: `N${from + 1}`, to, map: maps(transferMap(e, 'cue', chO(from), chO(to))) });
  }
  const entropy = [0, 1, 2].map((i) => { const r = entropyCurves(e, 'cue', chO(i)); return { hY: arr(r.hY), hYgivenX: arr(r.hYgivenX), mi: arr(r.mi) }; });
  const states: number[][][] = [], outputs: number[][][] = [], xs: number[][] = [];
  let maxMove = 0;
  for (let m = 0; m < e.members; m++) {
    const st: number[][] = [], ou: number[][] = [], xx: number[] = [];
    for (let k = 0; k < T; k++) {
      st.push([0, 1, 2].map((i) => e.data[chY(i)][m * T + k]));
      ou.push([0, 1, 2].map((i) => e.data[chO(i)][m * T + k]));
      xx.push(e.data[chX][m * T + k]);
      maxMove = Math.max(maxMove, Math.abs(e.data[chX][m * T + k]));
    }
    states.push(st); outputs.push(ou); xs.push(xx);
  }
  return {
    t: arr(e.t), sizes: e.stimuli.cue.values, sensors, inter, x: arr(infoCurve(e, 'cue', chX)), specific, gain, transfer, entropy,
    crossings: e.crossings.filter((c) => c.pair > 0), states, outputs, xs, maxMove,
  };
}

export interface ProbeAnalysis {
  t: number[];
  sizes: number[];
  /** I(R; .), I(Zcue; .), I(Zprobe; .) over the entropy of each, for O1..O5 and X (index 5). */
  relation: number[][];
  cue: number[][];
  probe: number[][];
  /** Specific information about the probe size in each interneuron output: [neuron][sample][size]. */
  probeSpecific: Float64Array[][];
  pairs: number;
  /** For each ray S1..S7: I(Zprobe; S), I(R; S), and ISyn(Zprobe; S, X), over the entropy of each (Figure 5C). */
  rays: { probe: number[]; relation: number[]; synergy: number[] }[];
  /** Share of pairs categorized correctly (caught when the final offset is under the probe's radius plus the agent's). */
  correct: number;
}

export function probeAnalysis(net: InfoNet, nSizes = 31): ProbeAnalysis {
  const e = probeEnsemble(net, sizesBetween(nSizes));
  const chans = [chO(0), chO(1), chO(2), chO(3), chO(4), chX];
  const curves = (key: string) => chans.map((c) => arr(infoCurve(e, key, c)));
  const T = e.t.length, { index: rel } = e.stimuli.relation, { index: pi, values } = e.stimuli.probe;
  let ok = 0;
  for (let m = 0; m < e.members; m++) {
    const dx = Math.abs(e.data[chX][m * T + T - 1]), caught = dx < values[pi[m]] + 15;
    if (caught === (rel[m] === 0)) ok++;
  }
  return {
    t: arr(e.t), sizes: values, relation: curves('relation'), cue: curves('cue'), probe: curves('probe'),
    probeSpecific: [0, 1, 2].map((i) => maps(specificMap(e, 'probe', chO(i)).map)), pairs: e.members, correct: ok / e.members,
    rays: Array.from({ length: 7 }, (_, j) => ({
      probe: arr(infoCurve(e, 'probe', chS(j))), relation: arr(infoCurve(e, 'relation', chS(j))), synergy: arr(synergyCurve(e, 'probe', chS(j), chX)),
    })),
  };
}

export interface RaceAnalysis {
  cue: number;
  t: number[];
  probes: number[];
  states: number[][][];
  heading: number[][];
  nStable: number[][];
  finalDx: number[];
  xs: number[][];
  /** For one probe: the frozen system's equilibria at each sample (stable, saddle and other). */
  equilibria: { k: number; points: { y: number[]; kind: 'stable' | 'saddle' | 'unstable' }[] }[];
}

export function raceAnalysis(net: InfoNet, cue: number, probes: number[], focus: number): RaceAnalysis {
  const r = probeRace(net, cue, probes);
  const fi = probes.indexOf(focus);
  const equilibria: RaceAnalysis['equilibria'] = [];
  if (fi >= 0) {
    // the sensor readings behind each sample: re-run the focus trial and solve the frozen system there
    const states = r.states[fi];
    const sens = sensorsAlong(net, cue, focus, r.t.length);
    states.forEach((y, k) => {
      const eq = frozenEquilibria(net, sens[k], [Float64Array.from(y)]);
      equilibria.push({ k, points: eq.map((p) => ({ y: arr(p.y), kind: p.stability === 'stable' ? 'stable' : p.stability === 'saddle' ? 'saddle' : 'unstable' })) });
    });
  }
  return { cue, t: r.t, probes, states: r.states, heading: r.heading, nStable: r.nStable, finalDx: r.finalDx, xs: r.xs, equilibria };
}


function sensorsAlong(net: InfoNet, cue: number, probe: number, samples: number, every = 5): number[][] {
  const agent = new InfoAgent(net), start = runCue(net, cue, agent);
  agent.n.set(start.n); agent.x = start.x;
  const obj = makeObject(probe), out: number[][] = [];
  agent.sense(obj);
  out.push(arr(agent.s));
  for (let k = 1; k <= STAGE_STEPS && out.length < samples; k++) {
    agent.step(obj);
    obj.step(DT);
    if (k % every === 0) { agent.sense(obj); out.push(arr(agent.s)); }
  }
  return out;
}
