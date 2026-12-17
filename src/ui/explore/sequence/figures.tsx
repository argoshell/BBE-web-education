// Figures for "Sequences without a clock" (Yamauchi & Beer 1994): a three-neuron circuit that answers 1, 0, 1, 0 to identical
// triggers at irregular times; how one trigger carries it between two resting states; two circuits that learn from a
// reinforcement input which answer is wanted, one only once and one again and again; what each does when the inputs stop,
// and when reward comes late. The circuits are this site's own (src/sim/analysis/seqPresets.json); the analysis is in
// src/sim/analysis/sequence.ts and checked in tests/sequence.test.ts.

import { useMemo, useState } from 'react';
import { RandomState } from '../../../sim/core/random';
import {
  delayRow, evenSchedule, flipWindow, makeSchedule, patternBits, pulse, repeatKernel, runSeq, seqNet, silenceRun,
  TRIGGER_LEN, type RewardPattern, type SeqRun,
} from '../../../sim/analysis/sequence';
import { LineChart, type Series } from '../../components/LineChart';
import { neuronColor, useTheme, type Theme } from '../../theme';
import { Figure, Goal, Scrub } from '../widgets';

const NET = { toggle: seqNet('toggle'), once: seqNet('once'), plastic: seqNet('plastic') };
const TOGGLE_BITS = repeatKernel([1, 0], 4);
const range = (n: number, from = 0) => Array.from({ length: n }, (_, i) => i + from);

/** The wanted answer for each trigger, marked right or wrong. */
function Answers({ bits, scores, label = 'Wanted' }: { bits: number[]; scores: number[]; label?: string }) {
  const right = scores.filter((s) => s > 0.5).length;
  return (
    <div className="xq-answers" aria-label={`${label}: ${bits.join(' ')}; right on ${right} of ${bits.length}`}>
      <span className="xq-lab">{label}:</span>
      {bits.map((b, i) => (
        <span key={i} className={scores[i] > 0.5 ? 'xq-a' : 'xq-a xq-wrong'} title={scores[i] > 0.5 ? 'right' : 'wrong'}>
          {b}<small>{scores[i] > 0.5 ? '✓' : '✗'}</small>
        </span>
      ))}
    </div>
  );
}

function outputSeries(theme: Theme, run: { outputs: number[][] }, neurons: number[]): Series[] {
  return neurons.map((i, k) => ({
    label: k === 0 ? 'neuron 1 (the answer)' : `neuron ${i + 1}`,
    values: run.outputs.map((o) => o[i]),
    color: neuronColor(theme, i + 1),
    width: k === 0 ? 2.5 : 1.3,
  }));
}

function rewardSeries(theme: Theme, run: SeqRun): Series {
  return { label: 'reward', values: run.reward, color: theme.text, width: 1.5, dash: [5, 3] };
}

// ------------------------------------------------------------------ the toggle

export function TimelineFigure() {
  const theme = useTheme();
  const [gap, setGapRaw] = useState(25);
  const [even, setEven] = useState(false);
  const [seed, setSeed] = useState(4);
  const [broke, setBroke] = useState(false);
  const schedFor = (g: number, ev: boolean, s: number) => (ev ? evenSchedule(TOGGLE_BITS, g) : makeSchedule(TOGGLE_BITS, new RandomState(s)));
  const run = useMemo(() => runSeq(NET.toggle, schedFor(gap, even, seed), true), [gap, even, seed]);
  const setGap = (g: number) => {
    setGapRaw(g);
    setEven(true);
    if (runSeq(NET.toggle, schedFor(g, true, seed)).scores.some((s) => s < 0.5)) setBroke(true);
  };
  const right = run.scores.filter((s) => s > 0.5).length;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span>
          Triggers come{' '}
          <button className="btn small" aria-pressed={!even} onClick={() => { setEven(false); setSeed((s) => s + 1); }}>at random, 10 to 40 steps apart</button>{' '}
          or evenly, <Scrub value={gap} min={1} max={150} step={1} digits={0} label="gap between triggers" unit=" steps" onChange={setGap} /> apart
          {even ? '' : ' (drag to choose)'}.
        </span>
        <span className="xp-readout" aria-live="polite">Right on <b>{right}</b> of {run.scores.length} triggers.</span>
      </div>}>
        <h3 className="xp-panel-title">The circuit’s three neurons, and the triggers (shaded)</h3>
        <LineChart x={range(run.outputs.length)} series={outputSeries(theme, run, [0, 1, 2])} band={{ label: 'trigger on', values: run.trigger }}
          yRange={[0, 1]} xLabel="time (steps)" yLabel="output" height={210} />
        <Answers bits={TOGGLE_BITS} scores={run.scores} />
      </Figure>
      <Goal done={broke} hint="It was only ever given gaps of 10 steps or more. Try shorter ones.">
        Find gaps too short for it: make it give a wrong answer.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ one trigger, two starting points

const LEAD = 5, SHOWN = 75;
const WINDOW = flipWindow(NET.toggle, 40);

