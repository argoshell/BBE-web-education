// Figures for "Reactive and dynamical agents": Beer's (1996) orientation agents chasing a fast object, with their eyes closed
// mid-chase, the dynamical agent's motor pair in the dark, and memory in two worlds. The agents are this site's evolved
// presets; the analysis and the bouncing world are the site's own (src/sim/analysis/reactive.ts).

import { useMemo, useState } from 'react';
import { blindRun, chase, darkEquilibria, darkMotors, FAST_TRIALS, nullcline, orientAgent, withCross } from '../../../sim/analysis/reactive';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme } from '../../theme';
import { Figure, Pending, Goal, Scrub } from '../widgets';

const REACTIVE = orientAgent('reactive'), DYNAMICAL = orientAgent('dynamical');
const EVOLVED_WC = darkMotors(DYNAMICAL.ctl.circuit).wc;
/** Object 3: the reactive agent follows it for a while before losing it, so closing the eyes at 20 stops a moving agent. */
const TRIAL = FAST_TRIALS[2];
const fmt = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '–');
const caught = (dx: number) => Math.abs(dx) < 15;
/** The charts show the chase up to this time; the slow objects land much later, when everything has long settled. */
const SHOWN = 90;
const upTo = (t: number[]) => t.findIndex((x) => x > SHOWN) < 0 ? t.length : t.findIndex((x) => x > SHOWN);

// ------------------------------------------------------------------ the chase (Beer 1996, Figure 3b)

export function ChaseFigure() {
  const theme = useTheme();
  const [k, setK] = useState(0);
  const runs = useMemo(() => ({ r: chase(REACTIVE, FAST_TRIALS[k]), d: chase(DYNAMICAL, FAST_TRIALS[k]) }), [k]);
  const { r, d } = runs;
  const gap = Number.isNaN(d.lostAt) ? 0 : (Number.isNaN(d.regainedAt) ? d.path.t.at(-1)! : d.regainedAt) - d.lostAt;
  return (
    <Figure caption={<div className="xf-cap">
      <div className="xp-controls" role="group" aria-label="Trial">
        <span>Object:</span>
        {FAST_TRIALS.map((_, i) => <button key={i} className="btn small" aria-pressed={k === i} onClick={() => setK(i)}>{i + 1}</button>)}
      </div>
      <span>
        The object starts high, moving fast sideways and falling slowly; it stops moving sideways at a wall and keeps falling,
        landing at time {fmt(r.path.t.at(-1)!, 0)}. The chart shows the first {SHOWN} time units; nothing moves after that.
      </span>
      <span className="xp-readout" aria-live="polite">
        The reactive agent loses sight of it at time {fmt(r.lostAt)} and stops; it misses by <b>{fmt(Math.abs(r.dx), 0)}</b>.
        The dynamical agent never loses it for more than {fmt(gap)} and {caught(d.dx) ? <b>catches it</b> : <>misses by {fmt(Math.abs(d.dx), 0)}</>}.
      </span>
    </div>}>
      <h3 className="xp-panel-title">Positions over time</h3>
      <LineChart x={r.path.t.slice(0, upTo(r.path.t))} series={[
        { label: 'object', values: r.path.ox[0].slice(0, upTo(r.path.t)), color: theme.muted, dash: [5, 4] },
        { label: 'reactive agent', values: r.path.agentX.slice(0, upTo(r.path.t)), color: theme.series[4] },
        { label: 'dynamical agent', values: d.path.agentX.slice(0, upTo(r.path.t)), color: theme.series[2] },
      ]} yRange={[-205, 205]} xLabel="time" yLabel="horizontal position" marker={r.lostAt} height={230} />
    </Figure>
  );
}

// ------------------------------------------------------------------ eyes closed

