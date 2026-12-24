// "Rhythms that homeostasis makes and mends": neurons that change their own excitability to stay in range can make a rhythm
// that stops without them (Stolting, Beer & Izquierdo 2023), and can bring back a three-neuron rhythm whose order none of
// them can sense, when the averages they aim for occur only with that order (Stolting & Beer 2026). Numbers checked in
// tests/homeorhythm.test.ts.

import data from '../../../sim/analysis/homeorhythmData.json';
import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { CommonFigure, LoneFigure, PaceFigure, PairFigure } from './figures';
import { OrderFigure, RecoverFigure, TargetsFigure } from './stomach';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'A neuron that stays in range' },
  { id: 'cases', title: 'Switching it off' },
  { id: 'common', title: 'How common, and how fast' },
  { id: 'stomach', title: 'A rhythm with an order' },
  { id: 'back', title: 'Finding the way back' },
  { id: 'targets', title: 'What the averages can tell' },
  { id: 'means', title: 'Parameters or states?' },
  { id: 'summary', title: 'What you built' },
];

const size = (n: number) => data.sizes.find((s) => s.n === n)!;
const pct = (v: number) => `${Math.round((100 * v) / data.circuits)}%`;
const all = data.trios.length, always = data.trios.filter((t) => t.back === 25).length;

