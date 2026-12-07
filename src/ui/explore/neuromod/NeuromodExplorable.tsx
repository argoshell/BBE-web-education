// "Walking through a changing brain": behavioral stability in the face of neuromodulation, after Yoder & Izquierdo
// (2018), ALIFE 2018, pp. 268–275. Every claim about our walkers is checked in tests/neuromodExplore.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { BreakFigure, EnsembleFigure, HookFigure, SandboxFigure, SensorFigure, SwitchFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Through the day' },
  { id: 'neuromodulation', title: 'Neuromodulation' },
  { id: 'break', title: 'A walker that breaks' },
  { id: 'why', title: 'Why it breaks' },
  { id: 'cope', title: 'Ways to cope' },
  { id: 'sensor', title: 'The sensor keeps time' },
  { id: 'evolve', title: 'Evolving for a changing brain' },
  { id: 'isolation', title: 'Isolation and over-modulation' },
  { id: 'sandbox', title: 'Your turn' },
];

export function NeuromodExplorable() {
  return (
    <Article title="Walking through a changing brain" kicker="Explorable explanation · Neuromodulation" sections={sections}>
      <Section id="hook" n={0} title="Through the day">
        <p className="xp-lede">
          Your brain is bathed in chemicals that change over the day: hormones rise and fall, and neuromodulators such as
          serotonin and dopamine turn the strength of connections up and down. Yet you walk just as well in the morning as at
          night. How does a circuit keep doing its job while the ground under it keeps shifting?
        </p>
        <HookFigure />
        <p>
          Both walkers come from the <a href="#/explore/walker">Learning to walk</a> explorable: one leg, a foot that can grip,
          five neurons. Watch a whole day. As M falls below 1, the CPG slows down and then stops dead; the MPG, which feels its
          leg's angle, keeps walking. This page follows Jason Yoder and Eduardo Izquierdo's (2018) study of what lets a walker
          cope with neuromodulation and what makes it break.
        </p>
      </Section>

      <Section id="neuromodulation" n={1} title="Neuromodulation">
        <p>
          Even in <i>C. elegans</i>, a worm whose every neuron and connection has been mapped, Cornelia Bargmann (2012) argued
          that you can't predict behavior from the wiring alone without knowing which neuromodulators are present. A
          neuromodulator doesn't carry a message from one neuron to another; it changes how all the messages are passed. And a
          brain holds dozens of them, their concentrations changing all the time.
        </p>
        <p>
          Yoder and Izquierdo gave the walker the simplest neuromodulator they could. A single signal M multiplies every
          neuron's state before its bias is added and it passes through the sigmoid, so each neuron becomes more sensitive to
          its own activity (M above 1) or less (M below 1), and with it every signal the neuron sends, to others and back to
          itself. M also multiplies the signal from the leg-angle sensor. It is{' '}
          <i>extrinsic</i> (set from outside the circuit) and <i>unavoidable</i> (no neuron can tune itself out of it). It is
          neither excitatory nor inhibitory: it amplifies (M above 1) or dampens (M below 1) whatever activity is already there.
          Biases, weights and time constants are left alone. Over each evaluation, M follows one slow sine wave, like a hormone over a day
          and night, 2,200 time units long, enough for about 50 steps.
        </p>
        <Aside title="A note on the equation">
          <p>
            The paper's equation (1) is τ<sub>i</sub>ẏ<sub>i</sub> = −y<sub>i</sub> + Σ<sub>j</sub> w<sub>ji</sub> σ(M y<sub>j</sub> + θ<sub>j</sub>) + M sw<sub>i</sub> S,
            and this page uses it as written. The paper's text and analysis describe the same thing in terms of weights: "the
            signals delivered across synaptic connections … are effectively multiplied by the extrinsic modulation signal", so
            that at M = 1.1 a self-connection of 15.54 acts as if it were 1.55 stronger. For a circuit without a sensor the two
            descriptions are exactly equivalent: write z = M·y and equation (1) becomes the same circuit with every weight
            multiplied by M (the slow drift of M adds only a tiny extra term). With a sensor they differ: in those coordinates,
            equation (1) scales the sensor signal by M² instead of M.
          </p>
        </Aside>
      </Section>

      <Section id="break" n={2} title="A walker that breaks">
        <p>
          To see what modulation does, hold M fixed instead of letting it drift, and measure how fast each walker goes.
        </p>
        <Predict question="Which walkers do you expect to cope best with a constant M well away from 1?"
          options={[{ label: 'the CPGs: their rhythm doesn’t depend on the outside world' }, { label: 'the walkers with a sensor', correct: true }, { label: 'the biggest ones' }]}>
          All three walkers with a sensor keep up their speed when M is amplifying, all the way to 1.5, while the CPGs slow
          down or stop. The 2-neuron CPG walks only in a narrow band around M = 1. Dampening is harder: Beer's 5-neuron CPG
          and the 3-neuron RPG both stop below about 0.78, while the 1-neuron RPG and the 5-neuron MPG keep walking down to
          about 0.55. Size helps a little (the 5-neuron CPG copes better than the 2-neuron one), but not as much as the
          sensor.
        </Predict>
        <WhenNear minHeight={520}><BreakFigure /></WhenNear>
        <p>
          Yoder and Izquierdo saw the same. A well-studied 3-neuron CPG from Beer, Chiel and Gallagher (1999), which they called
          the <i>brittle walker</i>, "does not even take a single step when tested with M ≥ 1.1" and stops just as completely at
          M ≤ 0.56. Its parameters are published (Chiel, Beer and Gallagher 1999), and our port reproduces both numbers: it
          takes no step at all at M = 0.56 and 66 at M = 0.57, and at M = 1.1 it freezes after its first step. Across the ensembles they evolved, adding sensory feedback "drastically increases robustness to
          neuromodulation", while adding neurons helped only moderately.
        </p>
      </Section>

      <Section id="why" n={3} title="Why it breaks">
        <p>
          The 2-neuron CPG is small enough to see the whole failure. Neuron 1 puts the foot down and pushes; neuron 2 swings the
          leg forward. Neuron 2 excites itself strongly and has a strongly negative bias, so it behaves like a switch: for a range
          of inputs it can rest either off or on. While neuron 1 pushes, it excites neuron 2 until neuron 2 flips on; neuron 2
          then shuts neuron 1 off, lifting the foot, and with neuron 1 quiet, neuron 2's input falls until it flips off again.
        </p>
        <WhenNear minHeight={560}><SwitchFigure /></WhenNear>
        <p>
          Neuron 2's output is σ(M·y + θ) with θ = −11.24, so it turns on when its state y passes about 11.24 / M. Modulation
          moves that threshold, but not the push neuron 1 can give (at most 8.13). Turn M down and the threshold moves out of
          reach: below about 0.97, neuron 2 never switches on and the leg stands still, pushing. Turn M up and the threshold
          comes so close that neuron 2's self-excitation holds it on with no input at all: from about 1.24, the switch can't
          turn off, and the leg hangs in mid-swing. In between, the window shifts and the rhythm slows.
        </p>
        <p>
          This is exactly how the paper's brittle walker breaks, in its backward-swing neuron (BS). Yoder and Izquierdo
          describe it in terms of effective weights, which is equivalent for a CPG (see the note on the equation): at M = 1.1
          the self-connection of BS grows by 1.55 while the inhibition meant to turn it off grows by only 0.32, so "BS stays ON". At
          M = 0.56 the excitation meant to turn BS on is too weak to overcome its negative bias (−9.57), so "BS does not turn ON".
        </p>
      </Section>

      <Section id="cope" n={4} title="Ways to cope">
        <p>
          Every circuit gets the same multiplication. What can a circuit do about it? Eve Marder (2012) had proposed several
          ways real circuits might stay stable under modulation, and Yoder and Izquierdo found walkers using some of them, by
          comparing the brittle walker with a <i>stable walker</i> with the same kind of rhythm, picked from CPGs evolved under
          modulation.
        </p>
        <ul>
          <li>
            <b>Opposing processes, matched.</b> Marder's "modulators that coordinately act on opposing processes". In the stable
            walker, the inhibition that turns BS off (−15.21) matched the self-excitation that keeps it on (15.99). Modulation
            changes both by the same factor, so they stay balanced, so the switch still turns off when M is high. In the brittle walker they were
            −3.20 against 15.54.
          </li>
          <li>
            <b>Let the bias do the work.</b> Biases aren't modulated. The stable walker's BS had a positive bias (2.16), so it
            turned on by itself instead of needing a strong, modulated push. In all nine maximally robust walkers of this kind the
            paper examined, the BS bias was positive and the two opposing weights closely matched.
          </li>
          <li>
            <b>Saturation.</b> Marder's "saturation of post-synaptic activity". A neuron whose output is already at its maximum
            can't be pushed any higher, so amplifying its input changes nothing.
          </li>
          <li>
            <b>Many targets, kept matched.</b> Marder's "modulators act coordinately on multiple targets to keep systems
            functionally matched": individual neurons may change while the circuit's output stays the same. The paper points
            out that this can't happen in a 3-neuron walker, where every neuron drives an effector, and suggests it as one reason
            larger CPGs were somewhat more robust.
          </li>
        </ul>
      </Section>

      <Section id="sensor" n={5} title="The sensor keeps time">
        <p>
          The paper's newest suggestion is a mechanism not on Marder's list: proprioception, the sense of one's own body. A
          CPG has to make its own well-timed oscillation, so everything about its timing is at the mercy of its modulated
          neurons. A walker with a leg-angle sensor can let the leg itself trigger its transitions. Modulation scales the
          sensor's signal, but as Yoder and Izquierdo put it, "the timing and polarity of that signal itself are not modulated":
          the leg still reaches the front at the right moment.
        </p>
        <p>
          The 5-neuron MPG was evolved to walk both with and without its sensor, so it's the cleanest test: the same circuit,
          with and without the sense of its own leg.
        </p>
        <WhenNear minHeight={460}><SensorFigure /></WhenNear>
        <p>
          With its sensor, the MPG walks across the whole range, from M = 0.5 to 1.5. With the sensor cut it is a CPG again, and
          like a CPG it breaks: below about 0.83 it stalls, and lower still it stumbles backwards. Over a day of modulation, it
          keeps 90% of its distance in all of the paper's 50 tests with its sensor, and in fewer than a third without
          it.
        </p>
        <p>
          Amplifying modulation is where sensing helps most. Neurons driven hard by the sensor already switch quickly and
          saturate; a stronger signal makes them switch no differently. In the paper's ensembles, RPGs were "exceptionally good
          at coping with amplifying neuromodulation".
        </p>
      </Section>

      <Section id="evolve" n={6} title="Evolving for a changing brain">
        <p>
          If modulation is part of the world a walker evolves in, does evolution find walkers that cope? Yoder and Izquierdo
          evolved 100 walkers of each kind and size with and without modulation (A = 0.5 throughout evolution). We repeated a
          small version here: 3-neuron CPGs, RPGs and MPGs, 12 evolutionary runs each, with and without modulation.
        </p>
        <WhenNear minHeight={640}><EnsembleFigure /></WhenNear>
        <p>
          Evolved without modulation, our CPGs were brittle (mean robustness 0.06) and the walkers with a sensor already did
          much better (0.37 for RPGs, 0.47 for MPGs). Evolved with modulation, every group became more robust, and every RPG
          and MPG scored maximally, as in the paper ("every RPG network scoring maximally"). The CPGs found it much harder:
          only 5 of 12 runs produced a walker, none scored maximally, and they walk more slowly.
        </p>
        <p>
          Two of the paper's findings about how robust walkers are built show up too. Every one of our 24 RPGs evolved an
          excitatory sensor connection to BS and an inhibitory one to FS: as the leg reaches the front, BS switches on and pushes;
          as it reaches the back, FS switches on and swings it forward again. And walkers evolved under modulation kept their
          biases small: the mean bias magnitude of our RPGs fell from 7.5 to 3.6. A large negative bias needs a strong push to
          overcome, and under dampening the modulated sensor signal may not be enough.
        </p>
        <Aside title="What we didn't replicate">
          <p>
            The paper's stable walkers were "BS switch" CPGs with a positive BS bias. We didn't classify our CPGs by their
            switching neuron, and only 2 of our 5 CPGs evolved under modulation have a positive BS bias, so we can't confirm this finding with our
            small ensemble. Our walkers also start every evaluation from the same neural state, where the paper randomized the
            motor neurons' starting outputs, and our ensembles are 12 runs instead of 100.
          </p>
        </Aside>
      </Section>

      <Section id="isolation" n={7} title="Isolation and over-modulation">
        <p>
          Organisms rarely seem to become "over-modulated". Yoder and Izquierdo speculate that this may be because sensory
          feedback is normally present and acts as a stabilizer: "When too isolated, either socially or via sensory deprivation,
          the brain/body falls into maladaptive states. External feedback is exactly what is lacking in these conditions." They
          go further and suggest a test for biologists: if sensory feedback stabilizes behavior against modulation, removing it
          should make an organism less able to cope.
        </p>
        <p>
          It's the theme of every walker on this site, seen from a new side. The rhythm of a walker with a sensor lives in the
          loop through its brain, its leg and the ground; this page shows that the same loop also holds it steady while the brain
          itself is changing.
        </p>
        <Aside title="What this model leaves out">
          <p>
            Real neuromodulators act on particular receptors in particular neurons, and a neuron can be insensitive to some
            combinations of them (Goldman et al. 2001); here a single signal reaches every neuron equally. Yoder and Izquierdo
            left this out deliberately, to look for stabilizing mechanisms beyond single neurons. M also changes no time
            constants, biases or plasticity, and the walkers are tiny. The paper lists larger networks, other kinds of
            modulation and other tasks as future work.
          </p>
        </Aside>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>Run any walker through a day of modulation or at a constant level, with or without its sensor.</p>
        <WhenNear minHeight={560}><SandboxFigure /></WhenNear>
        <ul>
          <li>How large can the amplitude get before the 5-neuron MPG slows down? What about the 3-neuron RPG evolved with modulation?</li>
          <li>Push M far beyond the range the walkers were tested on (up to 2). Which walker survives longest?</li>
          <li>Compare the brittle and the robust 3-neuron CPGs. Is the robust one using a different rhythm, or the same one more slowly?</li>
        </ul>
        <p>For evolution, lesions and information analysis of the walkers, open the <a href="#/walker">walker lab</a>.</p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Neuromodulation changes how strongly every neuron talks to every other, and it never stops changing.</li>
            <li>A CPG breaks when modulation moves its switching thresholds past what its neurons can reach.</li>
            <li>Circuits can cope: opposing signals that scale together, biases that modulation doesn't touch, saturation.</li>
            <li>Sensing one's own body is a stabilizer: the leg's timing isn't modulated, so walkers that use it keep walking.</li>
            <li>Evolved under modulation, walkers become robust, with small biases and strong sensor connections.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: J. A. Yoder & E. J. Izquierdo (2018), Behavioral stability in the face of neuromodulation in
          brain-body-environment systems, <i>ALIFE 2018</i>, pp. 268–275. E. Marder (2012), Neuromodulation of neuronal circuits:
          back to the future, <i>Neuron</i> 76: 1–11. C. I. Bargmann (2012), Beyond the connectome: how neuromodulators shape neural
          circuits, <i>BioEssays</i> 34: 458–465. R. D. Beer, H. J. Chiel & J. C. Gallagher (1999), Evolution and analysis of
          model CPGs for walking II, <i>J Comput Neurosci</i> 7: 119–147. M. S. Goldman, J. Golowasch, E. Marder & L. Abbott (2001),
          Global structure, robustness, and modulation of neuronal models, <i>J Neurosci</i> 21: 5229–5238.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
