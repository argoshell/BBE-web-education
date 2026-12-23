// Figures for "Phenomenal and mechanistic laws": Kepler's ellipses and Newton's gravity, the HKB law for the relative
// phase of two fingers, and two coupled oscillators whose averaged dynamics give that law (Beer 2023, section 2).

import { useEffect, useMemo, useRef, useState } from 'react';
import { RandomState } from '../../../sim/core/random';
import { averagedLaw, freeAmplitude, hkbPotential, hkbRate, orbit, OSC_DEFAULTS, predictedSwitch, ramp } from '../../../sim/analysis/laws';
import { LineChart } from '../../components/LineChart';
import { useTheme } from '../../theme';
import { reducedMotion, useVisible } from '../useLive';
import { Figure, Goal, Scrub } from '../widgets';

// ------------------------------------------------------------------ Kepler and Newton

// View: x from -2.3 to 1.5, y from -1.9 to 1.9, in a 480 by 480 box; larger orbits run off its edge
const S = 480 / 3.8, X = (x: number) => (x + 2.3) * S, Y = (y: number) => (1.9 - y) * S;

export function OrbitFigure() {
  const [v0, setV0] = useState(0.8);
  const o = useMemo(() => orbit(v0), [v0]);
  const path = useMemo(() => {
    let d = '';
    for (let i = 0; i < o.pts.length; i += 2) d += `${i ? 'L' : 'M'}${X(o.pts[i]).toFixed(1)} ${Y(o.pts[i + 1]).toFixed(1)}`;
    return d;
  }, [o]);
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          A planet starts at distance 1 from the sun, moving across the line to it at speed{' '}
          <Scrub value={v0} min={0.5} max={1.6} step={0.01} digits={2} label="launch speed" onChange={setV0} />. Its path is
          worked out from Newton’s law alone: a pull toward the sun that weakens with the square of the distance.
        </span>
        <span className="xp-readout" aria-live="polite">
          {o.bound
            ? <>An ellipse{o.eccentricity < 0.02 ? ' (here almost a circle)' : <> of eccentricity <b>{o.eccentricity.toFixed(2)}</b></>}, as Kepler’s first law says; one turn takes {o.period!.toFixed(1)} time units, as his third law says.</>
            : <>The planet escapes on an open curve, a case Kepler’s laws, drawn from planets that stay, do not describe.</>}
        </span>
      </div>}>
        <svg viewBox="0 0 480 480" className="xl-orbit" role="img" aria-label="The path of a planet around the sun">
          <rect x="0" y="0" width="480" height="480" fill="var(--surface-2)" rx="6" />
          <clipPath id="xl-orbit-clip"><rect x="0" y="0" width="480" height="480" rx="6" /></clipPath>
          <g clipPath="url(#xl-orbit-clip)">
            <path d={path} fill="none" stroke="var(--surface-1)" strokeWidth="5" />
            <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2" />
          </g>
          <circle cx={X(0)} cy={Y(0)} r="11" fill="var(--series-3)" />
          <text x={X(0)} y={Y(0) + 28} textAnchor="middle" className="xl-label">sun</text>
          <circle cx={X(1)} cy={Y(0)} r="6" fill="var(--text-primary)" stroke="var(--surface-1)" strokeWidth="2" />
          <text x={X(1)} y={Y(0) - 14} textAnchor="middle" className="xl-label">start</text>
        </svg>
      </Figure>
      <Goal done={!o.bound} hint="Faster than about 1.41 (the square root of 2), the pull can no longer turn the planet back.">
        Launch the planet fast enough that it never comes back.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ the phase law

// Phase axis from -90 to 270 degrees, so that in-phase (0) and anti-phase (180) both sit inside the plot
const PH0 = -Math.PI / 2, PH1 = (3 * Math.PI) / 2;

function landscapePath(ratio: number, X: (p: number) => number, Y: (v: number) => number) {
  let d = '';
  for (let i = 0; i <= 180; i++) {
    const p = PH0 + ((PH1 - PH0) * i) / 180;
    d += `${i ? 'L' : 'M'}${X(p).toFixed(1)} ${Y(hkbPotential(p, 1, ratio)).toFixed(1)}`;
  }
  return d;
}

