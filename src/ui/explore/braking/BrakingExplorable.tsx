// "Braking by time to contact": Lee's (1976) theory that a driver can control braking from tau, the image's size over its
// rate of growth (the time to contact if the closing speed held), and its rate of change tau-dot; ecological psychology's
// idea that information in the optic array specifies action, and evolved drivers (Kadihasanoglu, Beer & Bingham 2015
// abstract only; 2017 read in full). Lee read from the journal scan. Numbers checked in tests/braking.test.ts.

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
          before contact if the closing speed held, and its rate of change says whether the current braking is enough. This page
          builds his theory up and then closes the loop: a driver who brakes from the image alone. It is an example of what ecological psychology,
          which Chiel and Beer (1997) count among the sources of the brain–body–environment view, calls information for action.
        </p>
      </Section>

      <Section id="image" n={1} title="What the eye gets">
        <p>
          As the car approaches, the image of the obstacle grows, slowly at first and then explosively. Its size alone says
          little: a large object far away and a small one close by can look the same. But divide the image’s size by how fast it
          is growing, and the result is a time, which Lee called τ (tau). It equals the distance divided by the speed: the time
          to contact if the closing speed stays the same.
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
            the view. Lee worked with the angle at the eye, and his result assumes the object looks small.
          </p>
        </Aside>
        <p>
          Lee suggested τ can also tell a driver when to start braking: begin once it falls to a margin value. Allowing 2 s to
          move the foot and reach the right braking, he worked out that starting at about 5 s left was safe up to 110 km/h if
          the car could brake hard, and about 8 s if the braking was to stay gentle. He warned that the same margin is not
          safe behind a car that is itself braking. The figures below leave this step out: braking starts at the first moment.
        </p>
      </Section>

      <Section id="constant" n={2} title="Braking hard enough">
        <p>
          While braking, τ keeps changing, and how fast it changes, τ̇ (tau-dot), tells whether the braking is enough. Without
          braking, τ falls by one second every second: τ̇ = −1. Braking makes it fall more slowly.
        </p>
        <WhenNear minHeight={460}><ConstantFigure /></WhenNear>
        <p>
          Braking at the constant rate that stops exactly at the object holds τ̇ at −½ all the way. Brake a little less and τ̇
          sits below −½ and keeps falling: the car will hit unless the driver brakes harder. Lee called this a collision course,
          one on which keeping the current braking ends in a hit. Brake a little more and τ̇ sits above −½ and rises: the car
          will stop short. Lee’s point is that the driver can read this off the image, as it
          happens, without knowing the distance or the speed.
        </p>
      </Section>

      <Section id="hold" n={3} title="Holding τ̇">
        <p>
          That suggests a strategy: adjust the brake to keep τ̇ at some value. Lee worked out that holding it anywhere from −½ up
          toward 0 brings the car to rest just at the obstacle, its speed and distance reaching zero together. The value matters
          for how the braking is spread out over time: the higher it is, the harder the braking at first and the longer the stop.
        </p>
        <WhenNear minHeight={520}><HoldFigure /></WhenNear>
        <p>
          Above −½, the braking needed is greatest at the start and then dies away. At every moment the car brakes harder than it
          strictly needs to, a margin of safety. Below −½, the braking needed grows without limit as the obstacle nears, and real
          brakes cannot follow. So −½ marks the boundary between braking that can always be finished and braking that cannot. In
          Lee’s terms the current braking is enough exactly when τ̇ is at or above −½, and he proposed that drivers keep τ̇ at a
          safe margin value above it.
        </p>
        <p>
          His evidence was one test driver’s stops from an earlier study (Spurr 1969). Scaled by the stop’s length and average
          braking, that driver’s braking matched holding τ̇ near −0.425, from its peak onward. Lee’s theory leaves out the first
          moments, when the braking builds up.
        </p>
      </Section>

      <Section id="loop" n={4} title="Information for action">
        <p>
          Put the pieces together into a driver who knows nothing but the image. It measures τ from the image’s size and growth,
          τ̇ from how τ changes, and presses the brake harder when τ̇ is below its target and eases off when it is above. Brake,
          speed and image form a closed loop: the braking changes how the image grows, which changes the braking. This rule is
          the site’s own way of holding τ̇ near a target; Lee described the strategy, not a particular controller.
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
          Whether people actually brake this way has been argued over for decades. In a simulated braking experiment by
          Yilmaz and Warren (1995), as the 2017 paper below recounts, people did not hold τ̇ at −½, though the experimenters
          argued it served them as a reference value. Didem Kadihasanoglu, Randall Beer and Geoffrey Bingham (2015) brought the methods of this site to the
          question. They evolved model drivers, small neural circuits each given a single optical variable, on a braking task
          used in experiments with people, and used them as a generator of hypotheses.
        </p>
        <p>
          People brake in two ways, adjusting the brake continuously or in impulses. The evolved drivers behaved like people
          only when the task’s constraints were chosen correctly. Drivers given τ, or a related variable called proportional
          rate, braked best; they used τ to decide when to start and stop braking, and regulated the braking in between with
          proportional rate. Drivers given τ̇ alone did not brake well. The drivers also produced an impulsive style of braking
          not reported before.
        </p>
        <p>
          In a 2017 conference paper the same authors gave each evolved driver five optical variables at once, the ones tested
          in experiments with people: the image’s size, its rate of expansion, τ, τ̇ and proportional rate (a ratio of τ and
          τ̇). Each driver was a small continuous-time recurrent network, the kind used across this site, whose output set how
          hard it braked; it could only slow down. Evolution rewarded stopping close to the object and slowly, from many
          starting distances and speeds and with objects of several sizes, and penalized jerky braking.
        </p>
        <p>
          To see which variables a driver used, they silenced its sensors, one or more at a time. The driver that most often
          stopped close without hitting, in about seven trials out of ten, braked from proportional rate alone: silencing it
          was as bad as silencing all five, and keeping only it was as good as having all five. Another driver earned a
          slightly higher score while succeeding less often. The driver that succeeded least often relied mainly on τ̇,
          together with image size and expansion rate. The authors suggest why τ̇ does poorly: it says whether the braking is
          enough, but not when to start. A 2021 paper by the group compares constant-τ and proportional-rate control.
        </p>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>τ, the image’s size over its rate of growth, equals the time to contact at the current speed, whatever the object’s size.</li>
            <li>Braking at a constant rate that stops exactly at the obstacle keeps τ̇ at −½; less braking leaves τ̇ below −½ and falling, more leaves it above and rising.</li>
            <li>Holding τ̇ from −½ up toward 0 brings the car to rest at the obstacle with braking that dies away; below −½ the braking needed grows without limit.</li>
            <li>A driver that sees only the image can close the loop and stop safely from many starts: information in the light specifies action.</li>
            <li>Evolved model drivers (Kadihasanoglu, Beer and Bingham 2015) used τ to start and stop braking and proportional rate to regulate it; given five variables at once, the one in their 2017 paper that most often stopped well used proportional rate alone.</li>
          </ul>
        </div>
        <Sources ids={['lee1976', 'kadihasanoglu2015', 'kadihasanoglu2017']} more={['chiel1997', 'gibson1979', 'kadihasanoglu2021']}>
          <p>
            The driver that brakes from the image, its gain and target, and the five starting conditions are this site’s own;
            the figures brake from the first moment and leave out Lee’s rule for when to start and his time to react. Lee
            (1976) was read from the journal’s scan: τ as the time to contact at the current closing speed, the critical value
            −½, collision courses, holding τ̇ and the fit to Spurr’s driver are his, and the site’s tests check the τ̇ results.
            Kadihasanoglu, Beer and Bingham’s 2017 paper was read in full, and Yilmaz and Warren (1995) are described as it
            reports them. Of their 2015 paper only the abstract was read, with how its drivers were given their variables, and
            how τ̇ alone fared, taken from the 2017 paper; the 2021 paper is cited by title only.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
