// An exercise for the walker lab: from an evolved walker to an explanation of how it walks, by the steps of
// Chiel, Beer and Gallagher (1999). Evolve (or load the paper's circuit), describe the behavior, look at the whole
// path, find the modules, take each on its own, tell the cycle as a chain, then test the explanation by predicting
// what a changed weight will do. It is the lab's guide: each step puts the view it needs on the workbench.
// The numbers quoted for the paper's circuit are checked in tests/modules.test.ts.

import { chielCpg, leggedAgent, type WalkerState } from '../../../sim/agents/legged';
import { WORKS } from '../../explore/bibliography';
import { Guide, type GuideStep } from '../../labs/Guide';
import { fmt } from '../../plot';

interface Props {
  state: WalkerState;
  onState: (s: WalkerState) => void;
  onPreset: (s: WalkerState) => void;
  /** Set the Evolution card to a three-neuron CPG. */
  onEvolveThree: () => void;
  step: number;
  onStep: (k: number) => void;
  /** Bring a view of the lab to the front (with another beside it where there is room). */
  onShow: (view: string, beside?: string | null) => void;
  /** Put a view on the workbench without leaving the guide (a narrow screen shows one or the other). */
  onPrepare: (view: string, beside?: string | null) => void;
}

const FT = 0, BS = 1;
const FT_BS = FT * 3 + BS;
const paper = () => leggedAgent.presets.find((p) => p.name.startsWith('Chiel'))!.params();
/** The view each step works in, and the one beside it. */
const VIEW_NAMES: Record<string, string> = { evolve: 'Evolution', traces: 'Neural & body traces', portraits: 'Phase portraits', modules: 'Dynamical modules' };
const VIEWS: [string, string | null][] = [
  ['evolve', null], ['traces', null], ['portraits', null], ['modules', 'portraits'], ['modules', null], ['modules', null], ['modules', null], ['evolve', null],
];

/** True when the circuit is the paper's, whatever its weight from FT to BS. */
function isPaperCircuit(s: WalkerState): boolean {
  const c = s.circuit;
  return s.controller === 'cpg' && c.size === 3 && c.taus.every((v, i) => v === chielCpg.taus[i]) && c.biases.every((v, i) => v === chielCpg.biases[i])
    && c.weights.every((v, i) => i === FT_BS || v === chielCpg.weights[i]);
}

