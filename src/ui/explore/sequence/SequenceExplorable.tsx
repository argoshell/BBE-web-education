// "Sequences without a clock": Yamauchi and Beer (1994). A small CTRNN answers identical triggers at irregular times with a
// fixed sequence of decisions, holding its place in the sequence as which of two resting states it is in; others learn from
// a reinforcement input which sequence is wanted, with no learning rule and no weight ever changing. The circuits are this
// site's own, evolved on the paper's tasks; numbers checked in tests/sequence.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { DelayFigure, LearnFigure, PulseFigure, SilenceFigure, TimelineFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Left, right, left' },
  { id: 'push', title: 'Two resting states and a push' },
  { id: 'reward', title: 'Learning from a reward' },
  { id: 'cycle', title: 'Held in place by reward' },
  { id: 'bet', title: 'When reward comes late' },
  { id: 'summary', title: 'What you built' },
];

export function SequenceExplorable() {
  return (
    <Article id="sequence" sections={sections}>
      <Section id="hook" n={0} title="Left, right, left">
        <p className="xp-lede">
          If every junction in a maze looks the same, how do you know which way to turn? A rat running a maze reaches a
          junction, turns, runs on, and reaches another. The junctions come at irregular times, so neither what it sees nor how
          long it has been running can tell it what to do next. That depends on what it has already done. Brian Yamauchi and
          Randall Beer (1994) stripped this down to its bones: a circuit gets a trigger now and then, and while the trigger is
          on it must give a binary answer, following a fixed pattern such as 1, 0, 1, 0.
        </p>
        <p>
          The circuit is a CTRNN of three neurons, all connected to each other, that all read the trigger. Neuron 1’s output is
          its answer. There is no clock: triggers come between 10 and 40 time steps apart, at random. Evolution tuned its 18
          parameters, and nothing else: no states labeled “just said 1”, no counter.
        </p>
        <WhenNear minHeight={340}><TimelineFigure /></WhenNear>
        <p>
          It alternates as asked, and it answers early: as soon as one trigger ends it moves to the answer the next one will
          want, so it is already right when that trigger comes. The paper’s circuits did the same, for the same reason: they
          were scored over the whole trigger, so being ready beforehand paid.
        </p>
      </Section>

      <Section id="push" n={1} title="Two resting states and a push">
        <p>
          How does it keep its place? Hold the trigger off and the circuit has two stable resting states: one with neuron 1 on,
          one with it off. Left alone it stays in whichever it is in, for as long as you like (set the gap to 150 steps in the
          figure in “Left, right, left”). That is where the circuit keeps its place in the sequence.
        </p>
        <p>
          Turn the trigger on and the picture changes: now there is a single resting state, and from either of the old ones the
          circuit heads toward it. When the trigger ends, the two old resting states come back, and the circuit falls into
          whichever one’s basin it has reached. So the trigger is a push, and the toggle works only if the push lands each
          starting point in the other one’s basin.
        </p>
        <Predict question="Evolution only ever used triggers 10 steps long. What will a trigger of 30 steps do?"
          options={[{ label: 'the same: it still switches either way' }, { label: 'from answer 1 it no longer switches', correct: true }, { label: 'from answer 0 it no longer switches' }]}>
          From answer 1 it no longer switches. On the way from that resting state to the trigger’s own, the circuit passes
          through answer 0’s basin, but the trigger’s resting state lies in answer 1’s basin. A short trigger ends while it is
          passing through; a long one lets it arrive, and it falls back to 1.
        </Predict>
        <WhenNear minHeight={460}><PulseFigure /></WhenNear>
        <p>
          The toggle works for triggers from 9 to 25 steps long, and the evolved length of 10 sits near the short end. This is
          the same mechanism Yamauchi and Beer found in their first circuit, where the trigger also ended before the state
          reached the trigger’s resting point. A sequence of discrete decisions comes out of continuous dynamics, with the
          timing of the world (how long a trigger lasts, how soon the next comes) built into where the basins lie.
        </p>
        <Aside title="Three neurons, or two?">
          The paper’s circuits had five neurons and used three. This site’s searches with two neurons never found a reliable
          toggle (the best was right about 88% of the time), while some three-neuron searches did. This site has not worked
          out whether two neurons can do it at all.
        </Aside>
      </Section>

      <Section id="reward" n={2} title="Learning from a reward">
        <p>
          Now the circuit has to learn which pattern is wanted. A second input, the reward, comes on for 10 steps some time
          after each trigger, as strong as the answer was right: 1 for a right answer, 0 for a wrong one. Nothing marks it as a
          reward; to the circuit it is just another input. Evolution tested each circuit on trials where 0s were rewarded and
          trials where 1s were, and kept the circuits that came to answer whatever was rewarded.
        </p>
        <p>
          There is still no learning rule. No weight changes during a trial. Whatever the circuit learns has to be held the way
          the toggle held its place: in where its state is.
        </p>
        <Predict question="The first learner here was evolved only on trials where the same answer was rewarded throughout. Reward it for 1s at eight triggers, then for 0s. What will it do?"
          options={[{ label: 'switch to 0 after a wrong answer or two' }, { label: 'keep answering 1', correct: true }, { label: 'start alternating' }]}>
          It keeps answering 1. It decides at the first trigger and never changes its mind again, whatever is rewarded.
        </Predict>
        <WhenNear minHeight={380}><LearnFigure /></WhenNear>
        <p>
          The first learner (three neurons) learns once. It starts out answering 1; if the first answer goes unrewarded it moves
          to 0, and from then on it is stuck in whichever resting state it chose. Yamauchi and Beer saw the same in their first
          learner and called it a critical period, after the windows in an animal’s development when experience fixes
          something for good.
        </p>
        <p>
          To get a circuit that could change its mind again, they also tested on trials where the rewarded answer changed
          halfway. The second learner here (five neurons) was evolved that way, and it usually switches within a trigger or
          two, whichever way the reward changes.
        </p>
      </Section>

      <Section id="cycle" n={3} title="Held in place by reward">
        <p>
          The learner that keeps learning has a different kind of memory. Let its inputs stop and see what happens.
        </p>
        <WhenNear minHeight={360}><SilenceFigure /></WhenNear>
        <p>
          Left alone, its answer starts to swing between 0 and 1 by itself, a full swing every 144 steps or so: with no input,
          the circuit is an oscillator. Triggers and rewards keep pulling it back to one end of the swing, and which end
          depends on which answer the rewards favored. What it has learned lives in that tug-of-war, so it lasts only as long
          as the rewards keep coming. The learner that learns once has stable resting states for both answers and keeps its
          answer through any silence, but no reward can move it.
        </p>
        <Aside title="The same two kinds in the paper">
          Yamauchi and Beer’s two one-bit learners differed in the same way. Their one-time learner had two stable resting
          states (it could still go from 0 to 1 later, but never back). Their flexible learner had, with both inputs off, a
          limit cycle passing through both answers, and triggers and rewards held it at one end. This site’s circuits were
          evolved from scratch with a different search and still came out the same two ways.
        </Aside>
      </Section>

      <Section id="bet" n={4} title="When reward comes late">
        <p>
          Both learners were evolved with the reward 10 to 40 steps after each trigger. Neither was told what a reward is or
          how long to wait for one: the absence of a reward is just a stretch of time with that input off, and how long a
          stretch counts as “no reward” is set by the circuit’s own timescales.
        </p>
        <Predict question="Reward the first learner for 1s, but with the reward coming 80 steps after each trigger. What happens?"
          options={[{ label: 'it learns 1s, just later' }, { label: 'it learns 0s instead, for good', correct: true }, { label: 'it alternates' }]}>
          It learns 0s, for good. By the time the reward for its first answer arrives, it has already taken the silence as “no
          reward” and moved to 0, where it stays.
        </Predict>
        <WhenNear minHeight={260}><DelayFigure /></WhenNear>
        <p>
          The learner that learns once makes one bet, on how long a reward can take, and a late reward makes it learn the wrong
          thing permanently. The one that keeps learning goes wrong in a pattern set by its own swing. That is a point
          the next pages return to: what a circuit can learn depends on whether its timescales match its world’s.
        </p>
      </Section>

      <Section id="summary" n={5} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>A three-neuron circuit that answers 1, 0, 1, 0 to identical triggers at irregular times, keeping its place as
              which of two resting states it is in.</li>
            <li>A trigger that works as a push, switching the circuit between the two basins only if it lasts the right time.</li>
            <li>Two learners with fixed weights: one decides once and keeps its answer forever; one keeps changing its mind
              because, left alone, it would oscillate, and rewards hold it at one end.</li>
            <li>A reward that comes too late, which teaches the first learner the wrong thing for good.</li>
          </ul>
        </div>
        <p>
          Learning, here, is the circuit settling into a different way of behaving, not a change to the circuit itself.
          Yamauchi and Beer argued that nothing in a nervous system forces us to think of learning as discrete states and a
          rule that rewrites weights. <a href="#/explore/learning">Learning without synaptic plasticity</a> builds on the same
          idea with an agent that learns which temperature means food.
        </p>
        <Aside title="This site’s choices">
          The circuits are this site’s own, evolved on the paper’s tasks with this site’s search rather than the paper’s
          genetic algorithm, with the paper’s ranges (time constants 1 to 70, biases −1 to 1, weights −5 to 5) and Euler steps of
          1. The paper’s formula for the reward’s strength could not be fully recovered from the copy on hand; here it is
          1 minus the mean error of the answer during the trigger, held for the reward’s 10 steps. Evaluation used fixed sets
          of random timings, and the learners’ trials ran for 12 triggers (20, 10 before and 10 after the change, for the
          switching ones). The paper’s toggles had five neurons, where this site’s has three. Not covered here: the paper’s
          ten-neuron circuit for the three-bit sequence 110110…, and its learners of two-bit sequences.
        </Aside>
        <Sources ids={['yamauchi1994']} more={['izquierdo2008']} />
      </Section>
    </Article>
  );
}
