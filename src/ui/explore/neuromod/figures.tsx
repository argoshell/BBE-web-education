// Figures for "Walking through a changing brain": the one-legged walker under neuromodulation, after Yoder &
// Izquierdo (2018). M scales every neuron's state inside its sigmoid (the paper's equation (1)) and the sensor input; the walkers are the walking explorable's five
// and 3-neuron walkers evolved with and without modulation (neuromodWalkers.json).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NM_DURATION, NM_LEVELS, NM_WALKERS, modulationAt, switchWindow, type Modulation, type NmKind, type NmWalker } from '../../../sim/agents/legged/neuromod';
import type { WalkerParams } from '../../../sim/agents/legged/walker';
import { equilibriumCurve } from '../../../sim/analysis/neuron1d';
import { sigmoid } from '../../../sim/core/ctrnn';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha, type Theme } from '../../theme';
import { dot, frame, PAD, polyline } from '../ctrnn/draw';
import { LiveTrace, type TraceSeries } from '../views';
import { Figure, Scrub } from '../widgets';
import { LegScene } from '../walker/figures';
import { WalkerCircuit } from '../walker/circuit';
import { WalkerRoster } from '../walker/roster';
import { useLiveWalker, type LiveWalker, type WalkerHistory } from '../walker/useLiveWalker';
import { WALKER_IDS, WALKERS, type WalkerId } from '../walker/walkers';

const roster = (id: WalkerId) => WALKERS[id].params();
const ROSTER_PARAMS = WALKER_IDS.map(roster);
const SPEED_MAX = 0.7;

function Controls({ walker, children }: { walker: LiveWalker; children?: ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => walker.setPlaying(!walker.playing)}>{walker.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={walker.reset}>Restart</button>
      {children}
      <span className="muted small num" style={{ marginLeft: 'auto' }}>t = {walker.time.toFixed(0)} · M = {walker.modulation.toFixed(2)}</span>
    </div>
  );
}

// ------------------------------------------------------------------ speed against constant M

interface Curve { values: number[]; color: string; width?: number; label?: string }

/** Speed against constant levels of modulation, with M = 1 marked and an optional marker at the current level. */
function SpeedCurves({ curves, marker, height = 230, pending }: { curves: Curve[]; marker?: number; height?: number; pending?: boolean }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const xr: [number, number] = [0.5, 1.5], yr: [number, number] = [0, SPEED_MAX];
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = linear(yr[0], yr[1], h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, xr, yr, 'level of modulation M (constant)', 'average speed');
    ctx.strokeStyle = theme.axis; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x(1), PAD.t); ctx.lineTo(x(1), h - PAD.b); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText('unmodulated', x(1) + 4, PAD.t + 2);
    ctx.globalAlpha = pending ? 0.5 : 1;
    for (const c of curves) {
      ctx.strokeStyle = c.color; ctx.lineWidth = c.width ?? 2;
      polyline(ctx, c.values.map((v, k): [number, number] => [x(NM_LEVELS[k]), y(Math.max(0, Math.min(SPEED_MAX, v)))])); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (marker !== undefined) {
      ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x(marker), PAD.t); ctx.lineTo(x(marker), h - PAD.b); ctx.stroke();
    }
  }, [curves, marker, pending, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Average speed against the level of modulation" /></div>;
}

function useCurves(walkers: WalkerParams[] | null) {
  const args = useMemo(() => (walkers ? { walkers, ms: NM_LEVELS } : null), [walkers]);
  return useJob('nm.curves', args);
}

// ------------------------------------------------------------------ the day: M(t) and each walker's speed

interface DayRun { label: string; color: string; walker: LiveWalker }

