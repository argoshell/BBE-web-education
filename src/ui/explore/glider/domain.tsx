// Figures for "Autopoiesis in the Game of Life" about what a glider's surroundings can do to it (Beer 2014): the editor
// of its 24 environment cells with the count of every class, the map F on its 16 states, and structural coupling.

import { useMemo, useRef, useState } from 'react';
import {
  CLASS_FROM_CANONICAL, CLASSES, classOf, F, frameLattice, GLIDER_STATES, perturb, perturbedNext, SQUARE, stepLattice,
  trackGlider, type Cell, type Form, type Lattice, type PerturbClass, type Tracked,
} from '../../../sim/analysis/glider';
import { RandomState } from '../../../sim/core/random';
import { useJob } from '../../hooks/useJob';
import { useTheme } from '../../theme';
import { Figure, Goal } from '../widgets';
import { AfterView, ClassList, ClassName, EnvEditor, LatticeView, St, StLabel, type Outline } from './parts';
import { CLASS_COLOR, classColor, NULL_CLASS, regionAt, stateOf } from './style';
import { useTicker } from './useTicker';

const fmt = (x: number) => x.toLocaleString('en-US');
const bitsOf = (...cells: number[]) => cells.reduce((m, e) => m | (1 << (e - 1)), 0);
const ALL = 1 << 24;
const pct = (n: number) => `${((100 * n) / ALL).toFixed(2)}%`;

// ------------------------------------------------------------------ 3. everything a glider can survive

/** What one update does to a canonical glider under pattern p. */
function outcome(form: Form, p: number) {
  const c = perturb(form, p)[0];
  const cls = c ? classOf(form, c) : null;
  const cont = c ? { name: GLIDER_STATES[c.state].name, r: SQUARE[0] + c.dr, c: SQUARE[1] + c.dc } : null;
  return { cont, cls };
}

type Domain = ReturnType<typeof useDomain>;
const useDomain = () => useJob('glider.domain', useMemo(() => ({ forms: 'W+R' as const }), []));

function ClassTable({ form, current, job }: { form: Form; current: PerturbClass | 'dead'; job: Domain }) {
  const d = job.value;
  const row = (k: PerturbClass) => {
    const t = CLASS_FROM_CANONICAL[k];
    return (
      <tr key={k} className={t.form === form && current === k ? 'xg-on' : undefined}>
        <th><ClassName k={k} />{k === NULL_CLASS[t.form] ? <span className="xg-null"> null</span> : null}</th>
        <td><St name={`${t.form}0R`} /> → <St name={t.to} /></td>
        <td className="num">{d ? fmt(d.counts[k]) : '…'}</td>
      </tr>
    );
  };
  const total = (f: Form) => (d ? CLASSES.filter((k) => CLASS_FROM_CANONICAL[k].form === f).reduce((s, k) => s + d.counts[k], 0) : 0);
  const dead = (f: Form) => (
    <tr className={f === form && current === 'dead' ? 'xg-on' : undefined}>
      <th>destroyed</th><td><St name={`${f}0R`} /> → nothing</td><td className="num">{d ? <>{fmt(d.destroyed[f])} <span className="xg-null">({pct(d.destroyed[f])})</span></> : '…'}</td>
    </tr>
  );
  return (
    <div>
      <h3 className="xp-panel-title">All 16,777,216 patterns</h3>
      <div className="xp-table-wrap" style={{ margin: 0 }}>
        <table className="xp-table xg-table">
          <thead><tr><th>class</th><th>takes</th><th>patterns</th></tr></thead>
          <tbody>
            {CLASSES.filter((k) => CLASS_FROM_CANONICAL[k].form === 'W').map(row)}
            {dead('W')}
            <tr className="xg-sum"><th>the wedge survives</th><td /><td className="num">{d ? fmt(total('W')) : '…'}</td></tr>
            {CLASSES.filter((k) => CLASS_FROM_CANONICAL[k].form === 'R').map(row)}
            {dead('R')}
            <tr className="xg-sum"><th>the rocket survives</th><td /><td className="num">{d ? fmt(total('R')) : '…'}</td></tr>
          </tbody>
        </table>
      </div>
      <p className="xp-panel-caption">
        <span>{d
          ? <>Counted by trying every pattern of the 24 cells on each form, in your browser just now ({((job.ms ?? 0) / 1000).toFixed(1)} s). {fmt(d.shared)} patterns are BLACK for the wedge and GRAY for the rocket; all other classes are disjoint. Either form survives {fmt(d.knowable)} patterns in all.</>
          : <>Trying every pattern of the 24 cells on each form…</>}</span>
      </p>
    </div>
  );
}

