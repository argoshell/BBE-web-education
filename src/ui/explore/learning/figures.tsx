// Figures for "Learning without synaptic plasticity": the temperature-preference task of Izquierdo, Harvey & Beer (2008),
// with the circuits printed in the paper's appendix.

import { useEffect, useMemo, useRef, useState } from 'react';
import { drawSequence, runSequence, type EnvPlan, type LearningController, type TestResult } from '../../../sim/agents/learning';
import { LEARNERS, stateAfterPairing, type ForgetKind } from '../../../sim/agents/learning/explore';
import { RandomState } from '../../../sim/core/random';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, fillCell, linear } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { reducedMotion, useVisible } from '../useLive';
import { Figure } from '../widgets';

type Which = 'discrete' | 'continuum';

// ------------------------------------------------------------------ a recorded lifetime

interface Lifetime { t: number[]; T: number[]; F: number[]; M: number[]; phase: string[]; tests: TestResult[]; end: number; states: number[][] }

function record(ctl: LearningController, plan: EnvPlan[], setStates?: Record<number, number>): Lifetime {
  const L: Lifetime = { t: [], T: [], F: [], M: [], phase: [], tests: [], end: 0, states: [] };
  let edited = false, prev = '';
  L.tests = runSequence(ctl, plan, 0.1, (net, t, info) => {
    if (setStates && !edited && prev === 'pair' && info.phase === 'delay') { for (const [k, v] of Object.entries(setStates)) net.setNeuronState(Number(k), v); edited = true; }
    prev = info.phase;
    if (Math.round(t * 10) % 3 !== 0) return;
    L.t.push(t); L.T.push(info.T); L.F.push(info.F); L.M.push(net.outputs[0]); L.phase.push(info.phase); L.states.push(Array.from(net.states));
  });
  L.end = L.t[L.t.length - 1] ?? 0;
  return L;
}

/** Animate a playhead over a lifetime (in time units per second). */
function usePlayhead(L: Lifetime, box: React.RefObject<HTMLElement | null>, speed = 30, onEnd?: () => void) {
  const visible = useVisible(box);
  // The time belongs to one lifetime: a new lifetime starts again from 0
  const [st, setSt] = useState({ L, t: 0 });
  const time = st.L === L ? st.t : 0;
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const endRef = useRef(onEnd);
  useEffect(() => { endRef.current = onEnd; });
  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now(), fired = false;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000) * speed; last = now;
      setSt((prev) => {
        const nt = (prev.L === L ? prev.t : 0) + dt;
        if (nt >= L.end + 15) { if (!fired) { fired = true; queueMicrotask(() => endRef.current?.()); } return prev.L === L && prev.t === L.end + 15 ? prev : { L, t: L.end + 15 }; }
        return { L, t: nt };
      });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, L]);
  return { time, setTime: (t: number) => setSt({ L, t }), playing, setPlaying };
}

function drawTimeline(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, L: Lifetime, now: number) {
  const left = 74, right = 10, rows = [{ k: 'temperature', y0: 8, h: 40 }, { k: 'food / reward', y0: 58, h: 34 }, { k: 'mouth', y0: 102, h: 44 }];
  const x = linear(0, Math.max(1, L.end), left, w - right);
  ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, w, h);
  ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
  for (const r of rows) { ctx.fillStyle = theme.surface2; ctx.fillRect(left, r.y0, w - left - right, r.h); ctx.fillStyle = theme.text2; ctx.fillText(r.k, left - 6, r.y0 + r.h / 2); }
  // Evaluation windows: what the mouth should do, and whether it did
  for (const tst of L.tests) {
    const x0 = x(tst.t0 + 10), x1 = x(tst.t0 + 20);
    ctx.fillStyle = withAlpha(tst.same ? theme.accent : theme.muted, 0.18); ctx.fillRect(x0, rows[2].y0, x1 - x0, rows[2].h);
    if (tst.t0 + 20 <= now) { ctx.fillStyle = tst.correct ? theme.series[2] : theme.series[1]; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(tst.correct ? '✓' : '✗', (x0 + x1) / 2, rows[2].y0 + rows[2].h + 9); }
  }
  const upto = L.t.findIndex((t) => t > now), n = upto < 0 ? L.t.length : upto;
  const line = (vals: number[], r: { y0: number; h: number }, lo: number, hi: number, color: string) => {
    const y = (v: number) => r.y0 + r.h - ((v - lo) / (hi - lo)) * r.h;
    ctx.strokeStyle = color; ctx.lineWidth = 2; polyline(ctx, vals.slice(0, n).map((v, i): [number, number] => [x(L.t[i]), y(v)])); ctx.stroke();
  };
  // Temperature has its own color: 2 and 3 mean wrong/punishment and right/food in this view
  line(L.T, rows[0], 0, 2.1, theme.series[3]);
  line(L.F, rows[1], -1.1, 1.1, theme.series[2]);
  line(L.M, rows[2], 0, 1, theme.text);
  ctx.strokeStyle = theme.axis; ctx.beginPath(); ctx.moveTo(x(Math.min(now, L.end)), 4); ctx.lineTo(x(Math.min(now, L.end)), rows[2].y0 + rows[2].h + 2); ctx.stroke();
}

