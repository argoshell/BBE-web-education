// Figures for "Meeting at different speeds": a perceptual crossing pair this site evolved on the model of Severino, Winkler
// & Barwich (2025), and what happens when one of the two lives faster or slower (src/sim/analysis/timescale.ts).

import { useMemo, useState, type ReactNode } from 'react';
import { TS_OBJECTS, TS_RING, TS_SHADOW } from '../../../sim/agents/timescale/body';
import type { TsRestPoint } from '../../../sim/analysis/timescale';
import data from '../../../sim/analysis/timescaleData.json';
import { useCanvas } from '../../hooks/useCanvas';
import { useJob } from '../../hooks/useJob';
import { drawXAxis, drawYTicks, linear, niceTicks } from '../../plot';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { PAD, polyline } from '../ctrnn/draw';
import { Figure, Goal, Scrub } from '../widgets';

type Lin = ReturnType<typeof linear>;
type Draw = (ctx: CanvasRenderingContext2D, x: Lin, y: Lin, theme: Theme, w: number, h: number) => void;

/** A framed plot with ticks and labels; `draw` paints inside it (clipped). */
function Plot({ height, xr, yr, xLabel, yLabel, label, draw, deps, flipY = false }: {
  height: number; xr: [number, number]; yr: [number, number]; xLabel: string; yLabel: string; label: string; draw: Draw; deps: unknown[]; flipY?: boolean;
}) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(height, (ctx, w, h) => {
    const x = linear(xr[0], xr[1], PAD.l, w - PAD.r), y = flipY ? linear(yr[0], yr[1], PAD.t, h - PAD.b) : linear(yr[0], yr[1], h - PAD.b, PAD.t);
    ctx.fillStyle = theme.surface2; ctx.fillRect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b);
    drawYTicks(ctx, y, PAD.l - 4, niceTicks(yr[0], yr[1], 5), theme.grid, theme.muted, PAD.l, w - PAD.r);
    drawXAxis(ctx, x, h - PAD.b, PAD.l, w - PAD.r, niceTicks(xr[0], xr[1], w < 420 ? 4 : 6), theme.axis, theme.muted, xLabel);
    ctx.save(); ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.translate(11, (PAD.t + h - PAD.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(yLabel, 0, 0); ctx.restore();
    ctx.save(); ctx.beginPath(); ctx.rect(PAD.l, PAD.t, w - PAD.l - PAD.r, h - PAD.t - PAD.b); ctx.clip();
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    draw(ctx, x, y, theme, w, h);
    ctx.restore();
  }, [theme, xr[0], xr[1], yr[0], yr[1], ...deps]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

const waiting: Draw = (ctx, _x, _y, theme) => { ctx.fillStyle = theme.muted; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillText('computing…', PAD.l + 8, PAD.t + 16); };
const line = (ctx: CanvasRenderingContext2D, x: Lin, y: Lin, xs: ArrayLike<number>, ys: ArrayLike<number>, color: string, width = 2, dash: number[] = [], from = 0, to = xs.length) => {
  const pts: [number, number][] = [];
  for (let k = from; k < to; k++) pts.push([x(xs[k]), y(ys[k])]);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); polyline(ctx, pts); ctx.stroke(); ctx.setLineDash([]);
};
const zero = (ctx: CanvasRenderingContext2D, x: Lin, y: Lin, theme: Theme, xr: [number, number], at = 0) => { ctx.strokeStyle = theme.axis; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x(xr[0]), y(at)); ctx.lineTo(x(xr[1]), y(at)); ctx.stroke(); };
const Key = ({ items }: { items: [string, string, boolean?][] }) => (
  <span className="xp-legend">{items.map(([label, color, dashed]) => <span key={label}><i style={dashed ? { background: 'none', borderTop: `2px dashed ${color}`, height: 0 } : { background: color }} />{label}</span>)}</span>
);
const times = (r: number) => (r >= 1 ? `${Number(r.toFixed(2))} times as fast` : `${Number((1 / r).toFixed(2))} times slower`);
const pace = (r: number) => (Math.abs(r - 1) < 1e-9 ? 'at the same pace' : times(r));

