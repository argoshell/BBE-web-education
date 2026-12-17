// Figures for "Telling your hand from the world" (Slocum, Downey & Beer 2000, §4): a stationary agent swings an arm with an
// opaque hand that its own rays can see, and catches falling circles with it. The scene, catching accuracy, what the rays
// report against which hits are the hand, the arm's path when the arm sensors are cut, the hand made transparent or its image
// mirrored, and all twelve evolved agents. Model in src/sim/agents/minimal/selfnonself.ts; analysis in
// src/sim/analysis/selfnonself.ts.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  HAND_SIZE, runSelf, SELF_ARM, SELF_OBJECT_SIZE, SELF_RAY_LENGTH, SELF_RAYS, SELF_SIZE, selfRayAngle, VISION_EDGE,
} from '../../../sim/agents/minimal/selfnonself';
import { BEST_SEED, bundle, deg, handInView, selfAgent, type SelfCondition } from '../../../sim/analysis/selfnonself';
import { LineChart, type Series } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme, type Theme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const AGENT = selfAgent();
const rad = (d: number) => (d * Math.PI) / 180;
const EDGE_DEG = deg(VISION_EDGE);
const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');

const handColor = (t: Theme) => t.series[1];
const objColor = (t: Theme) => t.accent;

type Side = 'left' | 'centre' | 'right';
const X0: Record<Side, number> = { left: -24, centre: 0, right: 24 };

