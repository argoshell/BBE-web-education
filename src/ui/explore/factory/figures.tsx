// Figures for "A factory that makes itself": the three reactions, a cell forming round a lone catalyst, repair and
// turnover, how long a cell lasts at each decay rate, and a sandbox (Varela, Maturana and Uribe 1974; McMullin 2004).

import { useMemo, useRef, useState, type ReactNode } from 'react';
import {
  addCatalyst, addLink, breakLink, catalystsOf, cloneScl, createCell, createScl, enclosure, hasCell, K, removeCatalyst, SCL_DEFAULTS,
  stepScl, type Scl, type SclParams,
} from '../../../sim/analysis/scl';
import { useJob } from '../../hooks/useJob';
import { Figure, Goal, Scrub } from '../widgets';
import { autoplay } from '../glider/style';
import { useTicker } from '../glider/useTicker';
import { nearestLink, oldLinks } from './sclDraw';
import { SclView } from './SclView';
import { useScl } from './useScl';

const fmt = (x: number) => x.toLocaleString('en-US');

/** The symbols of the figures, for captions and prose. */
export function Glyph({ kind }: { kind: 'S' | 'K' | 'L' | 'BL' | 'hole' }) {
  return (
    <svg className="xf-glyph" viewBox="0 0 14 14" aria-hidden>
      {kind === 'S' && <circle cx="7" cy="7" r="3" fill="none" stroke="var(--text-muted)" strokeWidth="1.2" />}
      {kind === 'K' && <polygon points={STAR(7, 7.4, 6.4)} fill="var(--series-4)" stroke="var(--text-primary)" strokeWidth="0.8" />}
      {(kind === 'L' || kind === 'BL') && <rect x="3" y="3" width="8" height="8" fill={kind === 'BL' ? 'var(--accent)' : 'var(--surface-1)'} stroke="var(--accent)" strokeWidth="1.4" />}
      {kind === 'hole' && <rect x="2.5" y="2.5" width="9" height="9" fill="none" stroke="var(--axis)" strokeWidth="1" strokeDasharray="2 1.6" />}
    </svg>
  );
}

/** Keeps a word with its glyph and punctuation on one line. */
function N({ children }: { children: ReactNode }) {
  return <span className="xf-nw">{children}</span>;
}

const STAR = (cx: number, cy: number, r: number) => Array.from({ length: 10 }, (_, k) => {
  const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r;
  return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
}).join(' ');

// ------------------------------------------------------------------ the three reactions

type Item = 'S' | 'K' | 'L' | 'BL' | 'hole' | '';
const CELL = 26;

/** A row of grid cells; `bonds` joins neighbours k and k + 1. */
function Row({ items, y, x0, bonds = [] }: { items: Item[]; y: number; x0: number; bonds?: number[] }) {
  return (
    <g>
      {bonds.map((k) => <line key={k} x1={x0 + k * CELL + CELL / 2} x2={x0 + (k + 1) * CELL + CELL / 2} y1={y} y2={y} stroke="var(--text-secondary)" strokeWidth="3" strokeLinecap="round" />)}
      {items.map((it, k) => {
        const cx = x0 + k * CELL + CELL / 2;
        if (it === 'S') return <circle key={k} cx={cx} cy={y} r="4.5" fill="none" stroke="var(--text-muted)" strokeWidth="1.3" />;
        if (it === 'K') return <polygon key={k} points={STAR(cx, y + 0.6, 11)} fill="var(--series-4)" stroke="var(--text-primary)" strokeWidth="1" />;
        if (it === 'L' || it === 'BL') return <rect key={k} x={cx - 7.5} y={y - 7.5} width="15" height="15" fill={it === 'BL' ? 'var(--accent)' : 'var(--surface-1)'} stroke="var(--accent)" strokeWidth="2" />;
        if (it === 'hole') return <rect key={k} x={cx - 9} y={y - 9} width="18" height="18" fill="none" stroke="var(--axis)" strokeWidth="1.2" strokeDasharray="3 2.5" />;
        return null;
      })}
    </g>
  );
}

