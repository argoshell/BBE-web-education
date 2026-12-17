// Figures for "Autopoiesis in the Game of Life" that run Life on a lattice: the random soup, one cell's process, the
// organization of a block, a blinker and a glider, and the sandbox (Beer 2014, 2015).

import { useMemo, useRef, useState } from 'react';
import {
  density, emptyLattice, findGliders, organization, placeGlider, processCensus, processKind, randomLattice, stepLattice,
  trackGlider, type Cell, type Lattice, type PerturbClass, type ProcessKind, type Tracked,
} from '../../../sim/analysis/glider';
import { useCanvas } from '../../hooks/useCanvas';
import { useTheme } from '../../theme';
import { Figure } from '../widgets';
import { ClassList, LatticeView, St, type Outline } from './parts';
import { autoplay, classColor, PROCESS_COLOR, PROCESS_LABEL, regionAt } from './style';
import { useTicker } from './useTicker';

const fmt = (x: number) => x.toLocaleString('en-US');

// ------------------------------------------------------------------ 0. the soup

const SOUP = 100;

interface Soup { L: Lattice; t: number; dens: number[] }
const newSoup = (seed: number): Soup => { const L = randomLattice(SOUP, SOUP, 0.5, seed); return { L, t: 0, dens: [density(L)] }; };

function DensityTrace({ dens }: { dens: number[] }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(64, (ctx, w, h) => {
    const T = Math.max(1000, dens.length - 1), x = (t: number) => 34 + (t / T) * (w - 42), y = (d: number) => 6 + (1 - d / 0.5) * (h - 18);
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(34, y(0)); ctx.lineTo(w - 8, y(0)); ctx.stroke();
    ctx.fillStyle = theme.muted; ctx.font = '10px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('0.5', 30, y(0.5)); ctx.fillText('0', 30, y(0));
    ctx.textAlign = 'right'; ctx.textBaseline = 'top'; ctx.fillText(`update ${fmt(T)}`, w - 8, y(0) + 2);
    ctx.strokeStyle = theme.accent; ctx.lineWidth = 1.6; ctx.beginPath();
    dens.forEach((d, t) => (t ? ctx.lineTo(x(t), y(d)) : ctx.moveTo(x(t), y(d))));
    ctx.stroke();
  }, [dens.length, theme]);
  return <div ref={boxRef} className="canvas-box" style={{ marginTop: 6 }}><canvas ref={canvasRef} role="img" aria-label="Fraction of cells ON at each update" /></div>;
}