/** A slider over paces from 8 times slower to 8 times as fast, in equal ratios. */
function PaceSlider({ exp, onChange, label }: { exp: number; onChange: (e: number) => void; label: string }) {
  const theme = useTheme();
  return <input type="range" min={-3} max={3} step={0.125} value={exp} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} aria-valuetext={pace(2 ** exp)} style={{ width: 170, verticalAlign: 'middle', accentColor: theme.accent }} />;
}

// ------------------------------------------------------------------ 0. the whole world

/** Positions round the ring against time, breaking each curve where it wraps. */
function ringLine(ctx: CanvasRenderingContext2D, x: Lin, y: Lin, pos: number[], t: number[], shift: number, color: string, width: number, dash: number[] = []) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash); ctx.beginPath();
  let prev = NaN;
  for (let k = 0; k < pos.length; k++) {
    const p = (pos[k] + shift) % TS_RING;
    if (Number.isNaN(prev) || Math.abs(p - prev) > TS_RING / 2) ctx.moveTo(x(p), y(t[k])); else ctx.lineTo(x(p), y(t[k]));
    prev = p;
  }
  ctx.stroke(); ctx.setLineDash([]);
}

const ENDS = ['nothing', 'its partner', 'its partner’s shadow', 'its fixed object'];

export function WorldFigure() {
  const theme = useTheme();
  const [exp, setExp] = useState(0);
  const rate = 2 ** exp;
  const job = useJob('timescale.world', useMemo(() => ({ rate }), [rate]));
  const d = job.value, A = theme.series[0], B = theme.series[1];
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        The second agent lives <PaceSlider exp={exp} onChange={setExp} label="pace of the second agent" /> <b>{pace(rate)}</b>{Math.abs(exp) < 1e-9 ? ' as the first' : ' than the first, brain and body'}.{' '}
        <button className="btn small" onClick={() => setExp(0)}>Same pace</button>
      </span>
      {d && <span className="xp-readout" aria-live="polite">
        {d.together ? <>They end the run <b>together</b>.</> : <>They end the run <b>apart</b>: the first agent is with {ENDS[d.ends[0]]}, the second with {ENDS[d.ends[1]]}.</>}
      </span>}
      <Key items={[['first agent', A], ['first agent’s shadow', A, true], ['second agent', B], ['second agent’s shadow', B, true], ['fixed objects', theme.text2]]} />
      <span>Each curve shows where something is on the ring as time runs down the page. The ring’s two ends are the same place, so a curve that leaves one side comes back on the other.</span>
    </div>}>
      <Plot height={430} xr={[0, TS_RING]} yr={[0, 700]} flipY xLabel="place on the ring" yLabel="time" label="Where the two agents, their shadows and the fixed objects are on the ring over time" deps={[d]}
        draw={(ctx, x, y, th) => {
          if (!d) return waiting(ctx, x, y, th, 0, 0);
          TS_OBJECTS.forEach((o, a) => { ctx.strokeStyle = withAlpha(a ? B : A, 0.45); ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x(o), y(0)); ctx.lineTo(x(o), y(700)); ctx.stroke(); ctx.strokeStyle = th.text2; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x(o), y(0)); ctx.lineTo(x(o), y(700)); ctx.stroke(); });
          ringLine(ctx, x, y, d.x[0], d.t, TS_SHADOW, A, 1.5, [5, 4]);
          ringLine(ctx, x, y, d.x[1], d.t, TS_SHADOW, B, 1.5, [5, 4]);
          ringLine(ctx, x, y, d.x[0], d.t, 0, A, 2.5);
          ringLine(ctx, x, y, d.x[1], d.t, 0, B, 2.5);
        }} />
    </Figure>
  );
}

// ------------------------------------------------------------------ shared: the path over the equilibria

const REST_ARGS = { pair: 0 } as const;
function useRest() { return useJob('timescale.rest', REST_ARGS).value; }

function restPoints(ctx: CanvasRenderingContext2D, x: Lin, y: Lin, theme: Theme, rest: TsRestPoint[]) {
  for (const e of rest) {
    ctx.beginPath(); ctx.arc(x(e.s), y(e.v), e.stable ? 2.2 : 1.3, 0, 2 * Math.PI);
    ctx.fillStyle = e.stable ? theme.text2 : withAlpha(theme.text2, 0.45); ctx.fill();
  }
}

