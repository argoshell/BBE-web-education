// Figures for "A computer as a dynamical system": Euclid's algorithm on the grid of integer pairs, Newton's method on the
// complex plane, and the logistic map read as symbols (Beer 2023, section 2).

import { useMemo, useState } from 'react';
import { euclidOrbit, euclidSteps, gcd, newtonRun, ROOTS, sharedSymbols, symbols, logisticOrbit, type NewtonRun } from '../../../sim/analysis/computer';
import { LineChart } from '../../components/LineChart';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { sequentialRamp, useTheme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

// ------------------------------------------------------------------ Euclid

const N = 60;

export function EuclidFigure() {
  const theme = useTheme();
  const [start, setStart] = useState<[number, number]>([12, 20]);
  const [mode, setMode] = useState<'steps' | 'output'>('steps');
  const [goals, setGoals] = useState({ twelve: false, slowest: false });
  const orbit = useMemo(() => euclidOrbit(start[0], start[1]), [start]);
  const go = (a: number, b: number) => {
    a = Math.max(0, Math.min(N, Math.round(a))); b = Math.max(0, Math.min(N, Math.round(b)));
    if (a === 0 && b === 0) return;
    setStart([a, b]);
    const g = gcd(a, b), s = euclidSteps(a, b);
    setGoals((x) => ({ twelve: x.twelve || (g === 12 && b !== 0), slowest: x.slowest || s >= 9 }));
  };
  const pad = { l: 30, b: 28, t: 8, r: 8 };
  const geom = (w: number, h: number) => {
    const s = Math.min(w - pad.l - pad.r, h - pad.t - pad.b), c = s / (N + 1), x0 = pad.l + (w - pad.l - pad.r - s) / 2;
    return { s, c, x0, y0: pad.t };
  };
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(w, 520), (ctx, w, h) => {
    const { s, c, x0, y0 } = geom(w, h);
    const X = (a: number) => x0 + (a + 0.5) * c, Y = (b: number) => y0 + s - (b + 0.5) * c;
    ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, w, h);
    const ramp = sequentialRamp(theme);
    const px = (k: number) => Math.round(x0 + k * c), py = (k: number) => Math.round(y0 + s - k * c);
    for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) {
      if (a === 0 && b === 0) continue;
      const v = mode === 'steps' ? euclidSteps(a, b) / 9 : Math.log(gcd(a, b)) / Math.log(N);
      ctx.fillStyle = ramp(0.06 + 0.94 * v);
      ctx.fillRect(px(a), py(b + 1), px(a + 1) - px(a), py(b) - py(b + 1));
    }
    // The fixed points: the row b = 0
    ctx.strokeStyle = theme.series[1]; ctx.lineWidth = 2;
    ctx.strokeRect(px(1), py(1), px(N + 1) - px(1), py(0) - py(1));
    // Axes
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const v of [0, 10, 20, 30, 40, 50, 60]) ctx.fillText(String(v), X(v), y0 + s + 4);
    ctx.fillText('a', X(N / 2), y0 + s + 15);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [0, 10, 20, 30, 40, 50, 60]) ctx.fillText(String(v), x0 - 4, Y(v));
    ctx.save(); ctx.translate(9, Y(N / 2)); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('b', 0, 0); ctx.restore();
    // The orbit
    ctx.strokeStyle = theme.surface; ctx.lineWidth = 5; ctx.beginPath();
    orbit.forEach(([a, b], k) => (k ? ctx.lineTo(X(a), Y(b)) : ctx.moveTo(X(a), Y(b))));
    ctx.stroke();
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 2; ctx.stroke();
    orbit.forEach(([a, b], k) => {
      ctx.beginPath(); ctx.arc(X(a), Y(b), k === 0 ? 5 : 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = k === orbit.length - 1 ? theme.series[1] : theme.accent; ctx.fill();
      ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5; ctx.stroke();
    });
  }, [theme, mode, orbit]);
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), { s, c, x0, y0 } = geom(r.width, r.height);
    const a = (e.clientX - r.left - x0) / c - 0.5, b = (y0 + s - (e.clientY - r.top)) / c - 0.5;
    if (a < -0.5 || b < -0.5 || a > N + 0.5 || b > N + 0.5) return;
    go(a, b);
  };
  const end = orbit.at(-1)!;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Every pair of whole numbers (a, b) up to 60 is a state; one step of the rule takes (a, b) to (b, a mod b). The
          states with b = 0 (outlined in orange) are fixed points. Click a state, or set it here: a ={' '}
          <Scrub value={start[0]} min={0} max={N} step={1} digits={0} label="a" onChange={(v) => go(v, start[1])} />, b ={' '}
          <Scrub value={start[1]} min={0} max={N} step={1} digits={0} label="b" onChange={(v) => go(start[0], v)} />.
        </span>
        <div className="xp-controls" role="group" aria-label="Shade the states by">
          Shade each state by:
          <button className="btn small" aria-pressed={mode === 'steps'} onClick={() => setMode('steps')}>steps to a fixed point</button>
          <button className="btn small" aria-pressed={mode === 'output'} onClick={() => setMode('output')}>the fixed point it reaches</button>
        </div>
        <span className="xp-readout num" aria-live="polite">
          {orbit.map(([a, b]) => `(${a}, ${b})`).join(' → ')}: reaches the fixed point ({end[0]}, 0) after <b>{orbit.length - 1}</b> step{orbit.length === 2 ? '' : 's'}.
        </span>
      </div>}>
        <div ref={boxRef} className="canvas-box xc-square">
          <canvas ref={canvasRef} role="img" aria-label="Euclid's algorithm on the grid of pairs of whole numbers" style={{ cursor: 'crosshair' }} onPointerDown={onDown} />
        </div>
      </Figure>
      <Goal done={goals.twelve} hint="Both numbers must be multiples of 12, with no larger common factor, such as 24 and 36. Shading by the fixed point shows where they lie.">
        Start from a state that ends at the fixed point (12, 0).
      </Goal>
      <Goal done={goals.slowest} hint="Shade by steps and look for the most strongly shaded state. Its two numbers are neighbours in the Fibonacci sequence 1, 2, 3, 5, 8, 13, …">
        Find the state in the square that takes the longest to reach a fixed point.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ Newton

