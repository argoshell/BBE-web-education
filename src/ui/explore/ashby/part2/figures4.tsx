// Figures for chapter 4 of the Design for a Brain walkthrough: the ball on the corrugated surface and stable regions,
// the cube's field, the governor as a ring with links that can be reversed, finding the diagram of immediate effects
// by experiment, the thermostat that follows its setting, and two stable systems joined.

import { useEffect, useMemo, useRef, useState } from 'react';
import { lineOfBehaviour, type Flow } from '../../../../sim/analysis/ashby';
import {
  cubeLine, cubeTippingPush, GOVERNOR, governorFlow, governorStable, immediateEffect, intervalStable, joinedFlow, joinedStable, surfaceFlow, surfaceHeight,
  THERMOSTAT, thermostatFlow, type CubeLine,
} from '../../../../sim/analysis/ashby2';
import { useCanvas } from '../../../hooks/useCanvas';
import { linear } from '../../../plot';
import { useTheme, withAlpha, type Theme } from '../../../theme';
import { dot, polyline } from '../../ctrnn/draw';
import { Figure, Scrub } from '../../widgets';
import { arrowHead, drawTraces, type Scale } from '../plotDraw';
import { FieldPlane, type PlaneLine } from '../plots';
import { useLiveFlow } from '../useLiveFlow';

const DEG = 180 / Math.PI;
const clock: Flow = (_s, out) => { out[0] = 1; };

// ------------------------------------------------------------------ 0. the corrugated surface and its regions (S. 4/3, 4/4, 4/8)

const X0 = -1.5, X1 = 3.5;

