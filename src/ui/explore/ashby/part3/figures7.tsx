// The ultrastable system of S. 7/23 with two main variables: a point in a plane, critical states round a region, and
// a new field, drawn blindly, whenever the point is among the critical states. Used twice: with the region in the
// middle, as in Ashby's Figure 7/23/1, and with the two regions of Figure 9/16/1 between which the goal can be moved.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lineOfBehaviour } from '../../../../sim/analysis/ashby';
import { field2Flow, FieldSeeker, REGION_A, REGION_B, SEEKER, type Field2 } from '../../../../sim/analysis/ashby3';
import { useCanvas } from '../../../hooks/useCanvas';
import { useTheme, withAlpha, type Theme } from '../../../theme';
import { dot } from '../../ctrnn/draw';
import { Figure } from '../../widgets';
import { drawTraces, type Scale } from '../plotDraw';
import { FieldPlane, type PlaneLine } from '../plots';
import { useLiveMachine } from '../useLiveMachine';

type Ctx = CanvasRenderingContext2D;
type Box = [number, number, number, number];

const [PX0, PX1, PY0, PY1] = SEEKER.plane;
const GRID: [number, number][] = [];
for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) GRID.push([PX0 + ((i + 0.5) * (PX1 - PX0)) / 6, PY0 + ((j + 0.5) * (PY1 - PY0)) / 4]);