export function BlindFigure() {
  const theme = useTheme();
  const [at, setAt] = useState(20);
  const [found, setFound] = useState(false);
  const runs = useMemo(() => ({ r: blindRun(REACTIVE, TRIAL, at), d: blindRun(DYNAMICAL, TRIAL, at) }), [at]);
  const { r, d } = runs;
  const lost = useMemo(() => chase(REACTIVE, TRIAL).lostAt, []);
  const change = (v: number) => { setAt(v); if (caught(blindRun(DYNAMICAL, TRIAL, v).dx)) setFound(true); };
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Object 3 from Positions over time. Both agents’ eyes close for good at time <Scrub value={at} min={5} max={60} step={1} digits={0} label="time the eyes close" onChange={change} />;
          from then on every ray reads nothing.
        </span>
        <span className="xp-readout" aria-live="polite">
          {Math.abs(r.v0) < 0.2
            ? <>The reactive agent had already stopped, having lost sight of the object at time {fmt(lost)}; it misses by {fmt(Math.abs(r.dx), 0)}.</>
            : <>The reactive agent’s speed halves in <b>{fmt(r.halfTime)}</b> time units and it misses by {fmt(Math.abs(r.dx), 0)}.</>}{' '}
          The dynamical agent’s halves in <b>{fmt(d.halfTime)}</b>, and it {caught(d.dx) ? <b>still catches the object</b> : <>misses by {fmt(Math.abs(d.dx), 0)}</>}.
        </span>
      </div>}>
        <h3 className="xp-panel-title">Speed with the eyes closed</h3>
        <LineChart x={d.t.slice(0, upTo(d.t))} series={[
          { label: 'reactive agent', values: r.speed.slice(0, upTo(d.t)), color: theme.series[4] },
          { label: 'dynamical agent', values: d.speed.slice(0, upTo(d.t)), color: theme.series[2] },
        ]} yRange={[-5.2, 5.2]} xLabel="time" yLabel="speed (right is positive)" marker={at} height={210} />
      </Figure>
      <Goal done={found} hint="Close the eyes later in the chase, once the agent is already running toward the wall where the object will end up.">
        Close the agents’ eyes as early as you can while the dynamical agent still catches the object blind.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ the motor pair in the dark

const S = 300, PL = 46, PR = 12, PT = 12, PB = 40;
const X = (o: number) => PL + o * (S - PL - PR), Y = (o: number) => S - PB - o * (S - PT - PB);
const GRID = Array.from({ length: 399 }, (_, i) => (i + 1) / 400);

function path(pts: [number, number][]): string {
  let s = '', pen = false;
  for (const [a, b] of pts) {
    if (!Number.isFinite(a) || !Number.isFinite(b)) { pen = false; continue; }
    s += `${pen ? 'L' : 'M'}${X(a).toFixed(1)} ${Y(b).toFixed(1)}`;
    pen = true;
  }
  return s;
}

const BLIND_AT = 20;

