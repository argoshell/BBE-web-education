// Figures for "Klinotaxis": steering blind, ON/OFF sensing, head sweeps, the evolved klinotaxis worm with
// lesions, and the timing of sensory responses within the head sweep (after Izquierdo & Beer 2013).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { presetWorms, lesioned, type Lesion } from '../../../sim/agents/chemotaxis/explore';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear } from '../../plot';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { dot, PAD, polyline } from '../ctrnn/draw';
import { LiveTrace, type TraceSeries } from '../views';
import { reducedMotion, useVisible } from '../useLive';
import { Figure, HoldButton, Scrub } from '../widgets';
import { useLiveWorm, type LiveWorm, type WormHistory } from './useLiveWorm';

const WORM_A = presetWorms[0].worm;

// ------------------------------------------------------------------ the dish

function drawField(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number, X: (x: number) => number, Y: (y: number) => number, s: number, show: boolean) {
  ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
  if (!show) return;
  const g = ctx.createRadialGradient(X(0), Y(0), 0, X(0), Y(0), 7.2 * s);
  g.addColorStop(0, withAlpha(theme.accent, 0.5)); g.addColorStop(0.5, withAlpha(theme.accent, 0.2)); g.addColorStop(1, withAlpha(theme.accent, 0));
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = withAlpha(theme.accent, 0.22); ctx.lineWidth = 1;
  for (let r = 1; r <= 8; r++) { ctx.beginPath(); ctx.arc(X(0), Y(0), r * s, 0, Math.PI * 2); ctx.stroke(); }
  ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(X(0) - 5, Y(0)); ctx.lineTo(X(0) + 5, Y(0)); ctx.moveTo(X(0), Y(0) - 5); ctx.lineTo(X(0), Y(0) + 5); ctx.stroke();
}

function drawWorm(ctx: CanvasRenderingContext2D, theme: Theme, X: (x: number) => number, Y: (y: number) => number, path: [number, number][], head: { x: number; y: number; orient: number }) {
  ctx.strokeStyle = withAlpha(theme.text, 0.55); ctx.lineWidth = 1.2;
  polyline(ctx, path.map(([a, b]): [number, number] => [X(a), Y(b)])); ctx.stroke();
  // A short body trailing the head
  const tail = path.slice(-14);
  ctx.strokeStyle = theme.text; ctx.lineWidth = 4; ctx.lineCap = 'round';
  polyline(ctx, [...tail.map(([a, b]): [number, number] => [X(a), Y(b)]), [X(head.x), Y(head.y)]]); ctx.stroke();
  dot(ctx, X(head.x), Y(head.y), 4, theme.text, theme.surface);
}

function Dish({ worm, height = 300, half = 5.5, showField = true, follow = false }: { worm: { path: [number, number][]; head: { x: number; y: number; orient: number } }; height?: number; half?: number; showField?: boolean; follow?: boolean }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((wd) => Math.min(wd, height), (ctx, w, h) => {
    // Centered on the peak, or following the worm's head
    const S = Math.min(w, h), s = S / (2 * half), ox = w / 2 - (follow ? worm.head.x * s : 0), oy = h / 2 + (follow ? worm.head.y * s : 0);
    const X = (x: number) => ox + x * s, Y = (y: number) => oy - y * s;
    drawField(ctx, theme, w, h, X, Y, s, showField);
    drawWorm(ctx, theme, X, Y, worm.path, worm.head);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left';
    if (showField) ctx.fillText(half > 3 ? '1 cm between rings' : `${(2 * half).toFixed(1)} cm across`, 8, h - 8);
    else ctx.fillText(`${(2 * half).toFixed(1)} cm across`, 8, h - 8);
  }, [worm.path, worm.head, theme, half, showField, follow]);
  return <div ref={boxRef} className="canvas-box" style={{ borderRadius: 6, overflow: 'hidden' }}><canvas ref={canvasRef} role="img" aria-label={`Worm at ${Math.hypot(worm.head.x, worm.head.y).toFixed(1)} cm from the peak`} /></div>;
}

