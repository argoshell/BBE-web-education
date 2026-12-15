// Figures for "Evolved locomotion": the one-legged walker of Beer & Gallagher (1992) and Chiel, Beer &
// Gallagher (1999), driven by hand, evolved in the browser, lesioned, and analyzed.

import { useEffect, useMemo, useRef, useState } from 'react';
import { defaultBody, type LegBodyParams } from '../../../sim/agents/legged/body';
import { defaultRun, evaluateWalker, type WalkerParams } from '../../../sim/agents/legged/walker';
import { RandomState } from '../../../sim/core/random';
import { equilibriumCurve, foldInputs } from '../../../sim/analysis/neuron1d';
import { sigmoid } from '../../../sim/core/ctrnn';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { dot, PAD, polyline } from '../ctrnn/draw';
import { LiveTrace, type TraceSeries } from '../views';
import { Figure, HoldButton } from '../widgets';
import { useLiveWalker, type LiveWalker, type ManualControls, type WalkerHistory } from './useLiveWalker';
import { changedBody, NORMAL_BODY, standardSpeeds, WALKER_IDS, WALKERS, type BodyChange, type WalkerId } from './walkers';
import { WalkerCircuit } from './circuit';
import { WalkerRoster } from './roster';

// ------------------------------------------------------------------ the scene

const VIEW_H = 36;

export function LegScene({ walker, body = defaultBody, height = 160, label }: { walker: LiveWalker; body?: LegBodyParams; height?: number; label?: string }) {
  const theme = useTheme();
  const { snapshot: sn, hist, time } = walker;
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    // Zoom out for longer legs so the whole walker stays in view
    const s = (h - 30) / (VIEW_H * Math.max(1, body.legLength / defaultBody.legLength)), viewW = w / s;
    const groundY = sn.jy + body.legLength;
    const sy0 = h - 26 - groundY * s;
    const X = (x: number) => w / 2 + (x - sn.cx) * s, Y = (y: number) => sy0 + y * s;
    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    // Ground with distance ticks
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, Math.round(Y(groundY)) + 0.5); ctx.lineTo(w, Math.round(Y(groundY)) + 0.5); ctx.stroke();
    ctx.fillStyle = theme.muted; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let gx = Math.ceil((sn.cx - viewW / 2) / 10) * 10; gx <= sn.cx + viewW / 2; gx += 10) {
      ctx.beginPath(); ctx.moveTo(X(gx) + 0.5, Y(groundY)); ctx.lineTo(X(gx) + 0.5, Y(groundY) + (gx % 50 === 0 ? 7 : 4)); ctx.stroke();
      if (gx % 50 === 0) ctx.fillText(String(gx), X(gx), Y(groundY) + 9);
    }
    // Footprints
    ctx.fillStyle = withAlpha(theme.text, 0.35);
    for (const px of hist.plants) { const x = X(px); if (x > -5 && x < w + 5) ctx.fillRect(x - 3, Y(groundY) - 2, 6, 3); }
    // The range the leg can swing through
    ctx.fillStyle = withAlpha(theme.muted, 0.13);
    ctx.beginPath(); ctx.moveTo(X(sn.jx), Y(sn.jy));
    for (let a = body.backwardAngleLimit; a <= body.forwardAngleLimit + 1e-9; a += (body.forwardAngleLimit - body.backwardAngleLimit) / 20)
      ctx.lineTo(X(sn.jx + body.legLength * Math.sin(a)), Y(sn.jy + body.legLength * Math.cos(a)));
    ctx.closePath(); ctx.fill();
    // Body
    const bw = 26, bTop = sn.jy - 11;
    ctx.fillStyle = theme.text2;
    ctx.beginPath(); ctx.roundRect(X(sn.cx - bw / 2), Y(bTop), bw * s, 9 * s, 4 * s); ctx.fill();
    ctx.beginPath(); ctx.arc(X(sn.cx + bw / 2), Y(bTop + 3), 3 * s, 0, Math.PI * 2); ctx.fill();
    // Leg; the foot lifts slightly in swing
    const footY = Y(sn.fy - (sn.down ? 0 : 1.6));
    ctx.strokeStyle = theme.text; ctx.lineWidth = Math.max(2, 0.9 * s); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(sn.jx), Y(sn.jy)); ctx.lineTo(X(sn.fx), footY); ctx.stroke();
    ctx.beginPath(); ctx.arc(X(sn.fx), footY, Math.max(4, 1.3 * s), 0, Math.PI * 2); ctx.lineWidth = 2.5;
    if (sn.down) { ctx.fillStyle = theme.text; ctx.fill(); } else { ctx.fillStyle = theme.surface2; ctx.fill(); ctx.strokeStyle = theme.text; ctx.stroke(); }
    // Readout
    ctx.textAlign = 'left'; ctx.textBaseline = 'top'; ctx.font = '12px system-ui, sans-serif'; ctx.fillStyle = theme.text2;
    ctx.fillText(`${label ? label + ' · ' : ''}distance ${sn.cx.toFixed(0)} · ${sn.down ? '● foot down (stance)' : '○ foot up (swing)'}`, 8, 8);
    if (time > 0) ctx.fillText(`average speed ${(sn.cx / time).toFixed(2)}`, 8, 26);
  }, [sn, hist, time, body, theme, label]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`Walker at distance ${sn.cx.toFixed(0)}, foot ${sn.down ? 'down' : 'up'}`} /></div>;
}