function PathPanel({ s, v, from, to, label }: { s: number[] | undefined; v: number[] | undefined; from: number; to: number; label: string }) {
  const rest = useRest();
  return <Plot height={250} xr={[-0.04, 1.04]} yr={[-0.5, 0.75]} xLabel="what the sensor reads" yLabel="speed forward" label={label} deps={[s, v, from, to, rest]}
    draw={(ctx, x, y, th) => {
      zero(ctx, x, y, th, [-0.04, 1.04]);
      if (!rest) return waiting(ctx, x, y, th, 0, 0);
      restPoints(ctx, x, y, th, rest.whole);
      for (const e of rest.fast) { ctx.beginPath(); ctx.arc(x(e.s), y(e.v), 2.2, 0, 2 * Math.PI); ctx.fillStyle = th.series[6]; ctx.fill(); }
      if (!s || !v) return;
      line(ctx, x, y, s, v, th.series[0], 2, [], from, to);
      ctx.beginPath(); ctx.arc(x(s[to - 1]), y(v[to - 1]), 4, 0, 2 * Math.PI); ctx.fillStyle = th.series[0]; ctx.fill();
    }} />;
}

const PATH_NOTE = 'Gray dots: the speed at which the whole circuit would rest if its sensor were held at that reading (heavy: stable; light: unstable; a faster set lies off the top). Purple dots: the same with the slow neuron held off, where touches keep it.';

// ------------------------------------------------------------------ 1. the rhythm that keeps them together

export function RhythmFigure() {
  const theme = useTheme();
  const job = useJob('timescale.pair', useMemo(() => ({ brain: 1, body: 1 }), []));
  const d = job.value;
  const t0 = d ? Math.floor(d.met) - 10 : 0, xr: [number, number] = [t0, t0 + 130];
  const [a, b] = d ? [d.t.findIndex((t) => t >= t0 + 60), d.t.findIndex((t) => t >= t0 + 130)] : [0, 0];
  return (
    <Figure wide caption={<div className="xf-cap">
      <span>Two agents at the same pace meet with nothing else on the ring. Both do the same thing at the same moment, so one agent’s traces stand for both.</span>
    </div>}>
      <div className="xp-fig-grid three">
        <div>
          <h3 className="xp-panel-title">The gap between them</h3>
          <Plot height={250} xr={xr} yr={[-3, 6]} xLabel="time" yLabel="gap" label="The gap between the two agents over time: it closes, passes zero and then swings between about a fifth and one and a half" deps={[d]}
            draw={(ctx, x, y, th) => {
              if (!d) return waiting(ctx, x, y, th, 0, 0);
              ctx.fillStyle = withAlpha(th.series[2], 0.16); ctx.fillRect(x(xr[0]), y(1), x(xr[1]) - x(xr[0]), y(-1) - y(1));
              zero(ctx, x, y, th, xr);
              line(ctx, x, y, d.t, d.gap, th.text, 2);
            }} />
          <div className="xp-panel-caption"><span>How far the second agent is ahead of the first. Below zero, they have passed through each other. In the green band each is within the other’s reach.</span></div>
        </div>
        <div>
          <h3 className="xp-panel-title">What one agent feels and does</h3>
          <Plot height={250} xr={xr} yr={[-0.15, 1.05]} xLabel="time" yLabel="" label="One agent’s sensor reading, third neuron and speed over the same time" deps={[d]}
            draw={(ctx, x, y, th) => {
              if (!d) return waiting(ctx, x, y, th, 0, 0);
              zero(ctx, x, y, th, xr);
              line(ctx, x, y, d.t, d.s[0], th.series[0], 2);
              line(ctx, x, y, d.t, d.n3[0], th.series[3], 2);
              line(ctx, x, y, d.t, d.v[0], th.text, 1.5, [4, 3]);
            }} />
          <div className="xp-panel-caption"><Key items={[['sensor', theme.series[0]], ['third neuron', theme.series[3]], ['speed forward', theme.text, true]]} /></div>
        </div>
        <div>
          <h3 className="xp-panel-title">Its path over the equilibria</h3>
          <PathPanel s={d?.s[0]} v={d?.v[0]} from={a} to={b} label="The agent’s speed against its sensor reading during the rhythm, drawn over the speeds at which the circuit would rest for each reading" />
          <div className="xp-panel-caption"><span>{PATH_NOTE} Blue: the agent’s speed against what its sensor reads, over two and a half turns of the rhythm.</span></div>
        </div>
      </div>
    </Figure>
  );
}

