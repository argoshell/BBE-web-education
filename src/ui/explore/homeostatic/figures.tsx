// Figures of the homeostatic-adaptation explorable (Di Paolo 2000).

import { useEffect, useMemo, useRef, useState } from 'react';
import { GAIN_DISRUPTIONS, type Disruption } from '../../../sim/agents/phototaxis/experiments';
import { PhotoLife, synapseNet, synWeight } from '../../../sim/agents/phototaxis/life';
import { presetRobot, presetWorld } from '../../../sim/agents/phototaxis';
import { GAIN_AT, gainSeed, measured, PAPER_FIG5, SWAP_AT, trialKind, trialSeed, type Reading } from './homeoData';
import type { PlasticNetwork, Rule } from '../../../sim/agents/phototaxis/network';
import { useCanvas } from '../../hooks/useCanvas';
import { linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { useLiveMachine, type Machine } from '../ashby/useLiveMachine';
import { Figure, Scrub } from '../widgets';
import { drawArena, drawDistance, drawFacilitation, drawHomeo, drawSynapseTime, drawWeights, fmtInt, fmtTime, type LifeMark } from './homeoDraw';

const f2 = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2));
const signed = (v: number) => (v > 0.005 ? `+${v.toFixed(2)}` : f2(v));

// ------------------------------------------------------------------ one plastic synapse

class SynMachine implements Machine {
  t = 0;
  readonly net: PlasticNetwork;
  /** Weight when the neuron last went out of bounds, and whether it has since come back by plastic change. */
  wOut: number | null = null;
  cameBack = false;
  ranAway = false;
  constructor(input: number, rule: Rule, eta: number) { this.net = synapseNet(input, rule, eta, 0); this.track(); }
  get x() { return this.net.y[1] + this.net.biases[1]; }
  private track() {
    const x = this.x, w = synWeight(this.net);
    if (Math.abs(x) > 2.2) { if (this.wOut === null) this.wOut = w; }
    else if (this.wOut !== null && Math.abs(x) <= 2.05) { if (Math.abs(w - this.wOut) > 0.5) this.cameBack = true; this.wOut = null; }
    if (Math.abs(w) > 7.5 && Math.abs(x) > 2.2) this.ranAway = true;
  }
  step(dt: number) { this.net.step(dt); this.t += dt; this.track(); }
}

export type SynEvent = 'back' | 'away' | 'stuck';

const RULES: { rule: Rule; name: string }[] = [{ rule: 0, name: 'R0' }, { rule: 1, name: 'R1' }, { rule: 2, name: 'R2' }, { rule: 3, name: 'R3' }];

/** The rate of change of the plastic weight for the current state (the rule's formula, evaluated). */
function synRate(net: PlasticNetwork): number {
  const w = net.w[1], zPre = net.z[0], zPost = net.z[1], p = net.p[1], eta = net.etas[1], rule = net.rules[1];
  const delta = Math.max(0, 1 - Math.abs(w) / 8), z0 = (w + 8) / 16;
  const term = rule === 0 ? zPre * zPost : rule === 1 ? (zPre - z0) * zPost : rule === 2 ? zPre * (zPost - z0) : 0;
  return delta * eta * p * term;
}

