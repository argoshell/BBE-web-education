// Figures for part 1 of the Design for a Brain walkthrough (chapters 1-2): the microscope, the engine-driver,
// a table as a line of behaviour, the pendulum's line and field, and the test for a state-determined system.

import { useEffect, useMemo, useRef, useState } from 'react';
import { conflicts, lineOfBehaviour, pendulumFlow, TABLE_2_13_1 } from '../../../../sim/analysis/ashby';
import { useCanvas } from '../../../hooks/useCanvas';
import { linear } from '../../../plot';
import { divergingColor, useTheme, withAlpha, type Theme } from '../../../theme';
import { dot, frame, PAD, polyline } from '../../ctrnn/draw';
import { Figure } from '../../widgets';
import { useLiveFlow } from '../useLiveFlow';

const DEG = 180 / Math.PI;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
type Scale = ReturnType<typeof linear>;

// ------------------------------------------------------------------ 0. the microscope (S. 1/4)

const SPECIMENS: [number, number][] = [[0.55, 0.3], [-0.5, 0.45], [0.35, -0.6], [-0.6, -0.35], [0.6, -0.1]];
const NEAR = 0.13, HOLD = 400;

/** Centre the specimen: the image moves against the hand, as in a compound microscope. Times each round. */
export function MicroscopeFigure() {
  const theme = useTheme();
  const [times, setTimes] = useState<number[]>([]);
  const [slide, setSlide] = useState<[number, number]>([0, 0]);
  // What the handlers and the round's clock need but the picture does not
  const g = useRef({ s: [0, 0] as [number, number], start: 0, inside: 0, drag: null as null | [number, number], R: 100 });
  const round = times.length, over = round >= SPECIMENS.length;
  const p = SPECIMENS[Math.min(round, SPECIMENS.length - 1)];
  // Where the specimen appears: the image is the slide's position turned upside down and left for right
  const q: [number, number] = [-(p[0] + slide[0]), -(p[1] + slide[1])];
  const move = (dx: number, dy: number) => {
    const m = g.current;
    if (over) return;
    if (!m.start) m.start = performance.now();
    m.s = [clamp(m.s[0] + dx, -1.3, 1.3), clamp(m.s[1] + dy, -1.3, 1.3)];
    setSlide(m.s);
  };
  // A round ends once the image has stayed at the centre for a moment
  useEffect(() => {
    if (over) return;
    const id = window.setInterval(() => {
      const m = g.current, now = performance.now();
      if (!m.start || Math.hypot(p[0] + m.s[0], p[1] + m.s[1]) > NEAR) { m.inside = 0; return; }
      if (!m.inside) { m.inside = now; return; }
      if (now - m.inside < HOLD) return;
      const took = (m.inside - m.start) / 1000;
      m.s = [0, 0]; m.start = 0; m.inside = 0; m.drag = null;
      setSlide([0, 0]);
      setTimes((t) => [...t, took]);
    }, 60);
    return () => window.clearInterval(id);
  }, [over, p]);
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(w, 300), (ctx, w, h) => {
    const R = Math.min(w, h) / 2 - 6, cx = w / 2, cy = h / 2;
    g.current.R = R;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.clip();
    ctx.fillStyle = theme.surface2; ctx.fillRect(0, 0, w, h);
    // Specks on the slide, so its motion shows
    ctx.fillStyle = withAlpha(theme.muted, 0.45);
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      const u = -(a * 0.5 + 0.17 * ((a * 7 + b * 3) % 3) + slide[0]), v = -(b * 0.5 + 0.13 * ((a * 5 + b * 11) % 4) + slide[1]);
      ctx.beginPath(); ctx.arc(cx + u * R, cy - v * R, 1.6, 0, 2 * Math.PI); ctx.fill();
    }
    const inside = Math.hypot(q[0], q[1]) <= NEAR;
    ctx.strokeStyle = inside ? theme.accent : theme.axis; ctx.lineWidth = inside ? 2.5 : 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, NEAR * R + 9, 0, 2 * Math.PI); ctx.stroke();
    if (!over) {
      const green = theme.series[2];
      ctx.fillStyle = withAlpha(green, 0.55); ctx.strokeStyle = green; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx + q[0] * R, cy - q[1] * R, 11, 8, 0.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      dot(ctx, cx + q[0] * R + 2, cy - q[1] * R - 1, 2.5, green, green);
    }
    ctx.restore();
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 2 * Math.PI); ctx.stroke();
  }, [slide, q[0], q[1], over, theme]);
  const first = times[0], last = times[times.length - 1];
  return (
    <Figure caption={<>
      Drag the slide (or use the arrow keys) until the specimen sits in the ring. Five specimens; the clock for each starts
      when you first move.
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {times.length === 0 ? 'No times yet.' : <>Your times: {times.map((t, k) => <b key={k} className="num">{t.toFixed(1)} s{k < times.length - 1 ? ', ' : ''}</b>)}.</>}
        {over && <> {last < first ? `The last took ${(first / last).toFixed(1)} times less than the first.` : 'Your first was already quick: try it on someone who has not seen it.'}{' '}
          <button className="btn small" onClick={() => setTimes([])}>Again</button></>}
      </span>
    </>}>
      <div ref={boxRef} className="canvas-box" style={{ maxWidth: 300, margin: '0 auto' }}>
        <canvas ref={canvasRef} tabIndex={0} role="img" style={{ touchAction: 'none', cursor: over ? 'default' : 'grab', borderRadius: '50%' }}
          aria-label={over ? 'The view down a microscope: all five specimens centred' : `The view down a microscope: specimen ${round + 1} of 5 is ${q[0] > 0 ? 'right' : 'left'} of and ${q[1] > 0 ? 'above' : 'below'} the centre`}
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); g.current.drag = [e.clientX, e.clientY]; }}
          onPointerMove={(e) => { const m = g.current, d = m.drag; if (!d) return; m.drag = [e.clientX, e.clientY]; move((e.clientX - d[0]) / m.R, -(e.clientY - d[1]) / m.R); }}
          onPointerUp={() => { g.current.drag = null; }} onPointerCancel={() => { g.current.drag = null; }}
          onKeyDown={(e) => {
            const k: Record<string, [number, number]> = { ArrowLeft: [-0.06, 0], ArrowRight: [0.06, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] };
            if (k[e.key]) { e.preventDefault(); move(...k[e.key]); }
          }} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 1. the engine-driver (S. 1/8)