function Timeline({ L, now, height = 168 }: { L: Lifetime; now: number; height?: number }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => drawTimeline(ctx, theme, w, h, L, now), [L, now, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Temperature, food and reward, and the mouth over the agent’s lifetime; shaded windows are the tests (blue: should open)" /></div>;
}

/** The "agent": a mouth, a thermometer and a food dot, at the playhead. */
function Mouth({ L, now }: { L: Lifetime; now: number }) {
  const theme = useTheme();
  // Past the last sample the agent stays in its final state
  const j = L.t.findIndex((t) => t > now), i = j < 0 ? L.t.length - 1 : Math.max(0, j - 1);
  const T = L.T[i] ?? 0, F = L.F[i] ?? 0, M = L.M[i] ?? 0;
  const open = 2 + 22 * M;
  return (
    <svg viewBox="0 0 220 110" width="100%" style={{ maxWidth: 260, display: 'block', margin: '0 auto' }} role="img" aria-label={`Temperature ${T.toFixed(2)}, ${F > 0 ? 'food or reward' : F < 0 ? 'punishment' : 'no food'}, mouth ${M > 0.5 ? 'open' : 'closed'}`}>
      <rect x={14} y={14} width={14} height={80} rx={7} fill={theme.surface2} stroke={theme.axis} />
      <rect x={17} y={14 + 80 - 37 * T} width={8} height={37 * T} rx={4} fill={theme.series[3]} />
      <text x={21} y={106} textAnchor="middle" fontSize={10} fill={theme.text2}>{T ? T.toFixed(2) : '–'}</text>
      <ellipse cx={120} cy={55} rx={52} ry={40} fill={withAlpha(theme.text2, 0.18)} stroke={theme.text2} strokeWidth={2} />
      <path d={`M90,55 Q120,${55 - open} 150,55 Q120,${55 + open} 90,55 z`} fill={theme.text} />
      <circle cx={196} cy={55} r={10} fill={F > 0 ? theme.series[2] : F < 0 ? theme.series[1] : theme.surface2} stroke={theme.axis} />
      <text x={196} y={80} textAnchor="middle" fontSize={10} fill={theme.text2}>{F > 0 ? (L.phase[i] === 'pair' ? 'food' : 'reward') : F < 0 ? 'punish' : ''}</text>
    </svg>
  );
}

/** Blend two #rrggbb colors (canvas can't be relied on to accept CSS color-mix). */
function mix(a: string, b: string, f: number): string {
  const p = (h: string) => { const s = h.trim().replace('#', ''); const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  if (!a.startsWith('#') || !b.startsWith('#')) return f < 0.5 ? a : b;
  const x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(',')})`;
}

const randomPlan = (seed: number, which: Which, L = 2, K: [number, number] = [2, 3]) => drawSequence(new RandomState(seed), LEARNERS[which].mode, L, K);

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(5);
  const [tally, setTally] = useState({ right: 0, total: 0 });
  const L = useMemo(() => record(LEARNERS.continuum.ctl, randomPlan(seed, 'continuum')), [seed]);
  const p = usePlayhead(L, box, 35, () => { setTally((t) => ({ right: t.right + L.tests.filter((x) => x.counts && x.correct).length, total: t.total + L.tests.filter((x) => x.counts).length })); setSeed((s) => s + 1); });
  const pair = L.tests.length ? L.tests[0].pair : NaN;
  return (
    <Figure caption={<>Food arrives together with a temperature (here {pair.toFixed(2)} first). Later the agent feels a temperature and must open its mouth (blue windows) only if it is the one that came with food. Partway through, the food may come with a new temperature. So far: {tally.right} of {tally.total} tests right.</>}>
      <div ref={box}><Mouth L={L} now={p.time} /><Timeline L={L} now={p.time} /><div className="xp-controls"><button className="btn small" onClick={() => p.setPlaying(!p.playing)}>{p.playing ? '❚❚ Pause' : '▶ Play'}</button></div></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3, 4. strobed states

function Strobes({ which, x, y, height = 230 }: { which: Which; x: number; y: number; height?: number }) {
  const theme = useTheme();
  const job = useJob('learning.strobes', useMemo(() => ({ which, sequences: which === 'discrete' ? 40 : 80 }), [which]));
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const pts = job.value ?? [];
    if (!pts.length) { ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); return; }
    const xs = pts.map((p) => p.state[x]), ys = pts.map((p) => p.state[y]);
    const pad = (a: number[]) => { const lo = Math.min(...a), hi = Math.max(...a), m = (hi - lo) * 0.08 || 1; return [lo - m, hi + m] as [number, number]; };
    const [x0, x1] = pad(xs), [y0, y1] = pad(ys);
    const sx = linear(x0, x1, PAD.l, w - PAD.r), sy = linear(y0, y1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawXAxis(ctx, sx, h - PAD.b, PAD.l, w - PAD.r, [], theme.axis, theme.muted, `node ${x + 1} state${x === 0 ? ' (mouth)' : ''}`);
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(`node ${y + 1} state${y === 0 ? ' (mouth)' : ''}`, 0, 0); ctx.restore();
    const c1 = theme.series[0], c2 = theme.series[1];
    for (const p of pts) {
      const f = (p.pair - 1) / 1;
      ctx.fillStyle = which === 'discrete' ? (p.pair < 1.5 ? c1 : c2) : mix(c1, c2, f);
      ctx.beginPath(); ctx.arc(sx(p.state[x]), sy(p.state[y]), 2.6, 0, Math.PI * 2); ctx.fill();
    }
  }, [job.value, theme, x, y, which]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="The circuit’s state at the end of each pairing, delay, test and reward, colored by the temperature paired with food" /></div>;
}

export function StrobeFigure() {
  const theme = useTheme();
  return (
    <Figure wide caption={<>Each dot is the circuit’s state at the end of a pairing, a delay, a test or a reward, over many random lifetimes, colored by the temperature that came with food (<span style={{ color: neuronColor(theme, 1) }}>cold, 1</span> to <span style={{ color: neuronColor(theme, 2) }}>hot, 2</span>). Two of each circuit’s node states are shown.</>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Two temperatures (3 nodes)</h3><Strobes which="discrete" x={0} y={1} /></div>
        <div><h3 className="xp-panel-title">A continuum (5 nodes)</h3><Strobes which="continuum" x={1} y={3} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. the learning map

export function MapFigure() {
  const theme = useTheme();
  const steps = 21;
  const job = useJob('learning.map', useMemo(() => ({ steps }), []));
  const { boxRef, canvasRef } = useCanvas(270, (ctx, w, h) => {
    const side = Math.min(w - PAD.l - PAD.r, h - PAD.t - PAD.b), x0 = PAD.l, y0 = PAD.t;
    const x = linear(1, 2, x0, x0 + side), y = linear(1, 2, y0 + side, y0), cell = side / (steps - 1);
    ctx.fillStyle = theme.surface2; ctx.fillRect(x0, y0, side, side);
    (job.value ?? []).forEach((row, i) => row.forEach((m, j) => {
      const pair = 1 + i / (steps - 1), test = 1 + j / (steps - 1);
      ctx.fillStyle = withAlpha(theme.text, 0.05 + 0.9 * m);
      fillCell(ctx, x(test) - cell / 2, y(pair) - cell / 2, x(test) + cell / 2, y(pair) + cell / 2);
    }));
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x(1), y(1)); ctx.lineTo(x(2), y(2)); ctx.stroke();
    drawXAxis(ctx, x, y0 + side + cell / 2, x0, x0 + side, [1, 1.5, 2], theme.axis, theme.muted, 'test temperature');
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const t of [1, 1.5, 2]) ctx.fillText(String(t), x0 - 6, y(t));
    ctx.save(); ctx.translate(12, y0 + side / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('temperature paired with food', 0, 0); ctx.restore();
  }, [job.value, theme]);
  return (
    <Figure caption="How far the 5-node circuit opens its mouth on the first test after a pairing, for every pairing temperature (rows) and test temperature (columns): dark is open. The blue line is test = pairing.">
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Mouth opening for every pairing and test temperature" /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. where is the memory?

const PHASE_NAMES: Record<string, string> = { pair: 'pairing', delay: 'delay', test: 'test', eval: 'mouth', wait: 'wait', reward: 'reward', rest: 'rest' };

export function CorrelationFigure() {
  const theme = useTheme();
  const job = useJob('learning.corr', useMemo(() => ({ which: 'continuum' as const }), []));
  const taus = LEARNERS.continuum.ctl.circuit.taus;
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const rows = job.value ?? [], x = linear(-0.5, rows.length - 0.5, PAD.l, w - PAD.r), y = linear(0, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    rows.forEach((r, k) => ctx.fillText(PHASE_NAMES[r.phase] ?? r.phase, x(k), h - PAD.b + 14));
    ctx.save(); ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('|correlation| with the paired temperature', 0, 0); ctx.restore();
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = neuronColor(theme, i + 1); ctx.lineWidth = taus[i] > 10 ? 3.5 : 1.8; ctx.setLineDash(taus[i] > 10 ? [] : [5, 3]);
      polyline(ctx, rows.map((r, k): [number, number] => [x(k), y(Math.abs(r.r[i]))])); ctx.stroke(); ctx.setLineDash([]);
    }
  }, [job.value, theme]);
  return (
    <Figure caption={<>How strongly each node’s state tracks the temperature that came with food, at the end of each phase of a lifetime. <span className="xp-legend">{taus.map((t, i) => <span key={i}><i style={{ background: neuronColor(theme, i + 1) }} />node {i + 1}{i === 0 ? ' (mouth)' : ''}, τ = {t.toFixed(1)}{t > 10 ? ' (slow)' : ''}</span>)}</span></>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Correlation of each node with the remembered temperature through a lifetime" /></div>
    </Figure>
  );
}

export function EditFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [pair, setPair] = useState(1.2);
  const [test, setTest] = useState(1.8);
  const [asIf, setAsIf] = useState<number | null>(1.8);
  const [nodes, setNodes] = useState<'slow' | 'fast'>('slow');
  const ctl = LEARNERS.continuum.ctl;
  const setStates = useMemo(() => {
    if (asIf === null) return undefined;
    const s = stateAfterPairing(ctl, asIf), idx = nodes === 'slow' ? [1, 3] : [0, 2, 4];
    return Object.fromEntries(idx.map((i) => [i, s[i]]));
  }, [asIf, nodes, ctl]);
  const plan = useMemo<EnvPlan[]>(() => [{ pair, delay: 20, tests: [{ temp: test, wait1: 10, wait2: 10 }, { temp: pair === test ? 1.5 : pair, wait1: 10, wait2: 10 }] }], [pair, test]);
  const L = useMemo(() => record(ctl, plan, setStates), [ctl, plan, setStates]);
  const p = usePlayhead(L, box, 30);
  const result = L.tests[0];
  const opens = (result.error < 0.5) === result.same;
  // Whether the mouth did what a pairing at the overwriting temperature would predict
  const asEdited = asIf !== null && opens === (Math.abs(test - asIf) < 0.1);
  const slider = (label: string, v: number, set: (v: number) => void) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={1} max={2} step={0.05} value={v} onChange={(e) => set(Number(e.target.value))} /><b className="num">{v.toFixed(2)}</b></label>
  );
  return (
    <Figure caption={<>
      {slider('paired with food', pair, setPair)}
      {slider('first test', test, setTest)}
      <span>
        <label className="chip"><input type="checkbox" checked={asIf !== null} onChange={(e) => setAsIf(e.target.checked ? 1.8 : null)} /> after the pairing, overwrite the</label>{' '}
        {(['slow', 'fast'] as const).map((k) => <button key={k} className="btn small" aria-pressed={nodes === k} disabled={asIf === null} onClick={() => setNodes(k)} style={{ marginRight: 4 }}>{k === 'slow' ? 'slow nodes (2, 4)' : 'fast nodes (1, 3, 5)'}</button>)}
      </span>
      {asIf !== null && slider('with their state after pairing at', asIf, setAsIf)}
      <span>First test: the mouth {opens ? 'opens' : 'stays closed'}{asIf === null ? '' : asEdited ? `, as if the food had come at ${asIf.toFixed(2)}` : `: the overwrite did not make it act as if the food had come at ${asIf.toFixed(2)}`}.</span>
    </>}>
      <div ref={box}><Timeline L={L} now={p.time} /><div className="xp-controls"><button className="btn small" onClick={() => p.setPlaying(!p.playing)}>{p.playing ? '❚❚ Pause' : '▶ Play'}</button><button className="btn small" onClick={() => p.setTime(0)}>Replay</button></div></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. forgetting

const FORGET_KINDS: ForgetKind[] = ['same', 'random', 'different'];

export function ForgetFigure() {
  const theme = useTheme();
  const job = useJob('learning.forget', useMemo(() => ({ kinds: FORGET_KINDS, tests: 12, sequences: 200 }), []));
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const x = linear(1, 12, PAD.l, w - PAD.r), y = linear(0.3, 1, h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0.4, 0.6, 0.8, 1], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, [1, 3, 5, 7, 9, 11], theme.axis, theme.muted, 'test number after one pairing');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('right answers', 0, 0); ctx.restore();
    ctx.strokeStyle = theme.muted; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(PAD.l, y(0.5)); ctx.lineTo(w - PAD.r, y(0.5)); ctx.stroke(); ctx.setLineDash([]);
    (job.value ?? []).forEach((v, k) => { ctx.strokeStyle = theme.series[k]; ctx.lineWidth = 2.5; polyline(ctx, v.map((p, i): [number, number] => [x(i + 1), y(p)])); ctx.stroke(); });
  }, [job.value, theme]);
  const labels = ['earlier tests all at the paired temperature', 'earlier tests random', 'earlier tests all at other temperatures'];
  return (
    <Figure caption={<>The 5-node circuit, after a single pairing: how often it answers the k-th test correctly, depending on the earlier tests. <span className="xp-legend">{labels.map((l, k) => <span key={l}><i style={{ background: neuronColor(theme, k + 1) }} />{l}</span>)}</span> The dashed line is chance.</>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fraction of right answers against test number, for three kinds of test history" /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 8. sandbox

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [which, setWhich] = useState<Which>('continuum');
  const [pair1, setPair1] = useState(1.3);
  const [pair2, setPair2] = useState(1.7);
  const [tests, setTests] = useState<[number, number, number]>([1.3, 1.6, 1.3]);
  const snap = (v: number) => (which === 'discrete' ? (v < 1.5 ? 1 : 2) : v);
  const plan = useMemo<EnvPlan[]>(() => [
    { pair: snap(pair1), delay: 20, tests: tests.map((t) => ({ temp: snap(t), wait1: 10, wait2: 10 })) },
    { pair: snap(pair2), delay: 20, tests: [{ temp: snap(pair2), wait1: 10, wait2: 10 }, { temp: snap(pair1), wait1: 10, wait2: 10 }] },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [pair1, pair2, tests, which]);
  const L = useMemo(() => record(LEARNERS[which].ctl, plan), [which, plan]);
  const p = usePlayhead(L, box, 35);
  const slider = (label: string, v: number, set: (v: number) => void) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={1} max={2} step={which === 'discrete' ? 1 : 0.05} value={v} onChange={(e) => set(Number(e.target.value))} /><b className="num">{snap(v).toFixed(2)}</b></label>
  );
  return (
    <Figure wide caption={<>
      <span>Circuit: {(['continuum', 'discrete'] as Which[]).map((k) => <button key={k} className="btn small" aria-pressed={which === k} onClick={() => setWhich(k)} style={{ marginRight: 4 }}>{k === 'continuum' ? '5 nodes, any temperature' : '3 nodes, two temperatures'}</button>)}</span>
      {slider('food comes with', pair1, setPair1)}
      {tests.map((t, i) => <span key={i}>{slider(`test ${i + 1}`, t, (v) => setTests(tests.map((x, j) => (j === i ? v : x)) as [number, number, number]))}</span>)}
      {slider('then food comes with', pair2, setPair2)}
      <span><button className="btn small" onClick={() => p.setPlaying(!p.playing)}>{p.playing ? '❚❚ Pause' : '▶ Play'}</button>{' '}<button className="btn small" onClick={() => p.setTime(0)}>Replay</button> After the second pairing, the circuit is tested on the new temperature and then on the old one.</span>
    </>}>
      <div ref={box} className="xp-fig-grid side">
        <div><h3 className="xp-panel-title">The agent</h3><Mouth L={L} now={p.time} /></div>
        <div><h3 className="xp-panel-title">Its lifetime</h3><Timeline L={L} now={p.time} /></div>
      </div>
    </Figure>
  );
}