const W = 480, H = 240, PADX = 36, PADT = 14, PADB = 40;
const LX = (p: number) => PADX + ((p - PH0) / (PH1 - PH0)) * (W - 2 * PADX);
const LY = (v: number) => PADT + ((2.1 - v) / 4.2) * (H - PADT - PADB);

/** The landscape V(phi) = -cos(phi) - (b/a) cos(2 phi), with the phase axis labelled. */
function Landscape({ ratio, children }: { ratio: number; children?: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="xl-land" role="img" aria-label="The landscape of the relative-phase law">
      <line x1={PADX} x2={W - PADX} y1={H - PADB} y2={H - PADB} stroke="var(--axis)" />
      {[-90, 0, 90, 180, 270].map((deg) => (
        <g key={deg}>
          <line x1={LX((deg * Math.PI) / 180)} x2={LX((deg * Math.PI) / 180)} y1={H - PADB} y2={H - PADB + 4} stroke="var(--axis)" />
          <text x={LX((deg * Math.PI) / 180)} y={H - PADB + 16} textAnchor="middle" className="xl-tick">{deg}°</text>
        </g>
      ))}
      <text x={LX(0)} y={H - 6} textAnchor="middle" className="xl-label">in-phase</text>
      <text x={LX(Math.PI)} y={H - 6} textAnchor="middle" className="xl-label">anti-phase</text>
      <path d={landscapePath(ratio, LX, LY)} fill="none" stroke="var(--text-secondary)" strokeWidth="2.5" />
      {children}
    </svg>
  );
}

export function PhaseLawFigure() {
  const [ratio, setRatio] = useState(0.8);
  const ratioRef = useRef(ratio);
  const phi = useRef(Math.PI - 0.01);
  const ball = useRef<SVGCircleElement>(null);
  const [goals, setGoals] = useState({ switched: false, stayed: false });
  const [where, setWhere] = useState<'anti' | 'in' | 'between'>('anti');
  const wasAnti = useRef(true);
  const box = useRef<HTMLDivElement>(null);
  const visible = useVisible(box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [rng] = useState(() => new RandomState(3));
  useEffect(() => { ratioRef.current = ratio; }, [ratio]);
  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      // Integrate the law with small random kicks, in a few substeps per frame
      const frame = Math.min(0.05, (now - last) / 1000); last = now;
      const r = ratioRef.current, steps = 6, dt = (frame * 12) / steps;
      let p = phi.current;
      for (let k = 0; k < steps; k++) p += dt * hkbRate(p, 1, r) + 0.18 * Math.sqrt(dt) * rng.gaussianRandom(0, 1);
      if (p < PH0) p += 2 * Math.PI; else if (p > PH1) p -= 2 * Math.PI;
      phi.current = p;
      if (ball.current) {
        ball.current.setAttribute('cx', LX(p).toFixed(1));
        ball.current.setAttribute('cy', (LY(hkbPotential(p, 1, r)) - 9).toFixed(1));
      }
      const near0 = Math.abs(Math.atan2(Math.sin(p), Math.cos(p))) < 0.35, nearPi = Math.abs(Math.atan2(Math.sin(p - Math.PI), Math.cos(p - Math.PI))) < 0.6;
      const w = near0 ? 'in' : nearPi ? 'anti' : 'between';
      setWhere((x) => (x === w ? x : w));
      if (nearPi) wasAnti.current = true;
      if (near0 && wasAnti.current) setGoals((g) => (g.switched ? g : { ...g, switched: true }));
      if (near0 && r >= 0.5) setGoals((g) => (g.switched && !g.stayed ? { ...g, stayed: true } : g));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, rng]);
  const reset = () => { phi.current = Math.PI - 0.01; wasAnti.current = true; };
  const stable = ratio > 0.25;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          The law as a landscape: the relative phase rolls downhill, with small random kicks. Its shape is set by one number,
          b/a = <Scrub value={ratio} min={0.05} max={1} step={0.01} digits={2} label="b over a" onChange={setRatio} />, which
          falls as the fingers speed up.
        </span>
        <div className="xp-controls">
          <button className="btn small" onClick={() => setPlaying(!playing)}>{playing ? '❚❚ Pause' : '▶ Play'}</button>
          <button className="btn small" onClick={reset}>put the fingers in anti-phase</button>
        </div>
        <span className="xp-readout" aria-live="polite">
          {stable ? 'Anti-phase is a valley: a stable pattern. ' : 'Anti-phase is no longer a valley (b/a is below ¼). '}
          The fingers are {where === 'in' ? 'in phase' : where === 'anti' ? 'in anti-phase' : 'between patterns'}.
        </span>
      </div>}>
        <div ref={box}>
          <Landscape ratio={ratio}>
            <circle ref={ball} cx={LX(Math.PI)} cy={LY(hkbPotential(Math.PI, 1, ratio)) - 9} r="9" fill="var(--accent)" stroke="var(--surface-1)" strokeWidth="2" />
          </Landscape>
        </div>
      </Figure>
      <Goal done={goals.switched} hint="Start in anti-phase and lower b/a below ¼: the valley at 180° flattens and vanishes.">
        Speed the fingers up until anti-phase gives way.
      </Goal>
      <Goal done={goals.stayed} hint="After the switch, raise b/a back to 0.5 or more and watch where the phase stays.">
        After the switch, slow the fingers down again.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ the oscillators