export function PerturbFigure() {
  const [form, setForm] = useState<Form>('W');
  const [p, setP] = useState(0);
  const [showRoles, setShowRoles] = useState(false);
  const [seen, setSeen] = useState<PerturbClass[]>([]);
  const rs = useRef(new RandomState(2014));
  const domain = useDomain();
  const { cont, cls } = useMemo(() => outcome(form, p), [form, p]);
  const next = useMemo(() => perturbedNext(form, p), [form, p]);
  const set = (f: Form, q: number) => {
    setForm(f); setP(q);
    const k = outcome(f, q).cls;
    if (k && !seen.includes(k)) setSeen([...seen, k]);
  };
  const changed = seen.some((k) => k !== 'BLACK' && k !== 'GRAY');
  const roles = showRoles && cls ? domain.value?.roles[cls] ?? null : null;
  return (
    <>
      <Figure wide>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">The glider and its surroundings</h3>
            <EnvEditor form={form} p={p} onToggle={(i) => set(form, p ^ (1 << i))} roles={roles} roleColor={cls ? CLASS_COLOR[cls] : undefined}
              label={`A ${form === 'W' ? 'wedge' : 'rocket'} glider with its boundary and its 24 environment cells`} />
            <div className="xp-panel-caption">
              <div className="xp-panel-controls">
                <button className="btn small" aria-pressed={form === 'W'} onClick={() => set('W', p)}>Wedge <St name="W0R" /></button>
                <button className="btn small" aria-pressed={form === 'R'} onClick={() => set('R', p)}>Rocket <St name="R0R" /></button>
                <button className="btn small" onClick={() => set(form, 0)}>Clear</button>
                <button className="btn small" onClick={() => set(form, Math.floor(rs.current.uniformRandom(0, 1) * ALL))}>Random</button>
              </div>
              <span>Click the numbered cells e1–e24 to switch them ON (purple). The glider’s ON cells are solid; its boundary of OFF cells is shaded.</span>
              <label className="chip"><input type="checkbox" checked={showRoles} onChange={(e) => setShowRoles(e.target.checked)} /> show what this class needs of each cell</label>
              {showRoles && (cls
                ? (roles ? <span>Thick border: must be as it is now. Dashed: only some patterns of these cells work. Faded: makes no difference to this class.</span> : <span>Counting…</span>)
                : <span>The glider is destroyed, so there is no class to show.</span>)}
            </div>
          </div>
          <div>
            <h3 className="xp-panel-title">One update later</h3>
            <AfterView form={form} next={next} cont={cont} cls={cls} label={cont ? `Still a glider, now in state ${cont.name}` : 'No glider: it has disintegrated'} />
            <div className="xp-panel-caption">
              {cont && cls
                ? <span><ClassName k={cls} />{cls === NULL_CLASS[form] ? ' (null)' : ''}: still a glider, now <St name={cont.name} />.{cls === NULL_CLASS[form] ? ' This is just what it would have become with nothing around it.' : ' Not what it would have become alone.'}</span>
                : <span><b>Destroyed.</b> No glider is left within one cell of where it was (dashed).</span>}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 14 }}><ClassTable form={form} current={cls ?? 'dead'} job={domain} /></div>
      </Figure>
      <Goal done={changed} hint={<>Turn on e13, e23 and e24 around the wedge.</>}>Find a pattern that changes the glider without destroying it: a class other than BLACK or GRAY.</Goal>
      <Goal done={seen.includes('GREEN')} hint={<>Five cells around the rocket: e6, e7, e8, e13 and e15.</>}>Find a pattern that leaves the rocket a rocket (GREEN).</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 4. the glider's map

