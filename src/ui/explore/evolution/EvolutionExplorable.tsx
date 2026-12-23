// "Evolved, not designed": how a search with no knowledge of walking finds circuits that walk. Random circuits, the
// landscape of one-neuron walkers (after Beer 2010), the two phases of a search (Seys & Beer 2004), and ten good walkers
// whose average cannot walk (Beer 2008; Chiel, Beer & Gallagher 1999). Numbers checked in tests/evolution.test.ts.

import { bestPossible, RUNS, TOP } from '../../../sim/analysis/evolution';
import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { BlendFigure, ClimbFigure, LandscapeFigure, PhasesFigure, RandomFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Trying at random' },
  { id: 'landscape', title: 'A landscape of walkers' },
  { id: 'climb', title: 'Climbing without looking' },
  { id: 'phases', title: 'Waiting, then climbing' },
  { id: 'families', title: 'Ten good walkers' },
  { id: 'asked', title: 'What was asked for' },
  { id: 'summary', title: 'What you built' },
];

const CEILING = bestPossible();
const waited = (v: number) => RUNS.wait.find((r) => r.variance === v)!.at.filter((g) => g >= 0).length;

export function EvolutionExplorable() {
  return (
    <Article id="evolution" sections={sections}>
      <Section id="hook" n={0} title="Trying at random">
        <p className="xp-lede">
          Nobody designed the circuits that walk, catch and steer on these pages. They were found by trial and error, by a
          process that knows nothing about walking except how far each attempt got. How can that find a circuit that works?
          Start with trial alone: draw circuits at random, and see how long it takes to come across a good walker.
        </p>
        <RandomFigure />
        <p>
          Most random circuits never move. About one in six manages a single long push, which gives an average speed of 0.125,
          and then stands on its outstretched leg for good. In the first 5,000 only one does better, and even that one is well short
          of a good walker, at 0.5 or more. Good walkers are real but rare. Something has to make the trials add up.
        </p>
      </Section>

      <Section id="landscape" n={1} title="A landscape of walkers">
        <p>
          To see what a search is up against, take the smallest walker there is: the single neuron of{' '}
          <a href="#/explore/walker">Evolved locomotion</a> that feels its leg’s angle and drives everything. Fix its time
          constant, and two numbers are left, its self-weight and its bias. That is few enough to try every combination and
          draw the result as a map, with speed as the height.
        </p>
        <WhenNear minHeight={520}><LandscapeFigure /></WhenNear>
        <p>
          The map has three kinds of ground. Where it is blank, the foot never comes down, and nothing happens. The wide
          pale area is a shelf of walkers that make one push and stop, the paler the weaker the push. Only the wedge on the side of self-excitation walks,
          and best where that is strong enough to give the neuron two resting states: then the foot goes down at one end
          of the swing and comes up only at the other. Its edges are cliffs: a small step across one turns a good walker into one that is stuck.
        </p>
        <p>
          Randall Beer (2010) worked out the shape of such a region for a simple leg and controller from equations, tracing its
          boundary and its inner structure to properties of the neuron, of the leg, and of the two together. A map like this
          is a fact about a body as much as about a circuit.
        </p>
      </Section>

      <Section id="climb" n={2} title="Climbing without looking">
        <p>
          Now search it the way evolution does. Take a population of walkers. Score each by its speed. Let the faster ones
          leave more offspring, and change every offspring’s numbers a little at random: mutation. Repeat. No walker sees
          the map, and nothing compares one direction with another. Selection only keeps what happened to work better.
        </p>
        <Predict question="Start the whole population on dead ground, where nothing moves, with small mutations. What happens?"
          options={[{ label: 'it heads for the walkers, slowly' }, { label: 'it spreads and drifts, going nowhere in particular', correct: true }, { label: 'it dies out' }]}>
          It drifts. Where every walker scores the same, selection has nothing to choose between, so chance alone moves the
          population. It can only start to climb once some offspring lands on ground that is a little higher.
        </Predict>
        <WhenNear minHeight={560}><ClimbFigure /></WhenNear>
        <p>
          On a slope the same process climbs quickly, and near the top it gathers there. Larger mutations cross flat ground
          sooner, but they also throw the offspring of good walkers off the ridge: compare the population’s average with
          its best.
        </p>
      </Section>

      <Section id="phases" n={3} title="Waiting, then climbing">
        <p>
          Two numbers can be mapped. A three-neuron walker with no sensor has 15, and its good regions are far harder to come across. Seys and
          Beer (2004) followed such searches and found that they go through two phases. First the search waits for a
          “breakthrough” individual, the first that really walks. Then it improves on it. Here are this site’s own searches.
        </p>
        <Predict question="Which size of mutation is best, small or large?"
          options={[{ label: 'small, throughout' }, { label: 'large, throughout' }, { label: 'large before the first walker, small after it', correct: true }]}>
          Large first, small after. With a mutation variance of 0.3, {waited(0.3)} of {RUNS.runs} searches find a first walker
          within {RUNS.gens} generations; with 0.003, only {waited(0.003)} do. Once they have one, the small and medium
          mutations climb faster and the largest slowest.
        </Predict>
        <WhenNear minHeight={420}><PhasesFigure /></WhenNear>
        <p>
          Seys and Beer reported the same two trends. While nobody walks, no circuit is better than another, so the best thing
          a population can do is scatter as widely as possible. Once somebody walks, the good ground is close by, and large
          jumps mostly miss it.
        </p>
        <p>
          The wait can be shortened by knowing something about the circuits. On{' '}
          <a href="#/explore/ctrnn-maps">Two-neuron parameter space</a>, rhythms cluster around the <i>center-crossing</i>{' '}
          circuits, whose biases put every neuron in the middle of its range. Boonyanit Mathayomchan and Beer (2002) started
          their searches from such circuits, and found rhythms much sooner. Tick the box in the figure to do the same.
        </p>
      </Section>

      <Section id="families" n={4} title="Ten good walkers">
        <p>
          Different searches find different circuits. When Hillel Chiel, Beer and John Gallagher (1999) compared their ten best
          three-neuron walkers, the speeds differed by less than 2%, while the wiring and the neurons’ own properties varied
          widely. The ten here, each from a search of its own, are within {Math.round(100 * (1 - TOP[9].speed / TOP[0].speed))}%
          of one another.
        </p>
        <Predict question="Average the ten walkers, number by number. How does the average circuit walk?"
          options={[{ label: 'about as well as they do' }, { label: 'better: their quirks cancel out' }, { label: 'it doesn’t', correct: true }]}>
          It makes one push and stops. Beer (2008) reports the same of his ten: circuits built by averaging them failed even to
          oscillate. The same has since been seen in detailed models of a real circuit, the lobster’s stomach rhythm.
        </Predict>
        <WhenNear minHeight={760}><BlendFigure /></WhenNear>
        <p>
          The squares explain it. The ten fall into two families. Blend two walkers of the same family and the circuit
          in between walks too: they stand on the same ridge, however far apart their numbers. Blend across families and the way leads down
          to the shelf and up again on the other side. One pair bridges them: G, of the second family, also blends with
          I, of the first. The average of all ten lies in the valley.
        </p>
        <Aside title="Why this matters for real circuits">
          <p>
            If animals’ circuits vary in the same way, then averaging measurements over many animals can describe a circuit
            that no animal has and that would not work if one did. Mark Goldman and colleagues (2001) showed how sets
            of very different channel strengths give a model neuron the same activity, and which directions of change
            matter to it. That is why Beer’s group analyzes one evolved circuit at a time, and then asks what the
            others have in common with it.
          </p>
        </Aside>
      </Section>

      <Section id="asked" n={5} title="What was asked for">
        <p>
          The score was speed and nothing else. It never mentioned steps, a rhythm, or lifting a foot; those came from the leg, which
          moves forward only if they happen. The leg also sets the limit. Driven by a controller that always knows where the leg
          is and does the best thing at once, this body reaches {CEILING.toFixed(3)}. The best evolved walker here reaches{' '}
          {TOP[0].speed.toFixed(3)} with three neurons and no sensor.
        </p>
        <p>
          “Animals are evolved, not designed”, Beer (2008) writes, and so nothing guarantees that their insides are arranged
          in a way we would find easy to understand. Evolving model agents is a way to
          get circuits that share this trait and yet can be opened up completely. It is not a model of how animals evolved.
          Here someone chose the task, the score and the ranges; in nature nothing scores an animal, and what counts as doing
          well comes from having to stay alive (see <a href="#/explore/viability">Precarious and viable</a>).
        </p>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>Random three-neuron circuits almost never walk: most don’t move, and many make one push and stop.</li>
            <li>The speeds of all walkers form a landscape, with dead ground, a shelf and a ridge with cliffs, shaped by the neuron and the leg together.</li>
            <li>A population that is scored, selected and mutated climbs slopes it can’t see, and drifts where all scores are equal.</li>
            <li>A search waits for its first walker and then improves on it. Large mutations shorten the wait, small ones speed the climb, and starting from center-crossing circuits nearly removes the wait.</li>
            <li>Equally good walkers can be very different circuits, and the average of ten good ones can’t walk.</li>
          </ul>
        </div>
        <p>
          To run a search yourself and watch it generation by generation, open the{' '}
          <a href={hashFor('walker')}>locomotion lab</a>.
        </p>
        <Aside title="This site’s choices">
          The walkers are the site’s port of Beer’s one-legged agent, scored by average speed over 220 time units from one starting
          position, and the search is the site’s port of his TSearch (rank selection, no crossover, 2% of each population
          kept). The map fixes the one-neuron walker’s time constant at 5. A first walker is one faster than 0.2; one push
          gives 0.125. The searches after the first walker all continue the populations found at a variance of 0.3; the ten
          walkers are the fastest after 300 more generations at 0.05. Blending is this site’s way of showing Beer’s failure
          of averaging, and the two families are a finding about these ten, not his.
        </Aside>
        <Sources ids={['beer2008', 'chiel1999', 'seys2004']} more={['beer2010', 'mathayomchan2002', 'goldman2001', 'beer1999']}>
          <p>
            Seys and Beer (2004) and Beer (2010) were read only as abstracts. Mathayomchan and Beer (2002) and Goldman and
            colleagues (2001) are described from Beer’s (2008) account of them and their abstracts. The searches,
            the map and the blends were computed for this page (scripts/evolution-search.ts) and are checked in the site’s tests.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
