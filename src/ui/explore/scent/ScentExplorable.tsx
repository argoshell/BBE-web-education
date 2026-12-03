// "Following a scent": klinotaxis in a model C. elegans (Izquierdo's CE_orientation model; Izquierdo & Lockery
// 2010; Izquierdo & Beer 2013, 2016), and the place of empirically grounded models in Beer's program.

import { useCallback, useState } from 'react';
import type { Lesion } from '../../../sim/agents/chemotaxis/explore';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Goal, Predict, WhenNear } from '../widgets';
import { HookFigure, KlinoFigure, PhaseFigure, SensorFigure, SteerFigure, WeaveFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'One nose, one number' },
  { id: 'worm', title: 'A real worm, a minimal model' },
  { id: 'steer', title: 'Be the worm' },
  { id: 'sense', title: 'Sensing change' },
  { id: 'weave', title: 'Weaving' },
  { id: 'steering', title: 'Turning toward the peak' },
  { id: 'timing', title: 'When to turn' },
  { id: 'real', title: 'Idealized and real' },
  { id: 'sandbox', title: 'Your turn' },
];

export function ScentExplorable() {
  const [arrived, setArrived] = useState(false);
  const onArrive = useCallback(() => setArrived(true), []);
  const [n, setN] = useState(1.5);
  const [m, setM] = useState(0.2);
  const [lesion, setLesion] = useState<Lesion>({});

  return (
    <Article title="Following a scent" kicker="Explorable explanation · Klinotaxis in a model worm" sections={sections}>
      <Section id="hook" n={0} title="One nose, one number">
        <p className="xp-lede">
          A tiny worm smells food. Its chemical sensors are on its head, and at any moment they report one thing: how strong
          the smell is right here. Not which way it's coming from, just how strong. How can an animal find the source with a
          single number?
        </p>
        <HookFigure />
        <p>
          This worm finds it, with a circuit of ten model neurons that was evolved, not designed. This page takes apart how it
          does that, and uses it to show a second side of Beer's approach: models built not as abstract "frictionless" agents
          but as close as current knowledge allows to a real animal, whose every part is known.
        </p>
      </Section>

      <Section id="worm" n={1} title="A real worm, a minimal model">
        <p>
          The animal is <i>Caenorhabditis elegans</i>, a millimeter-long nematode. Eduardo Izquierdo and Randall Beer call
          it "perhaps the best characterized animal in the world": the first animal with a fully sequenced genome, and still
          the only one whose complete cell lineage and complete wiring diagram of neurons, the <b>connectome</b>, have been
          mapped. It has 302 neurons. Yet knowing every connection is not the same as knowing how the circuit works: we
          rarely know the strengths and signs of those connections, or how each neuron responds. In their words, connectivity
          alone is "clearly insufficient".
        </p>
        <p>
          Worms crawling up a salt gradient use two strategies. One is <b>klinokinesis</b>, "a biased random walk": crawl,
          and turn sharply at random, but less often when things are getting better. The other, studied here, is
          <b> klinotaxis</b>: "a strategy for moving up a gradient through gradual changes in orientation directed towards the
          source". The worm steers smoothly toward the peak as it crawls.
        </p>
        <p>
          The model on this page, Izquierdo's, keeps only what klinotaxis needs from the worm's biology. A point head crawls
          at the worm's speed (0.022 cm/s) and steers by the difference between two neck motor neurons (named after the worm's
          SMB neurons, ventral and dorsal), which are also driven by a fixed rhythm that sweeps the head from side to side every
          4.2 seconds. A pair of sensory cells, modeled on the worm's ASE neurons, reports changes in concentration. Between
          them sit six interneurons. Evolution set every weight, bias and time constant, judged only by how close the worm gets
          to the peak.
        </p>
        <Aside title="Two kinds of model in one program">
          <p>
            Beer and Gallagher's first evolved circuits (1992) included chemotaxis in an abstract agent; the walker and the
            visual agents on this site are idealized too, built to study general principles. Beer (2003) argued that such
            "idealized models and empirically driven analysis of particular cognitive processes are complementary approaches,
            and neither should proceed in isolation from the other". The worm models take the second road: the same methods,
            evolution and dynamical analysis, applied with as many biological constraints as are known. Izquierdo and Beer
            (2016) describe it as a methodology that can "gracefully cope with the constantly changing balance of known and
            unknown biological constraints".
          </p>
        </Aside>
      </Section>

      <Section id="steer" n={2} title="Be the worm">
        <p>
          First, feel the problem. You crawl forward on your own; you can turn left or right; and all you can sense is the
          concentration where your head is, and whether it is rising or falling. Find the peak.
        </p>
        <WhenNear minHeight={360}><SteerFigure onArrive={onArrive} /></WhenNear>
        <Goal done={arrived}>Reach the peak without looking at the map.</Goal>
        <p>
          You probably found a strategy: keep going while the concentration rises; when it starts to fall, turn, and try to
          figure out which way of turning makes it rise again. You were using <b>time</b> to stand in for space: comparing
          what you sense now with what you sensed a moment ago, as you move. With one sensor there is no other way.
        </p>
      </Section>

      <Section id="sense" n={3} title="Sensing change">
        <p>
          The worm's chemosensory ASE neurons do exactly that comparison. In real worms, ASEL responds when the concentration
          rises (an <b>ON</b> cell) and ASER when it falls (an <b>OFF</b> cell). The model's sensory cells compare the average
          concentration over the last N seconds with the average over the M seconds before that: the ON cell reports the
          difference when it is positive, the OFF cell when it is negative. Both N and M were evolved.
        </p>
        <WhenNear minHeight={300}><SensorFigure n={n} setN={setN} m={m} setM={setM} /></WhenNear>
        <Predict question="Hold the concentration steady at a high value for a few seconds. The ON cell will…"
          options={[{ label: 'stay high, because the concentration is high' }, { label: 'fall back to zero', correct: true }, { label: 'switch to OFF' }]}>
          The cells report change, not level: once both windows hold the same concentration, the difference is zero.
          A worm at a constant concentration senses nothing, which is why it has to keep moving to sense anything at all.
          The windows set how long a response lasts: with these values, about the length of N.
        </Predict>
      </Section>

      <Section id="weave" n={4} title="Weaving">
        <p>
          Real worms don't crawl in straight lines. They undulate, and the head sweeps from side to side. The model keeps this
          as a fixed rhythm driving the two neck motor neurons in opposite phase, so that the head turns left, then right,
          every 4.2 seconds. Here is the worm with its sensory connections cut, so only that rhythm steers it.
        </p>
        <WhenNear minHeight={340}><WeaveFigure /></WhenNear>
        <p>
          Without its senses the worm just weaves along, ignoring the peak. But look at the concentration trace: as the head
          sweeps toward the higher side, the concentration it senses goes up; as it sweeps back, it goes down. The sweep turns
          a single sensor into something like two: by moving its nose, the worm samples both sides of its path in turn. The
          information about direction is there, encoded in <i>when</i> the concentration rises during each sweep.
        </p>
      </Section>

      <Section id="steering" n={5} title="Turning toward the peak">
        <p>
          Now give the worm back its senses. The evolved interneurons connect the ON and OFF cells to the neck, and the
          weaving bends toward the peak. The worm curves up the gradient with each sweep, then spirals in.
        </p>
        <Predict question="Cut the connections of only one sensory cell, ON or OFF. The worm will…"
          options={[{ label: 'still reach the peak just as well' }, { label: 'do worse, but still climb some of the way', correct: true }, { label: 'stop climbing completely' }]}>
          Try both lesions in the next figure. Either cell alone still carries some information about direction, so the worm
          climbs part of the way, but far less reliably. Cut both and it wanders like the weaving worm above. Izquierdo and Beer
          (2013) report that ablating either ASE neuron in their models gives deficits qualitatively similar to experiments on
          real worms.
        </Predict>
        <WhenNear minHeight={360}><KlinoFigure lesion={lesion} setLesion={setLesion} /></WhenNear>
      </Section>

      <Section id="timing" n={6} title="When to turn">
        <p>
          How does the circuit turn "rising during the leftward sweep" into "turn left"? Izquierdo and Beer (2013) found the
          answer with a simple experiment: put the model worm in a flat dish, where there is no gradient, and give it a sudden
          step in concentration at different moments of its head sweep. Then measure how much extra it turns.
        </p>
        <Predict question="Does it matter when, during the sweep, the step arrives?"
          options={[{ label: 'no, a step is a step' }, { label: 'yes, the turn depends on the timing', correct: true }]}>
          The extra turning rises and falls with the phase of the sweep like a sine wave. A step up that arrives as the head
          swings one way turns the worm one way; the same step half a sweep later turns it the other way. Steps down mostly
          turn it opposite to steps up.
        </Predict>
        <WhenNear minHeight={360}><PhaseFigure /></WhenNear>
        <p>
          That timing rule is klinotaxis. In a gradient, concentration rises as the head swings toward the peak and falls as
          it swings away. Because the circuit's response depends on when in the sweep a rise or fall happens, the effects of
          each sweep add up to a turn toward the peak. Izquierdo and Beer describe the same principles in their models: the two
          neck motor neurons are biased so that one is sensitive when the other is not; ON responses reduce the path's
          curvature and OFF responses increase it; and sensory responses are transient, lasting about one head sweep.
        </p>
        <Aside title="Same mechanism, different details">
          <p>
            In Izquierdo and Beer's connectome-constrained models the turning response grew in proportion to the size of the
            step. In the worm on this page it saturates quickly: a step a quarter of this size already gives more than half
            the turn, because its evolved sensory weights are very large. Different evolved circuits can share a mechanism and
            still differ in detail, which is why Izquierdo and Beer study whole ensembles of evolved models rather than a
            single one.
          </p>
        </Aside>
      </Section>

      <Section id="real" n={7} title="Idealized and real">
        <p>
          This worm is not <i>C. elegans</i>. Its "interneurons" correspond to no particular cells, its body is a point,
          and its head sweep is a fixed rhythm rather than a muscular wave. Izquierdo and Beer's later models went further:
          they kept only the neurons and connections that the connectome allows between the ASE sensory neurons and the SMB
          neck motor neurons, which leaves just two classes of interneuron, AIY and AIZ. They evolved a hundred such
          circuits, analyzed the 27 best, and found the timing mechanism above carried out by model versions of identified cells.
        </p>
        <p>
          Because the missing electrophysiology means many circuits fit what is known, evolution gives "an ensemble of possible
          models" rather than one answer. That is a strength: the ensemble shows which features every solution shares, which
          are predictions about the real worm, and where solutions differ, which tells experimenters what to measure next. For
          example, in all of their successful circuits, ablating either AIZ cell reduced performance, suggesting that both AIZ
          cells are crucial in the worm.
        </p>
        <p>
          And the larger lesson of the walker returns. Steering is not in the circuit alone. It needs the head sweep to turn
          time into space, the gradient to turn movement into change, and the circuit to turn change at the right moment into
          a turn. Izquierdo and Beer put it plainly: an animal's behavior "must be understood as a product not only of its
          nervous system, but also of the ongoing feedback of this neural activity through the biomechanics of its body and
          the ecology of its environment".
        </p>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>
          The lab page holds the full model: both evolved worms, every parameter, all evaluation runs, the neurons'
          traces, dynamics, and in-browser evolution with Izquierdo's genome and fitness. <a href="#/chemotaxis">Open the
          worm in the lab →</a>
        </p>
        <ul>
          <li>In the lab, steepen or flatten the gradient. Does the worm still find the peak?</li>
          <li>Evolve a worm yourself. How often does evolution find klinotaxis?</li>
          <li>In step 3, make the windows very short or very long. What would that do to the worm's timing?</li>
        </ul>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>With one sensor, direction has to be read from change over time, which ON and OFF cells provide.</li>
            <li>Head sweeps turn a single sensor into a comparison of left and right.</li>
            <li>The evolved circuit turns by an amount that depends on when in the sweep the concentration changes; added over sweeps, that steers up the gradient.</li>
            <li>Evolution plus a known connectome gives ensembles of candidate circuits, whose shared features are predictions about the real worm.</li>
            <li>Steering, like walking, is a property of brain, body and environment together.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: E. J. Izquierdo & S. R. Lockery (2010), Evolution and analysis of minimal neural circuits for
          klinotaxis in <i>Caenorhabditis elegans</i>, <i>J. Neuroscience</i> 30(39): 12908–12917. E. J. Izquierdo & R. D. Beer
          (2013), Connecting a connectome to behavior: an ensemble of neuroanatomical models of <i>C. elegans</i> klinotaxis,
          <i> PLoS Computational Biology</i> 9(2): e1002890. E. J. Izquierdo & R. D. Beer (2016), The whole worm:
          brain–body–environment models of <i>C. elegans</i>, <i>Current Opinion in Neurobiology</i> 40: 23–30. R. D. Beer (2003),
          The dynamics of active categorical perception in an evolved model agent, <i>Adaptive Behavior</i> 11(4): 209–243.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
