// "Size and affordances": perceiving what the world affords in body-scaled terms (Gibson 1979; Warren & Wang; Slocum,
// Downey & Beer 2000), with Izquierdo, Beer & Setzler's visually guided agent.

import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { BodyFigure, BothFigure, BoundaryFigure, DecideFigure, EyeFigure, HoldFigure, HookFigure, SandboxFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Will I fit?' },
  { id: 'afford', title: 'What the world affords' },
  { id: 'eye', title: 'What the agent sees' },
  { id: 'line', title: 'A line at its own width' },
  { id: 'decide', title: 'Watch it decide' },
  { id: 'both', title: 'One circuit, opposite answers' },
  { id: 'move', title: 'Seeing by moving' },
  { id: 'body', title: 'Whose body?' },
  { id: 'meaning', title: 'Where is the affordance?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function GuidedExplorable() {
  return (
    <Article title="Size and affordances" kicker="Explorable explanation · Perceiving what the world affords" sections={sections}>
      <Section id="hook" n={0} title="Will I fit?">
        <p className="xp-lede">
          Walking through a crowd, you turn your shoulders to slip through a narrow gap without thinking about it. You
          didn't measure the gap in centimeters; you saw that it was too narrow <i>for you</i>. A gap that a child walks
          through is a wall to an adult. What would it take for a simple agent to see the world that way?
        </p>
        <HookFigure />
        <p>
          This agent was never told how wide it is. It was evolved to pass through gaps it fits and avoid the rest, and
          evolution found the boundary well enough that it gets almost every trial right. This page asks what that boundary is made of.
        </p>
      </Section>

      <Section id="afford" n={1} title="What the world affords">
        <p>
          The psychologist James Gibson called what the environment offers an animal its <b>affordances</b>: "what it offers
          the animal, what it provides or furnishes, either for good or ill" (Gibson 1979). A gap affords passing through, a
          step affords climbing, a branch affords perching, but only relative to a particular body. Gibson insisted that an
          affordance is "equally a fact of the environment and a fact of behavior": it belongs to neither the world nor the
          animal alone, but to the two together.
        </p>
        <p>
          That makes affordances a natural target for Randall Beer's program of <b>minimally cognitive behavior</b> (see{' '}
          <a href="#/explore/visual">Catch or avoid</a>): the simplest behavior that raises a cognitively interesting
          question. Andrew Slocum, Douglas Downey and Beer (2000) put it this way: an embodied agent "must be able to perceive
          the actions that this environment affords in somatic terms", and to know whether an aperture is passable "it must
          judge the aperture's width relative to its own body", following experiments in which Warren and Whang (1987) studied
          how people walk through apertures. Slocum and colleagues evolved agents that passed through openings "wide
          enough to accommodate their bodies while avoiding openings that were too narrow".
        </p>
        <p>
          The agents on this page come from a later version of the same experiments by Eduardo Izquierdo, with Beer and
          Matthew Setzler, which pairs the gap task with a second one: catch falling circles smaller than yourself, and avoid
          bigger ones.
        </p>
      </Section>

      <Section id="eye" n={2} title="What the agent sees">
        <p>
          The agent is a cousin of the one in Catch or avoid, with a better eye: fifteen rays fanned over 30°, each reporting
          how near the nearest surface is along it. The rays feed seven interneurons, which drive two motor neurons that push
          the agent left and right. The circuit is left-right symmetric, like the agent and the task.
        </p>
        <Predict question="A gap of 28 (too narrow) and a gap of 32 (wide enough) fall from the top. How different do they look to the agent?"
          options={[{ label: 'clearly different on most rays' }, { label: 'nearly the same: only a few rays differ', correct: true }]}>
          From the top of the fall they look exactly alike: the gap's edges are outside the rays. Lower down, only one to four
          of the fifteen rays differ (the wall's inner edges move out by a ray or so), and which ones depends on where the
          gap is. The difference that matters, whether the
          agent fits, is nowhere in a single snapshot.
        </Predict>
        <WhenNear minHeight={380}><EyeFigure /></WhenNear>
      </Section>

      <Section id="line" n={3} title="A line at its own width">
        <p>
          Yet the agents draw the line exactly where it matters. Run each agent from ten starting positions with circles or
          gaps of every size from 20 to 40, and record whether it approaches (catches the circle, or ends up centered under
          the gap) or keeps away.
        </p>
        <WhenNear minHeight={320}><BoundaryFigure /></WhenNear>
        <p>
          Both switch within about one unit of their own width of 30. Slocum and colleagues saw the same in their best agent:
          "a very sharp categorical distinction between passable and impassable apertures at its own body width". They also
          noticed that it "prefers to err on the side of avoiding apertures that are just barely large enough to fit through
          rather than trying to fit through apertures that are too small". Ours lean the same way: the size specialist avoids
          some circles of 29, a little smaller than itself, and the gap specialist won't always try a gap of exactly 30.
        </p>
      </Section>

      <Section id="decide" n={4} title="Watch it decide">
        <p>
          How does the agent get from those nearly identical ray patterns to a firm decision? Not by taking a better
          snapshot. Compare its movements for a gap just too narrow and one just wide enough.
        </p>
        <WhenNear minHeight={340}><DecideFigure /></WhenNear>
        <p>
          In both cases the agent first moves under the falling wall, from wherever it started. Then the two cases part. With
          the gap too narrow, it heads off to one side about a fifth of the way down and stays away. With the gap wide
          enough, it scans: it crosses back and forth under the gap several times, each sweep shorter, before settling in
          the middle. Different agents do this differently; Slocum's best agent behaved alike in both cases until "the final
          orientation movement". What they share is that the answer comes out of a sequence of movements, each changing
          what the agent sees next, rather than from one look.
        </p>
      </Section>

      <Section id="both" n={5} title="One circuit, opposite answers">
        <p>
          The specialists each do one job. The third agent was evolved on both tasks at once: catch small circles, and pass
          through wide gaps. Notice what that asks. For circles, "smaller than me" means approach; for gaps, "smaller than me"
          means keep away.
        </p>
        <WhenNear minHeight={420}><BothFigure /></WhenNear>
        <p>
          The same circuit, with the same weights, gives opposite responses to things smaller than itself, depending on
          whether they are things to catch or holes to go through. Each specialist, given the other task, simply avoids
          everything and scores at chance. The both-tasks agent is less precise (its boundary for gaps is blurred between
          about 28 and 32) but it gets the great majority of trials right. Whatever it perceives, it isn't "size": it is what
          the falling thing affords a body like its own.
        </p>
      </Section>

      <Section id="move" n={6} title="Seeing by moving">
        <p>
          The scanning in step 4 looked like looking. Is it? A test: let the agent see the object from the start, but hold
          it still until the object has fallen part of the way. If the decision came from the ray patterns alone, holding it
          still shouldn't matter: there is plenty of time left to move once released.
        </p>
        <Predict question="Hold the size specialist still for the first quarter of the fall, then let it go. With three quarters of the fall left to act, how does it do?"
          options={[{ label: 'about as well as before' }, { label: 'a little worse' }, { label: 'worse than guessing', correct: true }]}>
          It falls from 97% right to 36%, worse than chance. It still sees the circle the whole time, and it has plenty of time
          to move, but the movements that would normally have shown it the circle from different angles never happened, and
          what it does once released is no longer the right thing. The gap specialist shrugs off a short hold but drops to
          69% when held for half the fall.
        </Predict>
        <WhenNear minHeight={380}><HoldFigure /></WhenNear>
        <p>
          Perception here is not something that happens to the agent before it acts; it is something it does by acting. This
          is an old theme in ecological psychology, and one Beer stresses about agents like this: the agent shapes its own
          sensory input by moving, and its behavior has to be understood in the loop through body and world, not in the
          circuit alone.
        </p>
      </Section>

      <Section id="body" n={7} title="Whose body?">
        <p>
          The agent judges gaps against its own width. But how does it know its width? Nothing in the circuit measures the
          body. Try giving the same circuit a bigger or smaller body.
        </p>
        <Predict question="Make the gap specialist's body 38 wide. A gap of 34 falls. What does it do?"
          options={[{ label: 'avoids it: the gap is now too narrow for it' }, { label: 'goes for it, and hits the wall', correct: true }]}>
          It goes for the gap, from every starting position, and would crash. Its line barely moves: grow the body from 30 to
          40 and the narrowest gap it goes for changes from 30 to 31. A body of 22 would avoid gaps it could easily fit
          through.
        </Predict>
        <WhenNear minHeight={380}><BodyFigure /></WhenNear>
        <p>
          The agent's sense of what it fits through is not computed from its body at the moment of perception. It was set
          by evolution, in the one body it had. Its perception is body-scaled because its history was. Change the body
          without changing the circuit and the affordances it perceives no longer match the ones it has.
        </p>
      </Section>

      <Section id="meaning" n={8} title="Where is the affordance?">
        <p>
          Put the pieces together. The agent perceives whether it fits (step 3), though no snapshot contains the answer (step
          2). It gets there by moving (steps 4 and 6). The same circuit treats "smaller than me" in opposite ways depending
          on what the thing affords (step 5). And its standard of "me" lives in the fit between its circuit and its body,
          tuned by evolution (step 7).
        </p>
        <p>
          So where is the affordance? Not in the wall, which is just a gap of some width; not in the circuit, which knows
          nothing of walls or widths; and not in the body alone. It is in the relation between all three, exactly where Gibson
          put it. Beer's agents make that claim concrete: a dynamical system whose behavior only makes sense coupled to a body
          in a world (see <a href="#/explore/walker">Learning to walk</a> for the same idea in walking).
        </p>
        <Aside title="What these models leave out">
          <p>
            These agents can't recalibrate: their circuits are fixed once evolved, so a change of body is never noticed. The
            circle and the gap tasks also
            share the same body width, so the agents never have to compare against anything but one fixed standard. And the
            agents only move sideways, so "passing through" is a matter of where they end up when the wall arrives, not of
            squeezing or turning.
          </p>
        </Aside>
      </Section>

      <Section id="sandbox" n={9} title="Your turn">
        <p>Try any agent on circles or gaps of any size, held still or not, with a body of any width.</p>
        <WhenNear minHeight={420}><SandboxFigure /></WhenNear>
        <ul>
          <li>Find a gap the both-tasks agent gets wrong. Does moving its starting point change its mind?</li>
          <li>Give the size specialist a body of 24. Which circles does it now catch that it can't fit?</li>
          <li>How long can you hold the gap specialist before it starts to fail on a gap of 31?</li>
        </ul>
        <p>
          The <a href={hashFor('guided')}>visually guided tasks lab</a> has the full agent: every trial at once, neuron
          traces, evolution on either task or both, and information measures of what the interneurons carry about the
          object.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>An affordance is what the environment offers an animal, relative to its body: neither in the world nor in the animal alone.</li>
            <li>Evolved agents draw a sharp line at their own width, though no single view of the object contains the answer.</li>
            <li>The decision forms over time, through the agent's own movements; hold it still and it fails.</li>
            <li>One circuit can give opposite answers to "smaller than me", depending on what the object affords.</li>
            <li>The agent's standard of its own size is set by evolution in its body, not measured: change the body and its perception no longer fits.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: J. J. Gibson (1979), <i>The Ecological Approach to Visual Perception</i>. W. H. Warren & S. Whang
          (1987), Visual guidance of walking through apertures: body-scaled information for affordances, <i>J. Experimental
          Psychology: Human Perception and Performance</i> 13: 371–383. A. C. Slocum, D. C. Downey & R. D. Beer (2000), Further
          experiments in the evolution of minimally cognitive behavior: from perceiving affordances to selective attention,
          <i> From Animals to Animats 6</i>. R. D. Beer (1996), Toward the evolution of dynamical neural networks for minimally
          cognitive behavior, <i>From Animals to Animats 4</i>. E. J. Izquierdo, VisuallyGuidedAgent (github.com/edizquierdo).
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
