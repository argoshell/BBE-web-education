// "Active categorical perception": visually guided categorization (Beer 1996, 2003), the minimally cognitive behavior program,
// idealized "frictionless" models, and the debate over representation. Sections 6, 7 and 10 take this site's agent apart: its
// two fields nearly coincide, and a trial is decided by a two-way switch (the site's own analysis, tests/categorizer.test.ts).

import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { CommitFigure, DecideFigure, FieldsFigure, FreezeFigure, HookFigure, SeeFigure, SizeFigure, SwitchFigure, TweakFigure } from './figures';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Seven rays, two shapes' },
  { id: 'mincog', title: 'Minimally cognitive behavior' },
  { id: 'frictionless', title: 'Frictionless brains' },
  { id: 'see', title: 'What the agent sees' },
  { id: 'decide', title: 'Watch it decide' },
  { id: 'freeze', title: 'Hold the object still' },
  { id: 'fields', title: 'One field, two outcomes' },
  { id: 'push', title: 'A switch that needs a push' },
  { id: 'switch', title: 'Made, then fixed' },
  { id: 'represent', title: 'Is there a representation?' },
  { id: 'apart', title: 'Take it apart' },
  { id: 'sandbox', title: 'Your turn' },
];

export function CatchExplorable() {
  return (
    <Article id="visual" sections={sections}>
      <Section id="hook" n={0} title="Seven rays, two shapes">
        <p className="xp-lede">
          An agent with a crude eye, seven rays that measure how far away things are, watches objects fall toward it. It
          has to catch the circles and get out of the way of the lines. Telling two shapes apart is categorization, a classic
          cognitive ability. How does a circuit of five interneurons and two motor neurons do it, and is it doing anything we should call
          “cognitive”?
        </p>
        <HookFigure />
        <p>
          This kind of agent is at the heart of Randall Beer’s research program on <b>minimally cognitive behavior</b>. The
          walkers of <a href="#/explore/walker">Evolved locomotion</a> and the worm of
          <a href="#/explore/chemotaxis">Klinotaxis</a> were about sensing and moving. This one was designed to start an argument about
          the mind.
        </p>
      </Section>

      <Section id="mincog" n={1} title="Minimally cognitive behavior">
        <p>
          In the early 1990s, Beer and others (Rodney Brooks, Tim van Gelder) were arguing that intelligent behavior might
          not need the internal representations, the symbols standing for things in the world, that cognitive science took
          for granted. The philosophers Andy Clark and Josefa Toribio pushed back: the examples these researchers relied on,
          like insect walking, were “just not sufficiently ‘representation-hungry’” to say anything about real cognition.
          Of course a leg needs no inner model; minds are a different matter.
        </p>
        <p>
          Beer’s own position was more open than that dispute makes it sound. He has called himself a skeptic about
          representation, and not, as some took him to be, an opponent of it (Beer 2014). Any physical system has internal
          states, and they can covary with things outside it in complicated ways, so having such states can’t be enough to
          make them representations. Something more is needed, and there is little agreement about what.
        </p>
        <p>
          Beer’s response, as he tells it, was to build examples that would be “much harder to brush aside”: model agents
          capable of “the simplest behavior that raises cognitively interesting issues”. That phrase is his 1996 definition
          of <b>minimally cognitive behavior</b>. The agent above descends from the first one: in his 1996 paper, Beer
          evolved a visually guided agent to catch objects, to discriminate between them, and to point at them. Others followed: perceiving
          whether a gap is passable (<a href="#/explore/guided">Perceiving affordances</a>), short-term memory and
          selective attention (<a href="#/explore/minimal">Minimally cognitive behavior</a>), learning
          (<a href="#/explore/learning">Learning without synaptic plasticity</a>) and comparing two objects
          (<a href="#/explore/relcat">Relational categorization</a>).
        </p>
        <p>
          He is explicit about what the term is not. It was “a methodological strategy for bringing cognitive science into
          direct confrontation with situated, embodied, and dynamical ideas in the simplest and most concrete way possible”.
          It was never meant to define cognition, or to “propose specific criteria that demarcate the cognitive from the
          noncognitive”. The question is not whether this agent has a mind; it is what a concrete, fully analyzable case can
          teach us about the explanations we reach for when we talk about minds.
        </p>
      </Section>

      <Section id="frictionless" n={2} title="Frictionless brains">
        <p>
          Why study an invented agent instead of a real animal? Beer’s answer (2003) borrows from physics. Theoretical physics
          in the modern sense began with Galileo’s idealizations, such as frictionless planes, which “simultaneously” reveal a
          deep principle (acceleration, not velocity, is proportional to force) and show how to add the complications back in.
          The study of brain, body and environment as one system needs the same: “Instead of frictionless planes, we need
          frictionless brains (and bodies and environments).”
        </p>
        <p>
          Studying all three components of a real animal at once is beyond current experiments, and even with the data we
          would lack the concepts to understand it. An idealized model agent can be evolved, perturbed and analyzed
          completely. Its purpose “is not empirical prediction, but conceptual clarification”. Such models serve, in Beer’s
          phrase extending Daniel Dennett’s, not only as “intuition pumps” but as “theory pumps and mathematics pumps and even
          experiment pumps”.
        </p>
        <Aside title="The costs, by Beer’s own account">
          <p>
            Idealized models will rarely make quantitative predictions that experiments can test. Many subjective choices go
            into building one (the task, the body, the evolutionary algorithm), and each introduces biases. Beer treats that
            as an opportunity: “Each set of decisions constitutes hypotheses to be explored.” And the details of any one
            analysis may not carry over directly to other systems. Idealized models and empirically driven work, he argues,
            are complementary: “neither should proceed in isolation from the other”. The worm on the
            <a href="#/explore/chemotaxis">Klinotaxis</a> page is the empirically driven side of the same program.
          </p>
        </Aside>
      </Section>

      <Section id="see" n={3} title="What the agent sees">
        <p>
          The agent’s eye is seven rays fanned over 30°. Each ray reports how close the nearest object is along it, and
          nothing else: no color, no texture, no outline. Each ray drives one sensory neuron; five interneurons and two motor
          neurons complete the circuit, and the agent’s sideways speed is the difference between the two motor neurons.
        </p>
        <Predict question="Early in its fall, when the object first comes into view, how different do a circle and a line look to the agent?"
          options={[{ label: 'completely different' }, { label: 'almost the same', correct: true }]}>
          Drag the object around the next figure. A circle and a line of the same width touch the same rays and differ only
          slightly in distance, because a circle’s curved underside is a little closer than a flat line at the same height. At
          the start of a trial the object is not visible at all: it begins above the rays’ reach. Beer noted the same about
          his agent: it “would be quite a challenge” to tell the shapes apart from static snapshots early in a trial.
        </Predict>
        <WhenNear minHeight={360}><SeeFigure /></WhenNear>
      </Section>

      <Section id="decide" n={4} title="Watch it decide">
        <p>
          So the agent can’t simply look and know. Watch what it does instead. Choose a shape and a starting position, and
          follow the object’s position relative to the agent as it falls.
        </p>
        <WhenNear minHeight={380}><DecideFigure /></WhenNear>
        <p>
          With a circle that starts off to the side, this agent moves to center it, overshoots, swings back, and settles
          under it: it <b>scans</b> back and forth while the circle falls. With a line it slides smoothly out of the way.
          Beer’s agent did something similar with circles and diamonds: it first centered (“foveated”) the object, then
          scanned it, and the circle and diamond paths began to differ only at the second reversal of the scan. Given the
          coarseness of seven rays, he suggested, scanning “accentuates the small differences” between shapes. Perception
          here is not a snapshot followed by a decision; it is an activity.
        </p>
      </Section>

      <Section id="freeze" n={5} title="Hold the object still">
        <p>
          To see where the scanning comes from, take the falling out of the picture. Hold the object still somewhere in the
          agent’s view and watch what the agent does about it.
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
          then move. For this agent, nearly everywhere in view the answer is “toward the object”, for circles and lines alike.
          But the neurons take time to respond, so by the time the agent arrives under the object it is still moving, and it
          overshoots. Beer called this lag “neuronal inertia”. Scanning is the interplay between a pull toward the object and
          the inertia that carries the agent past it.
        </p>
        <p>
          The inertia is not a flaw. Make the interneurons respond twice as fast (halve their time constants) and this agent’s
          performance falls from 0.87 to 0.54; Beer found the same sharp drop in his agent.
        </p>
      </Section>

      <Section id="fields" n={6} title="One field, two outcomes">
        <p>
          Beer explained his agent’s choices with this field. For a diamond, the regions that push the agent away were larger
          than for a circle and reached higher, and they pushed the agent off before it could come to rest under the object.
          If this site’s agent works the same way, its field for lines should show it.
        </p>
        <Predict question="How different are this agent’s fields for a circle and for a line?"
          options={[{ label: 'very: the line’s has large regions of “away”' }, { label: 'hardly at all', correct: true }]}>
          Hardly at all. A circle and a line in the same place almost always pull this agent the same way, and that way is
          toward the object. Whatever tells the shapes apart here, it is not where the agent is pulled.
        </Predict>
        <WhenNear minHeight={420}><FieldsFigure /></WhenNear>
        <p>
          Follow a circle that starts well to one side. The agent closes in, passes under the circle and carries on, now
          moving away over ground that says “toward”: that mismatch between a curve and the ground under it is the inertia.
          Then it turns back, and from there it swings in smaller and smaller scans until the circle lands on it. A line
          from the same place starts the same way. The agent closes in, passes under it and carries on, and never turns
          back, though the ground says “toward” for as long as the line is in view. The two kinds of path part at the
          first turn. (Every trial begins with the agent setting off to the right. A circle on its other side turns it
          around almost at once; a line there never does.)
        </p>
        <p>
          So the field alone can’t be the explanation, and the question becomes sharper: what makes this agent turn back for
          a circle and not for a line? In Beer’s words, the discrimination “takes place on an extended transient of the
          coupled system”. The next section follows that transient.
        </p>
      </Section>

      <Section id="push" n={7} title="A switch that needs a push">
        <p>
          Take the object away altogether and the answer begins to show. With nothing in view, this circuit has two resting
          states, and in neither is the agent still: in one it drifts steadily to one side, in the other to the other side.
          The circuit works as a two-way switch, like the neuron with two resting states on the{' '}
          <a href="#/explore/ctrnn">Continuous-time recurrent neural networks</a> page, and the switch holds which way the
          agent is going.
        </p>
        <p>
          An object in view pulls the agent toward itself. Once the agent has passed under the object and is moving away,
          that pull is a push on the switch, toward its other side. A push takes time to work (the neuron given a push on
          the <a href="#/explore/limits">What the method can’t do yet</a> page is the simplest case). If the object stays
          in view long enough, the switch tips, and the agent will now come back even if the object disappears. If the
          object passes out of view first, the switch falls back and the agent drifts away for good. (At the start of
          every trial the switch already leans to the right, because the circuit always starts from the same state.)
        </p>
        <Predict question="A circle starts 26 to one side. The agent passes under it and overshoots until the circle is out of view. How long before that did the switch tip?"
          options={[{ label: 'long before: 10 time units or more' }, { label: 'only just: less than 1 time unit', correct: true }, { label: 'it never tipped' }]}>
          Only just: less than one time unit, in a fall that lasts 87. A line from the same place comes into view a little
          later and reads as a little farther away. Its push falls just short, and the agent leaves.
        </Predict>
        <WhenNear minHeight={460}><CommitFigure /></WhenNear>
        <p>
          The bar along the bottom of the plot is the switch. At each moment it takes the circuit’s state and runs it on
          with nothing in view, to see which way the agent would drift. One reading of that bar decides the trial. In every
          one of 202 trials checked (both shapes, from 101 starting positions each), the object is caught if the agent is set
          to drift back toward it at the moment it first passes out of view, and avoided if it is not. The few circles that
          never leave view are caught too.
        </p>
        <p>
          Where, then, is the difference between the shapes? In two small things, both in the circle’s favor. A circle’s
          curved underside is nearer than a flat line at the same height, so the rays read a little more strongly. And a
          circle comes into view sooner: at a height of 247 on average, against 233 for a line. The evolved circuit is
          balanced so that a circle’s push is just enough and a line’s is just not. Nothing in it has to stand for “circle”.
          You can test this account yourself in the section “Take it apart”.
        </p>
      </Section>

      <Section id="switch" n={8} title="Made, then fixed">
        <p>
          If the decision unfolds over time, when is it made? Beer tested this by switching the object’s identity partway
          through its fall: a circle that turns into a diamond, or the reverse. Try it here with circles and lines.
        </p>
        <Predict question="Start a circle falling, and switch it to a line halfway down. The agent will…"
          options={[{ label: 'avoid it, because it is now a line' }, { label: 'catch it anyway', correct: true }, { label: 'freeze' }]}>
          By halfway down, this agent has committed: it catches the object even though it has become a line. Switch earlier,
          and it avoids the line. The map shows where the commitment happens for every starting position.
        </Predict>
        <WhenNear minHeight={380}><SwitchFigure /></WhenNear>
        <p>
          The switch accounts for the timing. Its first chance to tip comes when the agent first overshoots, a little past
          halfway down, and what the object is before then matters only through how far it has pushed.
        </p>
        <p>
          In this agent the decision stays open for roughly the first half of the fall and then sets, at a time that depends on
          where the object started. (The band through the middle of the map is a different story: circles that start almost directly overhead are
          avoided whatever happens. With nothing to break the left-right symmetry of body, circuit and object, objects near
          the midline are hard for this agent, as they were for Beer’s.) Beer’s agent was less tidy: its sensitivity to a switch came and went several times
          during a trial, so that, taken at face value, the “decision” was “repeatedly made and unmade”. Either way, there is
          no single moment at which the agent recognizes the object; commitment is a property of the whole unfolding
          interaction.
        </p>
      </Section>

      <Section id="represent" n={9} title="Is there a representation?">
        <p>
          First, a classic test of categorical perception: vary the stimulus smoothly and see whether the response changes
          smoothly or switches.
        </p>
        <WhenNear minHeight={260}><SizeFigure /></WhenNear>
        <p>
          Circles narrower than about 25 are always avoided; circles wider than about 32 are nearly always caught: a sharp
          category boundary in a continuous dimension. Lines are mostly avoided, even as wide as the circles it catches, so in
          this agent width alone is not the cue. (In Beer’s agent, width was the primary feature, and he found labeling and discrimination behavior
          characteristic of categorical perception.)
        </p>
        <p>
          So does the agent contain a representation of “circle”, or a “decision” neuron? A traditional cognitive explanation
          would expect to find inner states that stand for the categories and features involved. Beer analyzed his agent’s
          interneurons and reported “no evidence for circle detectors or corner detectors”, no combination of activity that
          plays the role of representing width, and no “straightforward neural correlate of the agent’s ‘decision’”. The
          interneurons are active at many times in both kinds of trial; whatever meaning their activity has “lies in the way
          it shapes the agent’s ongoing behavior”. As he put it: “wise dynamics to be sure, even dynamics for a purpose. But
          re-presentation?”
        </p>
        <p>
          His conclusion is that “the evolved CTRNN does not ‘know’ the difference between circles and diamonds”: the
          distinction exists only in the circuit embodied in its body and situated in its world, as their interaction unfolds.
          “Like juggling, a successful categorization is dynamically assembled and maintained.” He grants the critics a point:
          because the object stays in view, this task may not be “representation-hungry” enough to settle the question, which
          is exactly why the program went on to memory and attention tasks. But his challenge stands: if the mechanisms of
          cognitive behavior “look nothing like re-presentations, and they act nothing like re-presentations, then they are not
          representations”.
        </p>
        <p>
          That is an “if”, answered here for one agent. For Beer, whether an internal state represents anything is an
          empirical question, to be asked of each agent once someone has said exactly what they mean by the word. A dynamical
          analysis might show what representations are and how they come about, or it might find states whose work isn’t
          usefully described that way (Beer 2014).
        </p>
        <Aside title="A careful note about this agent">
          <p>
            The quotations in this section describe Beer’s analysis of his own evolved agent (circles and diamonds). The agent
            on this page was evolved by this site’s port of his genetic algorithm, with lines in place of diamonds, and its
            interneurons have not been analyzed the same way. The account of it as a two-way switch is this site’s own
            analysis, not Beer’s. Its behavior agrees with his on scanning, neuronal inertia and a
            temporally extended decision, and differs in details such as when it commits and which features it uses.
          </p>
        </Aside>
      </Section>

      <Section id="apart" n={10} title="Take it apart">
        <p>
          The account above came from three moves, and they work on any agent of this kind. Hold the input still and find
          where the circuit settles. Follow the real path over what you found. Then change something, after first saying what
          the account predicts. Sections 5 and 6 made the first two. Here are the rest for you to make.
        </p>
        <h3>Find the switch</h3>
        <p>
          If the circuit is a two-way switch, then hiding the object should leave the agent drifting one way or the other
          for good, and which way should depend only on when you hide it.
        </p>
        <WhenNear minHeight={460}><CommitFigure hide /></WhenNear>
        <h3>Change the push</h3>
        <p>
          If a line fails only because its push is a little too weak, then nothing about being a line should protect it.
        </p>
        <Predict question="Make every ray read one tenth more strongly. What happens to the lines?"
          options={[{ label: 'nothing: they are still lines' }, { label: 'some of them are caught', correct: true }, { label: 'all of them are caught' }]}>
          Some of them are caught: about a third, all of them starting on the side the agent first drifts toward. The
          circuit has no way of knowing that they are lines.
        </Predict>
        <WhenNear minHeight={260}><TweakFigure /></WhenNear>
        <p>
          The interneurons’ speed matters as much as the rays’ strength, and in both directions: faster or slower, the agent
          loses most of its circles and starts to catch lines. A push that arrives sooner or later than the circuit was
          evolved for tips the switch at the wrong times. The rule from “A switch that needs a push”{' '}
          survives all of these changes: caught, if set to drift back when the object first passes out of view.
        </p>
        <h3>What this leaves unexplained</h3>
        <ul>
          <li>Which neurons make up the switch, and how the rays push it. The interneurons have not been opened.</li>
          <li>Why the circles that start almost overhead are missed. The rule holds for them, but why their push falls short has not been worked out.</li>
          <li>Why the scans shrink onto a circle after the first turn, when each pass could tip the switch too late.</li>
          <li>How this agent’s solution relates to Beer’s. His agent’s fields differ between shapes and this one’s do not, so two circuits evolved for much the same task may work in different ways.</li>
        </ul>
      </Section>

      <Section id="sandbox" n={11} title="Your turn">
        <p>
          The lab page holds the full agent: every trial, the neurons’ traces, the phase portrait, information analyses of
          what each neuron “knows” about the object over time, and evolution. <a href="#/visual">Open the visual categorizer
          in the lab →</a> The labs hold its relatives too: <a href="#/orientation">orientation</a>, <a href="#/memory">delayed
          response</a>, <a href="#/attention">selective attention</a>, <a href="#/guided">size and affordances</a>, and
          <a href="#/relcat"> relational categorization</a>.
        </p>
        <ul>
          <li>In the lab’s Information card, when does information about the object’s shape appear in the interneurons?</li>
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
            <li>In this agent the pull is nearly the same for both shapes. What differs is whether it tips a two-way switch before the object passes out of view, which a circle manages by a small margin and a line just misses.</li>
            <li>An explanation is tested by changing something it says should matter: make the rays read a little more strongly and lines are caught.</li>
            <li>Beer’s analysis found no representation-like units, raising the question of what “representation” should mean in cognitive science. He treats it as a question to settle agent by agent, for a stated definition.</li>
          </ul>
        </div>
        <Sources ids={['beer1996', 'beer2003']} more={['beer2014b', 'beer2021', 'clarkToribio1994', 'beerWilliams2015']} />
      </Section>
    </Article>
  );
}
