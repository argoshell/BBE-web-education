// Figures for "Several behaviours, one circuit" (Williams & Beer 2013): an agent with wheels and a leg catches falling
// circles in three motor conditions with one fixed circuit. The scene, how it walks, its paths in each condition, the
// same circle in all three, playback of one condition's motor commands in another, removing the circle, switching
// condition mid-fall, and all the evolved agents. Model in src/sim/agents/minimal/multieffector.ts; analysis in
// src/sim/analysis/onecircuit.ts.

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LEG_LENGTH, MULTI_BODY, MULTI_CONDITIONS, MULTI_FALL_TIME, MULTI_OBJECT, MULTI_RAY_LENGTH, hasLeg, hasWheels,
  multiRayAngle, runMulti, type MultiCondition,
} from '../../../sim/agents/minimal/multieffector';
import { BEST_MULTI, CONDITION_NAME, multiAgent, objectCentred, offsetGrid, playbackMeans } from '../../../sim/analysis/onecircuit';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme, type Theme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const AGENT = multiAgent();
const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const pct = (v: number) => `${Math.round(v * 100)}%`;
const DEG = 180 / Math.PI;

function condColor(t: Theme, c: MultiCondition): string {
  return c === 'wheels' ? t.series[1] : c === 'walking' ? t.series[2] : t.accent;
}
const CAP: Record<MultiCondition, string> = { wheels: 'Wheels only', walking: 'Walking only', both: 'Walking and wheels' };

function Pick<T extends string>({ label, value, options, set }: { label: string; value: T; options: [T, string][]; set: (v: T) => void }) {
  return (
    <span className="xp-controls" role="group" aria-label={label}>
      {label}:{' '}
      {options.map(([k, l]) => <button key={k} className="btn small" aria-pressed={value === k} onClick={() => set(k)}>{l}</button>)}
    </span>
  );
}

const CONDITION_OPTIONS: [MultiCondition, string][] = [['wheels', 'wheels only'], ['walking', 'walking only'], ['both', 'walking and wheels']];

// ------------------------------------------------------------------ the scene

const SW = 420, SH = 300, SC = 0.95, CX = SW / 2, CY = SH - 26;
const sx = (x: number) => CX + x * SC, sy = (y: number) => CY - y * SC;

function Scene({ run, k, cond }: { run: ReturnType<typeof runMulti>; k: number; cond: MultiCondition }) {
  const theme = useTheme();
  const x = run.x[k], r = MULTI_BODY / 2, ground = -r;
  const angle = run.legAngle[k], down = run.foot[k] === 1;
  const footX = down ? x + Math.tan(angle) * r : x + 0.8 * LEG_LENGTH * Math.sin(angle);
  const footY = down ? ground : -0.8 * LEG_LENGTH * Math.cos(angle);
  const legOn = hasLeg(cond), wheelsOn = hasWheels(cond);
  const off = { strokeDasharray: '2 2', strokeOpacity: 0.45 };
  return (
    <svg viewBox={`0 0 ${SW} ${SH}`} className="xm-scene" role="img"
      aria-label={`The agent at the bottom with its rays${legOn ? ', its leg' : ''}${wheelsOn ? ', its wheels' : ''}, and the falling circle`}>
      <line x1={0} x2={SW} y1={sy(ground)} y2={sy(ground)} stroke={theme.axis} />
      <line x1={sx(run.objX)} x2={sx(run.objX)} y1={sy(ground) + 4} y2={sy(ground) + 10} stroke={theme.text2} strokeWidth={1.5} />
      {run.rays[k].map((len, i) => {
        const th = multiRayAngle(i), x0 = x + r * Math.sin(th), y0 = r * Math.cos(th), hit = len < MULTI_RAY_LENGTH;
        return <line key={i} x1={sx(x0)} y1={sy(y0)} x2={sx(x0 + len * Math.sin(th))} y2={sy(y0 + len * Math.cos(th))}
          stroke={hit ? theme.text2 : theme.muted} strokeWidth={hit ? 1.6 : 1} strokeOpacity={hit ? 0.9 : 0.3} />;
      })}
      <circle cx={sx(run.objX)} cy={sy(run.objY[k])} r={(MULTI_OBJECT / 2) * SC} fill={theme.surface2} stroke={theme.text} strokeWidth={1.5} />
      <line x1={sx(x)} y1={sy(0)} x2={sx(footX)} y2={sy(footY)} stroke={theme.text} strokeWidth={2.5} {...(legOn ? {} : off)} />
      <circle cx={sx(footX)} cy={sy(footY)} r={3} fill={down ? theme.text : theme.surface} stroke={theme.text} strokeWidth={1.5} {...(legOn ? {} : off)} />
      <circle cx={sx(x)} cy={sy(0)} r={r * SC} fill={theme.surface} stroke={theme.text2} strokeWidth={1.5} />
      {[-7, 7].map((d) => (
        <circle key={d} cx={sx(x + d)} cy={sy(ground + 3.2)} r={3.2 * SC} fill={theme.surface} stroke={theme.text} strokeWidth={1.5} {...(wheelsOn ? {} : off)} />
      ))}
    </svg>
  );
}