function WalkerControls({ walker, children }: { walker: LiveWalker; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => walker.setPlaying(!walker.playing)}>{walker.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={walker.reset}>Restart</button>
      {children}
      <span className="muted small num" style={{ marginLeft: 'auto' }}>t = {walker.time.toFixed(0)}</span>
    </div>
  );
}

function useFootSeries(n: number): TraceSeries<WalkerHistory>[] {
  const theme = useTheme();
  return useMemo(() => [
    { label: 'foot down', color: theme.text, get: (h) => h.foot, fill: true },
    ...Array.from({ length: Math.min(n, 5) }, (_, i): TraceSeries<WalkerHistory> => ({ label: `neuron ${i + 1}`, color: neuronColor(theme, i + 1), get: (h) => h.o[i] })),
  ], [theme, n]);
}

// ------------------------------------------------------------------ 3. one leg on its own

/** Beer's evolved five-neuron walker, live (the single leg the page zooms in on). */
export function SingleLeg() {
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => WALKERS.beer.params(), []);
  const walker = useLiveWalker(params, { box, speed: 25 });
  const series = useFootSeries(3);
  return (
    <div ref={box}>
      <LegScene walker={walker} height={150} />
      <LiveTrace live={walker} series={series} range={[0, 1]} height={110} />
      <p className="xp-panel-caption">The trace shows when the foot is down and the outputs of the three motor neurons (foot, push the leg back, swing it forward).</p>
      <WalkerControls walker={walker} />
    </div>
  );
}

// ------------------------------------------------------------------ 2. drive the leg yourself

