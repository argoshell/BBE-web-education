// Figures for "Referential communication" (Williams, Beer & Gasser 2008): a sender and a receiver on a circle, each
// sensing the other only at close range; the sender senses a target's bearing and must get the receiver there. The
// ring, trajectories over time (the paper's Figures 2, 3, 7 and 9), where the receiver ends for each target (Figures 5
// and 8), the free-condition pairs and their strategies, and this site's own test of cutting the agents' view of each
// other part way. Model in src/sim/agents/minimal/referential.ts; analysis in src/sim/analysis/referential.ts.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  REF_OFFSETS, REF_RANGE, REF_T1, REF_T2, refTargets, runRef, SENDER_LIMIT, senderConfined, wrapAngle, type RefCondition, type RefRun,
} from '../../../sim/agents/minimal/referential';
import { bestRef, CONDITION_LABEL, refPair, refSeeds, targetRange } from '../../../sim/analysis/referential';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme, type Theme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const DEG = 180 / Math.PI;
const pct = (v: number) => `${Math.round(v * 100)}%`;
const deg = (a: number) => `${Math.round(a * DEG)}°`;

function Pick<T extends string | number>({ label, value, options, set }: { label: string; value: T; options: [T, string][]; set: (v: T) => void }) {
  return (
    <span className="xp-controls" role="group" aria-label={label}>
      {label}:{' '}
      {options.map(([k, l]) => <button key={String(k)} className="btn small" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}
    </span>
  );
}

const senderColor = (t: Theme) => t.series[1];
const receiverColor = (t: Theme) => t.series[0];

const OFFSET_OPTIONS: [number, string][] = REF_OFFSETS.map((o) => [o, deg(o)]);

// ------------------------------------------------------------------ the ring

const RW = 300, RH = 300, RC = 150, RR = 112;
/** Angle 0 (the sender's start) at the bottom, counterclockwise positive. */
const ringXY = (a: number, r = RR): [number, number] => [RC + r * Math.sin(a), RC + r * Math.cos(a)];

function arcPath(a0: number, a1: number, r: number): string {
  const [x0, y0] = ringXY(a0, r), [x1, y1] = ringXY(a1, r);
  const large = Math.abs(a1 - a0) > Math.PI ? 1 : 0, sweep = a1 > a0 ? 0 : 1;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} ${sweep} ${x1} ${y1}`;
}

function Diamond({ a, r, theme }: { a: number; r: number; theme: Theme }) {
  const [x, y] = ringXY(a, r), s = 7;
  return <path d={`M ${x} ${y - s} L ${x + s} ${y} L ${x} ${y + s} L ${x - s} ${y} Z`} fill={theme.text} />;
}

export function Ring({ run, k, cond, target, targets }: { run: RefRun; k: number; cond: RefCondition; target: number; targets?: number[] }) {
  const theme = useTheme();
  const s = run.sender[k], r = run.receiver[k], contact = run.contact[k];
  const [sx, sy] = ringXY(s), [rx, ry] = ringXY(r);
  return (
    <svg viewBox={`0 0 ${RW} ${RH}`} className="xr-ring" role="img"
      aria-label={`The circle with the sender at ${deg(wrapAngle(s))}, the receiver at ${deg(wrapAngle(r))} and the target at ${deg(target)}`}>
      <circle cx={RC} cy={RC} r={RR} fill="none" stroke={theme.axis} strokeWidth={1.5} />
      {senderConfined(cond) && <path d={arcPath(-SENDER_LIMIT, SENDER_LIMIT, RR)} fill="none" stroke={senderColor(theme)} strokeOpacity={0.25} strokeWidth={14} />}
      {(targets ?? []).map((t) => { const [x, y] = ringXY(t, RR + 16); return <circle key={t} cx={x} cy={y} r={2.5} fill={theme.muted} />; })}
      <Diamond a={target} r={RR + 16} theme={theme} />
      {[[s, senderColor(theme)], [r, receiverColor(theme)]].map(([a, c], i) => (
        <path key={i} d={arcPath(a as number - REF_RANGE, a as number + REF_RANGE, RR - 12)} fill="none" stroke={c as string} strokeOpacity={contact ? 0.7 : 0.3} strokeWidth={3} />
      ))}
      <circle cx={sx} cy={sy} r={8} fill={senderColor(theme)} stroke={theme.surface} strokeWidth={2} />
      <circle cx={rx} cy={ry} r={8} fill={receiverColor(theme)} stroke={theme.surface} strokeWidth={2} />
      <text x={RC} y={RC - 6} textAnchor="middle" fontSize={13} fill={theme.text2}>{contact ? 'in touch' : 'apart'}</text>
      <text x={RC} y={RC + 12} textAnchor="middle" fontSize={12} fill={theme.muted}>t = {run.t[k].toFixed(0)}</text>
    </svg>
  );
}

function RingLegend() {
  const theme = useTheme();
  return (
    <div className="xr-legend">
      <span><i style={{ background: senderColor(theme) }} /> sender</span>
      <span><i style={{ background: receiverColor(theme) }} /> receiver</span>
      <span><b>◆</b> target</span>
      <span><i className="xr-arc" style={{ borderColor: theme.muted }} /> what each senses</span>
    </div>
  );
}

function usePlayer(last: number) {
  const [k, setK] = useState(Number.MAX_SAFE_INTEGER);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now(), f = 0;
    const tick = (now: number) => {
      f += (now - prev) / 40;
      prev = now;
      const next = Math.floor(f);
      if (next >= last) { setK(last); setPlaying(false); return; }
      setK(next);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [playing, last]);
  return {
    frame: Math.min(k, last), playing,
    reset: () => { setPlaying(false); setK(Number.MAX_SAFE_INTEGER); },
    seek: (v: number) => { setPlaying(false); setK(v); },
    toggle: () => { if (!playing) setK(0); setPlaying(!playing); },
  };
}

const EVERY = 4;
/** A pair whose generalization is at least this step-like completes the goal (only pair 7 of the stored ones; tested). */
const STEPPY = 0.45;

/** The ring with a trial you can play: pick the condition, the target and the receiver's start. */
export function RingFigure({ initial = 'continuum' as RefCondition }) {
  const [cond, setCond] = useState<RefCondition>(initial);
  const [target, setTarget] = useState(200 / DEG);
  const [offset, setOffset] = useState(REF_OFFSETS[3]);
  const [lo, hi] = targetRange(cond);
  const t = Math.min(hi, Math.max(lo, target));
  const run = useMemo(() => runRef(refPair(cond), cond, t, offset, {}, true, EVERY), [cond, t, offset]);
  const last = run.t.length - 1;
  const p = usePlayer(last);
  const change = (fn: () => void) => { p.reset(); fn(); };
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Condition" value={cond} set={(v) => change(() => setCond(v))} options={[['free', CONDITION_LABEL.free], ['discrete', CONDITION_LABEL.discrete], ['continuum', CONDITION_LABEL.continuum]]} />
      <span>
        Target at <Scrub value={Math.round(t * DEG)} min={Math.round(lo * DEG)} max={Math.round(hi * DEG) - (cond === 'free' ? 1 : 0)} step={1} digits={0} unit="°" label="the target's angle" onChange={(v) => change(() => setTarget(v / DEG))} />;
      </span>
      <Pick label="Receiver starts at" value={offset} set={(v) => change(() => setOffset(v))} options={OFFSET_OPTIONS} />
      <span>
        Time <Scrub value={run.t[p.frame]} min={0} max={REF_T2} step={1} digits={0} label="time" onChange={(v) => p.seek(Math.round(v / (0.1 * EVERY)))} />{' '}
        <button className="btn small" onClick={p.toggle}>{p.playing ? 'pause' : 'play'}</button>
      </span>
      <span className="xp-readout" aria-live="polite">
        {p.frame === last
          ? <>The receiver ends <b>{deg(run.d2)}</b> from the target: a score of <b>{pct(run.score)}</b>.</>
          : <>The receiver is {deg(Math.abs(((wrapAngle(run.receiver[p.frame] - t) + Math.PI) % (2 * Math.PI)) - Math.PI))} from the target.</>}
      </span>
    </div>}>
      <h3 className="xp-panel-title">Sender, receiver and target on the circle</h3>
      <RingLegend />
      <Ring run={run} k={p.frame} cond={cond} target={t} targets={refTargets(cond)} />
    </Figure>
  );
}

// ------------------------------------------------------------------ trajectories over time

const A0 = (-3 * Math.PI) / 8, A1 = (13 * Math.PI) / 8;
const TW = 320, TH = 240, TP = { l: 34, r: 8, t: 8, b: 30 };
const tx = (a: number) => TP.l + ((a - A0) / (A1 - A0)) * (TW - TP.l - TP.r);
const ty = (t: number) => TH - TP.b - (t / REF_T2) * (TH - TP.t - TP.b);
/** An angle into the plotted window [−3π/8, 13π/8). */
const win = (a: number) => A0 + wrapAngle(a - A0);

function pathOf(ts: number[], as: number[]): string {
  let d = '', prev = NaN;
  for (let i = 0; i < ts.length; i++) {
    const a = win(as[i]);
    d += `${i === 0 || Math.abs(a - prev) > Math.PI ? 'M' : 'L'} ${tx(a).toFixed(1)} ${ty(ts[i]).toFixed(1)} `;
    prev = a;
  }
  return d;
}

export interface Track { run: RefRun; target: number; color?: string }

/** Angle on the circle (horizontal) against time (upward), as in the paper's trajectory plots. */
export function Tracks({ tracks, cond, label, senderDash = false }: { tracks: Track[]; cond: RefCondition; label: string; senderDash?: boolean }) {
  const theme = useTheme();
  const ticks = [-45, 0, 90, 180, 270].map((d) => d / DEG);
  return (
    <svg viewBox={`0 0 ${TW} ${TH}`} className="xr-tracks" role="img" aria-label={label}>
      {senderConfined(cond) && <rect x={tx(-SENDER_LIMIT)} y={TP.t} width={tx(SENDER_LIMIT) - tx(-SENDER_LIMIT)} height={TH - TP.t - TP.b} fill={senderColor(theme)} fillOpacity={0.1} />}
      {ticks.map((a) => <g key={a}>
        <line x1={tx(a)} x2={tx(a)} y1={TP.t} y2={TH - TP.b} stroke={theme.grid} />
        <text x={tx(a)} y={TH - TP.b + 13} textAnchor="middle" fontSize={10} fill={theme.muted}>{Math.round(a * DEG)}°</text>
      </g>)}
      {[0, 30, 60, 90].map((t) => <g key={t}>
        <text x={TP.l - 5} y={ty(t) + 3} textAnchor="end" fontSize={10} fill={theme.muted}>{t}</text>
        <line x1={TP.l} x2={TW - TP.r} y1={ty(t)} y2={ty(t)} stroke={theme.grid} strokeOpacity={0.5} />
      </g>)}
      <line x1={TP.l} x2={TW - TP.r} y1={ty(REF_T1)} y2={ty(REF_T1)} stroke={theme.axis} strokeDasharray="2 3" />
      <text x={TW - TP.r} y={TH - 4} textAnchor="end" fontSize={10} fill={theme.muted}>angle on the circle</text>
      <text x={10} y={TP.t + 4} fontSize={10} fill={theme.muted} transform={`rotate(-90 10 ${TP.t + 4})`} textAnchor="end">time</text>
      {tracks.map(({ target, color }, i) => <line key={`t${i}`} x1={tx(win(target))} x2={tx(win(target))} y1={TP.t} y2={TH - TP.b} stroke={color ?? theme.text} strokeDasharray="1 3" strokeWidth={1.5} />)}
      {tracks.map(({ run, color }, i) => <g key={i}>
        <path d={pathOf(run.t, run.sender)} fill="none" stroke={color ?? senderColor(theme)} strokeWidth={senderDash ? 1.3 : 2} strokeDasharray={senderDash ? '4 3' : undefined} />
        <path d={pathOf(run.t, run.receiver)} fill="none" stroke={color ?? receiverColor(theme)} strokeWidth={2} />
      </g>)}
    </svg>
  );
}

function TrackLegend({ fan }: { fan?: boolean }) {
  const theme = useTheme();
  return fan
    ? <div className="xr-legend"><span><i className="xr-dash" style={{ borderColor: theme.text2 }} /> sender</span><span><i style={{ background: theme.text2 }} /> receiver</span><span><i className="xr-dot" style={{ borderColor: theme.text2 }} /> target</span><span>one colour per trial</span></div>
    : <div className="xr-legend"><span><i style={{ background: senderColor(theme) }} /> sender</span><span><i style={{ background: receiverColor(theme) }} /> receiver</span><span><i className="xr-dot" style={{ borderColor: theme.text }} /> target</span></div>;
}

/** One panel per target, for the condition's evolved targets. */
export function PerTargetFigure({ cond, seed }: { cond: RefCondition; seed?: number }) {
  const [offset, setOffset] = useState(REF_OFFSETS[3]);
  const pair = refPair(cond, seed);
  const targets = refTargets(cond);
  const runs = useMemo(() => targets.map((t) => runRef(pair, cond, t, offset, {}, true, EVERY)), [pair, cond, targets, offset]);
  const mean = runs.reduce((s, r) => s + r.score, 0) / runs.length;
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Receiver starts at" value={offset} set={setOffset} options={OFFSET_OPTIONS} />
      <span className="xp-readout" aria-live="polite">Mean score over these trials <b>{pct(mean)}</b>. The shaded band is where the sender may go; the dashed line marks time 80, when the score is first taken.</span>
    </div>}>
      <TrackLegend />
      <div className="xp-fig-grid">
        {runs.map((r, i) => (
          <div key={i}>
            <h3 className="xp-panel-title">Target at {deg(targets[i])}</h3>
            <Tracks tracks={[{ run: r, target: targets[i] }]} cond={cond} label={`Sender and receiver over time for the target at ${deg(targets[i])}`} />
          </div>
        ))}
      </div>
    </Figure>
  );
}

/** One trial at a time, with the target on a scrub, and a goal. */
export function OneTrackFigure({ cond, goal }: { cond: RefCondition; goal?: { text: string; hint: string; done: (run: RefRun, target: number) => boolean } }) {
  const [lo, hi] = targetRange(cond);
  const [target, setTarget] = useState(cond === 'free' ? 216 / DEG : 150 / DEG);
  const [offset, setOffset] = useState(REF_OFFSETS[3]);
  const [found, setFound] = useState(false);
  const run = useMemo(() => runRef(refPair(cond), cond, target, offset, {}, true, EVERY), [cond, target, offset]);
  const hit = goal ? goal.done(run, target) : false;
  if (hit && !found) setFound(true);
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        Target at <Scrub value={Math.round(target * DEG)} min={Math.round(lo * DEG)} max={Math.round(hi * DEG) - (cond === 'free' ? 1 : 0)} step={1} digits={0} unit="°" label="the target's angle" onChange={(v) => setTarget(v / DEG)} />;
      </span>
      <Pick label="Receiver starts at" value={offset} set={setOffset} options={OFFSET_OPTIONS} />
      <span className="xp-readout" aria-live="polite">The receiver ends at <b>{deg(run.final)}</b>, {deg(run.d2)} from the target: a score of <b>{pct(run.score)}</b>.</span>
      {goal && <Goal done={found} hint={goal.hint}>{goal.text}</Goal>}
    </div>}>
      <h3 className="xp-panel-title">Sender and receiver over time</h3>
      <TrackLegend />
      <Tracks tracks={[{ run, target }]} cond={cond} label={`Sender and receiver over time for a target at ${deg(target)}`} />
    </Figure>
  );
}

/** Many targets at once, one colour per trial (the paper's Figure 9). */
export function FanFigure({ cond }: { cond: RefCondition }) {
  const theme = useTheme();
  const [n, setN] = useState(5);
  const [lo, hi] = targetRange(cond);
  const targets = useMemo(() => Array.from({ length: n }, (_, k) => lo + ((hi - lo) * (k + 0.5)) / n), [n, lo, hi]);
  const tracks = useMemo(() => targets.map((t, i) => ({ run: runRef(refPair(cond), cond, t, REF_OFFSETS[3], {}, true, EVERY), target: t, color: theme.series[i % theme.series.length] })), [cond, targets, theme]);
  return (
    <Figure caption={<div className="xf-cap">
      <span><Scrub value={n} min={2} max={8} step={1} digits={0} label="the number of targets" onChange={setN} /> targets spread over {deg(lo)} to {deg(hi)}, the receiver starting at {deg(REF_OFFSETS[3])}.</span>
    </div>}>
      <h3 className="xp-panel-title">Several trials together</h3>
      <TrackLegend fan />
      <Tracks tracks={tracks} cond={cond} label={`Sender and receiver over time for ${n} targets`} senderDash />
    </Figure>
  );
}

// ------------------------------------------------------------------ where the receiver ends

const GW = 320, GH = 260, GP = { l: 40, r: 10, t: 10, b: 34 };

export function GeneralizationFigure({ cond, stepGoal }: { cond: RefCondition; stepGoal?: boolean }) {
  const theme = useTheme();
  const [seed, setSeed] = useState(bestRef(cond));
  const job = useJob('ref.general', useMemo(() => ({ cond, n: 91, seed }), [cond, seed]));
  const v = job.value;
  const [found, setFound] = useState(false);
  if (stepGoal && v && v.seed === seed && v.flat >= STEPPY && !found) setFound(true);
  const [lo, hi] = targetRange(cond);
  const gx = (a: number) => GP.l + ((a - lo) / (hi - lo)) * (GW - GP.l - GP.r);
  const gy = (a: number) => GH - GP.b - ((a - lo) / (hi - lo)) * (GH - GP.t - GP.b);
  const ticks = cond === 'free' ? [0, 90, 180, 270, 360] : [90, 135, 180, 225, 270];
  const trained = refTargets(cond);
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Pair" value={seed} set={setSeed} options={refSeeds(cond).map((s) => [s, String(s)])} />
      <span className="xp-readout" aria-live="polite">
        {v ? <>Each dot is one trial: a target, and where the receiver ends, for each of the six starting points it was evolved with. Mean score over all {v.targets.length * 6} trials: <b>{pct(v.mean)}</b>; the ticks mark the targets it was evolved on.</> : 'Running the trials…'}
      </span>
      {stepGoal && <Goal done={found} hint="Look for dots that stay level across a range of targets, at the heights of the ticked targets.">Find the pair whose receiver most often goes to one of the four places it was evolved on, rather than somewhere in between.</Goal>}
    </div>}>
      <h3 className="xp-panel-title">Where the receiver ends, for each target</h3>
      {v ? (
        <svg viewBox={`0 0 ${GW} ${GH}`} className="xr-tracks" role="img" aria-label="Final receiver angle against target angle">
          <line x1={gx(lo)} y1={gy(lo)} x2={gx(hi)} y2={gy(hi)} stroke={theme.grid} strokeWidth={2} />
          {ticks.map((d) => <g key={d}>
            <text x={gx(d / DEG)} y={GH - GP.b + 13} textAnchor="middle" fontSize={10} fill={theme.muted}>{d}°</text>
            <text x={GP.l - 5} y={gy(d / DEG) + 3} textAnchor="end" fontSize={10} fill={theme.muted}>{d}°</text>
          </g>)}
          {trained.map((t) => <line key={t} x1={gx(t)} x2={gx(t)} y1={GH - GP.b} y2={GH - GP.b + 4} stroke={theme.text} strokeWidth={2} />)}
          <text x={GW - GP.r} y={GH - 3} textAnchor="end" fontSize={10} fill={theme.muted}>target</text>
          <text x={10} y={GP.t + 4} fontSize={10} fill={theme.muted} transform={`rotate(-90 10 ${GP.t + 4})`} textAnchor="end">where the receiver ends</text>
          {v.finals.map((row, j) => row.map((f, i) => {
            const fa = cond === 'free' ? f : lo + wrapAngle(f - lo + Math.PI) - Math.PI;
            if (fa < lo - 0.3 || fa > hi + 0.3) return null;
            return <circle key={`${j}-${i}`} cx={gx(v.targets[i])} cy={gy(Math.min(hi + 0.25, Math.max(lo - 0.25, fa)))} r={1.8} fill={receiverColor(theme)} fillOpacity={0.6} />;
          }))}
        </svg>
      ) : <div className="xp-pending" style={{ height: GH }}>Running…</div>}
    </Figure>
  );
}

// ------------------------------------------------------------------ the free pairs

export function PairsTable({ cond, onPick, picked }: { cond: RefCondition; onPick?: (seed: number) => void; picked?: number }) {
  const job = useJob('ref.table', useMemo(() => ({ cond, n: 36, m: 13 }), [cond]));
  const v = job.value;
  if (!v) return <div className="xp-pending" style={{ height: 160 }}>Running every pair…</div>;
  return (
    <table className="xq-table xr-table">
      <thead><tr><th scope="col">Pair</th><th scope="col">score (evolved trials)</th><th scope="col">score (unseen trials)</th><th scope="col">time in touch</th><th scope="col">sender’s spot vs target</th></tr></thead>
      <tbody>
        {v.map((r) => (
          <tr key={r.seed} className={r.seed === picked ? 'xr-on' : undefined}>
            <th scope="row">{onPick ? <button className="btn small" aria-pressed={r.seed === picked} onClick={() => onPick(r.seed)}>{r.seed}</button> : r.seed}</th>
            <td>{pct(r.fitness)}</td><td>{pct(r.test)}</td><td>{pct(r.contact)}</td><td>±{deg(r.senderSpread)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ------------------------------------------------------------------ cutting them off (this site's test)

export function BlindFigure() {
  const theme = useTheme();
  const [cond, setCond] = useState<RefCondition>('continuum');
  const job = useJob('ref.blind', useMemo(() => ({ cond, step: 2 }), [cond]));
  const v = job.value && job.value.cond === cond ? job.value : null;
  const settle = v ? v.times.find((_, i) => v.score.slice(i).every((s) => s >= v.normal - 0.02)) : undefined;
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Condition" value={cond} set={setCond} options={[['free', CONDITION_LABEL.free], ['discrete', CONDITION_LABEL.discrete], ['continuum', CONDITION_LABEL.continuum]]} />
      <span className="xp-readout" aria-live="polite">
        {v ? <>Each point: the mean score over the evolved targets and starts when the agents stop sensing each other at that time. Normal score <b>{pct(v.normal)}</b>{settle !== undefined ? <>; cut off from time <b>{settle}</b> on, it stays within 2 points of that</> : null}.</> : 'Running the trials…'}
      </span>
    </div>}>
      <h3 className="xp-panel-title">Score when the agents lose touch part way</h3>
      {v ? <LineChart x={v.times} height={220} yRange={[0, 1]} xLabel="time the agents stop sensing each other" yLabel="mean score"
        series={[{ label: 'cut off', values: v.score, color: receiverColor(theme), width: 2 }, { label: 'never cut off', values: v.times.map(() => v.normal), color: theme.muted, dash: [4, 3] }]} />
        : <div className="xp-pending" style={{ height: 220 }}>Running…</div>}
    </Figure>
  );
}

