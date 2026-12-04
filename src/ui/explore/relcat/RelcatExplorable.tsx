// "Comparing two things": relational categorization in an evolved agent (Williams, Beer & Gasser 2008), where the
// first object is remembered, how the memory is used, and what that says about representation.

import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { EditFigure, HookFigure, SandboxFigure, TaskFigure, TimerFigure, TwoWaysFigure, WhereFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Smaller than the last one?' },
  { id: 'relations', title: 'Relations, not things' },
  { id: 'task', title: 'The task' },
  { id: 'where', title: 'Where is the first circle?' },
  { id: 'timer', title: 'A memory that is a timer' },
  { id: 'edit', title: 'Edit the memory' },
  { id: 'second', title: 'Where is the second circle?' },
  { id: 'twoways', title: 'Two ways to remember' },
  { id: 'sandbox', title: 'Your turn' },
];

export function RelcatExplorable() {
  return (
    <Article title="Comparing two things" kicker="Explorable explanation · Relational categorization" sections={sections}>
      <Section id="hook" n={0} title="Smaller than the last one?">
        <p className="xp-lede">
          A circle falls toward the agent, and vanishes. Then a second circle falls. Catch it if it is smaller than the first
          one; get out of the way if it is bigger. No size is right or wrong in itself: a circle of 35 should be caught after
          a 40 and avoided after a 30. To do this, the agent has to hold on to something about a circle that is no longer
          there, and compare.
        </p>
        <HookFigure />
        <p>
          This agent has five neurons, three of them interneurons, and it gets essentially every pair right. Where does it
          keep the first circle while it waits for the second, and how does it compare them?
        </p>
      </Section>

      <Section id="relations" n={1} title="Relations, not things">
        <p>
          "Smaller", "same" and "different" are <b>relational categories</b>: in the words of Paul Williams, Randall Beer and
          Michael Gasser (2008), "categories determined by common relational structure among category members, rather than
          intrinsic similarities between category members". They are studied in humans, pigeons, rats and insects, and they
          matter for cognitive science because they underlie analogy and language.
        </p>
        <p>
          Most models of relational categorization begin by assuming abstract representations of the things being compared,
          plus a mechanism that binds each thing to its role ("this is the first, that is the second"). Williams and colleagues
          took Beer's route instead: evolve a small dynamical agent to do a relational task, assuming as little as possible,
          and then find out how it works. Their conclusion was that "relational categorization may be carried out without
          any obvious binding mechanism". This page looks at an agent evolved here on a version of their task.
        </p>
      </Section>

      <Section id="task" n={2} title="The task">
        <p>
          The agent is the seven-ray circle catcher from <a href="#/explore/visual">Catch or avoid</a>. A first circle, between
          20 and 50 wide, falls straight at it while it is held still. Once it arrives, a second circle falls from the same
          place, and now the agent may move. It is scored on catching the second circle when it is smaller and avoiding it
          when it is bigger.
        </p>
        <Predict question="Williams and colleagues first scored their agents on the average over all pairs. What did evolution find?"
          options={[{ label: 'agents that compare the two sizes' }, { label: 'agents that respond to just one of the circles', correct: true }, { label: 'nothing that worked' }]}>
          "Agents would decide to catch or avoid based on the size of either the first or second circle alone, thus ignoring
          the relation between the two." Catching every second circle smaller than, say, 35 gets a lot of pairs right without
          comparing anything. They had to change the scoring so that both strategies lose: a score is computed for each first
          size and for each second size, and the agent gets the worse of the two averages. The agents here were evolved with
          the same rule.
        </Predict>
        <WhenNear minHeight={320}><TaskFigure /></WhenNear>
        <p>
          The dark and light regions meet along the diagonal: the agent's response depends on the relation between the two
          sizes, not on either one. It gets pairs only 2 to 5 apart right, closer than any pair it was evolved on; within a
          unit or two of equal it leans toward catching, so the boundary sits just above the line.
        </p>
      </Section>

      <Section id="where" n={3} title="Where is the first circle?">
        <p>
          When the second circle appears, the first is gone. Whatever the agent knows about it has to be somewhere in its
          state at that moment: its neurons, or (if it could have moved) its position. Here it was held still, so it must be
          in the neurons. Williams and colleagues found that in their best agent "the output of one interneuron, neuron 3,
          stores the size". Look for the same here.
        </p>
        <Predict question="At the moment the second circle appears, which interneuron's output shows the size of the first circle?"
          options={[{ label: 'one of them, rising with the size' }, { label: 'none of them', correct: true }]}>
          None. All three outputs are pinned: N1 and N3 near 0, N2 near 1, whatever the first circle was. Look one level
          deeper, at the neurons' internal states (what a CTRNN neuron integrates before its output squashes it), and N2's
          state rises steadily with the first circle's size, from about 9 to 18.
        </Predict>
        <WhenNear minHeight={320}><WhereFigure /></WhenNear>
        <p>
          The memory is real but invisible in the outputs. N2 is saturated: its state is far above the level at which its
          output changes, so its output says "on" either way. How far above is the memory. (In the{' '}
          <a href="#/explore/ctrnn">CTRNN explorable</a>, this is the flat top of the sigmoid: any state far enough to the
          right gives an output of 1.)
        </p>
      </Section>

      <Section id="timer" n={4} title="A memory that is a timer">
        <p>
          A memory that the other neurons can't see would be useless if it stayed hidden. It doesn't. N2 is also by far the
          slowest neuron, with a time constant of 28 (the others have 3 to 21). Once the first circle has gone, its state
          relaxes downward, and its output starts to fall only when the state gets low enough. The bigger the first circle,
          the higher N2 starts and the later its output falls. The memory is a timer.
        </p>
        <WhenNear minHeight={360}><TimerFigure /></WhenNear>
        <p>
          The decision is made by N3. As the second circle approaches, N3 turns on. Then it either switches off again, and
          the agent stays put and catches the circle, or it stays on, a motor neuron switches on, and the agent moves away.
          Whether N3 switches off depends on two things together: how far N2's timer has run down by the time the second
          circle comes near (set by the first circle) and how big the second circle looks. Move the second-circle slider and
          watch the catches give way to avoidances as the second circle grows past the first circles.
        </p>
        <p>
          This is remarkably close to the agent Williams and colleagues analyzed, evolved separately: there too one neuron
          held the first size, a second neuron "either switches off ... or remains on during the second circle's fall", and
          that decided the response. They traced the decision to a bistable region in the circuit's dynamics, appearing at a
          time that depends on the second circle's size, and concluded that their analysis shows "the crucial role that
          time can play in a dynamical mechanism".
        </p>
      </Section>

      <Section id="edit" n={5} title="Edit the memory">
        <p>
          If N2's state really is the memory, then changing it should change what the agent thinks the first circle was. So
          change it: at the moment the second circle appears, overwrite N2's state with the value a different first circle
          would have left.
        </p>
        <Predict question="The first circle is 35 and the second 30: the agent should catch. Set N2 as if the first circle had been 20. What does it do?"
          options={[{ label: 'still catches: it saw a 35' }, { label: 'avoids: it now acts as if the first was 20', correct: true }]}>
          It avoids, exactly as it would after a first circle of 20. Editing the other way works too: after a 35, a second
          circle of 40 is avoided, but set N2 as if the first had been 50 and the agent catches it.
        </Predict>
        <WhenNear minHeight={360}><EditFigure /></WhenNear>
        <p>
          Two further checks show that N2 is the whole memory. Reset all the other neurons at the midpoint to the values a
          first circle of 35 would leave, keeping only N2's own state, and the agent still gets all 42 pairs on the evaluation
          grid right. Do the opposite, pinning N2 to its value after a 35 and leaving the rest alone, and it drops to 33 of
          42: it now compares every second circle with 35.
        </p>
      </Section>

      <Section id="second" n={6} title="Where is the second circle?">
        <p>
          The first circle's size is stored as a number in one neuron, the kind of thing a connectionist model would call a
          representation. What about the second? Look for a neuron whose activity stands for its size and you won't find one.
          The second circle never has to be stored: it acts on the circuit while it is visible, and what matters is how its
          approach meets the timer.
        </p>
        <p>
          Williams and colleagues drew the same lesson from their agent: "if we try to identify what serves to represent the
          second circle size, the only obvious candidate is the bifurcation that the system undergoes", which is "an entirely
          different way for information to bear on the network dynamics". The two sizes are compared not by placing two
          symbols side by side, but by the timing of one process meeting another. No binding is needed, because nothing is
          ever bound: "first" and "second" are not labels attached to stored items, they are just earlier and later.
        </p>
        <Aside title="Hidden in the state">
          <p>
            Our agent adds a twist. Its memory isn't even in an output, the quantity one neuron passes to another; it is in
            an internal state that only shows up later, as a delay. Recording the outputs at the midpoint, you would conclude
            that the agent has forgotten the first circle. Whether this has an analogue in real neurons (activity below the
            threshold that would make it visible) is an open question this model can't answer, but it is a reminder that "where
            the information is" depends on what you choose to measure.
          </p>
        </Aside>
      </Section>

      <Section id="twoways" n={7} title="Two ways to remember">
        <p>
          Evolution doesn't have to solve a problem the same way twice. A second agent, evolved here with a different random
          start, keeps the first circle's size in plain sight: N2's output, rather than its state, rises with the size, just
          like neuron 3 in Williams' agent.
        </p>
        <WhenNear minHeight={320}><TwoWaysFigure /></WhenNear>
        <p>
          Williams and colleagues also found agents with an entirely different strategy: agents that moved back and forth
          during the first circle's fall and used "their position in the environment to store information about circle
          sizes", an example of an agent offloading memory onto its relation to the world. (Our agents are held still during
          the first circle, so that option is closed to them.) They found too that no agent with only two interneurons could
          do the task, "suggesting that three interneurons may be the necessary minimum".
        </p>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>Try any pair, including sizes outside the range the agents were evolved on (20 to 50), and watch the neurons.</p>
        <WhenNear minHeight={400}><SandboxFigure /></WhenNear>
        <ul>
          <li>How close can two sizes be before agent A gets them wrong? Before agent B does?</li>
          <li>Try a first circle of 55 or 15, outside the range they were evolved on. Does the comparison still hold?</li>
          <li>In agent B, which neuron's output decides catch or avoid?</li>
        </ul>
        <p>
          The <a href={hashFor('relcat')}>relational categorization lab</a> has the full agent: every trial at once, neuron
          traces, evolution, and information measures of when each neuron carries the first and second sizes.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Relational categories depend on how things relate, not what they are: the same circle can be "smaller" or "bigger".</li>
            <li>An evolved agent compares two circles seen one after the other, with no binding mechanism.</li>
            <li>The first circle is kept in one neuron, here in its hidden internal state, and that memory acts as a timer.</li>
            <li>Editing that one state changes what the agent "remembers" seeing.</li>
            <li>The second circle is never stored: the comparison is a matter of timing, a different kind of "representation".</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: P. L. Williams, R. D. Beer & M. Gasser (2008), An embodied dynamical approach to relational
          categorization, <i>Proceedings of the 30th Annual Conference of the Cognitive Science Society</i>, 223–228. R. D. Beer &
          P. L. Williams (2015), Information processing and dynamics in minimally cognitive agents, <i>Cognitive Science</i> 39:
          1–38. The task code used here is a port of N. Rodriguez's relcat (github.com/Nathaniel-Rodriguez/relcat).
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
