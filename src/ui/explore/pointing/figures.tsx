// Figures for "Seeing between the rays": Beer's (1996) pointing agent, its ray sensors' response, each ray's output against
// the object's angle, where the arm comes to rest, and objects away from arm's length. The pointers are this site's own,
// evolved following the paper (src/sim/agents/minimal/pointing.ts; analysis in src/sim/analysis/pointing.ts).

import { useMemo, useState } from 'react';
import { ARM_LENGTH, ARM_MAX, NEAR_OPTIMAL, OBJECT_DIAMETER, OBJECT_DISTANCE, pointEye, pointTrial } from '../../../sim/agents/minimal/pointing';
import { rayAngle } from '../../../sim/agents/minimal/body';
import { armDrive, deg, HIT_RANGE, pointer, rayLengths, rayOutputs, rayResponse, restAngles, tuning } from '../../../sim/analysis/pointing';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const P: Record<'binary' | 'fixed', ReturnType<typeof pointer>> = { binary: pointer('binary'), fixed: pointer('fixed') };
const rad = (d: number) => (d * Math.PI) / 180;
const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const MAXDEG = deg(ARM_MAX);

function AgentPick({ k, set }: { k: 'binary' | 'fixed'; set: (k: 'binary' | 'fixed') => void }) {
  return (
    <span className="xp-controls" role="group" aria-label="Which agent">
      <button className="btn small" aria-pressed={k === 'binary'} onClick={() => set('binary')}>binary rays</button>
      <button className="btn small" aria-pressed={k === 'fixed'} onClick={() => set('fixed')}>graded rays</button>
    </span>
  );
}

// ------------------------------------------------------------------ the scene

const SW = 320, SH = 230, SCALE = 2.9, CX = SW / 2, CY = SH - 34;
const sx = (x: number) => CX + x * SCALE, sy = (y: number) => CY - y * SCALE;

export function SceneFigure() {
  const theme = useTheme();
  const [a, setA] = useState(7);
  const [k, setK] = useState<'binary' | 'fixed'>('fixed');
  const p = P[k];
  const run = useMemo(() => pointTrial(p, rad(a)), [p, a]);
  const lens = useMemo(() => rayLengths(rad(a)), [a]);
  const outs = useMemo(() => rayOutputs(p, rad(a)), [p, a]);
  const ox = OBJECT_DISTANCE * Math.sin(rad(a)), oy = OBJECT_DISTANCE * Math.cos(rad(a));
  const ax = ARM_LENGTH * Math.sin(run.final), ay = ARM_LENGTH * Math.cos(run.final);
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        Object at <Scrub value={a} min={-22.5} max={22.5} step={0.5} digits={1} label="object angle" unit="°" onChange={setA} /> from straight ahead;
        the agent with <AgentPick k={k} set={setK} />
      </span>
      <span className="xp-readout" aria-live="polite">
        Its arm comes to rest at <b>{fmt(deg(run.final))}°</b>, {fmt(Math.abs(a - deg(run.final)), 2)}° from the object’s centre.
      </span>
    </div>}>
      <h3 className="xp-panel-title">The agent, its rays and its arm</h3>
      <svg viewBox={`0 0 ${SW} ${SH}`} className="xo-scene" role="img" aria-label="The agent at the bottom with five rays, the object at arm's length, and the arm where it came to rest">
        {lens.map((len, i) => {
          const th = rayAngle(pointEye, i), x0 = 15 * Math.sin(th), y0 = 15 * Math.cos(th);
          const L = Math.min(len, 62);
          return <line key={i} x1={sx(x0)} y1={sy(y0)} x2={sx(x0 + L * Math.sin(th))} y2={sy(y0 + L * Math.cos(th))} stroke={theme.accent} strokeWidth={2} strokeOpacity={0.15 + 0.85 * outs[i]} />;
        })}
        <circle cx={sx(ox)} cy={sy(oy)} r={(OBJECT_DIAMETER / 2) * SCALE} fill={theme.surface2} stroke={theme.text} strokeWidth={1.5} />
        <circle cx={sx(ox)} cy={sy(oy)} r={2.5} fill={theme.text} />
        <circle cx={sx(0)} cy={sy(0)} r={15 * SCALE} fill={theme.surface2} stroke={theme.muted} strokeWidth={1.5} />
        <line x1={sx(0)} y1={sy(0)} x2={sx(ax)} y2={sy(ay)} stroke={theme.text} strokeWidth={3} strokeLinecap="round" />
        <circle cx={sx(ax)} cy={sy(ay)} r={3.5} fill={theme.text} />
      </svg>
      <p className="xp-panel-caption">
        <span className="xp-legend">
          <span><i style={{ background: theme.accent }} />rays (darker: stronger output)</span>
          <span><i style={{ background: theme.text }} />arm</span>
        </span>
      </p>
    </Figure>
  );
}