function Reaction({ title, before, after, children }: { title: string; before: ReactNode; after: ReactNode; children: ReactNode }) {
  return (
    <div>
      <h3 className="xp-panel-title">{title}</h3>
      <svg viewBox="0 0 160 112" className="xf-reaction" role="img" aria-label={title}>
        {before}
        <path d="M80 44v20M74 58l6 7 6-7" fill="none" stroke="var(--text-secondary)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        {after}
      </svg>
      <p className="xp-panel-caption"><span>{children}</span></p>
    </div>
  );
}

export function ReactionsFigure() {
  return (
    <Figure caption={<span>The three reactions of the 1974 model, drawn as on this page’s grids: <N>substrate <Glyph kind="S" />,</N> <N>catalyst <Glyph kind="K" />,</N> a free <N>link <Glyph kind="L" />,</N> bonded <N>links <Glyph kind="BL" /></N> joined by bonds, and an empty cell, a <N>hole <Glyph kind="hole" />.</N></span>}>
      <div className="xp-fig-grid three">
        <Reaction title="Composition" before={<Row items={['K', 'S', 'S']} y={24} x0={41} />} after={<Row items={['K', 'L', 'hole']} y={86} x0={41} />}>
          Next to a catalyst, two neighboring substrate units make one link, leaving a hole. The catalyst is not used up.
        </Reaction>
        <Reaction title="Concatenation" before={<Row items={['BL', 'BL', 'BL', '', 'L']} y={24} x0={15} bonds={[0, 1]} />} after={<Row items={['BL', 'BL', 'BL', 'BL']} y={86} x0={28} bonds={[0, 1, 2]} />}>
          A free link that meets the end of a chain bonds to it, and the chain grows by one.
        </Reaction>
        <Reaction title="Disintegration" before={<Row items={['BL', 'BL', 'BL', 'hole']} y={24} x0={28} bonds={[0, 1]} />} after={<Row items={['BL', 'S', 'BL', 'S']} y={86} x0={28} />}>
          Any link, bonded or free, can fall apart into two substrate units, cutting its chain.
        </Reaction>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ a cell forms

const FORM_N = 24, FORM_SEED = 13;
const newForm = (seed: number) => createScl(FORM_N, FORM_N, [[FORM_N >> 1, FORM_N >> 1]], SCL_DEFAULTS, seed);

export function FormationFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(FORM_SEED);
  const sim = useScl(() => newForm(FORM_SEED));
  const [playing, setPlaying] = useState(autoplay);
  const [formed, setFormed] = useState<number | null>(null);
  const advance = (n: number) => sim.step(n, (s) => { if (hasCell(s)) setFormed((f) => f ?? s.t); });
  useTicker(box, playing, 10, advance);
  const s = sim.s, e = enclosure(s, catalystsOf(s)[0]), cell = e.closed && e.region.length >= 6;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>One <N>catalyst <Glyph kind="K" /></N> in a 24 × 24 grid of <N>substrate <Glyph kind="S" />.</N> Links it <N>makes <Glyph kind="L" /></N> wander off, <N>bond <Glyph kind="BL" /></N> and decay. The room inside a closed membrane is tinted.</span>
        <div className="xp-controls">
          <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" onClick={() => advance(50)}>+50 steps</button>
          <button className="btn small" onClick={() => { setSeed(seed + 1); sim.reset(newForm(seed + 1)); setFormed(null); }}>New run</button>
        </div>
        <span className="xp-readout" aria-live="polite">
          step <b>{fmt(s.t)}</b> · <b>{fmt(s.produced)}</b> links made, <b>{fmt(s.decayed)}</b> decayed ·{' '}
          {cell ? <>closed: the catalyst has <b>{e.region.length - 1}</b> cells of room</> : e.closed ? 'closed, but too tight to count as a cell' : 'open'}
        </span>
      </div>}>
        <div ref={box}><SclView s={s} version={sim.version} label="A catalyst making links in a grid of substrate" /></div>
      </Figure>
      <Goal id="membrane" done={formed !== null}>
        Watch until the links close a membrane round the catalyst{formed !== null ? `: first closed at step ${fmt(formed)}` : ''}.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ repair and turnover

const REPAIR_SEED = 74, HISTORY = 200;

export function RepairFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(REPAIR_SEED);
  const sim = useScl(() => createCell(20, 20, 6, SCL_DEFAULTS, REPAIR_SEED));
  const [playing, setPlaying] = useState(autoplay);
  const [fast, setFast] = useState(false);
  const [history, setHistory] = useState<boolean[]>([]);
  // Goals: the reader opened the membrane (at this step), then it closed again; every original link replaced
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const [repaired, setRepaired] = useState(false);
  const [replaced, setReplaced] = useState(false);
  const s = sim.s;
  const closedNow = (x: Scl) => enclosure(x, catalystsOf(x)[0]).closed;
  const advance = (n: number) => {
    const got: boolean[] = [];
    sim.step(n, (x) => {
      const c = closedNow(x);
      got.push(c);
      if (c && openedAt !== null) setRepaired(true);
      if (c && oldLinks(x, 1) === 0) setReplaced(true);
    });
    setHistory((h) => [...h, ...got].slice(-HISTORY));
  };
  useTicker(box, playing, fast ? 60 : 15, advance);
  const hit = (i: number) => {
    if (i < 0) return;
    const was = closedNow(s);
    sim.edit((x) => breakLink(x, i));
    if (was && !closedNow(s)) setOpenedAt(s.t);
  };
  // A membrane link whose loss opens the membrane (not a corner, nor where the membrane is two links thick)
  const opener = () => {
    const e = enclosure(s, catalystsOf(s)[0]);
    if (!e.closed) return -1;
    const ok = e.membrane.filter((i) => { const t = cloneScl(s); breakLink(t, i); return !closedNow(t); });
    return ok.length ? ok[Math.floor(Math.random() * ok.length)] : -1;
  };
  // Wait (up to 300 steps) for the membrane to be closed, then break it open
  const openIt = () => {
    const got: boolean[] = [];
    while (!closedNow(s) && got.length < 300) { stepScl(s); got.push(closedNow(s)); }
    if (got.length) setHistory((h) => [...h, ...got].slice(-HISTORY));
    hit(opener());
  };
  const reset = (next: number) => { setSeed(next); sim.reset(createCell(20, 20, 6, { ...SCL_DEFAULTS, pd: s.params.pd }, next)); setHistory([]); };
  const left = oldLinks(s, 1), closed = closedNow(s);
  const share = history.length ? history.filter(Boolean).length / history.length : 0;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>A ready-made cell: a ring of 20 bonded links round a catalyst, in substrate. The links it started with are <N>orange <svg className="xf-glyph" viewBox="0 0 14 14" aria-hidden><rect x="3" y="3" width="8" height="8" fill="var(--series-2)" stroke="var(--series-2)" strokeWidth="1.4" /></svg>;</N> links made since are blue. Click a link to break it: clicks snap to the nearest link. <i>Open the membrane</i> waits until it is closed, then breaks a link that opens it.</span>
        <div className="xp-controls">
          <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" aria-pressed={fast} onClick={() => setFast(!fast)}>Fast</button>
          <button className="btn small" onClick={openIt}>Open the membrane</button>
          <button className="btn small" onClick={() => reset(seed + 1)}>New cell</button>
        </div>
        <span>
          Each link decays with probability <Scrub value={s.params.pd} min={0.001} max={0.03} step={0.001} digits={3} label="decay probability per step"
            onChange={(v) => sim.edit((x) => { x.params.pd = v; })} /> per step.
        </span>
        <span className="xp-readout" aria-live="polite">
          step <b>{fmt(s.t)}</b> · <b>{left}</b> of 20 original links left · membrane {closed ? 'closed' : 'open'} now,
          closed <b>{Math.round(100 * share)}%</b> of the last {history.length < HISTORY ? fmt(history.length) : HISTORY} steps
        </span>
      </div>}>
        <div ref={box}>
          <SclView s={s} version={sim.version} opts={{ oldBefore: 1 }} label="A cell’s membrane of bonded links round a catalyst"
            onPoint={(x, y) => hit(nearestLink(s, x, y))} />
        </div>
      </Figure>
      <Goal done={repaired} hint="While the room inside is tinted, click a link on a straight stretch of the membrane (or press Open the membrane), so that the tint disappears. Then watch the gap.">
        Break the membrane open, and watch it close again.
      </Goal>
      <Goal done={replaced} hint="Turn on Fast and wait: at a decay probability of 0.005, an original link lasts 200 steps on average.">
        Keep the cell running until none of its original links is left while its membrane is closed.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ how long a cell lasts