export function MotorsFigure() {
  const theme = useTheme();
  const [wc, setWc] = useState(Math.round(EVOLVED_WC * 100) / 100);
  const [longer, setLonger] = useState(false);
  const [latched, setLatched] = useState(false);
  const agent = useMemo(() => withCross(DYNAMICAL, wc), [wc]);
  const m = useMemo(() => darkMotors(agent.ctl.circuit), [agent]);
  const eq = useMemo(() => darkEquilibria(m), [m]);
  const run = useMemo(() => blindRun(agent, TRIAL, BLIND_AT), [agent]);
  const evolved = useMemo(() => blindRun(DYNAMICAL, TRIAL, BLIND_AT), []);
  const i0 = run.t.findIndex((t) => t >= BLIND_AT);
  const traj = run.o1.slice(i0).map((a, j): [number, number] => [a, run.o2[i0 + j]]);
  const n1 = GRID.map((o): [number, number] => [o, nullcline(m, o)]);
  const n2 = GRID.map((o): [number, number] => [nullcline(m, o), o]);
  const change = (v: number) => {
    setWc(v);
    const d = darkMotors(withCross(DYNAMICAL, v).ctl.circuit);
    if (d.latched) setLatched(true);
    else if (d.memory > 18) setLonger(true);
  };
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          The weight from each motor neuron to the other: <Scrub value={wc} min={-8} max={1} step={0.05} digits={2} label="weight between the motor neurons" onChange={change} />{' '}
          (evolved: {EVOLVED_WC.toFixed(2)}). Object 3, with the eyes closed at time {BLIND_AT}.
        </span>
        <span className="xp-readout" aria-live="polite">
          {m.latched
            ? <>The resting state has split in two: <b>two stable states</b>, one for each direction. With its eyes closed, the agent keeps going until it reaches a wall.</>
            : <>Near rest, a difference between the motors (the speed) fades with a time constant of <b>{fmt(m.memory)}</b>; their sum settles in {fmt(m.settle)}.</>}
        </span>
      </div>}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">The motor neurons with the eyes closed</h3>
            <svg viewBox={`0 0 ${S} ${S}`} className="xr-plane" role="img" aria-label="The two motor neurons’ outputs with nothing in view: nullclines,
            equilibria and the path after the eyes close">
              <rect x={X(0)} y={Y(1)} width={X(1) - X(0)} height={Y(0) - Y(1)} fill={theme.surface2} />
              {[0, 0.5, 1].map((v) => (
                <g key={v}>
                  <line x1={X(v)} x2={X(v)} y1={Y(0)} y2={Y(1)} stroke={theme.grid} />
                  <line x1={X(0)} x2={X(1)} y1={Y(v)} y2={Y(v)} stroke={theme.grid} />
                  <text className="xl-tick" x={X(v)} y={Y(0) + 15} textAnchor="middle">{v}</text>
                  <text className="xl-tick" x={X(0) - 6} y={Y(v) + 4} textAnchor="end">{v}</text>
                </g>
              ))}
              <line x1={X(0)} y1={Y(0)} x2={X(1)} y2={Y(1)} stroke={theme.muted} strokeDasharray="4 4" />
              <text className="xl-tick" x={X(0.78)} y={Y(0.22)} textAnchor="middle">moving right</text>
              <text className="xl-tick" x={X(0.22)} y={Y(0.8)} textAnchor="middle">moving left</text>
              <path d={path(n1)} fill="none" stroke={theme.series[0]} strokeWidth={2} />
              <path d={path(n2)} fill="none" stroke={theme.series[1]} strokeWidth={2} />
              <path d={path(traj)} fill="none" stroke={theme.text} strokeWidth={1.8} />
              {traj.length > 0 && <rect x={X(traj[0][0]) - 4} y={Y(traj[0][1]) - 4} width={8} height={8} fill={theme.text} />}
              {eq.map((e, j) => <circle key={j} cx={X(e.o1)} cy={Y(e.o2)} r={5.5} fill={e.stable ? theme.text : theme.surface} stroke={theme.text} strokeWidth={1.8} />)}
              <text className="xl-label" x={(X(0) + X(1)) / 2} y={S - 6} textAnchor="middle">M1 output (pushes right)</text>
              <text className="xl-label" transform={`translate(13 ${(Y(0) + Y(1)) / 2}) rotate(-90)`} textAnchor="middle">M2 output (pushes left)</text>
            </svg>
            <p className="xp-panel-caption">
              <span className="xp-legend">
                <span><i style={{ background: theme.series[0] }} />M1 at rest</span>
                <span><i style={{ background: theme.series[1] }} />M2 at rest</span>
                <span><i style={{ background: theme.text }} />path after the eyes close (square: start)</span>
              </span>
              Filled circles are resting states (stable equilibria), open ones unstable equilibria; on the dashed line the agent stands still.
            </p>
          </div>
          <div>
            <h3 className="xp-panel-title">Speed with the eyes closed</h3>
            <LineChart x={run.t.slice(0, upTo(run.t))} series={[
              { label: 'this weight', values: run.speed.slice(0, upTo(run.t)), color: theme.text },
              { label: 'evolved', values: evolved.speed.slice(0, upTo(run.t)), color: theme.series[2], dash: [5, 4] },
            ]} yRange={[-5.2, 5.2]} xLabel="time" yLabel="speed" marker={BLIND_AT} height={240} />
            <p className="xp-panel-caption">
              With this weight the agent {caught(run.dx) ? 'catches the object blind' : `misses by ${fmt(Math.abs(run.dx), 0)}`}; the evolved agent misses by {fmt(Math.abs(evolved.dx), 0)}.
            </p>
          </div>
        </div>
      </Figure>
      <Goal done={longer} hint="Make the inhibition between the motor neurons stronger (more negative).">
        Make the speed fade three times more slowly than in the evolved circuit (a time constant over 18).
      </Goal>
      <Goal done={latched} hint="Keep strengthening the inhibition until the resting state splits.">
        Make the memory permanent.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ two worlds

export function WorldsFigure() {
  const theme = useTheme();
  const job = useJob('reactive.catches', useMemo(() => ({ wc: -7 }), []));
  const v = job.value;
  const rows: { label: string; key: 'reactive' | 'evolved' | 'changed'; color: string }[] = [
    { label: 'Reactive', key: 'reactive', color: theme.series[4] },
    { label: 'Dynamical (evolved)', key: 'evolved', color: theme.series[2] },
    { label: 'Dynamical, latched (weight −7)', key: 'changed', color: theme.text },
  ];
  return (
    <Figure caption={<span>
      The same 100 fast, shallow objects as in <a href="#/explore/minimal">Minimally cognitive behavior</a>, in two
      worlds: Beer’s, where
      an object stops moving sideways at a wall, and one where it bounces back off the wall at the same speed. An object counts as
      caught if the agent is within 15 of it when it lands.
    </span>}>
      {v ? (
        <table className="xr-table">
          <thead><tr><th scope="col">Agent</th><th scope="col">Objects stop at the walls</th><th scope="col">Objects bounce off the walls</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <th scope="row">{r.label}</th>
                {(['stop', 'bounce'] as const).map((w) => (
                  <td key={w}>
                    <span className="xr-bar"><i style={{ width: `${v[r.key][w]}%`, background: r.color }} /></span>
                    <b className="num">{v[r.key][w]}</b>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ) : <Pending job={job} height={150}>Running 600 trials…</Pending>}
    </Figure>
  );
}