interface Node { name: string; x: number; y: number; top?: boolean }
const D = 64, BOX = 46;
/** The four null cycles (BLACK and GRAY in turn), each placed toward the corner it glides to. */
const CYCLES = (() => {
  const seen = new Set<string>();
  const out: { names: string[]; dir: Cell; cx: number; cy: number }[] = [];
  for (const s of GLIDER_STATES) {
    if (s.form !== 'W' || seen.has(s.name)) continue;
    const names = [s.name];
    let g = s.name, dr = 0, dc = 0;
    for (let k = 0; k < 4; k++) {
      const f = F(g, NULL_CLASS[g[0] as Form])!;
      dr += f.dr; dc += f.dc; g = f.to;
      if (k < 3) names.push(g);
    }
    names.forEach((n) => seen.add(n));
    out.push({ names, dir: [dr, dc], cx: 260 + dc * 128, cy: 272 + dr * 134 });
  }
  return out;
})();
const NODES: Map<string, Node> = new Map(CYCLES.flatMap((cy) => cy.names.map((name, i) => {
  const [ox, oy] = [[-D, -D], [D, -D], [D, D], [-D, D]][i];
  return [name, { name, x: cy.cx + ox, y: cy.cy + oy, top: oy < 0 }] as const;
})));
const ARCS = GLIDER_STATES.flatMap((s) => CLASSES.map((k) => ({ from: s.name, k, to: F(s.name, k)?.to })).filter((a): a is { from: string; k: PerturbClass; to: string } => !!a.to));

/** An arc from one node to another, bent to its left unless straight, cut short at both boxes, with an arrowhead. */
function arcPath(a: Node, b: Node, bend: number) {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  const mx = (a.x + b.x) / 2 - (dy / len) * bend * len, my = (a.y + b.y) / 2 + (dx / len) * bend * len;
  const at = (t: number) => [(1 - t) ** 2 * a.x + 2 * (1 - t) * t * mx + t * t * b.x, (1 - t) ** 2 * a.y + 2 * (1 - t) * t * my + t * t * b.y];
  const t0 = 30 / len, t1 = 1 - 34 / len;
  const pts: number[][] = [];
  for (let k = 0; k <= 16; k++) pts.push(at(t0 + ((t1 - t0) * k) / 16));
  const [ex, ey] = pts[16], [px, py] = pts[15];
  const ang = Math.atan2(ey - py, ex - px), h = 7;
  const head = `M${ex + h * Math.cos(ang)} ${ey + h * Math.sin(ang)}L${ex - h * Math.cos(ang - 0.5)} ${ey - h * Math.sin(ang - 0.5)}L${ex - h * Math.cos(ang + 0.5)} ${ey - h * Math.sin(ang + 0.5)}Z`;
  return { line: `M${pts.map((q) => q.map((v) => v.toFixed(1)).join(' ')).join('L')}`, head };
}

function Arc({ a, b, color, width, opacity = 1, bend }: { a: Node; b: Node; color: string; width: number; opacity?: number; bend: number }) {
  const { line, head } = arcPath(a, b, bend);
  return <g opacity={opacity}><path d={line} stroke={color} strokeWidth={width} fill="none" /><path d={head} fill={color} /></g>;
}

function Pictogram({ name, x, y, size }: { name: string; x: number; y: number; size: number }) {
  const cell = size / 3;
  return <>{stateOf(name).on.map(([r, c]) => <rect key={`${r}${c}`} x={x + c * cell + 0.8} y={y + r * cell + 0.8} width={cell - 1.6} height={cell - 1.6} rx={1.5} fill="var(--text-primary)" />)}</>;
}