export function RhythmExplorable() {
  return (
    <Article id="rhythm" sections={sections}>
      <Section id="hook" n={0} title="A neuron that stays in range">
        <p className="xp-lede">
          Neurons look after themselves. One that has been too quiet for a while makes itself easier to excite, and one that has been too
          active makes itself harder. This is <i>homeostatic plasticity</i>, and it is usually described as a caretaker: it tunes
          a circuit until the circuit works, and then gets out of the way. But does it get out of the way? And how can neurons that
          each know only how active they are themselves repair something that no single one of them does?
        </p>
        <p>
          Start with one neuron. Its bias sets how easily it is excited. While its output is below a quarter the bias rises, while
          it is above three quarters the bias falls, and in between nothing changes. On{' '}
          <a href="#/explore/ctrnn">Continuous-time recurrent neural networks</a>, a single neuron could hold a memory if it excited
          itself strongly enough, but it could never oscillate.
        </p>
        <LoneFigure />
        <p>
          With weak self-excitation the bias drifts until the neuron is in range, and stays there, as the caretaker story says. With
          strong self-excitation the neuron has no resting state inside the range: it rests either nearly silent or nearly saturated. Silent, it
          raises its bias until the low state disappears and it jumps up. Saturated, it lowers its bias until the high state
          disappears and it falls. It never arrives, so it goes round for ever. Hold the bias, and it simply comes to rest.
        </p>
        <Aside title="How strong is strong enough?">
          <p>
            Held at output <i>o</i>, a neuron with self-weight <i>w</i> is stable only if <i>w</i>·<i>o</i>(1 − <i>o</i>) is below 1. At the edges
            of the range, a quarter and three quarters, that gives <i>w</i> = 16/3, or about 5.3: above it, every equilibrium inside the range is unstable. The rhythm
            can already go on a little below that, because the bias overshoots.
          </p>
        </Aside>
      </Section>

      <Section id="cases" n={1} title="Switching it off">
        <p>
          Lindsay Stolting, Randall Beer and Eduardo Izquierdo (2023) came across this by accident. They evolved three-neuron
          circuits with homeostatic plasticity to oscillate at a given pace, then switched the plasticity off to see what it had been doing.
          In 7 of 50 circuits, the rhythm stopped dead.
        </p>
        <Predict question="A circuit has settled into a steady rhythm with its plasticity on. Switch the plasticity off, holding every bias where it is. What happens?"
          options={[{ label: 'the rhythm goes on: the tuning is done' }, { label: 'the rhythm stops' }, { label: 'it depends on the circuit, and even on the moment', correct: true }]}>
          It depends. Try the three circuits below. In one the rhythm always stops, in one it always goes on, and in one it depends on when you switch.
        </Predict>
        <WhenNear minHeight={620}><PairFigure /></WhenNear>
        <p>
          The yellow shows why. It marks the biases at which the circuit has a rhythm of its own, with nothing changing but the two neurons.
          Circuit B was brought into the yellow and stays there: the plasticity helped it get there and is no longer needed. Circuit A has no yellow at all.
          Like the lone neuron, it is carried round by its own bias, from one resting state to the other. Circuit C spends part of each
          cycle in the yellow and part outside. Stolting and colleagues call the three kinds <i>HP-independent</i>, <i>HP-enabled</i> and{' '}
          <i>partially HP-enabled</i> oscillation, HP being homeostatic plasticity.
        </p>
      </Section>

      <Section id="common" n={2} title="How common, and how fast">
        <p>
          Is circuit A an oddity? Draw circuits at random and see.
        </p>
        <WhenNear minHeight={420}><CommonFigure /></WhenNear>
        <p>
          It is the rule. Among random two-neuron circuits, {pct(size(2).on)} oscillate with their plasticity on, and few of those go
          on once it is off. In circuits of eight neurons, nearly all oscillate with it, {pct(size(8).off)} still do after it has been switched off, and {pct(size(8).never)} do
          if they never had it. So the caretaker story is true, but it is the smaller part: a spell of plasticity does leave a circuit more likely
          to oscillate, and most of the rhythms it brings are ones that it has to keep up.
        </p>
        <Predict question="Make the plasticity slower and slower. What happens to the three circuits’ rhythms?"
          options={[{ label: 'all three slow down with it' }, { label: 'the one that needs it slows down, the others hardly change', correct: true }, { label: 'nothing: the neurons set the pace' }]}>
          Circuit A waits for its bias to drift from one jump to the next, so it keeps the plasticity’s time. Circuits B and C keep
          the time of their neurons, and by the time the plasticity is slow, C has settled for good at a bias where it has a rhythm of its own.
        </Predict>
        <WhenNear minHeight={330}><PaceFigure /></WhenNear>
        <p>
          In animals, homeostatic plasticity takes hours or days, so it seems far too slow to have a part in a heartbeat or a step. Stolting
          and colleagues point out that there are slow rhythms too, such as the daily ones, and that the two timescales don’t have to be close: in their
          circuits, plasticity up to a hundred times slower than the neurons could still carry a slow rhythm.
        </p>
      </Section>

      <Section id="stomach" n={3} title="A rhythm with an order">
        <p>
          Now the opposite case: plasticity so slow that it can only tune. A crab’s stomach is worked by a small circuit whose
          neurons burst in turn: LP (lateral pyloric), then PY (pyloric), then PD (pyloric dilator), and around again. Cut the circuit off from
          the rest of the nervous system and the rhythm stops. Some days later it is back, and in the right order.
        </p>
        <p>
          Here is a circuit of three neurons with that rhythm. This site evolved it to match timings measured in lobsters, following Stolting
          and Beer (2026). A neuron counts as bursting while its output is above a half.
        </p>
        <WhenNear minHeight={680}><OrderFigure /></WhenNear>
        <p>
          The right order holds in a patch of the plane. Around it lie circuits whose neurons all burst, some of them just as much, but in another order, and
          further out some or all of the neurons stop.
        </p>
      </Section>

      <Section id="back" n={4} title="Finding the way back">
        <p>
          Let two of the neurons, LP and PD, regulate their biases, each toward an average output of its own. This time the regulation is at least
          75 times slower than any of the neurons.
        </p>
        <Predict question="Each neuron senses only its own average output, never the others’, and nothing senses the order. Can the right order come back?"
          options={[{ label: 'no: nothing in the circuit knows the order' }, { label: 'only by luck' }, { label: 'yes, reliably, if the averages are well chosen', correct: true }]}>
          It can. In this circuit, with these two averages, it comes back wherever the biases start. The next section takes apart why.
        </Predict>
        <WhenNear minHeight={680}><RecoverFigure /></WhenNear>
        <p>
          On the way the circuit may pass through several kinds of behavior. Real stomach circuits do something like it: while they recover, bouts of
          rhythm come and go before it returns for good (Luther and colleagues 2003).
        </p>
      </Section>

      <Section id="targets" n={5} title="What the averages can tell">
        <p>
          An average doesn’t say anything about order. The same three bursts in reverse order have the same averages. But the plasticity can’t
          reach every circuit there is, only the ones on this plane. So ask a narrower question: <i>among these</i>, are there averages that occur
          only when the order is right?
        </p>
        <WhenNear minHeight={760}><TargetsFigure /></WhenNear>
        <p>
          In circuit 1 there are. Aim there, and every circuit in the wrong order misses its targets, so it keeps changing; only the right ones
          can stay. In circuit 2, almost every pair of averages found with the right order is also found without it. The best targets
          have false friends elsewhere on the plane, and where a recovery ends depends on where it began. In circuit 3 some of the right
          averages are found nowhere else, but regulation works backward: across the purple patch, <i>raising</i> LP’s bias <i>lowers</i> its average, because of what the other two neurons
          do in return. A neuron that tries to correct itself there drives the circuit away.
        </p>
        <p>
          Of the {all} circuits evolved for this page, {always} have targets that bring them back after every one of 25 knocks. Stolting and Beer
          found such targets for 80 of their 100. When they let PY regulate its bias as well, 99 of the 100 could be brought back every time: one more
          average tells more circuits apart.
        </p>
        <Aside title="Why aim for a single value and not a range?">
          <p>
            In the first half of this page, neurons were content anywhere between a quarter and three quarters. A wide range is easy to satisfy, also for circuits that
            don’t work. Stolting and Beer evolved the plasticity itself, and it came out with narrow targets, because a narrow one leaves fewer wrong
            circuits a place to rest. Here each target is a single value.
          </p>
        </Aside>
      </Section>

      <Section id="means" n={6} title="Parameters or states?">
        <p>
          A model of a circuit usually comes with a list of things that change, its states, and a list of things that don’t, its parameters. Homeostatic
          plasticity moves items from the second list to the first. A circuit of <i>n</i> neurons that regulates all its weights and biases has <i>n</i> states and{' '}
          <i>n</i>² + <i>n</i> slower ones, and the rhythm of circuit A runs through both kinds. No analysis that takes the bias as fixed could find it.
        </p>
        <p>
          The second half turns on the same point. What the plasticity can repair isn’t settled by the rule alone, nor by the circuit alone, but
          by the rule and everything the circuit can become while following it. This is close to how Ashby saw the matter in{' '}
          <a href="#/explore/ashby3">Ultrastability and the Homeostat</a>: a system that changes until its essential variables are back within
          limits stays wherever they are, whether or not that is what anyone would call working. In{' '}
          <a href="#/explore/homeostatic">Homeostatic plasticity</a>, that gap between inner stability and good behavior shows up in a whole robot.
        </p>
      </Section>

      <Section id="summary" n={7} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>A single neuron can’t oscillate. One that regulates its own bias can, when it excites itself so strongly that no resting state is left inside its range.</li>
            <li>Some rhythms only needed plasticity to get started, some need it all the time, and some depend on the moment it is switched off.</li>
            <li>In random circuits, most rhythms that come with plasticity stop without it, and such a rhythm keeps the plasticity’s pace.</li>
            <li>Neurons that sense only their own averages can restore the order of a rhythm, if among all the circuits they can reach those averages occur only with that order.</li>
            <li>Where the averages also occur without it, recovery depends on the knock; and where the circuit answers a correction the wrong way round, regulation drives it off.</li>
          </ul>
        </div>
        <Aside title="This site’s choices">
          The plasticity rules, their target ranges and time constants (20 for biases and 40 for weights) are the papers’. The lone neuron is this site’s addition; the papers
          start from two and three neurons. The three two-neuron circuits were found for this page by random search and rounded. In them only neuron 1’s bias is regulated, as
          in the 2023 paper’s simplified system. That paper reports 635 rhythms among 1,000 random circuits of that simplified kind, while this site’s version
          gives about a quarter; with every weight and bias regulated the two agree (the paper’s 48% of two-neuron circuits, {pct(size(2).on)} here). The survey uses {data.circuits.toLocaleString('en-US')} circuits
          of each size, not 10,000. The stomach circuits were evolved with the site’s port of Beer’s TSearch and the paper’s score; the regulation has a
          time constant of 150 and targets of zero width, as in the paper’s analysis. Whether a circuit has targets that always work was judged from 25 knocks and up to 150 pairs of targets,
          a coarser search than the paper’s, so the share found here is a lower bound.
        </Aside>
        <Sources ids={['stolting2023', 'stolting2026']} more={['williams2004hp', 'golowasch1999', 'luther2003', 'prinz2004', 'beer2006']}>
          <p>
            Both papers by Stolting were read in full. Williams (2004), Golowasch and colleagues (1999), Luther and colleagues (2003) and Prinz and colleagues (2004) are described from
            their accounts. The data behind the survey and the stomach circuits come from scripts/homeorhythm-search.ts and are checked in the site’s tests.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