export function ManualFigure({ onProgress }: { onProgress?: (distance: number, speed: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const controls = useRef<ManualControls>({ footDown: false, legBack: 0, legForward: 0 });
  const [footDown, setFootDown] = useState(false);
  const walker = useLiveWalker(null, { box, speed: 12, window: 40, manual: controls });
  const theme = useTheme();
  const series: TraceSeries<WalkerHistory>[] = useMemo(() => [
    { label: 'foot down', color: theme.text, get: (h) => h.foot, fill: true },
    { label: 'leg angle (scaled)', color: theme.text2, get: (h) => h.angle.map((a) => 0.5 + a / 1.2) },
  ], [theme]);
  const d = walker.snapshot.cx, v = walker.time > 0 ? d / walker.time : 0;
  // Report progress (for the goal in the prose) when the distance passes a whole unit
  const whole = Math.floor(d);
  useEffect(() => { onProgress?.(d, v); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [whole]);
  const toggleFoot = () => { const nv = !controls.current.footDown; controls.current.footDown = nv; setFootDown(nv); walker.setPlaying(true); };
  return (
    <Figure wide caption={<>You are the nervous system. <b>Foot</b> plants or lifts the foot. <b>Leg back</b> and <b>Leg forward</b> push the leg (hold them down; on a keyboard, Space or Enter). With the foot down, moving the leg back pushes the body forward. With the foot up, the body can't move, but the leg swings freely. The time runs slower here so you can keep up.</>}>
      <div ref={box}>
        <LegScene walker={walker} />
        <div className="xp-manual">
          <button className={`btn xp-big${footDown ? ' xp-held' : ''}`} aria-pressed={footDown} onClick={toggleFoot}>{footDown ? '● Foot down' : '○ Foot up'}</button>
          <HoldButton className="xp-big" onHold={(h) => { controls.current.legBack = h ? 1 : 0; if (h) walker.setPlaying(true); }}>◀ Leg back</HoldButton>
          <HoldButton className="xp-big" onHold={(h) => { controls.current.legForward = h ? 1 : 0; if (h) walker.setPlaying(true); }}>Leg forward ▶</HoldButton>
        </div>
        <LiveTrace live={walker} series={series} range={[0, 1]} height={90} />
        <WalkerControls walker={walker} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. evolution

/** The walker shown before any run (one object, so the live walker does not see new parameters every frame). */
const BEER_PARAMS = WALKERS.beer.params();

export function EvolveFigure() {
  const theme = useTheme();
  const [req, setReq] = useState<{ seed: number; gens: number; pop: number; size: number; controller: 'cpg' | 'one' } | null>(null);
  const job = useJob('walker.evolve', req);
  const data = job.value;
  const [pick, setPick] = useState<number | null>(null);
  const snaps = data?.snapshots ?? [];
  const k = pick === null ? snaps.length - 1 : Math.min(pick, snaps.length - 1);
  const snap = snaps[k];
  const box = useRef<HTMLDivElement>(null);
  const walker = useLiveWalker(snap?.params ?? BEER_PARAMS, { box, speed: 25 });
  const run = (controller: 'cpg' | 'one') => { setPick(null); setReq({ seed: Math.floor(Math.random() * 1e6) + 1, gens: controller === 'cpg' ? 120 : 30, pop: controller === 'cpg' ? 96 : 48, size: controller === 'cpg' ? 5 : 1, controller }); };
  const { boxRef, canvasRef } = useCanvas(190, (ctx, W, H) => {
    const gens = data ? data.best.length - 1 : 120;
    const x = linear(0, Math.max(1, gens), PAD.l, W - PAD.r), y = linear(0, 0.7, H - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.2, 0.4, 0.6], theme.grid, theme.muted, PAD.l, W - PAD.r);
    drawXAxis(ctx, x, H - PAD.b, PAD.l, W - PAD.r, niceTicks(0, gens, 6), theme.axis, theme.muted, 'generation');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + H - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('average speed', 0, 0); ctx.restore();
    if (!data) { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.fillText(job.pending ? 'evolving…' : 'press a button to evolve', PAD.l + 8, PAD.t + 18); return; }
    ctx.strokeStyle = withAlpha(theme.text2, 0.6); ctx.lineWidth = 1.5;
    polyline(ctx, data.avg.map((v, g): [number, number] => [x(g), y(Math.max(0, v))])); ctx.stroke();
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2.5;
    polyline(ctx, data.best.map((v, g): [number, number] => [x(g), y(v)])); ctx.stroke();
    for (const [i, sp] of data.snapshots.entries()) dot(ctx, x(sp.gen), y(sp.fitness), i === k ? 6 : 3.5, i === k ? theme.accent : theme.surface, theme.accent);
    ctx.strokeStyle = withAlpha(theme.text, 0.25); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(PAD.l, y(0.125)); ctx.lineTo(W - PAD.r, y(0.125)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('one push, then stuck (0.125)', PAD.l + 6, y(0.125) - 5);
  }, [data, k, job.pending, theme]);
  return (
    <Figure wide caption={<>
      <button className="btn small" onClick={() => run('cpg')}>Evolve a walker without a sensor</button>{' '}
      <button className="btn small" onClick={() => run('one')}>Evolve a walker with a leg-angle sensor</button>{' '}
      Blue: the best walker so far; gray: the population's average. Beer's genetic algorithm (TSearch) with a population of {req?.pop ?? 96}; each walker is scored by its average speed over 220 time units.{job.pending ? ' Evolving…' : ''}
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Evolution</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Fitness over generations" /></div>
          {data && (
            <div className="xp-panel-caption">
              <label className="xp-readout">Watch the best walker at generation <b>{snap?.gen ?? 0}</b> (speed {snap?.fitness.toFixed(2)}):{' '}
                <input type="range" min={0} max={snaps.length - 1} value={k} onChange={(e) => setPick(Number(e.target.value))} style={{ width: '100%', accentColor: theme.accent }} aria-label="generation" />
              </label>
            </div>
          )}
        </div>
        <div ref={box}>
          <h3 className="xp-panel-title">The best walker at that generation</h3>
          <LegScene walker={walker} height={150} />
          <WalkerControls walker={walker} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. three ways to walk

export function KindsFigure({ id, setId, cut, setCut }: { id: WalkerId; setId: (id: WalkerId) => void; cut: boolean; setCut: (c: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const w = WALKERS[id];
  const params = useMemo(() => ({ ...w.params(), sensorCut: cut }), [w, cut]);
  const walker = useLiveWalker(params, { box, speed: 25 });
  // Sized from the history actually held: it catches up with a newly chosen walker one render later
  const series = useFootSeries(Math.min(3, walker.hist.o.length));
  const table = useMemo(() => standardSpeeds(), []);
  return (
    <Figure wide caption={<>
      <WalkerRoster id={id} setId={setId} columns={[
        { label: 'speed', value: (k) => table[k].intact.toFixed(3) },
        { label: 'sensor cut', value: (k) => (WALKERS[k].sensor ? table[k].cut.toFixed(3) : '–') },
        { label: 'kind', value: (k) => <b>{WALKERS[k].kind}</b> },
      ]} caption="Average speed over a standard run. Pick a walker:" />
      <label className="chip"><input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} /> cut the leg-angle sensor</label>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The walker</h3>
          <LegScene walker={walker} label={w.label} />
          <LiveTrace live={walker} series={series} range={[0, 1]} height={100} />
          <WalkerControls walker={walker} />
        </div>
        <div>
          <h3 className="xp-panel-title">Inside the walker</h3>
          <WalkerCircuit key={id} params={params} walker={walker} />
          <p className="xp-panel-caption">Neurons fill with their output. Connections take the sending neuron's color (⊕ ● excitatory, ⊖ ▮ inhibitory, thicker = stronger). {params.circuit.size >= 3 ? 'Tap a neuron to pick out its connections. ' : ''}The bars show what the leg is being told to do.</p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. the rhythm lives in the loop

export function LoopFigure() {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1);
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => WALKERS.reflex1.params(), []);
  const walker = useLiveWalker(params, { box, speed: 12, window: 40 });
  const c = params.circuit, w = c.weights[0], theta = c.biases[0];
  const curve = useMemo(() => equilibriumCurve({ w, theta }, [-25, 25], 600), [w, theta]);
  const folds = useMemo(() => foldInputs({ w, theta })!, [w, theta]);
  const Ir: [number, number] = [-11, 7];
  const { boxRef, canvasRef } = useCanvas(250, (ctx, W, H) => {
    const x = linear(Ir[0], Ir[1], PAD.l, W - PAD.r), y = linear(0, 1, H - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [0, 0.5, 1], theme.grid, theme.muted, PAD.l, W - PAD.r);
    drawXAxis(ctx, x, H - PAD.b, PAD.l, W - PAD.r, niceTicks(Ir[0], Ir[1], 6), theme.axis, theme.muted, 'input from the leg-angle sensor (5 = leg fully forward)');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + H - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('neuron output', 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b); ctx.clip();
    ctx.fillStyle = withAlpha(theme.accent, 0.08); ctx.fillRect(x(folds[0]), PAD.t, x(folds[1]) - x(folds[0]), H - PAD.t - PAD.b);
    ctx.strokeStyle = theme.axis; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(PAD.l, y(0.5)); ctx.lineTo(W - PAD.r, y(0.5)); ctx.stroke(); ctx.setLineDash([]);
    // Resting states for each fixed input: stable solid, unstable dashed
    let k = 0;
    while (k < curve.length - 1) {
      const st = curve[k].stable; let j = k;
      while (j < curve.length - 1 && curve[j + 1].stable === st) j++;
      ctx.strokeStyle = st ? c1 : theme.muted; ctx.lineWidth = st ? 2.5 : 1.5; ctx.setLineDash(st ? [] : [5, 4]);
      polyline(ctx, curve.slice(k, j + 2).map((q): [number, number] => [x(q.I), y(sigmoid(q.y + theta))])); ctx.stroke();
      k = j + 1;
    }
    ctx.setLineDash([]);
    // Trail and the neuron now
    const h = walker.hist, t0 = walker.time - 30;
    for (let i = 1; i < h.t.length; i++) {
      if (h.t[i] < t0) continue;
      ctx.strokeStyle = withAlpha(theme.text, 0.1 + 0.6 * ((h.t[i] - t0) / 30)); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x(h.I[0][i - 1]), y(h.o[0][i - 1])); ctx.lineTo(x(h.I[0][i]), y(h.o[0][i])); ctx.stroke();
    }
    ctx.restore();
    dot(ctx, x(walker.inputs[0] ?? 0), y(walker.outputs[0] ?? 0), 6, theme.text, theme.surface);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('foot down', W - PAD.r - 58, y(0.5) - 6); ctx.fillText('foot up', W - PAD.r - 48, y(0.5) + 14);
  }, [curve, folds, walker.hist, walker.time, walker.inputs, walker.outputs, theme, c1]);
  return (
    <Figure wide caption={<>The 1-neuron RPG. Its single neuron excites itself with weight {w.toFixed(0)} and gets the leg angle as input: output above 0.5 puts the foot down and pushes. <i>Resting states</i> shows, for every fixed input, where the neuron would come to rest (solid stable, dashed unstable; shaded: two resting states). The dot is the neuron now, with its recent path. <i>From neuron to leg</i> shows the whole motor command: the sensor feeds the neuron, and where its output sits on the strip decides what the leg does.</>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The walker</h3><LegScene walker={walker} height={150} /><WalkerControls walker={walker} />
          <h3 className="xp-panel-title" style={{ marginTop: 12 }}>From neuron to leg</h3><WalkerCircuit params={params} walker={walker} /></div>
        <div><h3 className="xp-panel-title">Resting states</h3><div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Neuron output against leg-angle input, with the live state" /></div></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. change the body

export function BodyFigure({ change, setChange, id, setId }: { change: BodyChange; setChange: (c: BodyChange) => void; id: WalkerId; setId: (id: WalkerId) => void }) {
  const body = useMemo(() => changedBody(change), [change]);
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => WALKERS[id].params(body), [id, body]);
  const walker = useLiveWalker(params, { box, speed: 25 });
  const normal = useMemo(() => standardSpeeds(), []);
  // Every walker in this body, with its sensor and with it cut (fast: no recording)
  const table = useMemo(() => Object.fromEntries(WALKER_IDS.map((k) => {
    const p = WALKERS[k].params(body), run = (q: WalkerParams) => evaluateWalker(q, defaultRun, new RandomState(1));
    return [k, { intact: run(p), cut: run({ ...p, sensorCut: true }) }];
  })) as Record<WalkerId, { intact: number; cut: number }>, [body]);
  const set = (k: keyof BodyChange) => (v: number) => setChange({ ...change, [k]: v });
  const slider = (label: string, k: keyof BodyChange, min: number, max: number, step: number, fmt: (v: number) => string) => (
    <label className="xp-slider-row"><span>{label}</span><input type="range" min={min} max={max} step={step} value={change[k]} onChange={(e) => set(k)(Number(e.target.value))} /><b className="num">{fmt(change[k])}</b></label>
  );
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <Figure wide caption={<>
      {slider('muscle strength', 'force', 0.3, 2, 0.05, pct)}
      {slider('swing strength', 'torque', 0.2, 2, 0.05, pct)}
      {slider('leg swing range', 'range', 0.35, 0.7, 0.01, (v) => `±${Math.round((v * 180) / Math.PI)}°`)}
      {slider('leg length', 'legs', 0.5, 3, 0.05, pct)}
      <span>
        <button className="btn small" onClick={() => setChange(NORMAL_BODY)}>Normal body</button>{' '}
        <button className="btn small" onClick={() => setChange({ ...NORMAL_BODY, force: 0.5, legs: 2 })}>Long legs, weak muscles</button>
      </span>
    </>}>
      <div ref={box}>
        <h3 className="xp-panel-title">The walker</h3>
        <LegScene walker={walker} body={body} height={150} label={WALKERS[id].short} />
        <WalkerControls walker={walker} />
        <div className="xp-panel-caption">
          <WalkerRoster id={id} setId={setId} caption="Every walker in this body (speed over a standard run). Pick one to watch:" columns={[
            { label: 'speed', value: (k) => table[k].intact.toFixed(2) },
            { label: 'of normal', value: (k) => <b>{pct(table[k].intact / normal[k].intact)}</b> },
            { label: 'sensor cut', value: (k) => (WALKERS[k].sensor ? table[k].cut.toFixed(2) : '–') },
          ]} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. brain, body, environment

export function CoupledDiagram() {
  const theme = useTheme();
  const box = (x: number, label: string, sub: string) => (
    <g>
      <rect x={x} y={30} width={150} height={64} rx={10} fill={theme.surface} stroke={theme.text2} strokeWidth={1.5} />
      <text x={x + 75} y={57} textAnchor="middle" fontSize={15} fontWeight={600} fill={theme.text}>{label}</text>
      <text x={x + 75} y={77} textAnchor="middle" fontSize={11.5} fill={theme.text2}>{sub}</text>
    </g>
  );
  const arrow = (x1: number, x2: number, y: number, label: string) => (
    <g>
      <line x1={x1} y1={y} x2={x2} y2={y} stroke={theme.text2} strokeWidth={1.5} markerEnd="url(#xp-arr)" />
      <text x={(x1 + x2) / 2} y={y - 6} textAnchor="middle" fontSize={11} fill={theme.muted}>{label}</text>
    </g>
  );
  return (
    <Figure caption="After Chiel & Beer (1997) and Beer (1995): the nervous system, the body and the environment are coupled dynamical systems; behavior is a property of the whole loop.">
      <svg viewBox="0 0 560 130" width="100%" style={{ maxWidth: 560, display: 'block', margin: '0 auto' }} role="img" aria-label="Nervous system, body and environment connected in a loop">
        <defs><marker id="xp-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill={theme.text2} /></marker></defs>
        {box(10, 'Nervous system', 'neurons, CTRNN')}
        {box(205, 'Body', 'leg, foot, muscles')}
        {box(400, 'Environment', 'ground, gravity')}
        {arrow(160, 205, 50, 'motor')}{arrow(205, 160, 76, 'sensory')}
        {arrow(355, 400, 50, 'forces')}{arrow(400, 355, 76, 'contact')}
      </svg>
    </Figure>
  );
}