// ------------------------------------------------------------------ what a ray reports

const RW = 320, RH = 210, RL = 44, RR = 12, RT = 12, RB = 40, LMAX = 80;
const rx = (l: number) => RL + (l / LMAX) * (RW - RL - RR), ry = (v: number) => RH - RB - v * (RH - RT - RB);

export function ResponseFigure() {
  const theme = useTheme();
  const [b, setB] = useState(-3);
  const [g, setG] = useState(4);
  const [done, setDone] = useState(false);
  const front = rayResponse(HIT_RANGE[0], b, g), graze = rayResponse(HIT_RANGE[1], b, g), miss = rayResponse(220, b, g);
  const check = (bb: number, gg: number) => { if (rayResponse(HIT_RANGE[0], bb, gg) >= 0.8 && rayResponse(HIT_RANGE[1], bb, gg) <= 0.05) setDone(true); };
  const pts = Array.from({ length: 161 }, (_, i) => (i / 160) * LMAX);
  const d = pts.map((l, i) => `${i ? 'L' : 'M'}${rx(l).toFixed(1)} ${ry(rayResponse(l, b, g)).toFixed(1)}`).join('');
  const preset = (bb: number, gg: number) => { setB(bb); setG(gg); check(bb, gg); };
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Ray sensor bias <Scrub value={b} min={-10} max={0} step={0.1} digits={1} label="ray sensor bias" onChange={(v) => { setB(v); check(v, g); }} />,
          gain <Scrub value={g} min={1} max={15} step={0.5} digits={1} label="ray sensor gain" onChange={(v) => { setG(v); check(b, v); }} />.
        </span>
        <span className="xp-controls">
          <span>Set to:</span>
          <button className="btn small" onClick={() => preset(Math.round(P.binary.circuit.biases[0] * 10) / 10, Math.round(P.binary.circuit.gains[0] * 2) / 2)}>the binary agent’s</button>
          <button className="btn small" onClick={() => preset(NEAR_OPTIMAL.bias, NEAR_OPTIMAL.gain)}>Beer’s near-optimal</button>
        </span>
        <span className="xp-readout" aria-live="polite">
          A ray that hits the object’s front reads <b>{fmt(front, 2)}</b>, one that grazes its edge <b>{fmt(graze, 2)}</b>, one that misses {fmt(miss, 2)}.
        </span>
      </div>}>
        <h3 className="xp-panel-title">A ray sensor’s output against the ray’s length</h3>
        <svg viewBox={`0 0 ${RW} ${RH}`} className="xo-response" role="img" aria-label="The ray sensor's output against how far the ray travels before it hits something">
          <rect x={rx(HIT_RANGE[0])} y={ry(1)} width={rx(HIT_RANGE[1]) - rx(HIT_RANGE[0])} height={ry(0) - ry(1)} fill={theme.surface2} />
          <text className="xl-tick" x={(rx(HIT_RANGE[0]) + rx(HIT_RANGE[1])) / 2} y={ry(1) + 14} textAnchor="middle">object</text>
          {[0, 0.5, 1].map((v) => (
            <g key={v}>
              <line x1={rx(0)} x2={rx(LMAX)} y1={ry(v)} y2={ry(v)} stroke={theme.grid} />
              <text className="xl-tick" x={rx(0) - 6} y={ry(v) + 4} textAnchor="end">{v}</text>
            </g>
          ))}
          {[0, 20, 40, 60, 80].map((l) => <text key={l} className="xl-tick" x={rx(l)} y={ry(0) + 15} textAnchor="middle">{l}</text>)}
          <path d={d} fill="none" stroke={theme.accent} strokeWidth={2.2} />
          <text className="xl-label" x={(rx(0) + rx(LMAX)) / 2} y={RH - 5} textAnchor="middle">ray length from the body’s edge</text>
        </svg>
      </Figure>
      <Goal done={done} hint="The steep part of the curve has to sit over the shaded stretch: try a bias near −9 and a high gain.">
        Make the ray graded across the object: at least 0.8 at its front and at most 0.05 at its edge.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ where the arm rests, over object angles

