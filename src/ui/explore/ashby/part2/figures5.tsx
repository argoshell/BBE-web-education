// Figures for chapter 5 of the Design for a Brain walkthrough: body temperature held by shivering and sweating
// (homeostasis), the cat and the kitten by the fire (adaptation as stability), and the roundabout return.

import { useEffect, useMemo, useRef, useState } from 'react';
import { lineOfBehaviour, type Flow } from '../../../../sim/analysis/ashby';
import {
  BODY, BODY_LIMITS, bodyEffort, bodyFlow, catRestingDistance, coalFalls, coalWarmth, FIRE, FIRE_ROOM, hearthFlow, ROUNDABOUT, roundaboutFlow, SKIN_LIMITS,
  type FireAnimal,
} from '../../../../sim/analysis/ashby2';
import { useCanvas } from '../../../hooks/useCanvas';
import { linear } from '../../../plot';
import { useTheme, withAlpha, type Theme } from '../../../theme';
import { dot } from '../../ctrnn/draw';
import { Figure, Scrub } from '../../widgets';
import { drawTraces, type Scale } from '../plotDraw';
import { FieldPlane, type PlaneLine } from '../plots';
import { useLiveFlow } from '../useLiveFlow';

// ------------------------------------------------------------------ 6. body temperature (S. 5/3, 5/4, 5/10)