/** One period of the modulation (2200 time units), with the speed of each walker over the last 40 time units, as it goes. */
function DayPlot({ runs, mod, height = 200 }: { runs: DayRun[]; mod: Modulation; height?: number }) {
  const theme = useTheme();
  const samples = useRef(runs.map(() => ({ t: [] as number[], v: [] as number[], last: { t: 0, x: 0 } })));
  const times = runs.map((r) => r.walker.time).join(',');
  useEffect(() => {
    runs.forEach((r, i) => {
      const s = (samples.current[i] ??= { t: [], v: [], last: { t: 0, x: 0 } }), t = r.walker.time, x = r.walker.snapshot.cx;
      if (t < s.last.t) { s.t = []; s.v = []; s.last = { t, x }; }
      if (t - s.last.t >= 40) { s.t.push(s.last.t + 20); s.v.push((x - s.last.x) / (t - s.last.t)); s.last = { t, x }; }
      // Keep one period
      while (s.t.length && s.t[0] < t - NM_DURATION) { s.t.shift(); s.v.shift(); }
    });
  });
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const now = runs[0]?.walker.time ?? 0, t0 = Math.max(0, now - NM_DURATION);
    const x = linear(t0, t0 + NM_DURATION, PAD.l, w - PAD.r);
    const mid = PAD.t + (h - PAD.t - PAD.b) * 0.38;
    const yM = linear(0.4, 1.6, mid - 6, PAD.t), yV = linear(0, SPEED_MAX, h - PAD.b, mid + 10);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, mid - 6 - PAD.t); ctx.fillRect(PAD.l, mid + 10, w - PAD.l - PAD.r, h - PAD.b - mid - 10);
    drawYTicks(ctx, yM, PAD.l - 4, [0.5, 1, 1.5], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawYTicks(ctx, yV, PAD.l - 4, [0, 0.3, 0.6], theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(t0, t0 + NM_DURATION, 5), theme.axis, theme.muted, 'time');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + mid) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('M', 0, 0); ctx.restore();
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (mid + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('speed', 0, 0); ctx.restore();
    // M over the window, the future part faint
    ctx.lineWidth = 2;
    const pts = (from: number, to: number) => { const p: [number, number][] = []; for (let t = from; t <= to; t += 10) p.push([x(t), yM(modulationAt(mod, t % NM_DURATION))]); return p; };
    ctx.strokeStyle = theme.text2; polyline(ctx, pts(t0, now)); ctx.stroke();
    ctx.strokeStyle = withAlpha(theme.text2, 0.25); polyline(ctx, pts(now, t0 + NM_DURATION)); ctx.stroke();
    dot(ctx, x(now), yM(modulationAt(mod, now % NM_DURATION)), 4, theme.text, theme.surface);
    runs.forEach((r, i) => {
      const s = samples.current[i]; if (!s || s.t.length < 2) return;
      ctx.strokeStyle = r.color; ctx.lineWidth = 2;
      polyline(ctx, s.t.map((t, k): [number, number] => [x(t), yV(Math.max(0, Math.min(SPEED_MAX, s.v[k])))])); ctx.stroke();
    });
  }, [times, mod, theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Modulation over time and each walker's speed" /></div>;
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return <span className="xp-legend">{items.map((it) => <span key={it.label}><i style={{ background: it.color }} />{it.label}</span>)}</span>;
}

// ------------------------------------------------------------------ 0. hook: two walkers through the same day