export function AccuracyFigure() {
  const theme = useTheme();
  const job = useJob('pointing.sweep', useMemo(() => ({ n: 181 }), []));
  const v = job.value;
  const stats = useMemo(() => {
    if (!v) return null;
    const x = v.angles.map(deg), err = (k: string) => v.finals[k].map((f, i) => Math.abs(deg(f) - x[i]));
    const mean = (a: number[]) => a.reduce((s, e) => s + e, 0) / a.length;
    const eb = err('binary'), ef = err('fixed');
    return { x, eb, ef, mb: mean(eb), mf: mean(ef), steps: new Set(v.finals.binary.map((f) => deg(f).toFixed(1))).size };
  }, [v]);
  if (!v || !stats) return <Figure><div className="xp-pending" style={{ height: 260 }}>Running 362 trials…</div></Figure>;
  return (
    <Figure wide caption={<span>
      Each agent in 181 trials, the object from −22.5° to 22.5°. Binary rays: mean error <b>{fmt(stats.mb, 2)}°</b>, with the arm
      resting at only {stats.steps} different angles. Graded rays: mean error <b>{fmt(stats.mf, 2)}°</b>. The rays are 7.5° apart.
    </span>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Where the arm comes to rest</h3>
          <LineChart x={stats.x} series={[
            { label: 'perfect', values: stats.x, color: theme.muted, dash: [4, 4], width: 1 },
            { label: 'binary rays', values: v.finals.binary.map(deg), color: theme.series[6] },
            { label: 'graded rays', values: v.finals.fixed.map(deg), color: theme.series[5] },
          ]} yRange={[-MAXDEG - 1, MAXDEG + 1]} xLabel="object angle (°)" yLabel="arm angle (°)" height={240} />
        </div>
        <div>
          <h3 className="xp-panel-title">Pointing error</h3>
          <LineChart x={stats.x} series={[
            { label: 'binary rays', values: stats.eb, color: theme.series[6] },
            { label: 'graded rays', values: stats.ef, color: theme.series[5] },
          ]} yRange={[0, 6]} xLabel="object angle (°)" yLabel="error (°)" height={240} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ each ray against the object's angle

const ANGLES = Array.from({ length: 181 }, (_, i) => -22.5 + i * 0.25);

export function TuningFigure() {
  const theme = useTheme();
  const [a, setA] = useState(2);
  const tb = useMemo(() => tuning(P.binary, ANGLES.map(rad)), []);
  const tg = useMemo(() => tuning(P.fixed, ANGLES.map(rad)), []);
  const series = (t: number[][]) => t.map((vals, i) => ({ label: `ray ${i + 1}`, values: vals, color: theme.series[i] }));
  const shift = (p: ReturnType<typeof pointer>) => { const o0 = rayOutputs(p, rad(a)), o1 = rayOutputs(p, rad(a + 1)); return o0.reduce((s, v, i) => s + Math.abs(o1[i] - v), 0); };
  return (
    <Figure wide caption={<div className="xf-cap">
      <span>
        Each ray sensor’s output against the object’s angle (ray 1 points furthest left). Object at{' '}
        <Scrub value={a} min={-21} max={21} step={0.25} digits={2} label="object angle for the readout" unit="°" onChange={setA} /> (marked).
      </span>
      <span className="xp-readout" aria-live="polite">
        Moving the object 1° to the right changes the five graded outputs by <b>{fmt(shift(P.fixed), 2)}</b> in all, the binary
        ones by <b>{fmt(shift(P.binary), 2)}</b>.
      </span>
    </div>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Binary rays</h3>
          <LineChart x={ANGLES} series={series(tb)} yRange={[0, 1.02]} xLabel="object angle (°)" marker={a} height={200} />
        </div>
        <div>
          <h3 className="xp-panel-title">Graded rays</h3>
          <LineChart x={ANGLES} series={series(tg)} yRange={[0, 1.02]} xLabel="object angle (°)" marker={a} height={200} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the drive on the arm

const ARMS = Array.from({ length: 181 }, (_, i) => -MAXDEG + (i * 2 * MAXDEG) / 180);

export function RestFigure() {
  const theme = useTheme();
  const [a, setA] = useState(5);
  const curves = useMemo(() => (['binary', 'fixed'] as const).map((k) => ARMS.map((arm) => 1000 * armDrive(P[k], rad(a), rad(arm)))), [a]);
  const rests = useMemo(() => (['binary', 'fixed'] as const).map((k) => restAngles(P[k], rad(a)).map(deg)), [a]);
  const show = (r: number[]) => (r.length ? r.map((x) => `${fmt(x, 2)}°`).join(', ') : 'against its stop');
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        Object at <Scrub value={a} min={-20} max={20} step={0.25} digits={2} label="object angle" unit="°" onChange={setA} /> (marked on the arm’s axis). Where a curve
        crosses zero going down, the arm comes to rest: to its left the drive pushes the arm right, to its right it pushes it back.
      </span>
      <span className="xp-readout" aria-live="polite">
        Rest points: binary rays {show(rests[0])}; graded rays <b>{show(rests[1])}</b>.
      </span>
    </div>}>
      <h3 className="xp-panel-title">The drive on the arm, once the circuit has settled</h3>
      <LineChart x={ARMS} series={[
        { label: 'binary rays', values: curves[0], color: theme.series[6] },
        { label: 'graded rays', values: curves[1], color: theme.series[5] },
      ]} xLabel="arm angle (°)" yLabel="arm speed (×1000)" marker={a} height={220} />
    </Figure>
  );
}

// ------------------------------------------------------------------ objects away from arm's length

const DISTANCES = Array.from({ length: 26 }, (_, i) => 35 + i);

export function DistanceFigure() {
  const theme = useTheme();
  const job = useJob('pointing.distance', useMemo(() => ({ distances: DISTANCES }), []));
  const v = job.value;
  return (
    <Figure caption={<span>
      Mean pointing error over 31 object angles, with the objects nearer or farther than the arm’s length of 45 (marked), for the
      same two agents. Both evolved only with objects at arm’s length.
    </span>}>
      <h3 className="xp-panel-title">Pointing error against the object’s distance</h3>
      {v ? <LineChart x={DISTANCES} series={[
        { label: 'binary rays', values: v.binary, color: theme.series[6] },
        { label: 'graded rays', values: v.fixed, color: theme.series[5] },
      ]} yRange={[0, 12]} xLabel="distance of the object’s centre" yLabel="error (°)" marker={OBJECT_DISTANCE} height={220} />
        : <div className="xp-pending" style={{ height: 220 }}>Running 1,612 trials…</div>}
    </Figure>
  );
}

