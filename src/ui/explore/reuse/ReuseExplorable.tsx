// "One network, three jobs": neural reuse in a feed-forward network evolved to swing up a pendulum, balance a pole and walk
// on one leg, after Benson, Candadai & Izquierdo (2020). The model is this site's own implementation and the networks are
// ones it evolved; that the answer depends on the value a silenced unit is held at is this site's finding on them.
// Numbers checked in tests/reuse.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { ClampFigure, GuessFigure, ManyFigure, SilenceFigure, TasksFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Three jobs, one network' },
  { id: 'silence', title: 'Silence a unit' },
  { id: 'clamp', title: 'Held at what value?' },
  { id: 'guess', title: 'Guessing from activity' },
  { id: 'many', title: 'Many networks' },
  { id: 'summary', title: 'What you built' },
];

export function ReuseExplorable() {
  return (
    <Article id="reuse" sections={sections}>
      <Section id="hook" n={0} title="Three jobs, one network">
        <p className="xp-lede">
          If one network does three jobs, does each of its neurons have a job of its own? Brain areas named for one
          function keep turning up in others: an area known for language is also active in tasks that involve no
          language at all. One reading is that the areas were drawn wrongly. Another, which Michael Anderson (2010)
          called neural reuse, is that the same pieces of circuitry are put to work in many tasks. In a brain it is hard to tell these apart. In a small evolved network every
          unit can be silenced, one at a time, and the task run again.
        </p>
        <p>
          Lauren Benson, Madhavun Candadai and Eduardo Izquierdo (2020) evolved one network to do three control tasks
          that have nothing to do with each other: swing a pendulum up and hold it there, balance a pole on a moving
          cart, and walk on one leg. The network has ten inputs (three from the pendulum, four from the cart and pole,
          three from the leg), two layers of five hidden units that all three tasks share, and five outputs. Only one
          body is attached at a time, and the other two bodies’ inputs read zero.
        </p>
        <WhenNear minHeight={330}><TasksFigure /></WhenNear>
        <p>
          One thing sets this network apart from the circuits on most of this site’s pages. It is feed-forward: activity
          passes from inputs to outputs and nothing is fed back, so the network has no state of its own. The same inputs
          always give the same outputs. In Beer’s terms it is a reactive agent, the kind met on the{' '}
          <a href="#/explore/reactive">Reactive and dynamical agents</a> page, and whatever dynamics there are live in the three
          bodies. That makes the question of this page a clean one. With no state to follow through time, taking the
          network apart can only mean asking which units each task needs.
        </p>
      </Section>

      <Section id="silence" n={1} title="Silence a unit">
        <p>
          The direct way to ask is the neurologist’s: remove a unit and see what breaks. Here, hold one hidden unit at
          zero for a whole trial and score the task again. A task <i>needs</i> a unit if less than 85% of its score is
          left, the line the paper draws.
        </p>
        <Predict question="Ten hidden units, three unrelated tasks. How many of the ten does more than one task need?"
          options={[{ label: 'none: each task has its own' }, { label: 'some: about four', correct: true }, { label: 'all ten' }]}>
          Four in this network, held at zero. Two more are needed by one task only, and four by none.
        </Predict>
        <WhenNear minHeight={560}><SilenceFigure /></WhenNear>
        <p>
          So the answer to the opening question is no, at least here. Evolution was free to give each task its own
          units and did not. Three of the ten are needed by all three tasks. That is what Benson and colleagues
          found too, across 25 networks: more units were reused than specialized.
        </p>
        <p>
          Look also at the four units no task needs. Three of them are nearly silent in every task: the network has
          more units than it uses. The fourth, unit 8, is busy during one task that gets on perfectly well without it.
          Keep that unit in mind for the section on guessing from activity.
        </p>
      </Section>

      <Section id="clamp" n={2} title="Held at what value?">
        <p>
          Holding a unit at zero is one choice, and it is not an innocent one. A unit that is normally busy and is
          suddenly held at zero has had two things done to it. Its <i>information</i> is gone: it no longer changes
          with the input. And its <i>level</i> has changed: every unit downstream now receives a different steady push.
          The task might fail from either.
        </p>
        <p>
          The paper’s answer is the <i>information lesion</i>: hold the unit at a constant, but choose the constant by
          trying every value in the unit’s range. That removes the information whatever value is chosen. Which value to
          report is then a second choice.
        </p>
        <Predict question="Hold a unit at the value that hurts each task least, or at the value that hurts each most. How different can the two counts of reused units be?"
          options={[{ label: 'about the same: a needed unit is needed' }, { label: 'three against nine, of ten', correct: true }]}>
          Three against nine in this network. Whether it “is full of reuse” depends on the value a silenced unit is held
          at.
        </Predict>
        <WhenNear minHeight={560}><ClampFigure /></WhenNear>
        <p>
          Unit 3 shows the two extremes. It is nearly silent in every task, and held anywhere near there, no task
          minds. Held at the top of its range, two tasks fail: the unit has been turned into a loud constant signal
          that the rest of the network never met during evolution. A harsh value measures how much damage a unit <i>can</i> do, and nearly any unit
          can do a lot. A kind value measures what the task loses when only the unit’s information is taken away.
          Units 1 and 7 pass that stricter test for all three tasks: their curves never rise above the line.
        </p>
        <p>
          The lesson is a general one about lesions, in networks and in brains. “This task needs this unit” is a
          statement about the unit <i>and</i> about what replaced it.
        </p>
      </Section>

      <Section id="guess" n={3} title="Guessing from activity">
        <p>
          In an animal you usually cannot silence one neuron and rerun the behavior. You can record. So the paper asks
          how well two measures of recorded activity predict what the lesions show. The first is how much a unit’s
          activity <b>varies</b> during a task. The second is the <b>mutual information</b> between the task’s inputs
          and the unit’s activity, the measure used on the <a href="#/explore/infodyn">Two lenses on one agent</a> page.
        </p>
        <p>
          In this network the second has a simple form. With no state, a unit’s activity is a function of the current
          input, so everything about the activity is information about the input. The mutual information is just the
          entropy of the unit’s activity: how spread out its values are.
        </p>
        <WhenNear minHeight={420}><GuessFigure /></WhenNear>
        <p>
          Both guesses agree with the test on about seven cells in ten in this network. That sounds respectable until
          it is set beside a guess that uses no recording at all. Say that no task needs any unit, and you are right on
          two cells in three, because most cells are empty. Across the nine networks the guess from variance averages
          21.6 cells of 30, the guess from information 20.1, and the blanket “no” 20.0.
        </p>
        <p>
          The errors go mostly one way: the guess says needed and the lesion says not. Two things produce them. Unit 8
          really is busy during the pendulum task, which gets on without it. And units 3, 4 and 10, nearly silent
          everywhere, flicker a little in the pendulum task; scaled by the unit’s own largest, a flicker looks as busy
          as anything. Scaling by the largest in the whole network instead does no better. Activity shows that a unit
          is driven by a task’s inputs. It cannot show that anything downstream is listening.
        </p>
        <p>
          The paper found mutual information the better guide of the two. On this site’s networks it is no better
          than variance, which may be because here it reduces to a second measure of spread. On either set of networks
          the practical lesson is the same: a recording narrows down where to look, and only an intervention settles
          what a unit is for.
        </p>
      </Section>

      <Section id="many" n={4} title="Many networks">
        <p>
          One network is an anecdote. The paper’s strongest move is to evolve many and count. This site evolved nine
          that do all three tasks.
        </p>
        <WhenNear minHeight={360}><ManyFigure /></WhenNear>
        <p>
          Held at the kindest value, the networks have about three reused units each, about three specialists and
          about four that no task needs. Held at the harshest, nearly every unit in every network is needed by two or
          three tasks. Held at zero or at the mean, they fall in between. Reuse is there under every choice. How much of
          it there is depends on the choice.
        </p>
        <Aside title="This site’s choices">
          <p>
            The authors’ code has no license, so none of it is here. The three bodies and the network are this site’s
            own implementation from the paper and from the standard equations of the tasks, and the networks are its
            own: of the first 32 searches, 9 found a network that does all three tasks, and the rest stayed stuck on
            one that fails a task. The paper ran 100 searches and kept 25 networks. This page scores each
            task from 9 starting conditions.
          </p>
          <p>
            The paper describes the value of an information lesion in two ways: in its methods, the value with the
            most impact on performance, and in its results, the fixed value that leaves performance highest. This page
            shows both and does not say which the paper’s figures use. “Needs” is the paper’s line of 85%; a guess from
            activity counts a unit as needed above 15% of its largest value over the tasks, as in the paper.
          </p>
        </Aside>
      </Section>

      <Section id="summary" n={5} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>One feed-forward network of ten hidden units swings up a pendulum, balances a pole and walks on one leg. It has no state: the dynamics are in the bodies.</li>
            <li>Silencing units one at a time shows that the tasks share units. Some units are needed by all three, some by one, some by none.</li>
            <li>A silenced unit has lost its information and has also been moved to a new level. Holding it at the kindest value tests the first alone; in one network that gives three reused units, and holding at the harshest gives nine.</li>
            <li>Activity alone (variance, or mutual information with the input) agrees with the lesions on about seven cells in ten, hardly more than guessing that nothing is needed, and errs toward calling active units needed.</li>
            <li>Across nine evolved networks reuse appears under every way of silencing, and its amount depends on the way.</li>
          </ul>
        </div>
        <p>
          Next: <a href="#/explore/pid">Partial information</a> asks what two units tell about one thing together that
          neither tells alone. For one circuit doing several jobs <i>with</i> a state of its own, see{' '}
          <a href="#/explore/onecircuit">Several behaviors, one circuit</a>.
        </p>
        <Sources ids={['benson2020']} more={['anderson2010', 'beer2023']} />
      </Section>
    </Article>
  );
}
