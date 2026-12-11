// Figures for chapter 3 of the Design for a Brain walkthrough: four leg angles as a moving man, the bicycle and its
// rider as one system with two actions that can be cut, and survival as a line of behaviour that stays within limits.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BICYCLE, BICYCLE_FALL, bicyclePlaneFlow, gustyBicycleFlow, legAngles, legPoints, lineWithinLimits, TABLE_3_5_1, type Flow,
} from '../../../../sim/analysis/ashby';
import { useCanvas } from '../../../hooks/useCanvas';
import { linear } from '../../../plot';
import { useTheme, withAlpha, type Theme } from '../../../theme';
import { dot, frame, PAD, polyline } from '../../ctrnn/draw';
import { Figure, Goal, Scrub } from '../../widgets';
import { useLiveFlow } from '../useLiveFlow';

const DEG = 180 / Math.PI;
const LIMIT = BICYCLE_FALL * DEG;

// ------------------------------------------------------------------ 6. four dials on a man's legs (S. 3/5)

const clock: Flow = (_s, out) => { out[0] = 1; };

export function LegsFigure() {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  // Half speed: the cycle of 0.8 s is too quick to follow
  const live = useLiveFlow(clock, [0], { box, speed: 0.5, autoplay: false });
  const T = TABLE_3_5_1, t = live.s[0] % 0.8, a = legAngles(t);
  const right = theme.series[0], left = theme.series[1];
  const { boxRef: manBox, canvasRef: manCanvas } = useCanvas(220, (ctx, w, h) => {
    const cx = w / 2, cy = h * 0.46, S = h * 0.5;
    const px = (p: [number, number]): [number, number] => [cx + p[0] * S, cy - p[1] * S];
    const leg = (thigh: number, knee: number, color: string) => {
      const L = legPoints(thigh, knee);
      ctx.strokeStyle = color; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      polyline(ctx, [[cx, cy], px(L.knee), px(L.ankle)]); ctx.stroke();
      const [ax, ay] = px(L.ankle), b = ((thigh - (180 - knee)) * Math.PI) / 180;
      // A foot, at right angles to the shank
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + 0.13 * S * Math.cos(b), ay + 0.13 * S * Math.sin(b)); ctx.stroke();
    };
    leg(a.x, a.z, left);
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx, cy - 0.55 * S); ctx.stroke();
    dot(ctx, cx, cy - 0.7 * S, 0.11 * S, theme.surface2, theme.text2);
    leg(a.w, a.y, right);
    // An arrow for "forward"
    ctx.strokeStyle = theme.muted; ctx.fillStyle = theme.muted; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(w - 54, 16); ctx.lineTo(w - 18, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - 12, 16); ctx.lineTo(w - 20, 12); ctx.lineTo(w - 20, 20); ctx.closePath(); ctx.fill();
    ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText('forward', w - 60, 16);
  }, [a.w, a.x, a.y, a.z, theme]);
  const { boxRef: dialsBox, canvasRef: dialsCanvas } = useCanvas(220, (ctx, w, h) => {
    const x = linear(0, 0.8, PAD.l, w - PAD.r), y = linear(-60, 200, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [0, 0.8], [-60, 200], 'time (s)', 'angle (degrees)');
    const row = (v: number[], color: string, dash: number[]) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1.8; ctx.setLineDash(dash);
      polyline(ctx, v.map((d, k): [number, number] => [x(k * T.dt), y(d)])); ctx.stroke(); ctx.setLineDash([]);
      v.forEach((d, k) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x(k * T.dt), y(d), 2.6, 0, 2 * Math.PI); ctx.fill(); });
    };
    row(T.w, right, []); row(T.y, right, [5, 4]); row(T.x, left, []); row(T.z, left, [5, 4]);
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x(t), PAD.t); ctx.lineTo(x(t), h - PAD.b); ctx.stroke();
  }, [t, theme, right, left]);
  return (
    <Figure wide caption={<>
      The four dials of Ashby's Table 3/5/1, read every tenth of a second (the dots), and the legs they describe. Nothing
      here was added to the table except straight lines between its readings and legs of equal halves.
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The man</h3>
          <div ref={manBox} className="canvas-box"><canvas ref={manCanvas} role="img" aria-label={`A stick figure seen from the side: right thigh ${a.w.toFixed(0)} degrees, left thigh ${a.x.toFixed(0)} degrees`} /></div>
          <p className="xp-panel-caption">
            <span className="xp-panel-controls">
              <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play (half speed)'}</button>
              <label>time <input type="range" min={0} max={0.79} step={0.01} value={t} aria-label="Time in the cycle, seconds"
                onChange={(e) => { live.setPlaying(false); live.set([Number(e.target.value)]); }} style={{ verticalAlign: 'middle', width: 110 }} /> <span className="num">{t.toFixed(2)} s</span></label>
            </span>
            <span className="xp-readout">State now: <b style={{ color: right }}>w {a.w.toFixed(0)}°, y {a.y.toFixed(0)}°</b>; <b style={{ color: left }}>x {a.x.toFixed(0)}°, z {a.z.toFixed(0)}°</b></span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">The four dials against time</h3>
          <div ref={dialsBox} className="canvas-box"><canvas ref={dialsCanvas} role="img" aria-label="The four angles of Table 3/5/1 plotted against time over one cycle of 0.8 seconds" /></div>
          <p className="xp-panel-caption"><span className="legend">
            <span className="chip"><span className="swatch" style={{ background: right }} />right leg (w, y)</span>
            <span className="chip"><span className="swatch" style={{ background: left }} />left leg (x, z)</span>
            <span className="chip">solid: thigh from the vertical; dashed: angle at the knee</span>
          </span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. bicycle and rider: one system, two actions (S. 3/10, 3/11)

/** One action in the diagram of who acts on whom: an arrow that can be shown cut. */
function Cut({ x1, x2, y, on, label, sub, theme, cutColor }: { x1: number; x2: number; y: number; on: boolean; label: string; sub: string; theme: Theme; cutColor: string }) {
  const c = on ? theme.text : theme.mutedMark, dir = Math.sign(x2 - x1);
  return (
    <g>
      <line x1={x1} y1={y} x2={x2 - 8 * dir} y2={y} stroke={c} strokeWidth="2" strokeDasharray={on ? undefined : '3 5'} />
      <path d={`M ${x2} ${y} l ${-9 * dir} -5 v 10 z`} fill={c} />
      {!on && <text x={(x1 + x2) / 2} y={y + 5.5} fontSize="16" textAnchor="middle" fill={cutColor} fontWeight="700">✕</text>}
      <text x={(x1 + x2) / 2} y={y - 10} fontSize="10.5" textAnchor="middle" fill={on ? theme.text2 : theme.muted}>{label}</text>
      <text x={(x1 + x2) / 2} y={y + 19} fontSize="9.5" textAnchor="middle" fill={theme.muted}>{sub}{on ? '' : ' (cut)'}</text>
    </g>
  );
}

export function BicycleFigure({ onFallOpen, onHeld }: { onFallOpen?: () => void; onHeld?: () => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [senses, setSenses] = useState(true);
  const [muscles, setMuscles] = useState(true);
  const [gain, setGain] = useState(BICYCLE.gain);
  // The time at which the reader last changed the loop, so a fall can be timed from the change
  const [changedAt, setChangedAt] = useState(0);
  const params = useMemo(() => ({ ...BICYCLE, senses: senses ? 1 : 0, muscles: muscles ? 1 : 0, gain, rateGain: gain >= 0 ? BICYCLE.rateGain : -BICYCLE.rateGain }), [senses, muscles, gain]);
  const flow = useMemo(() => gustyBicycleFlow(params), [params]);
  const live = useLiveFlow(flow, [0, 0, 0, 0], { box, window: 10, halt: (s) => Math.abs(s[0]) > BICYCLE_FALL });
  const [lean, , bar] = live.s;
  const closed = senses && muscles && gain > 0;
  // Report the two things the text asks the reader to see
  const seen = useRef({ pushed: -1, side: 1 });
  useEffect(() => {
    const m = seen.current;
    if (live.halted && !closed) onFallOpen?.();
    if (!live.halted && closed && m.pushed >= 0 && live.time - m.pushed > 4) { m.pushed = -1; onHeld?.(); }
  });
  const reset = () => { seen.current.pushed = -1; setChangedAt(0); live.set([0, 0, 0, 0]); live.setPlaying(true); };
  const push = () => { const m = seen.current; if (live.halted) return; m.side = -m.side; m.pushed = live.time; live.kick(1, 0.9 * m.side); live.setPlaying(true); };
  const red = theme.series[7], ok = theme.series[2];
  const { boxRef: riderBox, canvasRef: riderCanvas } = useCanvas(210, (ctx, w, h) => {
    const cx = w / 2, gy = h - 26, L = Math.min(h - 70, w / 2 - 22);
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(16, gy); ctx.lineTo(w - 16, gy); ctx.stroke();
    // The limits of the lean
    ctx.strokeStyle = withAlpha(red, 0.6); ctx.lineWidth = 1; ctx.setLineDash([4, 4]);
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.moveTo(cx, gy); ctx.lineTo(cx + sgn * (L + 18) * Math.sin(BICYCLE_FALL), gy - (L + 18) * Math.cos(BICYCLE_FALL)); ctx.stroke(); }
    ctx.setLineDash([]);
    const down = live.halted, ang = down ? Math.sign(lean) * 1.4 : lean;
    const tx = cx + L * Math.sin(ang), ty = gy - L * Math.cos(ang);
    // Wheel (edge on), frame and rider, seen from behind
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx, gy); ctx.lineTo(cx + 0.36 * L * Math.sin(ang), gy - 0.36 * L * Math.cos(ang)); ctx.stroke();
    ctx.strokeStyle = down ? red : theme.accent; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(cx + 0.36 * L * Math.sin(ang), gy - 0.36 * L * Math.cos(ang)); ctx.lineTo(tx, ty); ctx.stroke();
    // Handlebar: its ends swing as the front wheel is turned
    const hx = cx + 0.62 * L * Math.sin(ang), hy = gy - 0.62 * L * Math.cos(ang), turn = Math.max(-1, Math.min(1, bar * 2.5));
    ctx.strokeStyle = theme.text; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx - 20 * Math.cos(ang), hy - 20 * Math.sin(ang) + 7 * turn); ctx.lineTo(hx + 20 * Math.cos(ang), hy + 20 * Math.sin(ang) - 7 * turn); ctx.stroke();
    dot(ctx, tx, ty, 10, down ? red : theme.accent, theme.surface);
    if (down) { ctx.fillStyle = red; ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText('fallen', cx, 16); }
  }, [lean, bar, live.halted, theme, red]);
  const { boxRef: traceBox, canvasRef: traceCanvas } = useCanvas(210, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), t0 = t1 - live.window, hst = live.hist;
    const x = linear(t0, t1, PAD.l, w - PAD.r), y = linear(-45, 45, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [Math.ceil(t0), Math.floor(t1)], [-45, 45], 'time (s)', 'degrees');
    ctx.fillStyle = withAlpha(red, 0.12);
    ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, y(LIMIT) - PAD.t); ctx.fillRect(PAD.l, y(-LIMIT), w - PAD.l - PAD.r, h - PAD.b - y(-LIMIT));
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1.5; polyline(ctx, hst.t.map((t, k): [number, number] => [x(t), y(hst.s[2][k] * DEG)])); ctx.stroke();
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2.2; polyline(ctx, hst.t.map((t, k): [number, number] => [x(t), y(hst.s[0][k] * DEG)])); ctx.stroke();
    ctx.restore();
  }, [live.time, live.hist, theme, red]);
  return (
    <Figure wide caption={<>
      A rider balancing on a bicycle in a gusty wind, seen from behind. Ashby pictures the road as a moving band under the
      wheels, so the rider stays in view. The bicycle counts as fallen when it leans past {LIMIT.toFixed(0)}°.
    </>}>
      <div ref={box} className="xp-fig-grid three">
        <div>
          <h3 className="xp-panel-title">Rider and bicycle</h3>
          <div ref={riderBox} className="canvas-box"><canvas ref={riderCanvas} role="img" aria-label={live.halted ? 'The bicycle has fallen' : `The bicycle leans ${(lean * DEG).toFixed(0)} degrees`} /></div>
          <p className="xp-panel-caption">
            <span className="xp-panel-controls">
              <button className="btn small" onClick={push} disabled={live.halted}>Push the rider sideways</button>
              <button className="btn small" onClick={reset}>Stand it up again</button>
            </span>
            <span className="xp-readout" aria-live="polite">{live.halted ? <b style={{ color: red }}>Fallen {(live.time - changedAt).toFixed(1)} s after {changedAt > 0 ? 'the change' : 'the start'}.</b> : <>Lean <b>{(lean * DEG).toFixed(1)}°</b>, front wheel turned <b>{(bar * DEG).toFixed(1)}°</b></>}</span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">Who acts on whom</h3>
          <svg viewBox="0 0 240 170" role="img" style={{ width: '100%', display: 'block' }}
            aria-label={`Two boxes, rider and bicycle. The arrow from bicycle to rider (balance organs) is ${senses ? 'intact' : 'cut'}; the arrow from rider to bicycle (hands) is ${muscles ? 'intact' : 'cut'}`}>
            <rect x="4" y="24" width="64" height="122" rx="8" fill={theme.surface2} stroke={theme.axis} />
            <text x="36" y="82" fontSize="12" textAnchor="middle" fill={theme.text} fontWeight="600">Rider</text>
            <text x="36" y="97" fontSize="9.5" textAnchor="middle" fill={theme.muted}>organism</text>
            <rect x="172" y="24" width="64" height="122" rx="8" fill={theme.surface2} stroke={theme.axis} />
            <text x="204" y="82" fontSize="12" textAnchor="middle" fill={theme.text} fontWeight="600">Bicycle</text>
            <text x="204" y="97" fontSize="9.5" textAnchor="middle" fill={theme.muted}>environment</text>
            <Cut x1={70} x2={170} y={50} on={muscles} label="hands" sub="turn the front wheel" theme={theme} cutColor={red} />
            <Cut x1={170} x2={70} y={120} on={senses} label="organs of balance" sub="report the lean" theme={theme} cutColor={red} />
          </svg>
          <p className="xp-panel-caption">
            <span className="xp-panel-controls">
              <label><input type="checkbox" checked={senses} onChange={(e) => { setSenses(e.target.checked); setChangedAt(live.time); }} /> the rider feels the lean</label>
              <label><input type="checkbox" checked={muscles} onChange={(e) => { setMuscles(e.target.checked); setChangedAt(live.time); }} /> the hands can move</label>
            </span>
            <span>The rider turns the front wheel <Scrub value={gain} onChange={(v) => { setGain(v); setChangedAt(live.time); }} min={-2} max={4} step={0.1} label="degrees of steering per degree of lean" />° toward
              the fall for each degree of lean{gain < 0 ? ' (a negative number: away from the fall)' : ''}.</span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">Lean and steering against time</h3>
          <div ref={traceBox} className="canvas-box"><canvas ref={traceCanvas} role="img" aria-label="The bicycle's lean and the angle of the front wheel plotted against time, with the limits of the lean shaded" /></div>
          <p className="xp-panel-caption"><span className="legend">
            <span className="chip"><span className="swatch" style={{ background: theme.accent }} />lean</span>
            <span className="chip"><span className="swatch" style={{ background: theme.text }} />front wheel</span>
            <span className="chip"><span className="swatch" style={{ background: withAlpha(red, 0.3) }} />beyond the limits</span>
          </span>
          <span style={{ color: closed ? ok : red }}>{closed ? 'Both actions intact: a loop.' : gain <= 0 && senses && muscles ? 'A loop, but turned the wrong way.' : 'One action cut: no loop.'}</span></p>
        </div>
      </div>
    </Figure>
  );
}

