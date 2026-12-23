// "Learning without synaptic plasticity": associative learning in CTRNNs with fixed parameters (Izquierdo, Harvey & Beer
// 2008), using the circuits printed in the paper's appendix.

import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { CorrelationFigure, EditFigure, ForgetFigure, HookFigure, MapFigure, SandboxFigure, StrobeFigure } from './figures';
import { StrategiesFigure } from './strategies';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Which temperature means food?' },
  { id: 'synapses', title: 'Learning without synapses' },
  { id: 'task', title: 'The task' },
  { id: 'machine', title: 'A little machine' },
  { id: 'continuum', title: 'A continuum of machines' },
  { id: 'memory', title: 'Where is the memory?' },
  { id: 'forget', title: 'Forgetting' },
  { id: 'really', title: 'Is it really learning?' },
  { id: 'strategies', title: 'Four ways to look right' },
  { id: 'plastic', title: 'Plastic synapses, used like neurons' },
  { id: 'sandbox', title: 'Your turn' },
];

export function LearningExplorable() {
  return (
    <Article id="learning" sections={sections}>
      <Section id="hook" n={0} title="Which temperature means food?">
        <p className="xp-lede">
          Can something learn when none of its synaptic connections change? For decades the dominant answer, held so firmly
          that it is close to dogma, has been no: learning and memory are changes in the strength of synapses. The
          worm <i>C. elegans</i> learns which temperature it found food at, and afterwards heads for that temperature.
          Here is a much-simplified version: food arrives together with some temperature; later, the agent should open its
          mouth only when it feels that same temperature again. The temperature changes from one “lifetime” to the next, so
          the right answer can’t be built in. It has to be learned.
        </p>
        <HookFigure />
        <p>
          The agent is a circuit of five neurons, and it gets almost every test right. Yet while it learns, none of its
          parameters changes: not a weight, not a bias, not a time constant. All of them are fixed for its whole life.
        </p>
      </Section>

      <Section id="synapses" n={1} title="Learning without synapses">
        <p>
          The view runs through neuroscience and neural network models alike: learning means changing connection strengths.
          Eduardo Izquierdo, Inman Harvey and Randall Beer (2008) put it plainly: “synaptic plasticity is conventionally
          thought to be both necessary and sufficient to account for learning and memory”. That splits a nervous system in
          two: fast neural activity that produces behavior, and slow synaptic change that learns.
        </p>
        <p>
          But nothing forces that split. As they argue, “the concept of plasticity is basically no more or less than change on
          different timescales”, and in a recurrent dynamical network, “activity occurring over multiple timescales is
          practically inevitable”. So let evolution find a circuit with fixed parameters that has to learn during its
          lifetime, and see how it does it. Brian Yamauchi and Beer (1994) did this first, with landmarks and with the
          sequences on the page <a href="#/explore/sequence">Sequences without a clock</a>; Phattanasri,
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
          Evolution chose the circuit’s weights, biases and time constants. During a lifetime they never change.
        </p>
      </Section>

      <Section id="machine" n={3} title="A little machine">
        <p>
          Start with the easy version: only two temperatures, cold (1) and hot (2). The best circuit for this, printed in
          the paper’s appendix, has three nodes and answers 98% of tests correctly. To see how, look at its state at the end of
          each event (pairing, delay, test, reward) over many lifetimes.
        </p>
        <WhenNear minHeight={320}><StrobeFigure /></WhenNear>
        <p>
          In <i>Two temperatures</i> the states fall into separate groups, one set for each temperature that came with food
          (stretched into strands, because the circuit is still moving when the snapshot is taken).
          The circuit behaves like a <b>finite state machine</b>: a handful of distinct states (“paired with cold, after a
          test”, “paired with hot, after a reward”, ...) and transitions between them triggered by the inputs. Izquierdo and
          colleagues drew this machine explicitly. Notice that it learns from the pairing alone: “a successful circuit will
          never have to experience a negative reward”.
        </p>
      </Section>

      <Section id="continuum" n={4} title="A continuum of machines">
        <p>
          Now let the paired temperature be anything between 1 and 2, and the tests too. No finite set of states can remember
          a number from a continuum. The paper found that this needed at least five nodes: “evolutionary runs for the
          continuous task were successful only with circuits of size five and larger”. The best one answers 97% of tests
          correctly.
        </p>
        <WhenNear minHeight={340}><MapFigure /></WhenNear>
        <p>
          The mouth opens along the diagonal, where the test matches the pairing, and stays shut elsewhere: it has learned
          the temperature, whatever it was. In <i>A continuum</i> in step 3, its strobed states form smooth bands rather than
          clusters, shading from cold to hot. Izquierdo and colleagues called this a <b>continuous state machine</b>, “a
          manifold of finite state machines”: one little machine for each temperature, blending into its neighbors.
        </p>
      </Section>

      <Section id="memory" n={5} title="Where is the memory?">
        <p>
          The five nodes don’t all work alike. Their time constants are 1.8, 16.9, 1.6, 74.0 and 1.1: three nodes as fast as
          evolution allowed, and two that are 10 to 70 times slower. The paper found this in every one of its best five-node
          circuits: “at least one (but in some cases two) of the neural components evolved to be much slower acting (by at
          least an order of magnitude)”.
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
          Here, “the dynamics of the slower acting components” instantiated the memory trace, in the paper’s words. The
          slow nodes play the part that changing weights play in a conventional model, without being weights. The fast nodes
          read them out, compare with the current temperature, and drive the mouth.
        </p>
      </Section>

      <Section id="forget" n={6} title="Forgetting">
        <p>
          A memory held in slowly changing activity isn’t permanent. Each test pushes the circuit around a little. How long
          does the learned temperature last?
        </p>
        <WhenNear minHeight={320}><ForgetFigure /></WhenNear>
        <p>
          It depends on what happens next. If the later tests keep presenting the paired temperature, the memory holds. If
          they never do, it fades fast, in what the paper calls “a classical exponential decay curve”, like the forgetting
          curves of experimental psychology since Ebbinghaus. The paper argues that this is a feature: “remembering recent
          experiences is usually more important than older ones. For example, you would like to remember where you parked your
          car this morning, not necessarily all of the locations on previous days!”
        </p>
      </Section>

      <Section id="really" n={7} title="Is it really learning?">
        <p>
          Isn’t this just evolution doing the learning, with the circuit replaying what it was given? No: evolution “cannot
          ‘know’ a priori whether the network will have to open or close its mouth for cold or hot temperatures. This the
          network must learn during its lifetime.” What evolution built is a circuit that can learn, and it can keep doing so:
          paired again and again with new temperatures, far more often than in evolution, it relearns each time, “as if
          relearning resets the state of the circuit entirely”.
        </p>
        <p>
          The paper offers a way to see the slow nodes: “a network of slow nodes and fast nodes might be understood to resemble
          a network of slow weights and fast nodes ... These nodes just don’t happen to be labeled as ‘weights’.” The line
          between “activity” and “learning” turns out to be a matter of timescale, not of mechanism. And, as for the
          circle catcher in <a href="#/explore/visual">Active categorical perception</a>, what matters is not where the
          circuit would come to rest: “the evolutionary algorithm has shaped the
          transient dynamics of the circuits to solve the task at hand, not its attractor structure”.
        </p>
        <Aside title="What the model leaves out">
          <p>
            A real worm moves up and down its temperature gradient, so what it senses next depends on what it does. Here, as
            the authors note, “the situation is more akin to traditional psychology experiments, where the experimenter
            immobilizes the subject ... while applying different stimuli”. Pages such as
            <a href="#/explore/chemotaxis">Klinotaxis</a> and <a href="#/explore/visual">Active categorical
            perception</a> show what changes when the loop through body and world is closed.
          </p>
        </Aside>
      </Section>

      <Section id="strategies" n={8} title="Four ways to look right">
        <p>
          If learning is just dynamics on a slow timescale, evolution should find it easily. It doesn’t. Phattanard
          Phattanasri, Hillel Chiel and Randall Beer (2007), whose work Izquierdo and colleagues built on, found it
          surprisingly hard to evolve, and worked out why. Their task, abstracted from experiments on food learning in the sea
          slug <i>Aplysia</i>, has two foods, ▲ and ▼, told apart by smell. In environment A the ▲ food is edible and the ▼ food
          is not; in environment B it is the other way round. After each meal a delayed signal, like one from the gut, says
          whether opening the mouth was right.
        </p>
        <p>
          Only one way of acting gets every trial right: learn which environment you are in from the signal, and answer each
          smell accordingly. But three simpler strategies can do well in the right world, without learning anything about the
          foods.
        </p>
        <WhenNear minHeight={420}><StrategiesFigure /></WhenNear>
        <p>
          Each simpler strategy pays off in its own kind of world: a fixed action where one food dominates and the environment
          stays put, a fixed response where the environment stays put, the law of effect where one food dominates, however
          often the environment changes. In a population of random circuits, these strategies are what evolution finds first,
          and if the trials favor them, they take over before association has a chance. So the authors showed every circuit
          every possible sequence of smells and changed its environment at random, the world of the goal, where nothing but
          association pays.
        </p>
        <p>
          That was not enough on its own. A circuit that learned correctly but opened its mouth a little late could score
          worse than a fixed strategy with neat timing, so the mouth was judged mostly at the middle of its window. The
          unavoidable mistake after each change of environment was given no weight. And trials were added a few at a time,
          from sequences of two up to eight. Over a hundred trial runs, they report, all three measures were needed.
        </p>
        <Aside title="What the paper’s circuits did">
          <p>
            With these measures, most searches for three-neuron circuits with fixed weights succeeded. The best got almost
            every trial right, including in sequences much longer than it had evolved on. Like the two-temperature circuit in <i>A little machine</i>, it held
            the environment in which of two resting states its activity sat near, and its states at the end of each smell
            and each signal fell into clusters that act as a finite state machine. The authors stress that such a machine
            summarizes the circuit’s usual behavior: it is not the circuit, whose states are not all resting places and
            which may respond to other disturbances in ways the machine doesn’t describe.
          </p>
        </Aside>
      </Section>

      <Section id="plastic" n={9} title="Plastic synapses, used like neurons">
        <p>
          What if the circuit is given what textbook learning uses, synapses that change with activity? Phattanasri and
          colleagues gave their circuits a Hebbian rule (Floreano and Mondada’s covariance rule, which strengthens a
          connection when the two neurons’ outputs are close and weakens it when they are far apart) and let evolution set
          each synapse’s learning rate.
        </p>
        <p>
          Plasticity didn’t make the task easier. Searches with four or five plastic neurons all failed, and only two of
          fifteen with six succeeded. The circuits that did succeed didn’t use their synapses to store what they learned
          over trials: their learning rates were so fast that the weights changed as quickly as the neurons, too fast to
          integrate even a single trial. The weights acted, in the authors’ words, “more like additional neuronal degrees of
          freedom”. When the learning rates were forced to be slow, no search fully succeeded. The best circuit could
          change from one environment to the other once, but never back: a critical period, not learning.
        </p>
        <p>
          These results are the paper’s, not reproduced here. They point the same way as the circuits on this page: what
          counts as learning is a matter of behavior on a slow timescale, and whether its mechanism is a synapse, a slow
          neuron or a basin of attraction has to be found out case by case.
        </p>
      </Section>

      <Section id="sandbox" n={10} title="Your turn">
        <p>Design a lifetime: what food comes with, three tests, then a new pairing, and watch either circuit.</p>
        <WhenNear minHeight={400}><SandboxFigure /></WhenNear>
        <ul>
          <li>How close can a test temperature be to the paired one before the 5-node circuit wrongly opens its mouth?</li>
          <li>Pair with one temperature, test three times with different ones, then test with the paired one. Has it forgotten?</li>
          <li>With the 3-node circuit, does the second pairing always overwrite the first?</li>
        </ul>
        <p>
          The <a href={hashFor('learning')}>associative learning lab</a> has the full model: every node’s trace, the circuit’s
          equilibria as the temperature changes, information measures, and evolution of your own learners.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A circuit with fixed weights, biases and time constants can learn during its lifetime.</li>
            <li>For two stimuli it acts like a finite state machine; for a continuum, like a smooth family of them.</li>
            <li>The memory lives in a couple of slow nodes: overwrite them and the circuit “remembers” something else.</li>
            <li>The memory fades unless it is refreshed, in a forgetting curve like those of psychology.</li>
            <li>Learning and activity differ in timescale, not in kind.</li>
            <li>Simpler strategies than association can score well in the right world, which is why learning is hard to evolve.</li>
            <li>Given plastic synapses, evolved circuits used them as fast extra neurons rather than as slow stores.</li>
          </ul>
        </div>
        <Sources ids={['izquierdo2008', 'phattanasri2007']} more={['yamauchi1994', 'yamauchi1994a']} />
      </Section>
    </Article>
  );
}
