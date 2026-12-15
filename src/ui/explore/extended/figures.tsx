// Figures of the extended homeostatic adaptation explorable (Iizuka & Di Paolo 2008).

import { useEffect, useRef, useState } from 'react';
import { CONDITIONS, ExtSim, N, type Condition } from '../../../sim/agents/extended/model';
import { NEAR_TEST, RUN } from '../../../sim/agents/extended/experiments';
import { useCanvas } from '../../hooks/useCanvas';
import { neuronColor, useTheme } from '../../theme';
import { useLiveMachine, type Machine } from '../ashby/useLiveMachine';
import { Figure, Scrub } from '../widgets';
import { drawArena, drawDistance, drawHomeo, fmtInt, type LifeMark } from '../homeostatic/homeoDraw';
import { drawExtRobot, drawNeurons, drawRest, drawSine, drawStrengths } from './extDraw';
import { presetRobot } from './extData';

const TRAIL = 500;
const REC = 5;
const MAX_REC = 16000;

class ExtMachine implements Machine {
  t = 0;
  readonly sim: ExtSim;
  readonly rt: number[] = [];
  readonly rd: number[] = [];
  readonly rh: number[] = [];
  readonly rs: number[][] = Array.from({ length: N * N }, () => []);
  private every = REC;
  readonly marks: LifeMark[] = [];
  pendingSwap = false;
  /** Sources approached (within 30 at their end) in a row, the most such since the last swap, and sources so far. */
  run = 0;
  bestSinceSwap = 0;
  lastSwap = -1;
  swaps = 0;
  readonly trailX = new Float64Array(TRAIL);
  readonly trailY = new Float64Array(TRAIL);
  trailHead = 0;
  trailLen = 0;
  constructor(condition: Condition, seed: number) {
    this.sim = new ExtSim(presetRobot(condition), condition, seed);
  }
  step(dt: number) {
    const sim = this.sim, n = Math.max(1, Math.round(dt / sim.cfg.dt));
    for (let k = 0; k < n; k++) {
      if (sim.sourceDone()) {
        if (sim.sourceIndex >= 0) {
          this.run = sim.distance() < NEAR_TEST ? this.run + 1 : 0;
          if (this.run > this.bestSinceSwap) this.bestSinceSwap = this.run;
        }
        sim.nextSource();
        if (this.pendingSwap) {
          sim.swapped = !sim.swapped; this.pendingSwap = false; this.swaps++;
          this.lastSwap = sim.time; this.bestSinceSwap = 0; this.run = 0;
          this.marks.push({ t: sim.time, label: sim.swapped ? 'sensors swapped' : 'swapped back', strong: true });
        }
      }
      sim.step();
      if (sim.steps % 10 === 0) {
        this.trailX[this.trailHead] = sim.x; this.trailY[this.trailHead] = sim.yPos;
        this.trailHead = (this.trailHead + 1) % TRAIL; this.trailLen = Math.min(TRAIL, this.trailLen + 1);
      }
      if (sim.steps % Math.round(this.every / sim.cfg.dt) === 0) this.record();
    }
    this.t = sim.time;
  }
  private record() {
    const sim = this.sim;
    this.rt.push(sim.time); this.rd.push(sim.distance()); this.rh.push(sim.homeostatic / N);
    for (let q = 0; q < N * N; q++) this.rs[q].push(sim.spec.beta * sim.s[q]);
    if (this.rt.length > MAX_REC) {
      // Keep every other sample and record half as often
      const half = <T,>(a: T[]) => { for (let i = 0; i < a.length / 2; i++) a[i] = a[2 * i]; a.length = Math.floor(a.length / 2); };
      half(this.rt); half(this.rd); half(this.rh); for (const a of this.rs) half(a);
      this.every *= 2;
    }
  }
}

export type LifeEvent = 'adapted' | 'swapped' | 'recovered' | 'back' | 'basic';

const SPEEDS = [200, 2000, 20000];
const CONDITION_CHOICES: { id: Condition; label: string }[] = [
  { id: 'extended', label: 'extended' },
  { id: 'basic', label: 'basic' },
  { id: 'basicDark', label: 'basic, with dark trials' },
];

/**
 * One robot, live: the arena, its eight neurons against gamma, and over the whole run the distance to each source,
 * the fraction of neurons in their homeostatic region, and the connection strengths that changed most.
 */
