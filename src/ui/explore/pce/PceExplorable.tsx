// "Finding each other": the perceptual crossing experiment (Auvray, Lenay & Stewart 2009; Auvray & Rohde 2012) and
// evolved CTRNN agents from Sangati & Fukushima's PCE Simulation Toolkit (2023).

import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Predict, WhenNear } from '../widgets';
import { GhostFigure, HookFigure, PairsFigure, SandboxFigure, SharesFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Is anyone there?' },
  { id: 'experiment', title: 'The perceptual crossing experiment' },
  { id: 'agents', title: 'Evolved agents' },
  { id: 'touches', title: 'Where the touches come from' },
  { id: 'ghost', title: 'Replace the partner with a recording' },
  { id: 'shadow', title: 'Partner or shadow?' },
  { id: 'pairs', title: 'Two ways to meet' },
  { id: 'social', title: 'Recognition in the interaction' },
  { id: 'sandbox', title: 'Your turn' },
];

export function PceExplorable() {
  return (
    <Article title="Finding each other" kicker="Explorable explanation · Perceptual crossing" sections={sections}>
      <Section id="hook" n={0} title="Is anyone there?">
        <p className="xp-lede">
          Imagine moving a finger along a line in the dark, feeling a buzz whenever you touch something. Somewhere on the
          same line is another person doing the same. Some of the things you touch are fixed in place, one is a decoy that
          moves exactly as that person does, and one is the person. Can you tell which is which?
        </p>
        <HookFigure />
        <p>
          The two agents in the figure have no eyes and no ears: one touch sensor each, a handful of neurons, and two
          motors. Yet they find each other within a few hundred steps and then stay together, crossing back and forth. This
          page asks how, and what that says about recognizing another mind.
        </p>
      </Section>

      <Section id="experiment" n={1} title="The perceptual crossing experiment">
        <p>
          The experiment was designed by Malika Auvray, Charles Lenay and John Stewart (2009). It was inspired by a classic
          study of infants (Murray and Trevarthen 1985), who responded differently to their mother on a live video link than
          to a recording of the same mother: the infants were sensitive to whether the interaction was live. Auvray and
          colleagues stripped the situation down as far as it would go.
        </p>
        <p>
          Two blindfolded people in separate rooms each moved a cursor along a shared line with a mouse and felt a tactile
          buzz whenever their cursor crossed something: a fixed object, the other person's cursor, or a "shadow" of the
          other person's cursor, an exact copy that moved in lockstep at a fixed distance. The shadow could be touched but
          couldn't feel anything. They were asked to click when they thought they were touching the other person.
        </p>
        <Predict question="People clicked most often when touching their partner. Is that because they could tell the partner from its shadow?"
          options={[{ label: 'yes: they recognized the partner when they met it' }, { label: 'no: they clicked as often per encounter with the shadow', correct: true }]}>
          Most clicks were on the partner (65.9%, against 23.0% on the shadow and 11.0% on the fixed object). But per
          encounter, people clicked just as often after meeting the shadow (1.51 clicks per stimulation) as after meeting the
          partner (1.26), and the difference wasn't significant. They clicked more on the partner because they met the
          partner far more often.
        </Predict>
        <p>
          In Auvray and Rohde's (2012) summary: "The correct discrimination emerges instead from the interaction dynamics,
          as a consequence of the mutual search for one another which make the encounters between the two participants far
          more frequent." When two searchers meet, both feel the touch, both turn back, and they keep finding each other.
          When one meets the other's shadow, only one of them feels anything, and the encounter falls apart.
        </p>
      </Section>

      <Section id="agents" n={2} title="Evolved agents">
        <p>
          Since then, many researchers have evolved simple agents to do the same task. The ones on this page come from
          Federico Sangati and Rui Fukushima's open-source PCE Simulation Toolkit (2023), ported here and checked against the
          original code. Each agent has one touch sensor, a CTRNN of one to four neurons (the same kind of circuit as
          everywhere on this site), and two motors whose difference sets its speed around a ring 300 units long. Evolution
          scored a pair on how close the two agents stayed over 2,000 steps, in the worst of 30 trials with random starting
          places for agents and objects.
        </p>
        <p>
          Two choices set these agents apart from earlier models. Earlier models built in an artificial sensory delay, which
          Sangati and Fukushima argue isn't well justified; following Izquierdo and colleagues (2022), they show it isn't
          needed. And earlier models almost always paired an agent with a copy of itself. The toolkit also evolves pairs of
          different agents, from two separate populations.
        </p>
        <Aside title="How hard it was to evolve">
          <p>
            With clones, Sangati and Fukushima found no robust solutions with one or two neurons. With three neurons, 2 of 40
            evolutionary runs succeeded; with four, 3 of 40. With two separate populations, every run succeeded, even with a
            single neuron per agent. The agents on this page are their published best: clones with 3 and with 4 neurons, and a
            pair of different 1-neuron agents.
          </p>
        </Aside>
      </Section>

      <Section id="touches" n={3} title="Where the touches come from">
        <p>
          Count where each agent's touches come from, as Auvray and colleagues counted their participants' stimulations.
        </p>
        <WhenNear minHeight={240}><SharesFigure /></WhenNear>
        <p>
          The agents are far more single-minded than people: once they meet, they hardly leave each other. Like people,
          they almost never stay with the shadow. Modelers found this side of the task easy; Auvray and Rohde report of
          an earlier model that "circuitry to avoid the shadow image evolved effortlessly", while telling the partner from
          the fixed object, which also gives a touch every time you pass, was much harder. The 4-neuron clones still spend a
          seventh of their touching time on their objects.
        </p>
      </Section>

      <Section id="ghost" n={4} title="Replace the partner with a recording">
        <p>
          The shadow fails because it doesn't respond. Then a perfect recording of the partner should fail too. This is the
          simulated version of the live-versus-recorded video of the infant studies: record how the inner agent moved in a
          live trial, then replay exactly those movements while the outer agent starts somewhere else.
        </p>
        <Predict question="The recording moves exactly as the real partner did. Started a little way off, does the outer agent still find it and stay with it?"
          options={[{ label: 'yes: the movements are the same' }, { label: 'no: it loses it, because the recording doesn’t respond', correct: true }]}>
          It loses it. Started from the same place, nothing differs, because the recording is exactly what happened. Started
          elsewhere, the outer agent meets the recording at the wrong moments, the recording doesn't turn back when touched,
          and the pair's score drops to about chance for the 1-neuron pair (0.5 is what random positions give). Live partners
          started from the same shifted places still find each other.
        </Predict>
        <WhenNear minHeight={460}><GhostFigure /></WhenNear>
      </Section>

      <Section id="shadow" n={5} title="Partner or shadow?">
        <p>
          Look at what the outer agent touches in <i>Recording</i>. Facing the 1-neuron agent's recording, it spends almost
          all its touching time on the recording's <i>shadow</i>, not the recording itself. Facing the 3-neuron clone's
          recording, it splits its time between the two with no preference. With a live partner, the same agents spend about
          95% or more of their touching time on the partner and almost none on the shadow.
        </p>
        <p>
          So these agents can't tell the partner from its shadow either, any more than Auvray's participants could, encounter
          by encounter. What singles out the partner is that it answers: when two agents both turn back on touching, their
          movements lock together; a shadow, or a recording, can't take part. (The 4-neuron clone is an exception: it still
          spends most of its time with the recording rather than its shadow, though it loses some of its hold on it.)
        </p>
      </Section>

      <Section id="pairs" n={6} title="Two ways to meet">
        <p>
          The evolved pairs meet in quite different ways. The 3-neuron clones, once they meet, oscillate back and forth across
          each other's edges for the rest of the trial, much like people. Sangati and Fukushima noticed that from then on
          their internal states are "identical and perfectly synchronized": two copies of the same circuit, each driving the
          other. The 1-neuron pair is different: as Sangati and Fukushima describe it, "the first agent goes slow and
          accelerates only when perceiving any other object, the second agent goes fast and decelerates only when perceiving
          any other object", ending in "a repeated catch-and-wait oscillatory dynamics".
        </p>
        <WhenNear minHeight={420}><PairsFigure /></WhenNear>
        <p>
          The complementary pair only works as a pair. Give either agent a copy of itself and the score falls to chance.
          Swapping which agent faces in and which faces out doesn't matter, but the partner does: neither agent's behavior
          makes sense alone; each is half of a joint strategy that evolved for the two together.
        </p>
      </Section>

      <Section id="social" n={7} title="Recognition in the interaction">
        <p>
          The usual picture of social cognition puts it inside individual heads: I perceive your behavior, infer that it
          comes from a mind, and respond. The perceptual crossing results suggest a different picture. Here, "recognizing"
          the other is not something either participant does alone; it is a property of the interaction, which holds together
          only when both take part. Auvray and Rohde put it this way: "There are processes of dynamic emergence specific to
          online situations, when two or more persons are engaged in a real-time interaction". The enactive view of social
          cognition, developed by Hanne De Jaegher and Ezequiel Di Paolo (2007) under the name participatory sense-making,
          takes this as its starting point.
        </p>
        <p>
          It is also the lesson of the other explorables on this site, carried one step further. A walker's rhythm lives in
          the loop through its brain, body and ground. A pair of agents' recognition of each other lives in the loop through
          two brains, two bodies and the line between them.
        </p>
        <Aside title="What these models leave out">
          <p>
            The agents don't click, so they never report a recognition; they are scored only on staying close. There is no
            noise in their sensors or motors, which makes their interactions far more regular than people's. And the clones
            face a copy of themselves, which people never do. The toolkit's authors list these as directions for future work.
          </p>
        </Aside>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>Run any of the three pairs from any of the 30 starting positions, with or without shadows, or against a recording.</p>
        <WhenNear minHeight={420}><SandboxFigure /></WhenNear>
        <ul>
          <li>Remove the shadows. Do the pairs find each other faster, slower, or just the same?</li>
          <li>Against a recording, how far can the outer agent start before the 3-neuron clones lose each other?</li>
          <li>In trial 23, do the 4-neuron clones keep crossing each other, or end up travelling together? Sangati and Fukushima found that their internal states then go separate ways.</li>
        </ul>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>In the perceptual crossing experiment, people find each other on a line using a single touch sensor.</li>
            <li>They don't recognize the partner encounter by encounter: they click as often on its shadow. They meet the partner more because the meeting is mutual.</li>
            <li>Evolved agents with one to four neurons find each other the same way, and shadows hardly distract them.</li>
            <li>A perfect recording of the partner fails as a shadow does: what matters is that the partner responds.</li>
            <li>Recognizing another can be a property of the interaction, not of either individual.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: M. Auvray, C. Lenay & J. Stewart (2009), Perceptual interactions in a minimalist virtual
          environment, <i>New Ideas in Psychology</i> 27: 32–47. M. Auvray & M. Rohde (2012), Perceptual crossing: the simplest
          online paradigm, <i>Frontiers in Human Neuroscience</i> 6: 181. E. Di Paolo, M. Rohde & H. Iizuka (2008), Sensitivity to
          social contingency or stability of interaction? Modelling the dynamics of perceptual crossing, <i>New Ideas in
          Psychology</i> 26: 278–294. F. Sangati & R. Fukushima (2023), PCE simulation toolkit: a platform for perceptual crossing
          experiment research, <i>Frontiers in Neurorobotics</i> 17: 1048817. E. J. Izquierdo, G. J. Severino & H. Merritt (2022),
          Perpetual crossers without sensory delay, <i>ALIFE 2022</i>. H. De Jaegher & E. Di Paolo (2007), Participatory
          sense-making, <i>Phenomenology and the Cognitive Sciences</i> 6: 485–507.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