const NOISE = 0.015;

function runOscillators(top: number, detune: number, down: boolean) {
  const run = ramp(OSC_DEFAULTS, { w0: 0.8, w1: top, up: 300, hold: 50, down, detune, noise: NOISE, seed: 2, dt: 0.04, every: 3 });
  // How far the phase travels over the second half, unwrapped: a steady phase goes nowhere, a drifting one goes round
  let total = 0;
  for (let i = Math.floor(run.phase.length / 2) + 1; i < run.phase.length; i++) {
    let d = run.phase[i] - run.phase[i - 1];
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    total += d;
  }
  const end = run.phase[run.phase.length - 1];
  return { top, detune, down, run, drifting: Math.abs(total) > 360, endsIn: Math.abs(end) < 30 };
}

export function OscillatorFigure() {
  const theme = useTheme();
  const [st, setSt] = useState(() => runOscillators(1.1, 0, false));
  const [goals, setGoals] = useState({ switched: false, stayed: false, drift: false });
  const change = (top: number, detune: number, down: boolean) => {
    const s = runOscillators(top, detune, down);
    setSt(s);
    const tuned = detune < 0.05;
    setGoals((g) => ({
      switched: g.switched || (!!s.run.switchAt && tuned),
      stayed: g.stayed || (down && !!s.run.switchAt && s.endsIn && tuned),
      drift: g.drift || s.drifting,
    }));
  };
  const { top, detune, down, run, drifting, endsIn } = st;
  // A window of 40 time units around the switch (or at the end) for the fingers' panel
  const win = useMemo(() => {
    const t0 = run.switchAt ? Math.max(0, run.switchAt.t - 25) : run.t[run.t.length - 1] - 40;
    const i0 = run.t.findIndex((t) => t >= t0), i1 = Math.min(run.t.length, i0 + Math.round(40 / (0.04 * 3)));
    return { t: run.t.slice(i0, i1), x1: run.x1.slice(i0, i1), x2: run.x2.slice(i0, i1) };
  }, [run]);
  const wc = predictedSwitch(OSC_DEFAULTS)!;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Two oscillators, one per finger, start in anti-phase at tempo 0.8, speed up steadily to tempo{' '}
          <Scrub value={top} min={0.9} max={2} step={0.01} digits={2} label="top tempo" onChange={(v) => change(v, detune, down)} />, and hold it.
          The second runs faster than the first by{' '}
          <Scrub value={detune} min={0} max={0.4} step={0.01} digits={2} label="detuning" onChange={(v) => change(top, v, down)} />.
          Both get small random kicks.
        </span>
        <label className="xf-checks"><span><input type="checkbox" checked={down} onChange={(e) => change(top, detune, e.target.checked)} /> then slow down to 0.8 again</span></label>
        <span className="xp-readout" aria-live="polite">
          {drifting
            ? 'The phase keeps sliding round: the fingers no longer keep any fixed relation.'
            : run.switchAt
              ? <>Anti-phase gave way at tempo <b>{run.switchAt.w.toFixed(2)}</b>{endsIn ? ', and the fingers end in phase' : ''}. (At a fixed tempo it would give way above {wc.toFixed(2)}; while the tempo rises, it lingers.)</>
              : <>The fingers stay in anti-phase{detune > 0 ? ', shifted by the detuning' : ''}.</>}
        </span>
      </div>}>
        <div className="xc-stack">
          <div>
            <h3 className="xp-panel-title">Relative phase</h3>
            <LineChart x={run.t} series={[{ label: 'relative phase (degrees)', values: run.phase, color: theme.accent, width: 1.5 }]}
              yRange={[-90, 270]} xLabel="time" yLabel="degrees" marker={run.switchAt?.t} height={170} legend={false} />
          </div>
          <div>
            <h3 className="xp-panel-title">The two fingers{run.switchAt ? ', around the switch' : ', at the end'}</h3>
            <LineChart x={win.t} series={[
              { label: 'first finger', values: win.x1, color: theme.series[0] },
              { label: 'second finger', values: win.x2, color: theme.series[1], dash: [5, 3] },
            ]} xLabel="time" yLabel="position" marker={run.switchAt?.t} height={150} />
          </div>
        </div>
      </Figure>
      <Goal done={goals.switched} hint="Raise the top tempo above about 1.4, with no detuning.">
        Make the oscillators switch from anti-phase to in-phase.
      </Goal>
      <Goal done={goals.stayed} hint="With a top tempo that causes the switch, tick “then slow down to 0.8 again”.">
        Switch, then slow down: do the oscillators go back to anti-phase?
      </Goal>
      <Goal done={goals.drift} hint="Raise the detuning until the relative phase slides round instead of settling.">
        Make the two fingers’ own tempos so different that they stop keeping any fixed phase.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ from mechanism to law