export function SynapseFigure({ onSeen }: { onSeen?: (k: SynEvent) => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [input, setInput] = useState(4);
  const [rule, setRule] = useState<Rule>(0);
  const [eta, setEta] = useState(0);
  const live = useLiveMachine({
    make: () => new SynMachine(4, 0, 0), box, speed: 6, dt: 0.05, window: 60,
    view: (m) => ({ x: m.x, w: synWeight(m.net), p: m.net.p[1], rate: synRate(m.net), back: m.cameBack, away: m.ranAway }),
    channels: (m) => [m.x, synWeight(m.net)],
  });
  const v = live.view, c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);
  useEffect(() => {
    if (v.back) onSeen?.('back');
    if (v.away) onSeen?.('away');
    // Out of bounds with the weight practically at rest short of the limit (R0 with a positive rate creeps on toward it)
    if (Math.abs(v.x) > 2.2 && Math.abs(v.rate) < 0.01 && Math.abs(v.w) < 7.5 && rule !== 3 && eta !== 0) onSeen?.('stuck');
  }, [v.back, v.away, v.x, v.rate, v.w, rule, eta, onSeen]);
  const set = (fn: (m: SynMachine) => void) => { live.act(fn); live.setPlaying(true); };
  const changeInput = (I: number) => { setInput(I); set((m) => { m.net.input[1] = I; }); };
  const changeEta = (e: number) => { setEta(e); set((m) => { m.net.etas[1] = e; }); };
  const changeRule = (r: Rule) => { setRule(r); set((m) => { m.net.rules[1] = r; }); };
  const { boxRef: fBox, canvasRef: fCanvas } = useCanvas(250, (ctx, w, h) => drawFacilitation(ctx, theme, w, h, v.x, c2), [v.x, theme, c2]);
  const { boxRef: tBox, canvasRef: tCanvas } = useCanvas(250, (ctx, w, h) => {
    const hs = live.hist, t1 = Math.max(live.window, live.time);
    drawSynapseTime(ctx, theme, w, h, [t1 - live.window, t1], hs.t, hs.s[0], hs.s[1], [c1, c2]);
  }, [live.time, live.hist, theme, c1, c2]);
  const where = v.p > 0 ? 'above its bounds' : v.p < 0 ? 'below its bounds' : 'in bounds';
  return (
    <Figure wide caption={<>
      <span>Input to neuron 2: <Scrub value={input} onChange={changeInput} min={-10} max={10} step={0.5} label="input I to neuron 2" color={c2} />.{' '}
        Rule:{' '}<span role="group" aria-label="Plastic rule" style={{ display: 'inline-flex', gap: 4, verticalAlign: 'middle' }}>
          {RULES.map((r) => <button key={r.rule} className="btn small" aria-pressed={rule === r.rule} onClick={() => changeRule(r.rule)}>{r.name}</button>)}
        </span>{' '}
        Rate η: <Scrub value={eta} onChange={changeEta} min={-0.9} max={0.9} step={0.1} label="rate of change η" />.{' '}
        <button className="btn small" onClick={() => set((m) => { m.net.w[1] = 0; })}>Weight back to 0</button>{' '}
        <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      </span>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Neuron 2 is <b>{where}</b> (y + b = <span className="num">{f2(v.x)}</span>, p = <span className="num">{signed(v.p)}</span>); the weight from neuron 1 is <b className="num">{f2(v.w)}</b>,
        changing at <span className="num">{signed(v.rate)}</span> per time unit.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">Firing rate and facilitation</h3>
          <div ref={fBox} className="canvas-box"><canvas ref={fCanvas} role="img" aria-label={`Firing rate and plastic facilitation against cell potential; neuron 2 is at ${f2(v.x)}, facilitation ${signed(v.p)}`} /></div>
          <p className="xp-panel-caption"><span>The paper’s Figure 2, redrawn. Outside the shaded bounds a neuron facilitates change in the weights of its incoming connections, positively when it fires too much and negatively when it fires too little. The dot is neuron 2.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Neuron 2 and its weight over time</h3>
          <div ref={tBox} className="canvas-box"><canvas ref={tCanvas} role="img" aria-label={`Neuron 2’s cell potential and the plastic weight over the last ${live.window} time units`} /></div>
          <p className="xp-panel-caption"><span>Shading marks where neuron 2 is out of bounds. Neuron 1 fires steadily at the edge of its own bounds (bias 2), so its weights never change.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ a robot's life

export interface RobotChoice { preset: string; label: string; short: string }

/** The paper's protocols: swap the sensors at the first new source after t = 1000, or change a gain after t = 2000. */
export type Experiment = 'swap' | 'gain';

class LifeMachine implements Machine {
  t = 0;
  readonly life: PhotoLife;
  constructor(preset: string, trial: number, experiment: Experiment | undefined, gain: Disruption) {
    const seed = experiment === 'gain' ? gainSeed(trial) : trialSeed(trial);
    const auto = experiment === 'swap' ? { at: SWAP_AT, disruption: { swap: true } } : experiment === 'gain' ? { at: GAIN_AT, disruption: gain } : undefined;
    this.life = new PhotoLife(presetRobot(preset), presetWorld(preset), seed, auto);
  }
  step() { this.life.step(); this.t = this.life.time; }
}

interface Option { id: string; label: string; mark: string; d: Disruption }
const pct = (f: number) => `${f > 1 ? '+' : '−'}${Math.round(Math.abs(f - 1) * 100)}%`;
const OPTIONS: Option[] = [
  { id: 'swap', label: 'swap the eyes', mark: 'eyes swapped', d: { swap: true } },
  { id: 'swapFrozen', label: 'swap the eyes and freeze every weight', mark: 'swapped, frozen', d: { swap: true, plastic: false } },
  { id: 'unswap', label: 'swap the eyes back', mark: 'swapped back', d: { swap: false } },
  { id: 'freeze', label: 'freeze every weight', mark: 'frozen', d: { plastic: false } },
  { id: 'thaw', label: 'make the weights plastic again', mark: 'plastic again', d: { plastic: true } },
  ...GAIN_DISRUPTIONS.map((g, k): Option => {
    const [what, side] = g.name.startsWith('right') ? ['right', 1] : ['left', 0];
    const motor = !!g.disruption.motorFactor, fac = (g.disruption.motorFactor ?? g.disruption.sensorFactor!)[side];
    return { id: `gain${k}`, label: `${what} ${motor ? 'motor' : 'sensor'} gain ${pct(fac)}`, mark: `${what} ${motor ? 'motor' : 'sensor'} ${pct(fac)}`, d: g.disruption };
  }),
  { id: 'restore', label: 'restore every gain', mark: 'gains restored', d: { motorFactor: [1, 1], sensorFactor: [1, 1] } },
];
const markOf = (d: Disruption) => OPTIONS.find((o) => JSON.stringify(o.d) === JSON.stringify(d))?.mark ?? 'changed';

export type LifeEvent = 'swapped' | 'lost' | 'recovered' | 'recovered-gain' | 'frozen-lost' | 'fast' | 'decayed';

const SPEEDS = [20, 500, 5000];
/** Two significant figures, for showing a changing pace. */
const roundPace = (s: number) => { const e = Math.pow(10, Math.floor(Math.log10(s)) - 1); return Math.round(s / e) * e; };

/**
 * A robot living through a series of light sources, live: the arena around the current source and, optionally, the
 * whole life's distance to the sources, the weights into the motor neurons and the share of neurons in bounds.
 * Disruptions apply at the next change of source, as in the paper.
 */
export function LifeFigure({ robots, trial: trial0 = 1, experiment, panels = [], tools = {}, speed: speed0 = 20, pace, span = 40000, onSeen }: {
  robots: RobotChoice[];
  trial?: number;
  /** Run one of the paper's experiments: in 'gain', the chosen change is made after t = 2000 and choosing restarts. */
  experiment?: Experiment;
  panels?: ('distance' | 'weights' | 'homeo')[];
  tools?: { trial?: boolean; options?: string[]; speed?: boolean };
  speed?: number;
  /** An automatic speed against the robot's time, the default when given (the Auto button). */
  pace?: (t: number) => number;
  span?: number;
  onSeen?: (k: LifeEvent) => void;
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState(0);
  const [trial, setTrial] = useState(trial0);
  const [speed, setSpeed] = useState<number | 'auto'>(pace ? 'auto' : speed0);
  const options = useMemo(() => OPTIONS.filter((o) => (tools.options ?? ['swap']).includes(o.id)), [tools.options]);
  const [option, setOption] = useState(options[0]?.id ?? 'swap');
  const preset = robots[pick].preset;
  const live = useLiveMachine({
    make: () => new LifeMachine(preset, trial0, experiment, OPTIONS.find((o) => o.id === option)!.d), box, dt: 0.2, window: 1,
    speed: speed === 'auto' && pace ? (m: LifeMachine) => pace(m.t) : speed === 'auto' ? speed0 : speed,
    view: (m) => {
      const l = m.life, s = l.sim, trail: number[] = [];
      const n = l.trailLen, start = (l.trailHead - n + 2 * l.trailX.length) % l.trailX.length;
      for (let i = 0; i < n; i += 2) { const k = (start + i) % l.trailX.length; trail.push(l.trailX[k], l.trailY[k]); }
      return {
        life: l, n: l.t.length, time: l.time, source: s.sourceIndex, x: s.x, y: s.y, heading: s.heading, sensorOffset: s.sensorOffset,
        sx: s.sx, sy: s.sy, intensity: s.intensity, dist: s.distance(), swapped: s.swapped, plastic: s.net.plastic,
        applied: l.applied.length, pending: l.pending, recovery: l.recovery, held: l.heldOfLast(10), sources: l.sources.length,
        auto: l.auto && !l.auto.done, trail, nearRadius: s.world.nearRadius,
      };
    },
    channels: () => [],
  });
  const v = live.view, life = v.life;
  // What the reader has seen
  useEffect(() => {
    const last = life.latest;
    if (!last) { if (v.sources > 60 && life.heldOfLast(10).held === 0) onSeen?.('decayed'); return; }
    if (last.disruption.swap) onSeen?.('swapped');
    const since = v.sources - last.source;
    if (v.swapped && since >= 5 && life.heldOfLast(5).held === 0) onSeen?.(v.plastic ? 'lost' : 'frozen-lost');
    // A recovery counts only if phototaxis was lost first
    if (v.recovery && v.recovery.source > last.source) onSeen?.(v.swapped ? 'recovered' : 'recovered-gain');
  }, [v.applied, v.sources, v.recovery, v.swapped, v.plastic, life, onSeen]);
  useEffect(() => { if (speed !== 'auto' && speed >= 5000 && live.playing) onSeen?.('fast'); }, [speed, live.playing, onSeen]);

  const restart = (p: number, k: number, o = option) => { live.reset(new LifeMachine(robots[p].preset, k, experiment, OPTIONS.find((x) => x.id === o)!.d)); live.setPlaying(true); };
  const chooseOption = (o: string) => { setOption(o); if (experiment === 'gain') restart(pick, trial, o); };
  const choose = (p: number) => { setPick(p); restart(p, trial); };
  const changeTrial = (k: number) => { setTrial(k); restart(pick, k); };
  const apply = () => {
    const o = options.find((x) => x.id === option) ?? options[0];
    live.act((m) => { m.life.pending = o.d; }); live.setPlaying(true);
  };
  const marks: LifeMark[] = useMemo(() => {
    const ms: LifeMark[] = life.applied.map((a) => ({ t: a.time, label: markOf(a.disruption) }));
    if (v.recovery && v.recovery.source > (life.latest?.source ?? 0)) ms.push({ t: v.recovery.time, label: 'recovered', strong: true });
    return ms;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.applied, v.recovery, life]);

  const { boxRef: aBox, canvasRef: aCanvas } = useCanvas((w) => Math.min(w, 330), (ctx, w, h) => {
    drawArena(ctx, theme, w, h, { x: v.x, y: v.y, heading: v.heading, sensorOffset: v.sensorOffset, sx: v.sx, sy: v.sy, intensity: v.intensity, swapped: v.swapped, trail: v.trail, nearRadius: v.nearRadius });
  }, [v, theme]);
  const has = (p: 'distance' | 'weights' | 'homeo') => panels.includes(p);
  const { boxRef: dBox, canvasRef: dCanvas } = useCanvas(has('distance') ? 210 : 0, (ctx, w, h) => {
    if (has('distance')) drawDistance(ctx, theme, w, h, { t: life.t, maxDist: life.maxDist, n: v.n, span, marks, nearRadius: v.nearRadius });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, life, marks, span, theme]);
  const shownW = useRef<{ from: number; into: 0 | 1 }[]>([]);
  const { boxRef: wBox, canvasRef: wCanvas } = useCanvas(has('weights') ? 250 : 0, (ctx, w, h) => {
    if (has('weights')) shownW.current = drawWeights(ctx, theme, w, h, { t: life.t, motorW: life.motorW, n: v.n, span, marks });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, life, marks, span, theme]);
  const { boxRef: hBox, canvasRef: hCanvas } = useCanvas(has('homeo') ? 150 : 0, (ctx, w, h) => {
    if (has('homeo')) drawHomeo(ctx, theme, w, h, { t: life.t, homeo: life.homeo, n: v.n, span, marks });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, life, marks, span, theme]);

  const last = life.latest;
  const status = <>
    t = <span className="num">{fmtInt(v.time)}</span>, source {v.source + 1}; held {v.held.held} of the last {v.held.of}.{' '}
    {speed === 'auto' && pace ? <>Running at {fmtInt(roundPace(pace(v.time)))} time units a second.{' '}</> : null}
    {v.pending ? <>At the next source: {markOf(v.pending)}. </> : null}
    {v.auto ? <>At the first new source after t = {fmtInt(experiment === 'gain' ? GAIN_AT : SWAP_AT)}: {markOf(life.auto!.disruption)}. </> : null}
    {last ? <>Last change: <b>{markOf(last.disruption)}</b> at t = <span className="num">{fmtInt(last.time)}</span> (source {last.source + 1}).{' '}
      {v.recovery && v.recovery.source === last.source ? <b>Phototaxis was never lost: the 10 sources after the change were all held.</b>
        : v.recovery ? <b>Phototaxis is back: 10 sources in a row held from source {v.recovery.source + 1}, {fmtInt(v.recovery.after)} time units after the change.</b>
        : <>Not recovered yet ({fmtInt(v.time - last.time)} time units since).</>}</> : null}
  </>;
  const sensorNames = <><b style={{ color: neuronColor(theme, 3) }}>neuron 3</b> and <b style={{ color: neuronColor(theme, 4) }}>neuron 4</b></>;
  return (
    <Figure wide caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        {robots.length > 1 && (
          <label>Robot:{' '}
            <select value={pick} onChange={(e) => choose(Number(e.target.value))}>{robots.map((r, k) => <option key={r.preset} value={k}>{r.label}</option>)}</select>
          </label>
        )}
        {tools.trial && <span>Trial <Scrub value={trial} onChange={changeTrial} min={1} max={10} step={1} label="trial" /></span>}
        {options.length > 1 ? (
          <span>
            <select aria-label="Change to make" value={option} onChange={(e) => chooseOption(e.target.value)}>{options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select>{' '}
            {experiment !== 'gain' && <button className="btn small" onClick={apply}>Apply at the next source</button>}
          </span>
        ) : options.length === 1 ? <button className="btn small" onClick={apply}>{options[0].id === 'swap' ? 'Swap the eyes at the next source' : options[0].label}</button> : null}
        {tools.speed && (
          <span role="group" aria-label="Speed" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
            Speed: {pace && <button className="btn small" aria-pressed={speed === 'auto'} onClick={() => { setSpeed('auto'); live.setPlaying(true); }}>Auto</button>}
            {SPEEDS.map((s) => <button key={s} className="btn small" aria-pressed={speed === s} onClick={() => { setSpeed(s); live.setPlaying(true); }}>{fmtInt(s)}/s</button>)}
          </span>
        )}
        <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={() => restart(pick, trial)}>Start again</button>
      </span>
      <span style={{ display: 'block', marginTop: 6 }} aria-live="polite">{status}</span>
    </>}>
      <div ref={box} className={panels.length ? 'xp-fig-grid side-wide' : ''}>
        <div>
          <h3 className="xp-panel-title">The arena</h3>
          <div ref={aBox} className="canvas-box"><canvas ref={aCanvas} role="img" aria-label={`The robot ${Math.round(v.dist)} units from the light source${v.swapped ? ', with its sensors swapped' : ''}`} /></div>
          <p className="xp-panel-caption"><span>
            The view follows the current source (the star; dashed circle: within 4 body radii). The robot’s sensors are colored by the neuron that receives their light, {sensorNames};
            its motors are <b style={{ color: neuronColor(theme, 1) }}>neuron 1</b> and <b style={{ color: neuronColor(theme, 2) }}>neuron 2</b>.{v.swapped ? ' The sensors are swapped.' : ''}
          </span></p>
        </div>
        {panels.length > 0 && (
          <div>
            {has('distance') && <>
              <h3 className="xp-panel-title">Distance to the source, the whole life</h3>
              <div ref={dBox} className="canvas-box"><canvas ref={dCanvas} role="img" aria-label={`Distance to the current source over ${fmtInt(v.time)} time units`} /></div>
              <p className="xp-panel-caption"><span>Each new source starts 50 to 100 away, so phototaxis shows as a spike and a fall back to the floor (the dotted line is 4 body radii). Dashed lines mark changes.</span></p>
            </>}
            {has('weights') && <>
              <h3 className="xp-panel-title">Weights into the motor neurons</h3>
              <div ref={wBox} className="canvas-box"><canvas ref={wCanvas} role="img" aria-label="Weights of the connections into the two motor neurons over the robot’s life" /></div>
              <p className="xp-panel-caption"><span>The three weights into each motor neuron that have changed most so far, each in the color of the neuron it comes from (as in the paper’s Figure 8).</span></p>
            </>}
            {has('homeo') && <>
              <h3 className="xp-panel-title">Neurons in bounds</h3>
              <div ref={hBox} className="canvas-box"><canvas ref={hCanvas} role="img" aria-label="Share of the eight neurons inside their bounds over the robot’s life" /></div>
              <p className="xp-panel-caption"><span>The share of the eight neurons not facilitating plastic change, averaged over every 10 time units.</span></p>
            </>}
          </div>
        )}
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ results across trials (static)

const T_MAX = 110000;

/**
 * Every measured inversion trial of each robot: when phototaxis came back, or that it was never broken, or that it
 * did not come back within 300 sources. With plasticity, and with every weight frozen.
 */
export function TrialsFigure({ robots, reading = 'strict' }: { robots: RobotChoice[]; reading?: Reading }) {
  const theme = useTheme();
  const rows = robots.flatMap((r) => [{ r, frozen: false }, { r, frozen: true }]);
  const rowH = 22, groupGap = 12, top = 26, bottom = 34;
  const height = top + bottom + rows.length * rowH + (robots.length - 1) * groupGap;
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const narrow = w < 520, Lw = narrow ? 92 : 190, keptW = 50, neverW = 54, x0 = Lw + keptW, x1 = w - neverW - 8;
    const x = linear(0, T_MAX, x0, x1);
    ctx.fillStyle = theme.surface2; ctx.fillRect(Lw, top - 6, w - Lw - 8, h - top - bottom + 12);
    // The span of the paper's examples (Figures 3 to 5: about 10,000 to 65,000)
    ctx.fillStyle = withAlpha(theme.accent, 0.12); ctx.fillRect(x(10000), top - 6, x(65000) - x(10000), h - top - bottom + 12);
    ctx.fillStyle = theme.accent; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText(narrow ? 'paper’s examples' : 'times in the paper’s examples', (x(10000) + x(65000)) / 2, top - 8);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textBaseline = 'top';
    ctx.fillText('kept', Lw + keptW / 2, h - bottom + 4); ctx.fillText('never', w - 8 - neverW / 2, h - bottom + 4);
    for (const t of niceTicks(0, T_MAX, narrow ? 3 : 6)) ctx.fillText(fmtTime(t), x(t), h - bottom + 4);
    ctx.textAlign = 'right'; ctx.fillText('time to recover after the swap', x1, h - bottom + 18);
    ctx.strokeStyle = theme.grid; ctx.beginPath(); ctx.moveTo(x0 - 0.5, top - 6); ctx.lineTo(x0 - 0.5, h - bottom + 6); ctx.moveTo(x1 + 0.5, top - 6); ctx.lineTo(x1 + 0.5, h - bottom + 6); ctx.stroke();
    let y = top;
    rows.forEach(({ r, frozen }, k) => {
      if (k > 0 && !frozen) y += groupGap;
      const cy = y + rowH / 2, m = measured(r.preset), trials = frozen ? m.frozenInversion : m.inversion;
      ctx.fillStyle = frozen ? theme.muted : theme.text; ctx.font = `${frozen ? '' : '600 '}12px system-ui, sans-serif`; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(frozen ? 'frozen' : narrow ? r.short : r.label, Lw - 8, cy);
      // Stack markers that share a bin
      const bins = new Map<number, number>();
      for (const o of trials) {
        const { kind, time } = trialKind(o, reading);
        const px = kind === 'never' ? w - 8 - neverW / 2 : kind === 'kept' ? Lw + keptW / 2 : x(Math.min(time, T_MAX));
        const key = Math.round(px / 6), c = bins.get(key) ?? 0; bins.set(key, c + 1);
        const off = kind === 'time' ? 0 : (c % 5 - 2) * 8, ox = kind === 'time' ? px + c * 3 : px + off;
        ctx.beginPath(); ctx.arc(ox, cy + (kind === 'time' ? 0 : Math.floor(c / 5) * 7 - 3.5), kind === 'time' ? 5 : 3.2, 0, 2 * Math.PI);
        if (kind === 'time') { ctx.fillStyle = theme.accent; ctx.fill(); ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5; ctx.stroke(); }
        else { ctx.fillStyle = frozen ? theme.muted : theme.text2; ctx.fill(); }
      }
      y += rowH;
    });
  }, [theme, robots, reading]);
  return (
    <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="For each robot, the ten trials of the sensor swap, with plasticity and frozen: kept, the time to recover, or never" /></div>
  );
}

export function HardeningFigure({ preset }: { preset: string }) {
  const theme = useTheme();
  const m = measured(preset).fig5;
  const { boxRef, canvasRef } = useCanvas(260, (ctx, w, h) => {
    const l = 52, r = 12, top = 12, bottom = 36;
    const x = linear(0, 7000, l, w - r), y = linear(0, 75000, h - bottom, top);
    ctx.fillStyle = theme.surface2; ctx.fillRect(l, top, w - l - r, h - top - bottom);
    ctx.font = '11px system-ui, sans-serif'; ctx.fillStyle = theme.muted;
    for (const t of [0, 25000, 50000, 75000]) {
      const py = Math.round(y(t)) + 0.5; ctx.strokeStyle = theme.grid; ctx.beginPath(); ctx.moveTo(l, py); ctx.lineTo(w - r, py); ctx.stroke();
      ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(fmtTime(t), l - 4, py);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of [0, 2000, 4000, 6000]) ctx.fillText(fmtTime(t), x(t), h - bottom + 4);
    ctx.textAlign = 'right'; ctx.fillText('time of the swap', w - r, h - bottom + 18);
    ctx.save(); ctx.translate(12, (top + h - bottom) / 2); ctx.rotate(-Math.PI / 2); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('time to recover', 0, 0); ctx.restore();
    // The paper's points: mean and standard deviation of 5 runs
    for (const p of PAPER_FIG5) {
      const px = x(p.at);
      ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px, y(p.mean - p.sd)); ctx.lineTo(px, y(p.mean + p.sd)); ctx.stroke();
      ctx.fillStyle = theme.surface; ctx.strokeStyle = theme.text2; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.rect(px - 4.5, y(p.mean) - 4.5, 9, 9); ctx.fill(); ctx.stroke();
    }
    // Ours: every trial that recovered, and how many of the 5 did
    for (const p of m) {
      const px = x(p.time);
      // Trials whose times nearly coincide side by side
      const done: number[] = [];
      for (const t of p.times) {
        if (t === null) continue;
        const near = done.filter((u) => Math.abs(y(u) - y(t)) < 9).length;
        done.push(t);
        ctx.fillStyle = theme.accent; ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(px + 9 + near * 10, y(t), 4.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      }
      ctx.fillStyle = theme.accent; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText(`${p.adapted} of ${p.runs}`, px + 9, h - bottom - 3);
    }
  }, [theme, m]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Time to recover against time of the swap: the paper’s means and this site’s, with how many of five trials recovered" /></div>;
}
