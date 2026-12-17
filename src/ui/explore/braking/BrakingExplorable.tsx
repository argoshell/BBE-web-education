// "Braking by time to contact": Lee's (1976) theory that a driver can control braking from tau, the image's size over its
// rate of growth, and its rate of change tau-dot; ecological psychology's idea that information in the optic array
// specifies action, and evolved drivers (Kadihasanoglu, Beer & Bingham 2015, 2017). Numbers checked in tests/braking.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { ConstantFigure, DriverFigure, HoldFigure, ImageFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'When to brake' },
  { id: 'image', title: 'What the eye gets' },
  { id: 'constant', title: 'Braking hard enough' },
  { id: 'hold', title: 'Holding τ̇' },
  { id: 'loop', title: 'Information for action' },
  { id: 'evolved', title: 'Evolved drivers' },
  { id: 'summary', title: 'What you built' },
];

export function BrakingExplorable() {
  return (
    <Article id="braking" sections={sections}>
      <Section id="hook" n={0} title="When to brake">
        <p className="xp-lede">
          A car is stopped ahead and you are driving toward it. When should you start braking, and how hard? The obvious
          answer, work out the distance and your speed and compute the braking needed, asks for things your eyes do not
          directly give you.
        </p>
        <p>
          David Lee (1976) argued that a driver does not need them. The changing image of the obstacle carries the time left
          before contact, and its rate of change says whether the current braking is enough. This page builds his theory up
          and then closes the loop: a driver who brakes from the image alone. It is an example of what ecological psychology,
          which Chiel and Beer (1997) count among the sources of the brain–body–environment view, calls information for action.
        </p>
      </Section>

      <Section id="image" n={1} title="What the eye gets">
        <p>
          As the car approaches, the image of the obstacle grows, slowly at first and then explosively. Its size alone says
          little: a large object far away and a small one close by can look the same. But divide the image’s size by how fast it
          is growing, and the result is a time, which Lee called τ (tau). It equals the distance divided by the speed: the time
          to contact if nothing changes.
        </p>
        <Predict question="If the obstacle were twice as wide, at the same distance and speed, what would happen to τ?"
          options={[{ label: 'it would double' }, { label: 'it would halve' }, { label: 'it would not change', correct: true }]}>
          It would not change. A wider object gives a wider image, but one growing proportionally faster, so their ratio is the
          same. τ needs no knowledge of the object’s size, its distance or the car’s speed.
        </Predict>
        <WhenNear minHeight={560}><ImageFigure /></WhenNear>
        <Aside title="Image size or visual angle?">
          <p>
            The figure measures the image on a flat screen, as a camera does, where τ equals the time to contact exactly. Measured
            as an angle at the eye, τ agrees while the object looks small, and overestimates the time left once it fills much of
            the view.
          </p>
        </Aside>
      </Section>

      <Section id="constant" n={2} title="Braking hard enough">
        <p>
          While braking, τ keeps changing, and how fast it changes, τ̇ (tau-dot), tells whether the braking is enough. Without
          braking, τ falls by one second every second: τ̇ = −1. Braking makes it fall more slowly.
        </p>
        <WhenNear minHeight={460}><ConstantFigure /></WhenNear>
        <p>
          Braking at the constant rate that stops exactly at the object holds τ̇ at −½ all the way. Brake a little less and τ̇
          sits below −½ and keeps falling: the car will hit unless the driver brakes harder. Brake a little more and τ̇ sits
          above −½ and rises: the car will stop short. Lee’s point is that the driver can read this off the image, as it
          happens, without knowing the distance or the speed.
        </p>
      </Section>

      <Section id="hold" n={3} title="Holding τ̇">
        <p>
          That suggests a strategy: adjust the brake to keep τ̇ at some value. Lee showed that holding it anywhere between −½ and
          0 brings the car to rest at the obstacle. The value matters for how the braking is spread out over time.
        </p>
        <WhenNear minHeight={520}><HoldFigure /></WhenNear>
        <p>
          Above −½, the braking needed is greatest at the start and then dies away. Below −½, it grows without limit as the
          obstacle nears, and real brakes cannot follow. So −½ marks the boundary between braking that can always be finished
          and braking that cannot.
        </p>
      </Section>

      <Section id="loop" n={4} title="Information for action">
        <p>
          Put the pieces together into a driver who knows nothing but the image. It measures τ from the image’s size and growth,
          τ̇ from how τ changes, and presses the brake harder when τ̇ is below its target. Brake, speed and image form a closed
          loop: the braking changes how the image grows, which changes the braking.
        </p>
        <WhenNear minHeight={600}><DriverFigure /></WhenNear>
        <p>
          The same rule, with no knowledge of speed, distance or size, stops cars approaching at quite different speeds from
          quite different distances. This is the ecological idea at work: the light reaching the eye is structured by the
          situation, and some of that structure specifies what to do. The behaviour is not in the rule alone, nor in the road,
          but in the loop between them.
        </p>
      </Section>

      <Section id="evolved" n={5} title="Evolved drivers">
        <p>
          Whether people actually brake this way has been argued over for decades. Didem Kadihasanoglu, Randall Beer and
          Geoffrey Bingham (2015) brought the methods of this site to the question. They evolved model drivers, small neural
          circuits given different optical variables, on a braking task used in experiments with people, and used them as a
          generator of hypotheses.
        </p>
        <p>
          People brake in two ways, adjusting the brake continuously or in impulses. The evolved drivers behaved like people
          only when the task’s constraints were chosen correctly. Drivers given τ, or a related variable called proportional
          rate, braked best; they used τ to decide when to start and stop braking, and regulated the braking in between with
          proportional rate. They also produced an impulsive style of braking not reported before.
        </p>
        <p>
          In a 2017 conference paper the same authors gave evolved drivers five optical variables at once, the ones tested in
          experiments with people: the image’s size, its rate of expansion, τ, τ̇ and proportional rate. The best-performing
          driver braked from proportional rate alone; the lowest-performing one relied mainly on τ̇, together with image size
          and expansion rate. A 2021 paper by the group compares constant-τ and proportional-rate control.
        </p>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>τ, the image’s size over its rate of growth, equals the time to contact at the current speed, whatever the object’s size.</li>
            <li>Braking at a constant rate that stops exactly at the obstacle keeps τ̇ at −½; less braking leaves τ̇ below −½ and falling, more leaves it above and rising.</li>
            <li>Holding τ̇ between −½ and 0 brings the car to rest at the obstacle with braking that dies away; below −½ the braking needed grows without limit.</li>
            <li>A driver that sees only the image can close the loop and stop safely from many starts: information in the light specifies action.</li>
            <li>Evolved model drivers (Kadihasanoglu, Beer and Bingham 2015) used τ to start and stop braking and proportional rate to regulate it; given five variables at once, the best one in their 2017 paper used proportional rate alone.</li>
          </ul>
        </div>
        <Sources ids={['lee1976', 'kadihasanoglu2015', 'kadihasanoglu2017']} more={['chiel1997', 'gibson1979', 'kadihasanoglu2021']}>
          <p>
            The driver that brakes from the image, its gain and target, and the five starting conditions are this site’s own;
            the critical value −½ and the strategies of holding τ̇ follow the usual account of Lee’s theory and are checked in
            the site’s tests. Lee (1976) itself was not on hand. Kadihasanoglu, Beer and Bingham’s papers were not on hand
            either: their 2015 abstract and their 2017 abstract (from the conference programme) were read, and the
            evolved-driver section says no more than they do; the 2021 paper is cited by title only.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