export function MapFigure() {
  const [start, setStart] = useState('W0R');
  const [hist, setHist] = useState<{ k: PerturbClass; to: string | null }[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [solved, setSolved] = useState(false);
  const cur = hist.length ? hist[hist.length - 1].to : start;
  const apply = (k: PerturbClass) => {
    if (!cur) return;
    const to = F(cur, k)?.to ?? null;
    const h = [...hist, { k, to }];
    setHist(h);
    if (start === 'W0R' && h.length === 4 && to === 'WpiL') setSolved(true);
  };
  const reset = (s: string) => { setStart(s); setHist([]); };
  const isNull = (k: PerturbClass) => k === 'BLACK' || k === 'GRAY';
  return (
    <>
      <Figure wide caption={<>
        <div className="xp-controls xg-classes">
          {CLASSES.map((k) => <button key={k} className="btn small" disabled={!cur} onClick={() => apply(k)}><ClassName k={k} /></button>)}
          <button className="btn small" onClick={() => reset(start)}>Start again</button>
        </div>
        <span>
          {hist.length === 0 ? <>The glider is in state <St name={start} />. Apply a perturbation of any class, or click a state to start there.</>
            : <><St name={start} />{hist.map((h, i) => <span key={i}> →<span className="xg-step" style={{ color: CLASS_COLOR[h.k] }}>{h.k}</span>→ {h.to ? <St name={h.to} /> : <b>destroyed</b>}</span>)}</>}
        </span>
        <label className="chip"><input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} /> show the arcs from every state</label>
      </>}>
        <h3 className="xp-panel-title">The glider’s map</h3>
        <svg className="xg-map" viewBox="0 0 520 548" role="group" aria-label="The 16 glider states, with arcs for the transitions each class of perturbation causes">
          {CYCLES.map((cy, i) => {
            const [dr, dc] = cy.dir, L = 18;
            const { line, head } = arcPath({ name: '', x: cy.cx - dc * L * 2.2, y: cy.cy - dr * L * 2.2 }, { name: '', x: cy.cx + dc * L * 2.2, y: cy.cy + dr * L * 2.2 }, 0);
            return <g key={i} opacity={0.5}><path d={line} stroke="var(--axis)" strokeWidth={3} fill="none" /><path d={head} fill="var(--axis)" /></g>;
          })}
          {showAll && ARCS.filter((a) => !isNull(a.k) && a.from !== cur).map((a, i) => (
            <Arc key={i} a={NODES.get(a.from)!} b={NODES.get(a.to)!} color={CLASS_COLOR[a.k]} width={1.2} opacity={0.35} bend={0.12} />
          ))}
          {ARCS.filter((a) => isNull(a.k)).map((a, i) => <Arc key={`n${i}`} a={NODES.get(a.from)!} b={NODES.get(a.to)!} color={CLASS_COLOR[a.k]} width={2} bend={0} />)}
          {cur && ARCS.filter((a) => a.from === cur && !isNull(a.k)).map((a, i) => (
            <Arc key={`c${i}`} a={NODES.get(a.from)!} b={NODES.get(a.to)!} color={CLASS_COLOR[a.k]} width={3} bend={0.12} />
          ))}
          {[...NODES.values()].map((n) => (
            <g key={n.name} role="button" tabIndex={0} aria-label={`Start at state ${n.name}`} className="xg-node" onClick={() => reset(n.name)}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); reset(n.name); } }}>
              <rect x={n.x - BOX / 2} y={n.y - BOX / 2} width={BOX} height={BOX} rx={8} fill="var(--surface-1)"
                stroke={n.name === cur ? 'var(--accent)' : 'var(--axis)'} strokeWidth={n.name === cur ? 4 : 1.2} />
              <Pictogram name={n.name} x={n.x - 15} y={n.y - 15} size={30} />
              <StLabel name={n.name} x={n.x} y={n.top ? n.y - BOX / 2 - 10 : n.y + BOX / 2 + 21} size={17} fill={n.name === cur ? 'var(--accent)' : 'var(--text-secondary)'} />
            </g>
          ))}
        </svg>
        <p className="xp-panel-caption"><span>Each corner holds the four states a glider passes through when nothing disturbs it (BLACK and GRAY arcs in turn), gliding toward that corner (grey arrow). {showAll ? 'All other arcs are faint; ' : ''}The current state’s other arcs are bold.</span></p>
      </Figure>
      <Goal done={solved} hint={<>Start with BLUE. Beer (2014) gives two routes; one is BLUE, BROWN, GREEN, GRAY.</>}>
        Starting from <St name="W0R" />, reach <St name="WpiL" /> (the same wedge, turned round and mirrored) in exactly four perturbations.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ 5. structural coupling

