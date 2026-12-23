// "Reactive and dynamical agents": Beer's (1996) orientation experiments taken apart. A reactive agent is a function of what
// it senses now (Beer 2023); the dynamical agent keeps its recent past in its two motor neurons, and how long it keeps it is a
// bet on how the world behaves. The agents are this site's evolved presets; numbers checked in tests/reactive.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { BlindFigure, ChaseFigure, MotorsFigure, WorldsFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Two circuits, one task' },
  { id: 'function', title: 'A function of now' },
  { id: 'where', title: 'Where the memory lives' },
  { id: 'permanent', title: 'A memory that never fades' },
  { id: 'bet', title: 'A bet on the world' },
  { id: 'depth', title: 'Depth and width' },
  { id: 'summary', title: 'What you built' },
];

export function ReactiveExplorable() {
  return (
    <Article id="reactive" sections={sections}>
      <Section id="hook" n={0} title="Two circuits, one task">
        <p className="xp-lede">
          An agent slides along the floor under five rays of vision, and has to be under a falling object when it lands. Randall
          Beer (1996) evolved two kinds of circuit for this. In one, the rays drive the two motor neurons directly and nothing
          else happens: a <b>reactive</b> agent. The other adds four parameters: the motor neurons get time constants and
          connections to themselves and each other. Both catch most objects. They differ on objects that move fast sideways and
          fall slowly.
        </p>
        <Predict question="Close the dynamical agent’s eyes while it is chasing an object. How long does it keep going?"
          options={[{ label: 'it stops within about a time unit, like the reactive one' }, { label: 'it slows down over many time units', correct: true }, { label: 'it keeps its speed until it reaches a wall' }]}>
          It slows down gradually: its speed takes about eight time units to halve, where the reactive agent’s takes
          about one. That is long enough to carry it after an object that has passed out of view, which is how Beer’s
          dynamical agent caught objects against the wall. So it remembers, and it forgets. This page asks what sets how
          fast.
        </Predict>
        <WhenNear minHeight={360}><ChaseFigure /></WhenNear>
        <p>
          The agents here are this site’s own, evolved in the <a href="#/orientation">orientation lab</a> following the
          paper, and <a href="#/explore/minimal">Minimally cognitive behavior</a> shows them at work. This page opens the circuits up.
        </p>
      </Section>

      <Section id="function" n={1} title="A function of now">
        <p>
          In his 2023 essay Beer puts it in one line: mathematically, a purely reactive agent is just a function, producing the
          same action whenever it meets the same stimulus. When the object is out of view, every ray reads nothing, and that is
          the same stimulus whatever happened a moment before. A left-right symmetric agent can only answer it one way: by
          standing still. No number of extra feedforward neurons changes that.
        </p>
        <p>
          The cleanest test is to close the agents’ eyes in the middle of a chase.
        </p>
        <WhenNear minHeight={340}><BlindFigure /></WhenNear>
        <Aside title="Why the reactive agent doesn’t stop at once">
          Even a reactive agent’s neurons take a moment to settle: each has a time constant of 1, so its speed fades over about a
          time unit rather than instantly. That lag is too short to carry the object from one moment to the next.
        </Aside>
      </Section>

      <Section id="where" n={2} title="Where the memory lives">
        <p>
          With nothing in view, the dynamical agent’s five sensory neurons settle to their resting output and feed the motor
          neurons a constant input. What remains is a two-neuron circuit, M1 pushing right and M2 pushing left, of the kind mapped
          on the page <a href="#/explore/ctrnn-maps">Two-neuron parameter space</a>. Its resting state sits on the diagonal where both outputs
          are equal and the agent stands still.
        </p>
        <p>
          The circuit returns to rest at two very different rates. Along the diagonal, a change in both motors together dies out
          within a time unit. Across it, a difference between them, which is the agent’s speed, fades several times more slowly.
          The reason is that each motor neuron strongly inhibits the other: a motor that is ahead holds its rival down, which
          keeps it ahead. The agent’s memory of where the object was going is that slow direction.
        </p>
      </Section>

      <Section id="permanent" n={3} title="A memory that never fades">
        <p>
          The strength of that mutual inhibition sets how long the memory lasts. Change it and watch the circuit in the dark.
        </p>
        <WhenNear minHeight={480}><MotorsFigure /></WhenNear>
        <p>
          As the inhibition grows, the slow direction slows further, and at a weight of about −5.96 the resting state
          loses its stability and two new ones appear, one on each side of it: a <b>pitchfork bifurcation</b>, the usual
          way for a symmetric circuit to become a choice between two. Past it, the circuit is a
          switch. Whichever motor got ahead stays ahead, and the agent runs until it meets a wall, however long its eyes are
          closed. The evolved circuit sits short of the bifurcation, with a memory that fades.
        </p>
      </Section>

      <Section id="bet" n={4} title="A bet on the world">
        <p>
          A latched agent never forgets which way the object was going. Is that better?
        </p>
        <Predict question="In a world where objects bounce back off the walls instead of stopping there, which agent catches the most fast objects?"
          options={[{ label: 'the latched one: it never loses track' }, { label: 'the evolved dynamical one' }, { label: 'the reactive one', correct: true }]}>
          The reactive one. An agent that keeps going in the direction it last saw the object is right only if the object keeps
          going too. Where objects come back, stopping and waiting is the better strategy.
        </Predict>
        <WhenNear minHeight={240}><WorldsFigure /></WhenNear>
        <p>
          In Beer’s world, objects stop at the walls, so continuing toward the wall where the object was heading always pays, and
          the latched circuit catches every one. In the bouncing world, the same commitment carries the agent away from an object
          that is coming back, and the reactive agent does best. Internal state lets an agent use the regularities of its world,
          as Beer argues, but only the ones it is matched to: a memory is a bet on how the world will behave.
        </p>
        <Aside title="Evolved for one world">
          Evolution saw only eight trials, all in Beer’s world, and stopped short of latching; evolved in the bouncing world, the
          same architecture might find a shorter memory. The bouncing world is this site’s variation, not Beer’s.
        </Aside>
      </Section>

      <Section id="depth" n={5} title="Depth and width">
        <p>
          Beer (2023) names two dimensions of an agent’s internal state. Its <i>depth</i> is how much state lies between sensing
          and acting: here, two motor neurons; in the memory and attention agents of
          <a href="#/explore/minimal">Minimally cognitive behavior</a>, a few interneurons more; in a human, billions of neurons. Its <i>width</i> is the range of timescales it works on.
          Only fast dynamics do little better than a reactive agent; only slow ones track nothing but long averages. Natural
          environments change on many timescales at once, so an agent needs internal dynamics across a similar range, and the
          question is always whether they match the world it lives in.
        </p>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>A reactive agent is a function of its current input: when nothing is in view it does what it always does with nothing in view, which for a symmetric agent is to stand still.</li>
            <li>The dynamical agent’s memory lives in its two motor neurons: with the eyes closed, their difference, the agent’s speed, fades slowly because each inhibits the other.</li>
            <li>Stronger mutual inhibition lengthens the memory, and past a pitchfork bifurcation makes it permanent: the circuit becomes a switch.</li>
            <li>Whether memory helps depends on the world: it pays where objects stop at the walls and costs where they bounce back.</li>
            <li>Internal state has depth and width, and both have to suit the agent’s environment.</li>
          </ul>
        </div>
        <Sources ids={['beer1996', 'beer2023']} more={['slocum2000']}>
          <p>
            The agents are this site’s evolved presets, following Beer (1996) with the assumptions listed in the orientation lab.
            The analysis of the motor pair, the closed-eye trials and the bouncing world are the site’s own.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
