// Explorable: extended homeostatic adaptation (Iizuka & Di Paolo 2008). Builds on the Di Paolo page: a network that
// cannot stay homeostatic without light, connection strengths that cannot saturate, and selection for both links
// between internal stability and behaviour.

import { useCallback, useState } from 'react';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Goal, Predict, WhenNear } from '../widgets';
import { LifeFigure, RestFigure, SineFigure, type LifeEvent } from './figures';
import { MeasuredSections } from './measured';
import { MEASURED, PRESETS, START, inWords } from './extData';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'question', title: 'A link that may or may not evolve' },
  { id: 'dark', title: 'Quiet in the dark' },
  { id: 'sine', title: 'Weights that come round again' },
  { id: 'selection', title: 'Selecting for both links' },
  { id: 'life', title: 'From random weights to the light' },
  { id: 'swap', title: 'Swapping the sensors' },
  { id: 'basic', title: 'Without the extensions' },
  { id: 'often', title: 'How often?' },
];

type Flags = Record<string, boolean>;
const presetSwap = MEASURED.runs.find((r) => PRESETS.extended.source.startsWith(r.name + ' '))!;
const extRuns = MEASURED.runs.filter((r) => r.condition === 'extended').length;

export function ExtendedExplorable() {
  const [seen, setSeen] = useState<Flags>({});
  const mark = useCallback((k: string) => setSeen((s) => (s[k] ? s : { ...s, [k]: true })), []);
  const onRest = useCallback((quiet: boolean) => { if (quiet) mark('rest:quiet'); }, [mark]);
  const onLife = useCallback((k: LifeEvent) => mark(`life:${k}`), [mark]);
  const onSwap = useCallback((k: LifeEvent) => mark(`swap:${k}`), [mark]);
  const onBasic = useCallback((k: LifeEvent) => mark(`basic:${k}`), [mark]);

  return (
    <Article id="extended" sections={sections}>
      <Section id="question" n={0} title="A link that may or may not evolve">
        <p className="xp-lede">
          A robot that recovers from having its eyes swapped, because losing the light upsets something inside it, has
          to be built so that the two go together. What has to be true of it for that link to be there every time?
        </p>
        <p>
          In Di Paolo’s robots of 2000 (see <a href="#/explore/homeostatic">Homeostatic plasticity</a>)
          plasticity switched on whenever a neuron fired outside its bounds, and evolution selected for phototaxis and
          for neurons within bounds. Nothing made the two depend on each other. Some evolved robots lost their inner
          stability when they lost the light, and searched until they found both again. Many kept their neurons in
          bounds whatever happened, and never adapted. On that page the robots that adapted were a minority.
        </p>
        <p>
          Hiroyuki Iizuka and Ezequiel Di Paolo (2008) changed three things to make the link less of an accident. The
          neurons are quiet without light, so a robot without light is a robot whose weights are changing. The
          connection strengths go round a circle instead of piling up at a bound. And evolution selects robots that are
          stable in the light and unstable in the dark. They also start every trial from random weights, so a robot
          has to find its own way to the light every time.
        </p>
      </Section>

      <Section id="dark" n={1} title="Quiet in the dark">
        <p>
          Each of the eight neurons follows τ ẏ = −(y − α) + Σ β sin(w) z + I, with no bias: α is where its potential
          rests when nothing drives it, and I is light, for the four neurons with sensors. A neuron is in its
          homeostatic region while it fires above a threshold γ, set by evolution. Below γ, the weights of its incoming
          connections change, faster the further below it is.
        </p>
        <Predict question="With α = 0, a neuron at rest fires at 0.5, and evolution can choose any γ up to 0.5. What happens to such a network in the dark?" options={[
          { label: 'Its weights change until it finds light' },
          { label: 'Very likely nothing: it can rest above γ with no input at all', correct: true },
        ]}>
          <p>
            A network that rests above γ is content in the dark. Whether it notices losing the light depends on what
            evolution happened to build. With α = −5 a lone neuron at rest fires at 0.007, below any γ worth having.
          </p>
        </Predict>
        <WhenNear minHeight={360}><RestFigure onSeen={onRest} /></WhenNear>
        <Goal done={!!seen['rest:quiet']}>Choose a resting potential that leaves the neuron plastic in the dark.</Goal>
        <p>
          The connections from other neurons can still hold a neuron above γ, and they are weak on purpose: β = 0.5,
          so eight neurons firing flat out add at most 4 to the potential. The extended network has α = −5 and β = 0.5.
          Without light, it falls quiet and starts to change.
        </p>
      </Section>

      <Section id="sine" n={2} title="Weights that come round again">
        <p>
          The plasticity rule is simple: while neuron j fires below γ, the weight from i to j changes at a rate η (1 − z_i)
          p(z_j), with η between −1 and 1 set by evolution for each connection, and p falling from 1 at no firing to 0
          at γ. Its sign never changes. A weight that keeps changing keeps going the same way, and in an ordinary
          network it would reach its bound and stay there, with nothing left to search.
        </p>
        <WhenNear minHeight={320}><SineFigure /></WhenNear>
        <p>
          So the strength of a connection is β sin(w). However far w goes, the strength comes back: a network that
          keeps changing keeps passing through new configurations, and stops only when its neurons are back above γ.
          This is closer to Ashby’s uniselectors, which stepped through settings until the essential variables
          were back in their limits.
        </p>
      </Section>

      <Section id="selection" n={3} title="Selecting for both links">
        <p>
          The 2000 robots were rewarded for phototaxis and for homeostasis together. Here, half of every evaluation is
          in the light: eight lights, one after another, each for 1,000 time units. The other half is in the dark for
          as long. With f_s the time spent within 20 of the light, f_h the fraction of neurons in their region in the
          light, and f_Nh the fraction outside it in the dark, the fitness is ρ f_s f_h + (1 − ρ) f_s f_Nh, with f_s from the light half. A robot
          scores only if it finds the light, keeps its neurons settled while it does, and lets them fall out of their
          region when there is nothing to find. Every trial starts from new random weights.
        </p>
      </Section>

      <Section id="life" n={4} title="From random weights to the light">
        <p>
          Here is a robot evolved for this page with the extended network: of this site’s {inWords(extRuns)} runs, the one
          whose best robot spent the most time near the light from random weights. It starts from one set of random
          weights; choose others in the caption. While it misses the lights, its neurons keep dropping below γ and its
          weights drift. Once it has the knack, its neurons stay above γ and its weights stop changing.
        </p>
        <WhenNear minHeight={760}><LifeFigure onSeen={onLife} seed={START.life} /></WhenNear>
        <Goal done={!!seen['life:adapted']}>Watch the robot approach ten lights in a row.</Goal>
      </Section>

      <Section id="swap" n={5} title="Swapping the sensors">
        <p>
          The paper’s disruption swaps the sensors diagonally: the front-left sensor’s light goes to the
          back-right neuron, and so on. To the robot the light is now behind it when it is ahead. Iizuka and Di Paolo
          also swapped them back later, which the 2000 robots could not cope with.
        </p>
        <WhenNear minHeight={760}><LifeFigure onSeen={onSwap} span={60000} seed={START.swap} /></WhenNear>
        <Goal done={!!seen['swap:recovered']}>Swap the sensors of a robot that has found the light, and watch it approach ten in a row again.</Goal>
        <Goal done={!!seen['swap:back']}>Then swap them back, and watch it adapt once more.</Goal>
        <p>
          It does not always work: in {presetSwap.recovered} of {presetSwap.adapted} tested trials this robot found the
          light again within 300 lights. In the others it settled with every neuron above γ and the light out of reach,
          and nothing changed after that. Swapping back is no surer. If either gets stuck here, start again or choose
          other initial weights.
        </p>
      </Section>

      <Section id="basic" n={6} title="Without the extensions">
        <p>
          The paper compares two basic networks. One has α = 0 and β = 1 and is evolved in the light only, like the
          2000 robots; the other has α = 0 and β = 0.5 and is evolved with the dark trials too. Both rest above
          any γ worth having, so their weights barely change, light or dark.
        </p>
        <WhenNear minHeight={760}><LifeFigure condition="basic" allowConditions onSeen={onBasic} /></WhenNear>
        <Goal done={!!seen['basic:basic']}>Run a basic robot from a few different initial weights.</Goal>
      </Section>

      <MeasuredSections n={7}>

        <Aside title="What the paper leaves open, and this site’s choices">
          <p>
            The paper gives the equations, the ranges of every evolved parameter, the body, the sensors and their swap,
            the three conditions, the light and dark trials, and the tests. It does not give: which neurons receive the
            sensors and which drive the motors (here 1 to 4 and 5 to 8), the exact motor mapping (here gain × (10 z_a
            / (z_a + z_b) − 5)), whether γ is one value or one per neuron (one), the initial weights (uniform round the
            circle) and potentials (0), the time step (0.1), the source intensity and placement (60 from the robot, as in
            the tests), ρ (0.5), the population size and mutation (60, and TSearch’s defaults with crossover 0.5),
            the number of trials in an evaluation, or what counts as approaching a light (here, within 30 at the end
            of its 1,000 time units). The robot body moves like Di Paolo’s 2000 robot.
          </p>
          <p>
            Two of these had to change after a first try. With a source intensity of 1, a lit sensor 60 away gets
            less than 2 of input, too little to lift a network resting at α = −5 above γ, and evolution found only
            robots that never left their region or never entered it; here it is 10. With one light and one dark trial per
            evaluation, the best of 60 robots was usually just the luckiest, and lucky trivial robots took over; here
            there are three of each.
          </p>
        </Aside>

        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Neurons that fall quiet without light, so that a robot in the dark is a robot whose weights are changing.</li>
            <li>Connection strengths that go round a circle, so the search does not get stuck at the end of a range.</li>
            <li>A robot that finds the light from random weights, and often finds it again after its sensors are swapped.</li>
            <li>Tied this way, inner stability and behavior stand or fall together far more often than in the basic robots, which stay settled whether or not they find the light.</li>
          </ul>
        </div>
        <Sources ids={['iizuka2008']} more={['diPaolo2000']}>
          <p>The robots were evolved here from the paper’s text; the settings it does not give are this site’s.</p>
        </Sources>
        
      </MeasuredSections>
    </Article>
  );
}
