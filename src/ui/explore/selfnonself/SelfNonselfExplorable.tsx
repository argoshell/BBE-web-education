// "Telling your hand from the world": Slocum, Downey & Beer (2000, section 4). A stationary agent catches falling circles with
// an opaque hand that its own rays can see. Its rays cannot tell the hand from the object; the evolved agents rely on their arm
// angle sensors, hardly notice when the hand is made transparent, and are thrown when the hand's image is shown where the arm
// isn't. The agents are this site's own, evolved following the paper; numbers checked in tests/selfnonself.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { AccuracyFigure, ArmFigure, RaysFigure, SceneFigure, TableFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Catch it with your hand' },
  { id: 'view', title: 'Its own hand, in its own eyes' },
  { id: 'feel', title: 'Feeling where the hand is' },
  { id: 'mirror', title: 'A hand where it isn’t' },
  { id: 'twelve', title: 'Twelve agents' },
  { id: 'summary', title: 'What you built' },
];

export function SelfNonselfExplorable() {
  return (
    <Article id="selfnonself" sections={sections}>
      <Section id="hook" n={0} title="Catch it with your hand">
        <p className="xp-lede">
          When your own hand passes in front of your eyes, how do you know it is yours, and not one more thing out there to
          reach for? Anything with a body that its own senses can reach will sometimes see itself, and then it has to sort
          what it sees into what it controls and what it doesn’t. Andrew Slocum, Douglas Downey and Randall Beer (2000) built that problem into one
          of their minimally cognitive tasks, extending Beer’s pointing agent.
        </p>
        <p>
          The agent cannot move. It has seven rays spread over 45° and an arm that swings about its center, transparent except
          for an opaque hand at its end. Circles fall from above, drifting sideways, and the agent has to get its hand under each
          one by the time it reaches the hand’s arc. Its circuit reads the rays and two arm angle sensors, one for each
          direction, and drives the arm with two motor neurons.
        </p>
        <WhenNear minHeight={420}><SceneFigure /></WhenNear>
        <p>
          The arm starts at one edge of vision. The agent swings its hand back and forth across its field of view, three or
          four times in a typical trial, often passing over the object, and settles under the object as it arrives. On the
          trials it evolved on, it ends about half a degree from the object’s center on average. On new ones, with the
          arm starting anywhere, it is out by nearly three degrees, and like the paper’s agent it stops slightly short for objects that end
          near the edges of vision.
        </p>
        <WhenNear minHeight={320}><AccuracyFigure /></WhenNear>
      </Section>

      <Section id="view" n={1} title="Its own hand, in its own eyes">
        <p>
          A ray reports only how far away the nearest thing along it is. The hand is a thing like any other, nearer than the
          object, so a ray that crosses the hand reports the hand and nothing behind it.
        </p>
        <Predict question="How much of the time is the agent’s own hand the nearest thing on at least one of its rays?"
          options={[{ label: 'only when it reaches for the object' }, { label: 'about half the time' }, { label: 'nearly all the time', correct: true }]}>
          Nearly all the time. The hand stays within the field of view, near the agent, where it blocks a ray or two wherever it
          is, and for much of the trial it hides part of the object.
        </Predict>
        <WhenNear minHeight={320}><RaysFigure /></WhenNear>
        <p>
          The colors in “What the rays hit” are for you. The circuit gets only “What the rays report”, where its hand and the
          object are the same kind of mark. Whatever tells them apart has to come from somewhere else.
        </p>
      </Section>

      <Section id="feel" n={2} title="Feeling where the hand is">
        <p>
          The obvious candidate is the arm angle sensors. They tell the circuit where the arm is, and so where in its field of
          view the hand must be. The paper tested this in two ways: cutting those sensors, and making the hand transparent.
        </p>
        <Predict question="Cut the arm angle sensors, so they always read zero. What happens to the arm?"
          options={[{ label: 'it still catches, a little less accurately' }, { label: 'it swings out of view and mostly stays out', correct: true }, { label: 'it freezes where it starts' }]}>
          It swings out of view. In every test trial the arm leaves the field of view, and in two trials out of three it never
          comes back. The paper reports the same of its best agent.
        </Predict>
        <WhenNear minHeight={380}><ArmFigure /></WhenNear>
        <p>
          Making the hand transparent, so that no ray ever sees it, changes almost nothing: the paths in “The arm’s angle over
          each trial” stay close to the intact ones. So the agent does not need to see its hand to catch with it. What it needs
          is to feel where its arm is.
        </p>
      </Section>

      <Section id="mirror" n={3} title="A hand where it isn’t">
        <p>
          That the hand’s image can vanish without harm suggests the agent discounts it. But a circuit could also ignore
          hand-sized blobs altogether. To tell these apart, this site adds a test the paper did not run: show the agent its hand
          mirrored, at minus the arm’s real angle, while the arm itself moves as usual. If the agent ignores hand-like images
          wherever they are, the mirrored hand should not matter either.
        </p>
        <Predict question="The arm moves normally, but the rays see the hand at the mirrored angle. What happens?"
          options={[{ label: 'nothing much: it ignores its hand anyway' }, { label: 'it misses more, especially for objects far from the middle', correct: true }, { label: 'it fails completely, as with the sensors cut' }]}>
          It misses more, and more the further from the middle the object ends. Near the middle the mirrored hand is close to
          the real one; far from it, there is a hand-sized mark where the arm sensors say the hand is not.
        </Predict>
        <p>
          Try “hand seen mirrored” in the figure in “Feeling where the hand is”, and move where the objects end. An image where
          the arm sensors say the hand is gets discounted; the same image elsewhere does not, and it pulls the arm off course.
          That is self and nonself in the sense of the paper: what is in view is sorted by whether it matches what the agent
          is doing.
        </p>
        <Aside title="Discounting, not representing">
          Nothing in the circuit stands for “my hand” or “the object”. The arm sensors and the rays feed the same interneurons,
          and evolution tuned their weights so that the image that moves with the arm makes no difference to where the arm
          goes. The distinction exists in how the circuit and its body move together, the kind of explanation this site’s
          other pages give for categories and memories.
        </Aside>
      </Section>

      <Section id="twelve" n={4} title="Twelve agents">
        <p>
          Twelve searches, twelve different circuits. The paper found that its top agents moved their hands in different ways
          but all shared the same two sensitivities. Here is the same check for this site’s agents, on trials with the arm
          starting anywhere within vision, which none of them saw during evolution.
        </p>
        <WhenNear minHeight={420}><TableFigure /></WhenNear>
        <p>
          Every agent depends on its arm sensors, and almost every one hardly notices a transparent hand, as in the paper. The
          mirrored hand splits them: most go wrong when their hand is seen where it isn’t, but a few don’t, so not every agent
          discounts its hand in the same way.
        </p>
      </Section>

      <Section id="summary" n={5} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>An agent whose own hand is the nearest thing on its rays almost all the time, catching falling circles to within
              a few degrees.</li>
            <li>The paper’s two lesions: without its arm sensors the arm swings out of view; without the hand’s image nothing
              much changes.</li>
            <li>A third test: the hand’s image moved to where the arm isn’t throws most agents off, so they discount the image
              where they feel the hand, not hand-like images in general.</li>
          </ul>
        </div>
        <Aside title="This site’s choices">
          There is no C++ for this experiment; the model follows the paper’s description, with its assumptions listed in
          <a href="https://github.com/argoshell/BBE-web-education/blob/main/src/sim/agents/minimal/selfnonself.ts" target="_blank" rel="noreferrer">the
          model’s source file</a>. The circuit is this site’s symmetric layout with 71 parameters where the paper
          has 74; the arm sensors feed the interneurons. The arm starts at either edge of vision in evaluation (the paper’s
          Figure 7 shows such starts), and all 30 evaluation trials are used from the start. Twelve searches with this site’s
          search ran for the paper’s 1000 generations of 100; the agent in the figures is the one with the lowest error on new
          trials. The mirrored hand is this site’s test, not the paper’s.
        </Aside>
        <Sources ids={['slocum2000']} more={['beer1996']} />
      </Section>
    </Article>
  );
}
