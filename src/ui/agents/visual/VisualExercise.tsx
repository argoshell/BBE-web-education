// An exercise for the visual lab: from an evolved categorizer to an explanation of how it tells a circle from a
// diamond, by the questions of Beer (2003): what does it do, what does it go by, what does the circuit do against
// what it would settle to, and does the timing matter. The answers are for agent A, one of the circle/diamond agents
// evolved here; every number quoted is checked in tests/visual-modules.test.ts.

import { useMemo } from 'react';
import { INTER, visualAgent, type TrialSet, type VisualState } from '../../../sim/agents/visual';
import type { CTRNNParams } from '../../../sim/core/ctrnn';
import { WORKS } from '../../explore/bibliography';
import { fmt } from '../../plot';

interface Props {
  state: VisualState;
  onState: (s: VisualState) => void;
  onPreset: (s: VisualState) => void;
  /** Set the Evolution card to the paper's trials: circles to catch, diamonds to avoid. */
  onEvolveDiamonds: (trials: TrialSet) => void;
  /** Put the object's path in the agent's view on the first phase portrait. */
  onShowPath: () => void;
}

const PAPER_TRIALS: TrialSet = { count: 24, range: 50, vy: -3, size: 30, other: 'diamond' };
/** A diamond with sides of 30 is this wide; a diamond with sides of 30 / √2 is as wide as a circle of 30. */
const WIDE = 30 * Math.SQRT2, NARROW = 30 / Math.SQRT2;
const agentA = () => visualAgent.presets.find((p) => p.name.includes('agent A'))!.params();
const goTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/** The preset this circuit is, whatever the time constants of its interneurons; null for any other circuit. */
function presetBehind(c: CTRNNParams): VisualState | null {
  for (const p of visualAgent.presets) {
    const q = p.params().circuit;
    if (q.size === c.size && q.weights.every((v, i) => v === c.weights[i]) && q.biases.every((v, i) => v === c.biases[i]) && q.gains.every((v, i) => v === c.gains[i])
      && q.taus.every((v, i) => INTER.includes(i) || v === c.taus[i])) return p.params();
  }
  return null;
}

function Go({ id, children }: { id: string; children: React.ReactNode }) {
  return <button className="btn small" onClick={() => goTo(id)}>{children}</button>;
}

