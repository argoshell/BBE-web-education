// Figures for chapter 6 and the first half of chapter 7 of the Design for a Brain walkthrough: a parameter and the
// field it selects (the pendulum's length; Ashby's example of S. 21/8), the veto each part has over the equilibria of
// the whole, the diagram of the second feedback, the kitten of part 2 given that feedback, and a step-function seen
// on two time-scales.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lineOfBehaviour } from '../../../../sim/analysis/ashby';
import { catRestingDistance, FIRE, SKIN_LIMITS, type FireAnimal } from '../../../../sim/analysis/ashby2';
import {
  LearningKitten, parameterEquilibrium, parameterFlow, partARests, partBRests, smallSwingFlow, TABLE_6_3_1, vetoEquilibria, vetoFlow, vetoSpeeds,
} from '../../../../sim/analysis/ashby3';
import { useCanvas } from '../../../hooks/useCanvas';
import { linear } from '../../../plot';
import { useTheme, withAlpha, type Theme } from '../../../theme';
import { dot, frame, PAD, polyline } from '../../ctrnn/draw';
import { Figure, Scrub } from '../../widgets';
import { drawHearth } from '../hearthDraw';
import { drawTraces, type Scale } from '../plotDraw';
import { FieldPlane, type PlaneLine } from '../plots';
import { useLiveFlow } from '../useLiveFlow';
import { useLiveMachine } from '../useLiveMachine';

type Ctx = CanvasRenderingContext2D;

// ------------------------------------------------------------------ 1. the pendulum's length (S. 6/3, Table 6/3/1)

const SWING_START: [number, number] = [0, 147];