export function BridgeFigure() {
  const theme = useTheme();
  const [w, setW] = useState(1);
  const P = OSC_DEFAULTS;
  const grid = useMemo(() => Array.from({ length: 141 }, (_, i) => 0.6 + i * 0.01), []);
  const amp = useMemo(() => grid.map((v) => freeAmplitude(P, v)), [grid, P]);
  const ratio = useMemo(() => grid.map((v) => Math.min(1, averagedLaw(P, v).ratio)), [grid, P]);
  const quarter = useMemo(() => grid.map(() => 0.25), [grid]);
  const law = averagedLaw(P, w);
  const wc = predictedSwitch(P)!;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Averaging the two oscillators over a cycle turns them into a law for the phase alone. Its b/a is set by how far each
          finger swings, which is set by the tempo:{' '}
          <Scrub value={w} min={0.6} max={2} step={0.01} digits={2} label="tempo" onChange={setW} />.
        </span>
        <span className="xp-readout" aria-live="polite">
          At tempo {w.toFixed(2)} each finger swings to {freeAmplitude(P, w).toFixed(2)}, so b/a = <b>{law.ratio.toFixed(3)}</b>:
          anti-phase is {law.ratio > 0.25 ? 'stable' : 'unstable'}.
        </span>
      </div>}>
        <div className="xl-bridge">
          <div>
            <h3 className="xp-panel-title">How far each finger swings</h3>
            <LineChart x={grid} series={[{ label: 'swing', values: amp, color: theme.series[0] }]} yRange={[0, 0.8]} xLabel="tempo" marker={w} height={160} legend={false} />
          </div>
          <div>
            <h3 className="xp-panel-title">The law’s b/a</h3>
            <LineChart x={grid} series={[
              { label: 'b/a', values: ratio, color: theme.accent },
              { label: '¼', values: quarter, color: theme.muted, dash: [4, 4], width: 1 },
            ]} yRange={[0, 1]} xLabel="tempo" marker={w} height={160} />
          </div>
          <div>
            <h3 className="xp-panel-title">The landscape at this tempo</h3>
            <Landscape ratio={Math.min(1, law.ratio)} />
          </div>
        </div>
      </Figure>
      <Goal done={Math.abs(law.ratio - 0.25) < 0.008} hint={`Look where the b/a curve crosses the dashed line at ¼: near tempo ${wc.toFixed(2)}.`}>
        Find the tempo at which the oscillators make b/a fall to ¼.
      </Goal>
    </>
  );
}
