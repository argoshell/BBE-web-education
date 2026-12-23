// Figures for "Evolved, not designed": random circuits tried one after another, the landscape of one-neuron walkers, a
// population climbing it, how long searches wait and how fast they climb, and blends of the ten best walkers.

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  averageOfTop, blended, BREAKTHROUGH, brokenBy, CLIMB_POP, RANGE, RUNS, sliceWalker, TOP, walker3, type Climb, type ClimbSettings,
} from '../../../sim/analysis/evolution';
import type { WalkerParams } from '../../../sim/agents/legged/walker';
import { LineChart } from '../../components/LineChart';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, fillCell, linear } from '../../plot';
import { sequentialRamp, useTheme } from '../../theme';
import { useFrameLoop, useVisible } from '../useLive';
import { LegScene } from '../walker/figures';
import { useLiveWalker } from '../walker/useLiveWalker';
import { Figure, Goal, Pending, Scrub } from '../widgets';

const TOP_SPEED = 0.63;
const NAMES = 'ABCDEFGHIJ'.split('');

/** A walker walking, with its own play and restart buttons. */
function Leg({ params, title, children }: { params: WalkerParams; title: string; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const walker = useLiveWalker(params, { box, speed: 25 });
  return (
    <div ref={box}>
      <h3 className="xp-panel-title">{title}</h3>
      <LegScene walker={walker} height={150} />
      <div className="xp-controls">
        <button className="btn small" onClick={() => walker.setPlaying(!walker.playing)}>{walker.playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={walker.reset}>Restart</button>
      </div>
      {children && <div className="xp-panel-caption">{children}</div>}
    </div>
  );
}

/** The shades that stand for speed, with what the ends mean. */
function SpeedKey() {
  const theme = useTheme();
  const ramp = sequentialRamp(theme);
  return (
    <span className="xev-key">
      <span>speed 0</span>
      <span aria-hidden="true" className="xev-ramp" style={{ background: `linear-gradient(to right, ${[0, 0.25, 0.5, 0.75, 1].map(ramp).join(', ')})` }} />
      <span>{TOP_SPEED.toFixed(2)}</span>
    </span>
  );
}

// ------------------------------------------------------------------ 0. random circuits

const BATCH = 250, MAX_TRIES = 5000, BINS = 26, BIN = 0.65 / BINS;

export function RandomFigure() {
  const theme = useTheme();
  const [from, setFrom] = useState(0);
  const [seen, setSeen] = useState<{ n: number; bins: number[]; best: { speed: number; genome: number[] } }>({ n: 0, bins: new Array<number>(BINS).fill(0), best: { speed: 0, genome: [] } });
  const onResult = useCallback((r: { speeds: number[]; best: { speed: number; genome: number[] } }, a: { from: number }) => setSeen((s) => {
    if (a.from !== s.n) return s;
    const bins = s.bins.slice();
    for (const v of r.speeds) bins[Math.min(BINS - 1, Math.floor(v / BIN))]++;
    return { n: s.n + r.speeds.length, bins, best: r.best.speed > s.best.speed ? r.best : s.best };
  }), []);
  const job = useJob('evo.random', useMemo(() => ({ from, count: BATCH }), [from]), { onResult });
  const best = useMemo(() => walker3(seen.best.genome.length ? seen.best.genome : new Array<number>(15).fill(0)), [seen.best]);
  const { boxRef, canvasRef } = useCanvas(190, (ctx, w, h) => {
    const x = linear(0, 0.65, 44, w - 10), most = Math.log10(1 + Math.max(10, ...seen.bins)), y = linear(0, most, h - 32, 8);
    ctx.fillStyle = theme.surface2; ctx.fillRect(44, 8, w - 54, h - 40);
    ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
    for (const v of [0, 1, 10, 100, 1000].filter((q) => Math.log10(1 + q) <= most)) {
      const py = Math.round(y(Math.log10(1 + v))) + 0.5;
      ctx.beginPath(); ctx.moveTo(44, py); ctx.lineTo(w - 10, py); ctx.stroke(); ctx.fillStyle = theme.muted; ctx.fillText(String(v), 40, py);
    }
    ctx.fillStyle = theme.accent;
    seen.bins.forEach((c, i) => { if (c) ctx.fillRect(x(i * BIN) + 1, y(Math.log10(1 + c)), x((i + 1) * BIN) - x(i * BIN) - 2, h - 32 - y(Math.log10(1 + c))); });
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(x(0.5), 8); ctx.lineTo(x(0.5), h - 32); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = theme.text2; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText('a good walker', x(0.5) - 5, 12);
    drawXAxis(ctx, x, h - 32, 44, w - 10, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6], theme.axis, theme.muted, 'speed');
  }, [seen, theme]);
  return (
    <Figure wide caption={<div className="xf-cap">
      <div className="xp-controls">
        <button className="btn small" disabled={job.pending || seen.n >= MAX_TRIES} onClick={() => setFrom(seen.n)}>Try {BATCH} more</button>
        <span className="xp-readout" aria-live="polite">Tried <b>{seen.n.toLocaleString('en-US')}</b> random circuits. The best reaches a speed of <b>{seen.best.speed.toFixed(3)}</b>.</span>
      </div>
      <span>Each circuit has three neurons and no sensor: its 15 numbers (weights, biases and time constants) are drawn at random. Its score is its average speed over 220 time units.</span>
    </div>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">How fast random circuits walk</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`How many of ${seen.n} random circuits reach each speed; the best reaches ${seen.best.speed.toFixed(3)}`} /></div>
          <div className="xp-panel-caption"><span>How many circuits reached each speed. The count’s axis is stretched so that single circuits show.</span></div>
        </div>
        <Leg params={best} title="The best so far" />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 1. the landscape

const MAP_N = 64, MAP_ARGS = { n: MAP_N };
const PAD = { l: 42, r: 8, t: 8, b: 36 };

/** Speeds of every one-neuron walker as a map; a click or drag picks one. `points` are drawn on top. */
function Landscape({ map, points, pick, onPick, label }: { map: Float32Array | undefined; points?: [number, number][]; pick?: [number, number]; onPick: (w: number, b: number) => void; label: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(380, w - PAD.l - PAD.r) + PAD.t + PAD.b, (ctx, _w, h) => {
    const s = h - PAD.t - PAD.b, x = linear(-RANGE, RANGE, PAD.l, PAD.l + s), y = linear(-RANGE, RANGE, PAD.t + s, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, s, s);
    if (map) {
      const ramp = sequentialRamp(theme), d = (2 * RANGE) / MAP_N;
      for (let j = 0; j < MAP_N; j++) for (let i = 0; i < MAP_N; i++) {
        ctx.fillStyle = ramp(map[j * MAP_N + i] / TOP_SPEED);
        fillCell(ctx, x(-RANGE + i * d), y(-RANGE + (j + 1) * d), x(-RANGE + (i + 1) * d), y(-RANGE + j * d));
      }
    }
    drawXAxis(ctx, x, PAD.t + s, PAD.l, PAD.l + s, [-16, -8, 0, 8, 16], theme.axis, theme.muted, 'self-weight');
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [-16, -8, 0, 8, 16]) ctx.fillText(String(v), PAD.l - 5, y(v));
    ctx.save(); ctx.translate(11, PAD.t + s / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('bias', 0, 0); ctx.restore();
    const mark = (a: number, b: number, r: number) => { ctx.beginPath(); ctx.arc(x(a), y(b), r, 0, 2 * Math.PI); ctx.fillStyle = theme.series[1]; ctx.fill(); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5; ctx.stroke(); };
    for (const [a, b] of points ?? []) mark(a, b, 4);
    if (pick) mark(pick[0], pick[1], 7);
  }, [map, points, pick, theme]);
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), s = r.height - PAD.t - PAD.b, clip = (v: number) => Math.max(-RANGE, Math.min(RANGE, v));
    onPick(clip(-RANGE + ((e.clientX - r.left - PAD.l) / s) * 2 * RANGE), clip(RANGE - ((e.clientY - r.top - PAD.t) / s) * 2 * RANGE));
  };
  return (
    <div ref={boxRef} className="canvas-box">
      <canvas ref={canvasRef} role="img" aria-label={label} style={{ cursor: 'crosshair', touchAction: 'pan-y' }}
        onPointerDown={(e) => { if (e.pointerType === 'mouse') e.currentTarget.setPointerCapture(e.pointerId); at(e); }} onPointerMove={(e) => { if (e.pointerType === 'mouse' && e.buttons) at(e); }} />
    </div>
  );
}

const cellOf = (v: number) => Math.min(MAP_N - 1, Math.max(0, Math.floor(((v + RANGE) / (2 * RANGE)) * MAP_N)));

export function LandscapeFigure() {
  const job = useJob('evo.map', MAP_ARGS);
  const [w, setW] = useState(-6);
  const [b, setB] = useState(8);
  const params = useMemo(() => sliceWalker(w, b), [w, b]);
  const pick = useMemo((): [number, number] => [w, b], [w, b]);
  const v = job.value?.[cellOf(b) * MAP_N + cellOf(w)];
  const round = (x: number) => Math.round(x * 2) / 2;
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>Every walker with one neuron and a leg-angle sensor, by the neuron’s self-weight and bias (time constant 5). The stronger the shade, the faster it walks. <SpeedKey /></span>
      </div>}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">A landscape of walkers</h3>
            {job.value ? <Landscape map={job.value} pick={pick} onPick={(a, c) => { setW(round(a)); setB(round(c)); }} label="Speed of one-neuron walkers for every self-weight and bias" /> : <Pending job={job} height={380}>Walking 4,096 walkers…</Pending>}
            <div className="xp-panel-caption"><span>
              Click the map to pick a walker, or set its self-weight <Scrub value={w} min={-RANGE} max={RANGE} step={0.5} digits={1} label="self-weight" onChange={setW} /> and
              bias <Scrub value={b} min={-RANGE} max={RANGE} step={0.5} digits={1} label="bias" onChange={setB} />.
            </span></div>
          </div>
          <Leg params={params} title="The walker you picked">
            <span className="xp-readout" aria-live="polite">{v === undefined ? '…' : <>Speed <b>{v.toFixed(2)}</b>: {v < 0.01 ? 'it never moves.' : v < 0.13 ? 'one push, and then it is stuck.' : v < 0.5 ? 'it walks, not very fast.' : 'a good walker.'}</>}</span>
          </Leg>
        </div>
      </Figure>
      <Goal done={v !== undefined && v >= 0.5} hint="The ridge runs toward strong self-excitation. Try a self-weight of
      about 10, with a bias of about −2.">Pick a good walker, with a speed of at least 0.5.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 2. a population on it

const GENS = 40;
const SIZES: [number, string][] = [[0.003, 'small'], [0.05, 'medium'], [0.3, 'large']];

export function ClimbFigure() {
  const theme = useTheme();
  const map = useJob('evo.map', MAP_ARGS);
  const [st, setSt] = useState<ClimbSettings>({ w: 2, b: -14, variance: 0.003, seed: 1 });
  const job = useJob('evo.climb', useMemo(() => ({ st, gens: GENS }), [st]));
  const c: Climb | undefined = job.pending ? undefined : job.value;
  const [g, setG] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [seen, setSeen] = useState({ stuck: false, reached: false });
  const box = useRef<HTMLDivElement>(null);
  const visible = useVisible(box);
  const change = (s: Partial<ClimbSettings>) => { setSt((o) => ({ ...o, ...s })); setG(0); setPlaying(false); };
  const note = (gen: number) => {
    if (!c) return;
    const best = Math.max(...c.best.slice(0, gen + 1)), dead = c.best[0] < 0.01;
    if (dead && gen === GENS && best < 0.01 && !seen.stuck) setSeen((s) => ({ ...s, stuck: true }));
    if (dead && best >= 0.5 && !seen.reached) setSeen((s) => ({ ...s, reached: true }));
  };
  useFrameLoop(playing && visible && !!c, 5, 1, (n) => { const next = Math.min(GENS, g + n); setG(next); note(next); if (next === GENS) setPlaying(false); });
  const x = useMemo(() => Array.from({ length: GENS + 1 }, (_, k) => k), []);
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span className="xp-controls" role="group" aria-label="Mutation size">
          <span>Mutations:</span>
          {SIZES.map(([v, name]) => <button key={v} className="btn small" aria-pressed={st.variance === v} onClick={() => change({ variance: v })}>{name}</button>)}
          <button className="btn small" onClick={() => change({ seed: st.seed + 1 })}>Other random mutations</button>
        </span>
        <span>A population of {CLIMB_POP}, started close together. Each generation, the faster walkers have more offspring, and every offspring’s two numbers are changed a little at random.</span>
      </div>}>
        <div ref={box} className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">The population on the landscape</h3>
            {map.value ? <Landscape map={map.value} points={c?.gens[g] ?? []} onPick={(w, b) => change({ w: Math.round(w * 2) / 2, b: Math.round(b * 2) / 2 })} label={`The population at generation ${g}`} /> : <Pending job={map} height={380} />}
            <div className="xp-panel-caption"><span>Each dot is one walker. Click the map to start the population somewhere else. <SpeedKey /></span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Its speed, generation by generation</h3>
            <LineChart x={x} height={220} yRange={[0, 0.65]} xLabel="generation" yLabel="speed" marker={g} series={[
              { label: 'best walker', values: x.map((k) => (c && k <= g ? c.best[k] : NaN)), color: theme.series[1], width: 2.5 },
              { label: 'population’s average', values: x.map((k) => (c && k <= g ? c.avg[k] : NaN)), color: theme.mutedMark, width: 1.5 }]} />
            <div className="xp-panel-caption">
              <span className="xp-controls">
                <button className="btn small" disabled={!c} onClick={() => { if (g === GENS) setG(0); setPlaying(!playing); }}>{playing ? '❚❚ Pause' : g === 0 ? '▶ Evolve' : '▶ Play'}</button>
                <button className="btn small" disabled={!c || g >= GENS} onClick={() => { setPlaying(false); setG(g + 1); note(g + 1); }}>One generation</button>
                <button className="btn small" onClick={() => { setPlaying(false); setG(0); }}>Back to the start</button>
              </span>
              <span className="xp-readout" aria-live="polite">Generation <b>{g}</b>{c ? <>: best speed <b>{c.best[g].toFixed(2)}</b></> : ''}.</span>
            </div>
          </div>
        </div>
      </Figure>
      <Goal done={seen.stuck} hint="Start where the map is blank, keep the mutations small, and let all 40 generations run. If a lucky walker escapes, start further from the shaded part.">Start on dead ground, where no walker moves, and see the population still there after 40 generations.</Goal>
      <Goal done={seen.reached} hint="Larger mutations reach further in one jump.">From dead ground, get the population to a speed of 0.5.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 3. waiting, then climbing

const GEN_AXIS = Array.from({ length: RUNS.gens + 1 }, (_, g) => g), AFTER_AXIS = RUNS.climb[0].median.map((_, g) => g);
const SHARES = RUNS.wait.map((r) => brokenBy(r.at, RUNS.gens));

export function PhasesFigure() {
  const theme = useTheme();
  const [k, setK] = useState(2);
  const [centered, setCentered] = useState(false);
  
  const one = <T,>(rows: T[], values: (r: T, i: number) => number[]) => rows.map((r, i) => ({ label: `mutation variance ${RUNS.wait[i].variance}`, values: values(r, i), color: i === k ? theme.accent : theme.mutedMark, width: i === k ? 3 : 1.2 }))
    // the chosen line last, on top of the others
    .sort((a, b) => a.width - b.width);
  const count = (at: number[]) => at.filter((g) => g >= 0).length;
  return (
    <Figure wide caption={<div className="xf-cap">
      <span className="xp-controls" role="group" aria-label="Mutation variance">
        <span>Mutation variance:</span>
        {RUNS.wait.map((r, i) => <button key={r.variance} className="btn small" aria-pressed={i === k} onClick={() => setK(i)}>{r.variance}</button>)}
      </span>
      <span>{RUNS.runs} searches for a three-neuron walker with no sensor at each mutation variance, {RUNS.pop} circuits in each. The chosen variance is drawn in blue, the others in gray.</span>
    </div>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Waiting for the first walker</h3>
          <LineChart x={GEN_AXIS}  height={230} yRange={[0, 1]} xLabel="generation" yLabel="share of searches" legend={false}
            series={[...one(SHARES, (s) => s), ...(centered ? [{ label: 'center-crossing start', values: brokenBy(RUNS.centered.at, RUNS.gens), color: theme.series[2], width: 3 }] : [])]} />
          <div className="xp-panel-caption">
            <span>The share of searches that have found a walker faster than {BREAKTHROUGH}, which takes a second step. At {RUNS.wait[k].variance}, <b>{count(RUNS.wait[k].at)}</b> of {RUNS.runs} find one within {RUNS.gens} generations.</span>
            <label className="chip"><input type="checkbox" checked={centered} onChange={(e) => setCentered(e.target.checked)} /> start from center-crossing circuits (green, variance {RUNS.centered.variance})</label>
            {centered && <span className="xp-readout" aria-live="polite">From center-crossing circuits, <b>{count(RUNS.centered.at)}</b> of {RUNS.runs} find one, {RUNS.centered.at.filter((g) => g === 0).length} of them in the first population.</span>}
          </div>
        </div>
        <div>
          <h3 className="xp-panel-title">Climbing after it</h3>
          <LineChart x={AFTER_AXIS}  height={230} yRange={[0, 0.65]} xLabel="generations since the first walker" yLabel="median best speed" legend={false} series={one(RUNS.climb, (r) => r.median)} />
          <div className="xp-panel-caption"><span>The same {RUNS.finals.length} populations, taken at the moment they found their first walker and continued at each variance. After ten generations at {RUNS.climb[k].variance}, the median best speed is <b>{RUNS.climb[k].median[10].toFixed(2)}</b>.</span></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. ten good walkers, and what lies between them

/** The ten walkers with those that blend well side by side. */
const ORDER = [0, 5, 4, 1, 8, 6, 2, 7, 3, 9];
const ALL = { all: true } as const, STEPS = 40, CELL = 30, OFF = 22;

export function BlendFigure() {
  const theme = useTheme();
  const ramp = sequentialRamp(theme);
  const half = useJob('evo.halfway', ALL);
  const [[i, j], setPair] = useState<[number, number]>([0, 4]);
  const [t, setT] = useState(0.5);
  const [average, setAverage] = useState(false);
  const [found, setFound] = useState({ walks: false, stuck: false });
  const line = useJob('evo.blend', useMemo(() => ({ i, j, steps: STEPS }), [i, j]));
  const v = line.pending ? undefined : line.value;
  const params = useMemo(() => walker3(average ? averageOfTop() : blended(i, j, t)), [i, j, t, average]);
  const choose = (a: number, b: number) => {
    setPair([Math.min(a, b), Math.max(a, b)]); setT(0.5); setAverage(false);
    const s = half.value?.[a][b];
    if (s !== undefined && a !== b) setFound((f) => ({ walks: f.walks || s >= 0.5, stuck: f.stuck || s <= 0.13 }));
  };
  const x = useMemo(() => Array.from({ length: STEPS + 1 }, (_, k) => k / STEPS), []);
  const size = OFF + ORDER.length * CELL;
  const gi = TOP[i].genome, gj = TOP[j].genome;
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>The fastest walkers from ten different searches, A ({TOP[0].speed.toFixed(2)}) to J ({TOP[9].speed.toFixed(2)}). A blend’s 15 numbers lie part of the way from one walker’s to the other’s. <SpeedKey /></span>
      </div>}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Halfway between every two walkers</h3>
            {half.value ? (
              <svg viewBox={`0 0 ${size} ${size}`} className="xev-matrix" role="group" aria-label="Speed of the circuit halfway between each pair of walkers">
                {ORDER.map((a, r) => (
                  <g key={a}>
                    <text x={OFF - 7} y={OFF + r * CELL + CELL / 2 + 4} textAnchor="end" className="xl-tick">{NAMES[a]}</text>
                    <text x={OFF + r * CELL + CELL / 2} y={OFF - 7} textAnchor="middle" className="xl-tick">{NAMES[a]}</text>
                    {ORDER.map((b, col) => {
                      const s = half.value![a][b], on = !average && a !== b && Math.min(a, b) === i && Math.max(a, b) === j, name = a === b ? `Walker ${NAMES[a]}` : `Halfway between ${NAMES[a]} and ${NAMES[b]}`;
                      return <rect key={b} x={OFF + col * CELL + 1} y={OFF + r * CELL + 1} width={CELL - 2} height={CELL - 2} rx={3} fill={ramp(s / TOP_SPEED)} stroke={on ? 'var(--series-2)' : 'none'} strokeWidth={3}
                        {...(a === b ? { opacity: 0.45 } : { role: 'button', tabIndex: 0, 'aria-pressed': on, style: { cursor: 'pointer' }, onClick: () => choose(a, b), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(a, b); } } })}
                        aria-label={`${name}: speed ${s.toFixed(2)}`}><title>{`${name}: speed ${s.toFixed(2)}`}</title></rect>;
                    })}
                  </g>
                ))}
              </svg>
            ) : <Pending job={half} height={300} />}
            <div className="xp-panel-caption"><span>Pick a square to blend that pair. The faint diagonal is the walkers themselves.</span></div>
          </div>
          <Leg params={params} title={average ? 'The average of all ten' : `A blend of ${NAMES[i]} and ${NAMES[j]}`}>
            <span>
              {average ? 'Each number is the mean of the ten walkers’.' : <>
                <Scrub value={Math.round(t * 100)} min={0} max={100} step={5} digits={0} unit="%" label={`the way from ${NAMES[i]} to ${NAMES[j]}`} onChange={(p) => setT(p / 100)} /> of the way from {NAMES[i]} to {NAMES[j]}
                {v ? <>: speed <b>{v[Math.round(t * STEPS)].toFixed(2)}</b></> : null}.</>}
            </span>
            <label className="chip"><input type="checkbox" checked={average} onChange={(e) => setAverage(e.target.checked)} /> average all ten walkers instead</label>
          </Leg>
          <div>
            <h3 className="xp-panel-title">From {NAMES[i]} to {NAMES[j]}</h3>
            {v ? <LineChart x={x} height={190} yRange={[0, 0.65]} xLabel={`share of ${NAMES[j]}`} yLabel="speed" legend={false} marker={average ? undefined : t} series={[{ label: 'speed of the blend', values: v, color: theme.accent, width: 2.5 }]} /> : <Pending job={line} height={190} />}
            <div className="xp-panel-caption"><span>The speed of every circuit on the straight line between the two.</span></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Their fifteen numbers</h3>
            <svg viewBox="0 0 300 190" className="xev-genes" role="img" aria-label={`Each of the 15 numbers of walkers ${NAMES[i]} and ${NAMES[j]}, within its allowed range`}>
              {gi.map((a, k) => { const y = 9 + k * 12.2, X = (q: number) => 58 + (q + 1) * 116; return (
                <g key={k}>
                  <text x={52} y={y + 3.5} textAnchor="end" className="xl-tick">{GENE_NAMES[k]}</text>
                  <line x1={58} x2={290} y1={y} y2={y} stroke="var(--grid)" />
                  <line x1={X(a)} x2={X(gj[k])} y1={y} y2={y} stroke="var(--text-muted)" strokeWidth={1.5} />
                  <circle cx={X(a)} cy={y} r={4} fill="var(--series-3)" /><circle cx={X(gj[k])} cy={y} r={4} fill="var(--series-4)" />
                </g>); })}
            </svg>
            <div className="xp-panel-caption"><span><i className="xev-dot" style={{ background: 'var(--series-3)' }} />{NAMES[i]} <i className="xev-dot" style={{ background: 'var(--series-4)' }} />{NAMES[j]}, each number placed within its allowed range: time constants (τ), biases (θ) and weights (w, from one neuron to another) of the neurons that move the foot (1) and swing the leg back (2) and forward (3).</span></div>
          </div>
        </div>
      </Figure>
      <Goal done={found.stuck} hint="The matrix falls into two blocks. Take one walker from each.">Find two good walkers whose halfway circuit only manages one push.</Goal>
      <Goal done={found.walks} hint="Take two walkers from the same block.">Find two whose halfway circuit still walks at 0.5 or more.</Goal>
    </>
  );
}

const GENE_NAMES = ['τ1', 'τ2', 'τ3', 'θ1', 'θ2', 'θ3', ...[1, 2, 3].flatMap((a) => [1, 2, 3].map((b) => `w${a}→${b}`))];