function WormControls({ worm, children }: { worm: LiveWorm; children?: React.ReactNode }) {
  return (
    <div className="xp-controls">
      <button className="btn small" onClick={() => worm.setPlaying(!worm.playing)}>{worm.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <button className="btn small" onClick={worm.reset}>Restart</button>
      {children}
      <span className="muted small num" style={{ marginLeft: 'auto' }}>{worm.time.toFixed(0)} s · {Math.hypot(worm.head.x, worm.head.y).toFixed(2)} cm from the peak</span>
    </div>
  );
}

// ------------------------------------------------------------------ 0. hook

export function HookFigure() {
  const box = useRef<HTMLDivElement>(null);
  const worm = useLiveWorm(WORM_A, { box, speed: 25, start: { x: -4.5, y: 0, orient: Math.PI / 2 } });
  return (
    <Figure caption="A model worm with one chemical sensor on its head, 4.5 cm from the peak of an attractant (darker = more concentrated), starting off heading the wrong way. Time runs 25 times faster than real.">
      <div ref={box}><Dish worm={worm} /><WormControls worm={worm} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. steer blind

export function SteerFigure({ onArrive }: { onArrive?: () => void }) {
  const theme = useTheme();
  // The crawling state lives in a ref (changed by the animation loop and the buttons); each frame publishes a
  // snapshot of it for rendering
  const fresh = () => ({ x: -4.5, y: 0, h: Math.PI / 2, path: [[-4.5, 0]] as [number, number][], t: 0, turn: 0, cs: [] as number[] });
  const st = useRef(fresh());
  const [s, setSnap] = useState(() => ({ ...fresh() }));
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  // The worm waits for the first Left or Right press, so it has not crawled away before the reader arrives
  const [started, setStarted] = useState(false);
  const peeked = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const visible = useVisible(box);
  useEffect(() => {
    if (!visible || !started || done) return;
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      const s = st.current;
      s.h += dt * 1.2 * s.turn;
      s.x += dt * 0.35 * Math.cos(s.h); s.y += dt * 0.35 * Math.sin(s.h); s.t += dt;
      const pl = s.path[s.path.length - 1];
      if (Math.hypot(s.x - pl[0], s.y - pl[1]) > 0.02) s.path.push([s.x, s.y]);
      s.cs.push(-0.5 * Math.hypot(s.x, s.y)); if (s.cs.length > 120) s.cs.shift();
      // The goal is to get there blind: an arrival after looking at the map does not count
      if (Math.hypot(s.x, s.y) < 0.3) { setDone(true); setShow(true); if (!peeked.current) onArrive?.(); }
      setSnap({ ...s, path: s.path, cs: s.cs });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [visible, started, done, onArrive]);
  const c = -0.5 * Math.hypot(s.x, s.y), past = s.cs.length > 30 ? s.cs[s.cs.length - 31] : c;
  const trend = c - past;
  const reset = () => { st.current = fresh(); setSnap(fresh()); peeked.current = false; setStarted(false); setDone(false); setShow(false); };
  const setTurn = useCallback((v: number) => { st.current.turn = v; if (v) setStarted(true); }, []);
  return (
    <Figure wide caption={<>You are the worm. You crawl forward on your own once you first press a button; hold <b>◀ Left</b> or <b>Right ▶</b> to turn. All you can sense is the concentration at your head, shown by the meter. The map is hidden until you reach the peak (or until you give up and press <i>show the map</i>).</>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The dish{show ? '' : ' (hidden)'}</h3>
          <Dish worm={{ path: show ? s.path : s.path.slice(-12), head: { x: s.x, y: s.y, orient: s.h } }} showField={show} height={280} half={6.5} />
        </div>
        <div>
          <h3 className="xp-panel-title">What you can sense</h3>
          <div className="xp-meter" aria-live="off">
            <div className="xp-meter-bar"><span style={{ width: `${Math.max(2, 100 * (1 + c / 3.25))}%`, background: theme.accent }} /></div>
            <p className="xp-readout">concentration at your head: <b>{(c + 3.25).toFixed(2)}</b></p>
            <p className="xp-readout" style={{ fontSize: 20 }}>{Math.abs(trend) < 0.004 ? '→ steady' : trend > 0 ? '▲ rising' : '▼ falling'}</p>
          </div>
          <div className="xp-manual">
            <HoldButton className="xp-big" onHold={(h) => setTurn(h ? 1 : 0)}>◀ Left</HoldButton>
            <HoldButton className="xp-big" onHold={(h) => setTurn(h ? -1 : 0)}>Right ▶</HoldButton>
          </div>
          <div className="xp-controls">
            <button className="btn small" onClick={() => { if (!show) peeked.current = true; setShow(!show); }}>{show ? 'hide the map' : 'show the map'}</button>
            <button className="btn small" onClick={reset}>Start again</button>
            <span className="muted small num" style={{ marginLeft: 'auto' }}>{s.t.toFixed(0)} s{done ? ' · you made it!' : started ? '' : ' · press Left or Right to start'}</span>
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. ON and OFF cells

export function SensorFigure() {
  const theme = useTheme();
  const [n, setN] = useState(1.5);
  const [m, setM] = useState(0.2);
  const box = useRef<HTMLDivElement>(null);
  const visible = useVisible(box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [level, setLevel] = useState(0.5);
  const emptyHist = () => ({ t: [] as number[], c: [] as number[], on: [] as number[], off: [] as number[] });
  const st = useRef({ t: 0, level: 0.5, buf: [] as number[], hist: emptyHist() });
  const [live, setLive] = useState(() => ({ hist: emptyHist(), time: 0, window: 12 }));
  const dtS = 0.02;
  useEffect(() => {
    if (!visible || !playing) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      const s = st.current, N = Math.max(1, Math.round(n / dtS)), M = Math.max(1, Math.round(m / dtS));
      while (acc >= dtS) {
        acc -= dtS; s.t += dtS;
        s.buf.push(s.level); if (s.buf.length > N + M + 2) s.buf.splice(0, s.buf.length - (N + M + 2));
        const b = s.buf, L = b.length;
        let recent = 0, prev = 0;
        for (let k = 0; k < N; k++) recent += b[Math.max(0, L - 1 - k)];
        for (let k = 0; k < M; k++) prev += b[Math.max(0, L - 1 - N - k)];
        const d = recent / N - prev / M;
        const h = s.hist; h.t.push(s.t); h.c.push(s.level); h.on.push(Math.max(0, d)); h.off.push(Math.max(0, -d));
        let drop = 0; while (drop < h.t.length && h.t[drop] < s.t - 12) drop++;
        if (drop > 50) for (const arr of Object.values(h)) arr.splice(0, drop);
      }
      setLive({ hist: s.hist, time: s.t, window: 12 });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [n, m, visible, playing]);
  const setLevelLive = useCallback((v: number) => { setLevel(v); st.current.level = v; }, []);
  type H = typeof live.hist;
  const series: TraceSeries<H>[] = useMemo(() => [
    { label: 'concentration', color: theme.text2, get: (h) => h.c, fill: true },
    { label: 'ON cell (rises)', color: theme.series[2], get: (h) => h.on.map((v) => 0.5 + 2 * v) },
    { label: 'OFF cell (falls)', color: theme.series[4], get: (h) => h.off.map((v) => 0.5 + 2 * v) },
  ], [theme]);
  return (
    <Figure wide caption={<>
      <label className="xp-slider-row" style={{ gridTemplateColumns: '150px minmax(0,1fr) 50px' }}><span>concentration</span>
        <input type="range" min={0} max={1} step={0.01} value={level} onChange={(e) => setLevelLive(Number(e.target.value))} />
        <b className="num">{level.toFixed(2)}</b></label>
      Drag the slider to change the concentration at the worm’s head (real time). The ON and OFF cells compare the average over the last N = <Scrub label="recent window N" value={n} onChange={setN} min={0.1} max={4.2} step={0.1} digits={1} unit=" s" /> with the average over the M = <Scrub label="earlier window M" value={m} onChange={setM} min={0.1} max={4.2} step={0.1} digits={1} unit=" s" /> before that. ON and OFF are drawn from a baseline of 0.5.
      <span className="xp-controls"><button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button></span>
    </>}>
      <div ref={box}><LiveTrace live={live} series={series} range={[0, 1]} height={170} /></div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. head sweeps

export function WeaveFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const worm = useLiveWorm(useMemo(() => lesioned(WORM_A, { cutOn: true, cutOff: true }), []), { box, speed: 8, window: 30, start: { x: -3, y: -1.5, orient: Math.PI / 2 } });
  const series: TraceSeries<WormHistory>[] = useMemo(() => [
    { label: 'turning (left up, right down)', color: theme.text, get: (h) => h.turn.map((v) => 0.5 + v / 3) },
    // Concentration minus its running average over one head sweep: the rise and fall within each sweep
    { label: 'change in concentration within each sweep', color: theme.accent, get: (h) => {
      const c = h.c, t = h.t, out = new Array<number>(c.length);
      let lo = 0, sum = 0;
      for (let k = 0; k < c.length; k++) { sum += c[k]; while (t[k] - t[lo] > 4.2) { sum -= c[lo]; lo++; } out[k] = c[k] - sum / (k - lo + 1); }
      return out.map((v) => 0.5 + v * 25);
    } },
  ], [theme]);
  return (
    <Figure wide caption="The worm with its sensory connections cut: only the head-sweep oscillator drives the neck, and it weaves along without regard to the peak. Time runs 8 times faster than real; the traces show the last 30 seconds.">
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The dish (zoomed in, following the worm)</h3><Dish worm={worm} height={260} half={1.2} follow /></div>
        <div><h3 className="xp-panel-title">Turning and sensing</h3><LiveTrace live={worm} series={series} range={[0, 1]} height={200} /><WormControls worm={worm} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. the evolved worm, with lesions

export function KlinoFigure() {
  const theme = useTheme();
  const [lesion, setLesion] = useState<Lesion>({});
  const box = useRef<HTMLDivElement>(null);
  const params = useMemo(() => lesioned(WORM_A, lesion), [lesion]);
  const worm = useLiveWorm(params, { box, speed: 25, start: { x: -4.5, y: 0, orient: Math.PI / 2 } });
  const scores = useJob('chemo.lesions', WORM_A).value;
  const series: TraceSeries<WormHistory>[] = useMemo(() => [
    { label: 'ON cell', color: theme.series[2], get: (h) => h.on.map((v) => Math.min(1, v * 60)) },
    { label: 'OFF cell', color: theme.series[4], get: (h) => h.off.map((v) => Math.min(1, v * 60)) },
    { label: 'turning', color: theme.text, get: (h) => h.turn.map((v) => 0.5 + v / 3) },
  ], [theme]);
  const fmt = (v?: number) => (v === undefined ? '…' : v.toFixed(2));
  return (
    <Figure wide caption={<>
      <label className="chip"><input type="checkbox" checked={!!lesion.cutOn} onChange={(e) => setLesion({ ...lesion, cutOn: e.target.checked })} /> cut the ON cell’s connections</label>{' '}
      <label className="chip"><input type="checkbox" checked={!!lesion.cutOff} onChange={(e) => setLesion({ ...lesion, cutOff: e.target.checked })} /> cut the OFF cell’s connections</label>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div><h3 className="xp-panel-title">The dish</h3><Dish worm={worm} height={280} /></div>
        <div>
          <h3 className="xp-panel-title">Sensing and turning</h3>
          <LiveTrace live={worm} series={series} range={[0, 1]} height={170} />
          <p className="xp-readout">Score (1 = sitting on the peak, 0 = no closer than the start; average of 8 runs from 4 headings): intact <b>{fmt(scores?.intact)}</b>, ON cut <b>{fmt(scores?.cutOn)}</b>, OFF cut <b>{fmt(scores?.cutOff)}</b>, both cut <b>{fmt(scores?.both)}</b>.</p>
          <WormControls worm={worm} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. timing within the sweep

export function PhaseFigure() {
  const theme = useTheme();
  const args = useMemo(() => ({ worm: WORM_A, step: 0.05 }), []);
  const job = useJob('chemo.phase', args);
  const data = job.value;
  const flat = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const [steps, setSteps] = useState<{ phase: number; up: boolean }[]>([]);
  const worm = useLiveWorm(WORM_A, { box, speed: 4, window: 20, flat, start: { x: 0, y: 0, orient: 0 }, onRestart: () => setSteps((s) => (s.length ? [] : s)) });
  const deliver = (up: boolean) => { flat.current += up ? 0.05 : -0.05; setSteps((s) => [...s.slice(-5), { phase: worm.phase, up }]); };
  const { boxRef, canvasRef } = useCanvas(230, (ctx, W, H) => {
    // Phase shown as a fraction of one head sweep (0 to 1)
    const xs = linear(0, 1, PAD.l, W - PAD.r), x = (ph: number) => xs(ph / (2 * Math.PI)), y = linear(-1.6, 1.6, H - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, W - PAD.l - PAD.r, H - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, [-1, 0, 1], theme.grid, theme.muted, PAD.l, W - PAD.r);
    drawXAxis(ctx, xs, H - PAD.b, PAD.l, W - PAD.r, [0, 0.25, 0.5, 0.75, 1], theme.axis, theme.muted, 'when the step arrives (fraction of a head sweep)');
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + H - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText('extra turning (rad)', 0, 0); ctx.restore();
    if (data) {
      for (const [ys, col] of [[data.up, theme.series[2]], [data.down, theme.series[4]]] as const) {
        ctx.strokeStyle = col; ctx.lineWidth = 2.5; polyline(ctx, data.phases.map((p, k): [number, number] => [x(p), y(ys[k])])); ctx.stroke();
      }
    } else { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('computing…', PAD.l + 8, PAD.t + 16); }
    // The live worm's current phase, and the steps the reader delivered
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(x(worm.phase), PAD.t); ctx.lineTo(x(worm.phase), H - PAD.b); ctx.stroke(); ctx.setLineDash([]);
    for (const st of steps) { const ys = st.up ? data?.up : data?.down; if (!ys || !data) continue; const k = Math.round((st.phase / (2 * Math.PI)) * (data.phases.length - 1)); dot(ctx, x(st.phase), y(ys[k]), 5, st.up ? theme.series[2] : theme.series[4], theme.surface); }
  }, [data, worm.phase, steps, theme]);
  return (
    <Figure wide caption={<>Curves: in a flat dish, a step up (green) or down (pink) in concentration, delivered at each phase of the head sweep, and the extra turning it causes over the next two sweeps compared with no step. Dashed line: the live worm’s phase now. Try it: <button className="btn small" onClick={() => deliver(true)}>Step up now</button> <button className="btn small" onClick={() => deliver(false)}>Step down now</button> and watch the worm’s path bend (time runs 4 times faster than real).</>}>
      <div className="xp-fig-grid">
        <div><h3 className="xp-panel-title">Turning versus timing</h3><div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Extra turning against the phase at which a concentration step arrives" /></div></div>
        <div ref={box}><h3 className="xp-panel-title">A worm in a flat dish</h3><Dish worm={worm} height={230} half={1.2} showField={false} follow /><WormControls worm={worm} /></div>
      </div>
    </Figure>
  );
}

