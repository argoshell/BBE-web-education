// "Learning a rhythm by trial and error": reinforcement learning in CTRNNs with reward-modulated fluctuating
// synapses, after Yoder, Anderson, Wang & Izquierdo (2022), Front. Comput. Neurosci. 16:818985, and Wei & Webb (2018).
// Numbers on the page are checked in tests/rlctrnnExplore.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { useCallback, useState } from 'react';
import { Aside, Goal, Predict, WhenNear } from '../widgets';
import { CompareFigure, GameFigure, GridFigure, HookFigure, MetaFigure, PathFigure, RuleGameFigure, SandboxFigure, SingleFigure, SizesFigure, TaskFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Learning to oscillate' },
  { id: 'lifetime', title: 'Evolution or a lifetime' },
  { id: 'wobble', title: 'A wobbling synapse' },
  { id: 'task', title: 'Keep changing' },
  { id: 'path', title: 'The path through weight space' },
  { id: 'compare', title: 'Against simple searches' },
  { id: 'distance', title: 'How far can it come from?' },
  { id: 'stop', title: 'When to stop learning' },
  { id: 'scale', title: 'Everything at once' },
  { id: 'meaning', title: 'What it suggests' },
  { id: 'rule-game', title: 'Hot or cold, without you' },
  { id: 'sandbox', title: 'Your turn' },
];

