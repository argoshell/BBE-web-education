// "Several behaviours, one circuit": Williams & Beer (2013). One fixed circuit drives wheels and a leg to catch falling
// circles, in three motor conditions it is never told about. Its motor commands differ by condition (playback), it
// depends on seeing the circle until late in the fall (removal), and it copes with most changes of body mid-fall
// (switching). The agents are this site's own, evolved following the paper; numbers checked in tests/onecircuit.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { AgentsFigure, GaitFigure, PathsFigure, PlaybackFigure, RemovalFigure, SameCircleFigure, SceneFigure, SwitchFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'One circuit, three bodies' },
  { id: 'leg', title: 'Walking on one leg' },
  { id: 'three', title: 'Three ways to catch' },
  { id: 'playback', title: 'Whose commands?' },
  { id: 'removal', title: 'Watching to the end' },
  { id: 'switch', title: 'A new body mid-fall' },
  { id: 'where', title: 'Where the behaviors come from' },
  { id: 'summary', title: 'What you built' },
];

export function OneCircuitExplorable() {
  return (
    <Article id="onecircuit" sections={sections}>
      <Section id="hook" n={0} title="One circuit, three bodies">
        <p className="xp-lede">
          The same few neurons in an animal often produce quite different behaviors. What decides which one you get? The
          usual explanation puts the difference
          in the circuit: its synapses change, a neuromodulator retunes it, or it has several stable modes to choose between.
          Paul Williams and Randall Beer (2013) asked how far feedback through the body and the world could do the job
          instead, with a circuit that has none of those.
        </p>
        <p>
          Their agent is a cousin of the one in <a href="#/explore/visual">Active categorical perception</a>: a round body at the
          bottom of the world with seven rays spread over 60° that report how near the nearest thing is. Circles fall from
          above, and the agent has to be under each one when it lands. It has two ways to move: wheels, which push it sideways,
          and a single leg with a foot, which it can walk with. It is tested three ways: with both, with the wheels disabled, and
          with the leg disabled. Its circuit’s weights are fixed, and nothing tells it which of its effectors work.
        </p>
        <WhenNear minHeight={460}><SceneFigure /></WhenNear>
      </Section>

      <Section id="leg" n={1} title="Walking on one leg">
        <p>
          The leg works like the one in <a href="#/explore/walker">Evolved locomotion</a>, made to walk both ways. With the foot
          up, swinging the leg moves only the leg. With the foot down, the foot stays where it is and swinging pushes the body
          the other way, until the leg reaches 45° on either side; there the body stops. So walking is a cycle: put the foot
          down, push, lift it, swing the leg back, and again. One neuron sets the foot and two swing the leg, one each way;
          two more drive the wheels.
        </p>
        <WhenNear minHeight={360}><GaitFigure /></WhenNear>
        <p>
          With wheels and leg together, a planted foot can hold the body back while the wheels push. Using both well takes
          coordination: the wheels can carry the body only while the foot is up, or in step with the leg’s push.
        </p>
      </Section>

      <Section id="three" n={2} title="Three ways to catch">
        <p>
          Here is the evolved agent catching circles from seven starting offsets in each condition, its position drawn
          relative to the circle, so that every trial that succeeds ends at 0.
        </p>
        <WhenNear minHeight={320}><PathsFigure /></WhenNear>
        <p>
          The three conditions look different. On wheels alone the agent sweeps back and forth across the circle’s path before
          settling; with the leg alone it moves in steps, standing still while the leg swings back; with both it glides and
          steps. The same circle, caught three times, makes the differences plain.
        </p>
        <WhenNear minHeight={340}><SameCircleFigure /></WhenNear>
        <p>
          With wheels it catches almost every circle. Walking is harder: a step takes time, and for circles that start far to
          one side the agent sometimes ends a little off.
        </p>
        <Aside title="Why only on one side?">
          <p>
            The circuit and the body are mirror-symmetric, so a circle 120 to the right should be caught exactly as a circle
            120 to the left. In exact arithmetic it would be. In the computer, numbers on the two sides are rounded
            slightly differently (the circuit adds up its inputs in a different order), so they differ in about the sixteenth
            digit. Until about time 31 of the fall the two trials stay mirror images to nine decimal places; then the
            difference grows, and walking only, the agent catches the circle on one side and misses it on the other. Where
            the agent walks, its behavior can hang on differences far below anything a real sensor could register. For the same reason,
            browsers that round a function such as the exponential differently in the last digit can give scores a point
            or two apart.
          </p>
        </Aside>
        <Aside title="Same goal, different behavior">
          <p>
            In one sense the behavior is the same in all three conditions: the agent catches the circle. Williams and Beer
            mean behavior in the narrower sense of what the agent actually does to get there, the motions it makes and the
            commands that produce them. That is where the three differ.
          </p>
        </Aside>
      </Section>

      <Section id="playback" n={3} title="Whose commands?">
        <p>
          Looking different is not proof. Maybe the circuit sends the same commands every time and the bodies turn them into
          different motions. Williams and Beer checked by recording the circuit’s five motor outputs in one condition and
          playing them back, with the circuit unplugged, into the body of another condition.
        </p>
        <Predict question="Record what the circuit commands when it has only its leg. Play those same commands into the body that has only its wheels. What happens?"
          options={[{ label: 'it catches the circle about as well' }, { label: 'it catches most circles, a little worse' }, { label: 'it misses most circles', correct: true }]}>
          It misses most of them. While the agent walked, its wheel commands did nothing, so nothing held them in check.
          Played into working wheels, they drive the body somewhere else.
        </Predict>
        <WhenNear minHeight={420}><PlaybackFigure /></WhenNear>
        <p>
          Every playback scores below the live circuit in the condition it is played into, so the circuit is not sending the
          same commands to all three bodies. The biggest drops come from the commands recorded while walking. Commands swapped
          between wheels only and both lose less, so in this agent those two behaviors are the most alike. In Williams and
          Beer’s agent it was the other way round: the largest drops involved wheels only, whose behavior differed most.
        </p>
      </Section>

      <Section id="removal" n={4} title="Watching to the end">
        <p>
          How does a circuit that never changes do three different things? One possibility is that it has three modes and
          uses the first moments of a trial to fall into the right one, after which it runs on its own. Then it would hardly
          need to see the circle once it had started.
        </p>
        <Predict question="Make the circle vanish halfway through its fall (it keeps falling, unseen). How well does the agent do?"
          options={[{ label: 'about as well as usual: it has already set off the right way' }, { label: 'clearly worse', correct: true }]}>
          Clearly worse, in every condition: about 80% where it usually scores 91 to 99%. The agent keeps adjusting to what
          it sees until late in the fall.
        </Predict>
        <WhenNear minHeight={320}><RemovalFigure /></WhenNear>
        <p>
          The circle matters almost to the end. Taken away at the start, the agent does no better than one that stays put,
          which scores about 50%. Walking, it gains steadily the longer it sees the circle; with wheels the gain is uneven,
          and some late removals still cost it a good deal. The paper found the same pattern, and its density plots placed
          the costly moments where its agent was turning toward or away from the circle.
          The agent is not choosing a behavior and then playing it out; what it sees keeps steering it, and the steering
          depends on how its body has just moved.
        </p>
      </Section>

      <Section id="switch" n={5} title="A new body mid-fall">
        <p>
          A stronger test: change the body part way through a trial, disabling the wheels or the leg, or giving back the one
          that was missing. A circuit that had settled into a mode for one body should fail when the body changes under it.
        </p>
        <Predict question="Halfway through the fall, the wheels stop working and the agent has only its leg, which it moves in a very different way. How well does it do?"
          options={[{ label: 'badly: it was set up for wheels' }, { label: 'nearly as well as with either body throughout', correct: true }]}>
          Nearly as well. The agent simply carries on with the body it now has.
        </Predict>
        <WhenNear minHeight={360}><SwitchFigure /></WhenNear>
        <p>
          No switch, at any time, brings this agent’s mean score much below 85%. The costliest are switches into walking only;
          switching out of walking costs nothing, since wheels make the task easier. Williams and Beer’s agent also coped with
          most switches, but there the exception was leaving wheels only late in the fall: it swept widely on wheels, and a
          slower body could not get back in time.
        </p>
      </Section>

      <Section id="where" n={6} title="Where the behaviors come from">
        <p>
          The circuit is the same in every trial, with no signal saying which effectors work. What differs is what comes back
          to it: the same commands move each body differently, so the rays report different things, and the circuit answers
          those. The three behaviors belong to the circuit, body and world together, not to the circuit alone.
        </p>
        <p>
          This was a step on from Eduardo Izquierdo and Thomas Buhrmann (2008), who evolved one circuit with fixed weights both
          to walk, in a legged body, and to steer up a chemical gradient, in a different body and world, and found that both
          behaviors used the same region of the circuit’s own dynamics. Williams and Beer kept the world and the task the
          same and changed only which effectors worked. Their analysis was of behavior; they did not take the circuit’s
          dynamics apart.
        </p>
        <WhenNear minHeight={300}><AgentsFigure /></WhenNear>
      </Section>

      <Section id="summary" n={7} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>An agent with wheels and a leg, controlled by one circuit with fixed weights, catches falling circles with both, with the leg only and with the wheels only.</li>
            <li>Nothing tells the circuit which effectors work; all it gets is what its rays see as a result of how it moves.</li>
            <li>It moves differently in each condition, and its commands from one condition do worse when played into another.</li>
            <li>It depends on seeing the circle until late in the fall, so it is not picking a mode at the start and running it.</li>
            <li>It copes with most changes of body mid-fall: the behaviors come from the circuit, body and world together.</li>
          </ul>
        </div>
        <p>
          For the same question asked of a network with no state of its own, whose units can be silenced one at a
          time to see which tasks share them, see <a href="#/explore/reuse">One network, three jobs</a>.
        </p>
        <Aside title="This site’s choices">
          There is no published code for this experiment; the model follows the paper’s description, with its
          assumptions listed in
          <a href="https://github.com/argoshell/BBE-web-education/blob/main/src/sim/agents/minimal/multieffector.ts" target="_blank" rel="noreferrer">the
          model’s source file</a>. The rays’ spread is damaged in the copy of the paper on hand
          and is read here as 60°. The paper does not say how the body moves under a force; here the motion is overdamped,
          as in the code of the same group’s relational categorization agent, so the body’s speed is the net force less a
          friction of 1. The leg follows Beer’s legged agent, made two-way, with the paper’s force, angular velocity and
          range; its length of 15 is the legged agent’s, and the paper’s “maximum torque of 5” is read as the leg’s angular
          acceleration with the foot up. Circles start with their lower edge at the rays’ reach and fall for 220 time units.
          Agents were evolved with this site’s search rather than the paper’s genetic algorithm, staged as in the paper but
          with half the population and far fewer generations (walking only until 90% or 1,500 generations, then 1,500 in all
          three conditions, against about 3,000 and 10,000). Of 36 runs, three passed 95%; the figures use the best (98% on
          its evaluation trials, against the paper’s 97.1% on 5,000), not the paper’s agent.
        </Aside>
        <Sources ids={['williamsBeer2013']} more={['izquierdoBuhrmann2008', 'beer1996', 'beer2003']}>
          <p>
            The agents are this site’s own, evolved following Williams and Beer (2013); the paper’s analyses are repeated on
            them and checked in the site’s tests. Izquierdo and Buhrmann (2008) was not on hand; it is described from Williams
            and Beer’s account.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