function Pick<T extends string>({ label, value, options, set }: { label: string; value: T; options: [T, string][]; set: (v: T) => void }) {
  return (
    <span className="xp-controls" role="group" aria-label={label}>
      {label}:{' '}
      {options.map(([k, l]) => <button key={k} className="btn small" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}
    </span>
  );
}

// ------------------------------------------------------------------ the scene

const SW = 300, SH = 290, SC = 1.6, CX = SW / 2, CY = SH - 22;
const sx = (x: number) => CX + x * SC, sy = (y: number) => CY - y * SC;

function Scene({ run, k }: { run: ReturnType<typeof runSelf>; k: number }) {
  const theme = useTheme();
  const arm = run.arm[k], hx = SELF_ARM * Math.sin(arm), hy = SELF_ARM * Math.cos(arm);
  return (
    <svg viewBox={`0 0 ${SW} ${SH}`} className="xn-scene" role="img"
      aria-label={`The agent at the bottom with seven rays, its arm at ${fmt(deg(arm))} degrees, and the falling object`}>
      <path d={`M${sx(-SELF_ARM * Math.sin(VISION_EDGE * 1.6))} ${sy(SELF_ARM * Math.cos(VISION_EDGE * 1.6))} A${SELF_ARM * SC} ${SELF_ARM * SC} 0 0 1 ${sx(SELF_ARM * Math.sin(VISION_EDGE * 1.6))} ${sy(SELF_ARM * Math.cos(VISION_EDGE * 1.6))}`}
        fill="none" stroke={theme.grid} strokeDasharray="3 3" />
      {run.rays[k].map((len, i) => {
        const th = selfRayAngle(i), x0 = (SELF_SIZE / 2) * Math.sin(th), y0 = (SELF_SIZE / 2) * Math.cos(th);
        const hand = run.handRays[k][i], hit = len < SELF_RAY_LENGTH;
        return <line key={i} x1={sx(x0)} y1={sy(y0)} x2={sx(x0 + len * Math.sin(th))} y2={sy(y0 + len * Math.cos(th))}
          stroke={hand ? handColor(theme) : hit ? objColor(theme) : theme.muted} strokeWidth={hit ? 2 : 1} strokeOpacity={hit ? 0.95 : 0.35} />;
      })}
      <circle cx={sx(run.objX[k])} cy={sy(run.objY[k])} r={(SELF_OBJECT_SIZE / 2) * SC} fill={theme.surface2} stroke={theme.text} strokeWidth={1.5} />
      <line x1={sx(0)} y1={sy(0)} x2={sx(hx)} y2={sy(hy)} stroke={theme.text} strokeWidth={1} strokeDasharray="2 2" />
      <circle cx={sx(hx)} cy={sy(hy)} r={(HAND_SIZE / 2) * SC} fill={theme.text} />
      <circle cx={sx(0)} cy={sy(0)} r={(SELF_SIZE / 2) * SC} fill={theme.surface} stroke={theme.text2} strokeWidth={1.5} />
    </svg>
  );
}

function SceneLegend() {
  const theme = useTheme();
  return (
    <div className="legend">
      <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={objColor(theme)} strokeWidth={2} /></svg>ray on the object</span>
      <span className="chip"><svg width="18" height="8" aria-hidden><line x1="1" y1="4" x2="17" y2="4" stroke={handColor(theme)} strokeWidth={2} /></svg>ray on its hand</span>
      <span className="chip"><svg width="12" height="12" aria-hidden><circle cx="6" cy="6" r="4" fill={theme.text} /></svg>hand</span>
    </div>
  );
}

export function SceneFigure() {
  const [side, setSide] = useState<Side>('left');
  const [phi, setPhi] = useState(8);
  const [start, setStart] = useState<'left' | 'right'>('right');
  const run = useMemo(() => runSelf(AGENT, { x0: X0[side], phi: rad(phi), arm0: start === 'left' ? -VISION_EDGE : VISION_EDGE }, {}, true, 1), [side, phi, start]);
  const last = run.t.length - 1;
  const [k, setK] = useState(last);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  const frame = Math.min(k, last);
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now(), f = 0;
    const tick = (now: number) => {
      f += (now - prev) / 16;
      prev = now;
      const next = Math.floor(f);
      if (next >= last) { setK(last); setPlaying(false); return; }
      setK(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, last]);
  const change = (fn: () => void) => { setPlaying(false); fn(); setK(Number.MAX_SAFE_INTEGER); };
  const onHand = run.handRays[frame].filter(Boolean).length, onObj = run.rays[frame].filter((l, i) => l < SELF_RAY_LENGTH && !run.handRays[frame][i]).length;
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Object falls from the" value={side} set={(v) => change(() => setSide(v))} options={[['left', 'left'], ['centre', 'centre'], ['right', 'right']]} />
      <span>
        and reaches the hand’s arc at <Scrub value={phi} min={-22.5} max={22.5} step={0.5} digits={1} label="where the object ends" unit="°" onChange={(v) => change(() => setPhi(v))} />;
      </span>
      <Pick label="the arm starts at the" value={start} set={(v) => change(() => setStart(v))} options={[['left', 'left edge'], ['right', 'right edge']]} />
      <span>
        Time <Scrub value={run.t[frame]} min={0} max={run.t[last]} step={0.1} digits={1} label="time" onChange={(v) => { setPlaying(false); setK(Math.round(v / 0.1)); }} />{' '}
        <button className="btn small" onClick={() => { if (!playing) setK(0); setPlaying(!playing); }}>{playing ? 'pause' : 'play'}</button>
      </span>
      <span className="xp-readout" aria-live="polite">
        {onHand} {onHand === 1 ? 'ray' : 'rays'} on its hand, {onObj} on the object.{' '}
        {frame === last ? <>It ends <b>{fmt(deg(run.error), 2)}°</b> from the object’s centre.</> : null}
      </span>
    </div>}>
      <h3 className="xp-panel-title">The agent, its rays, its arm and the falling object</h3>
      <SceneLegend />
      <Scene run={run} k={frame} />
    </Figure>
  );
}

// ------------------------------------------------------------------ accuracy over many trials

export function AccuracyFigure() {
  const theme = useTheme();
  const job = useJob('self.accuracy', useMemo(() => ({ n: 31, cond: 'intact' as SelfCondition }), []));
  const v = job.value;
  if (!v) return <Figure><div className="xp-pending" style={{ height: 260 }}>Running 465 trials…</div></Figure>;
  return (
    <Figure caption={<span>
      For each place the object ends, 15 trials: objects from five starting offsets, the arm starting at the left edge, the
      centre or the right edge of vision. Over all of them, the hand ends on average <b>{fmt(v.meanError, 1)}°</b> from the object’s centre.
    </span>}>
      <h3 className="xp-panel-title">Where the hand ends against where the object ends</h3>
      <LineChart x={v.objDeg} series={[
        { label: 'perfect', values: v.objDeg, color: theme.muted, dash: [4, 4], width: 1 },
        { label: 'hand, mean', values: v.mean, color: handColor(theme), width: 2.5 },
        { label: 'mean + s.d.', values: v.mean.map((m, i) => m + v.sd[i]), color: handColor(theme), width: 1, dash: [2, 3] },
        { label: 'mean − s.d.', values: v.mean.map((m, i) => m - v.sd[i]), color: handColor(theme), width: 1, dash: [2, 3] },
      ]} yRange={[-EDGE_DEG - 8, EDGE_DEG + 8]} xLabel="where the object ends (°)" yLabel="hand (°)" height={240} legend={false} />
    </Figure>
  );
}