const T = 30, ORIGIN = 9;
const EXAMPLES: { label: string; p: number }[] = [
  { label: 'BROWN: glider lasts 1 update', p: bitsOf(1, 2, 6, 15, 17, 18) },
  { label: 'BROWN: glider lasts 3 updates', p: bitsOf(3, 5, 6, 8, 9, 10, 15, 17, 18) },
  { label: 'ORANGE: glider goes on', p: bitsOf(6, 15, 20, 21) },
];

interface Run { L: Lattice; t: number; tracked: Tracked | null; steps: { cls: PerturbClass | null; r: number; c: number }[]; lostAt: number | null }
const startRun = (p: number): Run => ({
  L: frameLattice('W', p, T, T, ORIGIN, ORIGIN), t: 0, tracked: { name: 'W0R', r: ORIGIN + SQUARE[0], c: ORIGIN + SQUARE[1] }, steps: [], lostAt: null,
});
const wrap = (d: number) => ((d + T + T / 2) % T) - T / 2;

export function CouplingFigure() {
  const box = useRef<HTMLDivElement>(null);
  const theme = useTheme();
  const [p, setP] = useState(EXAMPLES[0].p);
  const [run, setRun] = useState(() => startRun(EXAMPLES[0].p));
  const [playing, setPlaying] = useState(false);
  const [turned, setTurned] = useState(false);
  const impose = (q: number) => { setP(q); setRun(startRun(q)); };
  const step = (n: number) => {
    let { L, tracked, lostAt } = run;
    const steps = run.steps.slice();
    let t = run.t;
    for (let k = 0; k < n; k++) {
      L = stepLattice(L); t++;
      if (!tracked) continue;
      const next = trackGlider(L, tracked);
      if (next) steps.push({ cls: next.cls, r: next.r, c: next.c }); else lostAt = t;
      tracked = next;
    }
    setRun({ L, t, tracked, steps, lostAt });
    // Gliding back the way it came: alive for eight updates or more, its last four moving it up and to the left
    if (tracked && steps.length >= 8) {
      const a = steps[steps.length - 5], b = steps[steps.length - 1];
      if (wrap(b.r - a.r) === -1 && wrap(b.c - a.c) === -1) setTurned(true);
    }
  };
  useTicker(box, playing, 5, step);
  const outlines = useMemo<Outline[]>(() => {
    if (!run.tracked) return [];
    const last = run.steps[run.steps.length - 1]?.cls;
    return [{ cells: regionAt(run.tracked.name, run.tracked.r, run.tracked.c), color: last ? classColor(theme, last) : theme.accent, width: 3 }];
  }, [run, theme]);
  const shown = run.steps.slice(0, 8);
  const debris = run.tracked ? 0 : run.L.cells.reduce((a, b) => a + b, 0);
  return (
    <>
      <Figure wide caption={<span>The pattern in <i>Imposed once</i> is set around the wedge at the start; after that, every cell follows Life, the glider’s surroundings included. The glider’s outline takes the colour of each update’s class, and goes when the glider is destroyed. The counts are of updates the glider survives: the debris it leaves is no longer a glider, and can go on changing for much longer. The lattice wraps round at its edges.</span>}>
        <div className="xp-fig-grid" ref={box}>
          <div>
            <h3 className="xp-panel-title">Imposed once</h3>
            <EnvEditor form="W" p={p} onToggle={(i) => impose(p ^ (1 << i))} label="The wedge and the pattern imposed on its 24 environment cells" />
            <div className="xp-panel-caption">
              <div className="xp-panel-controls">
                {EXAMPLES.map((e) => <button key={e.label} className="btn small" aria-pressed={p === e.p} onClick={() => impose(e.p)}>{e.label}</button>)}
                <button className="btn small" onClick={() => impose(0)}>Clear</button>
              </div>
              <span>Click cells to change the pattern; the run starts again.</span>
            </div>
          </div>
          <div>
            <h3 className="xp-panel-title">Then Life runs</h3>
            <LatticeView L={run.L} outlines={outlines} maxSize={400} label="The lattice as Life runs on from the imposed pattern" />
            <div className="xp-panel-caption">
              <div className="xp-panel-controls">
                <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
                <button className="btn small" onClick={() => step(1)}>Step</button>
                <button className="btn small" onClick={() => { setRun(startRun(p)); setPlaying(false); }}>Start again</button>
              </div>
              <span>
                Update {run.t}.{' '}
                {run.steps.length > 0 && <>Classes: <ClassList list={shown.map((s) => s.cls)} />{run.steps.length > shown.length ? ` and ${run.steps.length - shown.length} more` : ''}. </>}
                {run.tracked ? <>Still a glider: <St name={run.tracked.name} />.</> : <><b>The glider was destroyed after {run.lostAt! - 1} {run.lostAt === 2 ? 'update' : 'updates'}.</b> {debris > 0 ? <>What is left is debris, not a glider: {debris} cells ON.</> : <>Its debris has died out too.</>}</>}
              </span>
            </div>
          </div>
        </div>
      </Figure>
      <Goal done={turned} hint={<>Four cells do it: e6, e15, e17 and e18. That pattern is in the BROWN class.</>}>
        Find a pattern that turns the wedge round for good, so that it glides back up and to the left.
      </Goal>
    </>
  );
}

