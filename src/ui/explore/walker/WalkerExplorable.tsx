// "Learning to walk": the one-legged walker (Beer & Gallagher 1992; Beer 1995; Chiel, Beer & Gallagher 1999),
// and with it the founding ideas of Beer's computational neuroethology.

import { useCallback, useState } from 'react';
import { defaultRun } from '../../../sim/agents/legged/walker';
import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Act, Aside, Goal, Predict, WhenNear } from '../widgets';
import { BodyFigure, CoupledDiagram, EvolveFigure, KindsFigure, LoopFigure, ManualFigure, SingleLeg } from './figures';
import { SandboxFigure } from './sandbox';
import { InsectCoordinationFigure, InsectHookFigure, InsectInsideFigure, InsectZoomFigure } from './insectFigures';
import { NORMAL_BODY, WALKERS, type BodyChange, type WalkerId } from './walkers';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'An insect walks by' },
  { id: 'closer', title: 'Look closer' },
  { id: 'turns', title: 'Six legs take turns' },
  { id: 'zoom', title: 'Zoom in on one leg' },
  { id: 'why', title: 'Why an artificial insect?' },
  { id: 'manual', title: 'Be the nervous system' },
  { id: 'evolve', title: 'Let evolution design it' },
  { id: 'kinds', title: 'Three ways to walk' },
  { id: 'loop', title: 'The rhythm lives in the loop' },
  { id: 'body', title: 'Change the body' },
  { id: 'where', title: 'Where is the walking?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function WalkerExplorable() {
  // 0. An insect walks by
  const [hills, setHills] = useState(10);
  const [size, setSize] = useState(1);
  const [growing, setGrowing] = useState(false);
  // 2. Six legs take turns
  const [uncoupled, setUncoupled] = useState(false);
  // 2. Be the nervous system
  const [best, setBest] = useState({ d: 0, v: 0 });
  const onProgress = useCallback((d: number, v: number) => setBest((b) => (d > b.d ? { d, v } : b)), []);
  // 4. Two ways to walk
  const [kind, setKind] = useState<WalkerId>('beer');
  const [cut, setCut] = useState(false);
  const [triedCut, setTriedCut] = useState<Set<WalkerId>>(() => new Set());
  const setCutTracked = (c: boolean) => { setCut(c); if (c) setTriedCut((s) => new Set(s).add(kind)); };
  const setKindTracked = (k: WalkerId) => { setKind(k); if (cut) setTriedCut((s) => new Set(s).add(k)); };
  // 9. Change the body
  const [change, setChange] = useState<BodyChange>(NORMAL_BODY);
  const [bodyKind, setBodyKind] = useState<WalkerId>('beer');

  return (
    <Article title="Learning to walk" kicker="Explorable explanation · From six legs to one" sections={sections}>
      <Section id="hook" n={0} title="An insect walks by">
        <p className="xp-lede">
          Imagine watching an insect, an ant say, walking across the ground. It doesn't stop to think about where to put its
          feet. It goes up a hill and down the other side without missing a step. Watch it over weeks and it keeps walking
          while it grows, its legs getting longer and longer. Nobody retunes it. How does it keep walking while so much about
          its situation changes?
        </p>
        <InsectHookFigure hills={hills} setHills={setHills} size={size} setSize={setSize} growing={growing} setGrowing={setGrowing} />
        <p>
          Randall Beer put the problem this way: an animal moving through its environment must keep "adjusting its posture
          and leg movements to the constantly changing terrain which it is traversing" (Beer 1995). And its body changes
          too. Chiel and Beer (1997) point out that "the morphology of the body changes throughout the life span", so a
          nervous system has to keep working with a body that never stays the same.
        </p>
        <p>
          This insect is a model, not an ant: the artificial insect of Beer and Gallagher (1992), rebuilt here. Make the
          hills steeper, or let it grow, and it keeps walking. On hills as steep as 20° it slows by about a fifth and never
          loses its footing; grown to 140% of its size it walks faster, on longer legs. Yet it was evolved only on flat
          ground, at one size. This page takes it apart to see how.
        </p>
      </Section>

      <Section id="closer" n={1} title="Look closer">
        <p>
          Look closer, and the insect turns out to be simple. It has six legs. Each leg can do only three things: put its
          foot down or lift it, and swing about a single joint, forward or back. With its foot down, a leg pushes the body
          along; with its foot up, the leg swings. Each leg also has one sensor, which reports the leg's angle. One rule
          makes walking hard. In Beer's words, "the body can only move when it is stably supported, that is, when the
          polygon formed by the supporting feet contains the body's center of mass."
        </p>
        <WhenNear minHeight={340}><InsectInsideFigure /></WhenNear>
        <p>
          Inside is a nervous system of 30 neurons: six copies of one five-neuron circuit, one copy per leg. In each copy,
          three neurons are <b>motor neurons</b> that drive the foot and the two swing directions, and two are
          <b> interneurons</b> with no assigned job. Every neuron gets the leg's angle as an input. Each copy is also wired to
          the copy on the opposite side of the body and to its neighbors along the same side. Beer required all six copies
          to be the same and the wiring to be symmetric, so the whole circuit comes down to 50 numbers. None of them was
          chosen by hand: they were found by simulated evolution, scored only on how far the insect walked.
        </p>
        <Aside title="This insect: what is Beer's and what is ours">
          <p>
            Beer's code for the six-legged insect is not among his published sources, so this one is rebuilt from the
            papers' description, using exactly the leg of the one-legged walker later on this page. The papers don't give
            everything, so some choices are ours: where the legs attach; that the body is pushed by the average force of the
            legs that are down, so that putting more feet down gives no extra push; and that a body that loses support simply
            stops. The hills and the growing are additions too: Beer's
            insect walked on flat ground, and this one was evolved on flat ground only. We evolved its 50 numbers from random
            starting circuits, as Beer did, with the evolutionary algorithm used on the rest of the site. Of 20 runs, 4 found
            a tripod gait; the other 16 got stuck with all six legs swinging nearly in step, an echo of the early stages Beer
            describes below. Like the insects Beer evolved with working sensors, ours is <b>reflexive</b>: cut its six angle
            sensors and it barely moves (step 7 explains the term).
          </p>
        </Aside>
      </Section>

      <Section id="turns" n={2} title="Six legs take turns">
        <p>
          Six legs give the insect a problem that a single leg never has: they must take turns. If too many legs lift at
          once, the feet left on the ground can't surround the center of mass, and the body stops. Every one of Beer's
          evolved insects solved this the way fast-walking insects do, with the <b>tripod gait</b>, "in which the front and
          back legs on each side of the body swing in unison with the middle leg on the opposite side". Three legs always hold
          the body up while the other three swing.
        </p>
        <Predict question="Each leg has its own circuit. Cut the connections between the six circuits. What happens?"
          options={[{ label: 'nothing much: each leg still walks' }, { label: 'the legs keep stepping, but out of order, and the body keeps losing support' }, { label: 'the insect stops completely', correct: true }]}>
          It plants all six feet and stands still. In this insect no leg can step on its own: each leg's circuit lifts its
          foot only when the other legs' circuits tell it to. The rhythm isn't in any one leg; it is spread across the six
          circuits, the connections between them, and the legs' sensors. (Uncoupled legs could have walked, each on its
          own rhythm; evolution happened to find a different solution. Beer found that very different circuits can produce
          the same walking.)
        </Predict>
        <WhenNear minHeight={360}><InsectCoordinationFigure uncoupled={uncoupled} setUncoupled={setUncoupled} /></WhenNear>
        <p>
          Beer watched evolution meet these problems in order. "Very early on, agents appeared that put down all six feet and
          pushed until they fell." Next came agents that "rhythmically swing their legs in an uncoordinated fashion", which
          "made forward progress, but they fell quite often". Only then did "statically stable gaits" appear, which slowly
          improved. Walking with six legs is two problems at once: making each leg step, and keeping the steps of the six in
          the right relation.
        </p>
      </Section>

      <Section id="zoom" n={3} title="Zoom in on one leg">
        <p>
          Thirty neurons are still too many to understand in detail; Beer himself judged that "a dynamical analysis of these
          30 neuron networks would be far too complicated". So he zoomed in. He evolved five-neuron controllers for a single
          leg, changing only the stability rule, "so that a single-legged insect could move whenever its single foot was
          down". As he put it, "except for the lack of an interleg coordination problem to be solved, these experiments were
          in every way analogous". The single leg is the insect with the coordination problem taken away.
        </p>
        <WhenNear minHeight={360}><InsectZoomFigure><SingleLeg /></InsectZoomFigure></WhenNear>
        <p>
          The rest of this page is about that single leg: the model from the work in which Beer and Gallagher first evolved
          continuous-time recurrent neural networks (the circuits of the <a href="#/explore/ctrnn">CTRNN explorables</a>) to
          control a body. Its job is the job of each of the insect's legs: plant the foot, push, lift, swing forward, plant
          again, in the right order, over and over. Something has to keep that rhythm. Is it the brain, the body, or
          something between them? By the end, one leg will also have answered the opening question: how walking survives
          hills and growth.
        </p>
      </Section>

      <Section id="why" n={4} title="Why an artificial insect?">
        <p>
          In the late 1980s, artificial intelligence mostly meant chess, puzzles and language: high-level skills, with a body
          added as an afterthought. Beer's doctoral work took the opposite road, which he called <b>computational
          neuroethology</b> (a term David Cliff also used). The aim, in his words looking back, was to turn the field
          "away from studying narrow high-level human micro-competencies and toward the complete behavioral repertoire of
          simpler whole animals". His model was an artificial insect whose behavior, body and nervous system were drawn from
          the biology of several real animals, with all three modeled together.
        </p>
        <p>
          Then came a problem. To copy an animal's neural mechanisms you need to know them, and in 1990 there was far too
          little electrophysiological data on most behaviors. So Beer decided to "focus instead on the biological process by
          which such mechanisms came into being, namely, evolution". Instead of designing a circuit, he let an evolutionary
          algorithm search for one, judged only by how well the whole animal behaves. As he later put it, this "minimizes our a
          priori commitments to how a given behavior must be instantiated": evolution is free to find solutions a designer
          would never think of. By the end of 1990 he and Gallagher had evolved circuits for walking and for chemotaxis.
        </p>
        <p>
          The second half of the method is just as important: once a circuit works, analyze it with the tools of dynamical
          systems, as in the CTRNN explorables, until you understand how it works. Evolve, then explain. The models are
          deliberately simple, so that the explaining is possible.
        </p>
        <Aside title="Computational neuroethology, in one paragraph">
          <p>
            Neuroethology studies how nervous systems generate natural behavior in real animals. Chiel and Beer (1997)
            describe computational neuroethology as a methodology that "jointly models neural control and periphery of
            animals": the brain, the body that carries out its commands and senses the world, and the world itself. They
            distinguish three approaches: biologically realistic models, which make testable predictions but are hard to
            analyze; more abstract models motivated by theoretical questions, which "highlight key features of a problem" and
            are tractable to analysis; and physical models such as robots. This page, like most of Beer's work, uses the
            second kind.
          </p>
        </Aside>
      </Section>

      <Section id="manual" n={5} title="Be the nervous system">
        <p>
          Before handing the job to neurons, try it yourself. The body is a single leg hanging from a body that can slide
          along the ground. The rules are simple. With the foot down, moving the leg back pushes the body forward. With the
          foot up, the body stops, but the leg can swing. The leg can only swing so far, and if the foot trails too far behind,
          the body stalls.
        </p>
        <WhenNear minHeight={360}><ManualFigure onProgress={onProgress} /></WhenNear>
        <Goal done={best.d >= 60}>Walk <b>60</b> units. Best so far: {best.d.toFixed(0)}.</Goal>
        <p>
          To walk you have to cycle through four phases: foot down at the front, push the leg back (the <b>stance</b> phase),
          foot up near the back, swing the leg forward (the <b>swing</b> phase), and repeat. Get the order wrong and you go
          nowhere; lift too late and you stall; plant too early and each push is short. That timing is what a walking
          nervous system has to produce, again and again, without anyone pressing the buttons.
        </p>
      </Section>

      <Section id="evolve" n={6} title="Let evolution design it">
        <p>
          Now let evolution find a circuit. Each candidate is a CTRNN whose neurons drive the foot and the two swing
          directions; its genes are its weights, biases and time constants. Every generation, each walker is scored by how
          fast it walks. The faster walkers have more offspring, which inherit their genes with small random mutations. That
          is all: no one tells evolution what a step is.
        </p>
        <Predict question="Which walker will evolution find faster: one with a sensor that reports the leg's angle, or one without?"
          options={[{ label: 'without a sensor (less to wire up)' }, { label: 'with a sensor', correct: true }, { label: 'no difference' }]}>
          Try both buttons in the next figure. With the sensor, a single neuron is enough, and good walkers often appear in the very first
          generation. Without it, runs sit for a long time at a speed of 0.125: a walker that makes one long push and then
          gets stuck. Many runs eventually jump to real walking; some never do in the time allowed. The sensor lets the body
          tell the circuit when to switch, so the circuit doesn't have to keep time on its own.
        </Predict>
        <WhenNear minHeight={420}><EvolveFigure /></WhenNear>
        <p>
          The plateau and sudden jump are typical: Beer reports that evolving leg controllers "passed through similar
          evolutionary stages". A walker that can't step at all is just as unfit as one that can't move, so evolution first
          has to stumble on stepping before it can improve it.
        </p>
      </Section>

      <Section id="kinds" n={7} title="Three ways to walk">
        <p>
          Evolution found three kinds of solution, and one experiment tells them apart: cut the sensor. Beer (1995) named
          them. A <b>reflexive pattern generator</b> (RPG) needs its sensor: the body's feedback is part of its rhythm. A
          <b> central pattern generator</b> (CPG) has a rhythm of its own and needs no sensor at all, like Beer's single leg
          in step 3. A <b>mixed pattern generator</b> (MPG) has a rhythm of its own, and uses its sensor to tune it. The table
          in the next figure lists the five walkers on this page, smallest first.
        </p>
        <Predict question="Cut the sensor of the 1-neuron RPG. It will…"
          options={[{ label: 'keep walking, a little worse' }, { label: 'stop completely', correct: true }, { label: 'walk backward' }]}>
          With no input, its single neuron settles into one state and stays there: no rhythm at all. The 3-neuron RPG is not
          much better, shuffling along at a fifth of its speed. The CPGs don't notice, because they have no sensor; the MPG
          keeps walking, a little slower.
        </Predict>
        <WhenNear minHeight={420}><KindsFigure id={kind} setId={setKindTracked} cut={cut} setCut={setCutTracked} /></WhenNear>
        <Goal done={triedCut.has('reflex1') && triedCut.has('reflex3') && triedCut.has('mixed')}>Cut the sensor of each walker that has one.</Goal>
        <p>
          Read the table by size. One neuron with a steady input can only settle (part 1 of the{' '}
          <a href="#/explore/ctrnn">CTRNN explorables</a> showed why), so the smallest walker <i>must</i> be reflexive: the leg
          and its sensor supply the other half of the oscillator. The smallest CPG needs two neurons, the fewest that can
          oscillate on their own. From three neurons up, evolution can find either kind, and which it finds depends on what
          it was given.
        </p>
        <p>
          Beer (1995) found the same split when evolving walkers. If the sensors were available during evolution,
          <b> reflexive</b> controllers always evolved; cut their sensors and they lose their timing, and "some cannot even
          oscillate in isolation". If the sensors were absent, CPGs evolved; their drawback is that "its output is
          stereotyped", unable to use feedback to fine-tune. And if the sensors were sometimes available and sometimes not,
          <b> mixed</b> controllers evolved: they walk without their sensors but walk better with them. Beer notes that "such
          mixed organizations are the most typical among biological pattern generators".
        </p>
        <p>
          We evolved one too. <Act onClick={() => { setKind('mixed'); setCut(false); }}>Pick the 5-neuron MPG</Act>, then cut
          its sensor. It keeps walking, on its own rhythm, at about the speed of Beer's 5-neuron CPG; with the sensor it is a
          little faster (0.627 against 0.611). Its circuit, in <i>Inside the walker</i>, looks like the CPG's: five neurons,
          densely connected, with the sensor feeding four of them strongly. The small gain is not the interesting part. Change
          the body (step 9) and the sensor earns its keep.
        </p>
        <Aside title="How the MPG was evolved">
          <p>
            Getting it took some work. Scoring sensor-equipped walkers on their average speed with the sensor working and cut,
            most runs produced either an RPG (which stops when the sensor is cut) or a CPG that ignores its sensor.
            On this single leg on flat ground, Beer's CPG is already within 1.3% of the best possible gait, so feedback
            has almost nothing to add to the standard body. What made the difference was evaluating each walker on several
            bodies (muscles at 60%, 100% and 140% of normal) and from several starting states, as well as with and without its
            sensor: no single fixed rhythm suits them all, so using the sensor pays. Of about 90 runs, a handful gave MPGs;
            the one here came from three stages of evolution, each starting from the last. It is faster with its sensor than
            without from all 50 random starting states we tried, and at every muscle strength from 50% to 150% (at 110% the two are within 0.001).
            In Beer's six-legged insect, where the legs must also stay coordinated, feedback had more to do from the start.
          </p>
        </Aside>
      </Section>

      <Section id="loop" n={8} title="The rhythm lives in the loop">
        <p>
          How can one neuron walk? It has no rhythm of its own: alone, it simply settles. Beer's suggestion was to think of a
          reflexive controller "as an autonomous dynamical system whose flow is parameterized by the sensory input": at every
          moment the neuron heads for a resting state, but the leg keeps moving the input and with it the resting states.
        </p>
        <WhenNear minHeight={380}><LoopFigure /></WhenNear>
        <p>
          The <i>resting states</i> panel is the switch from <a href="#/explore/ctrnn">part 1 of the CTRNN explorable</a>: a
          self-exciting neuron with two resting states over a range of inputs, and hysteresis. Follow the dot. With the leg
          fully forward the input is high, beyond the upper end of the fold, so only the "on" state exists: the foot goes down
          and pushes. Pushing moves the body forward, the leg falls behind, and the input drops. The neuron stays on, because
          it remembers, until the input passes the lower end of the fold; then only "off" is left. The foot lifts, the leg
          swings forward, and the input climbs back until the neuron flips on again.
        </p>
        <p>
          Neither the neuron nor the leg oscillates on its own. The rhythm is a loop through both: the neuron moves the leg,
          and the leg moves the neuron's input across its hysteresis.
        </p>
        <Aside title="And how does a CPG keep time?">
          <p>
            A CPG's neurons form a circuit with a limit cycle of its own, like the two-neuron rhythm in the CTRNN explorable.
            Chiel, Beer and Gallagher (1999) analyzed evolved walking CPGs in terms of <b>dynamical modules</b>: groups of
            neurons that "simultaneously make their transitions from one quasistable state to another" while their inputs
            from the rest of the circuit stay nearly constant. Each phase of the step is a module holding still, and each phase
            change is a module switching. That decomposition let them predict how long each phase lasts from the parameters.
          </p>
        </Aside>
      </Section>

      <Section id="body" n={9} title="Change the body">
        <p>
          So far the body has stayed the same. Animals' bodies don't: muscles tire, legs grow, loads change. The next figure
          puts all five walkers in a body you can change in four ways: the strength of the muscles (both pushing and
          swinging), the strength of the swing alone, how far the leg can swing, and how long the leg is.
        </p>
        <Predict question="Make the legs twice as long but the muscles half as strong, as if the legs had grown and the muscles hadn't kept up. Which walkers cope?"
          options={[{ label: 'the CPGs, with their steady rhythm' }, { label: 'the RPGs', correct: true }, { label: 'all suffer about equally' }]}>
          Try the <i>Long legs, weak muscles</i> button. Both CPGs drop to just over half their normal speed (54% and 57%). Both
          RPGs barely notice (97% and 102%), and the MPG keeps 92%; cut its sensor and it falls to the CPGs' level (0.34).
          Each stance now takes much longer, because a weaker push has to carry the body along a longer stride. A CPG lifts
          its foot on its own fixed schedule, long before the stance is done. An RPG waits for its sensor to say the leg has
          arrived.
        </Predict>
        <WhenNear minHeight={520}><BodyFigure change={change} setChange={setChange} id={bodyKind} setId={setBodyKind} /></WhenNear>
        <Aside title="Is a longer leg just another muscle or range change?">
          <p>
            No. Muscle strength changes both halves of the step: how hard the leg pushes and how fast it swings back. The
            swing range changes how far the leg pushes and how far it has to swing back. Leg length changes only the stance.
            The leg sweeps the same angle, but a longer leg covers more ground doing it, so each push carries the body further
            and takes longer, while the swing, which is about angles, is untouched. Give every walker legs twice as long and
            normal muscles: the RPGs and the MPG use the whole longer stride and speed up by 44%, while the CPGs, lifting on
            their own schedule, gain 7% and 14%.
          </p>
        </Aside>
        <p>
          Now widen the leg's swing range to about ±37°. This time the 1-neuron RPG collapses (22% of its normal speed), while
          the CPGs barely notice. Its switching is tuned to where the leg reaches in its normal body; change the geometry and
          its thresholds are no longer crossed at the right moments. Feedback lets a controller adapt to the body it has,
          but it also ties the controller to that body. Neither design wins everywhere, which is one way to understand why
          real pattern generators mix the two.
        </p>
        <p>
          The MPG shows both sides. Make the muscles stronger, to 140%: the CPGs can't go faster than their fixed rhythms
          allow (0.63), but the MPG, listening to its sensor, reaches 0.73, faster than any other walker. Widen the swing range
          to ±37° instead, and its sensor now misleads it: it slows to 0.58, while with the sensor cut it would walk at 0.63.
          But it doesn't collapse as the 1-neuron RPG does, because underneath the feedback it still has a rhythm of its own.
          That is what Beer meant by a mixed organization: a central rhythm that feedback tunes, and that survives when the
          feedback goes wrong or goes away.
        </p>
      </Section>

      <Section id="where" n={10} title="Where is the walking?">
        <p>
          Back to the single leg's question: is the rhythm in the brain, the body, or between them? For the 1-neuron RPG
          the answer is unambiguous: the walking is not in the neuron
          and not in the leg, but in their interaction. Beer (1995) made this a general principle. Model the agent and its
          environment as two coupled dynamical systems; then "an agent's behavior properly resides only in the dynamics of the
          coupled system", and an agent contains "only a latent potential" for behavior, realized only when coupled with a
          suitable environment.
        </p>
        <CoupledDiagram />
        <p>
          Even a CPG fits this picture. Its rhythm is its own, but whether that rhythm walks depends entirely on the
          leg and the ground: the same circuit in a different body, as you just saw, walks differently or not at all. Chiel
          and Beer (1997) drew the lesson for neuroscience: instead of asking "What is the neural basis of adaptive behavior?",
          ask "What are the contributions of all components of the coupled system and their interactions to adaptive
          behavior?" They also cite the physiologist Keir Pearson's suggestion that there is "no such thing as a pure central
          pattern generator", since real pattern generators need sensory feedback to produce normal behavior. A CPG with its
          sensors removed, like ours, is an idealization worth studying because it is one.
        </p>
        <p>
          And back to the insect that kept walking over hills and while it grew. Beer (1995) asked what would happen if "the
          legs of the agent were to grow during its 'life'". A longer leg sweeps through its angle more slowly, so its sensor
          signal is stretched out in time, and a mixed controller, entrained by that signal, "will slow down its motor output
          pattern accordingly". That adaptation "does not come about through any structural change to the neural network
          itself, nor does it require a separate learning algorithm"; it "arises as a natural consequence of the dynamics of
          the mixed controller and its coupling with the body". He called it "a kind of functional plasticity". Our mixed
          walker shows it too: with its legs a quarter longer, it walks at 0.69 with its sensor and 0.66 without, while the
          CPG manages 0.65. Nothing in the circuit changed. The insect at the start works the same way. It was never evolved
          on hills or at other sizes, but its legs' timing comes from their sensors: when a hill slows a stance, or a longer
          leg sweeps through its angle more slowly, the steps follow. Cut its sensors and it stops. The robustness lives
          where the walking does, in the loop through brain, body and ground.
        </p>
      </Section>

      <Section id="sandbox" n={11} title="Your turn">
        <p>
          Here is everything on this page in one place. Run one leg or six, with any of the five leg circuits or the insect
          from the opening; change the muscles, the size and the ground; and cut the sensors or the connections between legs.
          With six legs, the five single-leg circuits run as six copies each. We kept each circuit exactly as it was evolved
          for one leg and evolved only the connections between the six copies.
        </p>
        <WhenNear minHeight={520}><SandboxFigure /></WhenNear>
        <ul>
          <li>
            Compare the insect evolved as a whole with six copies of any single leg. Why might six copies of a leg that walks
            well on its own make a slow insect? (Watch one leg on its own: every stance starts from a standstill.)
          </li>
          <li>Run six 5-neuron CPGs and cut the connections along each side, then across the body. Which matters more?</li>
          <li>Run six copies of an RPG or the MPG and cut the sensors. Does the MPG's rhythm survive in six legs as it does in one?</li>
          <li>On one leg, find the body in which the gap between a CPG and an RPG is largest.</li>
        </ul>
        <Aside title="What we found (try it before reading)">
          <p>
            Six copies of any single leg walk at 0.53 to 0.58, about half the speed of the insect evolved as a whole (1.16):
            evolving only the connections between legs never produced a fast tripod. That insect, in turn, stops if either
            kind of connection is cut, while the six-copy insects keep going. For six 5-neuron CPGs, cutting the connections
            along each side hurts most (0.57 to 0.37), more than cutting both kinds at once (0.52): with no connections at all
            the legs fall into step and still move, while half the connections leave them in a worse arrangement. Cutting the
            sensors stops six RPGs, as you'd expect, but six MPGs stop too (0.06), even though a single MPG walks nearly as
            well without its sensor. A rhythm that suffices for one leg is not a guarantee for six.
          </p>
        </Aside>
        <p>
          The full <a href={hashFor('walker', { ...WALKERS[kind].params(), run: defaultRun })}>walker lab</a> (it opens with
          the walker chosen in step 7, now the {WALKERS[kind].short}) has what this page leaves out: every parameter, phase
          portraits and equilibria of the circuit, information theory measures of what each neuron encodes about the leg, and
          evolution of your own walkers with any controller.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Walking needs a timed cycle of stance and swing; you can feel how hard the timing is by doing it by hand.</li>
            <li>Evolution can find walking circuits without being told what a step is, though not always and not quickly.</li>
            <li>Six legs must also take turns; the single leg is the same problem with the coordination taken away.</li>
            <li>Evolved walkers come in three kinds: CPGs have a rhythm of their own, RPGs need the body's feedback, and MPGs have a rhythm that feedback tunes.</li>
            <li>A CPG's fixed rhythm suffers when the body changes its timing; feedback adapts to the body it has, but also ties the controller to it.</li>
            <li>An RPG's rhythm exists only in the loop through neuron, leg and ground: Part 1's hysteresis, closed through the body.</li>
            <li>Behavior belongs to the coupled brain–body–environment system, which is the core of Beer's computational neuroethology.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: R. D. Beer & J. C. Gallagher (1992), Evolving dynamical neural networks for adaptive behavior,
          <i> Adaptive Behavior</i> 1(1): 91–122. R. D. Beer (1995), A dynamical systems perspective on agent-environment
          interaction, <i>Artificial Intelligence</i> 72: 173–215. H. J. Chiel & R. D. Beer (1997), The brain has a body,
          <i> Trends in Neurosciences</i> 20: 553–557. H. J. Chiel, R. D. Beer & J. C. Gallagher (1999), Evolution and analysis of
          model CPGs for walking I: Dynamical modules, <i>J. Computational Neuroscience</i> 7: 99–118. R. D. Beer (2021), Some
          historical context for minimal cognition, <i>Adaptive Behavior</i> 29(1): 89–92.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
