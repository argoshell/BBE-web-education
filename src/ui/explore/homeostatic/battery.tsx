// Figures for the light-powered robot of Di Paolo (2003) on the homeostatic-adaptation page: a live run (arena, the
// four maps, the battery over the run) and the measured runs of many robots.

import { useEffect, useRef, useState } from 'react';
import { APPROACH, BatterySim, defaultBattery } from '../../../sim/agents/battery/model';
import { useCanvas } from '../../hooks/useCanvas';
import { linear, niceTicks } from '../../plot';
import { neuronColor, useTheme, withAlpha } from '../../theme';
import { useLiveMachine, type Machine } from '../ashby/useLiveMachine';
import { Figure, Scrub } from '../widgets';
import { drawBattery, drawMaps } from './batteryDraw';
import { drawArena, fmtInt, type LifeMark } from './homeoDraw';
import { BATTERY_RUNS } from './homeoData';

const TRAIL = 400;
const cfg = defaultBattery;

class BatteryMachine implements Machine {
  t = 0;
  readonly sim: BatterySim;
  /** Start time and mean battery level of each completed light. */
  readonly lightT: number[] = [];
  readonly lightE: number[] = [];
  readonly applied: LifeMark[] = [];
  pendingSwap = false;
  /** Completed lights in a row with the mean battery above the lower bound, and the most such so far. */
  run = 0;
  private sum = 0;
  private count = 0;
  private t0 = 0;
  readonly trailX = new Float64Array(TRAIL);
  readonly trailY = new Float64Array(TRAIL);
  trailHead = 0;
  trailLen = 0;
  constructor(seed: number, alternate: boolean) {
    this.sim = new BatterySim(cfg, seed);
    if (alternate) { this.sim.alternate = true; this.applied.push({ t: 0, label: 'swapped at every light' }); }
  }
  /** dt is a multiple of the model's step. */
  step(dt: number) {
    const sim = this.sim, n = Math.max(1, Math.round(dt / cfg.dt));
    for (let k = 0; k < n; k++) {
      if (sim.sourceDone()) {
        if (this.count) {
          const e = this.sum / this.count;
          this.lightT.push(this.t0); this.lightE.push(e);
          this.run = e > cfg.Emin ? this.run + 1 : 0;
        }
        sim.nextSource();
        if (this.pendingSwap) {
          sim.swapped = !sim.swapped; this.pendingSwap = false;
          this.applied.push({ t: sim.time, label: sim.swapped ? 'eyes swapped' : 'swapped back' });
        }
        this.sum = 0; this.count = 0; this.t0 = sim.time;
      }
      sim.step();
      this.sum += sim.E; this.count++;
      if (sim.steps % 5 === 0) {
        this.trailX[this.trailHead] = sim.x; this.trailY[this.trailHead] = sim.yPos;
        this.trailHead = (this.trailHead + 1) % TRAIL; this.trailLen = Math.min(TRAIL, this.trailLen + 1);
      }
    }
    this.t = sim.time;
  }
}

export type BatteryEvent = 'settled' | 'swapped' | 'lost' | 'resettled' | 'alternating' | 'both';

const SPEEDS = [50, 5000, 100000];

/**
 * The light-powered robot, live: the arena around the current light, the four maps (which change while the battery
 * is out of bounds) and the battery level over the run. Swaps apply at the next new light.
 */
