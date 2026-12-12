// Figures of the ultrastability explorable (Izquierdo, Aguilera & Beer 2013).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RandomState } from '../../../sim/core/random';
import type { PortraitPoint, Portraits } from '../../../sim/agents/ultrastable/explore';
import { ADAPT_RADIUS, cornerDistance, cycleSequence, defaultTrial, UltrastableNet, type UltrastableCircuit } from '../../../sim/agents/ultrastable/model';
import type { UltrastableRecording, UltrastableState } from '../../../sim/agents/ultrastable';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { useLiveMachine, type Machine } from '../ashby/useLiveMachine';
import { dot, PAD, polyline } from '../ctrnn/draw';
import { Figure, Scrub } from '../widgets';
import { drawSquare, drawTimeline, proxyColor, squareHeight, type TimeTrace } from './ultraDraw';

const ENVS = [0, 1, 2, 3];
const fmtTick = (v: number) => (Math.abs(v) < 1e-9 ? '0' : String(Number(v.toPrecision(3))));
const fmt = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));

/** The circuit's portraits, computed once in a worker; null until they arrive or while they belong to another circuit. */
function usePortraits(circuit: UltrastableCircuit): Portraits | null {
  const job = useJob('ultra.portraits', useMemo(() => ({ circuit }), [circuit]));
  return job.value && (job.args as { circuit: UltrastableCircuit } | undefined)?.circuit === circuit ? job.value : null;
}
const eqAt = (p: Portraits | null, E: number): PortraitPoint[] | null => (p ? p.eq[Math.max(0, Math.min(p.eq.length - 1, Math.round(E / p.step)))] : null);

/** Where a click on the square lands, in outputs kept just inside (0, 1). */
function squareClick(e: React.MouseEvent<HTMLCanvasElement>, sc: { x: { invert: (v: number) => number }; y: { invert: (v: number) => number } } | null): [number, number] | null {
  if (!sc) return null;
  const r = e.currentTarget.getBoundingClientRect(), clampO = (v: number) => Math.max(0.005, Math.min(0.995, v));
  const u = sc.x.invert(e.clientX - r.left), v = sc.y.invert(e.clientY - r.top);
  if (u < -0.05 || u > 1.05 || v < -0.05 || v > 1.05) return null;
  return [clampO(u), clampO(v)];
}

// ------------------------------------------------------------------ 1. the task, with no network

class TaskMachine implements Machine {
  t = 0;
  o: [number, number] = [0.12, 0.15];
  env = 0;
  E = 0;
  readonly tauE: number;
  constructor(tauE: number) { this.tauE = tauE; }
  get adapted() { return cornerDistance(this.o, this.env, 2) < ADAPT_RADIUS; }
  step(dt: number) { this.E += (dt / this.tauE) * ((this.adapted ? 0 : 1) - this.E); this.t += dt; }
}