function Seg<T extends string>({ value, set, options, label }: { value: T; set: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <span className="xp-panel-controls" role="group" aria-label={label} style={{ display: 'inline-flex' }}>
      {options.map(([v, text]) => <button key={v} className="btn small" aria-pressed={value === v} onClick={() => set(v)}>{text}</button>)}
    </span>
  );
}

/** The same arm movement closes the throttle from one side of the cab and opens it from the other. */
export function CabFigure() {
  const theme = useTheme();
  const [signal, setSignal] = useState<'red' | 'green'>('red');
  const [side, setSide] = useState<'left' | 'right'>('left');
  // The habit the driver has formed: at red, draw the hand in; at green, push it out
  const pull = signal === 'red';
  // The lever closes the throttle when it leans to the driver's original (left) side
  const leansLeft = side === 'left' ? pull : !pull, closed = leansLeft;
  const right = (signal === 'red') === closed;
  const red = theme.series[7], green = theme.series[2], dx = side === 'left' ? 62 : 178, tip = leansLeft ? 96 : 144;
  return (
    <Figure caption={<>
      The driver has learned one rule: at red, draw the hand in; at green, push it out. The signal shows{' '}
      <Seg value={signal} set={setSignal} options={[['red', 'red'], ['green', 'green']]} label="Signal" /> and the driver stands on the{' '}
      <Seg value={side} set={setSide} options={[['left', 'usual side'], ['right', 'other side']]} label="Driver's side of the cab" /> of the cab.
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        The hand is {pull ? 'drawn in' : 'pushed out'}, the lever leans {leansLeft ? 'toward the usual side' : 'away from the usual side'} and the throttle{' '}
        <b>{closed ? 'closes' : 'opens'}</b>: <b style={{ color: right ? green : red }}>{right ? 'right' : 'wrong'}</b> for a {signal} signal.
      </span>
    </>}>
      <svg viewBox="0 0 240 150" role="img" style={{ width: '100%', maxWidth: 360, display: 'block', margin: '0 auto' }}
        aria-label={`Cab seen from above: signal ${signal}, driver on the ${side === 'left' ? 'usual' : 'other'} side, throttle ${closed ? 'closed' : 'open'}`}>
        <rect x="20" y="24" width="200" height="110" rx="8" fill={theme.surface2} stroke={theme.axis} />
        <circle cx="120" cy="12" r="9" fill={signal === 'red' ? red : green} />
        <text x="26" y="146" fontSize="10" fill={theme.muted}>closed</text>
        <text x="214" y="146" fontSize="10" fill={theme.muted} textAnchor="end">open</text>
        <line x1="120" y1="122" x2={tip} y2="58" stroke={theme.text} strokeWidth="5" strokeLinecap="round" style={{ transition: 'all 0.3s' }} />
        <circle cx="120" cy="122" r="5" fill={theme.text} />
        <circle cx={dx} cy="62" r="13" fill={theme.accent} style={{ transition: 'all 0.3s' }} />
        <line x1={dx} y1="62" x2={tip} y2="58" stroke={theme.accent} strokeWidth="4" strokeLinecap="round" style={{ transition: 'all 0.3s' }} />
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. a table is a line of behaviour (S. 2/11-2/13)

export function TableLineFigure() {
  const theme = useTheme();
  const [k, setK] = useState(0);
  const T = TABLE_2_13_1, cx = theme.series[0], cy = theme.series[1];
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const x = linear(4, 8, PAD.l, w - PAD.r), y = linear(3, 11, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [4, 8], [3, 11], 'x', 'y');
    const pts = T.x.map((v, i): [number, number] => [x(v), y(T.y[i])]);
    ctx.strokeStyle = withAlpha(theme.text, 0.25); ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); polyline(ctx, pts); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = theme.text; ctx.lineWidth = 2.2; polyline(ctx, pts.slice(0, k + 1)); ctx.stroke();
    ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    pts.forEach(([px, py], i) => {
      dot(ctx, px, py, i === k ? 6.5 : 4, i === k ? theme.accent : i < k ? theme.text : theme.surface, i === k ? theme.surface : theme.text);
      ctx.fillStyle = theme.text2; ctx.fillText('ABCD'[i], px + 10, py - 2);
    });
  }, [k, theme]);
  return (
    <Figure wide caption={<>
      Time{' '}
      <span className="xp-panel-controls" role="group" aria-label="Time" style={{ display: 'inline-flex' }}>
        {T.x.map((_, i) => <button key={i} className="btn small" aria-pressed={k === i} onClick={() => setK(i)}>{i}</button>)}
      </span>{' '}
      picks a column of the record and a point in the plane. The record and the path hold the same facts; time is not one of
      the plane's axes.
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The record (Ashby's Table 2/13/1)</h3>
          <table className="xp-record">
            <tbody>
              <tr><th scope="row">Time</th>{T.x.map((_, i) => <td key={i} style={{ fontWeight: i === k ? 700 : 400, background: i === k ? theme.stance : undefined }}>{i}</td>)}</tr>
              <tr><th scope="row" style={{ color: cx }}>x</th>{T.x.map((v, i) => <td key={i} style={{ fontWeight: i === k ? 700 : 400, background: i === k ? theme.stance : undefined }}>{v}</td>)}</tr>
              <tr><th scope="row" style={{ color: cy }}>y</th>{T.y.map((v, i) => <td key={i} style={{ fontWeight: i === k ? 700 : 400, background: i === k ? theme.stance : undefined }}>{v}</td>)}</tr>
            </tbody>
          </table>
          <p className="xp-panel-caption"><span>The state at time {k} is x = {T.x[k]}, y = {T.y[k]}.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Phase-space</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`The plane of x and y: the representative point is at ${'ABCD'[k]}, x ${T.x[k]}, y ${T.y[k]}`} /></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3-4. the pendulum: a line of behaviour, then the field

const ANG = 150 / DEG, VEL = 12;

/** Axes for the pendulum's phase-space: angle in degrees, angular velocity in radians per second. */
function pendulumPlane(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number) {
  const x = linear(-150, 150, PAD.l, w - PAD.r), y = linear(-VEL, VEL, h - PAD.b, PAD.t);
  frame(ctx, theme, w, h, x, y, [-150, 150], [-VEL, VEL], 'angle (degrees)', 'angular velocity (rad/s)');
  ctx.strokeStyle = theme.axis; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(x(0), PAD.t); ctx.lineTo(x(0), h - PAD.b); ctx.moveTo(PAD.l, y(0)); ctx.lineTo(w - PAD.r, y(0)); ctx.stroke();
  return { x, y };
}

/** A line of behaviour in the plane, with a stroke across it every tenth of a second and an arrow-head at its end. */
function drawLine(ctx: CanvasRenderingContext2D, line: number[][], x: (v: number) => number, y: (v: number) => number, color: string, every: number, width = 1.8) {
  const pts = line.map((s): [number, number] => [x(s[0] * DEG), y(s[1])]);
  ctx.strokeStyle = color; ctx.lineWidth = width; polyline(ctx, pts); ctx.stroke();
  for (let i = every; i < pts.length - 1; i += every) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i + 1], m = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / m, ny = (bx - ax) / m;
    ctx.beginPath(); ctx.moveTo(pts[i][0] - nx * 4, pts[i][1] - ny * 4); ctx.lineTo(pts[i][0] + nx * 4, pts[i][1] + ny * 4); ctx.stroke();
  }
  if (pts.length > 2) {
    const [ax, ay] = pts[pts.length - 2], [bx, by] = pts[pts.length - 1], a = Math.atan2(by - ay, bx - ax);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.lineTo(bx - 9 * Math.cos(a - 0.4), by - 9 * Math.sin(a - 0.4)); ctx.lineTo(bx - 9 * Math.cos(a + 0.4), by - 9 * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill();
  }
}

export function PendulumFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const flow = useMemo(() => pendulumFlow(), []);
  const live = useLiveFlow(flow, [0.7, 0], { box, window: 6 });
  const drag = useRef({ on: false, cx: 0, cy: 0 });
  const scale = useRef<{ x: Scale; y: Scale } | null>(null);
  const ca = theme.series[0], cv = theme.series[1];
  const [a, v] = live.s;
  const { boxRef: bobBox, canvasRef: bobCanvas } = useCanvas(200, (ctx, w, h) => {
    const cx = w / 2, cy = 18, L = h - 50;
    drag.current.cx = cx; drag.current.cy = cy;
    ctx.strokeStyle = theme.grid; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy + L + 16); ctx.stroke(); ctx.setLineDash([]);
    const bx = cx + L * Math.sin(a), by = cy + L * Math.cos(a);
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(bx, by); ctx.stroke();
    dot(ctx, cx, cy, 3, theme.text2, theme.text2);
    dot(ctx, bx, by, 12, theme.accent, theme.surface);
  }, [a, theme]);
  const { boxRef: traceBox, canvasRef: traceCanvas } = useCanvas(200, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), t0 = t1 - live.window, hst = live.hist;
    const x = linear(t0, t1, PAD.l, w - PAD.r), ya = linear(-150, 150, h - PAD.b, PAD.t), yv = linear(-VEL, VEL, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, ya, [Math.ceil(t0), Math.floor(t1)], [-150, 150], 'time (s)', 'angle (degrees)');
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    ctx.strokeStyle = cv; ctx.lineWidth = 1.8; polyline(ctx, hst.t.map((t, k): [number, number] => [x(t), yv(hst.s[1][k])])); ctx.stroke();
    ctx.strokeStyle = ca; ctx.lineWidth = 2.2; polyline(ctx, hst.t.map((t, k): [number, number] => [x(t), ya(hst.s[0][k] * DEG)])); ctx.stroke();
    ctx.restore();
  }, [live.time, live.hist, theme, ca, cv]);
  const { boxRef: planeBox, canvasRef: planeCanvas } = useCanvas(230, (ctx, w, h) => {
    const { x, y } = pendulumPlane(ctx, theme, w, h);
    scale.current = { x, y };
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    const hst = live.hist, line = hst.t.map((_, k) => [hst.s[0][k], hst.s[1][k]]);
    // The recorder keeps about 80 states a second: a stroke every tenth of a second is every 8th
    drawLine(ctx, line, x, y, theme.text, 8);
    ctx.restore();
    dot(ctx, x(a * DEG), y(v), 6.5, theme.accent, theme.surface);
  }, [a, v, live.hist, live.time, theme]);
  const setFromBob = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    live.set([clamp(Math.atan2(e.clientX - r.left - drag.current.cx, e.clientY - r.top - drag.current.cy), -ANG, ANG), 0]);
  };
  return (
    <Figure wide caption={<>
      One machine, two dials. Each release starts a new line of behaviour, recorded two ways: each variable against time, and
      as the path of one point in the plane of the two variables, with a stroke across it every tenth of a second.
    </>}>
      <div ref={box} className="xp-fig-grid three">
        <div>
          <h3 className="xp-panel-title">The pendulum</h3>
          <div ref={bobBox} className="canvas-box">
            <canvas ref={bobCanvas} role="img" aria-label={`A pendulum at ${(a * DEG).toFixed(0)} degrees from the vertical`} style={{ touchAction: 'none', cursor: 'grab' }}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current.on = true; live.setPlaying(false); setFromBob(e); }}
              onPointerMove={(e) => { if (drag.current.on) setFromBob(e); }}
              onPointerUp={() => { if (drag.current.on) { drag.current.on = false; live.setPlaying(true); } }} onPointerCancel={() => { drag.current.on = false; }} />
          </div>
          <p className="xp-panel-caption">
            <span className="xp-readout">State now: <b style={{ color: ca }}>angle {(a * DEG).toFixed(0)}°</b>, <b style={{ color: cv }}>velocity {v.toFixed(1)} rad/s</b></span>
            <span className="xp-panel-controls">
              <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
              <span className="xp-canvas-hint">Drag the bob aside and let go.</span>
            </span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">Each variable against time</h3>
          <div ref={traceBox} className="canvas-box"><canvas ref={traceCanvas} role="img" aria-label="Angle and angular velocity plotted against time" /></div>
          <p className="xp-panel-caption"><span className="legend">
            <span className="chip"><span className="swatch" style={{ background: ca }} />angle</span>
            <span className="chip"><span className="swatch" style={{ background: cv }} />angular velocity (same scale as in the plane)</span>
          </span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Phase-space</h3>
          <div ref={planeBox} className="canvas-box">
            <canvas ref={planeCanvas} role="img" style={{ cursor: 'crosshair' }} aria-label="The plane of angle and angular velocity, with the path of the representative point"
              onClick={(e) => {
                const sc = scale.current; if (!sc) return;
                const r = e.currentTarget.getBoundingClientRect(), ang = sc.x.invert(e.clientX - r.left) / DEG, vel = sc.y.invert(e.clientY - r.top);
                if (Math.abs(ang) > ANG || Math.abs(vel) > VEL) return;
                live.set([ang, vel]); live.setPlaying(true);
              }} />
          </div>
          <p className="xp-panel-caption"><span className="xp-canvas-hint">Click in the plane to start the pendulum in that state: an angle and a velocity at once.</span></p>
        </div>
      </div>
    </Figure>
  );
}