export function BatteryFigure({ alternate: alt0 = false, speed: speed0 = 5000, span = 200000, onSeen }: {
  alternate?: boolean; speed?: number; span?: number; onSeen?: (k: BatteryEvent) => void;
}) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [seed, setSeed] = useState(1);
  const [speed, setSpeed] = useState(speed0);
  const [alternate, setAlternate] = useState(alt0);
  const live = useLiveMachine({
    make: () => new BatteryMachine(1, alt0), box, speed, dt: speed >= 5000 ? 2 : cfg.dt, window: 1,
    view: (m) => {
      const s = m.sim, trail: number[] = [];
      const start = (m.trailHead - m.trailLen + TRAIL) % TRAIL;
      for (let i = 0; i < m.trailLen; i += 2) { const k = (start + i) % TRAIL; trail.push(m.trailX[k], m.trailY[k]); }
      return {
        m, n: m.lightT.length, time: s.time, light: s.sourceIndex, E: s.E, x: s.x, y: s.yPos, heading: s.heading, sx: s.sx, sy: s.sy,
        intensity: s.intensity, swapped: s.swapped, alternate: s.alternate, y16: Array.from(s.y), sL: s.sL, sR: s.sR, changing: s.scale > 0,
        run: m.run, applied: m.applied.length, pending: m.pendingSwap, trail, dist: s.distance(),
      };
    },
    channels: () => [],
  });
  const v = live.view, m = v.m;
  // What the reader has seen
  const lostAfter = useRef(-1);
  useEffect(() => {
    const swaps = m.applied.filter((a) => a.label !== 'swapped at every light');
    if (v.alternate) { onSeen?.('alternating'); if (v.run >= 200) onSeen?.('both'); }
    if (!swaps.length) { if (v.run >= 200) onSeen?.('settled'); return; }
    onSeen?.('swapped');
    const last = swaps[swaps.length - 1].t;
    if (v.E < cfg.Emin && v.time > last) { onSeen?.('lost'); lostAfter.current = last; }
    if (lostAfter.current === last && v.run >= 200) onSeen?.('resettled');
  }, [v.run, v.applied, v.E, v.time, v.alternate, m, onSeen]);

  const restart = (s: number, a = alternate) => { lostAfter.current = -1; live.reset(new BatteryMachine(s, a)); live.setPlaying(true); };
  const swapNext = () => { live.act((mm) => { mm.pendingSwap = true; }); live.setPlaying(true); };
  const toggleAlternate = (a: boolean) => { setAlternate(a); restart(seed, a); };

  const { boxRef: aBox, canvasRef: aCanvas } = useCanvas((w) => Math.min(w, 300), (ctx, w, h) => {
    drawArena(ctx, theme, w, h, { x: v.x, y: v.y, heading: v.heading, sensorOffset: 0, sx: v.sx, sy: v.sy, intensity: v.intensity, swapped: v.swapped, trail: v.trail, nearRadius: APPROACH });
  }, [v, theme]);
  const { boxRef: mBox, canvasRef: mCanvas } = useCanvas(230, (ctx, w, h) => {
    drawMaps(ctx, theme, w, h, { y: v.y16, sL: v.sL, sR: v.sR, swapped: v.swapped, changing: v.changing, innerX: cfg.innerX, max: cfg.sensorMax });
  }, [v, theme]);
  const { boxRef: bBox, canvasRef: bCanvas } = useCanvas(200, (ctx, w, h) => {
    drawBattery(ctx, theme, w, h, { t: m.lightT, E: m.lightE, n: v.n, span, marks: m.applied, Emin: cfg.Emin, Emax: cfg.Emax });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.n, v.applied, m, span, theme]);

  const status = <>
    t = <span className="num">{fmtInt(v.time)}</span>, light {fmtInt(v.light + 1)}. Battery <span className="num">{v.E.toFixed(1)}</span>{' '}
    {v.changing ? <b>below its bound: the maps are changing.</b> : <>within bounds: the maps are fixed.</>}{' '}
    Mean level above the bound for the last <span className="num">{fmtInt(v.run)}</span> light{v.run === 1 ? '' : 's'}.{' '}
    {v.pending ? 'Eyes swap at the next light. ' : null}
    {v.alternate ? 'The eyes are swapped at every new light.' : v.swapped ? 'The eyes are swapped.' : null}
  </>;
  return (
    <Figure wide caption={<>
      <span className="xp-controls" style={{ marginTop: 0 }}>
        <span>Robot <Scrub value={seed} onChange={(s) => { setSeed(s); restart(s); }} min={1} max={20} step={1} label="robot" /></span>
        <button className="btn small" onClick={swapNext} disabled={v.alternate}>Swap the eyes at the next light</button>
        <label className="chip"><input type="checkbox" checked={alternate} onChange={(e) => toggleAlternate(e.target.checked)} /> swap at every light (starts again)</label>
        <span role="group" aria-label="Speed" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
          Speed: {SPEEDS.map((s) => <button key={s} className="btn small" aria-pressed={speed === s} onClick={() => { setSpeed(s); live.setPlaying(true); }}>{fmtInt(s)}/s</button>)}
        </span>
        <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
        <button className="btn small" onClick={() => restart(seed)}>Start again</button>
      </span>
      <span style={{ display: 'block', marginTop: 6 }} aria-live="polite">{status}</span>
    </>}>
      <div ref={box} className="xp-fig-grid side-wide">
        <div>
          <h3 className="xp-panel-title">The arena</h3>
          <div ref={aBox} className="canvas-box"><canvas ref={aCanvas} role="img" aria-label={`The robot ${Math.round(v.dist)} units from the light${v.swapped ? ', with its sensors swapped' : ''}`} /></div>
          <p className="xp-panel-caption"><span>
            The view follows the current light (dashed circle: {APPROACH} units). Sensors: <b style={{ color: neuronColor(theme, 3) }}>left</b> and{' '}
            <b style={{ color: neuronColor(theme, 4) }}>right</b>, colored by the maps their light goes to; motors: <b style={{ color: neuronColor(theme, 1) }}>left</b> and{' '}
            <b style={{ color: neuronColor(theme, 2) }}>right</b>.
          </span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Battery, the whole run</h3>
          <div ref={bBox} className="canvas-box"><canvas ref={bCanvas} role="img" aria-label={`The battery level, averaged over each light, over ${fmtInt(v.time)} time units`} /></div>
          <p className="xp-panel-caption"><span>
            The mean battery level over each light. Light charges it; it runs down with a time constant of 2,500 (about 25 lights). Below the dashed line the maps change.
          </span></p>
          <h3 className="xp-panel-title" style={{ marginTop: 10 }}>The four maps</h3>
          <div ref={mBox} className="canvas-box"><canvas ref={mCanvas} role="img" aria-label={`The four sensor-to-motor maps${v.changing ? ', changing at random' : ''}`} /></div>
          <p className="xp-panel-caption"><span>
            What each sensor (0 to 10) sends to each motor (−10 to 10); each motor gets the mean of its two. The dot is the current reading.
            The squares move at random only while the battery is out of bounds.
          </span></p>
        </div>
      </div>
    </Figure>
  );
}