export function VisualExercise({ state, onState, onPreset, onEvolveDiamonds, onShowPath }: Props) {
  const base = useMemo(() => presetBehind(state.circuit), [state.circuit]);
  const speed = base ? base.circuit.taus[INTER[0]] / state.circuit.taus[INTER[0]] : 1;
  const setSpeed = (times: number) => {
    if (!base) return;
    const c = structuredClone(state.circuit);
    for (const i of INTER) c.taus[i] = base.circuit.taus[i] / times;
    onState({ ...state, circuit: c });
  };
  const setSize = (size: number) => onState({ ...state, trial: { ...state.trial, size }, trials: { ...state.trials, size } });
  return (
    <details className="card exercise">
      <summary><h2>Exercise: from an evolved categorizer to an explanation</h2><span className="muted small">nine steps, about 25 minutes</span></summary>
      <p>
        An agent that catches circles and avoids diamonds has told them apart. Where, and by what? Beer (2003) took his best
        agent apart to find out, and concluded that no part of its circuit holds the answer: the agent’s movement, and what it
        then sees, work it out between them. This exercise puts the same questions to an agent in this lab. Do each step with
        the lab’s cards before you open its answer.
      </p>
      <p className="small muted">
        The answers are for agent A, one of five circle/diamond agents evolved for this site by the paper’s protocol. The
        paper’s own agent cannot be loaded: the paper gives its circuit only as a diagram.
      </p>
      <ol>
        <li>
          <h3>Get an agent</h3>
          <p>
            Load agent A, or evolve your own: set Evolution to circles and diamonds and start it. Most searches fall short. Of
            40 run for this site, 13 passed 97% on the 24 starting positions for each shape.
          </p>
          <div className="inline small">
            <button className="btn small" onClick={() => onPreset(agentA())}>Load agent A</button>
            <button className="btn small" onClick={() => { onEvolveDiamonds(PAPER_TRIALS); goTo('evolution-card'); }}>Set Evolution to circles and diamonds</button>
          </div>
        </li>
        <li>
          <h3>Describe what it does</h3>
          <p>
            Play the circle and the diamond side by side, then look at All trials. What does the agent do before the two paths
            part? How many times does it pass under the object?
          </p>
          <details><summary>For agent A, from a start 25 to one side</summary>
            <p>
              It does not go to the object and wait. It sweeps back and forth under it at nearly full speed, crossing five
              times, and each sweep carries it 16 to 28 past the object’s center, beyond its edge. Beer calls this active
              scanning. The two trials look alike for most of the fall. Then the last sweep ends under the circle (0.6 from
              its center), or runs on past the diamond (56 away).
            </p>
          </details>
        </li>
        <li>
          <h3>Find what it goes by</h3>
          <p>
            A circle here is 30 across. A diamond with sides of 30, standing on a corner, is 42.4 across. Is it the shape the
            agent goes by, or the width? Change the size of both objects and watch the two trials and All trials.
            {' '}The object size is now <span className="num">{fmt(state.trial.size, 1)}</span>.
          </p>
          <div className="inline small">
            <button className="btn small" onClick={() => setSize(WIDE)}>Size 42.4: a circle as wide as the usual diamond</button>
            <button className="btn small" onClick={() => setSize(NARROW)}>Size 21.2: a diamond as wide as the usual circle</button>
            <button className="btn small" onClick={() => setSize(30)}>Back to 30</button>
          </div>
          <details><summary>For agent A</summary>
            <p>
              The width. The wide circle is avoided from every starting position. The narrow diamond, as wide as the usual
              circle, is caught from most of them. And the narrow circle, 21.2 across and narrower than anything the agent met
              while it evolved, is mostly avoided: the agent catches what is about 30 across, whatever its shape. All five
              agents here go by width, as the paper’s agent did.
            </p>
          </details>
        </li>
        <li>
          <h3>Look at the whole path</h3>
          <p>
            In Phase portraits, show the agent’s position under the object against the object’s height, and color the path by
            “neurons in transition” (a neuron is in transition while its output is changing fast). Then add a portrait and give it an interneuron’s output as a third axis.
          </p>
          <div className="inline small">
            <button className="btn small" onClick={() => { onShowPath(); goTo('portraits-card'); }}>Show the object’s path in the agent’s view</button>
          </div>
          <details><summary>What to notice</summary>
            <p>
              The path zigzags down across the midline, colored around each turn and gray between: a turn of the scan is a
              set of neurons switching. The object passes through the same place in the agent’s view several times, going one way
              and then the other, and the agent does a different thing each time. What it sees at a moment does not settle
              what it does.
            </p>
          </details>
        </li>
        <li>
          <h3>Look for modules</h3>
          <p>
            In the walker lab, neurons that switch together formed modules, and a step was a chain of one module setting off
            the other. Look for the same here. In Dynamical modules, untick “take all of them as one group”, move the threshold
            slider, and change the object and its start offset.
          </p>
          <div className="inline small"><Go id="modules-card">Go to Dynamical modules</Go></div>
          <details><summary>For agent A</summary>
            <p>
              The groups do not hold. At a threshold of 10% all seven neurons fall into one group on every one of the 48
              evaluation trials. At 20% and 30% the grouping changes from trial to trial: over the three thresholds there are 27 different groupings. A module
              in the walker’s sense switches while its input stays nearly constant, and here no input does: the object is falling
              and the agent is moving. So take everything behind the sensors as one module, and what the sensors see as its input.
            </p>
          </details>
        </li>
        <li>
          <h3>Set the circuit against its steady state</h3>
          <p>
            Tick “take all of them as one group” again. What the sensors see at a moment is now treated as a fixed, constant
            input. The bold dots at that moment are the outputs the circuit could settle to if that input never changed again; the
            lines are what it really did. How many stable steady states does it have at any one moment? Do the lines reach them?
          </p>
          <details><summary>For agent A</summary>
            <p>
              One, at every moment of every evaluation trial: hold what the sensors see constant and this circuit has a single
              place to come to rest. But the lines seldom get there. The dots jump whenever the object crosses onto another ray, the neurons need
              a time unit or two to follow, and by then the agent has moved and the picture has changed. On average the neuron
              furthest from its steady output is 0.3 away from it. The paper’s account of its agent has the same two parts: where
              the circuit is heading for each position of the object, and how far behind it runs.
            </p>
          </details>
        </li>
        <li>
          <h3>Tell the trial as a chain</h3>
          <p>
            Open “This trial, step by step” for the circle, then for the diamond. Which neurons go with a sweep to the right,
            and which with a sweep to the left? Where do the two trials part?
          </p>
          <details><summary>For agent A, from a start 25 to one side</summary>
            <p>
              Two patterns take turns. N2 and N5 on, with M1: the agent sweeps right. N1 and N4 on, with M2: it sweeps left.
              Each change of pattern is a turn of the scan, and comes once the object has crossed to the other side of the view. The
              trials part on the last sweeps. With the circle, a sweep to the left carries on to the edge of the view with
              the interneurons off; the agent then comes back slowly, until all seven rays are on the circle, the two motors
              balance and it stops. With the diamond, the sweep to the left is cut short near the middle, and the sweep to
              the right that follows, at full speed, takes the agent out from under it.
            </p>
          </details>
        </li>
        <li>
          <h3>Test the explanation</h3>
          <p>
            Two accounts fit what you have seen so far. In one, the picture decides: what the sensors see fixes what the agent
            should do, and the circuit’s lag is only a delay. In the other, the timing decides: the agent ends where it does
            because of where the lagging circuit and the falling object have got to at each turn. They differ on what faster
            interneurons will do. If the picture decides, a quicker circuit should do as well or better. Predict, then try.
            {base ? speed === 1 ? <> The interneurons now respond at the agent’s own speed.</> : <> The interneurons now respond <span className="num">{fmt(speed, 2)}</span> times as fast as the agent’s own.</> : <> (Load one of the lab’s agents to use the buttons.)</>}
          </p>
          <div className="inline small">
            <button className="btn small" disabled={!base} onClick={() => setSpeed(4)}>Make the interneurons four times as fast</button>
            <button className="btn small" disabled={!base} onClick={() => setSpeed(0.5)}>Make them half as fast</button>
            <button className="btn small" disabled={!base} onClick={() => setSpeed(1)}>Back to the agent’s own</button>
          </div>
          <details><summary>What happens to agent A</summary>
            <p>
              Four times as fast, it still avoids nearly every diamond, and now it avoids nearly every circle as well: the
              score on circles falls from 0.99 to 0.18. Half as fast, it makes three crossings where it made five, and from a
              start 25 to one side it ends away from the circle and under the diamond. The timing is part of how this agent
              tells the two apart. The paper reports the same of its agent: changing any neuron’s time constant hurt the behavior.
            </p>
          </details>
        </li>
        <li>
          <h3>Do it again</h3>
          <p>
            Load agent B, D or E from the presets and repeat steps 5 to 8. Five agents that score alike on the same task need
            not work alike.
          </p>
          <details><summary>What to look for</summary>
            <p>
              Agent B has two steady states at once for part of a trial, so where its circuit comes to rest can depend on where
              it has been; the paper’s agent also had regions of this kind. Agent D hardly scans: it crosses under a circle about
              once. Every one of them loses performance when its interneurons are made twice as fast.
            </p>
          </details>
        </li>
      </ol>
      <p className="small muted">
        After R. D. Beer (2003), <a href={WORKS.beer2003.url} target="_blank" rel="noreferrer">“The dynamics of active categorical perception in an evolved
        model agent”</a>, <i>Adaptive Behavior</i> 11: 209–243. Looking for modules is the method of H. J. Chiel, R. D. Beer and J. C. Gallagher (1999),
        {' '}<a href={WORKS.chiel1999.url} target="_blank" rel="noreferrer">“Evolution and analysis of model CPGs for walking I: dynamical modules”</a>, used in the walker lab.
      </p>
    </details>
  );
}