// ------------------------------------------------------------------ 2. a thing that answers

function Strip({ values, label, at, cells }: { values: number[]; label: string; at: number; cells: (i: number) => { color: string; title: string } }) {
  const theme = useTheme();
  return (
    <div className="xp-strip" role="img" aria-label={label} style={{ gridTemplateColumns: `repeat(${values.length}, minmax(0, 1fr))` }}>
      {values.map((_, i) => { const c = cells(i); return <span key={i} title={c.title} style={{ background: c.color, outline: i === at ? `2px solid ${theme.text}` : undefined, zIndex: i === at ? 1 : undefined }} />; })}
    </div>
  );
}

const HELD = (theme: Theme) => withAlpha(theme.series[2], 0.75), LOST = (theme: Theme) => withAlpha(theme.series[4], 0.6);
const FIRST_STAY = data.answers[data.stays.indexOf(true)];

export function AnswerFigure() {
  const theme = useTheme();
  const [answer, setAnswer] = useState(0);
  const [moving, setMoving] = useState(false);
  const [found, setFound] = useState(false);
  const job = useJob('timescale.solo', useMemo(() => ({ answer, drift: moving ? 0.59 : 0 }), [answer, moving]), {
    onResult: (r, a) => { if (r.stays && !a.drift && Math.abs(a.answer - FIRST_STAY) < 1e-6) setFound(true); },
  });
  const d = job.value;
  const at = Math.round(answer * 20);
  const xr: [number, number] = [0, 200], to = d ? d.t.findIndex((t) => t >= 200) : 0;
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          For every step the agent takes, the thing takes <Scrub value={answer} min={0} max={2} step={0.05} digits={2} label="how much the thing answers" onChange={setAnswer} /> of
          a step the opposite way.{' '}
          <button className="btn small" aria-pressed={answer === 0 && !moving} onClick={() => { setAnswer(0); setMoving(false); }}>A fixed object</button>{' '}
          <button className="btn small" aria-pressed={answer === 1 && !moving} onClick={() => { setAnswer(1); setMoving(false); }}>A mirror partner</button>{' '}
          <label><input type="checkbox" checked={moving} onChange={(e) => setMoving(e.target.checked)} /> it also keeps moving past, as a shadow does</label>
        </span>
        {d && <span className="xp-readout" aria-live="polite">
          {d.stays ? <>The agent <b>stays</b> with it: {d.contacts} touches so far.</> : <>The agent <b>leaves</b> after {d.contacts} touch{d.contacts === 1 ? '' : 'es'}, {d.held.toFixed(0)} time units after reaching it.</>}
        </span>}
      </div>}>
        <div className="xp-fig-grid">
          <div>
            <h3 className="xp-panel-title">Agent and thing</h3>
            <Plot height={250} xr={xr} yr={[-5, 45]} xLabel="time" yLabel="place" label="Where the agent and the thing are over time" deps={[d]}
              draw={(ctx, x, y, th) => {
                if (!d) return waiting(ctx, x, y, th, 0, 0);
                line(ctx, x, y, d.t, d.thing, th.text2, 2, [5, 4], 0, to);
                line(ctx, x, y, d.t, d.x, th.series[0], 2.5, [], 0, to);
              }} />
            <div className="xp-panel-caption"><Key items={[['agent', theme.series[0]], ['thing', theme.text2, true]]} /></div>
          </div>
          <div>
            <h3 className="xp-panel-title">Its path over the equilibria</h3>
            <PathPanel s={d?.s} v={d?.v} from={d ? Math.max(0, d.t.findIndex((t) => t >= d.met - 5)) : 0} to={to} label="The agent’s speed against its sensor reading from its first touch on, over the speeds at which the circuit would rest" />
            <div className="xp-panel-caption"><span>{PATH_NOTE} Blue: the agent from its first touch on.</span></div>
          </div>
        </div>
        <h3 className="xp-panel-title" style={{ marginTop: 14 }}>Across answers</h3>
        <Strip values={data.answers} at={moving ? -1 : at} label="For each answer from 0 to 2, whether the agent stays with the thing"
          cells={(i) => ({ color: data.stays[i] ? HELD(theme) : LOST(theme), title: `answer ${data.answers[i]}: ${data.stays[i] ? 'stays' : `leaves after ${data.held[i]}`}` })} />
        <div className="xp-panel-caption"><span>Each cell is one answer, from 0 at one end to 2 at the other, for a thing that does not move on by itself. Green: the agent stays; pink: it leaves. The outlined cell is the answer chosen.</span></div>
      </Figure>
      <Goal done={found} hint="A fixed object answers nothing and a mirror partner answers 1. Start between them and work down.">Find the smallest answer that keeps the agent with the thing.</Goal>
    </>
  );
}

