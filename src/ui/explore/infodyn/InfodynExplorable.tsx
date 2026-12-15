// "Two lenses on one agent": the relational categorization agent explained twice, with information theory and with
// dynamical systems theory, and the two explanations related (Beer & Williams 2015).

import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { BodyFigure, DecisionInfoFigure, FlowFigure, HookFigure, LossFigure, MeasureFigure, RaceFigure, SourcesFigure, SpaceFigure } from './figures';
import { DataContext, usePageData } from './pageData';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'One decision, two explanations' },
  { id: 'lenses', title: 'Two lenses' },
  { id: 'measure', title: 'How much does a neuron know?' },
  { id: 'flow', title: 'Size flows in' },
  { id: 'sources', title: 'Which sizes, and from where' },
  { id: 'space', title: 'The same story as trajectories' },
  { id: 'spread', title: 'Information is spread' },
  { id: 'race', title: 'Deciding' },
  { id: 'body', title: 'Memory in the body' },
  { id: 'both', title: 'Two lenses, one agent' },
];

export function InfodynExplorable() {
  const data = usePageData();
  return (
    <DataContext.Provider value={data}>
      <Article id="infodyn" sections={sections}>
        <Section id="hook" n={0} title="One decision, two explanations">
          <p className="xp-lede">
            The agent from <a href="#/explore/relcat">Relational categorization</a> again: a cue circle falls and vanishes, then a probe circle
            falls, and the agent should catch the probe only if it is smaller than the cue. It keeps still until the probe appears.
          </p>
          <HookFigure />
          <p>
            Ask how it does this and you can get two very different kinds of answer. One follows <b>information</b>: when does each neuron
            &ldquo;know&rdquo; the size of the cue, where does that knowledge come from, and where does it go? The other follows{' '}
            <b>dynamics</b>: how does the state of the circuit move, and how do the circles change the landscape it moves in? Randall Beer and
            Paul Williams (2015) gave both answers for the same agent, then asked how they fit together.
          </p>
        </Section>

        <Section id="lenses" n={1} title="Two lenses">
          <p>
            Cognitive science has long argued about whether minds are best understood as <i>information processors</i>, transforming
            representations of the world, or as <i>dynamical systems</i>, coupled to a body and an environment and unfolding in time. Beer and
            Williams stepped back to the mathematics underneath each side: information theory and dynamical systems theory. Neither makes a
            claim about what is &ldquo;really going on&rdquo;; they are, in the paper&apos;s words, &ldquo;distinct mathematical lenses through
            which we can examine the operation of a system of interest&rdquo;.
          </p>
          <p>
            Applying both lenses needs an agent that wasn&apos;t built with either in mind. An evolved agent is exactly that: nobody designed it
            to process information or to have attractors, so whatever each lens finds is a finding. The agent on this page was evolved here on
            the task of the paper. Like the paper&apos;s main agent, it is <b>passive</b>: it stays put while the cue falls, so everything it
            remembers about the cue has to be inside its five neurons.
          </p>
        </Section>

        <Section id="measure" n={2} title="How much does a neuron know?">
          <p>
            A single trial can&apos;t say how much a neuron knows about the cue size: the neuron has one value, and the cue had one size.
            Information is a property of an <b>ensemble</b>. Run the cue stage for many sizes (here 61 radii, evenly spaced from 20 to 50), and
            at one moment record an interneuron&apos;s output for each. If different sizes give different outputs, the output tells you the size;
            if they all give the same output, it tells you nothing.
          </p>
          <WhenNear minHeight={360}><MeasureFigure /></WhenNear>
          <p>
            The mutual information I(Z<sub>cue</sub>; O) measures this. It is the uncertainty in the output, H(O), minus what is left once the
            size is known, H(O | Z<sub>cue</sub>). Dividing by the uncertainty in the size itself, H(Z<sub>cue</sub>), puts it on a scale from 0
            (the output says nothing about the size) to 1 (the output pins it down). To turn the 61 outputs into probabilities, they are
            sorted into bins: an averaged histogram over the possible outputs from 0 to 1, as in the paper.
          </p>
          <Aside title="Why bins at all?">
            <p>
              The output is a function of the size: the same size always gives the same output. With bins fine enough, any two sizes whose
              outputs differ at all, even in the tenth decimal place, would be told apart, and almost every neuron would carry all the
              information almost all the time. The bins set a precision, which Beer and Williams read as noise: the smallest difference that
              counts. Finer bins give larger values, approaching H(O), but the curves keep their shape: they rise and fall at the same
              moments, in the same neurons. The paper checked its results this way from 20 to 200 bins. Slide the bins in the figure&apos;s
              caption to see both effects.
            </p>
          </Aside>
        </Section>

        <Section id="flow" n={3} title="Size flows in">
          <p>
            Repeat the measurement at every moment and the information becomes a curve over time. Do it for the sensors too: each of the
            seven rays reads how far along it the falling circle is. Because the circle falls straight down the middle, mirror-image rays
            read the same thing, so the rays come in pairs plus the central ray, S4.
          </p>
          <Predict question="Which rays carry information about the cue's size first?"
            options={[{ label: 'the central ray, S4' }, { label: 'the inner pair, S3 and S5', correct: true }, { label: 'the outer pair, S1 and S7' }]}>
            The central ray sees every circle from the start, since every circle falls straight along it, and it meets every circle&apos;s
            edge at the same distance: it never carries any information about the size. The other rays fan out, so a circle reaches them only
            when it has fallen close enough, and a bigger circle reaches them sooner. The inner pair is crossed first, then the middle pair,
            then the outer pair, and each pair&apos;s information arrives as a wave when its crossings happen.
          </Predict>
          <WhenNear minHeight={320}><FlowFigure /></WhenNear>
          <p>
            Those waves are taken up by the interneurons. N3 gains information in two rises, after the inner rays and again as the outer
            rays meet the circle; N1 carries a little for a while, and N2 none at all. At the end of the cue stage N3&apos;s output holds the
            size: it is the agent&apos;s memory of the cue, as in the agent of the paper, where it was also N3.
          </p>
        </Section>

        <Section id="sources" n={4} title="Which sizes, and from where">
          <p>
            One number per moment hides a lot. Beer and Williams unrolled it in two ways. <b>Specific information</b> splits it by size: how
            much the output says when the cue was, say, 25. <b>Information gain</b> asks how much of a neuron&apos;s information about each size
            is new at this moment, and <b>information transfer</b> asks how much of that new information could have come from a given source,
            such as one pair of rays.
          </p>
          <WhenNear minHeight={620}><SourcesFigure /></WhenNear>
          <p>
            The curves on the maps mark the moment each pair of rays first meets a circle of each size. No pair transfers anything before it
            has met a circle, and the transfer comes from the pairs in turn, inside out: on average the inner pair&apos;s first and the outer
            pair&apos;s last.
          </p>
          <Aside title="How the decomposition works">
            <p>
              Transfer uses a decomposition of information into parts that are unique to one source, shared by several (redundant), or
              available only from several together (synergy), introduced by Williams and Beer (2010). The new information in a neuron at time
              t is the part not already in it at t − 1; the transfer from a source is the share of that which the source also carries. Like
              everything on this page, these are computed from the 61 trials, with the same histograms.
            </p>
          </Aside>
        </Section>

        <Section id="space" n={5} title="The same story as trajectories">
          <p>
            Now the other lens. The three interneurons have three states, so the circuit at any moment is a point in a three-dimensional
            space, and a trial is a path through it. Until the inner rays meet the circle, every trial follows the same path: the central
            ray sees every circle the same way. Then the circle starts crossing rays, and each crossing changes the inputs to the
            interneurons, which changes the flow the state follows.
          </p>
          <WhenNear minHeight={440}><SpaceFigure /></WhenNear>
          <p>
            Bigger circles cross each pair of rays sooner, so their paths turn off sooner. The paths fan out, one split per pair of rays,
            and at the end of the cue stage the states lie along a curve, ordered by size. That curve is the memory, in the language of
            dynamics: where along it the state sits is what the agent carries into the probe stage.
          </p>
          <p>
            The two stories are about the same events. The information lens sees waves of transfer from each pair of rays; the dynamical lens
            sees paths split where each pair of rays starts to see the circle. Neither needs the other, but each explains something the other
            only describes.
          </p>
        </Section>

        <Section id="spread" n={6} title="Information is spread">
          <p>
            If the states are spread out along a curve, why does only one neuron&apos;s output carry the size at the end? Because outputs are
            what the information was measured on, and outputs saturate. A neuron driven hard is stuck near 0 or near 1 whatever its exact
            state, so different states give the same output. At the end of the cue stage, N3&apos;s outputs are spread across much of the
            range, one value per size. N2&apos;s state still differs from cue to cue, but its output is pinned at 1 for all of them; N1&apos;s is
            pinned near 0. Choose the interneuron in the figure&apos;s caption to compare.
          </p>
          <WhenNear minHeight={480}><LossFigure /></WhenNear>
          <p>
            Beer and Williams read the information directly off this picture: it measures how evenly the outputs for different sizes are{' '}
            <b>spread</b> across the possible values. While all the outputs are bunched together or pinned at an end, there is none. When they
            fan out across the range, there is a lot. A dynamical quantity, the shape of the set of states at one moment, seen along one
            axis, becomes an informational one.
          </p>
          <Aside title="State or output?">
            <p>
              Measure the states instead of the outputs and the saturated neurons would seem to remember the size too. Which is right depends
              on what you ask: the next neuron only receives the output, so for what the rest of the circuit can use, the output is the
              quantity to measure. But a saturated state still shapes what the neuron does later, once its input changes. &ldquo;Where the
              information is&rdquo; depends on what you choose to measure.
            </p>
          </Aside>
        </Section>

        <Section id="race" n={7} title="Deciding">
          <p>
            In the probe stage the agent may move, and it must decide whether to. With the information lens, the relation between the sizes
            (smaller or larger) appears first in N1, then in the motor neuron MR, which pushes the agent to the left, then in the
            agent&apos;s position: a chain from deciding to doing. N3&apos;s line starts high and fades: knowing the cue alone already says
            something about the relation, since a large cue is usually followed by a smaller probe.
          </p>
          <WhenNear minHeight={320}><DecisionInfoFigure /></WhenNear>
          <p>
            With the dynamical lens, freeze the probe&apos;s inputs at any moment and ask where the interneurons would settle, and which way
            the agent would then move. At the start of the probe stage the answer, for every pair, is: away, to the left. But the state is
            far from there, the agent hardly moves, and as the probe falls the answer turns toward staying (for the largest probes, only
            part of the way). Then, at the moment the probe enters the right-hand ray, S7, it swings back to moving away. For a larger probe
            the swing holds, the state follows, and the agent moves off. For a smaller one it swings back to staying before the agent has
            gone far, and the agent catches the probe.
          </p>
          <WhenNear minHeight={460}><RaceFigure /></WhenNear>
          <p>
            Where does the cue come in? Not through the frozen landscape: there is only one place to settle at a time, and it depends only on
            what the rays see. It comes in through where the state is, and through the body. Before the decision the agent creeps slowly to the
            left, a fraction of a unit at first, and how fast depends on the state it carries from the cue: after a larger cue it creeps more
            slowly, so a probe of a given size enters S7 later. Give a run the memory of one cue but force it along the creep of another, and
            in most such pairs the agent does what the creep says, not what the memory says. Even this &ldquo;passive&rdquo; agent uses its
            movement to compare the two circles.
          </p>
          <p>
            The two stories meet again: the swings for larger probes come over the same stretch of time in which MR gains its information
            about the relation.
          </p>
          <Aside title="Not the paper's mechanism">
            <p>
              Beer and Williams&apos; agent decided differently. Its frozen landscape split into two stable states, one leading to a catch
              and one to an avoid, and the decision was a race between the state and the boundary between them. Ours has a single stable
              state until the decision is made, and two only now and then after it. Both are explained in the same terms (where the state
              would settle, how that changes as the probe falls, when the state gets there), but the details differ, as the paper expected of
              other agents: &ldquo;the details of this flow would undoubtedly differ for each evolved agent that we analyze&rdquo;.
            </p>
          </Aside>
        </Section>

        <Section id="body" n={8} title="Memory in the body">
          <p>
            Nothing in the task says the agent has to keep still during the cue. An agent evolved here without that pressure (from a
            different random start) moves to the right during the cue, and, with small exceptions, the bigger the cue the further it goes.
            At the end of the cue stage its interneurons keep little of the size; its <b>position</b> keeps the most. The memory has been
            offloaded onto the agent&apos;s relation to the world.
          </p>
          <WhenNear minHeight={560}><BodyFigure /></WhenNear>
          <p>
            The information lens applies unchanged: the position and the rays are variables like any neuron. Beer and Williams found that, in
            their active agent, a ray carried information about the relation almost as soon as the probe came into view; so does the outer
            ray S1 here. By moving during the cue, the agent sets up its body so that whether the probe is smaller or larger can be read off
            a single ray, which on its own says little about the probe&apos;s size. The paper calls this, after Lungarella and Sporns,
            information self-structuring.
          </p>
        </Section>

        <Section id="both" n={9} title="Two lenses, one agent">
          <p>
            What do we get from having both? The information story is graded, probabilistic, and time-varying, and it says where and when:
            which neuron carries what, about which sizes, received from which rays. The dynamical story says how: why the paths split, why the
            states end on a curve, why a larger probe moves the agent and a smaller one doesn't, and how the cue gets a say. Beer and Williams argue the two are neither rivals
            nor redundant: &ldquo;each lens provides a unique explanatory perspective, distinctive language, and a complementary set of
            tools&rdquo;.
          </p>
          <p>
            They also differ in what they can establish. Information is a correlation: a neuron can carry information that nothing ever
            uses, and what causes what has to be shown another way, for instance by the dynamical analysis. In this model the dynamics
            fixes all the information, but not the other way round: in the paper&apos;s words, &ldquo;the informational explanation in
            general underdetermines the dynamical one&rdquo;, since different arrangements of states can give the same information. And
            the dynamics doesn&apos;t choose what to ask about: at any moment the same neuron can carry information about the cue, the
            probe, the relation between them, and the distance to the circle. Which of these matters is our question, not the agent&apos;s.
          </p>
          <p>
            The <a href={hashFor('infodyn')}>information processing and dynamics lab</a> has the full analyses of both agents, with every figure
            of the paper and evolution of your own agents.
          </p>
          <div className="xp-summary">
            <h3>What you built</h3>
            <ul>
              <li>Information theory and dynamical systems theory are two mathematical lenses on the same agent, not two theories of it.</li>
              <li>Information is a property of an ensemble of trials: how much one variable&apos;s value says about another&apos;s.</li>
              <li>Cue size flows from the rays to the interneurons in waves, inner pair first, and settles in one neuron&apos;s output.</li>
              <li>In state space, the same events split the paths, leaving the states on a curve ordered by size.</li>
              <li>The information in an output measures how evenly its values spread; saturation hides differences in state.</li>
              <li>The decision is a swing in where the state would settle, timed by the probe and, through a slight creep of the body, by the cue.</li>
              <li>An active agent can keep its memory in its position.</li>
            </ul>
          </div>
          <Sources ids={['beerWilliams2015']} more={['williams2008', 'williamsBeer2010', 'williamsBeer2010sab']} />
          <p><a href="#/explore">← Back to all explorables</a></p>
        </Section>
      </Article>
    </DataContext.Provider>
  );
}