const WHOLE: [number, number][] = [[20, 0], [45, 0], [70, 0], [95, 0], [120, 0], [145, 0], [-150, 7.5], [150, -7.5], [-150, 10.5], [150, -10.5]];

/** Build the pendulum's field one primary operation at a time. */
export function FieldFigure({ onCount }: { onCount?: (n: number) => void }) {
  const theme = useTheme();
  const flow = useMemo(() => pendulumFlow(), []);
  const [starts, setStarts] = useState<[number, number][]>([]);
  const [whole, setWhole] = useState(false);
  // One second of behaviour from each start, a state every hundredth of a second
  const line = (s: [number, number]) => lineOfBehaviour(flow, [s[0] / DEG, s[1]], 0.01, 100, 2);
  const lines = useMemo(() => starts.map(line), [starts]); // eslint-disable-line react-hooks/exhaustive-deps
  const wholeLines = useMemo(() => (whole ? WHOLE.map((s) => lineOfBehaviour(flow, [s[0] / DEG, s[1]], 0.01, 140, 2)) : []), [whole, flow]);
  useEffect(() => { onCount?.(starts.length); }, [starts.length, onCount]);
  const scale = useRef<{ x: Scale; y: Scale } | null>(null);
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(380, Math.max(260, w * 0.7)), (ctx, w, h) => {
    const { x, y } = pendulumPlane(ctx, theme, w, h);
    scale.current = { x, y };
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    for (const l of wholeLines) drawLine(ctx, l, x, y, withAlpha(theme.muted, 0.7), 10, 1.2);
    for (const l of lines) drawLine(ctx, l, x, y, theme.text, 10);
    for (const s of starts) dot(ctx, x(s[0]), y(s[1]), 4, theme.accent, theme.surface);
    ctx.restore();
  }, [lines, wholeLines, starts, theme]);
  return (
    <Figure caption={<>
      Each click is one experiment: the pendulum is put in that state, let go, and watched for one second. Lines so far:{' '}
      <b className="num">{starts.length}</b>.{' '}
      <button className="btn small" onClick={() => setStarts([])} disabled={!starts.length}>Clear</button>{' '}
      <label><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> fill in the rest of the field</label>
    </>}>
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} role="img" style={{ cursor: 'crosshair' }} aria-label={`The pendulum's field: ${starts.length} lines of behaviour drawn${whole ? ', and the rest filled in' : ''}`}
          onClick={(e) => {
            const sc = scale.current; if (!sc) return;
            const r = e.currentTarget.getBoundingClientRect(), ang = sc.x.invert(e.clientX - r.left), vel = sc.y.invert(e.clientY - r.top);
            if (Math.abs(ang) > 150 || Math.abs(vel) > VEL) return;
            setStarts((s) => [...s.slice(-39), [ang, vel]]);
          }} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. state-determined, or not (S. 2/15)