const EXTENT = 2, NEWTON_N = 360;

function rgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return [128, 128, 128];
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function NewtonFigure() {
  const theme = useTheme();
  const job = useJob('computer.newton', useMemo(() => ({ n: NEWTON_N, extent: EXTENT }), []));
  const [shade, setShade] = useState(true);
  const [run, setRun] = useState<NewtonRun | null>(null);
  const [slow, setSlow] = useState(false);
  const map = job.value;
  const image = useMemo(() => {
    if (!map || typeof document === 'undefined') return null;
    const cv = document.createElement('canvas');
    cv.width = map.n; cv.height = map.n;
    const ctx = cv.getContext('2d')!, img = ctx.createImageData(map.n, map.n);
    const cols = [rgb(theme.series[0]), rgb(theme.series[1]), rgb(theme.series[2])], bg = rgb(theme.surface), none = rgb(theme.muted);
    for (let i = 0; i < map.n * map.n; i++) {
      const r = map.root[i], base = r >= 0 ? cols[r] : none;
      // Fast starts in the full colour, slow ones fading toward the background
      const f = shade ? Math.min(0.85, map.steps[i] / 22) : 0;
      img.data[4 * i] = base[0] + (bg[0] - base[0]) * f;
      img.data[4 * i + 1] = base[1] + (bg[1] - base[1]) * f;
      img.data[4 * i + 2] = base[2] + (bg[2] - base[2]) * f;
      img.data[4 * i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }, [map, theme, shade]);
  const pad = { l: 30, b: 28, t: 8, r: 8 };
  const geom = (w: number, h: number) => {
    const s = Math.min(w - pad.l - pad.r, h - pad.t - pad.b), x0 = pad.l + (w - pad.l - pad.r - s) / 2;
    return { s, x0, y0: pad.t };
  };
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(w, 520), (ctx, w, h) => {
    const { s, x0, y0 } = geom(w, h);
    const X = (x: number) => x0 + ((x + EXTENT) / (2 * EXTENT)) * s, Y = (y: number) => y0 + ((EXTENT - y) / (2 * EXTENT)) * s;
    ctx.fillStyle = theme.surface; ctx.fillRect(0, 0, w, h);
    if (image) { ctx.imageSmoothingEnabled = true; ctx.drawImage(image, x0, y0, s, s); } else { ctx.fillStyle = theme.surface2; ctx.fillRect(x0, y0, s, s); }
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, s, s);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const v of [-2, -1, 0, 1, 2]) ctx.fillText(String(v), X(v), y0 + s + 4);
    ctx.fillText('real part', X(0), y0 + s + 15);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [-2, -1, 0, 1, 2]) ctx.fillText(String(v), x0 - 4, Y(v));
    // The roots
    for (const [x, y] of ROOTS) {
      ctx.beginPath(); ctx.arc(X(x), Y(y), 6, 0, 2 * Math.PI);
      ctx.fillStyle = theme.surface; ctx.fill(); ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.stroke();
    }
    if (run) {
      ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, s, s); ctx.clip();
      const pts = run.path;
      ctx.strokeStyle = theme.surface; ctx.lineWidth = 4.5; ctx.beginPath();
      pts.forEach(([x, y], k) => (k ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y)))); ctx.stroke();
      ctx.strokeStyle = theme.text; ctx.lineWidth = 1.6; ctx.stroke();
      pts.forEach(([x, y], k) => { ctx.beginPath(); ctx.arc(X(x), Y(y), k === 0 ? 4.5 : 3, 0, 2 * Math.PI); ctx.fillStyle = theme.text; ctx.fill(); });
      ctx.restore();
    }
  }, [theme, image, run]);
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), { s, x0, y0 } = geom(r.width, r.height);
    const x = ((e.clientX - r.left - x0) / s) * 2 * EXTENT - EXTENT, y = EXTENT - ((e.clientY - r.top - y0) / s) * 2 * EXTENT;
    if (Math.abs(x) > EXTENT || Math.abs(y) > EXTENT) return;
    const res = newtonRun(x, y, 1e-6, 100);
    setRun(res);
    if (res.steps >= 15) setSlow(true);
  };
  const rootName = (r: number) => (r === 0 ? '1' : r === 1 ? '−½ + (√3/2)i' : '−½ − (√3/2)i');
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Starting guesses z in the complex plane, coloured by the cube root of 1 (circled) that Newton’s method finds from
          them: blue for 1, orange and green for the other two. Click to run the method from a guess.
        </span>
        <label className="xf-checks"><span><input type="checkbox" checked={shade} onChange={(e) => setShade(e.target.checked)} /> fade guesses by how many steps they need</span></label>
        <span className="xp-readout" aria-live="polite">
          {run ? (run.root >= 0
            ? <>From ({run.path[0][0].toFixed(2)}, {run.path[0][1].toFixed(2)}): found the root {rootName(run.root)} in <b>{run.steps}</b> steps.</>
            : <>From ({run.path[0][0].toFixed(2)}, {run.path[0][1].toFixed(2)}): no root after {run.steps} steps.</>)
            : job.pending ? 'Computing the basins…' : 'Click a starting guess.'}
        </span>
      </div>}>
        <div ref={boxRef} className="canvas-box xc-square">
          <canvas ref={canvasRef} role="img" aria-label="The basins of Newton's method for z cubed equals 1" style={{ cursor: 'crosshair' }} onPointerDown={onDown} />
        </div>
      </Figure>
      <Goal done={slow} hint="Try very close to the centre, or where the three colours meet.">
        Find a starting guess from which the method needs 15 steps or more.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ symbols