export function SoupFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(1);
  const [soup, setSoup] = useState(() => newSoup(1));
  const [playing, setPlaying] = useState(autoplay);
  const advance = (n: number) => setSoup((s) => {
    let L = s.L;
    const dens = s.dens.slice();
    for (let k = 0; k < n; k++) { L = stepLattice(L); dens.push(density(L)); }
    return { L, t: s.t + n, dens };
  });
  useTicker(box, playing, 30, advance);
  const gliders = useMemo(() => findGliders(soup.L), [soup.L]);
  const theme = useTheme();
  const outlines = useMemo<Outline[]>(() => gliders.map((g) => ({ cells: regionAt(g.name, g.r, g.c), color: theme.accent, width: 2 })), [gliders, theme]);
  return (
    <Figure caption={<>
      <span>Conway’s Game of Life on a 100 × 100 lattice that wraps round at its edges, started with each cell ON (solid) at random with probability one half. Gliders are outlined.</span>
      <div className="xp-controls">
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={() => advance(100)}>+100 updates</button>
        <button className="btn small" onClick={() => { setSeed(seed + 1); setSoup(newSoup(seed + 1)); }}>New soup</button>
        <span className="xp-readout">update <b>{fmt(soup.t)}</b> · <b>{(100 * soup.dens[soup.dens.length - 1]).toFixed(1)}%</b> of cells ON · <b>{gliders.length}</b> {gliders.length === 1 ? 'glider' : 'gliders'}</span>
      </div>
    </>}>
      <div ref={box}>
        <LatticeView L={soup.L} outlines={outlines} label="A lattice of Life cells evolving from a random start" />
        <DensityTrace dens={soup.dens} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 1. one cell's process

const CENSUS = processCensus();
const KINDS: ProcessKind[] = ['production', 'destruction', '1-maintenance', '0-maintenance', 'null'];
const KIND_TEXT: Record<ProcessKind, string> = {
  production: 'an OFF cell turns ON', destruction: 'an ON cell turns OFF', '1-maintenance': 'an ON cell stays ON',
  '0-maintenance': 'an OFF cell stays OFF', null: 'an OFF cell with no ON neighbours stays OFF',
};

function KindSwatch({ kind }: { kind: ProcessKind }) {
  return <i className="xg-swatch" style={{ background: kind === 'null' ? 'transparent' : PROCESS_COLOR[kind], borderStyle: kind === 'null' ? 'dashed' : 'solid' }} />;
}

export function ProcessFigure() {
  // Bit 3 * row + column of the 3 x 3 neighbourhood; the centre is bit 4
  const [m, setM] = useState(0b000_011_010);
  const centre = (m >>> 4) & 1;
  let nbrs = 0;
  for (let b = 0; b < 9; b++) if (b !== 4 && (m >>> b) & 1) nbrs |= 1 << (b > 4 ? b - 1 : b);
  const kind = processKind(centre, nbrs);
  const next = kind === 'production' || kind === '1-maintenance' ? 1 : 0;
  const count = (nbrs.toString(2).match(/1/g) ?? []).length;
  const S = 44;
  return (
    <Figure caption={<span>Click cells to change the neighbourhood. Life’s rule is the same everywhere: a cell is ON at the next update if exactly three of its eight neighbours are ON now, or if it is ON and exactly two are.</span>}>
      <div className="xp-fig-grid side-wide">
        <div>
          <h3 className="xp-panel-title">One cell and its neighbours</h3>
          <div className="xg-proc">
            <svg viewBox={`-2 -2 ${3 * S + 4} ${3 * S + 4}`} className="xg-proc-grid" role="group" aria-label="A cell and its eight neighbours">
              {Array.from({ length: 9 }, (_, b) => {
                const on = (m >>> b) & 1, x = (b % 3) * S, y = Math.floor(b / 3) * S;
                return (
                  <g key={b} role="button" tabIndex={0} aria-pressed={!!on} aria-label={b === 4 ? 'The centre cell' : `Neighbour ${b < 4 ? b + 1 : b}`} className="xg-env"
                    onClick={() => setM(m ^ (1 << b))} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setM(m ^ (1 << b)); } }}>
                    <rect x={x + 2} y={y + 2} width={S - 4} height={S - 4} rx={5} fill={on ? 'var(--text-primary)' : 'var(--surface-1)'} stroke={b === 4 ? 'var(--accent)' : 'var(--axis)'} strokeWidth={b === 4 ? 3 : 1.2} />
                  </g>
                );
              })}
            </svg>
            <span className="xg-proc-arrow" aria-hidden>→</span>
            <svg viewBox={`-2 -2 ${S + 4} ${S + 4}`} className="xg-proc-next" role="img" aria-label={`Next, the centre cell is ${next ? 'ON' : 'OFF'}`}>
              <rect x={2} y={2} width={S - 4} height={S - 4} rx={5} fill={next ? 'var(--text-primary)' : 'var(--surface-1)'} stroke="var(--accent)" strokeWidth={3} />
            </svg>
          </div>
          <p className="xp-panel-caption"><span>The centre is {centre ? 'ON' : 'OFF'} with {count} ON {count === 1 ? 'neighbour' : 'neighbours'}: a <b><KindSwatch kind={kind} /> {PROCESS_LABEL[kind]}</b> process ({KIND_TEXT[kind]}).</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">All 512 processes</h3>
          <div className="xp-bars">
            {KINDS.map((k) => (
              <div key={k} className={`xp-bar-row xg-bar-row${k === kind ? ' on' : ''}`}>
                <span className="xp-bar-label"><KindSwatch kind={k} /> {PROCESS_LABEL[k]}</span>
                <span className="xp-bar-track"><span className="xp-bar" style={{ width: `${(100 * CENSUS.all.get(k)!) / 199}%`, background: 'var(--muted-mark)', borderColor: 'var(--axis)' }} /></span>
                <span className="xp-bar-val num">{CENSUS.all.get(k)}</span>
              </div>
            ))}
          </div>
          <p className="xp-panel-caption"><span>Two states of a cell times 2<sup>8</sup> neighbourhoods: 512 ways a cell can be placed, each a process with its kind. {CENSUS.all.get('destruction')! + CENSUS.all.get('0-maintenance')! + 1} of them leave the cell OFF.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. the organization of a pattern

type PatternKey = 'block' | 'blinker' | 'glider';
const ORG_N = 10;
const PATTERNS: Record<PatternKey, { on: Cell[]; period: number; shift: Cell; name: string }> = {
  block: { on: [[4, 4], [4, 5], [5, 4], [5, 5]], period: 1, shift: [0, 0], name: 'Block' },
  blinker: { on: [[3, 4], [4, 4], [5, 4]], period: 2, shift: [0, 0], name: 'Blinker' },
  glider: { on: [[3, 4], [4, 5], [5, 3], [5, 4], [5, 5]], period: 4, shift: [1, 1], name: 'Glider' },
};

