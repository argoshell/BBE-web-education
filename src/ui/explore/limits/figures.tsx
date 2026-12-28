// Figures for "What the method can't do yet": how saturation takes over random CTRNNs as they grow, and one circuit drawn
// at a time (after Beer 2006; sampling and criteria are the site's own).

import { useMemo, useState } from 'react';
import { traceCircuit, type Sampling } from '../../../sim/analysis/limits';
import { equilibria1D, equilibriumCurve, pushedNeuron, type SelfNeuron } from '../../../sim/analysis/neuron1d';
import { LineChart } from '../../components/LineChart';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear } from '../../plot';
import { neuronColor, useTheme } from '../../theme';
import { Figure, Pending, Goal, Scrub } from '../widgets';

const SIZES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function ScalingFigure() {
  const theme = useTheme();
  const job = useJob('limits.scaling', useMemo(() => ({ sizes: SIZES, samples: 300, seed: 1 }), []));
  const v = job.value;
  const pct = (rows: { allActive: number; oscillating: number }[], k: 'allActive' | 'oscillating') => rows.map((r) => 100 * r[k]);
  return (
    <Figure caption={<span>
      300 circuits of each size drawn at random (weights between −16 and 16, biases between −24 and 24, as in Beer’s 2006
      illustrations), and 300 center-crossing circuits, whose biases are set so that each neuron’s inputs center on its most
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
      ) : <Pending job={job} height={220}>Drawing and running 6,000 circuits…</Pending>}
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

/** Two resting states, off and on, for inputs between about −0.4 and 0.4. */
const PUSHED: SelfNeuron = { tau: 1, w: 6, theta: -3, I: 0 };
const PUSH = 1;
const PUSH_FROM = 2;

/** The neuron's equilibria over its input, with the path it takes when pushed. */
function PushPath({ run }: { run: ReturnType<typeof pushedNeuron> }) {
  const theme = useTheme();
  const curve = useMemo(() => equilibriumCurve(PUSHED, [-0.6, 7.2], 500), []);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const x = linear(-0.6, 1.4, 34, w - 8), y = linear(-0.5, 7.2, h - 36, 8);
    drawYTicks(ctx, y, 28, [0, 2, 4, 6], theme.grid, theme.muted, 34, w - 8);
    drawXAxis(ctx, x, h - 36, 34, w - 8, [-0.5, 0, 0.5, 1], theme.axis, theme.muted, 'input');
    ctx.save();
    ctx.beginPath(); ctx.rect(34, 0, w - 42, h - 36); ctx.clip();
    ctx.lineWidth = 2; ctx.strokeStyle = theme.text2;
    for (let i = 1; i < curve.length; i++) {
      const a = curve[i - 1], b = curve[i];
      ctx.setLineDash(a.stable ? [] : [3, 4]);
      ctx.beginPath(); ctx.moveTo(x(a.I), y(a.y)); ctx.lineTo(x(b.I), y(b.y)); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.strokeStyle = theme.series[0]; ctx.lineWidth = 3; ctx.lineJoin = 'round';
    ctx.beginPath();
    // Up under the push and back down without it would lie on straight lines, so the way back is drawn a little aside
    run.y.forEach((v, i) => { const px = x(run.I[i]) + (i && run.I[i] === 0 && run.t[i] > PUSH_FROM ? -4 : 0); if (i) ctx.lineTo(px, y(v)); else ctx.moveTo(px, y(v)); });
    ctx.stroke();
    const last = run.y[run.y.length - 1];
    ctx.fillStyle = theme.series[0]; ctx.beginPath(); ctx.arc(x(0) - 4, y(last), 5, 0, 2 * Math.PI); ctx.fill();
    ctx.restore();
  }, [run, curve, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="The neuron’s equilibria for each input, stable ones solid and unstable ones dashed, with the path of the pushed neuron" /></div>;
}

export function PushFigure() {
  const theme = useTheme();
  const [length, setLength] = useState(2);
  const [seen, setSeen] = useState<{ off?: number; on?: number }>({});
  const divide = useMemo(() => equilibria1D(PUSHED)[1].y, []);
  const run = useMemo(() => pushedNeuron(PUSHED, PUSH, length, PUSH_FROM), [length]);
  const on = run.y[run.y.length - 1] > divide;
  const change = (v: number) => {
    setLength(v);
    const r = pushedNeuron(PUSHED, PUSH, v, PUSH_FROM), up = r.y[r.y.length - 1] > divide;
    setSeen((s) => (up ? { ...s, on: Math.min(s.on ?? Infinity, v) } : { ...s, off: Math.max(s.off ?? 0, v) }));
  };
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          The push adds 1 to the input and lasts <Scrub value={length} min={0.5} max={8} step={0.1} digits={1} label="length of the push" onChange={change} /> time
          units.
        </span>
        <span className="xp-readout" aria-live="polite">The neuron ends <b>{on ? 'on' : 'off'}</b>.</span>
      </div>}>
        <div className="xl-bridge xb-two">
          <div>
            <h3 className="xp-panel-title">Its path over the equilibria</h3>
            <PushPath run={run} />
            <div className="xp-panel-caption"><span>State against input. The gray curve is where the neuron would rest if each input were held: solid where stable, dashed where not.</span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Its state, and where it is heading</h3>
            <LineChart x={run.t} series={[
              { label: 'state', values: run.y, color: theme.series[0] },
              { label: 'heading for', values: run.target, color: theme.text2, dash: [4, 4] },
            ]} yRange={[-0.5, 7.2]} xLabel="time" height={230} />
          </div>
        </div>
      </Figure>
      <Goal done={seen.on !== undefined && seen.off !== undefined && seen.on - seen.off <= 0.11} hint="Try lengths between 3 and 4, a tenth at a time.">
        Find the shortest push that leaves the neuron on, to a tenth of a time unit.
      </Goal>
    </>
  );
}