export function LifeFigure({ condition: c0 = 'extended', seed: seed0 = 1, allowConditions = false, span = 30000, onSeen }: {
  condition?: Condition; seed?: number; allowConditions?: boolean; span?: number; onSeen?: (e: LifeEvent) => void;
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [condition, setCondition] = useState<Condition>(c0);
  const [seed, setSeed] = useState(seed0);
  const [speed, setSpeed] = useState(2000);
  const live = useLiveMachine({
    make: () => new ExtMachine(c0, seed0), box, speed, dt: speed >= 2000 ? 1 : 0.1, window: 1,
    view: (m) => {
      const s = m.sim, trail: number[] = [];
      const start = (m.trailHead - m.trailLen + TRAIL) % TRAIL;
      for (let i = 0; i < m.trailLen; i += 2) { const k = (start + i) % TRAIL; trail.push(m.trailX[k], m.trailY[k]); }
      return {
        m, n: m.rt.length, time: s.time, light: s.sourceIndex, x: s.x, y: s.yPos, heading: s.heading, sx: s.sx, sy: s.sy, swapped: s.swapped,
        z: Array.from(s.z), homeo: s.homeostatic, plastic: s.plastic, dist: s.distance(), run: m.run, best: m.bestSinceSwap, swaps: m.swaps,
        pending: m.pendingSwap, trail, gamma: s.robot.gamma, beta: s.spec.beta, condition: m.sim.spec,
      };
    },
    channels: () => [],
  });
  const v = live.view, m = v.m;
  useEffect(() => {
    if (!onSeen) return;
    const isExt = v.condition === CONDITIONS.extended;
    if (!isExt && v.time > 5000) onSeen('basic');
    if (!isExt) return;
    if (v.swaps === 0 && v.best >= RUN) onSeen('adapted');
    if (v.swaps >= 1) onSeen('swapped');
    if (v.swaps === 1 && v.best >= RUN) onSeen('recovered');
    if (v.swaps >= 2 && v.swaps % 2 === 0 && v.best >= RUN) onSeen('back');
  }, [v.best, v.swaps, v.time, v.condition, onSeen]);

  const restart = (c: Condition, s: number) => { live.reset(new ExtMachine(c, s)); live.setPlaying(true); };

  const { boxRef: aBox, canvasRef: aCanvas } = useCanvas((w) => Math.min(w, 300), (ctx, w, h) => {
    drawArena(ctx, theme, w, h, {
      x: v.x, y: v.y, heading: v.heading, sensorOffset: 0, sx: v.sx, sy: v.sy, intensity: 1000, swapped: v.swapped, trail: v.trail, nearRadius: NEAR_TEST,
      body: (c, rx, ry, rr) => drawExtRobot(c, theme, rx, ry, rr, v.heading, v.swapped),
    });
  }, [v, theme]);
  const { boxRef: nBox, canvasRef: nCanvas } = useCanvas(170, (ctx, w, h) => drawNeurons(ctx, theme, w, h, v.z, v.gamma), [v.z, v.gamma, theme]);
  const { boxRef: dBox, canvasRef: dCanvas } = useCanvas(160, (ctx, w, h) => {
    drawDistance(ctx, theme, w, h, { t: m.rt, maxDist: m.rd, n: v.n, span, marks: m.marks, nearRadius: NEAR_TEST });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, v.swaps, m, span, theme]);
  const { boxRef: hBox, canvasRef: hCanvas } = useCanvas(110, (ctx, w, h) => {
    drawHomeo(ctx, theme, w, h, { t: m.rt, homeo: m.rh, n: v.n, span, marks: m.marks });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, v.swaps, m, span, theme]);
  const shown = useRef<{ from: number; to: number }[]>([]);
  const { boxRef: sBox, canvasRef: sCanvas } = useCanvas(150, (ctx, w, h) => {
    shown.current = drawStrengths(ctx, theme, w, h, { t: m.rt, strengths: m.rs, n: v.n, span, beta: v.beta, marks: m.marks });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, v.swaps, m, span, v.beta, theme]);

  const status = <>
    t = <span className="num">{fmtInt(v.time)}</span>, source {fmtInt(v.light + 1)}, distance <span className="num">{Math.round(v.dist)}</span>.{' '}
    <span className="num">{v.homeo}</span> of 8 neurons above γ{v.plastic ? <>: <b>weights changing</b></> : ': weights fixed'}.{' '}
    Sources approached in a row: <span className="num">{v.run}</span>.{' '}
    {v.pending ? 'The sensors swap with the next source. ' : v.swapped ? 'The sensors are swapped.' : null}
  </>;
  return (
    <Figure wide caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        {allowConditions && (
          <span role="group" aria-label="Robot" style={{ display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
            Robot evolved as: {CONDITION_CHOICES.map((ch) => <button key={ch.id} className="btn small" aria-pressed={condition === ch.id} onClick={() => { setCondition(ch.id); restart(ch.id, seed); }}>{ch.label}</button>)}
          </span>
        )}
        <span>Initial weights <Scrub value={seed} onChange={(s) => { setSeed(s); restart(condition, s); }} min={1} max={100} step={1} label="initial weights" /></span>
        <button className="btn small" onClick={() => { live.act((mm) => { mm.pendingSwap = true; }); live.setPlaying(true); }} disabled={v.pending}>
          {v.swapped ? 'Swap the sensors back' : 'Swap the diagonal sensors'}
        </button>
        <span role="group" aria-label="Speed" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          Speed: {SPEEDS.map((s) => <button key={s} className="btn small" aria-pressed={speed === s} onClick={() => { setSpeed(s); live.setPlaying(true); }}>{fmtInt(s)}/s</button>)}
        </span>
        <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={() => restart(condition, seed)}>Start again</button>
      </span>
      <span style={{ display: 'block', marginTop: 6 }} aria-live="polite">{status}</span>
    </>}>
      <div ref={box} className="xp-fig-grid side-wide">
        <div>
          <h3 className="xp-panel-title">The arena</h3>
          <div ref={aBox} className="canvas-box"><canvas ref={aCanvas} role="img" aria-label={`The robot ${Math.round(v.dist)} units from the light${v.swapped ? ', with its sensors swapped' : ''}`} /></div>
          <p className="xp-panel-caption"><span>
            A new light appears 60 away every 1,000 time units (dashed circle: 30). Each sensor is colored by the neuron its light goes to.
          </span></p>
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>The eight neurons</h3>
          <div ref={nBox} className="canvas-box"><canvas ref={nCanvas} role="img" aria-label={`Firing rates of the eight neurons; ${v.homeo} of 8 above gamma`} /></div>
          <p className="xp-panel-caption"><span>
            Firing rates, on a log scale. Below the dashed line (γ, evolved) a neuron is outside its homeostatic region and its incoming weights change.
            Neurons 1 to 4 receive the sensors; 5 and 6 drive the left wheel, 7 and 8 the right.
          </span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Distance to the light</h3>
          <div ref={dBox} className="canvas-box"><canvas ref={dCanvas} role="img" aria-label="Distance to each light over the run" /></div>
          <p className="xp-panel-caption"><span>Each tooth is one light: it appears 60 away, and a robot that finds it stays below the dashed line (30).</span></p>
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>Neurons in their homeostatic region</h3>
          <div ref={hBox} className="canvas-box"><canvas ref={hCanvas} role="img" aria-label="Fraction of neurons above gamma over the run" /></div>
          <p className="xp-panel-caption"><span>The fraction of the eight above γ: at 1, nothing changes.</span></p>
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>Connection strengths</h3>
          <div ref={sBox} className="canvas-box"><canvas ref={sCanvas} role="img" aria-label="The connection strengths that changed most over the run" /></div>
          <p className="xp-panel-caption"><span>
            The three strengths β sin(w) that have changed most so far{shown.current.length ? <>:{' '}
              {shown.current.map((c, i) => <span key={i}>{i ? ', ' : ''}<b style={{ color: neuronColor(theme, c.from + 1) }}>{c.from + 1}</b> to {c.to + 1}</span>)}</> : null}, colored by the neuron they come from.
          </span></p>
        </div>
      </div>
    </Figure>
  );
}

/** A lone neuron's firing rate against a steady sensory input, with its resting potential alpha and the threshold gamma. */
export function RestFigure({ onSeen }: { onSeen?: (quiet: boolean) => void }) {
  const theme = useTheme();
  const [alpha, setAlpha] = useState(0);
  const [gamma, setGamma] = useState(0.1);
  const quiet = 1 / (1 + Math.exp(-alpha)) <= gamma;
  useEffect(() => { onSeen?.(quiet); }, [quiet, onSeen]);
  const { boxRef, canvasRef } = useCanvas(230, (ctx, w, h) => drawRest(ctx, theme, w, h, alpha, gamma), [alpha, gamma, theme]);
  return (
    <Figure caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        <span>Resting potential α = <Scrub value={alpha} onChange={setAlpha} min={-6} max={2} step={0.5} digits={1} label="alpha" /></span>
        <span>γ = <Scrub value={gamma} onChange={setGamma} min={0} max={0.5} step={0.01} digits={2} label="gamma" /></span>
      </span>
      <span style={{ display: 'block', marginTop: 6 }} aria-live="polite">
        With no light the neuron fires at <span className="num">{(1 / (1 + Math.exp(-alpha))).toFixed(3)}</span>:{' '}
        {quiet ? <b>below γ, so its incoming weights keep changing in the dark.</b> : <>above γ, so in the dark it is content and nothing changes.</>}
      </span>
    </>}>
      <h3 className="xp-panel-title">A neuron at rest</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Firing rate against input for resting potential ${alpha}`} /></div>
      <p className="xp-panel-caption"><span>
        z = σ(α + I) for one neuron with no connections. Solid: α as chosen; dashed: α = 0. The dot is the rate in the dark.
      </span></p>
    </Figure>
  );
}

/** A weight pushed one way: a clipped strength sticks at its bound, beta sin(w) comes round again. */
export function SineFigure() {
  const theme = useTheme();
  const [rate, setRate] = useState(0.15);
  const { boxRef, canvasRef } = useCanvas(200, (ctx, w, h) => drawSine(ctx, theme, w, h, 1, rate), [rate, theme]);
  return (
    <Figure caption={<span className="xp-controls" style={{ marginTop: 0 }}>
      <span>Rate of change <Scrub value={rate} onChange={setRate} min={0.02} max={0.5} step={0.01} digits={2} label="rate of change" /></span>
    </span>}>
      <h3 className="xp-panel-title">A weight that keeps changing</h3>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="A clipped weight and a sinusoidal strength under steady change" /></div>
      <p className="xp-panel-caption"><span>
        The same steady push on a weight. Dashed: a strength clipped to its range, which reaches the bound and stays. Solid: β sin(w) (β = 1), which passes through every strength again and again.
      </span></p>
    </Figure>
  );
}