// ------------------------------------------------------------------ what the rays report, and which hits are the hand

const BIN = 4;

function RayGrid({ run, mode }: { run: ReturnType<typeof runSelf>; mode: 'report' | 'truth' }) {
  const theme = useTheme();
  const cols = Math.ceil(run.t.length / BIN), W = 300, H = 112, cw = W / cols, rh = H / SELF_RAYS, L = 44;
  const cells: React.ReactNode[] = [];
  for (let c = 0; c < cols; c++) {
    const k = Math.min(run.t.length - 1, c * BIN);
    for (let i = 0; i < SELF_RAYS; i++) {
      const len = run.rays[k][i], hit = len < SELF_RAY_LENGTH;
      if (!hit) continue;
      const fill = mode === 'report' ? theme.text : run.handRays[k][i] ? handColor(theme) : objColor(theme);
      const op = mode === 'report' ? (SELF_RAY_LENGTH - len) / SELF_RAY_LENGTH : 0.85;
      cells.push(<rect key={`${c}-${i}`} x={L + c * cw} y={i * rh} width={cw + 0.3} height={rh - 1} fill={fill} fillOpacity={op} />);
    }
  }
  return (
    <svg viewBox={`0 0 ${W + L} ${H + 26}`} className="xn-grid" role="img"
      aria-label={mode === 'report' ? 'Each ray’s input over time; bolder for a nearer hit' : 'Each ray’s nearest hit over time: the hand or the object'}>
      {Array.from({ length: SELF_RAYS }, (_, i) => (
        <text key={i} x={L - 6} y={i * rh + rh * 0.75} fontSize={13} textAnchor="end" fill={theme.muted}>{i === 0 ? 'left' : i === SELF_RAYS - 1 ? 'right' : ''}</text>
      ))}
      <rect x={L} y={0} width={W} height={H} fill="none" stroke={theme.grid} />
      {cells}
      <text x={L + W / 2} y={H + 18} fontSize={12} textAnchor="middle" fill={theme.muted}>time →</text>
    </svg>
  );
}