const latticeOf = (on: Cell[]) => {
  const L = emptyLattice(ORG_N, ORG_N);
  for (const [r, c] of on) L.cells[r * ORG_N + c] = 1;
  return L;
};

/** The process at every cell that is ON or next to an ON cell, on the torus. */
function latticeProcesses(L: Lattice): Map<number, Exclude<ProcessKind, 'null'>> {
  const out = new Map<number, Exclude<ProcessKind, 'null'>>();
  const { rows, cols, cells } = L;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let n = 0, near = cells[r * cols + c];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const v = cells[((r + dr + rows) % rows) * cols + ((c + dc + cols) % cols)];
      if (v) { n++; near = 1; }
    }
    if (!near) continue;
    // processKind needs only the count, so any n of the eight bits will do
    const kind = processKind(cells[r * cols + c], (1 << n) - 1);
    if (kind !== 'null') out.set(r * cols + c, kind);
  }
  return out;
}

const PROCESS_KINDS: Exclude<ProcessKind, 'null'>[] = ['production', 'destruction', '1-maintenance', '0-maintenance'];

export function OrganizationFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [key, setKey] = useState<PatternKey>('glider');
  const [L, setL] = useState(() => latticeOf(PATTERNS.glider.on));
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const step = (n: number) => { setL((x) => { let y = x; for (let k = 0; k < n; k++) y = stepLattice(y); return y; }); setT((x) => x + n); };
  useTicker(box, playing, 2, step);
  const pick = (k: PatternKey) => { setKey(k); setL(latticeOf(PATTERNS[k].on)); setT(0); };
  const procs = useMemo(() => latticeProcesses(L), [L]);
  const counts = new Map<string, number>();
  for (const k of procs.values()) counts.set(k, (counts.get(k) ?? 0) + 1);
  const P = PATTERNS[key];
  // The intact pattern's whole cycle (Beer 2015): its processes and their dependency links
  const org = useMemo(() => {
    const cycle: Cell[][] = [];
    let X = latticeOf(PATTERNS[key].on);
    for (let k = 0; k < PATTERNS[key].period; k++) {
      cycle.push(Array.from(X.cells.keys()).filter((i) => X.cells[i]).map((i): Cell => [Math.floor(i / ORG_N), i % ORG_N]));
      X = stepLattice(X);
    }
    return organization(cycle, PATTERNS[key].shift);
  }, [key]);
  const S = 32;
  const toggle = (i: number) => setL((x) => { const cells = x.cells.slice(); cells[i] ^= 1; return { ...x, cells }; });
  return (
    <Figure caption={<>
      <div className="xp-legend xg-legend">{PROCESS_KINDS.map((k) => <span key={k}><i className="xg-swatch" style={{ background: PROCESS_COLOR[k] }} />{PROCESS_LABEL[k]}</span>)}</div>
      <span>Each cell that is ON or next to an ON cell is coloured by the process happening there at this update. Click any cell to switch it, then step on.</span>
    </>}>
      <div ref={box}>
        <h3 className="xp-panel-title">{P.name}, update {t}</h3>
        <svg className="xg-grid xg-org" viewBox={`-2 -2 ${ORG_N * S + 4} ${ORG_N * S + 4}`} role="group" aria-label={`${P.name} on a small lattice, with the process at each cell`}>
          <rect x={0} y={0} width={ORG_N * S} height={ORG_N * S} fill="var(--surface-2)" />
          {Array.from({ length: ORG_N * ORG_N }, (_, i) => {
            const r = Math.floor(i / ORG_N), c = i % ORG_N, kind = procs.get(i), on = L.cells[i];
            return (
              <g key={i} role="button" tabIndex={-1} aria-label={`Cell ${r + 1}, ${c + 1}${on ? ', ON' : ''}`} className="xg-env" onClick={() => toggle(i)}>
                <rect x={c * S + 1.5} y={r * S + 1.5} width={S - 3} height={S - 3} rx={4}
                  fill={kind ? PROCESS_COLOR[kind] : on ? 'var(--text-primary)' : 'var(--surface-2)'}
                  stroke={kind ? 'var(--axis)' : 'var(--grid)'} strokeWidth={kind === '0-maintenance' ? 1.5 : 1} />
              </g>
            );
          })}
        </svg>
        <div className="xp-panel-caption">
          <div className="xp-panel-controls">
            {(Object.keys(PATTERNS) as PatternKey[]).map((k) => <button key={k} className="btn small" aria-pressed={key === k} onClick={() => pick(k)}>{PATTERNS[k].name}</button>)}
            <button className="btn small" onClick={() => step(1)}>Step</button>
            <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
            <button className="btn small" onClick={() => pick(key)}>Start again</button>
          </div>
          <span>This update: {PROCESS_KINDS.map((k) => `${counts.get(k) ?? 0} ${PROCESS_LABEL[k]}`).join(', ')}.</span>
          <span>Over its whole cycle of {P.period} {P.period === 1 ? 'update' : 'updates'}, the intact {P.name.toLowerCase()} is a network of <b>{org.processes}</b> processes joined by <b>{org.links}</b> dependency links.</span>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. sandbox

const SAND = 32;

interface Sand { L: Lattice; t: number; tracked: Tracked | null; steps: { cls: PerturbClass | null; name: string }[]; lostAt: number | null }

const newSand = (): Sand => {
  const L = emptyLattice(SAND, SAND);
  placeGlider(L, 'W0R', 6, 6);
  return { L, t: 0, tracked: { name: 'W0R', r: 6, c: 6 }, steps: [], lostAt: null };
};

export function SandboxFigure() {
  const box = useRef<HTMLDivElement>(null);
  const [s, setS] = useState(newSand);
  const [playing, setPlaying] = useState(false);
  const theme = useTheme();
  const step = (n: number) => setS((x) => {
    let { L, tracked, lostAt } = x;
    const steps = x.steps.slice();
    let t = x.t;
    for (let k = 0; k < n; k++) {
      L = stepLattice(L); t++;
      if (tracked) {
        const next = trackGlider(L, tracked);
        if (next) steps.push({ cls: next.cls, name: next.name }); else lostAt = t;
        tracked = next;
      }
    }
    return { L, t, tracked, steps, lostAt };
  });
  useTicker(box, playing, 6, step);
  const others = useMemo(() => findGliders(s.L), [s.L]);
  const outlines = useMemo<Outline[]>(() => {
    const out: Outline[] = others.filter((g) => !s.tracked || g.r !== s.tracked.r || g.c !== s.tracked.c)
      .map((g) => ({ cells: regionAt(g.name, g.r, g.c), color: theme.muted, width: 1.5, dash: [3, 3] }));
    if (s.tracked) {
      const last = s.steps[s.steps.length - 1]?.cls;
      out.push({ cells: regionAt(s.tracked.name, s.tracked.r, s.tracked.c), color: last ? classColor(theme, last) : theme.accent, width: 3 });
    }
    return out;
  }, [others, s.tracked, s.steps, theme]);
  const toggle = (r: number, c: number) => setS((x) => { const cells = x.L.cells.slice(); cells[r * SAND + c] ^= 1; return { ...x, L: { ...x.L, cells } }; });
  const addGlider = () => setS((x) => {
    const L = { ...x.L, cells: x.L.cells.slice() };
    for (let r = 4; r <= 10; r++) for (let c = 4; c <= 10; c++) L.cells[r * SAND + c] = 0;
    placeGlider(L, 'W0R', 6, 6);
    return { L, t: x.t, tracked: { name: 'W0R', r: 6, c: 6 }, steps: [], lostAt: null };
  });
  const nonNull = s.steps.filter((x) => x.cls && x.cls !== 'BLACK' && x.cls !== 'GRAY');
  return (
    <Figure wide caption={<>
      <div className="xp-controls">
        <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={() => step(1)}>Step</button>
        <button className="btn small" onClick={addGlider}>New glider</button>
        <button className="btn small" onClick={() => { setS({ L: emptyLattice(SAND, SAND), t: 0, tracked: null, steps: [], lostAt: null }); setPlaying(false); }}>Clear</button>
        <span className="xp-readout">update <b>{s.t}</b></span>
      </div>
      <span>
        Click cells to switch them. <i>New glider</i> puts a fresh <St name="W0R" /> near the top left, clearing the cells around it, and follows it: its outline takes the colour of the class of each update.{' '}
        {s.tracked
          ? s.steps.length === 0 ? <>It starts in state <St name={s.tracked.name} />.</> : <>It is now in state <St name={s.tracked.name} /> after {s.steps.length} {s.steps.length === 1 ? 'update' : 'updates'}{nonNull.length ? <>, of which {nonNull.length} changed it: <ClassList list={nonNull.slice(0, 6).map((x) => x.cls)} />{nonNull.length > 6 ? ' …' : ''}</> : ', all of them null so far'}.</>
          : s.lostAt !== null ? <>The glider disintegrated at update {s.lostAt}.</> : <>No glider is being followed.</>}
        {' '}Other gliders are dashed.
      </span>
    </>}>
      <div ref={box}><LatticeView L={s.L} outlines={outlines} onCell={toggle} maxSize={560} label="A Life lattice you can edit, with a glider followed through its states" /></div>
    </Figure>
  );
}
