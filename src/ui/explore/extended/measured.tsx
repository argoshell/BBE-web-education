// The measured sections of the extended homeostatic adaptation explorable: the paper's Figures 1 to 3 for the robots
// evolved for this page (scripts/evolve-extended.ts, scripts/extended-experiments.ts).

import type { ReactNode } from 'react';
import type { Condition } from '../../../sim/agents/extended/model';
import { useCanvas } from '../../hooks/useCanvas';
import { drawYTicks, linear, niceTicks } from '../../plot';
import { useTheme, type Theme } from '../../theme';
import { Section } from '../Article';
import { Figure } from '../widgets';
import { fmtInt } from '../homeostatic/homeoDraw';
import { CONDITION_ORDER, CONDITION_TITLES, MEASURED, inWords, summary, type RunResult } from './extData';

type Ctx = CanvasRenderingContext2D;
const font = (px: number, weight = '') => `${weight ? weight + ' ' : ''}${px}px system-ui, sans-serif`;
const L = 40, R = 10, TOP = 10, BOTTOM = 32;

/** Condition colors: categorical slots used only for conditions on this page's measured figures. */
const condColor = (theme: Theme, c: Condition) => theme.series[CONDITION_ORDER.indexOf(c) === 0 ? 0 : CONDITION_ORDER.indexOf(c) === 1 ? 2 : 4];

function axes(ctx: Ctx, theme: Theme, w: number, h: number, x1: number, xLabel: string, yTicks: number[], yMax: number) {
  const x = linear(0, x1, L, w - R), y = linear(0, yMax, h - BOTTOM, TOP);
  ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
  drawYTicks(ctx, y, L - 4, yTicks, theme.grid, theme.muted, L, w - R);
  ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  // Tick labels centred on their ticks, but kept inside the canvas.
  for (const t of niceTicks(0, x1, Math.max(2, Math.floor((w - L - R) / 70)))) { const label = fmtInt(t); ctx.fillText(label, Math.min(x(t), w - 1 - ctx.measureText(label).width / 2), h - BOTTOM + 4); }
  ctx.textAlign = 'right'; ctx.fillText(xLabel, w - R, h - BOTTOM + 17);
  return { x, y };
}

