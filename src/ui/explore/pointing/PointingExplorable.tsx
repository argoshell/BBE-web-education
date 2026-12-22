// "Seeing between the rays": Beer's (1996, section 6) pointing agent. With binary rays, a small feedforward circuit can
// only point at a handful of angles; with rays graded across the object, it points to a fraction of a degree, by reading the
// pattern of outputs across rays. The code is a bet that objects sit at arm's length. The pointers are this site's own,
// evolved following the paper; numbers checked in tests/pointing.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { AccuracyFigure, DistanceFigure, ResponseFigure, RestFigure, SceneFigure, TuningFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Point at the centre' },
  { id: 'ray', title: 'What a ray reports' },
  { id: 'accuracy', title: 'Coarse and fine' },
  { id: 'between', title: 'Seeing between the rays' },
  { id: 'rest', title: 'Where the arm comes to rest' },
  { id: 'bet', title: 'A bet on arm’s length' },
  { id: 'summary', title: 'What you built' },
];

export function PointingExplorable() {
  return (
    <Article id="pointing" sections={sections}>
      <Section id="hook" n={0} title="Point at the centre">
        <p className="xp-lede">
          If your only eyes were five rays, 7.5° apart, how precisely could you point at something? It seems you could do
          no better than the gap between neighbouring rays. The last of Randall Beer’s (1996) experiments puts this to an
          agent that cannot move. It has five rays of vision spread over 30°, and a transparent arm that swings about its
          centre. A circle appears at arm’s length, somewhere within 22.5° of straight ahead, and the agent has to point the arm
          at the circle’s centre and hold it there.
        </p>
        <WhenNear minHeight={320}><SceneFigure /></WhenNear>
        <p>
          The circuit is small and has no loops: five ray neurons feed three interneurons, which feed two motor neurons that
          swing the arm one way or the other. The motor neurons also read two sensors of the arm’s own angle. Eighteen
          parameters in all, with the left and right halves mirror images.
        </p>
      </Section>

      <Section id="ray" n={1} title="What a ray reports">
        <p>
          A ray that hits something injects an input into its sensory neuron that grows the nearer the hit, and the neuron’s
          bias and gain shape what comes out. Beer saw that this choice decides how finely the agent can see. Set them so that
          any hit drives the neuron to its maximum, and the ray only says <i>hit</i> or <i>miss</i>. Set them so that the steep
          part of the response lies over the few units of depth an object at arm’s length occupies, and the ray says <i>where</i>{' '}
          on the object it hit: almost 1 at the front, almost 0 at the edge.
        </p>
        <WhenNear minHeight={330}><ResponseFigure /></WhenNear>
      </Section>

      <Section id="accuracy" n={2} title="Coarse and fine">
        <p>
          Two agents on this page were evolved following the paper: one whose ray bias and gain evolved freely and ended up
          binary, and one with the rays fixed to Beer’s near-optimal bias of −9.1 and gain of 15.
        </p>
        <Predict question="The rays are 7.5° apart. How closely can the agent with graded rays point?"
          options={[{ label: 'to within a few degrees, about the ray spacing' }, { label: 'to within about a degree' }, { label: 'to within a fraction of a degree', correct: true }]}>
          To within a fraction of a degree, far finer than the spacing of its rays. The binary agent can only point at a handful
          of angles, a staircase that is often a few degrees off.
        </Predict>
        <WhenNear minHeight={340}><AccuracyFigure /></WhenNear>
        <p>
          Beer found the same contrast: the arm of his binary agent stopped at a number of discrete angles, while his best
          graded agent pointed with an error of about 0.05°. This site’s graded agent averages about 0.2°.
        </p>
      </Section>

      <Section id="between" n={3} title="Seeing between the rays">
        <p>
          The binary rays change only when an edge of the object crosses a ray, so as the object moves, the pattern across the
          five rays jumps between a few states, and between jumps the agent has nothing to go on. Graded rays change
          continuously and overlap: every small move of the object shifts several outputs at once, a little up on one side and
          a little down on the other.
        </p>
        <WhenNear minHeight={330}><TuningFigure /></WhenNear>
        <p>
          The object’s angle is in the pattern across rays, not in any one of them. Reading it is the interneurons’ job, and
          what they make of it decides where the arm will stop.
        </p>
      </Section>

      <Section id="rest" n={4} title="Where the arm comes to rest">
        <p>
          The circuit has no loops, so it settles within a few time units, and the arm moves slowly by comparison. So for each
          object angle and arm angle there is a steady drive on the arm, set by the rays and by the arm’s own angle sensors, and the arm moves until that
          drive is zero. The arm’s final angle is a stable equilibrium of a one-dimensional system, and the object only moves
          where the equilibrium lies.
        </p>
        <WhenNear minHeight={320}><RestFigure /></WhenNear>
        <p>
          With binary rays the drive curve stays put while the object moves, then jumps when an edge crosses a ray. With graded
          rays it slides smoothly, and its zero crossing follows the object.
        </p>
        <Aside title="Holding still, not just arriving">
          Beer scored each trial by the arm’s angle at the end of 20 time units. Agents evolved that way on this site learned to
          time a moving arm: one held its arm at an unstable balance and let it run away, passing the right angle just as the
          trial ended. The agents here were scored over the last 10 of 30 time units instead, which rewards arriving and
          staying, so their arms rest where the drive is zero.
        </Aside>
      </Section>

      <Section id="bet" n={5} title="A bet on arm’s length">
        <p>
          The graded code works because every object is the same circle at the same distance: a ray’s output says where it hit
          only if the object’s front is where the agent expects it.
        </p>
        <Predict question="Put the objects a little nearer or farther than arm’s length. Which agent’s pointing suffers more?"
          options={[{ label: 'the binary one' }, { label: 'the graded one', correct: true }, { label: 'neither much' }]}>
          The graded one. Five units nearer or farther and its error grows from a fraction of a degree to several degrees, while
          the binary agent, which only cares whether a ray hits, hardly changes.
        </Predict>
        <WhenNear minHeight={300}><DistanceFigure /></WhenNear>
        <p>
          Precision has a price: the finer the agent’s reading of its world, the more it relies on the world being as it was
          during evolution. What lies between sensing and acting uses the regularities of the world it evolved in, and here that
          regularity is that everything to be pointed at sits at arm’s length.
        </p>
        <Aside title="Evolution finds the graded rays too">
          With the ray bias and gain free to evolve in Beer’s ranges, five of eight of this site’s searches ended with biases
          near −9 and graded rays (one of them is in the tests), and three with binary rays like the agent on this page.
        </Aside>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A ray sensor’s bias and gain decide what it reports: binary rays only say hit or miss; graded rays say where on the object they hit.</li>
            <li>With binary rays the arm can rest at only a handful of angles; with graded rays it points to a fraction of a degree, far finer than the 7.5° between rays.</li>
            <li>The object’s angle is in the pattern across overlapping graded rays, and the interneurons read it.</li>
            <li>The arm comes to rest where the circuit’s steady drive on it is zero; the object moves that equilibrium.</li>
            <li>The graded code is a bet that objects sit at arm’s length, and it fails a few units nearer or farther.</li>
          </ul>
        </div>
        <Aside title="This site’s choices">
          The paper doesn’t give everything needed to rebuild the task, so this site chose the rest. The arm’s range of 45° is
          taken as 22.5° either side of centre, the same spread as the objects’ positions. Objects sit at arm’s length (45),
          and the rays start at the body’s edge; with these, the paper’s near-optimal ray bias and gain give rays like those in
          its Figure 9a. The arm angle sensors read 0 with the arm centred and 1 at its limit. Each agent is scored on 15
          trials, the object at evenly spaced angles and the arm starting centred, by the mean distance between arm and object
          over time 20 to 30, not at time 20 as in the paper, because agents scored at one moment learned to time a moving arm.
          Time constants are 0.75, biases and weights lie in −5 to 5, and the search is this site’s rather than the paper’s
          evolution strategy.
        </Aside>
        <Sources ids={['beer1996']}>
          <p>
            The pointers are this site’s own, evolved following Beer (1996, section 6), with the choices listed under This
            site’s choices. The analysis is the site’s own.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
