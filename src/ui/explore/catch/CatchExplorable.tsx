// "Catch or avoid": visually guided categorization (Beer 1996, 2003), the minimally cognitive behavior program,
// idealized "frictionless" models, and the debate over representation.

import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { DecideFigure, FreezeFigure, HookFigure, SeeFigure, SizeFigure, SwitchFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Seven rays, two shapes' },
  { id: 'mincog', title: 'Minimally cognitive behavior' },
  { id: 'frictionless', title: 'Frictionless brains' },
  { id: 'see', title: 'What the agent sees' },
  { id: 'decide', title: 'Watch it decide' },
  { id: 'freeze', title: 'Hold the object still' },
  { id: 'switch', title: 'Made, then fixed' },
  { id: 'represent', title: 'Is there a representation?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function CatchExplorable() {
  return (
    <Article title="Catch or avoid" kicker="Explorable explanation · Minimal cognition" sections={sections}>
      <Section id="hook" n={0} title="Seven rays, two shapes">
        <p className="xp-lede">
          An agent with a crude eye, seven rays that measure how far away things are, watches objects fall toward it. It
          has to catch the circles and get out of the way of the lines. Telling two shapes apart is categorization, a classic
          cognitive ability. How does a circuit of fourteen neurons do it, and is it doing anything we should call
          "cognitive"?
        </p>
        <HookFigure />
        <p>
          This kind of agent is at the heart of Randall Beer's research program on <b>minimally cognitive behavior</b>. The
          walker and the worm on this site were about sensing and moving. This one was designed to start an argument about
          the mind.
        </p>
      </Section>

      <Section id="mincog" n={1} title="Minimally cognitive behavior">
        <p>
          In the early 1990s, Beer and others (Rodney Brooks, Tim van Gelder) were arguing that intelligent behavior might
          not need the internal representations, the symbols standing for things in the world, that cognitive science took
          for granted. The philosophers Andy Clark and Josefa Toribio pushed back: the examples these researchers relied on,
          like insect walking, were "just not sufficiently 'representation-hungry'" to say anything about real cognition.
          Of course a leg needs no inner model; minds are a different matter.
        </p>
        <p>
          Beer's response, as he tells it, was to build examples that would be "much harder to brush aside": model agents
          capable of "the simplest behavior that raises cognitively interesting issues". That phrase is his 1996 definition
          of <b>minimally cognitive behavior</b>. The agent above descends from the first one: in his 1996 paper, Beer
          evolved a visually guided agent to catch objects, to discriminate between them, and to point at them. Others followed: perceiving
          whether a gap is passable, short-term memory, selective attention, learning, comparing two objects. Several have
          pages in this site's lab.
        </p>
        <p>
          He is explicit about what the term is not. It was "a methodological strategy for bringing cognitive science into
          direct confrontation with situated, embodied, and dynamical ideas in the simplest and most concrete way possible".
          It was never meant to define cognition, or to "propose specific criteria that demarcate the cognitive from the
          noncognitive". The question is not whether this agent has a mind; it is what a concrete, fully analyzable case can
          teach us about the explanations we reach for when we talk about minds.
        </p>
      </Section>

      <Section id="frictionless" n={2} title="Frictionless brains">
        <p>
          Why study an invented agent instead of a real animal? Beer's answer (2003) borrows from physics. Theoretical physics
          in the modern sense began with Galileo's idealizations, such as frictionless planes, which "simultaneously" reveal a
          deep principle (acceleration, not velocity, is proportional to force) and show how to add the complications back in.
          The study of brain, body and environment as one system needs the same: "Instead of frictionless planes, we need
          frictionless brains (and bodies and environments)."
        </p>
        <p>
          Studying all three components of a real animal at once is beyond current experiments, and even with the data we
          would lack the concepts to understand it. An idealized model agent can be evolved, perturbed and analyzed
          completely. Its purpose "is not empirical prediction, but conceptual clarification". Such models serve, in Beer's
          phrase extending Daniel Dennett's, not only as "intuition pumps" but as "theory pumps and mathematics pumps and even
          experiment pumps".
        </p>
        <Aside title="The costs, by Beer's own account">
          <p>
            Idealized models will rarely make quantitative predictions that experiments can test. Many subjective choices go
            into building one (the task, the body, the evolutionary algorithm), and each introduces biases. Beer treats that
            as an opportunity: "Each set of decisions constitutes hypotheses to be explored." And the details of any one
            analysis may not carry over directly to other systems. Idealized models and empirically driven work, he argues,
            are complementary: "neither should proceed in isolation from the other". The worm on <a href="#/explore/chemotaxis">the
            scent page</a> is the empirically driven side of the same program.
          </p>
        </Aside>
      </Section>

      <Section id="see" n={3} title="What the agent sees">
        <p>
          The agent's eye is seven rays fanned over 30°. Each ray reports how close the nearest object is along it, and
          nothing else: no color, no texture, no outline. Each ray drives one sensory neuron; five interneurons and two motor
          neurons complete the circuit, and the agent's sideways speed is the difference between the two motor neurons.
        </p>
        <Predict question="Early in its fall, when the object first comes into view, how different do a circle and a line look to the agent?"
          options={[{ label: 'completely different' }, { label: 'almost the same', correct: true }]}>
          Drag the object around the next figure. A circle and a line of the same width touch the same rays and differ only
          slightly in distance, because a circle's curved underside is a little closer than a flat line at the same height. At
          the start of a trial the object is not visible at all: it begins above the rays' reach. Beer noted the same about
          his agent: it "would be quite a challenge" to tell the shapes apart from static snapshots early in a trial.
        </Predict>
        <WhenNear minHeight={360}><SeeFigure /></WhenNear>
      </Section>

      <Section id="decide" n={4} title="Watch it decide">
        <p>
          So the agent can't simply look and know. Watch what it does instead. Choose a shape and a starting position, and
          follow the object's position relative to the agent as it falls.
        </p>
        <WhenNear minHeight={380}><DecideFigure /></WhenNear>
        <p>
          With a circle that starts off to the side, this agent moves to center it, overshoots, swings back, and settles
          under it: it <b>scans</b> back and forth while the circle falls. With a line it slides smoothly out of the way.
          Beer's agent did something similar with circles and diamonds: it first centered ("foveated") the object, then
          scanned it, and the circle and diamond paths began to differ only at the second reversal of the scan. Given the
          coarseness of seven rays, he suggested, scanning "accentuates the small differences" between shapes. Perception
          here is not a snapshot followed by a decision; it is an activity.
        </p>
      </Section>

      <Section id="freeze" n={5} title="Hold the object still">
        <p>
          To see where the scanning comes from, take the falling out of the picture. Hold the object still somewhere in the
          agent's view and watch what the agent does about it.
        </p>
        <Predict question="Hold a circle still, a little to one side and fairly close. The agent will…"
          options={[{ label: 'move under it and stop' }, { label: 'keep swinging back and forth under it', correct: true }, { label: 'move away' }]}>
          It never settles: it swings past the object, comes back, and swings past again, as long as you hold it there. Hold
          it too high and the agent overshoots so far that it loses sight of it altogether.
        </Predict>
        <WhenNear minHeight={420}><FreezeFigure /></WhenNear>
        <p>
          The <i>steady-state velocity field</i> panel explains it, using the analysis Beer introduced. With the object held
          still, the circuit receives constant input, so it heads for an equilibrium; the color shows which way the agent would
          then move. For this agent, nearly everywhere in view the answer is "toward the object", for circles and lines alike.
          But the neurons take time to respond, so by the time the agent arrives under the object it is still moving, and it
          overshoots. Beer called this lag "neuronal inertia". Scanning is the interplay between a pull toward the object and
          the inertia that carries the agent past it.
        </p>
        <p>
          The inertia is not a flaw. Make the interneurons respond twice as fast (halve their time constants) and this agent's
          performance falls from 0.87 to 0.54; Beer found the same sharp drop in his agent. And because the steady
          state is the same for both shapes, the difference between catching and avoiding can only arise during the fall, in
          how the scans unfold. In Beer's words, the discrimination "takes place on an extended transient of the coupled
          system".
        </p>
      </Section>

      <Section id="switch" n={6} title="Made, then fixed">
        <p>
          If the decision unfolds over time, when is it made? Beer tested this by switching the object's identity partway
          through its fall: a circle that turns into a diamond, or the reverse. Try it here with circles and lines.
        </p>
        <Predict question="Start a circle falling, and switch it to a line halfway down. The agent will…"
          options={[{ label: 'avoid it, because it is now a line' }, { label: 'catch it anyway', correct: true }, { label: 'freeze' }]}>
          By halfway down, this agent has committed: it catches the object even though it has become a line. Switch earlier,
          and it avoids the line. The map shows where the commitment happens for every starting position.
        </Predict>
        <WhenNear minHeight={380}><SwitchFigure /></WhenNear>
        <p>
          In this agent the decision stays open for roughly the first half of the fall and then sets, at a time that depends on
          where the object started. (The band through the middle of the map is a different story: circles that start almost directly overhead are
          avoided whatever happens. With nothing to break the left-right symmetry of body, circuit and object, objects near
          the midline are hard for this agent, as they were for Beer's.) Beer's agent was less tidy: its sensitivity to a switch came and went several times
          during a trial, so that, taken at face value, the "decision" was "repeatedly made and unmade". Either way, there is
          no single moment at which the agent recognizes the object; commitment is a property of the whole unfolding
          interaction.
        </p>
      </Section>

      <Section id="represent" n={7} title="Is there a representation?">
        <p>
          First, a classic test of categorical perception: vary the stimulus smoothly and see whether the response changes
          smoothly or switches.
        </p>
        <WhenNear minHeight={260}><SizeFigure /></WhenNear>
        <p>
          Circles narrower than about 25 are always avoided; circles wider than about 32 are nearly always caught: a sharp
          category boundary in a continuous dimension. Lines are mostly avoided, even as wide as the circles it catches, so in
          this agent width alone is not the cue. (In Beer's agent, width was the primary feature, and he found labeling and discrimination behavior
          characteristic of categorical perception.)
        </p>
        <p>
          So does the agent contain a representation of "circle", or a "decision" neuron? A traditional cognitive explanation
          would expect to find inner states that stand for the categories and features involved. Beer analyzed his agent's
          interneurons and reported "no evidence for circle detectors or corner detectors", no combination of activity that
          plays the role of representing width, and no "straightforward neural correlate of the agent's 'decision'". The
          interneurons are active at many times in both kinds of trial; whatever meaning their activity has "lies in the way
          it shapes the agent's ongoing behavior". As he put it: "wise dynamics to be sure, even dynamics for a purpose. But
          re-presentation?"
        </p>
        <p>
          His conclusion is that "the evolved CTRNN does not 'know' the difference between circles and diamonds": the
          distinction exists only in the circuit embodied in its body and situated in its world, as their interaction unfolds.
          "Like juggling, a successful categorization is dynamically assembled and maintained." He grants the critics a point:
          because the object stays in view, this task may not be "representation-hungry" enough to settle the question, which
          is exactly why the program went on to memory and attention tasks. But his challenge stands: if the mechanisms of
          cognitive behavior "look nothing like re-presentations, and they act nothing like re-presentations, then they are not
          representations".
        </p>
        <Aside title="A careful note about this agent">
          <p>
            The quotations in this section describe Beer's analysis of his own evolved agent (circles and diamonds). The agent
            on this page was evolved by this site's port of his genetic algorithm, with lines in place of diamonds, and its
            interneurons have not been analyzed the same way. Its behavior agrees with his on scanning, neuronal inertia and a
            temporally extended decision, and differs in details such as when it commits and which features it uses.
          </p>
        </Aside>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>
          The lab page holds the full agent: every trial, the neurons' traces, the phase portrait, information analyses of
          what each neuron "knows" about the object over time, and evolution. <a href="#/visual">Open the visual categorizer
          in the lab →</a> Its relatives are there too: <a href="#/orientation">orientation</a>, <a href="#/memory">delayed
          response</a>, <a href="#/attention">selective attention</a>, <a href="#/guided">size and affordances</a>, and
          <a href="#/relcat"> relational categorization</a>.
        </p>
        <ul>
          <li>In the lab's Information card, when does information about the object's shape appear in the interneurons?</li>
          <li>Evolve a new categorizer in the lab. Does it scan? Does it commit at the same point in the fall?</li>
          <li>Find a starting position where this agent fails. What happens in its scan?</li>
        </ul>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Minimally cognitive behavior: the simplest behavior that raises cognitively interesting issues, a methodological strategy rather than a definition of cognition.</li>
            <li>Idealized model agents are to the study of brain, body and environment what frictionless planes were to physics: tools for conceptual clarification.</li>
            <li>The agent categorizes by acting: it scans, and the difference between shapes builds up over the fall.</li>
            <li>Scanning comes from a pull toward the object combined with neuronal inertia; the decision lives in the transient, not the steady state.</li>
            <li>Beer's analysis found no representation-like units, raising the question of what "representation" should mean in cognitive science.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: R. D. Beer (1996), Toward the evolution of dynamical neural networks for minimally cognitive behavior,
          in <i>From Animals to Animats 4</i>, pp. 421–429. R. D. Beer (2003), The dynamics of active categorical perception in
          an evolved model agent, <i>Adaptive Behavior</i> 11(4): 209–243. R. D. Beer (2021), Some historical context for minimal
          cognition, <i>Adaptive Behavior</i> 29(1): 89–92. A. Clark & J. Toribio (1994), Doing without representing?,
          <i> Synthese</i> 101: 401–431. R. D. Beer & P. L. Williams (2015), Information processing and dynamics in minimally
          cognitive agents, <i>Cognitive Science</i> 39: 1–38.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