/** Best fitness per generation, the mean over each condition's runs (the paper's Figure 1). */
function FitnessPlot() {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas(220, (ctx, w, h) => {
    const gens = MEASURED.gens, { x, y } = axes(ctx, theme, w, h, gens, 'generation', [0, 0.25, 0.5, 0.75, 1], 1);
    for (const c of CONDITION_ORDER) {
      const curve = MEASURED.fitness[c];
      ctx.strokeStyle = condColor(theme, c); ctx.lineWidth = 2; ctx.beginPath();
      curve.forEach((v, i) => { const px = x(i * MEASURED.fitnessEvery), py = y(v); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke();
    }
  }, [theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Best fitness per generation, averaged over the runs of each condition" /></div>;
}

interface DotRow { condition: Condition; values: number[]; note?: string }
const RAD = 4.5, ROW_LABEL = 17, ROW_PAD = 8, DL = 16, DR = 16;

/** Where the dots of each row go: one row per condition, one dot per run at its value, and dots that would overlap
 *  moved up or down out of each other's way (a beeswarm). */
function dotLayout(rows: DotRow[], w: number) {
  const x = linear(0, 1, DL, w - DR);
  let top = TOP;
  const placed = rows.map((row) => {
    const dots: { px: number; dy: number }[] = [];
    for (const v of [...row.values].sort((a, b) => a - b)) {
      const px = x(v);
      for (let k = 0; ; k++) {
        const dy = k === 0 ? 0 : (k % 2 ? -1 : 1) * Math.ceil(k / 2) * (2 * RAD + 1);
        if (dots.every((d) => Math.hypot(d.px - px, d.dy - dy) >= 2 * RAD + 0.5)) { dots.push({ px, dy }); break; }
      }
    }
    const span = Math.max(0, ...dots.map((d) => Math.abs(d.dy)));
    const h = ROW_LABEL + 2 * (span + RAD) + ROW_PAD;
    const r = { row, dots, top, mid: top + ROW_LABEL + span + RAD + ROW_PAD / 2, h };
    top += h;
    return r;
  });
  return { x, rows: placed, height: top + BOTTOM };
}

/** One row of dots per condition, one dot per run, on a scale from 0 to 1. */
function DotRows({ rows, ticks, fmt, xLabel, label }: { rows: DotRow[]; ticks: number[]; fmt: (v: number) => string; xLabel: string; label: string }) {
  const theme = useTheme();
  const { boxRef, canvasRef } = useCanvas((w) => dotLayout(rows, w).height, (ctx, w, h) => {
    const { x, rows: placed } = dotLayout(rows, w);
    ctx.fillStyle = theme.surface2; ctx.fillRect(DL, TOP, w - DL - DR, h - TOP - BOTTOM);
    ctx.strokeStyle = theme.grid; ctx.lineWidth = 1;
    for (const t of ticks) { ctx.beginPath(); ctx.moveTo(Math.round(x(t)) + 0.5, TOP); ctx.lineTo(Math.round(x(t)) + 0.5, h - BOTTOM); ctx.stroke(); }
    placed.forEach((p, i) => {
      if (i) { ctx.strokeStyle = theme.grid; ctx.beginPath(); ctx.moveTo(DL, Math.round(p.top) + 0.5); ctx.lineTo(w - DR, Math.round(p.top) + 0.5); ctx.stroke(); }
      const color = condColor(theme, p.row.condition);
      ctx.textAlign = 'left'; ctx.textBaseline = 'top';
      ctx.font = font(11, '600'); ctx.fillStyle = color;
      const title = CONDITION_TITLES[p.row.condition];
      ctx.fillText(title, DL + 6, p.top + 4);
      if (p.row.note) { const tw = ctx.measureText(title).width; ctx.font = font(11); ctx.fillStyle = theme.muted; ctx.fillText(p.row.note, DL + 6 + tw + 6, p.top + 4); }
      ctx.fillStyle = color; ctx.strokeStyle = theme.surface2; ctx.lineWidth = 1;
      for (const d of p.dots) { ctx.beginPath(); ctx.arc(d.px, p.mid + d.dy, RAD, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
    });
    ctx.fillStyle = theme.muted; ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of ticks) ctx.fillText(fmt(t), x(t), h - BOTTOM + 4);
    ctx.textAlign = 'right'; ctx.fillText(xLabel, w - DR, h - BOTTOM + 17);
  }, [theme, rows]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={label} /></div>;
}

/** One condition's robot from 100 random initial weights: time within 30 and homeostasis per trial (Figure 2). */
function InitPlot({ condition }: { condition: Condition }) {
  const theme = useTheme();
  const d = MEASURED.init[condition];
  const { boxRef, canvasRef } = useCanvas(170, (ctx, w, h) => {
    const n = d.near.length, { x, y } = axes(ctx, theme, w, h, n, 'trial', [0, 0.5, 1], 1);
    const line = (v: number[], color: string, dash: number[]) => {
      ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.setLineDash(dash); ctx.beginPath();
      v.forEach((p, i) => { const px = x(i + 0.5), py = y(p); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.stroke(); ctx.setLineDash([]);
    };
    line(d.homeo, theme.text2, [4, 3]);
    line(d.near, condColor(theme, condition), []);
  }, [theme, d]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label={`${CONDITION_TITLES[condition]}: time near the light and homeostasis in 100 trials from random initial weights`} /></div>;
}

const byCondition = <T,>(f: (rs: RunResult[]) => T) => CONDITION_ORDER.map((c) => f(MEASURED.runs.filter((r) => r.condition === c)));

/** Each run's best robot evaluated afresh: the mean fitness of new evaluations. */
const FRESH_ROWS: DotRow[] = byCondition((rs) => ({ condition: rs[0].condition, values: rs.map((r) => r.fresh) }));

/** Each run's success rate after the diagonal swap (the paper's Figure 3), of the trials in which it first adapted. */
/** Each run's best robot from 100 random initial weights: the share of trials near the light more than half the time. */
const INIT_ROWS: DotRow[] = byCondition((rs) => ({ condition: rs[0].condition, values: rs.map((r) => r.initGood / r.initTrials) }));

const SWAP_ROWS: DotRow[] = byCondition((rs) => {
  const never = rs.filter((r) => !r.adapted).length;
  return { condition: rs[0].condition, values: rs.filter((r) => r.adapted).map((r) => r.recovered / r.adapted), note: never ? `(${never === 1 ? 'one run' : `${never} runs`} never adapted)` : undefined };
});

const pctTick = (v: number) => `${Math.round(100 * v)}%`;
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function MeasuredSections({ n, children }: { n: number; children?: ReactNode }) {
  const theme = useTheme();
  const s = summary();
  const key = <>{CONDITION_ORDER.map((c, i) => <span key={c}>{i ? '; ' : ''}<b style={{ color: condColor(theme, c) }}>{CONDITION_TITLES[c]}</b></span>)}</>;
  const f2 = (v: number) => v.toFixed(2).replace('-', '−');
  return (
    <Section id="often" n={n} title="How often?">
      <p>
        We evolved {inWords(s.runs.extended)} runs of each network for {fmtInt(MEASURED.gens)} generations, as in the
        paper, and ran the paper&apos;s tests on the best robot of each run.
      </p>
      <Figure wide caption={<>Colors: {key}.</>}>
        <h3 className="xp-panel-title">Best fitness</h3>
        <FitnessPlot />
        <p className="xp-panel-caption"><span>The best fitness in each generation, averaged over the runs of each condition, as in the paper&apos;s Figure 1.</span></p>
        <h3 className="xp-panel-title" style={{ marginTop: 10 }}>Evaluated afresh</h3>
        <DotRows rows={FRESH_ROWS} ticks={[0, 0.25, 0.5, 0.75, 1]} fmt={String} xLabel="fitness" label="Each run's best robot of the last generation, evaluated afresh: one dot per run, one row per condition" />
        <p className="xp-panel-caption"><span>One dot per run: the best robot of its last generation, scored on {MEASURED.evals} new evaluations.</span></p>
      </Figure>
      <p>
        Our extended line levels off at {f2(s.fitnessEnd.extended)}, as the paper&apos;s does (0.6 to 0.7). Our basic
        lines end higher than the paper&apos;s ceilings of about 0.2 and 0.3, at {f2(s.fitnessEnd.basic)} and{' '}
        {f2(s.fitnessEnd.basicDark)}. A generation&apos;s best is the best of 60 robots, each scored on three trials from
        random weights, so it is partly the luckiest, and the basic robots, which find the light from fewer starts, gain
        most from luck. Evaluated afresh, every run&apos;s best robot scores less: the extended ones{' '}
        {s.fresh.extended}, the basic ones {s.fresh.basic} and the basic ones with dark trials {s.fresh.basicDark},
        about where the paper&apos;s basic curves level off. Every extended robot scores above every basic one.
      </p>
      <Figure wide caption={<>Solid: the fraction of time within 30 of the light; dashed: the fraction of neurons in their homeostatic region. Each trial is 50 lights from new random weights, as in the paper&apos;s Figure 2. Colors: {key}.</>}>
        <div className="xp-fig-grid three">
          {CONDITION_ORDER.map((c) => (
            <div key={c}>
              <h3 className="xp-panel-title">{CONDITION_TITLES[c]}</h3>
              <InitPlot condition={c} />
              <p className="xp-panel-caption"><span>The robot shown live on this page. Near the light more than half the time in {s.init[c].good} of {s.init[c].n} trials; homeostasis {s.init[c].homeo.toFixed(2)} on average.</span></p>
            </div>
          ))}
        </div>
        <h3 className="xp-panel-title" style={{ marginTop: 10 }}>Every run</h3>
        <DotRows rows={INIT_ROWS} ticks={[0, 0.25, 0.5, 0.75, 1]} fmt={pctTick} xLabel="trials near the light more than half the time" label="For each run's best robot, the share of 100 trials from random initial weights in which it was near the light more than half the time" />
        <p className="xp-panel-caption"><span>One dot per run: the share of 100 trials in which its best robot was near the light more than half the time.</span></p>
      </Figure>
      <p>
        Every extended robot found the light from more random starts than every basic one. The extended robots were
        near the light more than half the time in {s.initRange.extended} of 100 trials, the basic ones in{' '}
        {s.initRange.basic}, and the basic ones with dark trials in {s.initRange.basicDark}. The basic robots kept their neurons in their region
        nearly all the time whatever they did, as in the paper: their homeostasis says nothing about their behaviour.
      </p>
      <p>
        The paper&apos;s Figure 2 also shows its extended robot&apos;s homeostasis rising and falling with its success, so
        that a robot that misses the light loses its stability too. {cap(inWords(s.corrWith.length))} of our{' '}
        {inWords(s.corr.length)} extended robots did this, with correlations across trials of{' '}
        {list(s.corrWith.map(f2))}; in the other {inWords(s.corrWithout.length)} it was between{' '}
        {f2(Math.min(...s.corrWithout))} and {f2(Math.max(...s.corrWithout))}. All {inWords(s.corr.length)} have the other half of the
        link, the half the dark trials select for: in the dark their neurons are out of their region at
        least {(Math.floor(1000 * s.darkMin) / 10).toFixed(1)}% of the time.
      </p>
      <Figure wide caption={<>Colors: {key}.</>}>
        <h3 className="xp-panel-title">Recovery after the sensor swap</h3>
        <DotRows rows={SWAP_ROWS} ticks={[0, 0.25, 0.5, 0.75, 1]} fmt={pctTick} xLabel="trials recovered" label="For each run's best robot, the share of trials in which it recovered after the sensor swap" />
        <p className="xp-panel-caption"><span>One dot per run: of the trials in which its best robot first adapted to its random weights (ten lights approached in a row within 100), the share that approached ten in a row again within 300 lights of the diagonal swap, as in the paper&apos;s Figure 3.</span></p>
      </Figure>
      <p>
        This is the paper&apos;s main result, and it held: every extended robot recovered more often than every basic one.
        After the swap the extended robots recovered in {s.recovery.extended} of trials, the basic ones in{' '}
        {s.recovery.basic}, and the basic ones with dark trials in {s.recovery.basicDark}. A basic robot that has settled
        stays settled: losing the light leaves its neurons in their region, and nothing changes.
      </p>
      {children}
    </Section>
  );
}