export function TaskFigure({ tauE, onSeen }: { tauE: number; onSeen?: (k: 'rose' | 'fell' | 'moved') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveMachine({
    make: () => new TaskMachine(tauE), box, speed: 20, dt: 0.1, window: 240,
    view: (m) => ({ o: [...m.o] as [number, number], env: m.env, E: m.E, adapted: m.adapted }),
    channels: (m) => [m.E, m.env, m.adapted ? 1 : 0],
  });
  const v = live.view, red = proxyColor(theme);
  const rose = useRef(false);
  useEffect(() => {
    if (v.E > 0.9) { rose.current = true; onSeen?.('rose'); }
    if (rose.current && v.adapted && v.E < 0.1) onSeen?.('fell');
  }, [v.E, v.adapted, onSeen]);
  const scale = useRef<ReturnType<typeof drawSquare> | null>(null);
  const { boxRef: sqBox, canvasRef: sqCanvas } = useCanvas((w) => squareHeight(w, 320), (ctx, w, h) => {
    scale.current = drawSquare(ctx, theme, w, h, { env: v.env, point: v.o, colors: [neuronColor(theme, 1), neuronColor(theme, 2)] });
  }, [v.o[0], v.o[1], v.env, theme]);
  const { boxRef: tBox, canvasRef: tCanvas } = useCanvas(200, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hs = live.hist;
    drawTimeline(ctx, theme, w, h, [t1 - live.window, t1], hs.t, [{ values: hs.s[0], color: red, width: 2.4, label: 'E' }], hs.s[1], hs.s[2]);
  }, [live.time, live.hist, theme, red]);
  const place = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const p = squareClick(e, scale.current); if (!p) return;
    live.act((m) => { m.o = p; }); onSeen?.('moved'); live.setPlaying(true);
  };
  return (
    <Figure wide caption={<>
      <span role="group" aria-label="Environment" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        Environment: {ENVS.map((e) => <button key={e} className="btn small" aria-pressed={v.env === e} onClick={() => { live.act((m) => { m.env = e; }); live.setPlaying(true); }}>{e + 1}</button>)}
      </span>{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        In environment {v.env + 1} the outputs ({fmt(v.o[0])}, {fmt(v.o[1])}) are <b>{v.adapted ? 'adapted' : 'not adapted'}</b>; E = <b className="num" style={{ color: red }}>{fmt(v.E)}</b>.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The output square</h3>
          <div ref={sqBox} className="canvas-box"><canvas ref={sqCanvas} role="img" style={{ cursor: 'crosshair' }} onClick={place}
            aria-label={`The square of the two neurons' outputs with the four regions; the outputs are at (${fmt(v.o[0])}, ${fmt(v.o[1])}), environment ${v.env + 1} outlined`} /></div>
          <p className="xp-panel-caption"><span>Click to set the two outputs. Each numbered region lies within 0.49 of a corner; the outlined one belongs to the environment in force.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">The proxy E against time</h3>
          <div ref={tBox} className="canvas-box"><canvas ref={tCanvas} role="img" aria-label={`The proxy E against time, now ${fmt(v.E)}`} /></div>
          <p className="xp-panel-caption"><span>Shaded while the outputs are adapted. A dashed line marks each change of environment, with its number below.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the network, running

/** Unbroken time adapted that counts as having re-adapted. */
const READAPTED = 30;

interface Change { t: number; from: number; to: number; readapted: number | null }

/** The network and proxy coupled to an environment the reader (or a timer) changes. */
class LiveNet implements Machine {
  t = 0;
  readonly net: UltrastableNet;
  /** Time the outputs have been adapted without a break. */
  adaptedFor = 0;
  last: Change;
  auto = false;
  private readonly rng: RandomState;
  constructor(c: UltrastableCircuit, opts: { env?: number; seed?: number; clampE?: number } = {}) {
    this.net = new UltrastableNet(c);
    this.net.reset(opts.env ?? 0);
    if (opts.clampE !== undefined) { this.net.clamp = true; this.net.setStates(this.net.y, opts.clampE); }
    this.rng = new RandomState(opts.seed ?? 1);
    this.last = { t: 0, from: -1, to: this.net.env, readapted: null };
  }
  setEnv(env: number) {
    if (env === this.net.env) return;
    this.last = { t: this.t, from: this.net.env, to: env, readapted: null };
    this.net.setEnvironment(env);
    this.adaptedFor = 0;
  }
  step(dt: number) {
    this.net.step(dt);
    this.t += dt;
    this.adaptedFor = this.net.adapted ? this.adaptedFor + dt : 0;
    // Re-adapted: adapted for 30 time units without a break (a cycle passing through a region with no resting
    // state stays at most about 14); the time counts to the start of that stretch
    if (this.last.readapted === null && this.adaptedFor >= READAPTED) this.last = { ...this.last, readapted: this.t - this.adaptedFor - this.last.t };
    if (this.auto && this.adaptedFor >= 40) {
      const others = ENVS.filter((e) => e !== this.net.env);
      this.setEnv(others[this.rng.uniformRandomInteger(0, others.length - 1)]);
    }
  }
}

/** A circuit for the live figures, how fast to run it (time units per second) and the environment to start in. */
export interface CircuitChoice { id: string; label: string; circuit: UltrastableCircuit; speed: number; start?: number }

export type LiveEvent = `adapt-${number}` | `move-${number}-${number}` | `stuck-${number}`;

/**
 * The coupled system live: the output square with the portrait at the present E, and traces against time. The
 * reader changes the environment; with `auto` it changes by itself 40 time units after each re-adaptation.
 */
export function LiveFigure({ choices, auto: autoStart = false, basinsOption = false, onSeen, startEnv = 0 }: {
  choices: CircuitChoice[]; auto?: boolean; basinsOption?: boolean; onSeen?: (k: LiveEvent) => void; startEnv?: number;
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState(0);
  const choice = choices[pick], c = choice.circuit, n = c.circuit.size;
  const [auto, setAuto] = useState(autoStart);
  const [basins, setBasins] = useState(false);
  const portraits = usePortraits(c);
  const win = choice.speed * 24;
  const live = useLiveMachine({
    make: () => { const m = new LiveNet(c, { env: choice.start ?? startEnv }); m.auto = autoStart; return m; }, box, speed: choice.speed, dt: 0.1, window: win,
    view: (m) => ({ o: Array.from(m.net.o), E: m.net.E, env: m.net.env, adapted: m.net.adapted, last: m.last, since: m.t - m.last.t, adaptedFor: m.adaptedFor }),
    channels: (m) => [...Array.from(m.net.o), m.net.E, m.net.env, m.net.adapted ? 1 : 0],
  });
  const v = live.view, red = proxyColor(theme), colors = [1, 2, 3].map((i) => neuronColor(theme, i));
  // Report what the reader has seen
  useEffect(() => {
    const l = v.last;
    if (l.readapted !== null) { onSeen?.(`adapt-${l.to + 1}`); if (l.from >= 0) onSeen?.(`move-${l.from + 1}-${l.to + 1}`); }
    else if (v.since > 250) onSeen?.(`stuck-${l.to + 1}`);
  }, [v.last, v.since, onSeen]);
  const setEnv = (e: number) => { live.act((m) => m.setEnv(e)); live.setPlaying(true); };
  const toggleAuto = (on: boolean) => { setAuto(on); live.act((m) => { m.auto = on; }); };
  const choose = (k: number) => {
    setPick(k); const m = new LiveNet(choices[k].circuit, { env: choices[k].start ?? startEnv }); m.auto = auto; live.reset(m); live.setPlaying(true);
  };
  const scale = useRef<ReturnType<typeof drawSquare> | null>(null);
  const { boxRef: sqBox, canvasRef: sqCanvas } = useCanvas((w) => squareHeight(w), (ctx, w, h) => {
    const hs = live.hist, k0 = Math.max(0, hs.t.length - Math.round(hs.t.length / 2));
    const trail: [number, number][] = [];
    for (let k = k0; k < hs.t.length; k++) trail.push([hs.s[0][k], hs.s[1][k]]);
    scale.current = drawSquare(ctx, theme, w, h, {
      circuit: c, E: v.E, others: v.o.slice(2), eq: eqAt(portraits, v.E), basins: basins ? portraits?.basins : null,
      env: v.env, trail, point: [v.o[0], v.o[1]], colors: [colors[0], colors[1]],
    });
  }, [live.time, live.hist, v.E, v.env, c, portraits, basins, theme]);
  const { boxRef: tBox, canvasRef: tCanvas } = useCanvas(220, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hs = live.hist;
    const traces: TimeTrace[] = Array.from({ length: n }, (_, i) => ({ values: hs.s[i], color: colors[i], label: `neuron ${i + 1}` }));
    traces.push({ values: hs.s[n], color: red, width: 2.4, label: 'E' });
    drawTimeline(ctx, theme, w, h, [t1 - live.window, t1], hs.t, traces, hs.s[n + 1], hs.s[n + 2]);
  }, [live.time, live.hist, theme, n]);
  const place = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const p = squareClick(e, scale.current); if (!p) return;
    live.act((m) => { const o = Array.from(m.net.o); o[0] = p[0]; o[1] = p[1]; m.net.setOutputs(o); m.setEnv(m.net.env); });
    live.setPlaying(true);
  };
  const l = v.last;
  const status = v.adapted && l.readapted !== null
    ? <>adapted{l.from >= 0 ? <>, {Math.round(l.readapted)} time units after the change</> : null}</>
    : v.adapted ? <>adapted for now</> : <>not re-adapted, {Math.round(v.since)} time units after the change</>;
  return (
    <Figure wide caption={<>
      {choices.length > 1 && (
        <label style={{ marginRight: 8 }}>Circuit:{' '}
          <select value={pick} onChange={(e) => choose(Number(e.target.value))}>{choices.map((ch, k) => <option key={ch.id} value={k}>{ch.label}</option>)}</select>
        </label>
      )}
      <span role="group" aria-label="Environment" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        Environment: {ENVS.map((e) => <button key={e} className="btn small" aria-pressed={v.env === e} onClick={() => setEnv(e)}>{e + 1}</button>)}
      </span>{' '}
      <label><input type="checkbox" checked={auto} onChange={(e) => toggleAuto(e.target.checked)} /> change it by itself after each re-adaptation</label>{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Environment {v.env + 1}: <b>{status}</b>. E = <b className="num" style={{ color: red }}>{fmt(v.E)}</b>.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The output square at the present E</h3>
          <div ref={sqBox} className="canvas-box"><canvas ref={sqCanvas} role="img" style={{ cursor: 'crosshair' }} onClick={place}
            aria-label={`Outputs of neurons 1 and 2 at (${fmt(v.o[0])}, ${fmt(v.o[1])}) with the nullclines for E = ${fmt(v.E)}; environment ${v.env + 1} outlined`} /></div>
          <p className="xp-panel-caption"><span>
            Nullclines of neuron 1 (blue) and neuron 2 (orange){n > 2 ? <> with neuron 3 held at its present output. The dots are the
            equilibria of all three neurons together, projected onto the square: resting states filled, unstable ones open</> : <>; resting
            states filled, unstable ones open</>}. Click to put the network somewhere else.
            {basinsOption && n === 2 && <> <label><input type="checkbox" checked={basins} onChange={(e) => setBasins(e.target.checked)} /> shade the basins of the resting portrait (E = 0), by the environment each resting state serves</label></>}
          </span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Outputs and E against time</h3>
          <div ref={tBox} className="canvas-box"><canvas ref={tCanvas} role="img" aria-label={`Outputs and the proxy E over the last ${Math.round(live.window)} time units`} /></div>
          <p className="xp-panel-caption"><span>
            {Array.from({ length: n }, (_, i) => <span key={i}><b style={{ color: colors[i] }}>neuron {i + 1}</b>, </span>)}
            and <b style={{ color: red }}>E</b>. Shaded while adapted; dashed lines mark changes of environment.
          </span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. the two portraits, with E held

export function PortraitFigure({ circuit, speed, onSeen }: { circuit: UltrastableCircuit; speed: number; onSeen?: (k: string) => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [E, setE] = useState(0);
  const portraits = usePortraits(circuit);
  const live = useLiveMachine({
    make: () => { const m = new LiveNet(circuit, { clampE: 0 }); m.net.setOutputs([0.3, 0.2]); return m; }, box, speed, dt: 0.1, window: speed * 14,
    view: (m) => ({ o: Array.from(m.net.o) }),
    channels: (m) => [m.net.o[0], m.net.o[1]],
  });
  const o = live.view.o, colors = [neuronColor(theme, 1), neuronColor(theme, 2)];
  const eq = eqAt(portraits, E);
  // Resting states visited with E held at 0, and corners passed with E held at 1
  const seen = useRef({ rest: new Set<number>(), corners: new Set<number>(), Eset: 0 });
  useEffect(() => {
    const s = seen.current;
    if (E !== s.Eset) { s.Eset = E; s.corners.clear(); }
    const near = eq?.find((p) => p.stable && Math.hypot(p.o[0] - o[0], p.o[1] - o[1]) < 0.03);
    if (E === 0 && near && near.region >= 0) { s.rest.add(near.region); if (s.rest.size >= 3) onSeen?.('rest3'); }
    if (E >= 0.99) { for (let e = 0; e < 4; e++) if (cornerDistance(o, e, 2) < ADAPT_RADIUS) s.corners.add(e); if (s.corners.size === 4) onSeen?.('cycle'); }
  }, [o, E, eq, onSeen]);
  const scale = useRef<ReturnType<typeof drawSquare> | null>(null);
  const { boxRef: sqBox, canvasRef: sqCanvas } = useCanvas((w) => squareHeight(w, 380), (ctx, w, h) => {
    const hs = live.hist, trail: [number, number][] = hs.t.map((_, k) => [hs.s[0][k], hs.s[1][k]]);
    scale.current = drawSquare(ctx, theme, w, h, { circuit, E, eq, trail, point: [o[0], o[1]], colors: [colors[0], colors[1]], env: null });
  }, [live.time, live.hist, E, eq, circuit, theme]);
  const changeE = (x: number) => { setE(x); live.act((m) => m.net.setStates(m.net.y, x)); live.setPlaying(true); };
  const place = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const p = squareClick(e, scale.current); if (!p) return;
    live.act((m) => m.net.setOutputs(p)); live.setPlaying(true);
  };
  const nStable = eq?.filter((p) => p.stable).length ?? 0;
  return (
    <Figure caption={<>
      The proxy is held at E = <Scrub value={E} onChange={changeE} min={0} max={1} step={0.02} digits={2} color={proxyColor(theme)} label="the proxy E, held" />.{' '}
      Click the square to put the network there.{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {eq ? <>At this E the network has <b>{eq.length}</b> equilibri{eq.length === 1 ? 'um' : 'a'}, <b>{nStable}</b> of {eq.length === 1 ? 'it' : 'them'} stable.</> : 'Finding the equilibria…'}
      </span>
    </>}>
      <div ref={box}>
        <div ref={sqBox} className="canvas-box" style={{ maxWidth: 420, margin: '0 auto' }}><canvas ref={sqCanvas} role="img" style={{ cursor: 'crosshair' }} onClick={place}
          aria-label={`Phase portrait of the two-neuron circuit with E held at ${fmt(E)}: ${eq?.length ?? 0} equilibria, ${nStable} stable; the network is at (${fmt(o[0])}, ${fmt(o[1])})`} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. the straight line through input space (Figure 5)

export function InputPlaneFigure({ circuit, onSeen }: { circuit: UltrastableCircuit; onSeen?: (k: 'swept') => void }) {
  const theme = useTheme();
  const [E, setE] = useState(0);
  const portraits = usePortraits(circuit);
  const job = useJob('ultra.inputPlane', useMemo(() => ({ circuit }), [circuit]));
  const plane = job.value;
  const ends = useRef({ low: true, high: false });
  const changeE = (x: number) => {
    setE(x);
    if (x <= 0.02) ends.current.low = true;
    if (x >= 0.98 && ends.current.low) { ends.current.high = true; onSeen?.('swept'); }
  };
  const pw = circuit.proxyWeights, path: [number, number] = [pw[0] * E, pw[1] * E];
  const fold = theme.text, hopf = theme.text2, accent = theme.accent;
  const { boxRef: pBox, canvasRef: pCanvas } = useCanvas((w) => squareHeight(w), (ctx, w, h) => {
    if (!plane) { ctx.fillStyle = theme.muted; ctx.font = '13px system-ui, sans-serif'; ctx.fillText('Tracing the bifurcation curves…', PAD.l, h / 2); return; }
    const { l1, l2 } = plane.box;
    const x = linear(l1[0], l1[1], PAD.l, w - PAD.r), y = linear(l2[0], l2[1], h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.strokeRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const v of niceTicks(l1[0], l1[1], 5)) ctx.fillText(fmtTick(v), x(v), h - PAD.b + 4);
    ctx.fillText('input to neuron 1', (PAD.l + w - PAD.r) / 2, h - PAD.b + 18);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of niceTicks(l2[0], l2[1], 4)) ctx.fillText(fmtTick(v), PAD.l - 5, y(v));
    ctx.save(); ctx.translate(12, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('input to neuron 2', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    for (const cv of plane.curves) {
      ctx.strokeStyle = cv.kind === 'fold' ? fold : hopf; ctx.lineWidth = cv.kind === 'fold' ? 1.8 : 1.8; ctx.setLineDash(cv.kind === 'fold' ? [] : [5, 3]);
      polyline(ctx, cv.points.map(([a, b]): [number, number] => [x(a), y(b)])); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const p of plane.paths) { ctx.strokeStyle = withAlpha(accent, 0.8); ctx.lineWidth = 3; polyline(ctx, p.points.map(([a, b]): [number, number] => [x(a), y(b)])); ctx.stroke(); }
    ctx.restore();
    dot(ctx, x(path[0]), y(path[1]), 6.5, accent, theme.surface);
    // E = 0, ringed (drawn last so the moving point never hides it)
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x(0), y(0), 9, 0, 2 * Math.PI); ctx.stroke();
  }, [plane, E, theme]);
  const eq = eqAt(portraits, E);
  const { boxRef: sqBox, canvasRef: sqCanvas } = useCanvas((w) => squareHeight(w), (ctx, w, h) => {
    drawSquare(ctx, theme, w, h, { circuit, E, eq, colors: [neuronColor(theme, 1), neuronColor(theme, 2)], env: null });
  }, [E, eq, circuit, theme]);
  const nStable = eq?.filter((p) => p.stable).length ?? 0;
  return (
    <Figure wide caption={<>
      The proxy is held at E = <Scrub value={E} onChange={changeE} min={0} max={1} step={0.02} digits={2} color={proxyColor(theme)} label="the proxy E, held" />,
      which adds {fmt(path[0])} to neuron 1's input and {fmt(path[1])} to neuron 2's.
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">{eq ? <>{eq.length} equilibri{eq.length === 1 ? 'um' : 'a'}, {nStable} stable.</> : null}</span>
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Input space</h3>
          <div ref={pBox} className="canvas-box"><canvas ref={pCanvas} role="img" aria-label={`The plane of the two neurons' inputs with saddle-node and Hopf curves; the proxy puts the circuit at (${fmt(path[0])}, ${fmt(path[1])})`} /></div>
          <p className="xp-panel-caption"><span>Saddle-node curves solid, Hopf curves dashed. The thick line is every place the proxy can put the circuit, from E = 0 (ringed) to E = 1.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">The portrait at this E</h3>
          <div ref={sqBox} className="canvas-box"><canvas ref={sqCanvas} role="img" aria-label={`Phase portrait at E = ${fmt(E)}: ${eq?.length ?? 0} equilibria, ${nStable} stable`} /></div>
          <p className="xp-panel-caption"><span>Nullclines of neuron 1 (blue) and neuron 2 (orange); resting states filled.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. the paper's test, run in a worker

export function ScoreFigure({ choices, onSeen }: { choices: CircuitChoice[]; onSeen?: (k: string) => void }) {
  const theme = useTheme();
  const [pick, setPick] = useState(0);
  const [length, setLength] = useState(200);
  const c = choices[pick].circuit;
  const state = useMemo<UltrastableState>(() => ({ ...structuredClone(c), sequence: cycleSequence(2), trial: { ...defaultTrial, envDuration: length } }), [c, length]);
  const job = useJob('agent.simulate', useMemo(() => ({ agent: 'ultrastable', state }), [state]));
  const rec = job.value as UltrastableRecording | undefined;
  const current = !!rec && (job.args as { state: UltrastableState } | undefined)?.state === state;
  const report = useCallback(() => { if (current) onSeen?.(`${choices[pick].id}-${length}`); }, [current, choices, pick, length, onSeen]);
  useEffect(report, [report]);
  const red = proxyColor(theme), colors = [neuronColor(theme, 1), neuronColor(theme, 2)];
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    if (!rec) return;
    const t = Array.from(rec.t), ch = rec.channels;
    const env = Array.from(ch.env, (e) => e - 1);
    drawTimeline(ctx, theme, w, h, [0, t[t.length - 1]], t, [
      { values: Array.from(ch.o1), color: colors[0], label: 'neuron 1' }, { values: Array.from(ch.o2), color: colors[1], label: 'neuron 2' },
      { values: Array.from(ch.E), color: red, width: 2.2, label: 'E' },
    ], env, Array.from(ch.adapted));
    if (!current) { ctx.fillStyle = withAlpha(theme.surface, 0.6); ctx.fillRect(0, 0, w, h); }
  }, [rec, current, theme]);
  const fitness = rec?.summary?.fitness ?? 0;
  return (
    <Figure wide caption={<>
      <label>Circuit:{' '}
        <select value={pick} onChange={(e) => setPick(Number(e.target.value))}>{choices.map((ch, k) => <option key={ch.id} value={k}>{ch.label}</option>)}</select>
      </label>{' '}
      <span role="group" aria-label="Length of each environment" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        Each environment lasts {[200, 1000].map((d) => <button key={d} className="btn small" aria-pressed={length === d} onClick={() => setLength(d)}>{d}</button>)} time units.
      </span>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {current ? <>Score on the paper's measure: <b className="num">{(fitness * 100).toFixed(0)}%</b>.</> : 'Running the test…'}
      </span>
    </>}>
      <h3 className="xp-panel-title">The paper's test: environments 1, 2, 3, 4 and 1 again</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Outputs and E through the test; score ${(fitness * 100).toFixed(0)} per cent`} /></div>
      <p className="xp-panel-caption"><span>
        <b style={{ color: colors[0] }}>Neuron 1</b>, <b style={{ color: colors[1] }}>neuron 2</b> and <b style={{ color: red }}>E</b>; shaded while adapted. The score
        weights being adapted late in each environment more than early, divides by the number of times the network became unadapted, and leaves out the first environment.
      </span></p>
    </Figure>
  );
}

