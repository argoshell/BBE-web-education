// Ultrastability in a few neurons: Izquierdo, Aguilera & Beer (2013), "Analysis of Ultrastability in Small
// Dynamical Recurrent Neural Networks". Ashby's ultrastable system without its random switches: a network whose
// proxy to an essential variable turns its resting portrait into an exploratory cycle and back.

import { useCallback, useMemo, useState } from 'react';
import { presetCircuits } from '../../../sim/agents/ultrastable/presets';
import { neuronColor, useTheme } from '../../theme';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Goal, Predict, WhenNear } from '../widgets';
import { InputPlaneFigure, LiveFigure, PortraitFigure, ScoreFigure, TaskFigure, type CircuitChoice } from './figures';
import { proxyColor } from './ultraDraw';

const sections: SectionInfo[] = [
  { id: 'question', title: 'No switch inside' },
  { id: 'task', title: 'Four environments' },
  { id: 'portraits', title: 'Two portraits' },
  { id: 'readapt', title: 'Re-adapting' },
  { id: 'line', title: 'Only three' },
  { id: 'score', title: 'A high score, another way' },
  { id: 'third', title: 'A third neuron' },
  { id: 'gains', title: 'Turning the gains' },
  { id: 'bigger', title: 'Bigger networks' },
  { id: 'ashby', title: 'Ashby, revisited' },
];

const PAPER2: CircuitChoice = { id: 'paper2', label: "the paper's two-neuron circuit (its Figure 4)", circuit: presetCircuits.paperFigure4, speed: 25 };
const EVOLVED2: CircuitChoice = { id: 'evolved2', label: 'evolved here: two neurons, three resting states', circuit: presetCircuits.twoNeuron, speed: 10, start: 1 };
const TRANSIENT: CircuitChoice = { id: 'transient', label: 'evolved here: two neurons, slow transients', circuit: presetCircuits.transient, speed: 20 };
const THREE: CircuitChoice = { id: 'three', label: 'evolved here: three neurons', circuit: presetCircuits.threeNeuron, speed: 8 };
const GAIN: CircuitChoice = { id: 'gain', label: "the paper's gain circuit (its Figure 10)", circuit: presetCircuits.paperFigure10, speed: 6 };
const EVOLVED_GAIN: CircuitChoice = { id: 'evolvedGain', label: 'evolved here: gains, two neurons', circuit: presetCircuits.gain, speed: 4 };

type Flags = Record<string, boolean>;

