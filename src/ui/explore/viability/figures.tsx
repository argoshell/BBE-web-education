// Figures for "Precarious and viable": a glider's systemic fragility, the kinds of fragility as sets, the protocell and
// its viability space, and a glider's intrinsic viability constraint (Beer & Di Paolo 2023; McShaffrey & Beer 2023;
// Beer, McShaffrey & Gaul 2024).

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ENV, findGliders, frameLattice, stepLattice, type Cell, type Lattice } from '../../../sim/analysis/glider';
import { FRAGILE, INTRINSIC } from '../../../sim/analysis/precarious';
import { equilibria, PROTO_DEFAULTS, trajectory, viable, type ProtoParams } from '../../../sim/analysis/protocell';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { sequentialRamp, useTheme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';
import { LatticeView, type Outline } from '../glider/parts';
import { autoplay, regionAt } from '../glider/style';
import { useTicker } from '../glider/useTicker';

const fmt = (x: number) => x.toLocaleString('en-US');

// ------------------------------------------------------------------ systemic fragility

const LAT = 16, ORIGIN = 5, PRE = 8, RUN = 20;

function envCells(p: number): Cell[] {
  const out: Cell[] = [];
  for (let i = 0; i < 24; i++) if ((p >>> i) & 1) out.push([ENV[i][0] + ORIGIN, ENV[i][1] + ORIGIN]);
  return out;
}

/** The figure's steps: the glider alone for PRE updates (a glider moves one cell diagonally every four, so starting
 * two cells back it arrives in the frame's canonical state), the cells added, then RUN updates more. */
interface Stage { u: number; added: boolean }
const STAGES: Stage[] = [
  ...Array.from({ length: PRE + 1 }, (_, u) => ({ u, added: false })),
  ...Array.from({ length: RUN + 1 }, (_, k) => ({ u: PRE + k, added: true })),
];
const ADDED = PRE + 1;
// Frames at four a second: two seconds' pause before the cells appear, three with them shown, the next five updates at
// half speed, and a second at the end
const holdFor = (i: number) => (i === PRE ? 8 : i === ADDED ? 12 : i > ADDED && i <= ADDED + 5 ? 2 : i === STAGES.length - 1 ? 4 : 1);
const FRAMES: number[] = STAGES.flatMap((_, i) => Array<number>(holdFor(i)).fill(i));
const firstFrame = (i: number) => FRAMES.indexOf(i);

/** `extra`: cells of p drawn in a second color, to set them apart from those the two panels share. */
function GliderRun({ p, extra = 0, stage, title, children }: { p: number; extra?: number; stage: Stage; title: string; children: ReactNode }) {
  const theme = useTheme();
  const L = useMemo(() => {
    let x: Lattice = stage.added
      ? frameLattice('W', p, LAT, LAT, ORIGIN, ORIGIN)
      : frameLattice('W', 0, LAT, LAT, ORIGIN - 2, ORIGIN - 2);
    for (let k = stage.added ? PRE : 0; k < stage.u; k++) x = stepLattice(x);
    return x;
  }, [p, stage]);
  const justAdded = stage.added && stage.u === PRE;
  const outlines = useMemo<Outline[]>(() => [
    ...findGliders(L).map((g) => ({ cells: regionAt(g.name, g.r, g.c), color: theme.accent, width: 2 })),
    ...(justAdded ? [
      { cells: envCells(p & ~extra), color: theme.series[6], width: 2.5 },
      { cells: envCells(extra), color: theme.series[1], width: 2.5 },
    ] : []),
  ], [L, p, extra, justAdded, theme]);
  const fills = useMemo(() => (justAdded ? [
    { cells: envCells(p & ~extra), color: theme.series[6] },
    { cells: envCells(extra), color: theme.series[1] },
  ] : []), [p, extra, justAdded, theme]);
  return (
    <div>
      <h3 className="xp-panel-title">{title}</h3>
      <LatticeView L={L} outlines={outlines} fills={fills} maxSize={300} label={title} />
      <p className="xp-panel-caption"><span>{children}</span></p>
    </div>
  );
}

export function FragilityFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(autoplay);
  // Readers who ask for reduced motion start at the moment the cells are added
  const [f, setF] = useState(() => (playing ? 0 : firstFrame(ADDED)));
  useTicker(box, playing, 4, (n) => setF((x) => (x + n >= FRAMES.length ? 0 : x + n)));
  const i = FRAMES[Math.min(f, FRAMES.length - 1)], stage = STAGES[i];
  const phase = !stage.added ? 'the glider alone' : stage.u === PRE ? 'cells added'
    : `${stage.u - PRE} update${stage.u - PRE > 1 ? 's' : ''} after`;
  return (
    <Figure caption={<div className="xf-cap">
      <span>A glider (outlined in blue) on a 16 × 16 lattice that wraps round. For 8 updates it travels alone, down and to the right; then the figure pauses, a few ON cells are added around it, and it runs on.</span>
      <div className="xp-controls">
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={() => setF(firstFrame(Math.max(0, i - 1)))}>Back</button>
        <button className="btn small" onClick={() => setF(firstFrame(Math.min(STAGES.length - 1, i + 1)))}>Step</button>
        <span className="xp-readout">update <b>{stage.u}</b>: {phase}</span>
      </div>
    </div>}>
      <div ref={box} className="xp-fig-grid">
        <GliderRun p={FRAGILE.survives} stage={stage} title="A pattern it can compensate for">
          Four cells (purple) turn the glider round: after they are added it travels up and to the left, and carries on.
        </GliderRun>
        <GliderRun p={FRAGILE.dies} extra={FRAGILE.dies & ~FRAGILE.survives} stage={stage} title="One cell more">
          The same four cells (purple) and one more (orange): the glider’s network of processes falls apart at the next update, and five updates after the cells were added the lattice is empty.
        </GliderRun>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the kinds of fragility as sets

export function FragilitySetsFigure() {
  return (
    <Figure caption={<span>Beer and Di Paolo’s (2023) proposal, redrawn: among operationally closed systems, the precarious ones are those that are at least systemically fragile; some are also processually fragile, some thermodynamically, and whether there are thermodynamically fragile systems that are not processually fragile is open. A glider is systemically and processually fragile, but not thermodynamically.</span>}>
      <svg viewBox="0 0 400 250" className="xv-sets" role="img" aria-label="Nested sets of fragility">
        <rect x="6" y="6" width="388" height="238" rx="14" fill="none" stroke="var(--axis)" strokeWidth="1.4" />
        <text x="18" y="26" className="xv-label">operationally closed systems</text>
        <ellipse cx="200" cy="140" rx="170" ry="92" fill="var(--accent)" fillOpacity="0.1" stroke="var(--accent)" strokeWidth="1.6" />
        <text x="200" y="80" textAnchor="middle" className="xv-label">precarious: systemically fragile</text>
        <ellipse cx="160" cy="150" rx="88" ry="58" fill="var(--series-3)" fillOpacity="0.12" stroke="var(--series-3)" strokeWidth="1.6" />
        <ellipse cx="248" cy="150" rx="88" ry="58" fill="var(--series-2)" fillOpacity="0.12" stroke="var(--series-2)" strokeWidth="1.6" />
        <text x="118" y="122" textAnchor="middle" className="xv-label">processually</text>
        <text x="292" y="122" textAnchor="middle" className="xv-label">thermo-</text>
        <text x="292" y="137" textAnchor="middle" className="xv-label">dynamically</text>
        <text x="306" y="176" textAnchor="middle" className="xv-q">?</text>
        <circle cx="118" cy="160" r="5" fill="var(--text-primary)" />
        <text x="118" y="182" textAnchor="middle" className="xv-small">a glider</text>
        <text x="204" y="162" textAnchor="middle" className="xv-small">living cells</text>
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ the protocell

export function ProtocellFigure() {
  const arrow = (d: string, color = 'var(--text-secondary)', dash?: string) => <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeDasharray={dash} markerEnd="url(#xv-arrow)" />;
  return (
    <Figure caption={<span>The protocell of McShaffrey and Beer (2023), redrawn. Two foods, F1 and F2, cross the membrane freely and are kept at fixed levels. Each metabolite is made from its own food, with the other metabolite as catalyst (dashed arrows), and each decays into waste. The membrane keeps the metabolites in.</span>}>
      <svg viewBox="0 0 400 200" className="xv-proto" role="img" aria-label="The protocell: two metabolites, each catalysing the other's production from food">
        <defs>
          <marker id="xv-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10Z" fill="var(--text-secondary)" />
          </marker>
        </defs>
        <ellipse cx="200" cy="100" rx="120" ry="82" fill="var(--surface-2)" stroke="var(--axis)" strokeWidth="2" strokeDasharray="6 4" />
        <text x="30" y="62" className="xv-mol">F1</text>
        <text x="30" y="150" className="xv-mol">F2</text>
        {arrow('M56 58H138')}
        {arrow('M56 146H138')}
        <circle cx="160" cy="58" r="20" fill="var(--series-1)" fillOpacity="0.18" stroke="var(--series-1)" strokeWidth="2" />
        <text x="160" y="63" textAnchor="middle" className="xv-mol">M1</text>
        <circle cx="160" cy="146" r="20" fill="var(--series-3)" fillOpacity="0.18" stroke="var(--series-3)" strokeWidth="2" />
        <text x="160" y="151" textAnchor="middle" className="xv-mol">M2</text>
        {arrow('M146 128C128 112 110 84 112 64', 'var(--series-3)', '4 3')}
        {arrow('M146 76C128 92 110 120 112 140', 'var(--series-1)', '4 3')}
        {arrow('M182 58H268')}
        {arrow('M182 146H268')}
        <text x="276" y="63" className="xv-small">waste</text>
        <text x="276" y="151" className="xv-small">waste</text>
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ viability space

const SPACE_N = 90, SIZE = 20;
type Show = { flow: boolean; basins: boolean; mortality: boolean };

interface Run { m1: number; m2: number; pts: number[]; died: number | null; cause: string }

function causeOf(p: ProtoParams, pts: number[]): string {
  const a = pts[pts.length - 2], b = pts[pts.length - 1];
  if (a + b > p.hi) return 'it burst: M1 + M2 rose above 20';
  return a < p.lo ? 'M1 fell below 0.1' : 'M2 fell below 0.1';
}

export function ViabilityFigure() {
  const theme = useTheme();
  const [F2, setF2] = useState(PROTO_DEFAULTS.F2);
  const [show, setShow] = useState<Show>({ flow: false, basins: true, mortality: false });
  const [run, setRun] = useState<Run | null>(null);
  const [shownPts, setShownPts] = useState(0);
  const [goals, setGoals] = useState({ died: false, lived: false, tooMuch: false });
  const p = useMemo(() => ({ ...PROTO_DEFAULTS, F2 }), [F2]);
  const job = useJob('protocell.space', useMemo(() => ({ F1: PROTO_DEFAULTS.F1, F2, n: SPACE_N }), [F2]));
  const space = job.value;
  const eq = useMemo(() => equilibria(p), [p]);
  const canLive = eq.some((e) => e.kind === 'stable' && e.viable);
  // Reveal a run's trajectory over about a second and a half
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    const t0 = performance.now(), n = run.pts.length / 2;
    const tick = (now: number) => { const k = Math.min(n, Math.ceil(((now - t0) / 1500) * n)); setShownPts(k); if (k < n) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  const changeF2 = (v: number) => {
    setF2(v); setRun(null);
    if (v > PROTO_DEFAULTS.F2 && !equilibria({ ...PROTO_DEFAULTS, F2: v }).some((e) => e.kind === 'stable' && e.viable)) setGoals((g) => ({ ...g, tooMuch: true }));
  };
  const start = (m1: number, m2: number) => {
    const tr = trajectory(p, m1, m2, 200);
    const r = { m1, m2, pts: tr.pts, died: tr.died, cause: tr.died !== null ? causeOf(p, tr.pts) : '' };
    setRun(r);
    if (viable(p, m1, m2)) setGoals((g) => ({ ...g, died: g.died || r.died !== null, lived: g.lived || r.died === null }));
  };
  const pad = { l: 34, b: 30, t: 8, r: 8 };
  const { boxRef, canvasRef } = useCanvas((w) => Math.min(w, 520), (ctx, w, h) => {
    const s = Math.min(w - pad.l - pad.r, h - pad.t - pad.b), x0 = pad.l + (w - pad.l - pad.r - s) / 2, y0 = pad.t;
    const X = (m: number) => x0 + (m / SIZE) * s, Y = (m: number) => y0 + s - (m / SIZE) * s;
    ctx.fillStyle = theme.surface2; ctx.fillRect(x0, y0, s, s);
    if (space) {
      // Opaque cells on whole pixels, so no seams show between them
      const n = space.map.n, ramp = sequentialRamp(theme), px = (k: number) => Math.round(x0 + (k * s) / n), py = (k: number) => Math.round(y0 + s - (k * s) / n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const v = space.map.score[i * n + j];
        if (v <= 0) continue;
        ctx.fillStyle = ramp(0.12 + 0.88 * v);
        ctx.fillRect(px(j), py(i + 1), px(j + 1) - px(j), py(i) - py(i + 1));
      }
    }
    // Axes
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, s, s);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const v of [0, 5, 10, 15, 20]) ctx.fillText(String(v), X(v), y0 + s + 4);
    ctx.fillText('M1', X(10), y0 + s + 16);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const v of [0, 5, 10, 15, 20]) ctx.fillText(String(v), x0 - 5, Y(v));
    ctx.save(); ctx.translate(10, Y(10)); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.fillText('M2', 0, 0); ctx.restore();
    const line = (pts: number[], color: string, width: number, dash: number[] = [], upto = pts.length / 2) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
      for (let k = 0; k < upto; k++) { const x = X(pts[2 * k]), y = Y(pts[2 * k + 1]); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.stroke(); ctx.setLineDash([]);
    };
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, s, s); ctx.clip();
    // Viability limits, plain or coloured by the flow across them
    if (space) for (const L of space.portrait.limits) {
      const [a1, a2] = L.from, [b1, b2] = L.to;
      for (const st of L.stretches) {
        const color = !show.flow ? theme.text : st.kind === 'recovery' ? theme.series[2] : theme.series[7];
        line([a1 + (b1 - a1) * st.from, a2 + (b2 - a2) * st.from, a1 + (b1 - a1) * st.to, a2 + (b2 - a2) * st.to], color, show.flow ? 3 : 1.6);
      }
    }
    if (space && show.basins) for (const sp of space.portrait.separatrix) { line(sp, theme.surface, 4.5); line(sp, theme.text, 1.6, [6, 4]); }
    if (space && show.mortality) {
      for (const b of space.portrait.mortalityBoundaries) line(b, theme.series[4], 2.4);
      ctx.fillStyle = theme.series[4];
      for (const L of space.portrait.limits) for (const [a, b] of L.mortality) { ctx.beginPath(); ctx.arc(X(a), Y(b), 5, 0, 2 * Math.PI); ctx.fill(); }
    }
    // Equilibria
    for (const e of eq) {
      ctx.beginPath(); ctx.arc(X(e.m1), Y(e.m2), 5.5, 0, 2 * Math.PI);
      ctx.strokeStyle = theme.surface; ctx.lineWidth = 4; ctx.stroke();
      if (e.kind === 'stable') { ctx.fillStyle = theme.text; ctx.fill(); } else { ctx.fillStyle = theme.surface; ctx.fill(); ctx.strokeStyle = theme.text; ctx.lineWidth = 2; ctx.stroke(); }
    }
    // The reader's run
    if (run) {
      line(run.pts, theme.surface, 5.5, [], Math.max(1, shownPts));
      line(run.pts, theme.accent, 2.4, [], Math.max(1, shownPts));
      ctx.fillStyle = theme.accent; ctx.beginPath(); ctx.arc(X(run.m1), Y(run.m2), 4.5, 0, 2 * Math.PI); ctx.fill();
      if (run.died !== null && shownPts >= run.pts.length / 2) {
        const a = X(run.pts[run.pts.length - 2]), b = Y(run.pts[run.pts.length - 1]);
        ctx.strokeStyle = theme.series[7]; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(a - 6, b - 6); ctx.lineTo(a + 6, b + 6); ctx.moveTo(a + 6, b - 6); ctx.lineTo(a - 6, b + 6); ctx.stroke();
      }
    }
    ctx.restore();
  }, [space, theme, show, run, shownPts, eq]);
  const onDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), w = r.width, h = r.height;
    const s = Math.min(w - pad.l - pad.r, h - pad.t - pad.b), x0 = pad.l + (w - pad.l - pad.r - s) / 2;
    const m1 = ((e.clientX - r.left - x0) / s) * SIZE, m2 = ((pad.t + s - (e.clientY - r.top)) / s) * SIZE;
    if (m1 < 0 || m2 < 0 || m1 > SIZE || m2 > SIZE) return;
    start(m1, m2);
  };
  const tog = (k: keyof Show) => <input type="checkbox" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} />;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>The protocell’s states: the levels of its two metabolites. Shading is how long a protocell started there stays within the limits: the stronger the shade, the longer, up to all 200 time units ({fmt(SPACE_N * SPACE_N)} starting points). The viability limits are the two lines at 0.1 and the diagonal M1 + M2 = 20. Filled dots are stable states, the hollow one a saddle. Click anywhere to start a protocell there.</span>
        <span>
          Food F2 at <Scrub value={F2} min={2} max={10} step={0.05} digits={2} label="food F2" onChange={changeF2} /> (F1 stays at 28){job.pending ? ' · computing…' : ''}.
          {' '}{canLive ? 'A protocell can survive indefinitely.' : <b>No protocell can survive for long.</b>}
        </span>
        <div className="xf-checks">
          <label>{tog('basins')} the border between the two stable states’ basins (dashed)</label>
          <label>{tog('flow')} the flow at the limits: back inside (green) or out (red)</label>
          <label>{tog('mortality')} mortality points, and the boundary traced back from one (pink)</label>
        </div>
        <span className="xp-readout" aria-live="polite">
          {run ? (!viable(p, run.m1, run.m2) ? 'That start is outside the limits: dead from the start.'
            : run.died === null ? <>Started at ({run.m1.toFixed(1)}, {run.m2.toFixed(1)}): <b>still alive</b> after 200 time units.</>
              : <>Started at ({run.m1.toFixed(1)}, {run.m2.toFixed(1)}): <b>died</b> after {run.died.toFixed(1)} time units, when {run.cause}.</>)
            : 'Click inside the square to start a protocell.'}
        </span>
      </div>}>
        <div ref={boxRef} className="canvas-box xv-space">
          <canvas ref={canvasRef} role="img" aria-label="The protocell's state space with its survival map" style={{ cursor: 'crosshair' }} onPointerDown={onDown} />
        </div>
      </Figure>
      <Goal done={goals.died} hint="Try a point near the lower left corner but inside the limits, such as M1 = 2, M2 = 1.">
        Start a protocell inside the limits that dies anyway.
      </Goal>
      <Goal done={goals.lived} hint="Try a point in the most strongly shaded band.">Start one that lives on.</Goal>
      <Goal done={goals.tooMuch} hint="Raise the food F2 above its starting value of 6, a little at a time.">
        Give the protocell more food, and find the level at which none can survive.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ intrinsic viability