/**
 * Twenty robots run for 20,000 lights each with the eyes swapped halfway (the paper's Figure 6), from
 * scripts/battery-experiments.ts: when each settled (500 lights in a row above the bound), before and after the swap.
 */
export function BatteryRunsFigure() {
  const theme = useTheme();
  const runs = BATTERY_RUNS.swap;
  const rowH = 16, top = 24, bottom = 34;
  const height = top + bottom + runs.results.length * rowH;
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const narrow = w < 520, Lw = narrow ? 56 : 70, half = runs.sources / 2;
    const x = linear(0, runs.sources, Lw, w - 24);
    ctx.fillStyle = theme.surface2; ctx.fillRect(Lw, top - 4, w - Lw - 24, h - top - bottom + 8);
    ctx.strokeStyle = theme.text2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.moveTo(Math.round(x(half)) + 0.5, top - 4); ctx.lineTo(Math.round(x(half)) + 0.5, h - bottom + 4); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = theme.text2; ctx.font = '600 11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('eyes swapped', x(half) + 4, top - 6);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of niceTicks(0, runs.sources, narrow ? 4 : 8)) ctx.fillText(fmtInt(t), x(t), h - bottom + 6);
    ctx.textAlign = 'right'; ctx.fillText('light', w - 24, h - bottom + 19);
    runs.results.forEach((r, k) => {
      const cy = top + k * rowH + rowH / 2;
      ctx.fillStyle = theme.text2; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
      ctx.fillText(`robot ${r.seed}`, Lw - 6, cy);
      // Battery level per block of lights: darker where it is above the bound
      const n = r.blocks.length, bw = (w - 24 - Lw) / n;
      for (let b = 0; b < n; b++) {
        const e = r.blocks[b];
        ctx.fillStyle = e > cfg.Emin ? withAlpha(theme.text, Math.min(0.85, 0.25 + (e - cfg.Emin) / 12)) : withAlpha(theme.accent, 0.25);
        ctx.fillRect(Lw + b * bw, cy - rowH / 2 + 2, bw + 0.5, rowH - 4);
      }
      // Settling points
      const mark = (s: number) => { ctx.fillStyle = theme.accent; ctx.strokeStyle = theme.surface; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(x(s), cy, 4, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); };
      if (r.settled >= 0) mark(r.settled);
      if (r.lost && r.resettled >= 0) mark(half + r.resettled);
    });
  }, [theme, runs]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`Battery level of ${runs.results.length} robots over ${fmtInt(runs.sources)} lights with the eyes swapped halfway, and where each settled`} /></div>;
}