export function RegionFigure({ onVerdict }: { onVerdict?: (v: { stable: boolean; ridge: boolean; trough: boolean }) => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [a, setA] = useState(0.4);
  const [b, setB] = useState(1.6);
  const live = useLiveFlow(surfaceFlow, [0.9], { box, speed: 1.5, window: 4 });
  const x0 = live.s[0];
  const lo = Math.min(a, b), hi = Math.max(a, b), stable = intervalStable(surfaceFlow, lo, hi);
  // Which end lines of behaviour leave by
  const leaves = useMemo(() => { const o = new Float64Array(1); surfaceFlow([lo], o); const low = o[0] < -1e-12; surfaceFlow([hi], o); return { low, high: o[0] > 1e-12 }; }, [lo, hi]);
  const ridge = [-1, 1, 3].some((r) => r > lo && r < hi), trough = [0, 2].some((r) => r > lo && r < hi);
  useEffect(() => { onVerdict?.({ stable, ridge, trough }); }, [stable, ridge, trough, onVerdict]);
  const scale = useRef<Scale | null>(null);
  const good = theme.series[2], bad = theme.series[7];
  const { boxRef, canvasRef } = useCanvas(250, (ctx, w, h) => {
    const x = linear(X0, X1, 14, w - 14), top = 16, base = 150, y = (v: number) => base - v * (base - top - 26), axis = h - 44;
    scale.current = x;
    // The region, through surface and axis
    ctx.fillStyle = withAlpha(stable ? good : bad, 0.14); ctx.fillRect(x(lo), top - 6, x(hi) - x(lo), axis + 14 - top);
    ctx.strokeStyle = stable ? good : bad; ctx.lineWidth = 1.5;
    for (const v of [lo, hi]) { ctx.beginPath(); ctx.moveTo(x(v), top - 6); ctx.lineTo(x(v), axis + 8); ctx.stroke(); }
    // The surface
    const pts: [number, number][] = [];
    for (let v = X0; v <= X1 + 1e-9; v += 0.02) pts.push([x(v), y(surfaceHeight(v))]);
    ctx.beginPath(); ctx.moveTo(x(X0), base + 14); for (const [px, py] of pts) ctx.lineTo(px, py); ctx.lineTo(x(X1), base + 14); ctx.closePath();
    ctx.fillStyle = theme.surface2; ctx.fill();
    ctx.strokeStyle = theme.text2; ctx.lineWidth = 2; polyline(ctx, pts); ctx.stroke();
    ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = theme.text2;
    for (const t of [0, 2]) ctx.fillText('A', x(t), y(0) + 4);
    ctx.textBaseline = 'bottom';
    for (const r of [-1, 1, 3]) ctx.fillText('B', x(r), y(1) - 10);
    // The ball
    dot(ctx, x(x0), y(surfaceHeight(x0)) - 9, 8, theme.accent, theme.surface);
    // The field of the one variable: which way the state moves from each place
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x(X0), axis); ctx.lineTo(x(X1), axis); ctx.stroke();
    const out = new Float64Array(1);
    for (let v = X0 + 0.125; v < X1; v += 0.25) {
      surfaceFlow([v], out);
      if (Math.abs(out[0]) < 0.05) continue;
      const len = 5 + 9 * Math.abs(out[0]), d = Math.sign(out[0]), c = theme.text;
      ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x(v) - (d * len) / 2, axis - 10); ctx.lineTo(x(v) + (d * len) / 2, axis - 10); ctx.stroke();
      arrowHead(ctx, x(v), axis - 10, x(v) + (d * len) / 2 + d * 3, axis - 10, c, 6);
    }
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
    for (let t = -1; t <= 3; t++) { ctx.fillText(String(t), x(t), axis + 4); ctx.beginPath(); ctx.moveTo(x(t), axis - 3); ctx.lineTo(x(t), axis + 3); ctx.strokeStyle = theme.axis; ctx.stroke(); }
    ctx.textAlign = 'right'; ctx.fillText('distance of the ball across the surface', x(X1), axis + 20);
    dot(ctx, x(x0), axis, 4, theme.accent, theme.surface);
  }, [x0, lo, hi, stable, theme, good, bad]);
  return (
    <Figure caption={<>
      A ball on a corrugated surface, with enough friction that it creeps downhill and never coasts. Under the surface
      is the field of its one variable. Click to put the ball somewhere. The marked region runs from{' '}
      <Scrub value={a} onChange={setA} min={-1.4} max={3.4} step={0.1} label="one end of the region" /> to{' '}
      <Scrub value={b} onChange={setB} min={-1.4} max={3.4} step={0.1} label="the other end of the region" />.
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {stable
          ? <><b style={{ color: good }}>A stable region:</b> every line of behaviour that starts inside it stays inside it{ridge ? ', though they do not all end in the same place' : ''}.</>
          : <><b style={{ color: bad }}>Not a stable region:</b> lines of behaviour leave it at {leaves.low && leaves.high ? 'both ends' : leaves.low ? 'its lower end' : 'its upper end'}.</>}
      </span>
    </>}>
      <div ref={box}>
        <div ref={boxRef} className="canvas-box">
          <canvas ref={canvasRef} role="img" style={{ cursor: 'crosshair' }}
            aria-label={`A ball at ${x0.toFixed(1)} on a corrugated surface with troughs at 0 and 2 and ridges at minus 1, 1 and 3; the region from ${lo.toFixed(1)} to ${hi.toFixed(1)} is ${stable ? 'stable' : 'not stable'}`}
            onClick={(e) => { const sc = scale.current; if (!sc) return; const r = e.currentTarget.getBoundingClientRect(); live.set([Math.max(X0 + 0.05, Math.min(X1 - 0.05, sc.invert(e.clientX - r.left)))]); live.setPlaying(true); }} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 1. the cube and its field (S. 4/5, Figure 4/5/1)

const cubeKind = (l: CubeLine): PlaneLine => ({ line: l.line, kind: l.end === 'over' ? 'leave' : 'stay' });
const CUBE_DT = 0.01;

function cubeOverlay(ctx: CanvasRenderingContext2D, x: Scale, y: Scale, theme: Theme) {
  ctx.strokeStyle = theme.muted; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
  for (const v of [-45, 45]) { ctx.beginPath(); ctx.moveTo(x(v), y(-5)); ctx.lineTo(x(v), y(5)); ctx.stroke(); }
  ctx.setLineDash([]);
}

export function CubeFigure({ onCount }: { onCount?: (rest: number, over: number) => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [runs, setRuns] = useState<{ start: [number, number]; run: CubeLine }[]>(() => [{ start: [30, 0], run: cubeLine(30 / DEG, 0, CUBE_DT) }]);
  const [whole, setWhole] = useState(false);
  const live = useLiveFlow(clock, [0], { box, speed: 0.6, halt: (s) => s[0] > 6.2 });
  const cur = runs[runs.length - 1].run, k = Math.min(cur.line.length - 1, Math.floor(live.s[0] / CUBE_DT)), [x, y] = cur.line[k];
  const lines = useMemo(() => runs.map((r) => cubeKind(r.run)), [runs]);
  const starts = useMemo(() => runs.map((r) => r.start), [runs]);
  const faint = useMemo(() => {
    if (!whole) return [];
    const out: PlaneLine[] = [];
    // Pushes from rest of every size, both ways, and cubes let go beyond the balance point
    for (const v of [0.8, 1.6, 2.3, 3, 3.8, 4.6]) for (const d of [-1, 1]) out.push(cubeKind(cubeLine(0, d * v, CUBE_DT)));
    for (const a of [50, 60]) for (const d of [-1, 1]) out.push(cubeKind(cubeLine((d * a) / DEG, 0, CUBE_DT)));
    for (const v of [3.2, 4.2]) for (const d of [-1, 1]) out.push(cubeKind(cubeLine((-d * 66) / DEG, d * v, CUBE_DT)));
    return out;
  }, [whole]);
  const rest = runs.filter((r) => r.run.end !== 'over').length, over = runs.length - rest;
  useEffect(() => { onCount?.(rest, over); }, [rest, over, onCount]);
  const start = (ax: number, ay: number) => { setRuns((r) => [...r.slice(-19), { start: [ax, ay], run: cubeLine(ax / DEG, ay, CUBE_DT) }]); live.set([0]); live.setPlaying(true); };
  const { boxRef: cubeBox, canvasRef: cubeCanvas } = useCanvas(200, (ctx, w, h) => {
    const S = Math.min(90, w * 0.32), gy = h - 30, cx = w / 2;
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(10, gy); ctx.lineTo(w - 10, gy); ctx.stroke();
    // Positive x: the cube stands on its right-hand lower edge and leans that way
    const side = x !== 0 ? Math.sign(x) : 1, px = cx + (side * S) / 2, a = x;
    const corner = (u: number, v: number): [number, number] => [px + u * Math.cos(a) + v * Math.sin(a), gy + u * Math.sin(a) - v * Math.cos(a)];
    const c = [corner(0, 0), corner(-side * S, 0), corner(-side * S, S), corner(0, S)];
    ctx.fillStyle = withAlpha(theme.accent, 0.18); ctx.strokeStyle = theme.accent; ctx.lineWidth = 2;
    ctx.beginPath(); c.forEach(([ux, uy], i) => (i ? ctx.lineTo(ux, uy) : ctx.moveTo(ux, uy))); ctx.closePath(); ctx.fill(); ctx.stroke();
    // The face it rests on, drawn heavier, as in Ashby's figure
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(c[0][0], c[0][1]); ctx.lineTo(c[1][0], c[1][1]); ctx.stroke();
  }, [x, theme]);
  const state: [number, number] = [x * DEG, y];
  return (
    <Figure wide caption={<>
      A cube one metre on a side that does not bounce. Each click in the panel <i>Its field</i> puts the cube in that
      state and lets it go. Lines so far: <b className="num" style={{ color: theme.series[2] }}>{rest}</b> end at rest on the same
      face, <b className="num" style={{ color: theme.series[7] }}>{over}</b> go over onto another.
    </>}>
      <div ref={box} className="xp-fig-grid side">
        <div>
          <h3 className="xp-panel-title">The cube</h3>
          <div ref={cubeBox} className="canvas-box"><canvas ref={cubeCanvas} role="img" aria-label={`A cube tilted ${(x * DEG).toFixed(0)} degrees on one edge`} /></div>
          <p className="xp-panel-caption">
            <span className="xp-readout">State now: tilt <b>{(x * DEG).toFixed(0)}°</b>, rate <b>{y.toFixed(1)} rad/s</b></span>
            <span className="xp-panel-controls">
              <button className="btn small" onClick={() => start(30, 0)}>Tilt 30° and let go</button>
              <button className="btn small" onClick={() => start(0, 2)}>Push it gently</button>
              <button className="btn small" onClick={() => start(0, 3)}>Push it hard</button>
            </span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">Its field</h3>
          <FieldPlane lines={lines} faint={faint} starts={starts} marker={state} xr={[-70, 70]} yr={[-5, 5]} unit={[DEG, 1]}
            xLabel="angle of the face to the ground (degrees)" yLabel="rate of change (rad/s)" overlay={cubeOverlay} onPick={start}
            label={`The cube's field: ${rest} lines end at rest, ${over} go over. Dotted lines mark the tilt of 45 degrees at which it balances on an edge.`} />
          <p className="xp-panel-caption">
            <span className="xp-panel-controls">
              <label><input type="checkbox" checked={whole} onChange={(e) => setWhole(e.target.checked)} /> fill in the field</label>
              <button className="btn small" onClick={() => setRuns((r) => r.slice(-1))} disabled={runs.length < 2}>Clear</button>
            </span>
            <span>The dotted lines are the tilts at which the cube balances on an edge. A push of {cubeTippingPush().toFixed(1)} rad/s from rest just carries it there.</span>
          </p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. the governor as a ring (S. 4/1, 4/5, 4/12, 4/14, 4/18, 4/19)

const GOV_NAMES = ['speed of the engine', 'distance between the weights', 'flow of steam'];
const GOV_SHORT = ['speed', 'weights', 'steam'];
const LINK_NAMES = ['speed → weights', 'weights → steam', 'steam → speed'];
const NODES: [number, number][] = [[120, 30], [205, 150], [35, 150]];
const govColor = (theme: Theme, i: number) => theme.series[[0, 1, 4][i]];

function Ring({ theme, arrows, reversed }: { theme: Theme; arrows: boolean[][]; reversed?: boolean[] }) {
  return (
    <svg viewBox="0 0 240 190" role="img" style={{ width: '100%', maxWidth: 300, display: 'block', margin: '0 auto' }}
      aria-label={`Diagram of immediate effects: ${arrows.flatMap((row, i) => row.map((on, j) => (on ? `${GOV_SHORT[i]} acts on ${GOV_SHORT[j]}` : ''))).filter(Boolean).join('; ') || 'no arrows yet'}`}>
      {arrows.flatMap((row, i) => row.map((on, j) => {
        if (!on) return null;
        const [ax, ay] = NODES[i], [bx, by] = NODES[j], d = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / d, uy = (by - ay) / d;
        // Offset sideways so that arrows in both directions between two variables would not overlap
        const ox = -uy * 5, oy = ux * 5, x1 = ax + ux * 30 + ox, y1 = ay + uy * 30 + oy, x2 = bx - ux * 30 + ox, y2 = by - uy * 30 + oy;
        const rev = reversed?.[i] && j === (i + 1) % 3, c = rev ? theme.series[7] : theme.text;
        return (
          <g key={`${i}${j}`}>
            <line x1={x1} y1={y1} x2={x2 - ux * 8} y2={y2 - uy * 8} stroke={c} strokeWidth="2" strokeDasharray={rev ? '5 4' : undefined} />
            <path d={`M ${x2} ${y2} L ${x2 - ux * 10 - uy * 5} ${y2 - uy * 10 + ux * 5} L ${x2 - ux * 10 + uy * 5} ${y2 - uy * 10 - ux * 5} Z`} fill={c} />
          </g>
        );
      }))}
      {NODES.map(([nx, ny], i) => (
        <g key={i}>
          <circle cx={nx} cy={ny} r="26" fill={theme.surface2} stroke={govColor(theme, i)} strokeWidth="2.5" />
          <text x={nx} y={ny + 4} fontSize="11.5" textAnchor="middle" fill={theme.text} fontWeight="600">{GOV_SHORT[i]}</text>
        </g>
      ))}
    </svg>
  );
}

const RING_ARROWS = [[false, true, false], [false, false, true], [true, false, false]];

export function GovernorFigure({ onSeen }: { onSeen?: (v: 'runaway' | 'hunting') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [links, setLinks] = useState<[number, number, number]>([1, 1, 1]);
  const [strength, setStrength] = useState(GOVERNOR.strength);
  const params = useMemo(() => ({ strength, links }), [strength, links]);
  const flow = useMemo(() => governorFlow(params), [params]);
  const live = useLiveFlow(flow, [1, 0, 0], { box, window: 16, speed: 2, halt: (s) => Math.abs(s[0]) > 5 || Math.abs(s[1]) > 5 || Math.abs(s[2]) > 5 });
  const stable = governorStable(params), nReversed = links.filter((l) => l < 0).length;
  const size = Math.max(Math.abs(live.s[0]), Math.abs(live.s[1]), Math.abs(live.s[2]));
  const halted = live.halted;
  useEffect(() => {
    if (!halted || stable) return;
    if (nReversed % 2 === 1) onSeen?.('runaway');
    else if (nReversed === 0) onSeen?.('hunting');
  }, [halted, stable, nReversed, onSeen]);
  const push = () => { live.set([1, 0, 0]); live.setPlaying(true); };
  // A change to the machine starts a fresh trial from the same small disturbance
  const flip = (i: number) => { const next = [...links] as [number, number, number]; next[i] = -next[i]; setLinks(next); push(); };
  const restrength = (v: number) => { setStrength(v); if (halted || size < 0.05) push(); };
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawTraces(ctx, theme, w, h, [t1 - live.window, t1], [-3, 3], [0, 1, 2].map((i) => ({ t: hst.t, v: hst.s[i], color: govColor(theme, i), width: i === 0 ? 2.4 : 1.8 })), {
      yLabel: 'departure from the usual value', marks: [{ at: 0, color: theme.axis }],
    });
  }, [live.time, live.hist, theme]);
  const bad = theme.series[7], good = theme.series[2];
  return (
    <Figure wide caption={<>
      Watt's governor as three variables in a ring. The engine has just been made to run faster than usual; each
      variable is drawn as its departure from its usual value.
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Who acts on whom</h3>
          <Ring theme={theme} arrows={RING_ARROWS} reversed={links.map((l) => l < 0)} />
          <p className="xp-panel-caption">
            <span>Assemble each link as designed or backwards:</span>
            <span className="xp-panel-controls">
              {LINK_NAMES.map((n, i) => <label key={n}><input type="checkbox" checked={links[i] < 0} onChange={() => flip(i)} /> {n} backwards</label>)}
            </span>
            <span>A change comes back from one trip round the ring <Scrub value={strength} onChange={restrength} min={0.5} max={12} step={0.5} label="how strongly a change is passed round the ring" /> times
              as large{nReversed % 2 ? ', and the same way round' : ', and reversed'}.</span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">The three variables against time</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Speed, weight separation and steam flow against time" /></div>
          <p className="xp-panel-caption">
            <span className="legend">{GOV_NAMES.map((n, i) => <span key={n} className="chip"><span className="swatch" style={{ background: govColor(theme, i) }} />{n}</span>)}</span>
            <span className="xp-panel-controls"><button className="btn small" onClick={push}>Speed the engine up again</button></span>
            <span aria-live="polite" style={{ color: live.halted ? bad : stable ? good : bad }}>
              {live.halted ? (nReversed % 2 ? 'Runaway: each trip round the ring made the departure larger.' : 'Hunting: each correction overshot further than the last.')
                : stable ? 'The disturbance dies away.' : 'The disturbance is growing.'}
            </span>
          </p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. finding the arrows by experiment (S. 4/12)

export function ArrowsFigure({ onTested }: { onTested?: (n: number) => void }) {
  const theme = useTheme();
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(1);
  // What each experiment done so far found: the first one is on the bench when the figure opens
  const [tested, setTested] = useState<Record<string, boolean>>(() => ({ '01': immediateEffect(GOVERNOR, 0, 1).differs }));
  const third = 3 - from - to;
  const result = useMemo(() => immediateEffect(GOVERNOR, from, to), [from, to]);
  const n = Object.keys(tested).length;
  useEffect(() => { onTested?.(n); }, [n, onTested]);
  const arrows = [0, 1, 2].map((i) => [0, 1, 2].map((j) => !!tested[`${i}${j}`]));
  const c = govColor(theme, to);
  const { boxRef, canvasRef } = useCanvas(200, (ctx, w, h) => {
    const t = result.runs[0].map((_, k) => k * 0.02);
    drawTraces(ctx, theme, w, h, [0, 4], [-1.6, 1.6], [
      { t, v: result.runs[0], color: c, width: 2.4 },
      { t, v: result.runs[1], color: c, width: 2.4, dash: [6, 4] },
    ], { yLabel: GOV_SHORT[to], marks: [{ at: 0, color: theme.axis }] });
  }, [result, theme, c, to]);
  const pick = (which: 'from' | 'to', i: number) => {
    const f = which === 'from' ? i : i === from ? (i + 2) % 3 : from, t = which === 'to' ? i : i === to ? (i + 1) % 3 : to;
    setFrom(f); setTo(t);
    setTested((was) => ({ ...was, [`${f}${t}`]: immediateEffect(GOVERNOR, f, t).differs }));
  };
  return (
    <Figure wide caption={<>
      The experiment of S. 4/12, on the governor with its case shut. Tested so far: <b className="num">{n}</b> of the 6 pairs.
    </>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">One experiment</h3>
          <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`${GOV_SHORT[to]} against time for two starting values of ${GOV_SHORT[from]}: the records ${result.differs ? 'differ' : 'are identical'}`} /></div>
          <p className="xp-panel-caption">
            <span className="xp-panel-controls" role="group" aria-label="Variable started at two different values">Start
              {GOV_SHORT.map((g, i) => <button key={g} className="btn small" aria-pressed={from === i} onClick={() => pick('from', i)}>{g}</button>)} high, then low;</span>
            <span className="xp-panel-controls" role="group" aria-label="Variable watched">watch
              {GOV_SHORT.map((g, i) => <button key={g} className="btn small" aria-pressed={to === i} onClick={() => pick('to', i)}>{g}</button>)}</span>
            <span>The {GOV_SHORT[third]} is held fixed throughout. Solid: {GOV_SHORT[from]} started high. Dashed: started low.</span>
            <span aria-live="polite"><b>{result.differs
              ? `The two records differ: ${GOV_SHORT[from]} has an immediate effect on ${GOV_SHORT[to]}.`
              : `The two records are the same: ${GOV_SHORT[from]} has no immediate effect on ${GOV_SHORT[to]}.`}</b></span>
          </p>
        </div>
        <div>
          <h3 className="xp-panel-title">The diagram so far</h3>
          <Ring theme={theme} arrows={arrows} />
          <p className="xp-panel-caption"><span>An arrow is drawn for each pair whose records differed.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. the thermostat follows its setting (S. 4/6, 4/7, 4/10, 4/16)

export function ThermostatFigure({ onSeen }: { onSeen?: (v: 'followed' | 'extreme') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [setting, setSetting] = useState(THERMOSTAT.setting);
  const [reversed, setReversed] = useState(false);
  const params = useMemo(() => ({ ...THERMOSTAT, setting, reversed }), [setting, reversed]);
  const flow = useMemo(() => thermostatFlow(params), [params]);
  const live = useLiveFlow(flow, [37, 17, 37], { box, window: 40, speed: 5, dt: 0.01 });
  // The setting is recorded too, so the broken line shows where it has been
  const settings = useRef<{ t: number[]; v: number[] }>({ t: [0], v: [THERMOSTAT.setting] });
  // Water temperature when the reader first moved the control, until the water has followed it
  const movedFrom = useRef<number | null>(null);
  const T = live.s[0];
  useEffect(() => {
    const rec = settings.current;
    if (live.time < rec.t[rec.t.length - 1]) { rec.t = [live.time]; rec.v = [setting]; }
    else { rec.t.push(live.time); rec.v.push(setting); }
    if (rec.t.length > 4000) { rec.t.splice(0, 2000); rec.v.splice(0, 2000); }
    if (!reversed && movedFrom.current !== null && Math.abs(setting - movedFrom.current) >= 5 && Math.abs(T - setting) < 0.8) { movedFrom.current = null; onSeen?.('followed'); }
    if (reversed && (T < 21 || T > 59)) onSeen?.('extreme');
  });
  // Range of the water over the last ten minutes
  const recent = useMemo(() => {
    const h = live.hist; let lo = Infinity, hi = -Infinity;
    for (let k = h.t.length - 1; k >= 0 && h.t[k] > live.time - 10; k--) { lo = Math.min(lo, h.s[0][k]); hi = Math.max(hi, h.s[0][k]); }
    return [lo, hi];
  }, [live.hist, live.time]);
  const temp = theme.series[0], bad = theme.series[7];
  const { boxRef, canvasRef } = useCanvas(240, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist, rec = settings.current;
    drawTraces(ctx, theme, w, h, [t1 - live.window, t1], [15, 65], [
      { t: rec.t, v: rec.v, color: theme.text, width: 1.5, dash: [6, 4] },
      { t: hst.t, v: hst.s[0], color: temp, width: 2.4 },
    ], { yLabel: 'temperature (°C)', xLabel: 'time (minutes)' });
  }, [live.time, live.hist, setting, theme, temp]);
  return (
    <Figure caption={<>
      A water-bath with an on-off heater. The control is set to{' '}
      <Scrub value={setting} onChange={(v) => { if (movedFrom.current === null) movedFrom.current = T; setSetting(v); }} min={25} max={55} step={1} unit="°C" label="the thermostat's setting" />.{' '}
      <button className="btn small" onClick={() => live.kick(0, -6)}>Pour in cold water</button>{' '}
      <label><input type="checkbox" checked={reversed} onChange={(e) => setReversed(e.target.checked)} /> one component put in backwards</label>
      <span className="legend" style={{ marginTop: 4 }}>
        <span className="chip"><span className="swatch" style={{ background: temp }} />temperature of the water</span>
        <span className="chip"><span className="swatch" style={{ background: theme.text, height: 2 }} />control setting (broken line)</span>
      </span>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Over the last ten minutes the water has ranged from <b className="num">{recent[0].toFixed(1)}°</b> to <b className="num">{recent[1].toFixed(1)}°</b>.
        {reversed && (T < 21 || T > 59) && <b style={{ color: bad }}> It has gone as far as it can go: {T > 59 ? 'the heater is on for good' : 'the heater will never come on'}.</b>}
      </span>
    </>}>
      <div ref={box}>
        <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Temperature of the bath against time: now ${T.toFixed(1)} degrees with the control set to ${setting}`} /></div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. two stable systems joined (S. 4/18)

const JOIN_GRID: [number, number][] = [];
for (let k = 0; k < 12; k++) JOIN_GRID.push([1.8 * Math.cos((k * Math.PI) / 6 + 0.26), 1.8 * Math.sin((k * Math.PI) / 6 + 0.26)]);

export function JoinFigure({ onSeen }: { onSeen?: (v: { unstable: boolean; strongStable: boolean }) => void }) {
  const [yOnX, setYOnX] = useState(0);
  const [xOnY, setXOnY] = useState(0);
  const [starts, setStarts] = useState<[number, number][]>([]);
  const stable = joinedStable(yOnX, xOnY);
  const run = useMemo(() => {
    const flow = joinedFlow(yOnX, xOnY);
    return (s: [number, number]): PlaneLine => {
      const line = lineOfBehaviour(flow, s, 0.02, 600);
      const cut = line.findIndex((q) => Math.abs(q[0]) > 2.6 || Math.abs(q[1]) > 2.6);
      return cut < 0 ? { line, kind: 'stay' } : { line: line.slice(0, cut + 1), kind: 'leave' };
    };
  }, [yOnX, xOnY]);
  const lines = useMemo(() => starts.map(run), [starts, run]);
  const faint = useMemo(() => JOIN_GRID.map(run), [run]);
  useEffect(() => { onSeen?.({ unstable: !stable, strongStable: stable && Math.abs(yOnX) >= 2 && Math.abs(xOnY) >= 2 }); }, [stable, yOnX, xOnY, onSeen]);
  const theme = useTheme();
  return (
    <Figure caption={<>
      Two systems of one variable each. Left alone, x returns to zero and so does y. Now join them: y acts on x with
      strength <Scrub value={yOnX} onChange={setYOnX} min={-3} max={3} step={0.1} label="strength of y's action on x" /> and x acts on y with
      strength <Scrub value={xOnY} onChange={setXOnY} min={-3} max={3} step={0.1} label="strength of x's action on y" />. Click to start the pair in a state.{' '}
      <button className="btn small" onClick={() => setStarts([])} disabled={!starts.length}>Clear</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {yOnX === 0 && xOnY === 0 ? 'Not joined: each returns on its own.'
          : stable ? <b style={{ color: theme.series[2] }}>Joined this way the whole is stable.</b>
            : <b style={{ color: theme.series[7] }}>Joined this way the whole is unstable, though neither part has changed.</b>}
      </span>
    </>}>
      <FieldPlane lines={lines} faint={faint} starts={starts} xr={[-2.5, 2.5]} yr={[-2.5, 2.5]} xLabel="x" yLabel="y" height={(w) => Math.min(340, Math.max(250, w * 0.6))}
        onPick={(px, py) => setStarts((s) => [...s.slice(-11), [px, py]])}
        label={`The field of the two systems joined: ${stable ? 'every line runs in to the centre' : 'lines run away from the centre'}`} />
    </Figure>
  );
}