export function RlctrnnExplorable() {
  const [won, setWon] = useState(false);
  const onWin = useCallback(() => setWon(true), []);
  return (
    <Article title="Learning a rhythm by trial and error" kicker="Explorable explanation · Reinforcement learning in CTRNNs" sections={sections}>
      <Section id="hook" n={0} title="Learning to oscillate">
        <p className="xp-lede">
          Every circuit on this site so far was found by evolution: thousands of circuits tried, the best kept, over many
          generations. Brains don't only evolve; they learn, in one lifetime, from how things turn out. Can a CTRNN do that?
        </p>
        <HookFigure />
        <p>
          Nobody tells this circuit which weights to use. It only gets a single number, a reward, saying whether things are
          getting better or worse. For the first 100 s nothing is learned: the circuit settles. Then its weights start to move,
          the outputs begin to swing, and the wobble in the weights shrinks until it stops. This page follows Jason Yoder,
          Cooper Anderson, Cehong Wang and Eduardo Izquierdo's (2022) study of this learning rule in CTRNNs.
        </p>
      </Section>

      <Section id="lifetime" n={1} title="Evolution or a lifetime">
        <p>
          The usual way to find a CTRNN that does something is an evolutionary algorithm, as on the other pages here. The
          learning happens over generations, "not through dynamic changes in the parameters of the artificial organism as a
          result of experience during their lifetime". Machine learning trains its networks by gradient descent, but that needs
          networks that can be differentiated, and CTRNNs, like real neural circuits, are recurrent, nonlinear and dynamic.
        </p>
        <p>
          Tianqi Wei and Barbara Webb (2018) proposed a rule that needs no gradient. It was inspired by the trafficking of
          neurotransmitter receptors in real synapses, which makes "fluctuations in the effective synaptic strengths". Each
          synapse explores the values around its own, and a global reward signal, something like dopamine, decides which way
          the synapses move. Yoder and colleagues extended the rule to CTRNNs and called the result the RL-CTRNN.
        </p>
      </Section>

      <Section id="wobble" n={2} title="A wobbling synapse">
        <p>
          In the rule, every weight oscillates sinusoidally around a center, with a period of its own, drawn at random each time
          a cycle ends. A reward R moves each center toward where the weight is right now, scaled by R (eq. 5 in the paper:
          dC = α(p − C)R). A positive reward pulls the center toward the current wobble; a negative one pushes it away.
        </p>
        <p>
          It is the children's game of hot or cold. The weight is never told where it should be, only "warmer" or "colder":
          whether its latest wobble is doing better or worse than it has been doing lately. Try it. The center follows the rule
          on its own; you only decide how widely the weight wobbles.
        </p>
        <WhenNear minHeight={330}><GameFigure onWin={onWin} /></WhenNear>
        <Goal done={won}>Pin down the hidden target.</Goal>
        <p>
          You probably found that a small wobble gets nowhere: on flat ground nothing is warmer or colder, and the center only
          ever moves as far as the wobble reaches. A wide wobble gets moving, but it blurs the narrow target away and carries
          the weight straight past it, up the broad hill beyond. (Show the target to see the whole landscape.) The trick is to
          explore widely until something is felt, and to narrow down in time when the signal suddenly turns strong, as the
          wobble sweeps across the target.
        </p>
        <p>
          The rule makes this decision on its own, with the other half of the rule (eq. 6: dA = −βR): "when the reward is
          positive, the amplitude of the fluctuation shrinks; when the reward is negative, the amplitude of fluctuation grows
          to explore a wider space." It has no sense of a sudden strong signal, only of whether things are getting better or
          worse, and on this landscape that isn't enough. With the next figure's settings it never even starts: a ±2 wobble
          from the start feels nothing. Started at ±3, it reaches the target's neighborhood but hovers there, still wobbling
          about ±2.5, and never pins it down. (You can watch it try, and change its settings, <button className="xp-link" onClick={() => document.getElementById('rule-game')?.scrollIntoView({ block: 'start' })}>near
          the end of this page</button>.) From here on the rule does both jobs, and we'll just say a circuit is doing better or worse.
        </p>
        <Predict question="If the reward were simply positive all the time, where would the center go?"
          options={[{ label: 'it would keep moving in one direction' }, { label: 'nowhere in particular: it would move back and forth with the wobble', correct: true }]}>
          Nowhere. The center follows the wobble, up while the weight is above it and down while it is below, and over a cycle
          those cancel. The center only goes somewhere when the reward is <i>correlated</i> with the wobble: positive when the
          weight happens to be on the better side. That is why the reward has to be about change.
        </Predict>
        <WhenNear minHeight={360}><SingleFigure /></WhenNear>
        <p>
          The target is a stand-in for whatever the synapse should be. As the weight closes in, the rewards are mostly positive
          and the wobble shrinks: the learner switches from exploring to exploiting. Move the target and the rewards turn
          negative; the wobble widens until the weight finds its way again.
        </p>
      </Section>

      <Section id="task" n={3} title="Keep changing">
        <p>
          The task in the paper is a central pattern generator with no target at all: make the outputs keep changing. The
          performance at each step is the total change in the neurons' outputs (eq. 7). Moving in one direction saturates the
          neurons and the change stops, so the only way to score well is to oscillate, as fast and as widely as possible.
        </p>
        <WhenNear minHeight={420}><TaskFigure /></WhenNear>
        <p>
          Even a perfect oscillator's performance rises and falls within every cycle, as the outputs slow at the top and bottom
          of each swing. A reward based on the raw performance would flicker. The paper's answer is a running average: "we chose
          to provide a reward signal to the agent based upon how much better it is currently doing than it has recently done",
          like the reward prediction error that dopamine is thought to carry. Shorten the averaging window and the reward follows
          every swing; lengthen it and the reward measures whether the circuit is doing better than it did a few seconds ago.
        </p>
        <Aside title="The paper and its code">
          <p>
            We ported the published code (github.com/jasonayoder/RL_CTRNN) and checked our version against it step by step. A
            few details differ between the code and the paper. The code uses an exponential running average where the paper
            describes a sliding window; we use the code's, with "window" meaning roughly 1/rate steps. The code subtracts a small
            constant from every performance. The paper waits 100 s for transients before learning; the code doesn't, and we offer
            both. The paper's eq. (8) prints the reward as the running average minus the performance; its text and its code use
            the performance minus the running average, as we do.
          </p>
        </Aside>
      </Section>

      <Section id="path" n={4} title="The path through weight space">
        <p>
          A 2-neuron circuit has four weights, so its learning is a path through a four-dimensional space. Here it is in two
          projections: the two self-connections, and the two connections between the neurons. The thin line is where the
          wobbling weights actually go; the thick one is their centers.
        </p>
        <WhenNear minHeight={720}><PathFigure /></WhenNear>
        <p>
          The background is a slice through the fitness landscape: how much the circuit changes its outputs for every pair of
          self-connections. Measured over the first 10 s, including the start-up transients, it has broad, gradual slopes
          leading to the best region. Measured only after 250 s, most of it is blank: circuits that don't keep oscillating
          score nothing, and there's no slope to follow. Yoder and colleagues found the transients help: "having some transient dynamics present
          in the fitness measure is helpful for guiding the network toward higher performing solutions".
        </p>
      </Section>

      <Section id="compare" n={5} title="Against simple searches">
        <p>
          Is this rule any good at searching? The paper compared it with two simple ways to search weight space: a random walk,
          which takes random steps and remembers the best place it found, and a hill climber, which keeps a random step only if
          it does at least as well. Their expectation: a lifetime learning rule "should be more efficient than a random walk, and
          at least as efficient as a hill-climbing search".
        </p>
        <WhenNear minHeight={420}><CompareFigure /></WhenNear>
        <p>
          The rule does what was hoped. Learning online, without ever restarting the circuit, it keeps pace with the hill climber
          and leaves the random walk far behind. The comparison is rough, as the paper says, because the searches are different
          kinds of thing: the searchers test each candidate for 10 s from a fresh start, while the RL-CTRNN must cope with
          whatever state its neurons are in as its weights change.
        </p>
      </Section>

      <Section id="distance" n={6} title="How far can it come from?">
        <p>
          The paper started learners from every corner of the weight space: each of the four weights at nine values from −16 to
          16, 6,561 starting circuits, each learning for 10,000 s. We repeated the experiment.
        </p>
        <WhenNear minHeight={420}><GridFigure /></WhenNear>
        <p>
          The distance from a known good circuit predicts success, as the paper found: "the majority of networks close to the
          original solution attaining it and in the most extreme distance, none of the RL-CTRNNs being successful". Near the
          evolved weights almost every start learns; from the far corners of the space, none does in this time.
        </p>
      </Section>

      <Section id="stop" n={7} title="When to stop learning">
        <p>
          In the figures so far you could choose a learner that keeps exploring or one that settles down. They differ only in
          their metaparameters, and the difference is the paper's central puzzle: "How do I know when to stop learning?"
        </p>
        <p>
          The wobble shrinks only when the summed reward is positive, and the summed reward measures how much better the
          circuit got. So the initial wobble "is effectively an estimate of how much the network expects to increase its
          performance from beginning to end." The published code's settings, with a short running average, make the summed
          reward small: those learners improve reliably but never stop wobbling. A slower average and a larger initial wobble
          let the wobble die away, but then it can die away too soon.
        </p>
        <WhenNear minHeight={560}><MetaFigure /></WhenNear>
        <p>
          Each metaparameter has the trade-offs the paper describes. Too small an initial wobble, and the learner stops before
          it has gone far; too large, and it never settles. A fast convergence rate settles early, often prematurely. Short
          periods move the weights quickly, with a risk of "overshooting" good regions. And the rule needs the wobble to be slow
          compared with the reward, so that when a reward arrives the weights are still near the values that earned it. A short
          averaging window never lets the learner settle; a very long one settles prematurely.
        </p>
      </Section>

      <Section id="scale" n={8} title="Everything at once">
        <p>
          Nothing in the rule is specific to weights. Yoder and colleagues let the biases wobble too, which makes it possible to
          start from completely random circuits, and tried networks of up to 10 neurons, where a single global reward has to
          steer 110 parameters at once.
        </p>
        <WhenNear minHeight={360}><SizesFigure /></WhenNear>
        <p>
          At every size, almost every random circuit learns to change its outputs far more: typically from near zero to about
          0.65 per neuron per second. The larger networks learn about as well as the small ones without retuning anything, as in
          the paper. The authors were "impressed with the ability to use a single
          global rule to train so many parameters simultaneously". But the learned circuits stay well below the best ones
          evolution found, more so the bigger they get: one global reward says only whether things are getting better, not which
          of the 110 parameters deserves the credit.
        </p>
      </Section>

      <Section id="meaning" n={9} title="What it suggests">
        <p>
          The rule is simple: let every parameter wobble, and let a single reward signal decide which wobbles to keep and how
          much to keep wobbling. It works on recurrent, continuous-time circuits that gradient methods can't train, and on biases
          as well as weights. The paper suggests it could apply "to additional parameters of dynamical systems", and, since many
          biological processes vary periodically at many timescales, that something like it might be at work elsewhere in brains
          and bodies.
        </p>
        <p>
          It connects to two other pages here. The reward is a global, neuromodulatory signal, like the one in{' '}
          <a href="#/explore/neuromod">Walking through a changing brain</a>, but here modulation drives learning instead of
          threatening behavior. And <a href="#/explore/learning">Learning without changing weights</a> shows the opposite
          possibility: a circuit that learns with no change in its weights at all, using only its dynamics.
        </p>
        <Aside title="What this study leaves out">
          <p>
            The task is ideally suited to fast learning: the reward is continuous and closely tied to performance at every step.
            The paper names "a single task" as its biggest limitation, and lists embodied tasks, rewards for individual neurons,
            growing networks, and combining learning with evolution as future work.
          </p>
        </Aside>
      </Section>

      <Section id="rule-game" n={10} title="Hot or cold, without you">
        <p>
          Now that you have seen what the settings do to a whole circuit, go back to the game from the start of the page and
          hand over the one job you kept. The rule sets the wobble itself here, on the same boards, and it fails in several
          different ways.
        </p>
        <WhenNear minHeight={420}><RuleGameFigure /></WhenNear>
        <ul>
          <li>With the settings it starts with, it reaches the target's neighborhood and never settles. Which setting has to change?</li>
          <li>Start it at ±2. Why does nothing happen, whatever the rates?</li>
          <li>Raise β to 0.01, then to 0.02. One finds the target; the other stops just short of it. Why?</li>
          <li>Find settings that work on every board (press <i>New target</i>), then make α much larger. Does it still hold on?</li>
        </ul>
      </Section>

      <Section id="sandbox" n={11} title="Your turn">
        <p>Start a learner anywhere, with any settings, at any size up to 10 neurons.</p>
        <WhenNear minHeight={560}><SandboxFigure /></WhenNear>
        <ul>
          <li>With the settling learner, find the largest starting distance from which it still usually learns.</li>
          <li>Set the shortest period to 0.5 s. Does the learner still find its way?</li>
          <li>With 10 neurons, watch the outputs: are all ten neurons oscillating once it has learned?</li>
        </ul>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A CTRNN can learn a behavior during its lifetime from a single reward signal, with no gradient.</li>
            <li>Every parameter wobbles around a center; a reward that correlates with the wobble moves the center.</li>
            <li>Reward narrows the wobble and its absence widens it: exploring and exploiting in one rule.</li>
            <li>A reward relative to recent performance, like a prediction error, guides learning in a rhythmic task.</li>
            <li>Knowing when to stop is the hard part: the metaparameters set how far it explores and when it settles.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: J. A. Yoder, C. B. Anderson, C. Wang & E. J. Izquierdo (2022), Reinforcement learning for central
          pattern generation in dynamical recurrent neural networks, <i>Frontiers in Computational Neuroscience</i> 16: 818985;
          code at github.com/jasonayoder/RL_CTRNN (MIT license), ported here. T. Wei & B. Webb (2018), A bio-inspired
          reinforcement learning rule to optimise dynamical neural networks for robot control, <i>IROS 2018</i>, 556–561.
          T. Wei & B. Webb (2018), A model of operant learning based on chaotically varying synaptic strength, <i>Neural
          Networks</i> 108: 114–127. R. D. Beer (1995), On the dynamics of small continuous-time recurrent neural networks,{' '}
          <i>Adaptive Behavior</i> 3: 469–509.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