export function BodyFigure({ onSeen }: { onSeen?: (v: 'held' | 'beaten') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [air, setAir] = useState(BODY.air);
  const [regulated, setRegulated] = useState(true);
  const params = useMemo(() => ({ ...BODY, air, regulated }), [air, regulated]);
  // The second variable records what the mechanisms are doing, so that the trace keeps its past when a control changes
  const flow = useMemo<Flow>(() => {
    const base = bodyFlow(params);
    return (s, out) => { base(s, out); out[1] = (bodyEffort(s[0], params) - s[1]) / 0.05; };
  }, [params]);
  const live = useLiveFlow(flow, [BODY.normal, 0], { box, window: 12, speed: 1.5 });
  const T = live.s[0], effort = live.s[1];
  const inside = T > BODY_LIMITS[0] && T < BODY_LIMITS[1];
  const settled = Math.abs(BODY.basal + bodyEffort(T, params) - (T - air)) < 0.05;
  useEffect(() => {
    if (!regulated || !settled) return;
    if (inside && (air <= 12 || air >= 42)) onSeen?.('held');
    if (!inside) onSeen?.('beaten');
  }, [regulated, settled, inside, air, onSeen]);
  const core = theme.series[0], work = theme.series[1], good = theme.series[2], bad = theme.series[7];
  const { boxRef: coreBox, canvasRef: coreCanvas } = useCanvas(210, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawTraces(ctx, theme, w, h, [t1 - live.window, t1], [28, 46], [{ t: hst.t, v: hst.s[0], color: core, width: 2.4 }], {
      yLabel: 'core temperature (°C)', xLabel: 'time (hours)',
      bands: [{ from: BODY_LIMITS[0], to: BODY_LIMITS[1], color: withAlpha(good, 0.14) }],
    });
  }, [live.time, live.hist, theme, core, good]);
  const { boxRef: workBox, canvasRef: workCanvas } = useCanvas(210, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawTraces(ctx, theme, w, h, [t1 - live.window, t1], [-30, 30], [{ t: hst.t, v: hst.s[1], color: work, width: 2.4 }], {
      yLabel: 'heat added (+) or removed (−)', xLabel: 'time (hours)', marks: [{ at: 0, color: theme.axis }],
    });
  }, [live.time, live.hist, theme, work]);
  const doing = !regulated || Math.abs(effort) < 0.3 ? 'neither shivering nor sweating' : effort > 0 ? (effort > BODY.maxShiver - 0.3 ? 'shivering as hard as it can' : 'shivering') : effort < -BODY.maxSweat + 0.3 ? 'sweating as hard as it can' : 'sweating';
  return (
    <Figure wide caption={<>
      A body in air at <Scrub value={air} onChange={setAir} min={-10} max={55} step={1} unit="°C" label="temperature of the air" />.{' '}
      <label><input type="checkbox" checked={regulated} onChange={(e) => setRegulated(e.target.checked)} /> shivering and sweating work</label>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Core temperature <b className="num">{T.toFixed(1)}°</b>:{' '}
        <b style={{ color: inside ? good : bad }}>{inside ? 'within its limits' : T <= BODY_LIMITS[0] ? 'below its limits' : 'above its limits'}</b>. The body is {doing}.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The essential variable</h3>
          <div ref={coreBox} className="canvas-box"><canvas ref={coreCanvas} role="img" aria-label={`Core temperature against time, now ${T.toFixed(1)} degrees; the band from ${BODY_LIMITS[0]} to ${BODY_LIMITS[1]} degrees is shaded`} /></div>
          <p className="xp-panel-caption"><span>The shaded band is the range the body can survive in.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">What the body does about it</h3>
          <div ref={workBox} className="canvas-box"><canvas ref={workCanvas} role="img" aria-label={`Heat added by shivering or removed by sweating, against time: the body is ${doing}`} /></div>
          <p className="xp-panel-caption"><span>Above the line the body is shivering; below it, sweating.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 7. the cat and the kitten by the fire (S. 1/17, 5/6, 5/8)

/** Seconds the fire takes to burn up or die down. */
const FIRE_LAG = 6;

const ANIMALS: { id: FireAnimal; label: string }[] = [
  { id: 'cat', label: 'the cat' },
  { id: 'kitten-reversed', label: 'a kitten that goes toward warmth' },
  { id: 'kitten-still', label: 'a kitten that takes no notice' },
];

function drawAnimal(ctx: CanvasRenderingContext2D, px: number, gy: number, small: boolean, color: string) {
  const k = small ? 0.7 : 1;
  ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 3 * k; ctx.lineCap = 'round';
  // Sitting, facing the fire: body, head, ears, tail
  ctx.beginPath(); ctx.ellipse(px + 4 * k, gy - 15 * k, 13 * k, 15 * k, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(px - 7 * k, gy - 34 * k, 9 * k, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 15 * k, gy - 38 * k); ctx.lineTo(px - 13 * k, gy - 49 * k); ctx.lineTo(px - 7 * k, gy - 42 * k); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px - 6 * k, gy - 42 * k); ctx.lineTo(px - 1 * k, gy - 49 * k); ctx.lineTo(px + 2 * k, gy - 38 * k); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(px + 15 * k, gy - 4 * k); ctx.quadraticCurveTo(px + 30 * k, gy - 4 * k, px + 28 * k, gy - 20 * k); ctx.stroke();
  ctx.lineCap = 'butt';
}

export function FireFigure({ onSeen }: { onSeen?: (v: 'cat-held' | 'kitten-out') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [fire, setFire] = useState(FIRE.fire);
  const [animal, setAnimal] = useState<FireAnimal>('cat');
  // State: distance, the fallen coal (warmth felt, heat, where it lies), the fire itself, which takes some seconds to
  // burn up or die down to what the reader asks, and a record of the skin temperature so that the trace keeps its past
  const flow = useMemo<Flow>(() => {
    const base = hearthFlow({ ...FIRE, fire, animal }, FIRE_LAG);
    return (s, out) => { base(s, out); out[5] = (FIRE.room + s[4] / (s[0] * s[0]) + coalWarmth(s[0], s[1], s[3]) - s[5]) / 0.1; };
  }, [fire, animal]);
  const start = catRestingDistance(FIRE);
  const live = useLiveFlow(flow, [start, 0, 0, 0, FIRE.fire, FIRE.comfort], { box, window: 30, speed: 3, dt: 0.01 });
  const x = live.s[0], coalHeat = live.s[2], coalAt = live.s[3], burning = live.s[4], skin = live.s[5];
  const params = useMemo(() => ({ ...FIRE, fire: burning, animal }), [burning, animal]);
  const inside = skin > SKIN_LIMITS[0] && skin < SKIN_LIMITS[1];
  const rest = catRestingDistance(params), atRest = Math.abs(x - rest) < 0.05 && coalHeat < 0.5;
  // The fires the cat has settled beside since the reader last chose it
  const seen = useRef({ low: false, high: false });
  useEffect(() => {
    if (animal === 'cat' && atRest && inside && Math.abs(burning - fire) < 1) {
      if (fire <= 16) seen.current.low = true;
      if (fire >= 55) seen.current.high = true;
      if (seen.current.low && seen.current.high) onSeen?.('cat-held');
    }
    if (animal !== 'cat' && !inside) onSeen?.('kitten-out');
  }, [animal, atRest, inside, fire, burning, onSeen]);
  const scale = useRef<Scale | null>(null);
  const good = theme.series[2], bad = theme.series[7], flame = theme.series[1], skinColor = theme.series[0];
  const { boxRef: sceneBox, canvasRef: sceneCanvas } = useCanvas(170, (ctx, w, h) => {
    const sx = linear(0, 5.4, 34, w - 10), gy = h - 34;
    scale.current = sx;
    // Where on the floor the skin would be neither burned nor chilled
    const near = Math.sqrt(burning / (SKIN_LIMITS[1] - FIRE.room)), far = Math.min(FIRE_ROOM[1], Math.sqrt(burning / (SKIN_LIMITS[0] - FIRE.room)));
    ctx.fillStyle = withAlpha(good, 0.2); ctx.fillRect(sx(near), gy, sx(far) - sx(near), 10);
    ctx.strokeStyle = theme.axis; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(4, gy); ctx.lineTo(w - 4, gy); ctx.stroke();
    // The far wall
    ctx.beginPath(); ctx.moveTo(sx(FIRE_ROOM[1]) + 14, gy); ctx.lineTo(sx(FIRE_ROOM[1]) + 14, 20); ctx.stroke();
    // The fire: bigger when fiercer
    const fh = 22 + burning * 0.75, fw = 12 + burning * 0.18, fx = 18;
    ctx.fillStyle = flame; ctx.beginPath(); ctx.moveTo(fx - fw, gy); ctx.quadraticCurveTo(fx - fw, gy - fh * 0.5, fx, gy - fh); ctx.quadraticCurveTo(fx + fw, gy - fh * 0.5, fx + fw, gy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = theme.series[3]; ctx.beginPath(); ctx.moveTo(fx - fw * 0.5, gy); ctx.quadraticCurveTo(fx - fw * 0.5, gy - fh * 0.3, fx, gy - fh * 0.55); ctx.quadraticCurveTo(fx + fw * 0.5, gy - fh * 0.3, fx + fw * 0.5, gy); ctx.closePath(); ctx.fill();
    // A coal that has fallen beside the animal, while it is still hot
    if (coalHeat > 0.7) dot(ctx, sx(coalAt), gy - 4, 4.5, withAlpha(flame, Math.min(1, 0.25 + coalHeat / 10)), theme.surface);
    drawAnimal(ctx, sx(x), gy, animal !== 'cat', inside ? theme.text : bad);
    ctx.fillStyle = theme.muted; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let m = 1; m <= 5; m++) { ctx.fillText(`${m} m`, sx(m), gy + 14); ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(sx(m), gy); ctx.lineTo(sx(m), gy + 4); ctx.stroke(); }
  }, [x, burning, animal, inside, coalHeat, coalAt, theme, good, bad, flame]);
  const { boxRef: skinBox, canvasRef: skinCanvas } = useCanvas(200, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), hst = live.hist;
    drawTraces(ctx, theme, w, h, [t1 - live.window, t1], [10, 60], [{ t: hst.t, v: hst.s[5].map((v) => Math.min(62, v)), color: skinColor, width: 2.4 }], {
      yLabel: 'skin temperature (°C)', xLabel: 'time (seconds)',
      bands: [{ from: SKIN_LIMITS[0], to: SKIN_LIMITS[1], color: withAlpha(good, 0.14) }],
    });
  }, [live.time, live.hist, theme, skinColor, good]);
  // The kitten that goes toward warmth is put down a little off the cat's spot, so that it has somewhere to go
  const choose = (a: FireAnimal) => { setAnimal(a); seen.current = { low: false, high: false }; live.set([a === 'kitten-reversed' ? rest + 0.3 : a === 'kitten-still' ? rest : x, 0, 0, 0, burning, skin], true); };
  const place = (d: number) => live.set([d, live.s[1], live.s[2], live.s[3], burning, skin], true);
  return (
    <Figure wide caption={<>
      <span role="group" aria-label="Which animal" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        By the fire:
        {ANIMALS.map((a) => <button key={a.id} className="btn small" aria-pressed={animal === a.id} onClick={() => choose(a.id)}>{a.label}</button>)}
      </span>{' '}
      The fire is being kept at size <Scrub value={fire} onChange={setFire} min={10} max={80} step={1} label="size of the fire" /> (it began at {FIRE.fire}, and takes a few seconds to burn up or die down).{' '}
      <button className="btn small" onClick={() => live.set([...coalFalls(live.s), burning, skin], true)}>A coal falls out beside it</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Skin temperature <b className="num">{skin > 60 ? 'over 60' : skin.toFixed(0)}°</b>:{' '}
        <b style={{ color: inside ? good : bad }}>{inside ? 'within its limits' : skin >= SKIN_LIMITS[1] ? 'burning' : 'chilled'}</b>, at {x.toFixed(1)} m from the fire.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The hearth</h3>
          <div ref={sceneBox} className="canvas-box">
            <canvas ref={sceneCanvas} role="img" style={{ cursor: 'crosshair' }}
              aria-label={`${animal === 'cat' ? 'A cat' : 'A kitten'} sitting ${x.toFixed(1)} metres from a fire of size ${burning.toFixed(0)}`}
              onClick={(e) => { const sc = scale.current; if (!sc) return; const r = e.currentTarget.getBoundingClientRect(); place(Math.max(FIRE_ROOM[0], Math.min(FIRE_ROOM[1], sc.invert(e.clientX - r.left)))); }} />
          </div>
          <p className="xp-panel-caption"><span>Click the floor to put the animal down there. The green strip is where its skin would be neither burned nor chilled.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Its skin temperature against time</h3>
          <div ref={skinBox} className="canvas-box"><canvas ref={skinCanvas} role="img" aria-label={`Skin temperature against time, now ${skin.toFixed(0)} degrees; the band from ${SKIN_LIMITS[0]} to ${SKIN_LIMITS[1]} degrees is shaded`} /></div>
          <p className="xp-panel-caption"><span>The shaded band is the range in which the skin comes to no harm.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 8. the roundabout return (S. 5/12, Figure 5/12/1)

const A_START: [number, number] = [0.8, 3.2];
const { X: RX, Y: RY, far: RFAR } = ROUNDABOUT;

function roundaboutOverlay(ctx: CanvasRenderingContext2D, x: Scale, y: Scale, theme: Theme) {
  ctx.strokeStyle = theme.muted; ctx.lineWidth = 1; ctx.setLineDash([2, 4]);
  ctx.beginPath(); ctx.moveTo(x(RX), y(0)); ctx.lineTo(x(RX), y(4)); ctx.moveTo(x(0), y(RY)); ctx.lineTo(x(6), y(RY)); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = theme.text2; ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillText('R', x(RX) + 6, y(RY) + 5);
  ctx.textBaseline = 'bottom'; ctx.fillText('A', x(A_START[0]) - 4, y(A_START[1]) - 7);
  dot(ctx, x(RX), y(RY), 4, theme.text2, theme.surface);
}

export function RoundaboutFigure({ onCount }: { onCount?: (n: number) => void }) {
  const [starts, setStarts] = useState<[number, number][]>([A_START]);
  const lines = useMemo(() => starts.map((s): PlaneLine => ({ line: lineOfBehaviour(roundaboutFlow, s, 0.02, 700), kind: 'plain' })), [starts]);
  const n = starts.length;
  useEffect(() => { onCount?.(n); }, [n, onCount]);
  const last = lines[lines.length - 1].line, x0 = last[0][0];
  const reach = Math.max(...last.map((q) => q[0]));
  return (
    <Figure caption={<>
      A machine with two variables whose state of equilibrium is R. Click anywhere to displace it and let it go.{' '}
      <button className="btn small" onClick={() => setStarts([A_START])} disabled={n === 1 && starts[0] === A_START}>Clear</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        On the last line x started at <b className="num">{x0.toFixed(1)}</b>, went as far as <b className="num">{reach.toFixed(1)}</b>, and ended
        at <b className="num">{last[last.length - 1][0].toFixed(1)}</b>. Its resting value is {RX}.
      </span>
    </>}>
      <FieldPlane lines={lines} starts={starts} xr={[0, 6]} yr={[0, 4]} xLabel="x" yLabel="y" overlay={roundaboutOverlay} height={(w) => Math.min(320, Math.max(240, w * 0.55))}
        onPick={(px, py) => setStarts((s) => [...s.slice(-7), [px, py]])}
        label={`Lines of behaviour in a stable field of two variables: from each start x first travels out to about ${RFAR}, then y returns to ${RY}, then x returns to ${RX}`} />
    </Figure>
  );
}