const ROMAN: [number, string][] = [[100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
function roman(n: number): string { let out = ''; for (const [v, r] of ROMAN) while (n >= v) { out += r; n -= v; } return out; }

interface SeekerView { x: number; y: number; field: Field2; count: number; inside: boolean; holds: boolean; last: number; changes: { t: number; at: [number, number] }[]; region: Box }
const seekerView = (f: FieldSeeker): SeekerView => ({
  x: f.x[0], y: f.x[1], field: f.field, count: f.count, inside: f.inside(), holds: f.holds(), last: f.changes.at(-1)?.t ?? 0, changes: f.changes.slice(-3), region: f.region,
});
const seekerChannels = (f: FieldSeeker) => [f.x[0], f.x[1], f.count];

const centred = (seed: number) => new FieldSeeker({ ...SEEKER, seed });
const aimed = (seed: number) => new FieldSeeker({ ...SEEKER, region: REGION_A, start: [2.5, 5], seed });
const firstCentred = () => centred(5);
const firstAimed = () => aimed(31);

/** Seconds a field must have held the point before the figure calls it kept. */
const KEPT = 8;

export function SeekerFigure({ aim = false, onSeen }: { aim?: boolean; onSeen?: (v: 'held' | 'returned' | 'lost' | 'a' | 'b') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const seed = useRef(aim ? 31 : 5);
  const live = useLiveMachine({ make: aim ? firstAimed : firstCentred, view: seekerView, channels: seekerChannels, box, speed: aim ? 3 : 2.5, window: 40 });
  const v = live.view;
  const [goal, setGoal] = useState<'A' | 'B'>('A');
  const kept = v.inside && v.holds && live.time - v.last > KEPT;
  // A displacement by the reader of a point that a field was holding: when, and how many fields there had been
  const pushed = useRef<{ t: number; count: number } | null>(null);
  useEffect(() => {
    if (aim) { if (kept) onSeen?.(goal === 'A' ? 'a' : 'b'); return; }
    if (kept && v.count > 1) onSeen?.('held');
    const p = pushed.current;
    if (p && v.count !== p.count) { onSeen?.('lost'); pushed.current = null; }
    else if (p && kept && live.time - p.t > 5) { onSeen?.('returned'); pushed.current = null; }
  }, [aim, goal, kept, v.count, live.time, onSeen]);
  const faint = useMemo<PlaneLine[]>(() => {
    const flow = field2Flow(v.field);
    return GRID.map((s) => {
      const line = lineOfBehaviour(flow, s, 0.06, 90, 2), cut = line.findIndex((p) => p[0] < PX0 - 1 || p[0] > PX1 + 1 || p[1] < PY0 - 1 || p[1] > PY1 + 1);
      return { line: cut < 0 ? line : line.slice(0, cut), kind: 'plain' as const };
    });
  }, [v.field]);
  const trail = useMemo<PlaneLine[]>(() => {
    const h = live.hist, from = Math.max(0, h.t.findIndex((t) => t > live.time - 6));
    return [{ line: h.s[0].slice(from).map((x, k) => [x, h.s[1][from + k]]), kind: 'plain' }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.hist, live.time]);
  const [rx0, rx1, ry0, ry1] = v.region;
  const bad = theme.series[7], good = theme.series[2];
  const changes = v.changes;
  const overlay = useCallback((ctx: Ctx, x: Scale, y: Scale, th: Theme) => {
    // The critical states: everything outside the region
    ctx.fillStyle = withAlpha(bad, 0.13);
    ctx.fillRect(x(PX0), y(PY1), x(PX1) - x(PX0), y(PY0) - y(PY1));
    ctx.fillStyle = th.surface2; ctx.fillRect(x(rx0), y(ry1), x(rx1) - x(rx0), y(ry0) - y(ry1));
    ctx.strokeStyle = bad; ctx.lineWidth = 1.5; ctx.setLineDash([2, 4]);
    ctx.strokeRect(x(rx0), y(ry1), x(rx1) - x(rx0), y(ry0) - y(ry1)); ctx.setLineDash([]);
    // Where the last few changes of field happened
    for (const c of changes) dot(ctx, x(c.at[0]), y(c.at[1]), 3.5, null, th.text2);
    if (aim) {
      ctx.font = '600 13px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillStyle = th.text2;
      ctx.fillText('A', x((REGION_A[0] + REGION_A[1]) / 2), y(PY1) + 5); ctx.fillText('B', x((REGION_B[0] + REGION_B[1]) / 2), y(PY1) + 5);
    }
  }, [rx0, rx1, ry0, ry1, changes, aim, bad]);
  const stepColor = theme.series[6];
  const { boxRef: stepBox, canvasRef: stepCanvas } = useCanvas(190, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist, top = Math.max(6, Math.ceil((v.count + 1) / 2) * 2);
    drawTraces(ctx, theme, w, h, [t1 - live.window, t1], [0, top], [{ t: hst.t, v: hst.s[2], color: stepColor, width: 2.4 }], { yLabel: 'number of the field in force', xLabel: 'time (seconds)' });
  }, [live.time, live.hist, v.count, theme, stepColor]);
  const restart = () => { seed.current += 1; pushed.current = null; setGoal('A'); live.reset(aim ? aimed(seed.current) : centred(seed.current)); live.setPlaying(true); };
  const move = (g: 'A' | 'B') => { setGoal(g); live.act((f) => { f.region = [...(g === 'A' ? REGION_A : REGION_B)]; }); live.setPlaying(true); };
  const pick = (px: number, py: number) => {
    if (kept && px > rx0 && px < rx1 && py > ry0 && py < ry1) pushed.current = { t: live.time, count: v.count };
    live.act((f) => { f.x[0] = px; f.x[1] = py; }); live.setPlaying(true);
  };
  const held = Math.max(0, live.time - v.last);
  return (
    <Figure wide caption={<>
      {aim && <span role="group" aria-label="Where the critical states lie" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        The critical states surround
        <button className="btn small" aria-pressed={goal === 'A'} onClick={() => move('A')}>region A</button>
        <button className="btn small" aria-pressed={goal === 'B'} onClick={() => move('B')}>region B</button>
      </span>}{' '}
      <button className="btn small" onClick={restart}>Start again with another system</button>{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Field <b>{roman(v.count)}</b> is in force.{' '}
        {v.inside ? (kept ? <b style={{ color: good }}>It has held the point for {held.toFixed(0)} seconds.</b> : 'The point is clear of the critical states, so far.')
          : <b style={{ color: bad }}>The point is among the critical states: this field will be replaced.</b>}
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The two main variables</h3>
          <FieldPlane lines={trail} faint={faint} marker={[v.x, v.y]} xr={[PX0, PX1]} yr={[PY0, PY1]} xLabel={aim ? 'x' : 'A'} yLabel={aim ? 'y' : 'B'} onPick={pick} overlay={overlay}
            height={(w) => Math.min(300, Math.max(210, w * 0.6))}
            label={`Field ${roman(v.count)} of the two main variables, with the representative point ${v.inside ? 'inside the region free of critical states' : 'among the critical states'}`} />
          <p className="xp-panel-caption"><span>
            The tinted part of the plane is the critical states. The faint lines are the field now in force, and the small
            rings are where the last changes of field happened. Click to displace the point.
          </span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">The step-mechanism</h3>
          <div ref={stepBox} className="canvas-box"><canvas ref={stepCanvas} role="img" aria-label={`The number of the field in force against time: now ${v.count}`} /></div>
          <p className="xp-panel-caption"><span>Each jump is one change of the step-mechanism: one field thrown away and another put in its place.</span></p>
        </div>
      </div>
    </Figure>
  );
}
