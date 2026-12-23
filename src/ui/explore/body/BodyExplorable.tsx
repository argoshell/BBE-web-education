// "What the body contributes": Chiel & Beer's (1997) four lines of evidence that adaptive behaviour cannot be understood
// from the nervous system alone, each with a small interactive example (the models are the site's own illustrations).
// Numbers checked in tests/body.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Predict, WhenNear } from '../widgets';
import { CutFigure, JointFigure, MatchFigure, MuscleFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Conductor or jazz player?' },
  { id: 'filter', title: 'The body filters' },
  { id: 'match', title: 'Matched to each other' },
  { id: 'constraint', title: 'Constraints and opportunities' },
  { id: 'feedback', title: 'Feedback all the way' },
  { id: 'credit', title: 'Who gets the credit?' },
  { id: 'summary', title: 'What you built' },
];

export function BodyExplorable() {
  return (
    <Article id="body" sections={sections}>
      <Section id="hook" n={0} title="Conductor or jazz player?">
        <p className="xp-lede">
          A common picture of the nervous system makes it a central processor: it takes in sensory input, plans, and sends
          commands to a body that carries them out. Hillel Chiel and Randall Beer (1997) called this the nervous system as the
          conductor of the body.
        </p>
        <p>
          They proposed a different metaphor: the nervous system as one player in a jazz group, with the music coming out of
          the give and take between the players. Their case rested on four lines of evidence from biology. This page takes them
          one at a time, with a small model for each, built here to illustrate the point rather than taken from their paper.
        </p>
      </Section>

      <Section id="filter" n={1} title="The body filters">
        <p>
          First, the body processes what goes into and out of the nervous system. On the way in, a cricket’s ears sit on its
          front legs and are joined by air-filled tubes to openings on its body; sound reaching each eardrum from both sides
          combines so as to make the ear directional, tuned to the calling song. On the way out, muscle smooths the commands of
          its motor neurons, filtering out their fastest changes, and tendons and the geometry of the joints reshape the result
          further.
        </p>
        <WhenNear minHeight={520}><MuscleFigure /></WhenNear>
        <p>
          The motor neuron’s output is a rapid train of pulses; the force is a smooth push that comes and goes. What the
          nervous system “says” and what the body does are not the same signal, and the difference is set by the muscle.
        </p>
      </Section>

      <Section id="match" n={2} title="Matched to each other">
        <p>
          Second, nervous systems and bodies evolve and develop together, so their properties match. Chiel and Beer’s examples
          include the balance organs of the inner ear, whose proportions changed in human ancestors along with upright
          walking, and Viktor Hamburger’s classic finding that the number of motor neurons in a chick adjusts to the size of
          the limb they serve.
        </p>
        <Predict question="The walkers on this site evolved in a leg that swings ±30°. Put each one in a leg that swings ±36°. Will they walk faster or slower?"
          options={[{ label: 'faster: a longer swing covers more ground' }, { label: 'slower', correct: true }, { label: 'no change' }]}>
          Slower, every one of them, and slower too in a leg that swings only ±24°. Their circuits are tuned to the leg they
          evolved with.
        </Predict>
        <WhenNear minHeight={380}><MatchFigure /></WhenNear>
        <p>
          The walkers come from <a href="#/explore/walker">Evolved locomotion</a>; nothing about the circuits changed, only the
          leg. Not every change to the body hurts: stronger muscles or longer legs speed every walker up. But a
          different swing range disturbs the timing the circuits evolved around, in both directions: the walkers without
          a sensor lose a few percent, those that feel their leg much more, and the smallest of them hardly walks at
          ±37°. That is what matching means.
        </p>
      </Section>

      <Section id="constraint" n={3} title="Constraints and opportunities">
        <p>
          Third, the body limits what the nervous system can do, and also does some of its work. A worm-like body can squeeze
          through tight spaces but cannot push hard at a point; a skeleton can. And the body’s mechanics can simplify control.
          One of Chiel and Beer’s examples is the stiffness of the muscles around a joint, which creates a resting angle the
          limb returns to after a disturbance, something the spinal cord may exploit.
        </p>
        <WhenNear minHeight={520}><JointFigure /></WhenNear>
        <p>
          The nervous system sets two activation levels, and the muscles’ springiness does the rest: the limb finds its angle
          and returns to it after a knock, with no correction computed. Raising both activations together leaves the angle
          where it is and makes the joint stiffer.
        </p>
      </Section>

      <Section id="feedback" n={4} title="Feedback all the way">
        <p>
          Fourth, and to Chiel and Beer most important: the nervous system continuously receives feedback from the movements it
          causes and from the world those movements meet, and its activity depends on it. A leech’s isolated nervous system
          produces a crawling pattern, but a model of its body driven by that pattern does not crawl; the pattern recorded with
          sensory feedback intact does. A lamprey swims properly only in water: lifted out and made to swim, it makes the
          wrong movements, as a model of its body predicted.
        </p>
        <WhenNear minHeight={520}><CutFigure /></WhenNear>
        <p>
          The site’s walkers show the same thing in miniature. A reflexive walker’s rhythm is not in its circuit at all but in
          the loop through the leg: cut the leg-angle sensor and it stops walking. A central pattern generator keeps stepping
          without feedback, but even it walks in a leg, not in a vacuum.
        </p>
      </Section>

      <Section id="credit" n={5} title="Who gets the credit?">
        <p>
          Put together, the evidence says that nervous system, body and environment are each rich dynamical systems, coupled
          to one another, and that adaptive behavior comes from all three. The nervous system’s role is less to direct
          behavior than to shape it, evoking useful patterns from the whole coupled system. One consequence they draw is
          that credit for a behavior cannot be assigned to any one piece of the coupled system.
        </p>
        <p>
          That is the view this chapter follows. The walkers, the klinotaxis worm and the braking driver are each a
          controller, a body and a world, and their behavior is studied as the behavior of the whole.
        </p>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>The body filters what the nervous system sends and receives: a muscle turns a train of pulses into a smooth push, more or less smoothed by its time constant.</li>
            <li>Bodies and nervous systems are matched: the site’s evolved walkers walk slower in a leg with a wider or narrower swing than the one they evolved in.</li>
            <li>The body constrains and assists: springy muscles give a joint a resting angle it returns to after a push with no new command.</li>
            <li>Feedback is continuous: a reflexive walker’s rhythm lives in the loop through its leg, and cutting the sensor stops it.</li>
            <li>Behavior belongs to the coupled system of nervous system, body and environment, and no single piece gets the credit.</li>
          </ul>
        </div>
        <Sources ids={['chiel1997']} more={['beer1999', 'chiel1999']}>
          <p>
            The muscle, the joint and their numbers are this site’s own illustrations; the walkers are the site’s evolved
            walkers from Evolved locomotion, and the swing-range curves are computed and checked in the site’s tests.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
