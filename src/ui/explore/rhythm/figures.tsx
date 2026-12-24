// Figures for the first half of "Rhythms that homeostasis makes and mends": a lone neuron that regulates its own bias,
// three two-neuron circuits whose rhythms do or don't need the regulation, how a rhythm's pace follows the regulation's,
// and how common each case is in random circuits.

import { useCallback, useMemo, useRef, useState } from 'react';
import { loneNeuron, PAIRS, push, restBias, restCurve, type Role } from '../../../sim/analysis/homeorhythm';
import data from '../../../sim/analysis/homeorhythmData.json';
import { LineChart } from '../../components/LineChart';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { useTheme } from '../../theme';
import { Figure, Goal, Pending, Scrub } from '../widgets';
import { drawDiagram, drawOutputs, type Diagram } from './draw';
import { usePlastic, type Plastic } from './usePlastic';

function PlayButtons({ live, onRestart }: { live: Plastic; onRestart: () => void }) {
  return (
    <>
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={onRestart}>Restart</button>
    </>
  );
}

function Outputs({ live, win, label }: { live: Plastic; win: number; label: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => drawOutputs(ctx, w, h, theme, live.hist, live.time, win, live.switches), [live.time, live.switches, live.hist, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

function DiagramPlot({ live, diagram, trail, label }: { live: Plastic; diagram: Diagram; trail: number; label: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(290, (ctx, w, h) => drawDiagram(ctx, w, h, theme, diagram, live.hist, trail), [live.time, live.hist, diagram, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

const TargetKey = () => <span className="xrh-key"><i className="xrh-band" />target range</span>;

// ------------------------------------------------------------------ 0. one neuron

const LONE_WIN = 260;

export function LoneFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(3);
  const [tau, setTau] = useState(20);
  const [met, setMet] = useState({ rhythm: false, off: false });
  const circuit = useMemo(() => loneNeuron(w, 4), [w]);
  const onVerdict = useCallback((goesOn: boolean) => { if (!goesOn) setMet((m) => (m.rhythm ? { ...m, off: true } : m)); }, []);
  const live = usePlastic(circuit, tau, { box, speed: 30, window: LONE_WIN, watch: 40, onVerdict });
  const diagram = useMemo((): Diagram => ({
    rest: Array.from({ length: 400 }, (_, k) => 0.0015 + (0.997 * k) / 399).map((o) => ({ bias: restBias(w, o), o, stable: w * o * (1 - o) < 1 })),
    view: [-10, 5],
  }), [w]);
  // Two rises out of the range in the last stretch, with the plasticity on, make a rhythm
  const rhythm = live.on && live.rises >= 2;
  if (rhythm && !met.rhythm) setMet((m) => ({ ...m, rhythm: true }));
  const p = push(live.o);
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span className="xp-controls">
          <PlayButtons live={live} onRestart={() => live.restart()} />
          <label className="chip"><input type="checkbox" checked={live.on} onChange={(e) => live.setOn(e.target.checked)} /> homeostatic plasticity</label>
        </span>
        <span>
          One neuron that excites itself with a weight of <Scrub value={w} min={0} max={12} step={0.5} digits={1} label="self-weight" onChange={setW} />.
          Its bias changes with a time constant of <Scrub value={tau} min={5} max={60} step={5} digits={0} label="time constant of the plasticity" onChange={setTau} />, against 1 for the neuron itself. <TargetKey />
        </span>
      </div>}>
        <div ref={box} className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Its output</h3>
            <Outputs live={live} win={LONE_WIN} label="The neuron’s output over time" />
            <div className="xp-panel-caption"><span className="xp-readout" aria-live="off">
              {!live.on ? 'The bias is held.' : p > 0.01 ? 'Too quiet: the bias is rising.' : p < -0.01 ? 'Too active: the bias is falling.' : 'In range: the bias stays put.'} Bias now <b className="num">{live.bias.toFixed(1)}</b>.
            </span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Its output against its bias</h3>
            <DiagramPlot live={live} diagram={diagram} trail={LONE_WIN} label="Where the neuron rests for each bias, and where it is now" />
            <div className="xp-panel-caption"><span>Blue: where the neuron would rest if its bias were held (dashed: unstable). The dot is the neuron now, with its path behind it.</span></div>
          </div>
        </div>
      </Figure>
      <Goal done={met.rhythm} hint="It has to jump. Raise the self-weight until the blue curve folds back on itself inside the target range.">Make this one neuron oscillate.</Goal>
      <Goal done={met.off} hint="Clear the box while the rhythm is running, and wait.">Then switch its plasticity off, and see what is left of the rhythm.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 1. two neurons, three cases

const PAIR_WIN = 160;
const NAMES: Record<string, string> = { needs: 'Circuit A', free: 'Circuit B', some: 'Circuit C' };
const VIEWS: Record<string, [number, number]> = { needs: [-6, -1], free: [-15, -4], some: [-5, 1] };
const HELD_N = 60;

export function PairFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0);
  const [seen, setSeen] = useState<Record<string, true>>({});
  const pair = PAIRS[k];
  const onVerdict = useCallback((goesOn: boolean) => setSeen((s) => ({ ...s, [`${pair.id}-${goesOn}`]: true })), [pair]);
  const live = usePlastic(pair.circuit, 20, { box, speed: 12, window: PAIR_WIN, watch: 60, onVerdict });
  const biases = useMemo(() => { const [a, b] = VIEWS[pair.id]; return Array.from({ length: HELD_N }, (_, i) => a + ((i + 0.5) * (b - a)) / HELD_N); }, [pair]);
  const held = useJob('hr.held', useMemo(() => ({ circuit: pair.circuit, biases }), [pair, biases]));
  const diagram = useMemo((): Diagram => ({ rest: restCurve(pair.circuit), view: VIEWS[pair.id], held: held.pending ? undefined : held.value?.map((range, i) => ({ bias: biases[i], range })) }), [pair, held.pending, held.value, biases]);
  const verdict = live.verdict;
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span className="xp-controls" role="group" aria-label="Circuit">
          {PAIRS.map((q, i) => <button key={q.id} className="btn small" aria-pressed={i === k} onClick={() => { setK(i); live.restart(q.circuit); }}>{NAMES[q.id]}</button>)}
        </span>
        <span className="xp-controls">
          <PlayButtons live={live} onRestart={() => live.restart()} />
          <label className="chip"><input type="checkbox" checked={live.on} onChange={(e) => live.setOn(e.target.checked)} /> homeostatic plasticity</label>
        </span>
        <span className="xp-readout" aria-live="polite">
          {live.on ? 'Neuron 1 is regulating its bias.' : verdict === null ? 'The bias is held. Does the rhythm go on?' : verdict ? <>With the bias held at {live.bias.toFixed(2)}, the rhythm <b>goes on</b>.</> : <>With the bias held at {live.bias.toFixed(2)}, the rhythm <b>has stopped</b>.</>}
        </span>
      </div>}>
        <div ref={box} className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Both neurons’ outputs</h3>
            <Outputs live={live} win={PAIR_WIN} label="The two neurons’ outputs over time" />
            <div className="xp-panel-caption"><span><i className="xrh-dot" style={{ background: 'var(--series-1)' }} />neuron 1, whose bias is regulated <i className="xrh-dot" style={{ background: 'var(--series-2)' }} />neuron 2 <TargetKey /></span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Neuron 1 against its bias</h3>
            <DiagramPlot live={live} diagram={diagram} trail={80} label="Neuron 1’s resting states and rhythms for each bias, and its path" />
            <div className="xp-panel-caption"><span>Blue: where it would rest if the bias were held. <span className="xrh-key"><i className="xrh-held" />the range of a rhythm with the bias held</span> {pair.id === 'needs' && 'This circuit has none.'} The line with the dot: what it does.</span></div>
          </div>
        </div>
      </Figure>
      <Goal done={!!seen['free-true']} hint="One of the three keeps its bias well inside the yellow.">Find a circuit whose rhythm goes on without the plasticity.</Goal>
      <Goal done={!!seen['some-true'] && !!seen['some-false']} hint="In circuit C, the yellow ends at a bias of about −0.9. Switch off while the dot is to the left of that, then switch on again and try to the right.">In circuit C, switch off twice: once so that the rhythm goes on, and once so that it stops.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 2. pace

const TAUS = [5, 10, 20, 30, 40, 60, 80, 100, 120], PACE_ARGS = { taus: TAUS };

export function PaceFigure() {
  const theme = useTheme();
  const job = useJob('hr.pace', PACE_ARGS);
  const colors = [theme.series[6], theme.series[5], theme.series[4]];
  return (
    <Figure caption={<span>Time for one cycle of each circuit in the last figure, by the time constant of its plasticity (20 there). The larger it is, the slower the bias changes.</span>}>
      <h3 className="xp-panel-title">The time a cycle takes</h3>
      {job.value ? <LineChart x={TAUS} height={240} yRange={[0, 200]} xLabel="time constant of the plasticity" yLabel="time per cycle"
        series={job.value.map((v, i) => ({ label: NAMES[PAIRS[i].id], values: v.map((q) => q ?? NaN), color: colors[i], width: 2.5 }))} /> : <Pending job={job} height={240} />}
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. how common

const BATCH = 200, MAX = 4000;
const ROLES: { id: Role; name: string; color: string }[] = [
  { id: 'needs', name: 'a rhythm that stops without plasticity', color: 'var(--series-7)' },
  { id: 'some', name: 'a rhythm that sometimes stops', color: 'var(--series-5)' },
  { id: 'free', name: 'a rhythm that always goes on', color: 'var(--series-6)' },
  { id: 'none', name: 'no reliable rhythm', color: 'var(--muted-mark)' },
];
const SIZE_ROWS = data.sizes;
const NS = SIZE_ROWS.map((s) => s.n);

export function CommonFigure() {
  const theme = useTheme();
  const [from, setFrom] = useState(0);
  const [tally, setTally] = useState({ n: 0, counts: { none: 0, needs: 0, free: 0, some: 0 } as Record<Role, number> });
  const onResult = useCallback((r: Record<Role, number>, a: { from: number }) => setTally((t) => (a.from !== t.n ? t : {
    n: t.n + BATCH, counts: { none: t.counts.none + r.none, needs: t.counts.needs + r.needs, free: t.counts.free + r.free, some: t.counts.some + r.some },
  })), []);
  const job = useJob('hr.roles', useMemo(() => ({ from, count: BATCH }), [from]), { onResult });
  const share = (f: (s: (typeof SIZE_ROWS)[number]) => number) => SIZE_ROWS.map((s) => f(s) / data.circuits);
  return (
    <Figure wide caption={<span>Circuits with random weights, biases and time constants. Here every bias and every weight is regulated, not just one.</span>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Random two-neuron circuits</h3>
          <div className="xrh-tally" role="list">
            {ROLES.map((r) => { const v = tally.n ? tally.counts[r.id] / tally.n : 0; return (
              <div key={r.id} role="listitem" className="xrh-row">
                <span>{r.name}</span><b className="num">{(100 * v).toFixed(1)}%</b>
                <span className="xrh-bar" aria-hidden="true"><i style={{ width: `${100 * v}%`, background: r.color }} /></span>
              </div>); })}
          </div>
          <div className="xp-panel-caption">
            <button className="btn small" disabled={job.pending || tally.n >= MAX} onClick={() => setFrom(tally.n)}>Try {BATCH} more</button>
            <span className="xp-readout" aria-live="polite">Tried <b>{tally.n.toLocaleString('en-US')}</b>. Each starts from three random states, runs with its plasticity on, and then has it switched off.</span>
          </div>
        </div>
        <div>
          <h3 className="xp-panel-title">Larger circuits</h3>
          <LineChart x={NS} height={240} yRange={[0, 1]} xLabel="number of neurons" yLabel="share that oscillate" series={[
            { label: 'plasticity on', values: share((s) => s.on), color: theme.series[6], width: 2.5 },
            { label: 'switched off after a while', values: share((s) => s.off), color: theme.series[5], width: 2.5 },
            { label: 'never any plasticity', values: share((s) => s.never), color: theme.mutedMark, width: 2.5 }]} />
          <div className="xp-panel-caption"><span>{data.circuits.toLocaleString('en-US')} circuits of each size, counted if they oscillate from at least one of {data.tries} starting states.</span></div>
        </div>
      </div>
    </Figure>
  );
}
