// The four strategy classes of Phattanasri, Chiel & Beer (2007) on their food edibility task, played as rules on one
// random sequence of trials, with each class's average score over many sequences (src/sim/analysis/edibility.ts).

import { useMemo, useState } from 'react';
import { correctAction, drawTrials, play, STRATEGIES, STRATEGY_LABEL, STRATEGY_RULE, strategyScores, type World } from '../../../sim/analysis/edibility';
import { RandomState } from '../../../sim/core/random';
import { Figure, Goal, Scrub } from '../widgets';

const K = 24, COUNT = 600;

export function StrategiesFigure() {
  const [up, setUp] = useState(0.8);
  const [change, setChange] = useState(0.02);
  const [seed, setSeed] = useState(6);
  const w: World = useMemo(() => ({ up, change }), [up, change]);
  const scores = useMemo(() => strategyScores(w, K, COUNT, 11), [w]);
  const trials = useMemo(() => drawTrials(new RandomState(100 + seed), w, K), [w, seed]);
  const others = scores.filter((s) => s.id !== 'associative');
  const done = others.every((s) => s.score <= 0.6);
  return (
    <>
      <Figure wide caption={<div className="xf-cap">
        <span>
          One sequence of {K} trials, each row a strategy (the better of its two mirror images in this world), with its average
          over {COUNT.toLocaleString('en-US')} sequences. Faded trials are the first and the first after each change: the paper
          gives them no weight, since no strategy can know the answer.
        </span>
        <span>
          Smells that are ▲: <Scrub value={up} min={0} max={1} step={0.05} digits={2} label="share of ▲ smells" onChange={setUp} />.
          Chance the environment changes before a trial: <Scrub value={change} min={0} max={0.7} step={0.01} digits={2} label="chance of a change" onChange={setChange} />.{' '}
          <button className="btn small" onClick={() => setSeed((s) => s + 1)}>Another sequence</button>
        </span>
      </div>}>
        <div className="xle-strip" role="img" aria-label={`Trials and strategies: ${scores.map((s) => `${STRATEGY_LABEL[s.id]} ${Math.round(100 * s.score)}%`).join(', ')}`}>
          <div className="xle-row">
            <span className="xle-head">smell</span>
            <span className="xle-cells">{trials.map((t, k) => <span key={k} className="xle-cell xle-smell">{t.smell === 'up' ? '▲' : '▼'}</span>)}</span>
          </div>
          <div className="xle-row">
            <span className="xle-head">environment</span>
            <span className="xle-cells">{trials.map((t, k) => <span key={k} className={`xle-cell xle-env ${t.env}`}>{t.env}</span>)}</span>
          </div>
          {STRATEGIES.map((id) => {
            const s = scores.find((x) => x.id === id)!;
            const acts = play(id, s.variant, trials);
            return (
              <div key={id} className="xle-row">
                <span className="xle-head"><b>{STRATEGY_LABEL[id]}</b> <span className="xle-avg">{Math.round(100 * s.score)}%</span><span className="xle-rule">{STRATEGY_RULE[id]}</span></span>
                <span className="xle-cells">{trials.map((t, k) => {
                  const ok = acts[k] === correctAction(t.smell, t.env);
                  return <span key={k} className={`xle-cell xle-act ${ok ? 'ok' : 'bad'}${t.free ? ' free' : ''}`} title={`${acts[k]}, ${ok ? 'right' : 'wrong'}`}>{ok ? '✓' : '✗'}</span>;
                })}</span>
              </div>
            );
          })}
        </div>
      </Figure>
      <Goal done={done} hint="Make the two foods about equally common, and let the environment change often.">
        Make a world in which only association pays: every other strategy at 60% or less.
      </Goal>
    </>
  );
}