const RECORDED: [number, number][] = [[0.35, 0], [0.8, 0], [0, 2.4], [-0.5, 3]];

/** Is the next state fixed by the present one? Plot each recorded state against its successor. */
export function StateDeterminedFigure() {
  const theme = useTheme();
  const [both, setBoth] = useState(false);
  const lines = useMemo(() => RECORDED.map((s) => lineOfBehaviour(pendulumFlow(), s, 0.05, 52)), []);
  const clash = useMemo(() => ({
    angle: conflicts(lines, [0], [0.004], [0.05], 500).length,
    both: conflicts(lines, [0, 1], [0.004, 0.02], [0.05, 0.4], 500).length,
  }), [lines]);
  // The largest speed in the record sets the ends of the colour scale
  const vmax = useMemo(() => Math.max(...lines.flat().map((q) => Math.abs(q[1]))), [lines]);
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(w, 340), (ctx, w, h) => {
    const x = linear(-60, 60, PAD.l, w - PAD.r), y = linear(-60, 60, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [-60, 60], [-60, 60], 'angle now (degrees)', 'angle 0.05 s later');
    ctx.strokeStyle = theme.axis; ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(x(-60), y(-60)); ctx.lineTo(x(60), y(60)); ctx.stroke(); ctx.setLineDash([]);
    for (const l of lines) for (let k = 0; k + 1 < l.length; k++) {
      ctx.fillStyle = both ? divergingColor(theme, l[k][1] / vmax) : withAlpha(theme.text, 0.7);
      ctx.beginPath(); ctx.arc(x(l[k][0] * DEG), y(l[k + 1][0] * DEG), both ? 3.2 : 2.6, 0, 2 * Math.PI); ctx.fill();
    }
  }, [lines, both, vmax, theme]);
  return (
    <Figure caption={<>
      Four releases of the pendulum, read every 0.05 s. Each dot is one reading and the one after it.{' '}
      <label><input type="checkbox" checked={both} onChange={(e) => setBoth(e.target.checked)} /> also record the angular velocity</label>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {both
          ? <>Each dot's colour is now its angular velocity, from{' '}
            <b style={{ color: divergingColor(theme, -1) }}>{(-vmax).toFixed(1)} rad/s</b> to <b style={{ color: divergingColor(theme, 1) }}>+{vmax.toFixed(1)} rad/s</b>. The dots stacked over
            one angle have different colours: they were different states all along. States equal in both angle and velocity were followed by
            different states <b className="num">{clash.both}</b> times.</>
          : <>With the angle alone, the same angle was followed by clearly different angles <b className="num">{clash.angle}</b> times: over every angle there is a stack of dots.</>}
      </span>
    </>}>
      <div ref={boxRef} className="canvas-box" style={{ maxWidth: 340, margin: '0 auto' }}>
        <canvas ref={canvasRef} role="img" aria-label={both ? 'Each angle against the next, coloured by angular velocity: dots over the same angle differ in colour' : 'Each angle against the next: nested loops, several successors for every angle'} />
      </div>
    </Figure>
  );
}
