// "Minimally cognitive behaviour": three minimally cognitive tasks in which the agent must act on something it can no longer
// see: object persistence (Beer 1996), short-term memory and selective attention (Slocum, Downey & Beer 2000).

import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { AccuracyFigure, AttentionFigure, HookFigure, MemoryFigure, PersistenceFigure, SandboxFigure } from './figures';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Out of sight' },
  { id: 'hungry', title: 'Representation-hungry' },
  { id: 'persist', title: 'Out of view' },
  { id: 'blind', title: 'Blind' },
  { id: 'drift', title: 'A moving target' },
  { id: 'attend', title: 'Two at once' },
  { id: 'rare', title: 'Rare trials' },
  { id: 'changed', title: 'What changed?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function MinimalExplorable() {
  return (
    <Article id="minimal" sections={sections}>
      <Section id="hook" n={0} title="Out of sight">
        <p className="xp-lede">
          Toss a ball behind a sofa and a toddler crawls around to find it. Duck behind a wall and a dog waits for you on the
          other side. Acting on things you can’t see right now is one of the marks of a mind. How little does it take?
        </p>
        <HookFigure />
        <p>
          This agent catches two falling circles. To do it, it has to choose which to go for first, ignore the other for a
          while, and then go back for one that may have left its view entirely. It has a body like the agents in{' '}
          <a href="#/explore/visual">Active categorical perception</a>, a fan of nine rays, one sensory neuron for each
          and a circuit of twelve neurons behind them.
        </p>
      </Section>

      <Section id="hungry" n={1} title="Representation-hungry">
        <p>
          Philosophers who doubted that simple dynamical agents could tell us much about cognition pointed to exactly this
          kind of ability. As Andrew Slocum, Douglas Downey and Randall Beer (2000) summarized the argument: “only agents that
          can coordinate their behavior with environmental features that are not immediately present are sufficiently
          ‘representation hungry’ to be of cognitive interest” (after Andy Clark, 1997). An agent that only reacts to what it
          sees now doesn’t need anything inside that stands for the world. An agent that acts on what it saw a moment ago,
          or on what it predicts, seems to.
        </p>
        <p>
          Beer’s response was characteristic: instead of arguing about it, build the agents and look. This page climbs a
          ladder of three tasks, each taking the object away in a different way. First, the object escapes the field of
          view (Beer 1996). Then the agent goes blind as soon as it moves (Slocum et al. 2000, after Gallagher and Beer
          1999). Finally there are two objects, and one of them is ignored, then lost from view, while the agent deals with
          the other (Slocum et al. 2000; Goldenberg, Garcowski and Beer 2004). The circuits grow along the way, from 8
          parameters to 12, 56, 82 and 146, exactly as in the papers.
        </p>
      </Section>

      <Section id="persist" n={2} title="Out of view">
        <p>
          The first task is simple orientation: catch a circle that falls with some sideways speed. Beer first evolved the
          simplest possible controller: five rays wired straight to two motor neurons, a purely <b>reactive</b> agent. It worked
          well on most trials, but failed on objects moving fast sideways and falling slowly, which leave the field of view.
        </p>
        <Predict question="Would adding interneurons to the reactive agent fix this?"
          options={[{ label: 'yes, with enough of them' }, { label: 'no: no number of feedforward neurons can', correct: true }]}>
          Beer: “adding any number of interneurons is not going to solve this problem. Rather, what is needed is for the
          circuits controlling these agents to have internal dynamics.” A feedforward circuit’s output depends only on its
          input right now. When nothing is in view, the input is the same whatever happened before, so the output is too:
          for a left-right symmetric agent, that means standing still.
        </Predict>
        <WhenNear minHeight={360}><PersistenceFigure /></WhenNear>
        <p>
          The reactive agent “ceases to move as soon as the object leaves its visual field”, in Beer’s words, while the
          <b> dynamical</b> agent, the same circuit with time constants and recurrent connections between its motor neurons
          (four more parameters), “continues to pursue the object”. On 100 trials of this kind the dynamical agent catches 82,
          the reactive one 57. This is the most elementary form of what developmental psychologists call object persistence,
          and all it takes is a circuit whose state carries a little of its past.
        </p>
      </Section>

      <Section id="blind" n={3} title="Blind">
        <p>
          The next task takes the object away on purpose. An object falls straight down at some offset, and the moment the
          agent starts to move its sensors switch off for good. It must glimpse the object, then get to where it will land in
          the dark.
        </p>
        <Predict question="Once blind, how does the agent get to the right place?"
          options={[{ label: 'moves at a speed that depends on the offset' }, { label: 'always moves at the same speed, but waits before setting off', correct: true }, { label: 'it can’t: it guesses' }]}>
          This agent watches the object for a while, then creeps a fraction of a unit, which blinds it, and waits in the
          dark. After a delay, shorter for more distant objects, it sets off at a constant speed of 0.68 and arrives as the
          object lands. The offset it saw is held as a countdown.
        </Predict>
        <WhenNear minHeight={380}><MemoryFigure /></WhenNear>
        <p>
          Slocum and colleagues’ best agent solved the same task differently: it set off when the object crossed its
          outermost ray, at a speed (0.53) that the geometry of that ray makes exactly right for every offset. This
          site’s agent stores
          the offset as a delay instead. Both are memories made of timing rather than of a stored number, like the timer in{' '}
          <a href="#/explore/relcat">Relational categorization</a>. It misses only at the edge of its view, where there is no
          longer time to cover the distance; Slocum’s also made small errors near the midline, where the object reached its
          outermost ray too late.
        </p>
      </Section>

      <Section id="drift" n={4} title="A moving target">
        <p>
          Now let the object drift sideways too, at up to one unit per time step. A single glimpse of where it is no longer
          says where it will land: the agent must also, in effect, register how fast it is moving before it goes blind.
        </p>
        <WhenNear minHeight={320}><AccuracyFigure /></WhenNear>
        <p>
          The straight-down catcher is nearly perfect (a median miss of under 2 units). The diagonal catcher, a bigger circuit
          with 82 parameters, does well but less exactly: by the papers’ measure, 92% against Slocum and colleagues’ 96%. They
          found their diagonal agents used “a variation of the strategy employed by the vertical short-term memory agents,
          but with a more complex transient structure to account for the horizontal velocities”.
        </p>
      </Section>

      <Section id="attend" n={5} title="Two at once">
        <p>
          The last task is the hardest Slocum and colleagues attempted. Two circles fall at different speeds, and the agent
          must catch both. If it heads for the average of the two, it misses both. It must pick the one that will land first,
          which isn’t always the nearer one: “an object that is initially farther away can still reach the agent first if it
          is falling faster”, the <b>passing objects</b> problem. And while it catches the first, the second can drift out of
          view, the <b>object permanence</b> problem.
        </p>
        <WhenNear minHeight={380}><AttentionFigure /></WhenNear>
        <p>
          The pattern of difficulty matches the paper’s: trials where one object leaves view are harder, and trials with both
          problems hardest. Slocum and colleagues put the challenge this way: “a successful agent must be able to partially
          decouple its behavior from its immediate circumstances while still remaining sensitive to them. It must also be
          capable of making and remembering predictions about the future configuration of objects based on observations of
          their past motion.” They found that their agents tried “to keep both objects in view as long as possible by making
          large sweeps back and forth”, tightening the scan as the first object neared.
        </p>
        <Aside title="Shaping">
          <p>
            Agents like this don’t evolve from scratch on the full task. Slocum and colleagues started evolution with a single
            trial and added harder ones as the population improved, a process they called “an essential part of our
            methodology” for difficult tasks. The agent here was evolved the same way (see the attention lab for the
            schedule).
          </p>
        </Aside>
      </Section>

      <Section id="rare" n={6} title="Rare trials">
        <p>
          How hard is this task? Eldan Goldenberg, Jacob Garcowski and Beer (2004) evolved agents with anything from no
          interneurons to twelve. The best agent with only two did as well as the best with ten, and only the purely reactive
          agents, with none, fell clearly behind. Yet the averages told another story: with more interneurons, good agents
          were much easier to evolve. Their explanation was that the task is not uniformly hard. Random trials mix many
          different subproblems, and some are far rarer than others.
        </p>
        <Predict question="In an unseen passing trial, the faster object overtakes the slower one so far to the side that the agent can’t see both, so distance alone can’t tell it which to follow. How often does one come up among random trials?"
          options={[{ label: 'about 1 in 10' }, { label: 'about 1 in 100' }, { label: 'about 1 in 1,000', correct: true }]}>
          About 1 in 1,000 in their count. Their shaping added random trials one at a time, so an agent met only a few
          hundred in all its evolution, and expected to meet fewer than one of these. Their best agent caught both objects
          on 99% of trials but on only 20% of unseen passing ones. It had settled on following the nearer object when it
          couldn’t keep both in view, a rule that is right on almost every trial it ever saw. Putting one unseen passing
          trial into the shaping schedule early on raised later agents’ average on them.
        </Predict>
        <p>
          The other subproblems are common, and overlap: in nearly a third of trials the agent only has to react, in about
          half the farther object lands first (the passing objects of the table in <i>Two at once</i>), in two fifths the
          second object is out of view at the first catch, and in more than half the two objects cross or overlap from side to side, so that one can hide the other.
          Each also has a cheap trick. After the first catch, carrying on in the same direction finds the second object in
          about four of five object permanence trials. One agent with four interneurons did just that, and four others leaned
          the same way: it caught both objects on nearly all the trials where the trick works and on fewer than half of those
          where it would have had to turn back.
        </p>
        <p>
          So an agent’s strengths and blind spots reflect what its evolution showed it, and how often. Before taking an
          evolved circuit apart, Goldenberg and colleagues argue, you need to take its task apart.
        </p>
      </Section>

      <Section id="changed" n={7} title="What changed?">
        <p>
          Going up the ladder, the circuits got bigger, but the decisive change happened at the first rung: the step from a
          circuit whose output depends only on its present input to one whose state carries its past. Everything after that
          is a more elaborate use of the same resource. The orientation agent’s momentum keeps it going after the object
          vanishes. The memory agent’s countdown holds where the object was. The attention agent’s scanning and timing hold
          which object is coming first and roughly where the other went.
        </p>
        <p>
          Are these representations, then? They play the role Clark had in mind: internal states standing in for things that
          are absent. But look at what they are: a motor neuron’s lingering activity, a delay before setting off, a pattern of
          sweeps. None looks like a stored description of the object, and each only works in the loop with the body and the
          falling object, with the right speeds and the right geometry. Whether that counts depends on what the word is taken to
          mean. Beer (2014) treats it as an empirical question, to be settled for each agent and each stated definition, and
          calls himself a skeptic about representation, not an opponent of it (see{' '}
          <a href="#/explore/visual">Active categorical perception</a>). Either way, the work of explaining is the same: showing
          how the agent’s dynamics, coupled to its world, make its behavior depend on things that aren’t there.
        </p>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>Run any of the four agents on a trial of your choosing.</p>
        <WhenNear minHeight={420}><SandboxFigure /></WhenNear>
        <ul>
          <li>Find the fastest sideways object the dynamical agent still catches. And the reactive one?</li>
          <li>In the memory task, which offsets does the agent get wrong? Does it miss them in the way the text predicts?</li>
          <li>Find an attention trial the agent gets wrong. Is it a passing-objects trial, an out-of-view trial, or both?</li>
        </ul>
        <p>
          The full labs have every trial at once, neuron traces, information measures and evolution:{' '}
          <a href={hashFor('orientation')}>orientation</a>, <a href={hashFor('memory')}>short-term memory</a> and{' '}
          <a href={hashFor('attention')}>selective attention</a>.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Acting on what isn’t present is the classic test of a “representation-hungry” task.</li>
            <li>A purely reactive circuit can’t do it, whatever its size: when the object vanishes, it stops. Internal dynamics fix that.</li>
            <li>An agent blinded as it moves can still catch a falling object, holding where it was as a countdown.</li>
            <li>Catching two objects means choosing, ignoring and predicting, and it gets harder exactly where the objects pass or vanish.</li>
            <li>The internal states that do this work are timings, momentum and scanning, meaningful only in the loop with body and world.</li>
          </ul>
        </div>
        <Sources ids={['beer1996', 'slocum2000', 'goldenberg2004']} more={['beer2014b', 'clark1997']} />
      </Section>
    </Article>
  );
}
