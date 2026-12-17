// Figures for "What the body contributes" (Chiel & Beer 1997): a muscle filtering its motor neuron's bursts, the site's
// evolved walkers in legs with other swing ranges, an equilibrium point at a joint, and walkers with their sensor cut.

import { useMemo, useState } from 'react';
import { equilibrium, EXTENSOR_END, FLEXOR_END, joint, muscle } from '../../../sim/analysis/body';
import { LineChart } from '../../components/LineChart';
import { useJob } from '../../hooks/useJob';
import { useTheme } from '../../theme';
import { KindsFigure } from '../walker/figures';
import { WALKER_IDS, WALKERS, type WalkerId } from '../walker/walkers';
import { Figure, Goal, Scrub } from '../widgets';

// ------------------------------------------------------------------ the muscle as a filter

export function MuscleFigure() {
  const theme = useTheme();
  const [ms, setMs] = useState(10);
  const run = useMemo(() => muscle(ms / 1000), [ms]);
  // The last two seconds: two bursts and their pauses
  const win = useMemo(() => {
    const i0 = run.t.findIndex((t) => t >= 2);
    return { t: Array.from(run.t.slice(i0), (t) => t - 2), drive: run.drive.slice(i0), force: run.force.slice(i0) };
  }, [run]);
  const top = Math.max(1.6, ...win.force) * 1.05;
  const good = run.ripple <= 0.2 && run.rhythm >= 0.6;
  return (
    <>
      <Figure caption={<span>
        A motor neuron fires in bursts, once a second, each burst a train of brief pulses. The muscle it drives turns the
        pulses into force with a delay set by its time constant.
      </span>}>
        <div className="xc-stack">
          <div>
            <h3 className="xp-panel-title">The motor neuron’s output</h3>
            <LineChart x={win.t} series={[{ label: 'drive', values: win.drive, color: theme.series[0], width: 1 }]} yRange={[0, 5.5]} xLabel="time (s)" height={110} legend={false} />
          </div>
          <div>
            <h3 className="xp-panel-title">The muscle’s force</h3>
            <LineChart x={win.t} series={[{ label: 'force', values: win.force, color: theme.accent }]} yRange={[0, top]} xLabel="time (s)" height={140} legend={false} />
            <div className="xp-panel-caption">
              <span>Muscle time constant: <Scrub value={ms} min={5} max={1000} step={5} digits={0} unit=" ms" label="muscle time constant" onChange={setMs} /></span>
              <span className="xp-readout" aria-live="polite">
                The force keeps <b>{Math.round(Math.min(1, run.rhythm) * 100)}%</b> of the slow on-and-off rhythm, with a ripple of{' '}
                <b>{Math.round(run.ripple * 100)}%</b> from the single pulses.
              </span>
            </div>
          </div>
        </div>
      </Figure>
      <Goal done={good} hint="Somewhere between a fifth and a third of a second keeps 60% of the rhythm with under 20% ripple.">
        Choose a muscle that keeps most of the rhythm (60% or more) but smooths the pulses into a steady pull (ripple under 20%).
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ walkers matched to their leg

const RANGES = Array.from({ length: 23 }, (_, i) => ((20 + i) * Math.PI) / 180);
const NORMAL_DEG = 30;

export function MatchFigure() {
  const theme = useTheme();
  const walkers = useMemo(() => WALKER_IDS.map((k) => WALKERS[k].params()), []);
  const job = useJob('body.ranges', useMemo(() => ({ walkers, ranges: RANGES }), [walkers]));
  const deg = useMemo(() => RANGES.map((r) => (r * 180) / Math.PI), []);
  const series = useMemo(() => {
    if (!job.value) return [];
    const i0 = deg.findIndex((d) => Math.abs(d - NORMAL_DEG) < 1e-9);
    return job.value.map((c, i) => ({ label: WALKERS[WALKER_IDS[i]].short, values: c.map((v) => v / c[i0]), color: theme.series[i], dash: WALKERS[WALKER_IDS[i]].sensor ? undefined : [5, 3] }));
  }, [job.value, deg, theme]);
  return (
    <Figure caption={<span>
      Each of the site’s evolved walkers in legs whose swing range differs from the ±{NORMAL_DEG}° they evolved with (marked),
      as a share of its speed in its own leg. Walkers without a sensor are dashed. A degree or two wider helps two of them a
      little; much wider or narrower slows every one.
    </span>}>
      <h3 className="xp-panel-title">Speed against the leg’s swing range</h3>
      {job.value
        ? <LineChart x={deg} series={series} yRange={[0, 1.1]} xLabel="swing range (± degrees)" marker={NORMAL_DEG} height={220} />
        : <div className="xp-pending" style={{ height: 220 }}>Running every walker in every leg…</div>}
    </Figure>
  );
}

// ------------------------------------------------------------------ an equilibrium point at a joint

export function JointFigure() {
  const theme = useTheme();
  const [flex, setFlex] = useState(0.5);
  const [ext, setExt] = useState(0.5);
  const run = useMemo(() => joint(flex, ext), [flex, ext]);
  const eqLine = useMemo(() => Array.from(run.t, () => run.eq), [run]);
  const { angle: eq, stiffness } = equilibrium(flex, ext);
  const peak = useMemo(() => { let best = run.eq; for (const a of run.angle) if (Math.abs(a - run.eq) > Math.abs(best - run.eq)) best = a; return best; }, [run]);
  // The limb hangs from a joint; 0 degrees points straight out, positive angles upward
  const cx = 150, cy = 110, L = 110;
  const tip = (deg: number) => [cx + L * Math.cos((deg * Math.PI) / 180), cy - L * Math.sin((deg * Math.PI) / 180)];
  const [ex, ey] = tip(eq), [px, py] = tip(peak), [fx, fy] = tip(FLEXOR_END), [xx, xy] = tip(EXTENSOR_END);
  const atThirty = Math.abs(eq - 30) <= 2;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Two muscles pull a limb toward opposite ends of its range, each like a spring whose stiffness grows with its
          activation: flexor <Scrub value={flex} min={0} max={3} step={0.05} digits={2} label="flexor activation" onChange={setFlex} />,
          extensor <Scrub value={ext} min={0} max={3} step={0.05} digits={2} label="extensor activation" onChange={setExt} />.
          Half a second in, the limb is knocked by the same push every time; the commands never change.
        </span>
        <span className="xp-readout" aria-live="polite">
          {stiffness > 0
            ? <>The pulls balance at <b>{eq.toFixed(0)}°</b>. The push moves the limb {run.maxDeflection.toFixed(1)}°, and it returns by itself.</>
            : 'With both muscles off, nothing holds the limb.'}
        </span>
      </div>}>
        <div className="xl-bridge xb-two">
          <div>
            <h3 className="xp-panel-title">The limb</h3>
            <svg viewBox="0 0 300 220" className="xo-limb" role="img" aria-label="A limb held at its equilibrium angle by two muscles">
              <path d={`M${cx} ${cy}L${fx} ${fy}`} stroke="var(--series-1)" strokeWidth="1.5" strokeDasharray="4 4" />
              <path d={`M${cx} ${cy}L${xx} ${xy}`} stroke="var(--series-2)" strokeWidth="1.5" strokeDasharray="4 4" />
              <text x={fx + 6} y={fy + 4} className="xl-tick">flexor’s end</text>
              <text x={xx + 6} y={xy + 4} className="xl-tick">extensor’s end</text>
              {stiffness > 0 && <line x1={cx} y1={cy} x2={px} y2={py} stroke="var(--text-muted)" strokeWidth="6" strokeLinecap="round" opacity="0.35" />}
              <line x1={cx} y1={cy} x2={ex} y2={ey} stroke="var(--text-primary)" strokeWidth="7" strokeLinecap="round" />
              <circle cx={cx} cy={cy} r="9" fill="var(--surface-1)" stroke="var(--text-primary)" strokeWidth="2.5" />
            </svg>
            <p className="xp-panel-caption">The solid limb rests where the pulls balance; the faint one shows how far the push carried it.</p>
          </div>
          <div>
            <h3 className="xp-panel-title">Angle after the push</h3>
            <LineChart x={run.t} series={[
              { label: 'angle (degrees)', values: run.angle, color: theme.accent },
              { label: 'balance point', values: eqLine, color: theme.muted, dash: [4, 4], width: 1 },
            ]} xLabel="time (s)" height={200} />
          </div>
        </div>
      </Figure>
      <Goal done={atThirty} hint="The balance point is the activations’ weighted average of the two ends: three times as much extensor as flexor gives 30°.">
        Hold the limb at 30° (within 2°).
      </Goal>
      <Goal done={atThirty && run.maxDeflection < 8} hint="Raise both activations in the same ratio: the balance point stays put and the joint grows stiffer.">
        Keep it at 30°, and make the push move it less than 8°.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ feedback: the walkers with their sensor cut

export function CutFigure() {
  const [id, setId] = useState<WalkerId>('reflex3');
  const [cut, setCut] = useState(false);
  const [cutRpg, setCutRpg] = useState(false);
  const pick = (k: WalkerId) => { setId(k); if (cut && WALKERS[k].kind === 'RPG') setCutRpg(true); };
  const toggle = (c: boolean) => { setCut(c); if (c && WALKERS[id].kind === 'RPG') setCutRpg(true); };
  return (
    <>
      <KindsFigure id={id} setId={pick} cut={cut} setCut={toggle} />
      <Goal done={cutRpg} hint="Pick one of the RPGs (reflexive pattern generators) and tick “cut the leg-angle sensor”.">
        Cut the sensor of a walker whose rhythm needs it.
      </Goal>
    </>
  );
}
