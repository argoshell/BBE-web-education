// Figures for "Braking by time to contact": the growing image of an object ahead and the tau it carries, braking at a
// constant rate, holding tau-dot (Lee 1976), and a driver who brakes from the image alone.

import { useMemo, useState } from 'react';
import { constantBraking, holdTauDot, idealDecel, imageRate, imageSize, opticalDriver, STARTS, type Drive } from '../../../sim/analysis/braking';
import { LineChart } from '../../components/LineChart';
import { useTheme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const Z0 = 60, V0 = 20, DMAX = 8;
const kmh = (v: number) => Math.round(v * 3.6);

// ------------------------------------------------------------------ the image

const F = 420, EYE = 1.2, HOR = 92;

export function ImageFigure() {
  const [w, setW] = useState(2);
  const [z0, setZ0] = useState(60);
  const [v, setV] = useState(20);
  const [frac, setFrac] = useState(0.5);
  const T = z0 / v, t = frac * T, z = z0 - v * t;
  const size = imageSize(w, z), rate = imageRate(w, z, v);
  const series = useMemo(() => {
    const n = 200, ts: number[] = [], s: number[] = [];
    for (let i = 0; i <= n; i++) { const ti = (0.95 * T * i) / n; ts.push(ti); s.push(imageSize(w, z0 - v * ti)); }
    return { ts, s };
  }, [w, z0, v, T]);
  const theme = useTheme();
  const bw = F * size, bh = F * (0.7 * w) / z, gy = HOR + (F * EYE) / z;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          An object{' '}<Scrub value={w} min={0.5} max={6} step={0.5} digits={1} unit=" m" label="object width" onChange={setW} /> wide stands
          {' '}<Scrub value={z0} min={20} max={120} step={5} digits={0} unit=" m" label="starting distance" onChange={setZ0} /> ahead of a car
          driving at <Scrub value={v} min={5} max={40} step={1} digits={0} unit=" m/s" label="speed" onChange={setV} /> ({kmh(v)} km/h)
          without braking. The view is shown{' '}
          <Scrub value={frac} min={0} max={0.95} step={0.01} digits={2} label="fraction of the way" onChange={setFrac} /> of the way
          to contact.
        </span>
        <span className="xp-readout" aria-live="polite">
          At {t.toFixed(2)} s the image is {size.toFixed(3)} wide and grows by {rate.toFixed(3)} a second, so τ = size ÷ growth
          = <b>{(size / rate).toFixed(2)} s</b>. The car is {z.toFixed(1)} m away at {v} m/s: contact in {(z / v).toFixed(2)} s.
        </span>
      </div>}>
        <div className="xc-stack">
          <div>
            <h3 className="xp-panel-title">What the driver sees</h3>
            <svg viewBox="0 0 480 200" className="xb-view" role="img" aria-label="The object ahead as the driver sees it">
              <defs><clipPath id="xb-view-clip"><rect x="0" y="0" width="480" height="200" rx="6" /></clipPath></defs>
              <g clipPath="url(#xb-view-clip)">
                <rect x="0" y="0" width="480" height={HOR} fill="var(--surface-2)" />
                <rect x="0" y={HOR} width="480" height={200 - HOR} fill="var(--grid)" />
                <path d={`M240 ${HOR}L40 200H440Z`} fill="var(--surface-1)" opacity="0.7" />
                <rect x={240 - bw / 2} y={gy - bh} width={bw} height={bh} fill="var(--series-4)" stroke="var(--text-primary)" strokeWidth="1" />
              </g>
            </svg>
          </div>
          <div>
            <h3 className="xp-panel-title">The image’s width as the car approaches</h3>
            <LineChart x={series.ts} series={[{ label: 'image width', values: series.s, color: theme.series[3] }]} xLabel="time (s)" marker={t} height={160} legend={false} />
          </div>
        </div>
      </Figure>
      <Goal done={Math.abs(T - 2) < 0.01} hint="Time to contact is distance over speed: for instance 40 m at 20 m/s.">
        Set up an approach whose time to contact at the start is 2 seconds.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ a road strip shared by the braking figures

function Road({ run }: { run: Drive }) {
  const X = (z: number) => 20 + ((Z0 - z) / Z0) * 430;
  const marks: number[] = [];
  for (let i = 0; i < run.t.length; i++) if (Math.abs(run.t[i] / 0.5 - Math.round(run.t[i] / 0.5)) < 0.011) marks.push(run.z[i]);
  const zEnd = run.z[run.z.length - 1];
  return (
    <svg viewBox="0 0 480 84" className="xb-road" role="img" aria-label="Where the car is every half second">
      <line x1="10" x2="470" y1="52" y2="52" stroke="var(--axis)" />
      {[0, 10, 20, 30, 40, 50, 60].map((m) => (
        <g key={m}>
          <line x1={X(Z0 - m)} x2={X(Z0 - m)} y1="52" y2="56" stroke="var(--axis)" />
          <text x={X(Z0 - m)} y="70" textAnchor="middle" className="xl-tick">{m} m</text>
        </g>
      ))}
      <rect x={X(0)} y="22" width="10" height="30" fill="var(--series-4)" stroke="var(--text-primary)" strokeWidth="1" />
      {marks.map((z, i) => <circle key={i} cx={X(z)} cy="44" r="2.5" fill="var(--text-muted)" />)}
      <rect x={X(zEnd) - 22} y="34" width="22" height="12" rx="3" fill={run.end.crashed ? 'var(--series-2)' : 'var(--accent)'} stroke="var(--surface-1)" strokeWidth="1.5" />
    </svg>
  );
}

function outcome(run: Drive) {
  return run.end.crashed
    ? <>Hits the object at <b>{run.end.speed.toFixed(1)} m/s</b> ({kmh(run.end.speed)} km/h).</>
    : run.end.gap < 0.05 ? <>Comes to rest <b>at</b> the object.</> : <>Comes to rest <b>{run.end.gap.toFixed(1)} m</b> short of the object.</>;
}

// ------------------------------------------------------------------ constant braking

export function ConstantFigure() {
  const theme = useTheme();
  const [d, setD] = useState(2.5);
  const run = useMemo(() => constantBraking(Z0, V0, d), [d]);
  // Up to the end, or until tau-dot leaves the plot (it rises without bound as a car that stops short slows to rest)
  const n = useMemo(() => { const i = run.tauDot.findIndex((x) => !(x <= 1)); return i < 0 ? run.t.length - 1 : i; }, [run]);
  const td = useMemo(() => run.tauDot.slice(0, n).map((x) => Math.max(-1.5, x)), [run, n]);
  const half = useMemo(() => run.t.slice(0, n).map(() => -0.5), [run, n]);
  const done = !run.end.crashed && run.end.gap <= 1;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          The car starts {Z0} m from the object at {V0} m/s ({kmh(V0)} km/h) and brakes at a constant{' '}
          <Scrub value={d} min={1} max={8} step={0.01} digits={2} unit=" m/s²" label="deceleration" onChange={setD} />.
          The dots mark where it is every half second.
        </span>
        <span className="xp-readout" aria-live="polite">{outcome(run)}</span>
      </div>}>
        <div className="xc-stack">
          <div>
            <h3 className="xp-panel-title">The road</h3>
            <Road run={run} />
          </div>
          <div>
            <h3 className="xp-panel-title">τ̇ while braking</h3>
            <LineChart x={run.t.slice(0, n)} series={[
              { label: 'τ̇', values: td, color: theme.accent },
              { label: '−½', values: half, color: theme.muted, dash: [4, 4], width: 1 },
            ]} yRange={[-1.5, 1]} xLabel="time (s)" height={150} />
          </div>
        </div>
      </Figure>
      <Goal done={done} hint={`About ${idealDecel(Z0, V0).toFixed(2)} m/s² stops right at the object; a touch more leaves a small gap. Watch τ̇ while you tune it.`}>
        Brake so that the car stops less than 1 m short of the object without touching it.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ holding tau-dot

export function HoldFigure() {
  const theme = useTheme();
  const [k, setK] = useState(-0.3);
  const [goals, setGoals] = useState({ crash: false, constant: false });
  const run = useMemo(() => holdTauDot(Z0, V0, k, DMAX), [k]);
  const change = (v: number) => {
    setK(v);
    const r = holdTauDot(Z0, V0, v, DMAX);
    setGoals((g) => ({ crash: g.crash || r.end.crashed, constant: g.constant || Math.abs(v + 0.5) < 1e-9 }));
  };
  const limit = useMemo(() => run.t.map(() => DMAX), [run]);
  const hitAt = run.saturated ? run.t[run.d.findIndex((x) => x >= DMAX)] : null;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          From the same start, the driver brakes at whatever rate keeps τ̇ at{' '}
          <Scrub value={k} min={-0.9} max={-0.1} step={0.05} digits={2} label="tau-dot to hold" onChange={change} />.
          The brakes can give at most {DMAX} m/s².
        </span>
        <span className="xp-readout" aria-live="polite">
          {Math.abs(k + 0.5) < 1e-9
            ? <>Brakes at a constant {idealDecel(Z0, V0).toFixed(2)} m/s². </>
            : k > -0.5 ? <>Brakes hardest at first, then ever more gently. </>
              : <>Needs ever harder braking{hitAt !== null ? <>, and reaches the brakes’ limit at {hitAt.toFixed(1)} s</> : null}. </>}
          {outcome(run)}
        </span>
      </div>}>
        <div className="xl-bridge xb-two">
          <div>
            <h3 className="xp-panel-title">How hard it brakes</h3>
            <LineChart x={run.t} series={[
              { label: 'deceleration (m/s²)', values: run.d, color: theme.accent },
              { label: 'limit', values: limit, color: theme.muted, dash: [4, 4], width: 1 },
            ]} yRange={[0, 9]} xLabel="time (s)" height={160} />
          </div>
          <div>
            <h3 className="xp-panel-title">Speed</h3>
            <LineChart x={run.t} series={[{ label: 'speed (m/s)', values: run.v, color: theme.series[0] }]} yRange={[0, 21]} xLabel="time (s)" yLabel="m/s" height={160} legend={false} />
          </div>
        </div>
      </Figure>
      <Goal done={goals.crash} hint="Hold τ̇ below −½: the braking needed grows faster and faster as the object nears.">
        Choose a τ̇ that the brakes cannot keep up with.
      </Goal>
      <Goal done={goals.constant} hint="One value of τ̇ is held by braking at a constant rate. You met it in the previous figure.">
        Find the τ̇ that is held by braking at a constant rate.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ a driver who sees only the image

const PW = 480, PH = 260, PL = 44, PR = 14, PT = 12, PB = 36;
const SX = (z: number) => PL + ((100 - z) / 100) * (PW - PL - PR), SY = (v: number) => PT + ((32 - v) / 32) * (PH - PT - PB);

export function DriverFigure() {
  const [gain, setGain] = useState(3);
  const [target, setTarget] = useState(-0.5);
  const runs = useMemo(() => STARTS.map((s) => opticalDriver(s.z0, s.v0, s.w, gain, target, DMAX)), [gain, target]);
  const safe = runs.filter((r) => !r.end.crashed).length;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Five approaches at different speeds, distances and object sizes, braked by the same rule. The driver sees only the
          image: from its size and growth it gets τ, from how τ changes it gets τ̇, and it presses the brake harder, or eases off,
          in proportion to how far τ̇ is below, or above, a target of{' '}
          <Scrub value={target} min={-0.8} max={-0.2} step={0.05} digits={2} label="target" onChange={setTarget} />, with a
          gain of <Scrub value={gain} min={1} max={40} step={1} digits={0} label="gain" onChange={setGain} />.
          The brakes give at most {DMAX} m/s².
        </span>
        <span className="xp-readout" aria-live="polite"><b>{safe} of 5</b> approaches stop without hitting the object.</span>
      </div>}>
        <h3 className="xp-panel-title">Speed against distance to the object</h3>
        <svg viewBox={`0 0 ${PW} ${PH}`} className="xb-phase" role="img" aria-label="Speed against distance for five approaches">
          {[0, 8, 16, 24, 32].map((v) => (
            <g key={v}>
              <line x1={PL} x2={PW - PR} y1={SY(v)} y2={SY(v)} stroke="var(--grid)" />
              <text x={PL - 6} y={SY(v) + 4} textAnchor="end" className="xl-tick">{v}</text>
            </g>
          ))}
          {[100, 80, 60, 40, 20, 0].map((z) => <text key={z} x={SX(z)} y={PH - PB + 16} textAnchor="middle" className="xl-tick">{z}</text>)}
          <text x={(PL + PW - PR) / 2} y={PH - 4} textAnchor="middle" className="xl-tick">distance to the object (m)</text>
          <text x="12" y={PT + 4} className="xl-tick" transform={`rotate(-90 12 ${PT + 4})`} textAnchor="end">speed (m/s)</text>
          <line x1={SX(0)} x2={SX(0)} y1={PT} y2={PH - PB} stroke="var(--text-muted)" strokeWidth="3" />
          <text x={SX(0) - 6} y={PT + 10} textAnchor="end" className="xl-tick">object</text>
          {runs.map((r, i) => {
            let dpath = '';
            for (let j = 0; j < r.z.length; j++) dpath += `${j ? 'L' : 'M'}${SX(r.z[j]).toFixed(1)} ${SY(r.v[j]).toFixed(1)}`;
            const ex = SX(r.z[r.z.length - 1]), ey = SY(r.v[r.v.length - 1]);
            return (
              <g key={i}>
                <path d={dpath} fill="none" stroke={`var(--series-${i + 1})`} strokeWidth="2" />
                {r.end.crashed
                  ? <path d={`M${ex - 6} ${ey - 6}L${ex + 6} ${ey + 6}M${ex - 6} ${ey + 6}L${ex + 6} ${ey - 6}`} stroke={`var(--series-${i + 1})`} strokeWidth="3" />
                  : <circle cx={ex} cy={ey} r="4.5" fill={`var(--series-${i + 1})`} stroke="var(--surface-1)" strokeWidth="1.5" />}
              </g>
            );
          })}
        </svg>
        <ul className="xb-legend">
          {STARTS.map((s, i) => (
            <li key={i}><span className="xb-swatch" style={{ background: `var(--series-${i + 1})` }} />{s.v0} m/s from {s.z0} m, a {s.w} m object{runs[i].end.crashed ? ': hits' : ': stops'}</li>
          ))}
        </ul>
      </Figure>
      <Goal done={safe === 5} hint="Raise the gain so the brake answers quickly, and aim τ̇ a little above −½, say −0.4.">
        Tune the rule so that all five approaches stop without hitting the object.
      </Goal>
    </>
  );
}