const sci = (n: bigint) => { const s = n.toString(); return `${s[0]}.${s.slice(1, 3)} × 10${toSup(s.length - 1)}`; };
const toSup = (k: number) => String(k).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]).join('');

export function IntrinsicFigure() {
  const { interior, boundary, outside } = INTRINSIC;
  return (
    <Figure caption={<span>A glider’s viability constraint as Beer, McShaffrey and Gaul (2024) derive it, redrawn and not to scale. Each point is one setting of the 78 cells of a glider, its immediate environment and the ring beyond. The arrows: the environment can carry a surviving glider into the boundary, and from there it perishes at the next step. Counts are theirs; the site checks only that they add up to 2⁷⁸.</span>}>
      <svg viewBox="0 0 400 220" className="xv-sets" role="img" aria-label="The space of configurations split into the viability interior, its boundary and the rest">
        <defs>
          <marker id="xv-arrow2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10Z" fill="var(--text-secondary)" />
          </marker>
        </defs>
        <rect x="6" y="6" width="388" height="208" rx="12" fill="var(--surface-2)" stroke="var(--axis)" strokeWidth="1.4" />
        <text x="18" y="26" className="xv-label">no glider at the centre: {sci(outside)}</text>
        <ellipse cx="200" cy="132" rx="140" ry="74" fill="var(--text-muted)" fillOpacity="0.22" stroke="var(--text-secondary)" strokeWidth="1.4" />
        <ellipse cx="200" cy="138" rx="78" ry="38" fill="var(--accent)" fillOpacity="0.25" stroke="var(--accent)" strokeWidth="1.6" />
        <text x="200" y="134" textAnchor="middle" className="xv-label">interior: survives</text>
        <text x="200" y="150" textAnchor="middle" className="xv-small">{sci(interior)}</text>
        <text x="200" y="80" textAnchor="middle" className="xv-label">boundary: dies next step</text>
        <text x="200" y="96" textAnchor="middle" className="xv-small">{sci(boundary)}</text>
        <path d="M276 140C304 142 318 128 316 112" fill="none" stroke="var(--text-secondary)" strokeWidth="1.6" markerEnd="url(#xv-arrow2)" />
        <path d="M320 84C330 70 336 56 338 40" fill="none" stroke="var(--series-8)" strokeWidth="1.8" markerEnd="url(#xv-arrow2)" />
        <text x="346" y="58" className="xv-small">perishes</text>
      </svg>
      <p className="xv-counts num">
        Interior {interior.toLocaleString('en-US')} · boundary {boundary.toLocaleString('en-US')} · no glider {outside.toLocaleString('en-US')}
      </p>
    </Figure>
  );
}