export function PendulumLengthFigure({ onSeen }: { onSeen?: (v: 'sixty') => void }) {
  const theme = useTheme();
  const [length, setLength] = useState(40);
  const [start, setStart] = useState<[number, number]>(SWING_START);
  // One whole swing from the starting state
  const lines = useMemo<PlaneLine[]>(() => {
    const period = 2 * Math.PI * Math.sqrt(length / 981);
    return [{ line: lineOfBehaviour(smallSwingFlow(length), start, period / 160, 160, 2), kind: 'plain' }];
  }, [length, start]);
  const starts = useMemo(() => [start], [start]);
  useEffect(() => { if (length === 60 && start === SWING_START) onSeen?.('sixty'); }, [length, start, onSeen]);
  const at40 = theme.series[0], at60 = theme.series[1];
  const overlay = useCallback((ctx: Ctx, x: Scale, y: Scale, th: Theme) => {
    for (const L of TABLE_6_3_1.lines) L.x.forEach((v, k) => { if (v !== null) dot(ctx, x(v), y(L.y[k]), 3.5, L.length === 40 ? at40 : at60, th.surface); });
  }, [at40, at60]);
  return (
    <Figure caption={<>
      The string is <Scrub value={length} onChange={setLength} min={20} max={100} step={5} digits={0} unit=" cm" label="length of the pendulum's string" /> long.
      The dots are the readings printed in Ashby's Table 6/3/1: <b style={{ color: at40 }}>blue</b> taken with the string at
      40 cm, <b style={{ color: at60 }}>orange</b> at 60 cm. The line is one whole swing from the ringed state; click
      the plot to start from another.{' '}
      {start !== SWING_START && <button className="btn small" onClick={() => setStart(SWING_START)}>Back to Ashby's starting state</button>}
    </>}>
      <FieldPlane lines={lines} starts={starts} xr={[-60, 60]} yr={[-220, 220]} xLabel="x: angle from the vertical (degrees)" yLabel="y: angular velocity (degrees per second)"
        onPick={(x, y) => setStart([x, y])} overlay={overlay}
        label={`The pendulum's line of behaviour with a string of ${length} centimetres, with the readings of Ashby's Table 6/3/1 as dots`} />
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. a field that depends on a parameter (S. 6/4 to 6/7, 21/8)

const FIELD_RANGE = 8;
const FIELD_STARTS: [number, number][] = [];
for (let k = -3; k <= 3; k++) { FIELD_STARTS.push([k * 2.5, FIELD_RANGE], [k * 2.5, -FIELD_RANGE], [FIELD_RANGE, k * 2.5], [-FIELD_RANGE, k * 2.5]); }
FIELD_STARTS.push([-2, 2.5], [2.5, -1], [-1, -3], [3, 4]);
const offPlot = (s: ArrayLike<number>) => Math.hypot(s[0], s[1]) > 30;

export function ParameterFieldFigure({ onSeen }: { onSeen?: (v: 'returned' | 'none' | 'unstable') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [a, setA] = useState(0);
  const flow = useMemo(() => parameterFlow(a), [a]);
  const live = useLiveFlow(flow, [0, 1], { box, window: 6, speed: 1.2, dt: 0.005, halt: offPlot });
  const none = Math.abs(a - 1) < 0.02, eq = none ? null : parameterEquilibrium(a), stable = a < 1;
  const eqX = eq?.[0] ?? 0, eqY = eq?.[1] ?? 0;
  const faint = useMemo<PlaneLine[]>(() => FIELD_STARTS.map((s) => {
    const line = lineOfBehaviour(flow, s, 0.04, 150, 2), cut = line.findIndex((p, k) => k > 0 && Math.hypot(p[0], p[1]) > 16);
    return { line: cut < 0 ? line : line.slice(0, cut), kind: 'plain' as const };
  }), [flow]);
  const trail = useMemo<PlaneLine[]>(() => [{ line: live.hist.s[0].map((x, k) => [x, live.hist.s[1][k]]), kind: 'plain' }],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live.hist, live.time]);
  // Whether the reader has displaced the point since the field last changed
  const displaced = useRef(false);
  const near = eq !== null && Math.hypot(live.s[0] - eqX, live.s[1] - eqY) < 0.05;
  useEffect(() => {
    if (none) onSeen?.('none');
    else if (!stable) onSeen?.('unstable');
    else if (near && displaced.current) onSeen?.('returned');
  }, [none, stable, near, onSeen]);
  const good = theme.series[2], bad = theme.series[7];
  const overlay = useCallback((ctx: Ctx, x: Scale, y: Scale) => {
    if (!none) dot(ctx, x(eqX), y(eqY), 7, stable ? withAlpha(good, 0.35) : null, stable ? good : bad);
  }, [none, eqX, eqY, stable, good, bad]);
  const where = eq === null ? '' : `(${eqX.toFixed(1)}, ${eqY.toFixed(1)})`;
  const change = (v: number) => { setA(v); displaced.current = false; if (live.halted) live.set([0, 1]); live.setPlaying(true); };
  return (
    <Figure caption={<>
      The parameter a is <Scrub value={a} onChange={change} min={0} max={2} step={0.05} digits={2} label="the parameter a" />. Click the plot to
      displace the point: that changes the state and leaves the field alone.
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        {eq === null ? <b>With a at 1 this field has no state of equilibrium: there is nowhere for the point to rest.</b>
          : <>One state of equilibrium, ringed, at {where}{Math.abs(eqX) > FIELD_RANGE || Math.abs(eqY) > FIELD_RANGE ? ', off the plot' : ''}:{' '}
            <b style={{ color: stable ? good : bad }}>{stable ? 'stable' : 'unstable'}</b>.</>}
        {live.halted && ' The point has run away; click the plot to put it back.'}
      </span>
    </>}>
      <div ref={box}>
        <FieldPlane lines={trail} faint={faint} marker={live.halted ? null : [live.s[0], live.s[1]]} xr={[-FIELD_RANGE, FIELD_RANGE]} yr={[-FIELD_RANGE, FIELD_RANGE]} xLabel="x₁" yLabel="x₂"
          onPick={(x, y) => { displaced.current = true; live.set([x, y]); live.setPlaying(true); }} overlay={overlay}
          label={`The field of Ashby's two-variable example with its parameter at ${a.toFixed(2)}: ${eq === null ? 'no state of equilibrium' : `${stable ? 'a stable' : 'an unstable'} state of equilibrium at ${where}`}`} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 3. every part has a veto (S. 6/8 to 6/10)

const VETO_RANGE = 3;
// Each part's line of rest, sampled finely enough that a state snapped onto a sample is on the line
const LINE_A = Array.from({ length: 1201 }, (_, k): [number, number] => { const v = -VETO_RANGE + k * 0.005; return [partARests(v), v]; });
const LINE_B = Array.from({ length: 1201 }, (_, k): [number, number] => { const v = -VETO_RANGE + k * 0.005; return [v, partBRests(v)]; });
const VETO_EQUILIBRIA = vetoEquilibria();

/**
 * Where a click lands: a click within a finger's width of a part's line goes onto that line exactly, and one near
 * where the lines cross goes onto the equilibrium there. A part's line is a few pixels wide, and a part only
 * stays put on the line itself, so without this hardly any click lands where a part would stay.
 */
function snapVeto(px: number, py: number, sc: { x: Scale; y: Scale }): [number, number] {
  const tol = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 20 : 12;
  const cx = sc.x(px), cy = sc.y(py);
  const d = (p: [number, number]) => Math.hypot(sc.x(p[0]) - cx, sc.y(p[1]) - cy);
  const nearest = (pts: [number, number][]) => pts.reduce((best, p) => (d(p) < d(best) ? p : best));
  const eq = nearest(VETO_EQUILIBRIA);
  if (d(eq) < tol * 1.5) return [...eq];
  const a = nearest(LINE_A), b = nearest(LINE_B);
  if (Math.min(d(a), d(b)) > tol) return [px, py];
  return [...(d(a) <= d(b) ? a : b)];
}

export function VetoFigure({ onSeen }: { onSeen?: (v: 'a-only' | 'low' | 'high') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const live = useLiveFlow(vetoFlow, [-0.4, 2.3], { box, window: 8, speed: 1.2, dt: 0.005 });
  // After the reader puts the point down it is held there for a moment, so that what each part would do can be read
  const [held, setHeld] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const [x, y] = live.s, [va, vb] = vetoSpeeds(x, y);
  const aRests = va < 0.04, bRests = vb < 0.04;
  useEffect(() => { if (aRests && bRests && !held) onSeen?.(x > 0 ? 'high' : 'low'); }, [aRests, bRests, held, x, onSeen]);
  const colA = theme.series[0], colB = theme.series[1];
  const overlay = useCallback((ctx: Ctx, sx: Scale, sy: Scale) => {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = colA; polyline(ctx, [-VETO_RANGE, VETO_RANGE].map((v): [number, number] => [sx(partARests(v)), sy(v)])); ctx.stroke();
    ctx.strokeStyle = colB; polyline(ctx, Array.from({ length: 121 }, (_, k): [number, number] => { const v = -VETO_RANGE + (k * 2 * VETO_RANGE) / 120; return [sx(v), sy(partBRests(v))]; })); ctx.stroke();
    ctx.font = '600 12px system-ui, sans-serif'; ctx.textBaseline = 'middle';
    ctx.fillStyle = colA; ctx.textAlign = 'left'; ctx.fillText('A rests', sx(-1.5), sy(-2.65));
    ctx.fillStyle = colB; ctx.textAlign = 'left'; ctx.fillText('B rests', sx(-2.9), sy(-1.65));
  }, [colA, colB]);
  const trail = useMemo<PlaneLine[]>(() => [{ line: live.hist.s[0].map((v, k) => [v, live.hist.s[1][k]]), kind: 'plain' }],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [live.hist, live.time]);
  const pick = (cx: number, cy: number, sc: { x: Scale; y: Scale }) => {
    const [px, py] = snapVeto(cx, cy, sc);
    // The same test as the caption's: part A would stay, part B would move
    const [pa, pb] = vetoSpeeds(px, py);
    if (pa < 0.04 && pb >= 0.04) onSeen?.('a-only');
    live.set([px, py]); live.setPlaying(false); setHeld(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { setHeld(false); live.setPlaying(true); }, 1600);
  };
  const say = (rests: boolean) => (held ? (rests ? 'would stay where it is' : 'would move') : rests ? 'is at rest' : 'is moving');
  return (
    <Figure caption={<>
      Click the plot to put the whole in a state; a click close to either line snaps onto it. It is held there for a
      moment and then let go.
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        <b style={{ color: colA }}>Part A</b> (the variable x) {say(aRests)}. <b style={{ color: colB }}>Part B</b> (the variable y) {say(bRests)}.{' '}
        {!held && <b>{aRests && bRests ? 'The whole is at rest.' : 'The whole is not at rest.'}</b>}
      </span>
    </>}>
      <div ref={box}>
        <FieldPlane lines={trail} marker={[x, y]} xr={[-VETO_RANGE, VETO_RANGE]} yr={[-VETO_RANGE, VETO_RANGE]} xLabel="x, the variable of part A" yLabel="y, the variable of part B"
          onPick={pick} overlay={overlay}
          label={`Two joined parts. The whole is at x ${x.toFixed(1)}, y ${y.toFixed(1)}; part A ${say(aRests)}, part B ${say(bRests)}`} />
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 4. the diagram of the second feedback (S. 7/2 to 7/5)

const STAGES = [
  { label: 'Animal and environment', figure: '7/2/1', text: 'The kitten reacts to the fire, and the fire acts on the kitten. R is whatever in the kitten does the reacting. The two form one system, with feedback between them (S. 7/2).' },
  { label: 'Its ways of behaving', figure: '7/2/2', text: 'The kitten can react in more than one way. So R has parameters, S, and each value of S gives R one way of behaving. S acts on R and not on the environment (S. 7/2).' },
  { label: 'What must be kept within limits', figure: '7/3/1', text: 'The essential variables, drawn as a dial with two marks for the limits. In the hard case it is the environment that acts on them: the coal burns the kitten whatever the kitten may know about coals (S. 7/3).' },
  { label: 'The second feedback', figure: '7/5/1', text: 'Which way of behaving the kitten ends with depends on what its trials did to the essential variables. So the essential variables must act on S (S. 7/5). This arrow completes the diagram.' },
];

export function SecondFeedbackDiagram({ onSeen }: { onSeen?: (v: 'complete') => void }) {
  const [stage, setStage] = useState(0);
  const go = (k: number) => { setStage(k); if (k === 3) onSeen?.('complete'); };
  const on = (k: number) => (stage >= k ? 1 : 0.12), hot = (k: number) => (stage === k ? 'var(--accent)' : 'var(--text-primary)');
  const box = { fill: 'var(--surface-2)', strokeWidth: 1.5 }, text = { fontSize: 16, textAnchor: 'middle' as const, fill: 'var(--text-primary)' };
  return (
    <Figure caption={<>
      <span role="group" aria-label="Stage of the diagram" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
        {STAGES.map((s, k) => <button key={s.label} className="btn small" aria-pressed={stage === k} onClick={() => go(k)}>{k + 1}. {s.label}</button>)}
      </span>
      <span style={{ display: 'block', marginTop: 6 }} aria-live="polite">{STAGES[stage].text} This stage is Ashby's Figure {STAGES[stage].figure}.</span>
    </>}>
      <svg viewBox="0 0 440 250" role="img" style={{ width: '100%', maxWidth: 480, display: 'block', margin: '0 auto' }}
        aria-label={`Diagram of immediate effects, stage ${stage + 1} of 4: ${STAGES.slice(0, stage + 1).map((s) => s.label).join('; ')}`}>
        <defs>
          {['var(--text-primary)', 'var(--accent)'].map((c, k) => (
            <marker key={c} id={`xp-sf-arrow-${k}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill={c} /></marker>
          ))}
        </defs>
        <g opacity={on(0)}>
          <rect x="40" y="20" width="200" height="56" rx="6" {...box} stroke={hot(0)} />
          <text x="140" y="53" {...text}>Environment</text>
          <rect x="40" y="160" width="200" height="56" rx="6" {...box} stroke={hot(0)} />
          <text x="140" y="186" {...text}>R, the reacting part</text>
          <text x="140" y="204" {...text} fontSize={14} fill="var(--text-secondary)">of the organism</text>
          <line x1="105" y1="78" x2="105" y2="157" stroke={hot(0)} strokeWidth="1.5" markerEnd={`url(#xp-sf-arrow-${stage === 0 ? 1 : 0})`} />
          <line x1="175" y1="158" x2="175" y2="79" stroke={hot(0)} strokeWidth="1.5" markerEnd={`url(#xp-sf-arrow-${stage === 0 ? 1 : 0})`} />
        </g>
        <g opacity={on(1)}>
          <rect x="320" y="166" width="56" height="44" rx="6" {...box} stroke={hot(1)} />
          <text x="348" y="193" {...text}>S</text>
          <line x1="318" y1="188" x2="243" y2="188" stroke={hot(1)} strokeWidth="1.5" markerEnd={`url(#xp-sf-arrow-${stage === 1 ? 1 : 0})`} />
        </g>
        <g opacity={on(2)}>
          <circle cx="348" cy="48" r="30" {...box} stroke={hot(2)} />
          <line x1="348" y1="48" x2="358" y2="26" stroke={hot(2)} strokeWidth="2" />
          <line x1="331" y1="27" x2="335" y2="33" stroke={hot(2)} strokeWidth="2" />
          <line x1="365" y1="27" x2="361" y2="33" stroke={hot(2)} strokeWidth="2" />
          <text x="348" y="96" {...text} fontSize={14} fill="var(--text-secondary)">essential variables</text>
          <line x1="242" y1="48" x2="315" y2="48" stroke={hot(2)} strokeWidth="1.5" markerEnd={`url(#xp-sf-arrow-${stage === 2 ? 1 : 0})`} />
        </g>
        <g opacity={on(3)}>
          <line x1="348" y1="104" x2="348" y2="163" stroke={hot(3)} strokeWidth="3.5" markerEnd={`url(#xp-sf-arrow-${stage === 3 ? 1 : 0})`} />
        </g>
      </svg>
    </Figure>
  );
}

// ------------------------------------------------------------------ 5. the kitten with the second feedback (S. 7/5 to 7/11)

const WAY_NAME: Record<FireAnimal, string> = { 'kitten-reversed': 'moving the wrong way', 'kitten-still': 'taking no notice', cat: "the cat's way" };
const WAY_MARK: Record<FireAnimal, string> = { 'kitten-reversed': 'wrong way', 'kitten-still': 'no notice', cat: "cat's" };
const REST = catRestingDistance(FIRE);

interface KittenView { x: number; burning: number; coalHeat: number; coalAt: number; skin: number; way: FireAnimal; inside: boolean; changes: { t: number; way: FireAnimal }[]; n: number }
const kittenView = (k: LearningKitten): KittenView => ({
  x: k.s[0], burning: k.s[4], coalHeat: k.s[2], coalAt: k.s[3], skin: k.skin(), way: k.way, inside: k.inside(), changes: k.changes.slice(-16), n: k.changes.length,
});
const kittenChannels = (k: LearningKitten) => [Math.min(62, k.skin())];
// The kitten that moves the wrong way is put down a little off the cat's spot, so that it has somewhere to go
const newKitten = (seed: number, way: FireAnimal) => new LearningKitten(seed, way, way === 'kitten-reversed' ? REST + (seed % 2 ? 0.05 : -0.05) : REST);
const firstKitten = () => newKitten(1, 'kitten-reversed');

export function KittenFigure({ onSeen }: { onSeen?: (v: 'settled' | 'tested') => void }) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const [fire, setFire] = useState(FIRE.fire);
  const seed = useRef(1);
  const live = useLiveMachine({ make: firstKitten, view: kittenView, channels: kittenChannels, box, speed: 3, window: 60 });
  const v = live.view, last = v.changes.at(-1)?.t ?? 0;
  const settled = v.n > 0 && v.inside && live.time - last > 15;
  // When the reader last disturbed a kitten that had settled
  const disturbed = useRef<number | null>(null);
  useEffect(() => {
    if (settled && v.way === 'cat') onSeen?.('settled');
    if (settled && v.way === 'cat' && disturbed.current !== null && live.time - disturbed.current > 20 && last < disturbed.current) onSeen?.('tested');
  }, [settled, v.way, live.time, last, onSeen]);
  const good = theme.series[2], bad = theme.series[7], skinColor = theme.series[0];
  const { boxRef: sceneBox, canvasRef: sceneCanvas } = useCanvas(170, (ctx, w, h) => {
    drawHearth(ctx, theme, w, h, { x: v.x, burning: v.burning, coalHeat: v.coalHeat, coalAt: v.coalAt, small: true, inside: v.inside });
  }, [v.x, v.burning, v.coalHeat, v.coalAt, v.inside, theme]);
  const { boxRef: skinBox, canvasRef: skinCanvas } = useCanvas(210, (ctx, w, h) => {
    const t1 = Math.max(live.window, live.time), t0 = t1 - live.window, hst = live.hist;
    drawTraces(ctx, theme, w, h, [t0, t1], [10, 60], [{ t: hst.t, v: hst.s[0], color: skinColor, width: 2.4 }], {
      yLabel: 'skin temperature (°C)', xLabel: 'time (seconds)',
      bands: [{ from: SKIN_LIMITS[0], to: SKIN_LIMITS[1], color: withAlpha(good, 0.14) }],
    });
    // Each change of its way of behaving: a line, and what it changed to
    const x = linear(t0, t1, PAD.l, w - PAD.r);
    ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    v.changes.forEach((c, k) => {
      if (c.t < t0) return;
      ctx.strokeStyle = theme.text2; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(x(c.t), PAD.t); ctx.lineTo(x(c.t), h - PAD.b); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = theme.text2; ctx.fillText(WAY_MARK[c.way], Math.min(x(c.t) + 3, w - PAD.r - 44), PAD.t + 3 + (k % 3) * 13);
    });
  }, [live.time, live.hist, v.changes, theme, skinColor, good]);
  const begin = (way: FireAnimal) => { seed.current += 1; disturbed.current = null; setFire(FIRE.fire); live.reset(newKitten(seed.current, way)); live.setPlaying(true); };
  const disturb = () => { if (settled) disturbed.current = live.time; live.setPlaying(true); };
  return (
    <Figure wide caption={<>
      <span role="group" aria-label="Start again" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', verticalAlign: 'middle' }}>
        Start again with a kitten that begins by
        <button className="btn small" onClick={() => begin('kitten-reversed')}>moving the wrong way</button>
        <button className="btn small" onClick={() => begin('kitten-still')}>taking no notice</button>
      </span>{' '}
      The fire is being kept at size <Scrub value={fire} onChange={(f) => { setFire(f); live.act((k) => { k.fire = f; }); disturb(); }} min={10} max={80} step={1} digits={0} label="size of the fire" />.{' '}
      <button className="btn small" onClick={() => { live.act((k) => k.coal()); disturb(); }}>A coal falls out beside it</button>{' '}
      <button className="btn small" onClick={() => live.setPlaying(!live.playing)}>{live.playing ? '❚❚ Pause' : '▶ Play'}</button>
      <span style={{ display: 'block', marginTop: 4 }} aria-live="polite">
        Its way of behaving is now <b>{WAY_NAME[v.way]}</b>, after {v.n} change{v.n === 1 ? '' : 's'}. Skin temperature{' '}
        <b className="num">{v.skin > 60 ? 'over 60' : v.skin.toFixed(0)}°</b>:{' '}
        <b style={{ color: v.inside ? good : bad }}>{v.inside ? 'within its limits' : v.skin >= SKIN_LIMITS[1] ? 'burning' : 'chilled'}</b>.
      </span>
    </>}>
      <div ref={box} className="xp-fig-grid">
        <div>
          <h3 className="xp-panel-title">The hearth</h3>
          <div ref={sceneBox} className="canvas-box">
            <canvas ref={sceneCanvas} role="img" aria-label={`A kitten sitting ${v.x.toFixed(1)} metres from a fire of size ${v.burning.toFixed(0)}, ${WAY_NAME[v.way]}`} />
          </div>
          <p className="xp-panel-caption"><span>The green strip is where its skin would be neither burned nor chilled.</span></p>
        </div>
        <div>
          <h3 className="xp-panel-title">Its skin temperature, and each change of S</h3>
          <div ref={skinBox} className="canvas-box">
            <canvas ref={skinCanvas} role="img" aria-label={`Skin temperature against time, now ${v.skin.toFixed(0)} degrees, with a line at each of the ${v.n} changes of the kitten's way of behaving`} />
          </div>
          <p className="xp-panel-caption"><span>A dashed line marks each change of S, with the way of behaving it changed to. The shaded band is the range in which the skin comes to no harm.</span></p>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 6. the same variable on two time-scales (S. 7/15, Figure 7/15/1)

export function TimeScaleFigure({ onSeen }: { onSeen?: (v: 'step') => void }) {
  const theme = useTheme();
  const [span, setSpan] = useState(2);
  useEffect(() => { if (span >= 60) onSeen?.('step'); }, [span, onSeen]);
  const color = theme.series[0];
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const x = linear(-span, span, PAD.l, w - PAD.r), y = linear(-1.25, 1.25, h - PAD.b, PAD.t);
    frame(ctx, theme, w, h, x, y, [-span, span], [-1.25, 1.25], 'time t', 'x');
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    polyline(ctx, Array.from({ length: 401 }, (_, k): [number, number] => { const t = -span + (k * 2 * span) / 400; return [x(t), y(Math.tanh(t))]; })); ctx.stroke();
  }, [span, theme, color]);
  return (
    <Figure caption={<>
      The variable x = tanh t, watched from t = −{span} to t = +{span}. Half-width of the stretch of time shown:{' '}
      <Scrub value={span} onChange={setSpan} min={2} max={100} step={1} digits={0} label="half-width of the stretch of time shown" />.
    </>}>
      <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`The curve x equals tanh t from t = minus ${span} to plus ${span}: ${span < 10 ? 'a smooth rise' : span < 40 ? 'a steep rise between two flat stretches' : 'all but a jump from one constant value to another'}`} /></div>
    </Figure>
  );
}