// ------------------------------------------------------------------ 3. how far apart

type Kind = 'both' | 'brain' | 'body';
const KIND_LABEL: Record<Kind, string> = { both: 'Brain and body', brain: 'Brain only', body: 'Body only' };
const share = (theme: Theme, n: number) => (n === 12 ? HELD(theme) : n === 0 ? LOST(theme) : withAlpha(theme.series[2], 0.3));

export function PaceFigure({ kinds = false }: { kinds?: boolean }) {
  const theme = useTheme();
  const [exp, setExp] = useState(0);
  const [kind, setKind] = useState<Kind>('both');
  const [edge, setEdge] = useState(false);
  const rate = 2 ** exp;
  const args = useMemo(() => ({ brain: kind === 'body' ? 1 : rate, body: kind === 'brain' ? 1 : rate }), [rate, kind]);
  const job = useJob('timescale.pair', args, { onResult: (r, a) => { if (r.together && a.brain === 0.5 && a.body === 0.5) setEdge(true); } });
  const d = job.value, at = Math.round((exp + 3) * 8);
  const rows: Kind[] = kinds ? ['both', 'brain', 'body'] : ['both'];
  const what = kind === 'both' ? 'lives' : kind === 'brain' ? 'thinks' : 'moves';
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          The second agent {what} <PaceSlider exp={exp} onChange={setExp} label="pace of the second agent" /> <b>{pace(rate)}</b>{Math.abs(exp) < 1e-9 ? ' as the first' : ' than the first'}.
          {kinds && <>{' '}What changes pace: {(['both', 'brain', 'body'] as Kind[]).map((k) => <span key={k}><button className="btn small" aria-pressed={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k].toLowerCase()}</button>{' '}</span>)}</>}
        </span>
        {d && <span className="xp-readout" aria-live="polite">{d.together ? <>This pair ends <b>together</b>.</> : <>This pair ends <b>apart</b>.</>}</span>}
      </div>}>
        <h3 className="xp-panel-title">This pair</h3>
        <Plot height={230} xr={[0, 600]} yr={[-12, 12]} xLabel="time" yLabel="gap" label="The gap between the two agents over time at the chosen pace" deps={[d]}
          draw={(ctx, x, y, th) => {
            if (!d) return waiting(ctx, x, y, th, 0, 0);
            ctx.fillStyle = withAlpha(th.series[2], 0.16); ctx.fillRect(x(0), y(2), x(600) - x(0), y(-2) - y(2));
            zero(ctx, x, y, th, [0, 600]);
            // Broken where the gap passes half way round the ring and changes sign
            let from = 0;
            for (let k = 1; k <= d.gap.length; k++) if (k === d.gap.length || Math.abs(d.gap[k] - d.gap[k - 1]) > 100) { line(ctx, x, y, d.t, d.gap, th.text, 2, [], from, k); from = k; }
          }} />
        <div className="xp-panel-caption"><span>The gap between the two, starting 100 apart with nothing else on the ring. A pair that stays in the green band is together.</span></div>
        <h3 className="xp-panel-title" style={{ marginTop: 14 }}>Across paces</h3>
        <div className="xp-strips">
          {rows.map((k) => (
            <div key={k}>
              {kinds && <div className="xp-strip-label">{KIND_LABEL[k]}</div>}
              <Strip values={data.rates} at={k === kind ? at : -1} label={`${KIND_LABEL[k]}: at each pace from 8 times slower to 8 times as fast, how many of 12 pairs end together`}
                cells={(i) => ({ color: share(theme, data[k][i]), title: `${pace(data.rates[i])}: ${data[k][i]} of 12 end together` })} />
            </div>
          ))}
        </div>
        <div className="xp-panel-caption"><span>Each cell is one pace for the second agent, from 8 times slower at one end, through the same pace in the middle, to 8 times as fast at the other. Green: all 12 pairs tried (from different starting gaps) end together; pink: none; pale green: some. The outlined cell is the pace chosen.</span></div>
      </Figure>
      {!kinds && <Goal done={edge} hint="Move the slider toward slower one notch at a time and watch the readout.">Find the slowest partner the first agent still ends up with.</Goal>}
    </>
  );
}