function PulsePanel({ from, dur, title }: { from: 0 | 1; dur: number; title: string }) {
  const theme = useTheme();
  const p = useMemo(() => pulse(NET.toggle, from, dur, LEAD + SHOWN, LEAD), [from, dur]);
  const trig = p.outputs.map((_, t) => (t >= LEAD && t < LEAD + dur ? 1 : 0));
  return (
    <div>
      <h3 className="xp-panel-title">{title}</h3>
      <LineChart x={range(p.outputs.length, -LEAD)} series={outputSeries(theme, p, [0, 1, 2])} band={{ label: 'trigger on', values: trig }}
        yRange={[0, 1]} xLabel="steps since the trigger came on" height={170} legend={from === 1} />
      <p className="xp-panel-caption">It settles on answer {p.final}: {p.final !== from ? 'it switched.' : 'it did not switch.'}</p>
    </div>
  );
}

function WindowStrip({ dur }: { dur: number }) {
  const theme = useTheme();
  const w = WINDOW;
  const W = 300, cell = W / 40, rowH = 18, top = 4, L = 52;
  return (
    <div>
      <h3 className="xp-panel-title">Trigger lengths that switch it</h3>
      <svg viewBox={`0 0 ${W + L + 4} ${top + 2 * rowH + 32}`} className="xq-strip" role="img"
        aria-label={`Trigger lengths that switch it: from 1, ${w.from1.map((b, i) => (b ? i + 1 : null)).filter(Boolean).join(', ')}; from 0, from ${w.from0.indexOf(true) + 1} on`}>
        {[w.from1, w.from0].map((row, r) => (
          <g key={r}>
            <text x={0} y={top + r * rowH + rowH * 0.68} fontSize={13} fill={theme.text2}>from {r === 0 ? 1 : 0}</text>
            {row.map((flip, i) => (
              <rect key={i} x={L + i * cell} y={top + r * rowH} width={cell - 1} height={rowH - 3} fill={flip ? theme.text : 'none'} stroke={flip ? theme.text : theme.axis} strokeWidth={0.6} />
            ))}
          </g>
        ))}
        <rect x={L + (dur - 1) * cell - 1} y={top - 2} width={cell + 1} height={2 * rowH + 1} fill="none" stroke={theme.accent} strokeWidth={2} />
        {[1, 10, 20, 30, 40].map((d) => <text key={d} x={L + (d - 0.5) * cell} y={top + 2 * rowH + 14} fontSize={12} textAnchor="middle" fill={theme.muted}>{d}</text>)}
        <text x={L + W / 2} y={top + 2 * rowH + 29} fontSize={12} textAnchor="middle" fill={theme.muted}>trigger length (steps)</text>
      </svg>
      <p className="xp-panel-caption">Filled cells: trigger lengths that switch it. The outline marks the length you chose.</p>
    </div>
  );
}

export function PulseFigure() {
  const [dur, setDur] = useState(TRIGGER_LEN);
  const [found, setFound] = useState(false);
  const onDur = (d: number) => {
    setDur(d);
    if (d > 15 && !(WINDOW.from1[d - 1] && WINDOW.from0[d - 1])) setFound(true);
  };
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          A single trigger <Scrub value={dur} min={1} max={40} step={1} digits={0} label="trigger length" unit=" steps" onChange={onDur} /> long
          (evolution only ever used 10), from each of the two resting states.
        </span>
      </div>}>
        <div className="xp-fig-grid">
          <PulsePanel from={1} dur={dur} title="Starting from answer 1" />
          <PulsePanel from={0} dur={dur} title="Starting from answer 0" />
        </div>
        <WindowStrip dur={dur} />
      </Figure>
      <Goal done={found} hint="Longer than 10 steps: keep going until one of the two panels stops switching.">
        Find a trigger too long for it to work as a toggle.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ learning from reward

const PATTERNS: { k: RewardPattern; label: string }[] = [
  { k: 'ones', label: '1s' }, { k: 'zeros', label: '0s' }, { k: 'onesThenZeros', label: '1s, then 0s' }, { k: 'zerosThenOnes', label: '0s, then 1s' },
];

