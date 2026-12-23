// "Phenomenal and mechanistic laws": Beer's (2023, section 2) distinction between laws stated at the level of what is
// observed and laws stated for the parts whose dynamics produce it, with Kepler and Newton, and the Haken-Kelso-Bunz law
// for two fingers against two coupled oscillators. Zednik (2011), on whom Beer draws, frames it as covering-law versus
// mechanistic explanation; his HKB and Beer-agent examples are used in the asides. Numbers checked in tests/laws.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { BridgeFigure, OrbitFigure, OscillatorFigure, PhaseLawFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Two kinds of law' },
  { id: 'fingers', title: 'Two fingers' },
  { id: 'law', title: 'A law for the phase' },
  { id: 'beneath', title: 'Two oscillators beneath it' },
  { id: 'bridge', title: 'Where the law’s numbers come from' },
  { id: 'scope', title: 'Local and global' },
  { id: 'summary', title: 'What you built' },
];

export function LawsExplorable() {
  return (
    <Article id="laws" sections={sections}>
      <Section id="hook" n={0} title="Two kinds of law">
        <p className="xp-lede">
          When you have found the rule a pattern always follows, have you explained the pattern? Kepler found, by tabulating where the planets appeared in the sky, that they move on ellipses. Newton found why: two
          bodies that pull on each other with a force that weakens as the square of their distance move on ellipses when they
          stay bound to each other.
        </p>
        <p>
          Both are dynamical laws, but of different kinds. Randall Beer (2023) calls a law stated at the level of what is
          observed <i>phenomenal</i>, and a law stated for the parts and interactions whose dynamics produce
          it <i>mechanistic</i>. Kepler describes the patterns; Newton’s law generates them.
        </p>
        <Aside title="Zednik’s version: covering laws and mechanisms">
          <p>
            Beer draws on Carlos Zednik (2011), who put the contrast as two kinds of explanation. A covering-law explanation
            deduces the phenomenon from a general law and the starting conditions, so explaining it amounts to predicting it.
            A mechanistic explanation describes the parts, what each does, and how they are organized. Zednik’s own model of a
            covering law is Newton’s gravitation, general enough to say what would happen in situations that never arise. In
            Beer’s terms that law is mechanistic, because its variables are the interacting bodies. What Beer’s distinction
            turns on is what a law’s variables describe: the pattern itself, or the parts that produce it.
          </p>
        </Aside>
        <WhenNear minHeight={600}><OrbitFigure /></WhenNear>
        <p>
          A mechanistic law covers more than the pattern it was built to explain. Newton’s law gives the ellipses, and also the
          open paths of bodies moving too fast to stay. Kepler’s laws, drawn from planets that stay, are silent about those.
        </p>
      </Section>

      <Section id="fingers" n={1} title="Two fingers">
        <p>
          The same contrast appears in one of the best-known results of dynamical approaches to movement. Scott Kelso asked
          people to wag their two index fingers in anti-phase, one finger in while the other is out, and to go faster. Past a
          critical tempo the fingers switched, abruptly and without being asked, to moving in phase; hands moved at the wrist
          did the same (Kelso 1984). People who started in phase never switched to anti-phase.
        </p>
        <p>
          The variable that captures the pattern is the <i>relative phase</i>: where one finger is in its cycle compared with the
          other. It is 0° when the fingers mirror each other, coming in together and going out together, and 180° in
          anti-phase. Everything else about the two hands, muscles and
          nerves is left out.
        </p>
      </Section>

      <Section id="law" n={2} title="A law for the phase">
        <p>
          Hermann Haken, Kelso and Herbert Bunz (1985) wrote a law for the relative phase φ alone. It rolls downhill on a
          landscape, V(φ) = −a cos φ − b cos 2φ, with a valley at in-phase and, while b/a is large enough, a second valley at
          anti-phase. The ratio b/a stands for the tempo: they took it to fall as the movement speeds up, because the fingers
          then swing less.
        </p>
        <Predict question="Suppose the fingers have switched to in-phase, and the tempo then slows down again. What will the law predict?"
          options={[{ label: 'they return to anti-phase' }, { label: 'they stay in phase', correct: true }, { label: 'they stop moving' }]}>
          They stay in phase. Slowing down brings the anti-phase valley back, but the phase is no longer in it, and nothing pushes
          it over the ridge. Depending on its history, the same tempo can show either pattern: this is hysteresis.
        </Predict>
        <WhenNear minHeight={420}><PhaseLawFigure /></WhenNear>
        <p>
          The law also implies something subtler, which Haken, Kelso and Bunz named as the next thing to test. As b/a nears
          ¼, the anti-phase valley grows shallow, so the same small kicks push the phase further and it returns more slowly.
          Both were later measured: larger fluctuations before the switch, and a slower return (Kelso 2010 reviews both).
        </p>
        <p>
          Philosophers have often taken this law as the model of what a dynamical explanation is. The philosopher Carlos
          Zednik (2011) reads it as a <i>covering law</i>, a general rule from which the pattern can be deduced: given a
          tempo and a starting phase, it predicts what the fingers do, hysteresis included. Its two quantities, the relative phase and b/a, describe the
          coordination itself, not the nerves and muscles beneath it. In Beer’s word, it is phenomenal.
        </p>
      </Section>

      <Section id="beneath" n={3} title="Two oscillators beneath it">
        <p>
          Haken, Kelso and Bunz also showed that the law can be derived from the parts: one nonlinear oscillator for each finger,
          and a coupling between them. Each oscillator settles on a rhythm of its own, and swings less the faster it goes. The
          version here uses their coupling and their oscillator. Its parameter values are this site’s own, chosen so that it
          can start at a slow tempo; they put the switch at the same tempo as the values Haken, Kelso and Bunz used.
        </p>
        <WhenNear minHeight={620}><OscillatorFigure /></WhenNear>
        <p>
          The oscillators switch as the fingers did and stay switched when slowed down. With the tempo rising steadily, the
          switch comes later than the tempo at which anti-phase stops being stable: near that point the pattern is lost only
          slowly, the same slowing down the law predicts.
        </p>
      </Section>

      <Section id="bridge" n={4} title="Where the law’s numbers come from">
        <p>
          How do four variables, a position and a velocity for each finger, become one? When the two oscillators have settled on
          their rhythms, each is described by where it is in its cycle, and only the difference between those phases changes
          slowly. Averaging the coupling over a cycle, as Haken, Kelso and Bunz did, leaves a law for that difference with
          exactly the HKB form.
        </p>
        <WhenNear minHeight={720}><BridgeFigure /></WhenNear>
        <p>
          In the phase law, b/a is a free number to be fitted. Beneath it, it is set by how far the fingers swing, and that is
          set by the tempo, so the oscillators predict something the phase law cannot: the switch comes when the swing has
          shrunk to a critical size, a prediction Haken, Kelso and Bunz offered for testing. Beer points to this kind of simplification: an oscillatory attractor of a high-dimensional system
          can be described by a single phase, and near a bifurcation the dynamics can become slaved to a few collective
          variables, called order parameters in Haken’s synergetics. The simplification comes from a large cut in the number of
          dimensions.
        </p>
      </Section>

      <Section id="scope" n={5} title="Local and global">
        <p>
          The cost of that simplicity, Beer argues, is scope. The phase law holds only while the attractor it summarizes is the
          one in play. Give the two oscillators different tempos of their own with the detuning in the figure of <i>Two
          oscillators beneath it</i>:
          a little detuning shifts the phase away from 0°, and more makes it slide round without settling. The phase law as
          written has no term for either, since Haken, Kelso and Bunz assumed the two hands alike. They noted it could be
          extended to unlike hands, but only by adding a term for that case, while the oscillators beneath it stay exactly the
          same.
        </p>
        <p>
          So Beer calls phenomenal explanations <i>local</i>: they apply to the behavior they target, such as the coordination
          of two fingers. Mechanistic ones are more <i>global</i>: they can reach the many patterns the same parts can take part
          in. By a mechanism he means the necessary underlying dynamics, not necessarily physical objects. The oscillators here
          are not muscles; they are a hypothesis about the dynamics behind the phase.
        </p>
        <p>
          Zednik adds a reason scope matters. The phase law cannot say which systems it applies to: it fits the fingers because
          they behave like coupled oscillators, and only a description of what lies beneath can tell whether another system
          does. Local is not the same as narrow, though. Variants of the HKB law describe animal gaits, speech and two people
          moving together; what they share is the pattern, two rhythms locking, not the parts.
        </p>
        <Aside title="What this means for the agents on this site">
          <p>
            The evolved agents on this site are explained mechanistically: a circuit, a body and a world, each with its own
            equations, coupled together. One of Zednik’s two examples of a mechanistic dynamical explanation is such an
            agent: Beer’s (2003) agent that catches circles and avoids diamonds. (The other is the model behind the next
            page, <a href="#/explore/anotb">Reaching where you reached before</a>.) Beer splits it into two coupled parts, the
            embodied circuit and its environment, shows what each does to the other, and then explains the circuit’s part
            through its individual neurons. For Zednik that is a mechanism whose parts span brain, body and world, and act on
            each other continuously. Phenomenal descriptions still appear, such as a phase for the walker’s rhythm or a
            single attractor for a choice, but they are read off the full system, and they hold only where that attractor is in
            play.
          </p>
        </Aside>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>A phenomenal law describes an observed pattern in its own terms; a mechanistic law describes the parts whose dynamics produce it.</li>
            <li>Newton’s law of gravity gives Kepler’s ellipses, and also the open paths Kepler’s laws do not describe.</li>
            <li>The Haken–Kelso–Bunz law for the relative phase of two fingers has a valley for each stable pattern; anti-phase loses its valley when b/a falls below ¼, and the switch shows hysteresis.</li>
            <li>Two coupled oscillators switch the same way, and averaging them gives the phase law, with b/a set by how far the fingers swing.</li>
            <li>The same mathematics can state either kind: Zednik reads the phase law as a covering law, and Beer’s evolved agent as a mechanism.</li>
            <li>The phase law is local: detuning the oscillators takes the system out of its scope, while the same mechanism keeps working.</li>
          </ul>
        </div>
        <Sources ids={['beer2023', 'haken1985', 'zednik2011']} more={['kelso1984', 'kelso2010', 'beer2003']}>
          <p>
            The phase law, its critical ratio ¼, b/a falling with tempo, the hysteresis, the oscillators, their coupling and
            the averaging that turns them into the phase law are from Haken, Kelso and Bunz (1985), read in its Haskins
            Laboratories preprint. The coupling here is theirs. The oscillator is their combined van der Pol–Rayleigh form;
            they derived and simulated with the Rayleigh part alone. The parameter values are this site’s: with theirs, the
            anti-phase swing grows without bound at tempos below about 1.17, where their simulation starts, so this site adds a
            van der Pol term and a stronger coupling, which keep the switch tempo their averaging gives, about 1.15; the
            simulated switch falls within 2% of it. The site redid the averaging for this version; its b/a agrees with theirs
            once their amplitude, half the swing, is converted. They put fluctuations into the oscillators as small random
            forces, as the oscillator figure does, but left critical fluctuations and slowing down for later study; those
            follow Kelso (2010). The random kicks in the phase-law figure and the detuning are this site’s; all of it is
            checked in the site’s tests. Kelso (1984) was not on hand: the experiment is described as Haken, Kelso and Bunz
            summarize it. Zednik (2011) was read in its journal version. The words phenomenal and mechanistic, the Kepler
            and Newton example, local and global scope, and mechanisms as dynamics rather than physical objects are
            Beer’s (2023); Zednik contrasts covering-law with mechanistic explanation, and the reading of the HKB law, the
            point that a phase law cannot fix its own scope, its variants, and the account of Beer’s (2003) agent are his.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