const PDS = [0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05];
const LIFE_ARGS = { pds: PDS, runs: 12, steps: 3000 };
const q = (xs: number[], p: number) => xs[Math.round(p * (xs.length - 1))];

export function LifetimeFigure() {
  const job = useJob('scl.lifetimes', useMemo(() => LIFE_ARGS, []));
  const d = job.value;
  const W = 400, H = 230, x0 = 52, x1 = W - 14, y0 = 14, y1 = H - 40;
  const lx = (pd: number) => x0 + ((Math.log10(pd) - Math.log10(0.0005)) / 2) * (x1 - x0);
  const ly = (t: number) => y1 - (t / 3000) * (y1 - y0);
  const series = [{ k: 0, color: 'var(--accent)', dx: -3 }, { k: 1, color: 'var(--series-2)', dx: 3 }];
  return (
    <Figure caption={<div className="xf-cap">
      <div className="xp-legend">
        <span><i style={{ background: 'var(--accent)' }} />with McMullin’s bond inhibition</span>
        <span><i style={{ background: 'var(--series-2)' }} />without it</span>
      </div>
      <span>How long a ready-made cell lasts (until its membrane has stayed open for 200 steps), at each decay probability: the median of 12 runs, with bars from the first to the third quartile. Runs stop at 3,000 steps. The dashed line is the 1974 paper’s limit.</span>
    </div>}>
      <svg viewBox={`0 0 ${W} ${H}`} className="xf-chart" role="img" aria-label="Median lifetime of a cell against the decay probability, with and without bond inhibition">
        {[0, 1000, 2000, 3000].map((t) => (
          <g key={t}>
            <line x1={x0} x2={x1} y1={ly(t)} y2={ly(t)} stroke="var(--grid)" />
            <text x={x0 - 6} y={ly(t)} textAnchor="end" dominantBaseline="middle" className="xf-tick">{fmt(t)}</text>
          </g>
        ))}
        {PDS.map((pd) => <text key={pd} x={lx(pd)} y={y1 + 16} textAnchor="middle" className="xf-tick">{pd}</text>)}
        <text x={(x0 + x1) / 2} y={H - 4} textAnchor="middle" className="xf-axis">decay probability per link per step</text>
        <text x={12} y={(y0 + y1) / 2} textAnchor="middle" className="xf-axis" transform={`rotate(-90 12 ${(y0 + y1) / 2})`}>steps the cell lasts</text>
        <line x1={lx(0.01)} x2={lx(0.01)} y1={y0} y2={y1} stroke="var(--text-muted)" strokeDasharray="4 3" />
        <line x1={x0} x2={x1} y1={y1} y2={y1} stroke="var(--axis)" />
        {d && series.map(({ k, color, dx }) => (
          <g key={k}>
            <polyline fill="none" stroke={color} strokeWidth="2" points={d.lifetimes[k].map((xs, j) => `${lx(d.pds[j]) + dx},${ly(q(xs, 0.5))}`).join(' ')} />
            {d.lifetimes[k].map((xs, j) => (
              <g key={j}>
                <line x1={lx(d.pds[j]) + dx} x2={lx(d.pds[j]) + dx} y1={ly(q(xs, 0.25))} y2={ly(q(xs, 0.75))} stroke={color} strokeWidth="1.6" />
                <circle cx={lx(d.pds[j]) + dx} cy={ly(q(xs, 0.5))} r="3.6" fill={color} />
              </g>
            ))}
          </g>
        ))}
        {!d && <text x={(x0 + x1) / 2} y={(y0 + y1) / 2} textAnchor="middle" className="xf-axis">running 168 cells…</text>}
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ sandbox

type Tool = 'break' | 'link' | 'catalyst';
type Start = 'lone' | 'cell' | 'three';
const SB = 22;

function newSandbox(start: Start, p: SclParams, seed: number): Scl {
  if (start === 'cell') return createCell(SB, SB, 6, p, seed);
  if (start === 'three') return createScl(SB, SB, [[5, 5], [5, 16], [15, 11]], p, seed);
  return createScl(SB, SB, [[SB >> 1, SB >> 1]], p, seed);
}

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [start, setStart] = useState<Start>('lone');
  const [seed, setSeed] = useState(1);
  const sim = useScl(() => newSandbox('lone', SCL_DEFAULTS, 1));
  const [playing, setPlaying] = useState(false);
  const [fast, setFast] = useState(false);
  const [tool, setTool] = useState<Tool>('break');
  useTicker(box, playing, fast ? 60 : 12, (n) => sim.step(n));
  const s = sim.s, p = s.params;
  const set = (patch: Partial<SclParams>) => sim.edit((x) => { Object.assign(x.params, patch); });
  const restart = (st: Start) => { setStart(st); setSeed(seed + 1); sim.reset(newSandbox(st, p, seed + 1)); };
  const onPoint = (x: number, y: number) => {
    const r = Math.floor(y), c = Math.floor(x);
    if (r < 0 || c < 0 || r >= SB || c >= SB) return;
    const i = r * SB + c;
    if (tool === 'break') { const j = nearestLink(s, x, y); if (j >= 0) sim.edit((z) => breakLink(z, j)); else if (s.cell[i] === K) sim.edit((z) => removeCatalyst(z, i)); }
    else if (tool === 'link') sim.edit((z) => addLink(z, i));
    else sim.edit((z) => addCatalyst(z, i));
  };
  const cells = catalystsOf(s).filter((k) => { const e = enclosure(s, k); return e.closed && e.region.length >= 6; }).length;
  return (
    <Figure caption={<div className="xf-cap">
      <div className="xp-controls">
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" aria-pressed={fast} onClick={() => setFast(!fast)}>Fast</button>
        <span>Start:</span>
        <button className="btn small" aria-pressed={start === 'lone'} onClick={() => restart('lone')}>One catalyst</button>
        <button className="btn small" aria-pressed={start === 'cell'} onClick={() => restart('cell')}>A cell</button>
        <button className="btn small" aria-pressed={start === 'three'} onClick={() => restart('three')}>Three catalysts</button>
      </div>
      <div className="xp-controls">
        <span>Click to:</span>
        <button className="btn small" aria-pressed={tool === 'break'} onClick={() => setTool('break')}>break a link or remove a catalyst</button>
        <button className="btn small" aria-pressed={tool === 'link'} onClick={() => setTool('link')}>add a link</button>
        <button className="btn small" aria-pressed={tool === 'catalyst'} onClick={() => setTool('catalyst')}>add a catalyst</button>
      </div>
      <span>
        Decay probability <Scrub value={p.pd} min={0} max={0.05} step={0.001} digits={3} label="decay probability per step" onChange={(v) => set({ pd: v })} /> per link per step.
      </span>
      <div className="xf-checks">
        <label><input type="checkbox" checked={p.inhibition} onChange={(e) => set({ inhibition: e.target.checked })} /> bond inhibition (McMullin’s missing rule)</label>
        <label><input type="checkbox" checked={p.catalystInhibition} onChange={(e) => set({ catalystInhibition: e.target.checked })} /> no bonding next to a catalyst (this site’s)</label>
        <label><input type="checkbox" checked={p.kMobility < 1} onChange={(e) => set({ kMobility: e.target.checked ? SCL_DEFAULTS.kMobility : 1 })} /> slow catalyst (this site’s)</label>
      </div>
      <span className="xp-readout" aria-live="polite">step <b>{fmt(s.t)}</b> · <b>{cells}</b> of <b>{catalystsOf(s).length}</b> {catalystsOf(s).length === 1 ? 'catalyst' : 'catalysts'} in a closed cell</span>
    </div>}>
      <div ref={box}><SclView s={s} version={sim.version} label="A sandbox of the 1974 chemistry" onPoint={onPoint} /></div>
    </Figure>
  );
}
