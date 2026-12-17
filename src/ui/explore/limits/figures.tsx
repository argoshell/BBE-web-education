// Figures for "What the method can't do yet": how saturation takes over random CTRNNs as they grow, and one circuit drawn
// at a time (after Beer 2006; sampling and criteria are the site's own).

import { useMemo, useState } from 'react';
import { traceCircuit, type Sampling } from '../../../sim/analysis/limits';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { neuronColor, useTheme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function ScalingFigure() {
  const theme = useTheme();
  const job = useJob('limits.scaling', useMemo(() => ({ sizes: SIZES, samples: 300, seed: 1 }), []));
  const v = job.value;
  const pct = (rows: { allActive: number; oscillating: number }[], k: 'allActive' | 'oscillating') => rows.map((r) => 100 * r[k]);
  return (
    <Figure caption={<span>
      300 circuits of each size drawn at random (weights between −16 and 16, biases between −24 and 24, as in Beer’s 2006
      illustrations), and 300 center-crossing circuits, whose biases are set so that each neuron’s inputs centre on its most
      sensitive point. Each runs from a random state; a neuron counts as active if its output is not pinned near 0 or 1 at
      the end.
    </span>}>
      {v ? (
        <div className="xl-bridge xb-two">
          <div>
            <h3 className="xp-panel-title">Circuits with every neuron active</h3>
            <LineChart x={SIZES} series={[
              { label: 'random', values: pct(v.random, 'allActive'), color: theme.series[0] },
              { label: 'center-crossing', values: pct(v.center, 'allActive'), color: theme.series[1], dash: [5, 3] },
            ]} yRange={[0, 100]} xLabel="neurons" yLabel="% of circuits" height={190} />
          </div>
          <div>
            <h3 className="xp-panel-title">Circuits that keep changing</h3>
            <LineChart x={SIZES} series={[
              { label: 'random', values: pct(v.random, 'oscillating'), color: theme.series[0] },
              { label: 'center-crossing', values: pct(v.center, 'oscillating'), color: theme.series[1], dash: [5, 3] },
            ]} yRange={[0, 100]} xLabel="neurons" yLabel="% of circuits" height={190} />
          </div>
        </div>
      ) : <div className="xp-pending" style={{ height: 220 }}>Drawing and running 6,000 circuits…</div>}
    </Figure>
  );
}

export function CircuitFigure() {
  const theme = useTheme();
  const [n, setN] = useState(6);
  const [mode, setMode] = useState<Sampling>('random');
  const [seed, setSeed] = useState(11);
  const [found, setFound] = useState(false);
  const tr = useMemo(() => traceCircuit(n, mode, seed), [n, mode, seed]);
  const check = (nn: number, m: Sampling, s: number) => { const r = traceCircuit(nn, m, s); if (m === 'center' && nn >= 6 && r.allActive) setFound(true); };
  const series = useMemo(() => tr.outputs.map((o, i) => ({ label: `neuron ${i + 1}`, values: o, color: neuronColor(theme, i + 1) })), [tr, theme]);
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          One circuit of <Scrub value={n} min={2} max={8} step={1} digits={0} label="neurons" onChange={(v) => { setN(v); check(v, mode, seed); }} /> neurons,
          drawn{' '}
        </span>
        <div className="xp-controls" role="group" aria-label="How the circuit is drawn">
          <button className="btn small" aria-pressed={mode === 'random'} onClick={() => { setMode('random'); check(n, 'random', seed); }}>at random</button>
          <button className="btn small" aria-pressed={mode === 'center'} onClick={() => { setMode('center'); check(n, 'center', seed); }}>center-crossing</button>
          <button className="btn small" onClick={() => { setSeed(seed + 1); check(n, mode, seed + 1); }}>draw another</button>
        </div>
        <span>A center-crossing circuit keeps the same weights and starting state; only the biases change.</span>
        <span className="xp-readout" aria-live="polite">
          <b>{tr.active} of {n}</b> neurons active at the end; the circuit {tr.oscillating ? 'keeps changing' : 'comes to rest'}.
        </span>
      </div>}>
        <h3 className="xp-panel-title">Its neurons’ outputs at the end of the run</h3>
        <LineChart x={tr.t} series={series} yRange={[0, 1]} xLabel="time" height={200} />
      </Figure>
      <Goal done={found} hint="Choose center-crossing and keep drawing: about a third of them have every neuron active.">
        Find a circuit of 6 or more neurons in which every neuron is active.
      </Goal>
    </>
  );
}