// ------------------------------------------------------------------ 4. mistaken for what

function Touch({ title, t, s, children }: { title: string; t: number[] | undefined; s: number[] | undefined; children: ReactNode }) {
  const k0 = s ? s.findIndex((v) => v > 0.5) : -1, t0 = t && k0 >= 0 ? t[k0] - 5 : 0;
  const shifted = useMemo(() => (t ? t.map((v) => v - t0) : undefined), [t, t0]);
  return (
    <div>
      <h3 className="xp-panel-title">{title}</h3>
      <Plot height={150} xr={[0, 120]} yr={[-0.05, 1.05]} xLabel="time from first touch" yLabel="sensor" label={`${title}: what the agent’s sensor reads from its first touch on`} deps={[shifted, s]}
        draw={(ctx, x, y, th) => { if (!shifted || !s) return waiting(ctx, x, y, th, 0, 0); line(ctx, x, y, shifted, s, th.series[0], 2); }} />
      <div className="xp-panel-caption"><span className="xp-readout">{children}</span></div>
    </div>
  );
}

const touching = (t: number[] | undefined, s: number[] | undefined) => {
  if (!t || !s) return null;
  const a = s.findIndex((v) => v > 0.5);
  let time = 0, n = 0, was = false;
  for (let k = Math.max(0, a); k < s.length && t[k] < t[a] + 115; k++) { const on = s[k] > 0.5; if (on) time += t[1] - t[0]; if (on && !was) n++; was = on; }
  return <><b>{n}</b> touch{n === 1 ? '' : 'es'}, <b>{time.toFixed(0)}</b> time units in touch</>;
};

export function MistakenFigure() {
  const object = useJob('timescale.solo', useMemo(() => ({ answer: 0, drift: 0 }), [])).value;
  const shadow = useJob('timescale.solo', useMemo(() => ({ answer: 0, drift: 0.59 }), [])).value;
  const slow = useJob('timescale.pair', useMemo(() => ({ brain: 0.25, body: 0.25 }), [])).value;
  const fast = useJob('timescale.pair', useMemo(() => ({ brain: 4, body: 4 }), [])).value;
  const same = useJob('timescale.pair', useMemo(() => ({ brain: 1, body: 1 }), [])).value;
  return (
    <Figure wide caption="What the unchanged agent’s sensor reads in its first meeting with each of five things, lined up at the first touch. A reading near 1 is a full touch.">
      <div className="xp-fig-grid three">
        <Touch title="A fixed object" t={object?.t} s={object?.s}>{touching(object?.t, object?.s)}</Touch>
        <Touch title="A partner four times slower" t={slow?.t} s={slow?.s[0]}>{touching(slow?.t, slow?.s[0])}</Touch>
        <Touch title="A partner at its own pace" t={same?.t} s={same?.s[0]}>{touching(same?.t, same?.s[0])}</Touch>
        <Touch title="A partner four times as fast" t={fast?.t} s={fast?.s[0]}>{touching(fast?.t, fast?.s[0])}</Touch>
        <Touch title="A shadow" t={shadow?.t} s={shadow?.s}>{touching(shadow?.t, shadow?.s)}</Touch>
      </div>
    </Figure>
  );
}
