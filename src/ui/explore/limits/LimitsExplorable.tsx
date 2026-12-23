// "What the method can't do yet": the three standing criticisms of evolving and analysing brain-body-environment models
// that Beer (2023, section 5) names, the critics' positions as their papers state them, Beer's replies where the site has
// them, and one scaling problem made concrete (after Beer 2006). Numbers checked in tests/limits.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Predict, WhenNear } from '../widgets';
import { CircuitFigure, ScalingFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Research in progress' },
  { id: 'questions', title: 'The questions it asks' },
  { id: 'scale', title: 'Does it scale?' },
  { id: 'understand', title: 'Can bigger circuits be understood?' },
  { id: 'experiment', title: 'Contact with experiment' },
  { id: 'others', title: 'Other methods too' },
  { id: 'summary', title: 'What you built' },
];

export function LimitsExplorable() {
  return (
    <Article id="limits" sections={sections}>
      <Section id="hook" n={0} title="Research in progress">
        <p className="xp-lede">
          How much can a few evolved neurons tell us about real brains and real behavior? Most of the agents on this
          site come from one method: evolve a model agent, a small neural circuit in a body in a world, and then take it apart with the tools of
          dynamics and, where they help, information. Randall Beer (2023) ends his account of that method by naming the lines
          along which it has been criticized, and by adding that other methods should be explored too.
        </p>
        <p>
          This page sets out those criticisms, what the critics argued, how Beer answered where his answers are on hand, and
          one of the problems in a form you can try. It is a page about open questions, so it settles none of them.
        </p>
      </Section>

      <Section id="questions" n={1} title="The questions it asks">
        <p>
          Beer frames the program as a set of questions. What dynamical structure do environments have, and what
          opportunities for behavior do they offer agents with different abilities? What structure do agents have, and how
          does it vary across scales of space and time? How do particular patterns of behavior arise from coupling agent and
          environment? How is an agent organized inside so that it can hold a behavior steady and also switch flexibly
          between behaviors? What physiology supports this, and could technology reproduce it?
        </p>
        <p>
          His own answer has been to study toy models, many of them on this site, and to make them a little more complicated
          at each step: locomotion, chemotaxis, categorization, affordances, memory, learning, relational categorization and
          more. The first two criticisms ask whether that ladder leads where it is meant to; the third asks what it stands on.
        </p>
      </Section>

      <Section id="scale" n={2} title="Does it scale?">
        <p>
          The first criticism is about scaling up to behavior that is cognitive enough to matter. Andy Clark and Josefa
          Toribio (1994) looked at the examples then offered against internal representation: Rodney Brooks’s robots, Beer’s
          evolved leg controllers for a six-legged walker, and Tim van Gelder’s steam-engine governor. Each, they argued,
          works where what matters can be picked up directly from the surroundings, so it cannot carry a general case. They
          called a problem “representation-hungry” when it involves reasoning about things absent, nonexistent or
          counterfactual, or responding to a property whose physical signs are many and varied, such as an object’s value;
          they stressed that this takes in everyday perception, not only abstract thought. Their sense of representation was
          broad, any inner state that stands in for what is absent or groups very different inputs together, and they held
          that dynamical tools can describe such states too. Shimon Edelman’s (2003) commentary on Beer’s categorization agent put the doubt in its title: will it scale up? Not, he
          argued, without representations. Beer replied to the commentaries in “Arches and stones in cognitive architecture”
          (2003).
        </p>
        <p>
          Beer’s response was a research strategy. In 1996 he proposed studying <i>minimally cognitive behavior</i>: the
          simplest behavior that raises cognitively interesting issues, rich enough to be worth studying and simple enough to
          evolve and analyze. He took up their term: to test whether representation is needed, a task has to be
          representation-hungry enough. In his categorization paper (2003) he granted some truth in the objection that an
          object always in view is not hungry enough, while noting that the agent’s behavior already depends on its own
          changing state, not on the object alone. The pages in the chapters on internal state, many timescales and
          other agents are such steps. Whether the steps add up to the behavior critics
          have in mind is the open question.
        </p>
        <p>
          Scaling has a practical side as well: the search itself. Beer (2006) worked out how the parameter space of these
          circuits is organized, and found that as circuits grow, almost all of it is taken up by circuits whose neurons are
          pinned on or off.
        </p>
        <Predict question="Draw circuits at random. As they grow from 2 neurons to 10, what happens to the share in which every neuron is active?"
          options={[{ label: 'it grows: more neurons, more activity' }, { label: 'it stays about the same' }, { label: 'it falls to almost none', correct: true }]}>
          It falls to almost none. Each neuron with a strong bias or strong inputs is likely to sit at one end of its range,
          and the chance that none of them does shrinks with every neuron added.
        </Predict>
        <WhenNear minHeight={420}><ScalingFigure /></WhenNear>
        <p>
          A search that samples blindly spends nearly all its time among saturated circuits. Beer pointed to two ways of
          countering this: biasing the search toward center-crossing circuits, as the dashed curves show, and activity-dependent
          regulation of the kind on the <a href="#/explore/homeostatic">Homeostatic plasticity</a> page.
        </p>
      </Section>

      <Section id="understand" n={3} title="Can bigger circuits be understood?">
        <p>
          The second criticism is about understanding. Much of the analysis on this site draws pictures: phase portraits of
          two neurons, maps of a two-neuron parameter space, bifurcation diagrams with one parameter. Beer (2006) notes that
          drawing the corresponding structure works for two and three neurons, but that the number of pieces grows
          exponentially and is hard to picture in more than three dimensions, so the method is practical only for small
          circuits.
        </p>
        <WhenNear minHeight={420}><CircuitFigure /></WhenNear>
        <p>
          Saturation, a problem for the search, is also a foothold for understanding: a large circuit often behaves as a
          smaller active circuit with the rest pinned on or off, and Beer suggests treating the pinned part with the logic of
          switching networks. Other footholds are the overall structure of parameter space rather than its every detail, and
          other lenses entirely, such as the information theory on the <a href="#/explore/infodyn">Two lenses on one
          agent</a> and{' '}
          <a href="#/explore/pid">Partial information</a> pages.
        </p>
      </Section>

      <Section id="experiment" n={4} title="Contact with experiment">
        <p>
          The third criticism is about evidence. Barbara Webb (2009) took Beer’s categorizing agent as her main example of
          an animat, an invented animal, choosing it because it was some of the most thorough work of that kind. Insofar as
          animats are meant to tell us about biology, she argued, they are models of real animals all the same and should be
          judged against them; calling them existence proofs, idealizations or general models does not excuse them from
          comparison with data.
        </p>
        <p>
          Her quarrel was not with simplicity, nor with the dynamical analysis itself. Beer (2003) had compared such models
          to Galileo’s frictionless planes. Webb answered that an idealization needs a real target: without one there is no
          way to say what was left out, why it doesn’t matter or how to put it back, and a modeler can notice only the data
          that happen to fit. Her alternative was a simplified, even inaccurate, model of a real animal, like her own robot
          cricket. Beer and Paul Williams replied in the same issue, under the title “Animals and animats: why not both
          iguanas?”.
        </p>
        <p>
          The program has also moved toward real targets, simplified models of real animals of the kind Webb asked for. Eduardo Izquierdo and Beer built models of the klinotaxis circuit of
          the worm <i>C. elegans</i> constrained by its connectome (2013; the
          <a href="#/explore/chemotaxis">Klinotaxis</a> page shows the simpler model that came before them), and
          Kadihasanoglu, Beer and Bingham evolved braking agents
          on a task taken from experiments with people (see <a href="#/explore/braking">Braking by time to contact</a>).
        </p>
      </Section>

      <Section id="others" n={5} title="Other methods too">
        <p>
          Beer does not claim the method is the only one. The framework, he argues, can take in further layers of
          explanation, information processing, representation, prediction, inference, wherever they help with a particular
          agent in particular circumstances, without requiring them. And he ends the section by saying plainly that other
          methodologies should also be explored.
        </p>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>The method of evolving and analyzing model agents faces three standing criticisms: scaling, understanding larger systems, and contact with experiment.</li>
            <li>Critics argued that the tasks such models solved were not representation-hungry, so they could not show that cognition does without representations; Beer answered with an incremental program of minimally cognitive behavior.</li>
            <li>As random circuits grow, almost all of them have neurons pinned on or off; center-crossing circuits resist this and oscillate far more often.</li>
            <li>Drawing a circuit’s structure works only for a few neurons; active subcircuits, overall structure and information theory are ways forward.</li>
            <li>Webb argued that animats meant to tell us about biology must be judged against real animals, and that simplified models of real animals would serve better; later work in the program has connectomes and experiments with people behind it.</li>
          </ul>
        </div>
        <Sources ids={['beer2023', 'beer2006', 'beer1996']} more={['beer2021', 'clarkToribio1994', 'beer2003', 'edelman2003', 'beer2003b', 'webb2009', 'beerWilliams2009', 'izquierdo2013', 'kadihasanoglu2015']}>
          <p>
            The circuit sampling and its criteria for “active” and “changing” are this site’s own, after Beer (2006). Webb’s
            position is taken from her paper (the author’s preprint), and Clark and Toribio’s from theirs (an authors’
            manuscript of it). Edelman’s commentary was not on hand: his view is the one his title states. Beer’s replies (“Arches and stones”, 2003, and Beer and Williams, 2009) were not on
            hand either and are cited by title only.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