export function WalkerExercise({ state, onState, onPreset, onEvolveThree, step, onStep, onShow, onPrepare }: Props) {
  const onPaper = isPaperCircuit(state);
  const setWeight = (w: number) => { const c = structuredClone(state.circuit); c.weights[FT_BS] = w; onState({ ...state, circuit: c }); };
  const steps: GuideStep[] = [
    { title: 'Get a walker', body: <>
          <p>
            Evolve one: set Evolution to a three-neuron CPG, start it, and when the best individual walks at more than half
            of PerfectStep’s speed, load it into the lab. Or start from the circuit the paper analyzes.
          </p>
          <div className="inline small">
            <button className="btn small" onClick={() => { onEvolveThree(); onShow('evolve'); }}>Set Evolution to a three-neuron CPG</button>
            <button className="btn small" onClick={() => onPreset(paper())}>Load the paper’s circuit</button>
          </div>
    </> },
    { title: 'Describe what it does', body: <>
          <p>
            Play the walker and read Neural &amp; body traces. Neuron 1 (FT) puts the foot down when its output is above 0.5,
            neuron 2 (BS) swings the leg backward, which pushes the body forward while the foot is down, and neuron 3 (FS) swings
            it forward. Write down the states the circuit passes through in one step, as on and off for each neuron, and
            roughly how long it stays in each.
          </p>
          <details><summary>What to notice</summary>
            <p>
              The outputs sit near 0 or 1 nearly all the time and jump between a few such states. The paper calls them
              quasistable states: in each the outputs hold nearly still for a while, and then the circuit leaves it. Its circuit has four, and stance (FT and BS on, FS off)
              takes about 35 of the 45.5 time units of a step.
            </p>
          </details>
    </> },
    { title: 'Look at the whole path', body: <>
          <p>
            In Phase portraits press “Every pair of outputs” and color the path by “neurons in transition”. Add a portrait
            and give it a third axis to see the path in a box you can turn. (A neuron is in transition while its output is
            changing fast. How fast counts is the threshold in Dynamical modules, at first 20% of that neuron’s fastest change.)
          </p>
          <details><summary>What to notice</summary>
            <p>
              The cycle runs along the edges of a box. Its corners are the quasistable states, where the path is gray and
              time passes; each edge is a transition, in the color of the neuron that is moving. An edge in two alternating
              colors is two neurons moving at once.
            </p>
          </details>
    </> },
    { title: 'Find the modules', body: <>
          <p>
            Which neurons always move along the same edges? The paper calls a set of neurons a dynamical module if they make
            their transitions together while the input they get from the rest of the circuit stays nearly constant. Decide on the
            groups from the portraits, then compare with Dynamical modules. Move its threshold slider, which sets how fast an
            output must change to count as in transition: groups that are real should stay the same as you move it.
          </p>
          <details><summary>For the paper’s circuit</summary>
            <p>Two modules: BS alone, and FS with FT. They hold for every threshold from 10% to 30%.</p>
          </details>
    </> },
    { title: 'Take each module on its own', body: <>
          <p>
            In “Each group on its own”, a module is cut out of the circuit: everything it receives from outside at a moment is
            treated as a fixed, constant input. The bold dots at that moment are the stable steady states: the outputs the module could
            settle to if that input never changed again. The same is done for one moment after another, so the dots shift as the
            real input changes.
          </p>
          <p>
            A module of one neuron has a second plot: its output against its net input, which is the sum of everything it
            receives from outside itself (its connection to itself is left out). The gray curve gives the output it would settle
            to if each input were held constant; the colored dots are what the neuron did, one for each time step. Is the curve
            folded, so that some inputs have two stable outputs? Are the transitions vertical, as they must be if the input stays
            constant while the neuron switches? Where are the colored dots crowded, which means the neuron is changing slowly?
          </p>
          <details><summary>For the paper’s circuit</summary>
            <p>
              BS excites itself strongly (15.5, far above the 4 that a fold needs), so its curve is folded between inputs
              −2.30 and 5.90: between them it can rest either on or off, like a switch. Its two transitions are vertical lines.
              The one that turns it off happens at an input of −3.21, only just past the edge of the fold, and there the colored dots
              run together: BS takes about 30 time units to turn off. That wait is the stance phase.
            </p>
          </details>
    </> },
    { title: 'Tell the cycle as a chain', body: <>
          <p>
            A module at a stable steady state stays there until its input changes so much that this steady state no longer
            exists; only then does it switch. For each transition in one step of the walk, write which module switches, and which
            change in its input took away the steady state it was resting in. Then open “One cycle, step by step” in Dynamical modules and compare. The paper’s summary of its circuit is
            a closed chain: each module, by switching, changes the other’s input and so removes the steady state the other was resting in.
          </p>
          <details><summary>What to look for in your own circuit</summary>
            <p>
              A step of the chain that no neuron caused. With a leg-angle sensor the body can be a link: a module switches
              because the leg has swung, not because another neuron did. And one long wait: most walkers evolved here get
              their long stance the way the paper’s does, from one module leaving a steady state that has only just
              disappeared.
            </p>
          </details>
    </> },
    { title: 'Test the explanation', body: <>
          <p>
            An explanation should say what will break the walker and what will only change its timing. In the paper’s
            circuit BS turns off while FT is on and FS is off. An output that is fully on is 1, so the input BS then gets is just the
            weight from FT to BS, −3.21. BS can turn off only because that lies beyond the fold’s edge at −2.30.
            Predict what each of these weights from FT to BS will do to the walk, then try it.
            {onPaper ? <> The weight is now <span className="num">{fmt(state.circuit.weights[FT_BS], 2)}</span>.</> : <> (Load the paper’s circuit to use the buttons.)</>}
          </p>
          <div className="inline small">
            {[-2.6, -2.2, -5, chielCpg.weights[FT_BS]].map((w) => (
              <button key={w} className="btn small" disabled={!onPaper} onClick={() => setWeight(w)}>
                {w === chielCpg.weights[FT_BS] ? 'Back to −3.21' : `Set it to ${String(w).replace('-', '−')}`}
              </button>
            ))}
          </div>
          <details><summary>What happens</summary>
            <p>
              At −2.6 the input is closer to the edge, BS leaves even more slowly, and a step takes 73 time units in place of
              45.5. At −2.2 the input no longer reaches the edge: BS keeps a steady “on” state, never turns off, and the walker
              takes one step and stands in stance. At −5 the input is well past the edge, BS turns off quickly and a step
              takes 31 time units, but the walker covers less than half the ground: stance is now too short to push the body
              far. The slow passage is what the walk is built on.
            </p>
          </details>
          <p>
            For a circuit of your own: find a folded curve in “Each group on its own”, read where the neuron’s input sits
            when it switches, and change the weight that carries it there (Parameters, Connection weights: rows are the sending
            neuron).
          </p>
    </> },
    { title: 'Do it again', body: <>
          <p>
            Evolve a second walker with another seed, or with a leg-angle sensor, and pin both. Do they have the same modules?
            The same slow phase? Two circuits that walk equally well need not work the same way.
          </p>
    </> },
  ];
  const go = (k: number) => { onStep(k); if (VIEWS[k]) onPrepare(...VIEWS[k]); };
  return (
    <Guide title="Exercise: from an evolved walker to an explanation" note="eight steps, about 20 minutes" steps={steps} step={step} onStep={go}
      viewName={VIEW_NAMES[VIEWS[step]?.[0]]} onShowView={() => onShow(...VIEWS[step])}
      intro={
        <p>
          Evolving a circuit that walks is the easy part. Chiel, Beer and Gallagher (1999) then took their best three-neuron
          walker apart until they could say why it walks, how long each phase of the step lasts, and which changes would stop it.
          This exercise takes a circuit of your choice through the same steps. Each step puts the view it needs on the
          workbench; do the step there before you open its answer.
        </p>
      }
      footer={
        <p className="small muted" style={{ marginTop: 12 }}>
          After H. J. Chiel, R. D. Beer and J. C. Gallagher (1999), <a href={WORKS.chiel1999.url} target="_blank" rel="noreferrer">“Evolution and analysis of
          model CPGs for walking I: dynamical modules”</a>, <i>Journal of Computational Neuroscience</i> 7: 99–118. The paper’s circuit is its Table 1; this site’s walker
          reproduces its four quasistable states, the fold of BS and the 30 time units BS takes to turn off.
        </p>
      } />
  );
}