export function HookFigure() {
  const theme = useTheme();
  const [A, setA] = useState(0.4);
  const mod = useMemo<Modulation>(() => ({ kind: 'sine', amplitude: A }), [A]);
  const box = useRef<HTMLDivElement>(null);
  const cpgP = useMemo(() => roster('beer'), []), mpgP = useMemo(() => roster('mixed'), []);
  const cpg = useLiveWalker(cpgP, { box, speed: 50, modulation: mod });
  const mpg = useLiveWalker(mpgP, { box, speed: 50, modulation: mod });
  const cCpg = theme.series[5] ?? theme.text2, cMpg = theme.accent;
  const reset = () => { cpg.reset(); mpg.reset(); };
  useEffect(() => { reset(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [A]);
  return (
    <Figure wide caption={<>
      Both walkers feel the same slow modulation, M = 1 + <Scrub value={A} onChange={setA} min={0.1} max={0.5} step={0.05} label="amplitude A" /> · sin(2πt / 2200):
      every neuron's state, and the sensor signal, is multiplied by M. One period of M is one "day".
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">5-neuron CPG (central, no sensor)</h3>
          <LegScene walker={cpg} height={120} />
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>5-neuron MPG (mixed, with a sensor)</h3>
          <LegScene walker={mpg} height={120} />
          <div className="xp-controls">
            <button className="btn small" onClick={() => { cpg.setPlaying(!cpg.playing); mpg.setPlaying(!cpg.playing); }}>{cpg.playing ? '❚❚ Pause' : '▶ Play'}</button>
            <button className="btn small" onClick={reset}>Restart</button>
            <span className="muted small num" style={{ marginLeft: 'auto' }}>M = {cpg.modulation.toFixed(2)}</span>
          </div>
        </div>
        <div>
          <h3 className="xp-panel-title">Through the day</h3>
          <DayPlot runs={[{ label: 'CPG', color: cCpg, walker: cpg }, { label: 'MPG', color: cMpg, walker: mpg }]} mod={mod} height={240} />
          <p className="xp-panel-caption"><Legend items={[{ label: '5-neuron CPG', color: cCpg }, { label: '5-neuron MPG', color: cMpg }]} /> The top strip is M; the bottom strip is each walker's speed, averaged over 40 time units.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. speed at constant M, for the five walkers

export function BreakFigure() {
  const theme = useTheme();
  const [id, setId] = useState<WalkerId>('cpg2');
  const [m, setM] = useState(0.9);
  const curves = useCurves(ROSTER_PARAMS);
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => roster(id), [id]);
  const mod = useMemo<Modulation>(() => ({ kind: 'constant', m }), [m]);
  const walker = useLiveWalker(params, { box, speed: 25, modulation: mod });
  const sel = WALKER_IDS.indexOf(id);
  const at = (k: WalkerId, level: number) => { const v = curves.value?.[WALKER_IDS.indexOf(k)]; return v ? v[Math.round((level - 0.5) / 0.025)].toFixed(2) : '…'; };
  const lines = useMemo(() => (curves.value ?? []).map((v, k): Curve => ({ values: v, color: k === sel ? theme.accent : withAlpha(theme.text2, 0.35), width: k === sel ? 3 : 1.5 }))
    .sort((a, b) => (a.width ?? 0) - (b.width ?? 0)), [curves.value, sel, theme]);
  return (
    <Figure wide caption={<>
      <WalkerRoster id={id} setId={setId} columns={[
        { label: 'M = 0.75', value: (k) => at(k, 0.75) },
        { label: 'M = 1', value: (k) => at(k, 1) },
        { label: 'M = 1.25', value: (k) => at(k, 1.25) },
        { label: 'kind', value: (k) => <b>{WALKERS[k].kind}</b> },
      ]} caption="Average speed over 2200 time units at constant M. Pick a walker:" />
      Hold the modulation at M = <Scrub value={m} onChange={setM} min={0.5} max={1.5} step={0.01} digits={2} label="constant M" /> (the vertical line in <i>Speed at constant M</i>).
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The walker</h3>
          <LegScene walker={walker} label={WALKERS[id].short} height={150} />
          <Controls walker={walker} />
        </div>
        <div>
          <h3 className="xp-panel-title">Speed at constant M</h3>
          <SpeedCurves curves={lines} marker={m} pending={curves.pending || !curves.value} />
          <p className="xp-panel-caption">The chosen walker is highlighted; the others are faint.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. why the 2-neuron CPG breaks

function useFootSeries(n: number): TraceSeries<WalkerHistory>[] {
  const theme = useTheme();
  return useMemo(() => [
    { label: 'foot down', color: theme.text, get: (h) => h.foot, fill: true },
    ...Array.from({ length: n }, (_, i): TraceSeries<WalkerHistory> => ({ label: `neuron ${i + 1}`, color: neuronColor(theme, i + 1), get: (h) => h.o[i] })),
  ], [theme, n]);
}

export function SwitchFigure() {
  const theme = useTheme();
  const [m, setM] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => roster('cpg2'), []);
  const mod = useMemo<Modulation>(() => ({ kind: 'constant', m }), [m]);
  const walker = useLiveWalker(params, { box, speed: 15, window: 40, modulation: mod });
  const series = useFootSeries(Math.min(2, walker.hist.o.length));
  const c = params.circuit, win = switchWindow(c, m)!;
  const curve = useMemo(() => equilibriumCurve({ w: m * c.weights[3], theta: c.biases[1] }, [-25, 25], 600), [m, c]);
  const c2 = neuronColor(theme, 2);
  const Ir: [number, number] = [-4, 13];
  const { boxRef, canvasRef } = useCanvas(260, (ctx, W, H) => {
    const x = linear(Ir[0], Ir[1], PAD.l, W - PAD.r), y = linear(0, 1, H - PAD.b, PAD.t);
    frame(ctx, theme, W, H, x, y, Ir, [0, 1], 'input to neuron 2 from neuron 1', 'neuron 2 output');
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b); ctx.clip();
    // The inputs neuron 1 can give: from 0 (neuron 1 off) to w12 (fully on)
    ctx.fillStyle = withAlpha(theme.accent, 0.12); ctx.fillRect(x(0), PAD.t, x(win.drive) - x(0), H - PAD.t - PAD.b);
    // Folds
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
    for (const f of [win.off, win.on]) { ctx.beginPath(); ctx.moveTo(x(f), PAD.t); ctx.lineTo(x(f), H - PAD.b); ctx.stroke(); }
    ctx.setLineDash([]);
    let k = 0;
    while (k < curve.length - 1) {
      const st = curve[k].stable; let j = k;
      while (j < curve.length - 1 && curve[j + 1].stable === st) j++;
      ctx.strokeStyle = st ? c2 : theme.muted; ctx.lineWidth = st ? 2.5 : 1.5; ctx.setLineDash(st ? [] : [5, 4]);
      // The curve is computed in z = M y, where the input is M I
      polyline(ctx, curve.slice(k, j + 2).map((q): [number, number] => [x(q.I / m), y(sigmoid(q.y + c.biases[1]))])); ctx.stroke();
      k = j + 1;
    }
    ctx.setLineDash([]);
    // Recent path of neuron 2: its input is w12 times neuron 1's output
    const h = walker.hist, t0 = walker.time - 25, w12 = c.weights[1];
    if (h.o.length >= 2) for (let i = 1; i < h.t.length; i++) {
      if (h.t[i] < t0) continue;
      ctx.strokeStyle = withAlpha(theme.text, 0.1 + 0.6 * ((h.t[i] - t0) / 25)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x(w12 * h.o[0][i - 1]), y(h.o[1][i - 1])); ctx.lineTo(x(w12 * h.o[0][i]), y(h.o[1][i])); ctx.stroke();
    }
    ctx.restore();
    if (walker.outputs.length >= 2) dot(ctx, x(w12 * walker.outputs[0]), y(walker.outputs[1]), 6, theme.text, theme.surface);
    ctx.fillStyle = theme.text2; ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.textAlign = 'right'; ctx.fillText('switches on', x(win.on) - 3, PAD.t + 4);
    ctx.textAlign = 'left'; ctx.fillText('switches off', x(win.off) + 3, H - PAD.b - 16);
  }, [curve, win, walker.hist, walker.time, walker.outputs, theme, c2, m]);
  const stuck = win.drive <= win.on ? 'never switches on: the leg never swings' : win.off <= 0 ? 'never switches off: the leg never plants' : 'switches on and off: the leg walks';
  return (
    <Figure wide caption={<>
      Hold the modulation at M = <Scrub value={m} onChange={setM} min={0.8} max={1.4} step={0.01} digits={2} label="constant M" />. Neuron 1 can push neuron 2 up to {win.drive.toFixed(2)}, whatever M is;
      at this M, neuron 2 switches on above {win.on.toFixed(2)} and off below {win.off.toFixed(2)}. Neuron 2 {stuck}.
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The 2-neuron CPG</h3>
          <LegScene walker={walker} height={140} />
          <LiveTrace live={walker} series={series} range={[0, 1]} height={100} />
          <Controls walker={walker} />
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>Inside the walker</h3>
          <WalkerCircuit params={params} walker={walker} />
        </div>
        <div>
          <h3 className="xp-panel-title">Neuron 2's switch</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Neuron 2's resting states against its input from neuron 1, with the range neuron 1 can reach" /></div>
          <p className="xp-panel-caption">
            Where neuron 2 (swing) would rest for each fixed input from neuron 1 (solid stable, dashed unstable). Between the
            dashed vertical lines it has two resting states, off and on. The shaded band is the input neuron 1 can give, from
            0 (off) to fully on. The dot is neuron 2 now, with its recent path.
          </p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. the sensor as a stabilizer

export function SensorFigure() {
  const theme = useTheme();
  const [m, setM] = useState(0.6);
  const [cut, setCut] = useState(false);
  const base = useMemo(() => roster('mixed'), []);
  const pair = useMemo(() => [base, { ...base, sensorCut: true }], [base]);
  const curves = useCurves(pair);
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => ({ ...base, sensorCut: cut }), [base, cut]);
  const mod = useMemo<Modulation>(() => ({ kind: 'constant', m }), [m]);
  const walker = useLiveWalker(params, { box, speed: 25, modulation: mod });
  const cOn = theme.accent, cOff = theme.series[5] ?? theme.text2;
  const lines = useMemo(() => (curves.value ? [
    { values: curves.value[1], color: cOff, width: cut ? 3 : 1.5 },
    { values: curves.value[0], color: cOn, width: cut ? 1.5 : 3 },
  ] : []), [curves.value, cOn, cOff, cut]);
  return (
    <Figure wide caption={<>
      The 5-neuron MPG at M = <Scrub value={m} onChange={setM} min={0.5} max={1.5} step={0.01} digits={2} label="constant M" />,{' '}
      <label className="chip"><input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} /> with its leg-angle sensor cut</label>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The walker</h3>
          <LegScene walker={walker} label={cut ? 'MPG, sensor cut' : 'MPG'} height={150} />
          <Controls walker={walker} />
        </div>
        <div>
          <h3 className="xp-panel-title">Speed at constant M</h3>
          <SpeedCurves curves={lines} marker={m} pending={curves.pending || !curves.value} />
          <p className="xp-panel-caption"><Legend items={[{ label: 'with its sensor', color: cOn }, { label: 'sensor cut', color: cOff }]} /> Speeds below 0 (walking backwards) are drawn at 0.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. evolving with and without modulation

const GROUPS: { kind: NmKind; withMod: boolean }[] = (['cpg', 'rpg', 'mpg'] as NmKind[]).flatMap((kind) => [false, true].map((withMod) => ({ kind, withMod })));
const groupName = (g: { kind: NmKind; withMod: boolean }) => `${g.kind.toUpperCase()}, evolved ${g.withMod ? 'with' : 'without'} M`;
const inGroup = (g: { kind: NmKind; withMod: boolean }) => NM_WALKERS.filter((w) => w.kind === g.kind && w.withMod === g.withMod);
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length);

function placeDots(ws: NmWalker[], x: (v: number) => number, cy: number, r: number): { w: NmWalker; px: number; py: number }[] {
  const out: { w: NmWalker; px: number; py: number }[] = [];
  const offsets: [number, number][] = [];
  for (let dx = 0; dx <= 10; dx++) for (const dy of [0, 1, -1]) offsets.push([-dx * 1.8 * r, dy * 1.8 * r]);
  for (const w of [...ws].sort((a, b) => a.robustness - b.robustness)) {
    const bx = x(w.robustness);
    const [ox, oy] = offsets.find(([ox, oy]) => out.every((p) => Math.hypot(p.px - (bx + ox), p.py - (cy + oy)) >= 1.8 * r - 0.5)) ?? [0, 0];
    out.push({ w, px: bx + ox, py: cy + oy });
  }
  return out;
}

function drawStrip(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, sel: NmWalker, rowH: number, labelW: number) {
  const x = linear(0, 1, labelW, w - 14);
  const dots: { w: NmWalker; px: number; py: number }[] = [];
  GROUPS.forEach((g, i) => {
    const cy = 8 + rowH * (i + 0.5);
    if (i % 2 === 0) { ctx.fillStyle = theme.surface2; ctx.fillRect(0, 8 + rowH * i, w, rowH * 2); }
    ctx.fillStyle = theme.text2; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(g.kind.toUpperCase(), 6, cy); ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(g.withMod ? 'with M' : 'without M', 40, cy);
    const ds = placeDots(inGroup(g), x, cy, 4);
    for (const d of ds) {
      const on = d.w === sel;
      ctx.beginPath(); ctx.arc(d.px, d.py, on ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = on ? theme.accent : withAlpha(g.withMod ? theme.accent : theme.text2, 0.55); ctx.fill();
      if (on) { ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.stroke(); }
    }
    dots.push(...ds);
  });
  drawXAxis(ctx, x, h - 34, labelW, w - 14, [0, 0.25, 0.5, 0.75, 1], theme.axis, theme.muted, 'robustness to modulation');
  return dots;
}

export function EnsembleFigure() {
  const theme = useTheme();
  const [sel, setSel] = useState<NmWalker>(() => NM_WALKERS.find((w) => w.kind === 'cpg' && !w.withMod && w.seed === 9)!);
  const dotsRef = useRef<{ w: NmWalker; px: number; py: number }[]>([]);
  const rowH = 30, labelW = 104;
  const { boxRef, canvasRef } = useCanvas(8 + rowH * GROUPS.length + 38, (ctx, w, h) => {
    dotsRef.current = drawStrip(ctx, theme, w, h, sel, rowH, labelW);
  }, [sel, theme]);
  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    let best: NmWalker | null = null, bd = 14;
    for (const d of dotsRef.current) { const dd = Math.hypot(d.px - mx, d.py - my); if (dd < bd) { bd = dd; best = d.w; } }
    if (best) setSel(best);
  };
  // A way to pick without a pointer: step through the walkers in the order of the rows
  const ordered = useMemo(() => GROUPS.flatMap((g) => inGroup(g)), []);
  const stepSel = (d: number) => setSel(ordered[(ordered.indexOf(sel) + d + ordered.length) % ordered.length]);
  const walkers = useMemo(() => [sel.params], [sel]);
  const curves = useCurves(walkers);
  const box = useRef<HTMLDivElement>(null);
  const [A, setA] = useState(0.5);
  const mod = useMemo<Modulation>(() => ({ kind: 'sine', amplitude: A }), [A]);
  const walker = useLiveWalker(sel.params, { box, speed: 50, modulation: mod });
  const lines = useMemo(() => (curves.value ? [{ values: curves.value[0], color: theme.accent, width: 3 }] : []), [curves.value, theme]);
  const biases = sel.params.circuit.biases;
  return (
    <Figure wide caption={<>
      <div className="xp-roster">
        <table>
          <caption>3-neuron walkers evolved for 2200 time units, 12 runs per group (those that walk):</caption>
          <thead><tr><th>group</th><th>walkers</th><th>mean robustness</th><th>mean |bias|</th></tr></thead>
          <tbody>{GROUPS.map((g) => { const ws = inGroup(g); return (
            <tr key={groupName(g)} className={g.kind === sel.kind && g.withMod === sel.withMod ? 'on' : undefined}>
              <td>{groupName(g)}</td><td className="num">{ws.length} of 12</td><td className="num">{mean(ws.map((w) => w.robustness)).toFixed(2)}</td>
              <td className="num">{mean(ws.flatMap((w) => w.params.circuit.biases.map(Math.abs))).toFixed(1)}</td>
            </tr>); })}</tbody>
        </table>
      </div>
    </>}>
      <div ref={box}>
        <h3 className="xp-panel-title">Robustness of every evolved walker</h3>
        <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Robustness of each evolved walker, by group; tap a dot to pick a walker" onClick={pick} style={{ cursor: 'pointer' }} /></div>
        <p className="xp-panel-caption"><span>Each dot is one walker: the fraction of 50 day-long modulations (amplitudes from 0.01 to 0.5) under which it still covers 90% of its unmodulated distance. Tap a dot to pick a walker, or step through them.</span>
          <span><button className="btn small" onClick={() => stepSel(-1)} aria-label="previous walker">◀ previous</button>{' '}<button className="btn small" onClick={() => stepSel(1)} aria-label="next walker">next ▶</button></span></p>
        <div className="xp-fig-grid" style={{ marginTop: 8 }}>
          <div>
            <h3 className="xp-panel-title">The chosen walker</h3>
            <LegScene walker={walker} label={`${sel.kind.toUpperCase()} (run ${sel.seed})`} height={130} />
            <Controls walker={walker} />
            <p className="xp-panel-caption"><span>Through days of modulation with amplitude A = <Scrub value={A} onChange={setA} min={0} max={0.5} step={0.05} label="amplitude A" />.</span><span>Speed {sel.speed.toFixed(2)} unmodulated, robustness {sel.robustness.toFixed(2)}, biases {biases.map((b) => b.toFixed(1)).join(', ')}.</span></p>
          </div>
          <div>
            <h3 className="xp-panel-title">Its speed at constant M</h3>
            <SpeedCurves curves={lines} pending={curves.pending || !curves.value} height={200} />
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 8. sandbox

const SANDBOX: { key: string; label: string; params: () => WalkerParams }[] = [
  ...WALKER_IDS.map((id) => ({ key: id, label: WALKERS[id].short, params: () => roster(id) })),
  ...[['cpg', false, 9, 'brittle'], ['cpg', true, 12, 'robust'], ['rpg', true, 1, 'robust'], ['mpg', true, 1, 'robust']].map(([kind, withMod, seed, note]) => {
    const w = NM_WALKERS.find((x) => x.kind === kind && x.withMod === withMod && x.seed === seed)!;
    return { key: `${kind}${withMod ? 'm' : ''}${seed}`, label: `3-neuron ${String(kind).toUpperCase()}, evolved ${withMod ? 'with' : 'without'} M (${note})`, params: () => w.params };
  }),
];

export function SandboxFigure() {
  const theme = useTheme();
  const [key, setKey] = useState('beer');
  const [kind, setKind] = useState<'sine' | 'constant'>('sine');
  const [A, setA] = useState(0.3);
  const [m, setM] = useState(0.8);
  const [cut, setCut] = useState(false);
  const entry = SANDBOX.find((s) => s.key === key)!;
  const base = useMemo(() => entry.params(), [entry]);
  const hasSensor = base.controller === 'sensor' || base.controller === 'one';
  const params = useMemo(() => ({ ...base, sensorCut: hasSensor && cut }), [base, cut, hasSensor]);
  const mod = useMemo<Modulation>(() => (kind === 'sine' ? { kind, amplitude: A } : { kind, m }), [kind, A, m]);
  const box = useRef<HTMLDivElement>(null);
  const walker = useLiveWalker(params, { box, speed: 40, modulation: mod });
  return (
    <Figure wide caption={<div className="xp-controls" style={{ flexWrap: 'wrap', gap: 8 }}>
      <select value={key} onChange={(e) => setKey(e.target.value)} aria-label="walker">{SANDBOX.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select>
      <label className="chip"><input type="radio" name="nm-sandbox-modulation" checked={kind === 'sine'} onChange={() => setKind('sine')} /> a day of modulation, A = <Scrub value={A} onChange={setA} min={0} max={0.9} step={0.05} label="amplitude A" /></label>
      <label className="chip"><input type="radio" name="nm-sandbox-modulation" checked={kind === 'constant'} onChange={() => setKind('constant')} /> constant M = <Scrub value={m} onChange={setM} min={0.3} max={2} step={0.01} digits={2} label="constant M" /></label>
      {hasSensor && <label className="chip"><input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} /> cut the sensor</label>}
    </div>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The walker</h3>
          <LegScene walker={walker} height={140} />
          <Controls walker={walker} />
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>Through the day</h3>
          <DayPlot key={key + JSON.stringify(mod) + cut} runs={[{ label: entry.label, color: theme.accent, walker }]} mod={mod} height={190} />
        </div>
        <div>
          <h3 className="xp-panel-title">Inside the walker</h3>
          <WalkerCircuit key={key} params={params} walker={walker} />
          <p className="xp-panel-caption">As the walker runs, M scales every neuron's state before its bias is added, making its output more sensitive (M above 1) or less (M below 1), and it scales the sensor signal. The weights and biases drawn don't change.</p>
        </div>
      </div>
    </Figure>
  );
}