const LEN = 60;

export function SymbolsFigure() {
  const theme = useTheme();
  const [x0, setX0] = useState(0.3);
  const [k, setK] = useState(4);
  const y0 = x0 + 10 ** -k;
  const shared = sharedSymbols(x0, y0, LEN);
  const sx = symbols(x0, LEN), sy = symbols(y0, LEN);
  const t = useMemo(() => Array.from({ length: LEN }, (_, i) => i), []);
  const series = useMemo(() => [
    { label: 'first start', values: logisticOrbit(x0, LEN - 1), color: theme.series[0] },
    { label: 'second start', values: logisticOrbit(y0, LEN - 1), color: theme.series[1], dash: [5, 3] },
  ], [x0, y0, theme]);
  const word = (s: string) => (
    <span className="xc-word num">
      <span className="xc-shared">{s.slice(0, shared)}</span>{s.slice(shared)}
    </span>
  );
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Two starts of the logistic map x → 4x(1 − x): x₀ = <Scrub value={x0} min={0.01} max={0.99} step={0.01} digits={2} label="first start" onChange={setX0} />,
          and a second start 10<sup>−{k}</sup> above it (change the power: <Scrub value={k} min={1} max={15} step={1} digits={0} label="power of ten" onChange={setK} />).
          Each step is written down as L if x is below ½ and R if above.
        </span>
        <span className="xp-readout" aria-live="polite">The two starts give the same first <b>{shared}</b> symbols{shared >= LEN ? ' (all shown)' : ''}.</span>
      </div>}>
        <div className="xc-stack">
          <div>
            <h3 className="xp-panel-title">Two orbits</h3>
            <LineChart x={t} series={series} yRange={[0, 1]} xLabel="step" yLabel="x" height={180} />
          </div>
          <div>
            <h3 className="xp-panel-title">Their symbols</h3>
            <div className="xc-words">
              <div><span className="xc-tag" style={{ color: theme.series[0] }}>first</span>{word(sx)}</div>
              <div><span className="xc-tag" style={{ color: theme.series[1] }}>second</span>{word(sy)}</div>
            </div>
          </div>
        </div>
      </Figure>
      <Goal done={shared >= 30} hint="Make the second start closer: raise the power of ten.">
        Make the two starts give the same first 30 symbols.
      </Goal>
    </>
  );
}