export function RaysFigure() {
  const theme = useTheme();
  const [side, setSide] = useState<'left' | 'right'>('left');
  const [start, setStart] = useState<'left' | 'right'>('right');
  const run = useMemo(() => runSelf(AGENT, { x0: X0[side], phi: 0, arm0: start === 'left' ? -VISION_EDGE : VISION_EDGE }, {}, true, 1), [side, start]);
  const h = handInView(run);
  return (
    <Figure wide caption={<div className="xf-cap">
      <Pick label="Object from the" value={side} set={setSide} options={[['left', 'left'], ['right', 'right']]} />
      <Pick label="arm starting at the" value={start} set={setStart} options={[['left', 'left edge'], ['right', 'right edge']]} />
      <span className="xp-readout" aria-live="polite">
        Its hand is the nearest thing on some ray in <b>{Math.round(h.inView * 100)}%</b> of the trial, and hides the object from a ray
        that would otherwise see it in <b>{Math.round(h.hiding * 100)}%</b>.
      </span>
    </div>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">What the rays report</h3>
          <RayGrid run={run} mode="report" />
          <p className="xp-panel-caption">Each row is a ray; the bolder the mark, the nearer the hit. This is all the circuit gets from its eyes.</p>
        </div>
        <div>
          <h3 className="xp-panel-title">What the rays hit</h3>
          <RayGrid run={run} mode="truth" />
          <div className="legend">
            <span className="chip"><span className="swatch" style={{ background: objColor(theme) }} />the object</span>
            <span className="chip"><span className="swatch" style={{ background: handColor(theme) }} />its own hand</span>
          </div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the arm's path under each manipulation

const COND_LABEL: Record<SelfCondition, string> = { intact: 'intact', cut: 'arm sensors cut', transparent: 'hand transparent', mirror: 'hand seen mirrored' };

export function ArmFigure() {
  const theme = useTheme();
  const [cond, setCondRaw] = useState<SelfCondition>('intact');
  const [end, setEndRaw] = useState(0);
  const [fooled, setFooled] = useState(false);
  const b = useMemo(() => bundleAt(cond, end), [cond, end]);
  const check = (c: SelfCondition, e: number) => { if (c === 'mirror' && bundleAt(c, e).meanError > 5) setFooled(true); };
  const setCond = (c: SelfCondition) => { setCondRaw(c); check(c, end); };
  const setEnd = (e: number) => { setEndRaw(e); check(cond, e); };
  const series: Series[] = [
    ...b.paths.map((p, i) => ({ label: `trial ${i + 1}`, values: p, color: b.arm0[i] < 0 ? theme.series[2] : theme.series[6], width: 1.4 })),
    { label: 'where the object ends', values: b.t.map(() => end), color: theme.text, dash: [5, 4], width: 1 },
  ];
  const big = cond === 'cut';
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <Pick label="The agent with" value={cond} set={setCond} options={(Object.keys(COND_LABEL) as SelfCondition[]).map((c) => [c, COND_LABEL[c]])} />
        <span>
          catching ten objects that all end at <Scrub value={end} min={-20} max={20} step={1} digits={0} label="where the objects end" unit="°" onChange={setEnd} />,
          from five starting offsets, with the arm starting at the left edge (green) or the right edge (purple).
        </span>
        <span className="xp-readout" aria-live="polite">Mean error at the end: <b>{fmt(b.meanError, 1)}°</b>.</span>
      </div>}>
        <h3 className="xp-panel-title">The arm’s angle over each trial</h3>
        <LineChart x={b.t} series={series} yRange={big ? [-95, 95] : [-30, 30]} xLabel="time" yLabel="arm angle (°)" height={240} legend={false} />
      </Figure>
      <Goal done={fooled} hint="Show it its hand mirrored, with the objects ending well away from straight ahead.">
        Throw it off without touching its sensors or its circuit: make its mean error over 5°.
      </Goal>
    </>
  );
}

function bundleAt(cond: SelfCondition, endDeg: number) {
  return bundle(cond, BEST_SEED, rad(endDeg));
}

// ------------------------------------------------------------------ all twelve agents

export function TableFigure() {
  const job = useJob('self.table', useMemo(() => ({ n: 100 }), []));
  const v = job.value;
  if (!v) return <Figure><div className="xp-pending" style={{ height: 320 }}>Running 4,800 trials…</div></Figure>;
  const cutWorse = v.filter((r) => r.errors.cut > 3 * r.errors.intact).length;
  const clearSame = v.filter((r) => r.errors.transparent - r.errors.intact < 2.5).length;
  const mirrorWorse = v.filter((r) => r.errors.mirror - r.errors.intact > 3).length;
  return (
    <Figure caption={<span className="xp-readout">
      Cutting the arm sensors at least triples the error of <b>{cutWorse}</b> of {v.length} agents. A transparent hand adds less
      than 2.5° for <b>{clearSame}</b>; seeing the hand mirrored adds more than 3° for <b>{mirrorWorse}</b>. 100 random trials
      each, the arm starting anywhere within vision.
    </span>}>
      <h3 className="xp-panel-title">Mean error at the end (°), for each evolved agent</h3>
      <table className="xq-table xn-table">
        <thead><tr><th scope="col">Agent</th><th scope="col">intact</th><th scope="col">arm sensors cut</th><th scope="col">hand transparent</th><th scope="col">hand seen mirrored</th></tr></thead>
        <tbody>
          {v.map((r) => (
            <tr key={r.seed} className={r.seed === BEST_SEED ? 'xn-best' : ''}>
              <th scope="row">{r.seed}{r.seed === BEST_SEED ? ' (in the figures)' : ''}</th>
              <td>{fmt(r.errors.intact)}</td><td>{fmt(r.errors.cut)}</td><td>{fmt(r.errors.transparent)}</td><td>{fmt(r.errors.mirror)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

