// The measured sections of the extended homeostatic adaptation explorable: the paper's Figures 1 to 3 for the robots
// evolved for this page (scripts/evolve-extended.ts, scripts/extended-experiments.ts).

import type { ReactNode } from 'react';
import type { Condition } from '../../../sim/agents/extended/model';
import { useCanvas } from '../../hooks/useCanvas';
import { drawYTicks, linear, niceTicks } from '../../plot';
import { useTheme, withAlpha, type Theme } from '../../theme';
import { Section } from '../Article';
import { Figure } from '../widgets';
import { fmtInt } from '../homeostatic/homeoDraw';
import { CONDITION_ORDER, CONDITION_TITLES, MEASURED, summary } from './extData';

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
  for (const t of niceTicks(0, x1, Math.max(2, Math.floor((w - L - R) / 70)))) ctx.fillText(fmtInt(t), x(t), h - BOTTOM + 4);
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
    // Each run's best robot evaluated afresh, at the last generation, nudged apart by condition.
    CONDITION_ORDER.forEach((c, k) => {
      ctx.fillStyle = condColor(theme, c);
      for (const r of MEASURED.runs.filter((q) => q.condition === c)) { ctx.beginPath(); ctx.arc(x(gens) - 18 + 9 * k, y(r.fresh), 3.2, 0, 2 * Math.PI); ctx.fill(); }
    });
  }, [theme]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Best fitness per generation, averaged over the runs of each condition, with each run's best robot evaluated afresh" /></div>;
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

/** Each run's success rate after the diagonal swap (Figure 3). */
function SwapPlot() {
  const theme = useTheme();
  const runs = MEASURED.runs;
  const { boxRef, canvasRef } = useCanvas(200, (ctx, w, h) => {
    const y = linear(0, 1, h - BOTTOM, TOP);
    ctx.fillStyle = theme.surface2; ctx.fillRect(L, TOP, w - L - R, h - TOP - BOTTOM);
    drawYTicks(ctx, y, L - 4, [0, 0.5, 1], theme.grid, theme.muted, L, w - R);
    const gap = 14, slots = runs.length + (CONDITION_ORDER.length - 1) * 0.6, bw = (w - L - R - gap) / slots;
    let px = L + gap / 2, last: Condition | null = null;
    ctx.font = font(10); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const r of runs) {
      if (last && r.condition !== last) px += bw * 0.6;
      last = r.condition;
      const rate = r.adapted ? r.recovered / r.adapted : 0;
      ctx.fillStyle = r.adapted ? condColor(theme, r.condition) : withAlpha(theme.muted, 0.3);
      ctx.fillRect(px + bw * 0.12, y(rate), bw * 0.76, h - BOTTOM - y(rate));
      ctx.fillStyle = theme.muted;
      ctx.fillText(r.adapted ? `${r.recovered}/${r.adapted}` : '—', px + bw / 2, h - BOTTOM + 4);
      px += bw;
    }
    ctx.textAlign = 'right'; ctx.fillText('recovered / adapted, one bar per run', w - R, h - BOTTOM + 17);
  }, [theme, runs]);
  return <div ref={boxRef} className="canvas-box"><canvas ref={canvasRef} role="img" aria-label="Success rate after the sensor swap for each evolved run" /></div>;
}

export function MeasuredSections({ n, children }: { n: number; children?: ReactNode }) {
  const theme = useTheme();
  const s = summary();
  const key = <>{CONDITION_ORDER.map((c, i) => <span key={c}>{i ? '; ' : ''}<b style={{ color: condColor(theme, c) }}>{CONDITION_TITLES[c]}</b></span>)}</>;
  return (
    <Section id="often" n={n} title="How often?">
      <p>
        We evolved {s.runs.extended} runs with the extended network and {s.runs.basic} of each basic network,
        for {fmtInt(MEASURED.gens)} generations each (the paper: ten of each, for 4,000). Then we ran the paper&apos;s
        tests on the best robot of each run.
      </p>
      <Figure wide caption={<>Colors: {key}.</>}>
        <h3 className="xp-panel-title">Best fitness</h3>
        <FitnessPlot />
        <p className="xp-panel-caption"><span>Lines: the best fitness in each generation, averaged over the runs of each condition, as in the paper&apos;s Figure 1. Dots: each run&apos;s final best robot evaluated afresh, the mean of {MEASURED.evals} new evaluations.</span></p>
      </Figure>
      <p>
        The best of 60 robots, each scored on a few trials from random weights, is partly the luckiest, so the lines
        flatter. Evaluated afresh, the extended robots score {s.fresh.extended}, the basic ones {s.fresh.basic}, and
        the basic ones with dark trials {s.fresh.basicDark}. The paper&apos;s curves level off at about 0.6 to 0.7 for
        the extended network and at about 0.2 and 0.3 for the other two. It does not say whether its best robots were
        scored afresh.
      </p>
      <Figure wide caption={<>Solid: the fraction of time within 30 of the light; dashed: the fraction of neurons in their homeostatic region. Each trial is 50 lights from new random weights, as in the paper&apos;s Figure 2.</>}>
        <div className="xp-fig-grid three">
          {CONDITION_ORDER.map((c) => (
            <div key={c}>
              <h3 className="xp-panel-title">{CONDITION_TITLES[c]}</h3>
              <InitPlot condition={c} />
              <p className="xp-panel-caption"><span>Near the light more than half the time in {s.init[c].good} of {s.init[c].n} trials; homeostasis {s.init[c].homeo.toFixed(2)} on average.</span></p>
            </div>
          ))}
        </div>
      </Figure>
      <p>
        Over all the runs, the extended robots were near the light more than half the time in {s.initRange.extended}{' '}
        of 100 trials, the basic ones in {s.initRange.basic}, and the basic ones with dark trials in{' '}
        {s.initRange.basicDark}. The basic robots kept their neurons in their region nearly all the time whatever they
        did, as in the paper: their homeostasis says nothing about their behaviour.
      </p>
      <p>
        The paper also found the extended robot&apos;s homeostasis rising and falling with its success. Ours did so
        in only one of our {s.corr.length} runs: across trials, the correlation between time near the light and homeostasis
        was {s.corr.map((v) => v.toFixed(2)).join(', ')}. In the dark their neurons left their region nearly all the
        time, which is the half of the link that the dark trials select for.
      </p>
      <Figure wide caption={<>One bar per run: of the trials in which the run&apos;s best robot first adapted to its random weights (ten lights approached in a row within 100), the fraction that approached ten in a row again within 300 lights of the diagonal swap. Colors: {key}.</>}>
        <h3 className="xp-panel-title">Recovery after the sensor swap</h3>
        <SwapPlot />
        <p className="xp-panel-caption"><span>As in the paper&apos;s Figure 3. A dash: the robot never adapted to its initial weights.</span></p>
      </Figure>
      <p>
        This is the paper&apos;s main result, and it held. After the swap the extended robots recovered in{' '}
        {s.recovery.extended} of trials, the basic ones in {s.recovery.basic}, and the basic ones with dark trials in{' '}
        {s.recovery.basicDark}. A basic robot that has settled stays settled: losing the light leaves its neurons in
        their region, and nothing changes.
      </p>
      {children}
    </Section>
  );
}