export function BicycleGoals({ fellOpen, held }: { fellOpen: boolean; held: boolean }) {
  return (
    <>
      <Goal done={held}>With both actions intact, push the rider and watch the lean come back.</Goal>
      <Goal done={fellOpen}>Cut either action (or set the steering to zero or below) and see how long the bicycle stays up.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 8. survival: a line that stays within the limits (S. 3/14, 3/15)

const RATE = 10;
const GRID: [number, number][] = [];
for (let a = -45; a <= 45; a += 15) for (const r of [-8, -4, 0, 4, 8]) GRID.push([a, r]);

export function SurvivalFigure({ onCount }: { onCount?: (stay: number, leave: number) => void }) {
  const theme = useTheme();
  const [attends, setAttends] = useState(true);
  const [starts, setStarts] = useState<[number, number][]>([]);
  const [whole, setWhole] = useState(false);
  const flow = useMemo(() => bicyclePlaneFlow({ ...BICYCLE, senses: attends ? 1 : 0 }), [attends]);
  const run = (s: [number, number]) => lineWithinLimits(flow, [s[0] / DEG, s[1]], 0, BICYCLE_FALL, 0.01, 4);
  const lines = useMemo(() => starts.map(run), [starts, flow]); // eslint-disable-line react-hooks/exhaustive-deps
  const grid = useMemo(() => (whole ? GRID.filter((s) => Math.abs(s[0]) <= LIMIT).map(run) : []), [whole, flow]); // eslint-disable-line react-hooks/exhaustive-deps
  const stay = lines.filter((l) => !l.left).length, leave = lines.length - stay;
  useEffect(() => { onCount?.(stay, leave); }, [stay, leave, onCount]);
  const good = theme.series[2], bad = theme.series[7];
  const scale = useRef<{ x: ReturnType<typeof linear>; y: ReturnType<typeof linear> } | null>(null);
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(380, Math.max(260, w * 0.7)), (ctx, w, h) => {
    const x = linear(-50, 50, PAD.l, w - PAD.r), y = linear(-RATE, RATE, h - PAD.b, PAD.t);
    scale.current = { x, y };
    frame(ctx, theme, w, h, x, y, [-50, 50], [-RATE, RATE], 'lean (degrees)', 'rate of leaning (rad/s)');
    ctx.fillStyle = withAlpha(bad, 0.13);
    ctx.fillRect(PAD.l, PAD.t, x(-LIMIT) - PAD.l, h - PAD.t - PAD.b); ctx.fillRect(x(LIMIT), PAD.t, w - PAD.r - x(LIMIT), h - PAD.t - PAD.b);
    ctx.strokeStyle = bad; ctx.lineWidth = 1.5;
    for (const v of [-LIMIT, LIMIT]) { ctx.beginPath(); ctx.moveTo(x(v), PAD.t); ctx.lineTo(x(v), h - PAD.b); ctx.stroke(); }
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    const draw = (l: { line: number[][]; left: boolean }, alpha: number, width: number) => {
      const pts = l.line.map((s): [number, number] => [x(s[0] * DEG), y(s[1])]), c = withAlpha(l.left ? bad : good, alpha);
      ctx.strokeStyle = c; ctx.lineWidth = width; polyline(ctx, pts); ctx.stroke();
      // An arrow-head a little way along, where the line is still moving fast enough to show a direction
      const k = Math.min(pts.length - 1, 12);
      if (k > 1) {
        const [ax, ay] = pts[k - 1], [bx, by] = pts[k], g = Math.atan2(by - ay, bx - ax);
        ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(bx, by);
        ctx.lineTo(bx - 8 * Math.cos(g - 0.4), by - 8 * Math.sin(g - 0.4)); ctx.lineTo(bx - 8 * Math.cos(g + 0.4), by - 8 * Math.sin(g + 0.4)); ctx.closePath(); ctx.fill();
      }
    };
    for (const l of grid) draw(l, 0.45, 1.2);
    for (const l of lines) draw(l, 1, 2);
    for (const s of starts) dot(ctx, x(s[0]), y(s[1]), 4, theme.accent, theme.surface);
    ctx.restore();
    dot(ctx, x(0), y(0), 4, theme.text, theme.surface);
  }, [lines, grid, starts, theme, good, bad]);
  return (
    <Figure caption={<>
      The field of the bicycle and rider. Click to start the system in a state; each line is followed for four seconds or
      until the lean passes its limit.{' '}
      <label><input type="checkbox" checked={attends} onChange={(e) => setAttends(e.target.checked)} /> the rider feels the lean</label>{' '}
      <label><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> fill in the field</label>{' '}
      <button className="btn small" onClick={() => setStarts([])} disabled={!starts.length}>Clear</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Your lines: <b style={{ color: good }} className="num">{stay}</b> stay within the limits, <b style={{ color: bad }} className="num">{leave}</b> leave.
      </span>
    </>}>
      <div ref={boxRef} className="canvas-box">
        <canvas ref={canvasRef} role="img" style={{ cursor: 'crosshair' }}
          aria-label={`The plane of lean and rate of leaning with the limits of the lean marked: ${stay} lines stay inside, ${leave} leave`}
          onClick={(e) => {
            const sc = scale.current; if (!sc) return;
            const r = e.currentTarget.getBoundingClientRect(), a = sc.x.invert(e.clientX - r.left), v = sc.y.invert(e.clientY - r.top);
            if (Math.abs(a) > LIMIT || Math.abs(v) > RATE) return;
            setStarts((s) => [...s.slice(-29), [a, v]]);
          }} />
      </div>
    </Figure>
  );
}
