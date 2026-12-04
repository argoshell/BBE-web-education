// "Learning without changing weights": associative learning in CTRNNs with fixed parameters (Izquierdo, Harvey & Beer
// 2008), using the circuits printed in the paper's appendix.

import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { CorrelationFigure, EditFigure, ForgetFigure, HookFigure, MapFigure, SandboxFigure, StrobeFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Which temperature means food?' },
  { id: 'synapses', title: 'Learning without synapses' },
  { id: 'task', title: 'The task' },
  { id: 'machine', title: 'A little machine' },
  { id: 'continuum', title: 'A continuum of machines' },
  { id: 'memory', title: 'Where is the memory?' },
  { id: 'forget', title: 'Forgetting' },
  { id: 'really', title: 'Is it really learning?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function LearningExplorable() {
  return (
    <Article title="Learning without changing weights" kicker="Explorable explanation · Associative learning in a fixed circuit" sections={sections}>
      <Section id="hook" n={0} title="Which temperature means food?">
        <p className="xp-lede">
          The worm <i>C. elegans</i> learns which temperature it found food at, and afterwards heads for that temperature.
          Here is a much-simplified version: food arrives together with some temperature; later, the agent should open its
          mouth only when it feels that same temperature again. The temperature changes from one "lifetime" to the next, so
          the right answer can't be built in. It has to be learned.
        </p>
        <HookFigure />
        <p>
          The agent is a circuit of five neurons, and it gets almost every test right. Yet while it learns, nothing in it
          changes: not a weight, not a bias, not a time constant. Every parameter is fixed for its whole life.
        </p>
      </Section>

      <Section id="synapses" n={1} title="Learning without synapses">
        <p>
          In neuroscience and in neural network models alike, learning usually means changing connection strengths.
          Eduardo Izquierdo, Inman Harvey and Randall Beer (2008) put it plainly: "synaptic plasticity is conventionally
          thought to be both necessary and sufficient to account for learning and memory". That splits a nervous system in
          two: fast neural activity that produces behavior, and slow synaptic change that learns.
        </p>
        <p>
          But nothing forces that split. As they argue, "the concept of plasticity is basically no more or less than change on
          different timescales", and in a recurrent dynamical network, "activity occurring over multiple timescales is
          practically inevitable". So let evolution find a circuit with fixed parameters that has to learn during its
          lifetime, and see how it does it. Brian Yamauchi and Beer (1994) did this first, with landmark learning; Phattanasri,
          Chiel and Beer (2007) analyzed a circuit that learned which of two stimuli came with food. Izquierdo and colleagues
          asked whether the same could work when the stimulus to be learned can be anything on a continuum.
        </p>
      </Section>

      <Section id="task" n={2} title="The task">
        <p>
          The circuit has two sensors, temperature and food, and one output, the mouth. A lifetime is a series of events
          (follow them in the opening figure):
        </p>
        <ul>
          <li><b>Pairing:</b> food and a temperature arrive together.</li>
          <li>A random <b>delay</b>.</li>
          <li><b>Test:</b> a temperature alone. Afterwards the mouth should be open if it was the paired temperature, closed otherwise.</li>
          <li>A short wait, then a <b>reward</b> (food) if the mouth was right, or a punishment if it was wrong.</li>
          <li>More tests, and at any point a new pairing with a different temperature, which the agent must now learn instead.</li>
        </ul>
        <p>
          Evolution chose the circuit's weights, biases and time constants. During a lifetime they never change.
        </p>
      </Section>

      <Section id="machine" n={3} title="A little machine">
        <p>
          Start with the easy version: only two temperatures, cold (1) and hot (2). The best circuit for this, printed in
          the paper's appendix, has three nodes and answers 98% of tests correctly. To see how, look at its state at the end of
          each event (pairing, delay, test, reward) over many lifetimes.
        </p>
        <WhenNear minHeight={320}><StrobeFigure /></WhenNear>
        <p>
          In <i>Two temperatures</i> the states fall into separate groups, one set for each temperature that came with food
          (stretched into strands, because the circuit is still moving when the snapshot is taken).
          The circuit behaves like a <b>finite state machine</b>: a handful of distinct states ("paired with cold, after a
          test", "paired with hot, after a reward", ...) and transitions between them triggered by the inputs. Izquierdo and
          colleagues drew this machine explicitly. Notice that it learns from the pairing alone: "a successful circuit will
          never have to experience a negative reward".
        </p>
      </Section>

      <Section id="continuum" n={4} title="A continuum of machines">
        <p>
          Now let the paired temperature be anything between 1 and 2, and the tests too. No finite set of states can remember
          a number from a continuum. The paper found that this needed at least five nodes: "evolutionary runs for the
          continuous task were successful only with circuits of size five and larger". The best one answers 97% of tests
          correctly.
        </p>
        <WhenNear minHeight={340}><MapFigure /></WhenNear>
        <p>
          The mouth opens along the diagonal, where the test matches the pairing, and stays shut elsewhere: it has learned
          the temperature, whatever it was. In <i>A continuum</i> in step 3, its strobed states form smooth bands rather than
          clusters, shading from cold to hot. Izquierdo and colleagues called this a <b>continuous state machine</b>, "a
          manifold of finite state machines": one little machine for each temperature, blending into its neighbors.
        </p>
      </Section>

      <Section id="memory" n={5} title="Where is the memory?">
        <p>
          The five nodes don't all work alike. Their time constants are 1.8, 16.9, 1.6, 74.0 and 1.1: three nodes as fast as
          evolution allowed, and two that are 10 to 70 times slower. The paper found this in every one of its best five-node
          circuits: "at least one (but in some cases two) of the neural components evolved to be much slower acting (by at
          least an order of magnitude)".
        </p>
        <WhenNear minHeight={300}><CorrelationFigure /></WhenNear>
        <p>
          All the nodes reflect the paired temperature at some moments, but only the two slow nodes hold on to it from the
          pairing through the tests, waits and rewards that follow (they dip in the rest before the next test, and recover). If the slow nodes are the memory, overwriting them should replace
          what the circuit has learned.
        </p>
        <Predict question="Food came with 1.2. Just after the pairing, overwrite the two slow nodes with the state a pairing at 1.8 leaves. The test is 1.8. What does the mouth do?"
          options={[{ label: 'stays closed: food came with 1.2' }, { label: 'opens: the circuit now acts as if food came with 1.8', correct: true }]}>
          It opens, and when tested on 1.2 it keeps its mouth shut, exactly as if the food had come with 1.8. Overwriting the
          three fast nodes instead changes nothing.
        </Predict>
        <WhenNear minHeight={360}><EditFigure /></WhenNear>
        <p>
          Here, "the dynamics of the slower acting components" instantiated the memory trace, in the paper's words. The
          slow nodes play the part that changing weights play in a conventional model, without being weights. The fast nodes
          read them out, compare with the current temperature, and drive the mouth.
        </p>
      </Section>

      <Section id="forget" n={6} title="Forgetting">
        <p>
          A memory held in slowly changing activity isn't permanent. Each test pushes the circuit around a little. How long
          does the learned temperature last?
        </p>
        <WhenNear minHeight={320}><ForgetFigure /></WhenNear>
        <p>
          It depends on what happens next. If the later tests keep presenting the paired temperature, the memory holds. If
          they never do, it fades fast, in what the paper calls "a classical exponential decay curve", like the forgetting
          curves of experimental psychology since Ebbinghaus. The paper argues that this is a feature: "remembering recent
          experiences is usually more important than older ones. For example, you would like to remember where you parked your
          car this morning, not necessarily all of the locations on previous days!"
        </p>
      </Section>

      <Section id="really" n={7} title="Is it really learning?">
        <p>
          Isn't this just evolution doing the learning, with the circuit replaying what it was given? No: evolution "cannot
          'know' a priori whether the network will have to open or close its mouth for cold or hot temperatures. This the
          network must learn during its lifetime." What evolution built is a circuit that can learn, and it can keep doing so:
          paired again and again with new temperatures, far more often than in evolution, it relearns each time, "as if
          relearning resets the state of the circuit entirely".
        </p>
        <p>
          The paper offers a way to see the slow nodes: "a network of slow nodes and fast nodes might be understood to resemble
          a network of slow weights and fast nodes ... These nodes just don't happen to be labeled as 'weights'." The line
          between "activity" and "learning" turns out to be a matter of timescale, not of mechanism. And, as in the other
          explorables on this site, the states that matter are not resting places: "the evolutionary algorithm has shaped the
          transient dynamics of the circuits to solve the task at hand, not its attractor structure".
        </p>
        <Aside title="What the model leaves out">
          <p>
            A real worm moves up and down its temperature gradient, so what it senses next depends on what it does. Here, as
            the authors note, "the situation is more akin to traditional psychology experiments, where the experimenter
            immobilizes the subject ... while applying different stimuli". The other explorables on this site show what changes
            when the loop through body and world is closed.
          </p>
        </Aside>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>Design a lifetime: what food comes with, three tests, then a new pairing, and watch either circuit.</p>
        <WhenNear minHeight={400}><SandboxFigure /></WhenNear>
        <ul>
          <li>How close can a test temperature be to the paired one before the 5-node circuit wrongly opens its mouth?</li>
          <li>Pair with one temperature, test three times with different ones, then test with the paired one. Has it forgotten?</li>
          <li>With the 3-node circuit, does the second pairing always overwrite the first?</li>
        </ul>
        <p>
          The <a href={hashFor('learning')}>associative learning lab</a> has the full model: every node's trace, the circuit's
          equilibria as the temperature changes, information measures, and evolution of your own learners.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A circuit with fixed weights, biases and time constants can learn during its lifetime.</li>
            <li>For two stimuli it acts like a finite state machine; for a continuum, like a smooth family of them.</li>
            <li>The memory lives in a couple of slow nodes: overwrite them and the circuit "remembers" something else.</li>
            <li>The memory fades unless it is refreshed, in a forgetting curve like those of psychology.</li>
            <li>Learning and activity differ in timescale, not in kind.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: E. Izquierdo, I. Harvey & R. D. Beer (2008), Associative learning on a continuum in evolved
          dynamical neural networks, <i>Adaptive Behavior</i> 16(6): 361–384. P. Phattanasri, H. J. Chiel & R. D. Beer (2007), The
          dynamics of associative learning in evolved model circuits, <i>Adaptive Behavior</i> 15(4): 377–396. B. Yamauchi & R. D.
          Beer (1994), Sequential behavior and learning in evolved dynamical neural networks, <i>Adaptive Behavior</i> 2(3):
          219–246.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