export function UltrastableExplorable() {
  const theme = useTheme();
  const [seen, setSeen] = useState<Flags>({});
  const mark = useCallback((k: string) => setSeen((s) => (s[k] ? s : { ...s, [k]: true })), []);
  // Each live figure reports under its own prefix
  const onRe = useCallback((k: string) => mark(`re:${k}`), [mark]);
  const onThird = useCallback((k: string) => mark(`third:${k}`), [mark]);
  const onGain = useCallback((k: string) => mark(`gain:${k}`), [mark]);
  const all4 = (p: string) => [1, 2, 3, 4].every((e) => seen[`${p}:adapt-${e}`]);
  const preview = useMemo(() => [THREE], []), re = useMemo(() => [PAPER2], []), third = useMemo(() => [THREE], []);
  const gains = useMemo(() => [GAIN, EVOLVED_GAIN], []), scores = useMemo(() => [PAPER2, EVOLVED2, TRANSIENT], []);
  const sandbox = useMemo(() => [THREE, PAPER2, EVOLVED2, TRANSIENT, GAIN, EVOLVED_GAIN], []);
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2), c3 = neuronColor(theme, 3), red = proxyColor(theme);

  return (
    <Article title="Ultrastability in a few neurons" kicker="Explorable explanation · Izquierdo, Aguilera & Beer (2013)" sections={sections}>
      <Section id="question" n={0} title="A Homeostat with no switch inside">
        <p className="xp-lede">
          Ashby's Homeostat re-adapted by throwing switches: whenever a needle went past its limit, a uniselector jumped
          to a new, randomly wired position, and kept jumping until the needles were held. Could a small network of
          ordinary model neurons do the same with nothing inside it that jumps?
        </p>
        <p>
          Here is one that does. Three neurons, two of which must keep their outputs near whichever corner of their
          square the current environment asks for. Nothing in the network is random and nothing switches. When the
          environment changes, it wanders, finds the new corner, and stays.
        </p>
        <LiveFigure choices={preview} auto />
        <p>
          Eduardo Izquierdo, Miguel Aguilera and Randall Beer built networks like this one by artificial evolution and
          then took the smallest of them apart with the tools of dynamical systems theory. This page follows their
          paper. Every circuit on it was either read off the paper's figures or evolved here from the paper's
          description, and where our results differ from theirs the page says so.
        </p>
        <p>
          It builds on <a href="#/explore/ashby3">part 3 of the Design for a Brain walkthrough</a>, which ends with the
          Homeostat, and on <a href="#/explore/ctrnn">the CTRNN explorable</a> for the neurons and their phase portraits.
        </p>
      </Section>

      <Section id="task" n={1} title="Four environments, one variable to keep">
        <p>
          The paper keeps Ashby's scheme and changes two things in it. Ashby's ultrastable system has two parts: a
          reacting part, which deals with the environment, and step-mechanisms, which change the reacting part's
          parameters at random whenever an essential variable is outside its limits. The authors drop the division.
          They ask only that the network as a whole behave ultrastably, and leave evolution to find out how. They also
          note that what counts as viable inside the organism need not be fixed: a different environment may need
          different internal dynamics to keep the same essential variables in bounds.
        </p>
        <p>
          The environment itself is abstracted away. The network has two "constrained" neurons, and there are four
          environments, each owning one corner of the square of their outputs. In an environment, the network is
          adapted when its two outputs are within 0.49 of that environment's corner. Everything about the world is
          folded into that rule.
        </p>
        <p>
          What the network can sense is a single proxy for its essential variables, E. While the network is adapted, E
          decays toward 0; while it is not, E climbs toward 1:
        </p>
        <div className="xp-eq" role="math" aria-label="tau E times dE/dt equals minus E plus a, where a is 0 when adapted and 1 when not">
          τ<sub>E</sub> dE/dt = −E + a,&nbsp;&nbsp; a = 0 if adapted, 1 if not
        </div>
        <WhenNear minHeight={420}><TaskFigure tauE={PAPER2.circuit.tauE} onSeen={mark} /></WhenNear>
        <Goal done={!!seen.rose}>Put the outputs outside the outlined region and watch E climb.</Goal>
        <Goal done={!!seen.fell}>Then bring them back in, or change the environment to the one whose region they are in, and watch E fall.</Goal>
        <p>
          E plays the part of the Homeostat's relay, with one difference that matters for everything that follows.
          The relay was either open or closed, and what it drove was a switch. E is a continuous variable, and it acts
          on every neuron continuously: in most of the paper as an extra input to each neuron, in proportion to E with
          a weight evolved for that neuron.
        </p>
        <Aside title="The network">
          <p>
            Each neuron is a CTRNN neuron, τ<sub>i</sub> dy<sub>i</sub>/dt = −y<sub>i</sub> + Σ<sub>j</sub> w<sub>ji</sub>{' '}
            σ(g<sub>j</sub>(y<sub>j</sub> + θ<sub>j</sub>)) + I<sub>i</sub>, with output o<sub>i</sub> = σ(g<sub>i</sub>(y<sub>i</sub> + θ<sub>i</sub>)), and the proxy's input
            is I<sub>i</sub> = gw<sub>i</sub> E. There is no synaptic plasticity: the weights never change. The paper prints the
            sigmoid as 1/(1 + e<sup>x</sup>), without the minus sign; we read that as a misprint for Beer's usual
            1/(1 + e<sup>−x</sup>). Its equation for E has no time constant; we let evolution set one, as the
            paper's traces need. Integration is forward Euler with a step of 0.1 (the paper does not say; its traces are
            sampled every 0.1), and results were checked at half the step and with fourth-order Runge–Kutta.
          </p>
        </Aside>
      </Section>

      <Section id="portraits" n={2} title="Two portraits">
        <p>
          Take the best two-neuron circuit in the paper (its Figures 3 to 6). The paper prints no parameters, so ours
          were fitted to its figures: the nullclines it draws fix the weights and biases, and its traces fix the time
          constants. With E held still, the circuit is an ordinary two-neuron CTRNN with a constant input, and it has a
          phase portrait. The paper looks at two: E held at 0, as it is while the network is adapted, and E held at 1,
          as it becomes when the network has been unadapted for a while.
        </p>
        <p>
          With E at 0, this circuit has three resting states, in the regions of environments 1, 2 and 3. The fourth
          region has none.
        </p>
        <Predict question="Now hold E at 1. The proxy pushes neuron 1's input up, and the three resting states are gone. What does the network do?"
          options={[{ label: 'It settles at the one equilibrium that is left' }, { label: 'It goes round and round, through all four regions', correct: true }, { label: 'It runs to the corner nearest where it was' }]}>
          The one equilibrium left is unstable, and around it is a limit cycle that passes through all four regions: an
          exploratory regime that visits every corner in turn.
        </Predict>
        <WhenNear minHeight={480}><PortraitFigure circuit={PAPER2.circuit} speed={PAPER2.speed} onSeen={mark} /></WhenNear>
        <Goal done={!!seen.rest3}>With E at 0, put the network into each of the three resting states.</Goal>
        <Goal done={!!seen.cycle}>Hold E at 1 and watch the network pass through all four regions.</Goal>
        <p>
          These are the first two of the three properties the paper asks of a behaviourally ultrastable system: a
          repertoire of dynamics to rest in, and an exploratory regime that can reach them. The third is the link
          between them. Here it is E, which moves the circuit between the two portraits by itself.
        </p>
        <Aside title="How the figure knows">
          <p>
            The nullclines are exact: in output coordinates each is an explicit curve. The equilibria come from Newton's
            method started from a grid, with stability from the eigenvalues of the Jacobian, computed in a worker for
            every value of E in steps of 0.02. The path is a simulation with E held fixed. Tests check that the circuit
            has its three resting states in regions 1, 2 and 3 and a limit cycle through all four regions at E = 1.
          </p>
        </Aside>
      </Section>

      <Section id="readapt" n={3} title="Re-adapting">
        <p>
          Now let E move. The network starts in environment 1, at rest in that region with E at 0. Change the
          environment and the outputs are suddenly in the wrong place.
        </p>
        <Predict question="E climbs, the portrait becomes the cycle, and the network starts round it. What brings it to rest in the new region?"
          options={[
            { label: 'Nothing: it rests wherever it is when E happens to fall' },
            { label: 'Entering the new region lets E fall; the resting states return, and the network is already in the basin of that region\'s', correct: true },
            { label: 'The cycle slows down and stops in the new region' },
          ]}>
          This is the paper's account (its Figure 6). The moment the outputs enter the new region, a becomes 0 and E
          starts back down. The portrait turns back into the resting one while the network is still in the region, and
          the region's resting state is the one whose basin it is in. It falls into it.
        </Predict>
        <WhenNear minHeight={560}><LiveFigure choices={re} basinsOption onSeen={onRe} /></WhenNear>
        <Goal done={!!seen['re:move-1-2']}>Change to environment 2 and watch the network re-adapt.</Goal>
        <Goal done={!!seen['re:adapt-3']}>Then to environment 3.</Goal>
        <Goal done={!!seen['re:stuck-4']}>Find the environment this circuit cannot adapt to.</Goal>
        <p>
          Shade the basins to see why the timing works. Each resting state's basin reaches out along the path of the
          cycle, so wherever the cycle first enters a region, it is inside that region's basin. Environment 4 has a
          region but no resting state, so the network goes round and round: it passes through region 4 on each turn and
          is pulled out of it again. Most of the paper's best two-neuron circuits had this shape: three resting states, and
          a cycle through their basins. They adapt to three environments out of four, and score about 75%.
        </p>
        <p>
          The cycle also sets the order. Try going from environment 3 back to 2: the network has to go most of the way
          round, past 4 and 1, and this circuit's cycle is slow. The paper's first stage of evolution asked only for the
          order 1, 2, 3, 4.
        </p>
      </Section>

      <Section id="line" n={4} title="Why only three">
        <p>
          Why not a fourth resting state? The paper's answer is about what E can do to the circuit. Holding E at a value
          adds a fixed amount to each neuron's input, and in the plane of the two inputs the possible portraits are
          separated by bifurcation curves (as in the CTRNN explorable's map). The proxy can only move the circuit along
          one straight line in that plane, from where it sits at E = 0 to where it sits at E = 1 (the paper's Figure 5).
        </p>
        <WhenNear minHeight={480}><InputPlaneFigure circuit={PAPER2.circuit} onSeen={mark} /></WhenNear>
        <Goal done={!!seen.swept}>Take E from 0 to 1, and watch what each crossing of a curve does to the portrait.</Goal>
        <p>
          Four resting states need the two nullclines to cross each other as often as they can, nine times. A cycle
          through all four corners needs them to fit one inside the other. Shifting both nullclines along a line,
          the paper argues, cannot carry a circuit from the cycle to the nine crossings. The best a line can do is the
          cycle at one end and three resting states at the other.
        </p>
        <Aside title="How the curves are found">
          <p>
            The saddle-node and Hopf curves are traced by numerical continuation in the two inputs, as on the CTRNN
            explorable's map; the thick line is just (gw<sub>1</sub> E, gw<sub>2</sub> E) for E from 0 to 1. A test
            follows the line and checks the number of equilibria on each side of every curve it crosses.
          </p>
        </Aside>
      </Section>

      <Section id="score" n={5} title="A high score, another way">
        <p>
          The paper reports that its evolutionary searches found circuits like this one 93 times in 100. Ours, following
          its description, did not. Of 40 runs, 24 reached 70% or more on the paper's measure, but none of those 24 has
          three resting states and a cycle. Most found another way to score.
        </p>
        <Predict question="One of our evolved two-neuron circuits scores 97% on the paper's test, better than any two-neuron circuit with the proxy on its inputs that the paper reports. Make each environment last five times as long. Its score will:"
          options={[{ label: 'Stay about the same' }, { label: 'Fall to almost nothing', correct: true }, { label: 'Rise, with more time to settle' }]}>
          It has resting states in only two regions. It holds the third environment on a slow transient that happens
          to last longer than 200 time units, and it relies on the environments coming in the order 1, 2, 3, 4.
          Given longer, it drifts out of the region, and it is not adapted at all in other orders.
        </Predict>
        <WhenNear minHeight={420}><ScoreFigure choices={scores} onSeen={mark} /></WhenNear>
        <Goal done={!!seen['transient-1000']}>Run the slow-transient circuit with environments of 1000 time units.</Goal>
        <Goal done={!!seen['paper2-1000'] || !!seen['evolved2-1000']}>Compare a circuit with three resting states at the same length.</Goal>
        <p>
          A circuit with three resting states and a cycle keeps its score at any length of environment, because it
          rests. That is the mechanism the paper describes, and it is what the paper's figures show. Our evolution
          found it when we confined the proxy's input weights to the range the paper's text states, [−0.5, 0.5]
          (3 runs of 30), and the circuit labelled "evolved here: two neurons, three resting states" is one of those.
          The paper's own circuit, read off its figures, needs a weight of 4.33, outside that range, so the text and the
          figures disagree, and we could not find what in the paper's setup made the mechanism so common.
        </p>
        <Aside title="Our runs, next to the paper's">
          <div className="xp-table-wrap">
            <table className="xp-table">
              <thead><tr><th>Condition</th><th>Paper</th><th>Here</th></tr></thead>
              <tbody>
                <tr><th>Two neurons</th><td>about 75%, three resting states and a cycle, 93 of 100 runs</td><td>median 75%; 24 of 40 runs at 70% or more, none with three resting states (inputs from E in [−10, 10]); 3 of 30 with them (in [−0.5, 0.5])</td></tr>
                <tr><th>Three neurons, two constrained</th><td>above 98% in 38 of 100 runs</td><td>17 of 40 above 98% on the fixed order; 9 of 40 above 98% on random orders after the second stage</td></tr>
                <tr><th>Two neurons, E on the gains</th><td>one circuit shown</td><td>9 of 20 runs adapt to all four environments in any order</td></tr>
              </tbody>
            </table>
          </div>
          <p>
            Population 100, center-crossing seeding and the parameter ranges are the paper's; the selection scheme,
            mutation, the second stage's design and the proxy's time constant are ours, because the paper does not give
            them. The commands that reproduce every circuit on this page, and the full list of choices, are in the
            project's plan.
          </p>
        </Aside>
      </Section>

      <Section id="third" n={6} title="A third neuron">
        <p>
          The paper's way past three is a third neuron that no environment constrains (its Figures 7 to 9). It is free
          to do whatever helps, and in the circuits found it does two jobs. With E at 0 it is off in the resting states
          of environments 1 and 4 and on in those of 2 and 3, so together with the other two it supports four resting
          states. And when E rises, it joins the cycle.
        </p>
        <WhenNear minHeight={560}><LiveFigure choices={third} onSeen={onThird} /></WhenNear>
        <Goal done={all4('third')}>Adapt it to all four environments.</Goal>
        <Goal done={['1-3', '3-1', '2-4', '4-2'].some((m) => seen[`third:move-${m}`])}>Change straight to the opposite corner (1 to 3, or 2 to 4).</Goal>
        <p>
          Watch <b style={{ color: c3 }}>neuron 3</b> in the traces and the nullclines of <b style={{ color: c1 }}>neuron 1</b> and{' '}
          <b style={{ color: c2 }}>neuron 2</b> in the square: the square shows the slice with neuron 3 held at its present
          output, and its nullclines move whenever neuron 3 does. To the constrained pair, neuron 3 is a second input
          that the circuit sets for itself. The proxy moves the pair along one line in their input plane, and neuron 3
          moves them along another, so between them they reach configurations that one line cannot.
        </p>
        <p>
          The paper found such circuits in 38 of 100 runs, and they could move between any two environments. Ours
          agree: 9 of 40 runs ended above 98% on random orders, and this one re-adapts in 7 to 39 time units from any
          environment to any other.
        </p>
      </Section>

      <Section id="gains" n={7} title="Turning the gains">
        <p>
          The other way out keeps two neurons and changes what E acts on. In the paper's last two-neuron experiment the
          proxy changes each neuron's gain instead of its input: g<sub>i</sub> = 1 + sw<sub>i</sub> E. The paper points
          out that neuromodulators are known to change the intrinsic properties of real neurons in much this way.
          Lowering a gain flattens that neuron's sigmoid, and the nullclines twist instead of sliding. The twist can take
          them from crossing nine times to fitting inside each other (its Figure 10).
        </p>
        <WhenNear minHeight={560}><LiveFigure choices={gains} onSeen={onGain} /></WhenNear>
        <Goal done={all4('gain')}>Adapt it to all four environments, in any order.</Goal>
        <p>
          Watch the square while E rises: the nine crossings come apart, and what is left is one unstable equilibrium
          inside a cycle that passes every corner. When E falls the crossings come back, with a resting state in each
          region. Of our 20 runs with the proxy on the gains, 9 got through the first stage; all 9 then moved between any
          two environments, and 8 of them have a resting state in every region, as this one does.
        </p>
        <Aside title="About the paper's gain circuit">
          <p>
            Its weights, biases and gain weights come from the nullclines of the paper's Figure 10, and the ratio of its
            two time constants from the shape of the cycle drawn there. A phase portrait does not fix how fast the
            neurons are or how slow E is, so those are ours: the fastest neurons the paper's range allows, and a proxy
            twice as slow as the faster neuron. With a much slower proxy this circuit stops managing every transition.
          </p>
        </Aside>
      </Section>

      <Section id="bigger" n={8} title="Bigger networks">
        <p>
          With three constrained neurons there are eight environments, at the corners of a cube. Evolving for the task
          directly worked poorly, so the paper split it into the three things an ultrastable network has to do, and
          evolved for each with fitness functions that look at the dynamics rather than at behaviour.
        </p>
        <div className="xp-table-wrap">
          <table className="xp-table">
            <thead><tr><th>Evolved for</th><th>Result in the paper</th></tr></thead>
            <tbody>
              <tr><th>As many resting states as corners (E at 0)</th><td>easy: 9 of 10 five-neuron networks had all 32</td></tr>
              <tr><th>One trajectory past every corner (E at 1)</th><td>easy: 5 of 10 five-neuron networks passed all 32</td></tr>
              <tr><th>Both at once</th><td>hard: none of 50 runs with three or four neurons, 4 of 50 with five, and those did not always manage the transitions</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          Each half scales well; putting them together in one network is what is hard. A quick check of our own, with
          far fewer generations than the paper's, points the same way for three neurons: the resting states alone were
          found in 2 of 3 runs and the trajectory alone in 4 of 5, but the two together in none of 4.
        </p>
      </Section>

      <Section id="ashby" n={9} title="Ashby, revisited">
        <p>
          Here are all the circuits on this page. Let the environment change by itself, or choose it, and compare how
          each one explores.
        </p>
        <WhenNear minHeight={560}><LiveFigure choices={sandbox} basinsOption /></WhenNear>
        <div className="xp-summary">
          <h3>What the small networks show</h3>
          <ul>
            <li>A network can re-adapt as the Homeostat did with nothing in it that jumps or is random: its proxy for an essential variable reshapes its own phase portrait.</li>
            <li>While adapted, it needs a repertoire of resting states, one for each condition it can meet; while not, an exploratory regime that passes through their basins.</li>
            <li>The exploration here is a limit cycle, so the order of trials is fixed: it always tries the regions in the same order, and finds only what the cycle passes.</li>
            <li>With E on the inputs, two neurons manage three environments out of four. A third, free neuron or a proxy that changes gains manages all four.</li>
            <li>Building the repertoire and the exploration separately is easy; getting one network to do both is the hard part.</li>
          </ul>
        </div>
        <p>
          <b style={{ color: red }}>E</b> takes the place of Ashby's relay and step-mechanism together, and that changes the
          picture of adaptation. In the Homeostat the trials were random and the machine had no say in what came next.
          Here the trials are a trajectory of the network's own dynamics, laid down by evolution, and the paper's
          discussion makes the point that this is where an evolutionary history would leave its mark: a lineage that
          met certain changes of environment would be expected to explore toward the dynamics that served it before.
          It also suggests that the exploration could be richer than a cycle, chaotic for example, and that a slower
          variable could learn which sequences of environments come up, a step toward habits.
        </p>
        <p>
          A different line of work, begun by Ezequiel Di Paolo (2000), kept Ashby's separation and put it inside the
          neurons: each neuron's own activity is the essential variable, and its synapses change while that activity is
          out of bounds. See <a href="#/explore/homeostatic">Adapting to an upside-down world</a>.
        </p>
        <p className="muted small">
          Eduardo J. Izquierdo, Miguel Aguilera and Randall D. Beer (2013), "Analysis of ultrastability in small
          dynamical recurrent neural networks", <i>Advances in Artificial Life, ECAL 2013</i>, MIT Press, pages 51–58,
          doi 10.7551/978-0-262-31709-2-ch008. W. Ross Ashby (1960), <i>Design for a Brain</i>, 2nd edition. The
          paper's two circuits on this page were reconstructed from its figures; the others were evolved here from its
          text, and the evolution's settings that the paper does not give are ours.
        </p>
        <p><a href="#/explore/ashby3">← Design for a Brain, part 3</a> · <a href="#/explore">All explorables</a></p>
      </Section>
    </Article>
  );
}