export function LearnFigure() {
  const theme = useTheme();
  const [who, setWho] = useState<'once' | 'plastic'>('once');
  const [pat, setPat] = useState<RewardPattern>('zeros');
  const [seed, setSeed] = useState(3);
  const [stuck, setStuck] = useState(false);
  const bits = patternBits(pat);
  const run = useMemo(() => runSeq(NET[who], makeSchedule(patternBits(pat), new RandomState(seed), true), true), [who, pat, seed]);
  const choose = (w: 'once' | 'plastic', p: RewardPattern) => {
    setWho(w); setPat(p);
    if (w === 'once' && p.includes('Then')) setStuck(true);
  };
  const right = run.scores.filter((s) => s > 0.5).length;
  return (
    <>
      <Figure caption={<div className="xf-cap">
        <span className="xp-controls" role="group" aria-label="Which learner">
          Learner:{' '}
          <button className="btn small" aria-pressed={who === 'once'} onClick={() => choose('once', pat)}>learns once</button>
          <button className="btn small" aria-pressed={who === 'plastic'} onClick={() => choose('plastic', pat)}>keeps learning</button>
        </span>
        <span className="xp-controls" role="group" aria-label="What is rewarded">
          Rewarding:{' '}
          {PATTERNS.map((p) => <button key={p.k} className="btn small" aria-pressed={pat === p.k} onClick={() => choose(who, p.k)}>{p.label}</button>)}
          <button className="btn small" onClick={() => setSeed((s) => s + 1)}>new timings</button>
        </span>
        <span className="xp-readout" aria-live="polite">Right on <b>{right}</b> of {run.scores.length} triggers.</span>
      </div>}>
        <h3 className="xp-panel-title">Its answer, the triggers (shaded) and the reward after each</h3>
        <LineChart x={range(run.outputs.length)} series={[...outputSeries(theme, run, [0]), rewardSeries(theme, run)]}
          band={{ label: 'trigger on', values: run.trigger }} yRange={[0, 1]} xLabel="time (steps)" height={210} />
        <Answers bits={bits} scores={run.scores} />
      </Figure>
      <Goal done={stuck} hint="Change what is rewarded halfway through, and watch the learner that learns once.">
        Find a lesson the first learner can’t learn.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ silence

function SilencePanel({ who, bit, silence, title }: { who: 'once' | 'plastic'; bit: number; silence: number; title: string }) {
  const theme = useTheme();
  const r = useMemo(() => silenceRun(NET[who], bit, silence), [who, bit, silence]);
  const ok = r.scores[r.scores.length - 1] > 0.5;
  return (
    <div>
      <h3 className="xp-panel-title">{title}</h3>
      <LineChart x={range(r.outputs.length)} series={[...outputSeries(theme, r, [0]), rewardSeries(theme, r)]}
        band={{ label: 'trigger on', values: r.trigger }} yRange={[0, 1]} xLabel="time (steps)" height={170} legend={who === 'once'} />
      <p className="xp-panel-caption">At the last trigger it answers {ok ? bit : 1 - bit}: {ok ? 'still right.' : 'wrong.'}</p>
    </div>
  );
}

export function SilenceFigure() {
  const [silence, setSilenceRaw] = useState(40);
  const [bit, setBitRaw] = useState(1);
  const [lost, setLost] = useState(false);
  const check = (s: number, b: number) => { if (silenceRun(NET.plastic, b, s).scores.at(-1)! < 0.5) setLost(true); };
  const setSilence = (s: number) => { setSilenceRaw(s); check(s, bit); };
  const setBit = (b: number) => { setBitRaw(b); check(silence, b); };
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          Each learner is rewarded for answering{' '}
          <button className="btn small" aria-pressed={bit === 1} onClick={() => setBit(1)}>1</button>
          <button className="btn small" aria-pressed={bit === 0} onClick={() => setBit(0)}>0</button>{' '}
          at four triggers, then hears nothing for{' '}
          <Scrub value={silence} min={0} max={600} step={5} digits={0} label="silence" unit=" steps" onChange={setSilence} /> before one more trigger.
        </span>
      </div>}>
        <div className="xp-fig-grid">
          <SilencePanel who="once" bit={bit} silence={silence} title="Learns once" />
          <SilencePanel who="plastic" bit={bit} silence={silence} title="Keeps learning" />
        </div>
      </Figure>
      <Goal done={lost} hint="Lengthen the silence; watch its answer drift between triggers.">
        Make the learner that keeps learning forget.
      </Goal>
    </>
  );
}

// ------------------------------------------------------------------ late reward

export function DelayFigure() {
  const [delay, setDelay] = useState(20);
  const rows = useMemo(() => (['once', 'plastic'] as const).flatMap((who) => [1, 0].map((bit) => ({ who, bit, row: delayRow(NET[who], bit, delay) }))), [delay]);
  return (
    <Figure caption={<div className="xf-cap">
      <span>
        Reward arrives <Scrub value={delay} min={5} max={150} step={5} digits={0} label="reward delay" unit=" steps" onChange={setDelay} /> after each
        trigger ends (evolution used 10 to 40), and the next trigger 20 steps after the reward.
      </span>
    </div>}>
      <h3 className="xp-panel-title">Right or wrong at each of ten triggers</h3>
      <table className="xq-table">
        <thead><tr><th scope="col">Learner, rewarded for</th>{range(10, 1).map((i) => <th key={i} scope="col">{i}</th>)}<th scope="col">right</th></tr></thead>
        <tbody>
          {rows.map(({ who, bit, row }) => (
            <tr key={`${who}${bit}`}>
              <th scope="row">{who === 'once' ? 'learns once' : 'keeps learning'}, {bit}s</th>
              {row.map((ok, i) => <td key={i} className={ok ? '' : 'xq-wrong'}>{ok ? '✓' : '✗'}</td>)}
              <td>{row.filter(Boolean).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Figure>
  );
}