const LEVELS = 12;

export function CouplingCountFigure() {
  const job = useJob('glider.coupling', useMemo(() => ({ form: 'W' as const }), []));
  const c = job.value;
  const totals = c ? Array.from({ length: LEVELS }, (_, i) => Object.values(c.alive).reduce((s, a) => s + a![i + 1], 0)) : null;
  const W = 400, H = 210, x0 = 50, y0 = 18, y1 = H - 26;
  const y = (v: number) => y1 - ((Math.log10(v) - 3) / 2) * (y1 - y0);
  const bw = (W - x0 - 10) / LEVELS;
  return (
    <Figure caption={<span>{c
      ? <>Of the {fmt(totals![0])} patterns a wedge survives, how many leave it a glider after each number of updates when everything then follows Life (log scale). Computed in your browser by running each one ({((job.ms ?? 0) / 1000).toFixed(1)} s).</>
      : <>Running each of the 72,440 survivable patterns forward…</>}</span>}>
      <h3 className="xp-panel-title">Still a glider after each update</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="xg-chart" role="img" aria-label="Number of patterns after which the wedge is still a glider, by update">
        {[1000, 10000, 100000].map((v) => (
          <g key={v}>
            <line x1={x0} x2={W - 6} y1={y(v)} y2={y(v)} stroke="var(--grid)" />
            <text x={x0 - 6} y={y(v) + 4} textAnchor="end" fontSize={12} fill="var(--text-muted)">{v === 1000 ? '1,000' : v === 10000 ? '10,000' : '100,000'}</text>
          </g>
        ))}
        {totals?.map((v, i) => (
          <g key={i}>
            <rect x={x0 + i * bw + 2} y={y(v)} width={bw - 4} height={y1 - y(v)} rx={2} fill="var(--accent)" opacity={0.8} />
            {[0, 1, 4, 9].includes(i) && <text x={x0 + (i + 0.5) * bw} y={y(v) - 5} textAnchor="middle" fontSize={12} fill="var(--text-primary)">{fmt(v)}</text>}
            <text x={x0 + (i + 0.5) * bw} y={H - 8} textAnchor="middle" fontSize={12} fill="var(--text-muted)">{i + 1}</text>
          </g>
        ))}
        <line x1={x0} x2={W - 6} y1={y1} y2={y1} stroke="var(--axis)" />
      </svg>
      {c && (
        <div className="xp-panel-caption">
          <span>The sequences of classes that last five updates, and how many patterns follow each:</span>
          <ul className="xg-paths">
            {c.paths.map((q) => <li key={q.seq.join()}><ClassList list={q.seq} /> <span className="num">({fmt(q.count)})</span></li>)}
          </ul>
        </div>
      )}
    </Figure>
  );
}