export function SceneFigure() {
  const [cond, setCond] = useState<MultiCondition>('walking');
  const [offset, setOffset] = useState(100);
  const run = useMemo(() => runMulti(AGENT, offset, cond, {}, true, 2), [offset, cond]);
  const last = run.t.length - 1;
  const [k, setK] = useState(Number.MAX_SAFE_INTEGER);
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  const frame = Math.min(k, last);
  useEffect(() => {
    if (!playing) return;
    let prev = performance.now(), f = 0;
    const tick = (now: number) => {
      f += (now - prev) / 9;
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
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="The agent with" value={cond} set={(v) => change(() => setCond(v))} options={CONDITION_OPTIONS} />
      <span>
        catches a circle that starts <Scrub value={offset} min={-150} max={150} step={5} digits={0} label="the circle's starting offset" onChange={(v) => change(() => setOffset(v))} /> to
        the {offset < 0 ? 'left' : 'right'} of it.
      </span>
      <span>
        Time <Scrub value={run.t[frame]} min={0} max={run.t[last]} step={1} digits={0} label="time" onChange={(v) => { setPlaying(false); setK(Math.round(v / (2 * 0.1))); }} />{' '}
        <button className="btn small" onClick={() => { if (!playing) setK(0); setPlaying(!playing); }}>{playing ? 'pause' : 'play'}</button>
      </span>
      <span className="xp-readout" aria-live="polite">
        {frame === last
          ? <>It ends <b>{fmt(run.distance, 1)}</b> from the circle’s centre: a score of <b>{pct(run.perf)}</b>.</>
          : <>{hasLeg(cond) ? (run.foot[frame] ? 'Foot down. ' : 'Foot up. ') : ''}{fmt(Math.abs(run.x[frame] - run.objX), 0)} from the circle’s centre.</>}
      </span>
    </div>}>
      <h3 className="xp-panel-title">The agent, its rays, wheels and leg, and the falling circle</h3>
      <Scene run={run} k={frame} cond={cond} />
    </Figure>
  );
}

// ------------------------------------------------------------------ how it walks

export function GaitFigure() {
  const theme = useTheme();
  const [cond, setCond] = useState<MultiCondition>('walking');
  const [offset, setOffset] = useState(-120);
  const run = useMemo(() => runMulti(AGENT, offset, cond, {}, true, 2), [offset, cond]);
  const col = condColor(theme, cond);
  const legDeg = run.legAngle.map((a) => a * DEG), foot = run.foot.map((f) => (f ? 45 : 0));
  let downs = 0;
  for (let i = 1; i < run.foot.length; i++) if (run.foot[i] && !run.foot[i - 1]) downs++;
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="The agent with" value={cond} set={setCond} options={[['walking', 'walking only'], ['both', 'walking and wheels']]} />
      <span>
        and a circle starting <Scrub value={offset} min={-150} max={150} step={5} digits={0} label="the circle's starting offset" onChange={setOffset} /> to
        the {offset < 0 ? 'left' : 'right'}.
      </span>
      <span className="xp-readout" aria-live="polite">It puts its foot down <b>{downs}</b> {downs === 1 ? 'time' : 'times'} and ends <b>{fmt(run.distance, 1)}</b> from the circle’s centre.</span>
    </div>}>
      <div className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Where the agent is</h3>
          <LineChart x={run.t} height={190} xLabel="time" yLabel="position" series={[
            { label: 'agent', values: run.x, color: col, width: 2 },
            { label: 'circle', values: run.t.map(() => run.objX), color: theme.muted, dash: [4, 4], width: 1 },
          ]} />
        </div>
        <div>
          <h3 className="xp-panel-title">The leg</h3>
          <LineChart x={run.t} height={190} xLabel="time" yLabel="leg angle (°)" yRange={[-50, 50]}
            band={{ label: 'foot down', values: foot }}
            series={[{ label: 'leg angle', values: legDeg, color: theme.text2, width: 1.5 }]} />
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ paths in each condition

export function PathsFigure() {
  const theme = useTheme();
  const offsets = useMemo(() => offsetGrid(7), []);
  const all = useMemo(() => MULTI_CONDITIONS.map((cond) => ({ cond, ...objectCentred(cond, offsets) })), [offsets]);
  // One scale for all three panels, wide enough for the widest scan
  const lim = useMemo(() => 50 * Math.ceil(Math.max(...all.flatMap((a) => a.paths.flat().map(Math.abs))) / 50), [all]);
  return (
    <Figure wide caption={<span>
      Each line is one trial, seen from the circle: 0 is right under it. The circles start from 150 to the left to 150 to
      the right, and the lines end where the agent is when the circle lands.
    </span>}>
      <div className="xp-fig-grid three">
        {all.map(({ cond, t, paths, perf }) => (
          <div key={cond}>
            <h3 className="xp-panel-title">{CAP[cond]}</h3>
            <LineChart x={t} height={200} yRange={[-lim, lim]} xLabel="time" yLabel="agent − circle" legend={false}
              series={paths.map((p, i) => ({ label: `start ${fmt(offsets[i], 0)}`, values: p, color: condColor(theme, cond), width: 1.4 }))} />
            <div className="xp-panel-caption"><span>Mean score <b>{pct(perf.reduce((a, b) => a + b, 0) / perf.length)}</b>.</span></div>
          </div>
        ))}
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ the same circle in all three conditions

export function SameCircleFigure() {
  const theme = useTheme();
  const [offset, setOffset] = useState(60);
  const runs = useMemo(() => MULTI_CONDITIONS.map((cond) => ({ cond, run: runMulti(AGENT, offset, cond, {}, true, 5) })), [offset]);
  const t = runs[0].run.t;
  const found = runs[0].run.perf >= 0.9 && runs[1].run.perf < 0.7;
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        One circle, starting <Scrub value={offset} min={-150} max={150} step={5} digits={0} label="the circle's starting offset" onChange={setOffset} /> to
        the {offset < 0 ? 'left' : 'right'}, caught three times.
      </span>
      <span className="xp-readout" aria-live="polite">
        Scores: {runs.map(({ cond, run }, i) => <span key={cond}>{i ? ', ' : ''}{CONDITION_NAME[cond]} <b>{pct(run.perf)}</b></span>)}.
      </span>
      <Goal done={found} hint="Try circles that start far to the right, beyond 100.">
        Find a circle the agent catches with its wheels (90% or more) but misses walking (under 70%).
      </Goal>
    </div>}>
      <h3 className="xp-panel-title">The same circle, three bodies</h3>
      <LineChart x={t} height={220} xLabel="time" yLabel="position" series={[
        ...runs.map(({ cond, run }) => ({ label: CONDITION_NAME[cond], values: run.x, color: condColor(theme, cond), width: 2 })),
        { label: 'circle', values: t.map(() => offset), color: theme.muted, dash: [4, 4], width: 1 },
      ]} />
    </Figure>
  );
}

// ------------------------------------------------------------------ playback

export function PlaybackFigure() {
  const theme = useTheme();
  const [from, setFrom] = useState<MultiCondition>('wheels');
  const job = useJob('multi.playback', useMemo(() => ({ n: 31 }), []));
  const v = job.value;
  const means = useMemo(() => (v ? playbackMeans(v) : null), [v]);
  if (!v || !means) return <Figure><div className="xp-pending" style={{ height: 300 }}>Recording and playing back 279 trials…</div></Figure>;
  const others = MULTI_CONDITIONS.filter((c) => c !== from);
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Commands recorded with" value={from} set={setFrom} options={CONDITION_OPTIONS} />
      <span className="xp-readout" aria-live="polite">
        Mean score with its own body <b>{pct(means.normal[from])}</b>; played into {others.map((c, i) => <span key={c}>{i ? ' and ' : ''}{CONDITION_NAME[c]} <b>{pct(means.played[from][c]!)}</b></span>)}.
      </span>
    </div>}>
      <h3 className="xp-panel-title">Score at each starting offset</h3>
      <LineChart x={v.offsets} height={220} yRange={[0, 1]} xLabel="circle’s starting offset" yLabel="score" series={[
        { label: `${CONDITION_NAME[from]}, live`, values: v.normal[from], color: condColor(theme, from), width: 2.5 },
        ...others.map((c) => ({ label: `played into ${CONDITION_NAME[c]}`, values: v.played[from][c]!, color: condColor(theme, c), width: 2, dash: [5, 4] })),
      ]} />
      <table className="xq-table xm-table">
        <caption>Mean score: commands recorded with one body (rows), played into another (columns)</caption>
        <thead><tr><th scope="col">recorded with</th>{MULTI_CONDITIONS.map((c) => <th key={c} scope="col">{CONDITION_NAME[c]}</th>)}</tr></thead>
        <tbody>
          {MULTI_CONDITIONS.map((r) => (
            <tr key={r} className={r === from ? 'xm-on' : undefined}>
              <th scope="row">{CONDITION_NAME[r]}</th>
              {MULTI_CONDITIONS.map((c) => <td key={c}>{c === r ? <i>{pct(means.normal[r])}</i> : pct(means.played[r][c]!)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

// ------------------------------------------------------------------ removing the circle

export function RemovalFigure() {
  const theme = useTheme();
  const job = useJob('multi.removal', useMemo(() => ({ n: 21, step: 5 }), []));
  const v = job.value;
  if (!v) return <Figure><div className="xp-pending" style={{ height: 260 }}>Running 2,835 trials…</div></Figure>;
  const times = v[0].times;
  // The earliest removal time from which every later one leaves all three conditions within 10% of normal
  let settle = -1;
  for (let i = times.length - 1; i >= 0 && v.every((c) => c.perf[i] >= 0.9 * c.normal); i--) settle = i;
  return (
    <Figure caption={<span>
      Each point is the mean score over 21 starting offsets when the circle vanishes at that time and keeps falling unseen.
      In all three conditions the score stays within 10% of normal only if the circle stays in view until time{' '}
      <b>{settle < 0 ? '–' : fmt(times[settle], 0)}</b> of {fmt(MULTI_FALL_TIME, 0)}.
    </span>}>
      <h3 className="xp-panel-title">Score when the circle vanishes part way</h3>
      <LineChart x={times} height={230} yRange={[0, 1]} xLabel="time the circle vanishes" yLabel="mean score"
        series={v.map((c) => ({ label: CONDITION_NAME[c.cond], values: c.perf, color: condColor(theme, c.cond), width: 2 }))} />
    </Figure>
  );
}

// ------------------------------------------------------------------ switching condition mid-fall

export function SwitchFigure() {
  const theme = useTheme();
  const [from, setFrom] = useState<MultiCondition>('both');
  const job = useJob('multi.switch', useMemo(() => ({ from, n: 21, step: 5 }), [from]));
  // While the job reruns for a new starting body, the previous result (with no series for that body's targets) is still held
  const v = job.value && !(from in job.value.perf) ? job.value : null;
  const lows = v ? MULTI_CONDITIONS.filter((c) => c !== from).map((c) => ({ c, min: Math.min(...v.perf[c]!) })) : [];
  return (
    <Figure caption={<div className="xf-cap">
      <Pick label="Starting with" value={from} set={setFrom} options={CONDITION_OPTIONS} />
      <span className="xp-readout" aria-live="polite">
        {v ? <>Each point: the mean score over 21 starting offsets. Worst after a switch: {lows.map(({ c, min }, i) => <span key={c}>{i ? '; ' : ''}to {CONDITION_NAME[c]} <b>{pct(min)}</b></span>)}.</> : 'Running 1,890 trials…'}
      </span>
    </div>}>
      <h3 className="xp-panel-title">Score when the body changes part way</h3>
      {v ? (
        <LineChart x={v.times} height={230} yRange={[0, 1]} xLabel="time of the switch" yLabel="mean score"
          series={MULTI_CONDITIONS.filter((c) => c !== from).map((c) => ({ label: `switched to ${CONDITION_NAME[c]}`, values: v.perf[c]!, color: condColor(theme, c), width: 2 }))} />
      ) : <div className="xp-pending" style={{ height: 230 }}>Running…</div>}
    </Figure>
  );
}

// ------------------------------------------------------------------ every evolved agent

export function AgentsFigure() {
  const job = useJob('multi.table', useMemo(() => ({ n: 31 }), []));
  const v = job.value;
  if (!v) return <Figure><div className="xp-pending" style={{ height: 240 }}>Running every agent…</div></Figure>;
  return (
    <Figure caption={<span>Mean score over 31 starting offsets from −150 to 150, in each condition. The agent in the other figures is highlighted.</span>}>
      <table className="xq-table xm-table">
        <caption>The three best of 36 evolutionary runs</caption>
        <thead><tr><th scope="col">Agent</th>{MULTI_CONDITIONS.map((c) => <th key={c} scope="col">{CONDITION_NAME[c]}</th>)}</tr></thead>
        <tbody>
          {v.map((r) => (
            <tr key={r.seed} className={r.seed === BEST_MULTI ? 'xm-on' : undefined}>
              <th scope="row">{r.seed}{r.seed === BEST_MULTI ? ' (in the figures)' : ''}</th>
              {MULTI_CONDITIONS.map((c) => <td key={c}>{pct(r.perf[c])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}

