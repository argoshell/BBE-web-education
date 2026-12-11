// Design for a Brain, part 1: chapters 1-3 of W. Ross Ashby's book (2nd edition, 1960). The problem of a machine
// that gets better, and the language he builds to state it: variables, states, lines of behaviour, fields,
// state-determined systems, organism and environment as one system, essential variables and survival.

import { useCallback, useState } from 'react';
import { TABLE_2_15_1, TABLE_3_5_1 } from '../../../../sim/analysis/ashby';
import { Article, Section, type SectionInfo } from '../../Article';
import { Aside, Goal, Predict, WhenNear } from '../../widgets';
import { BOOK } from '../book';
import { BookFigure } from '../BookFigure';
import { CabFigure, FieldFigure, MicroscopeFigure, PendulumFigure, StateDeterminedFigure, TableLineFigure } from './figures';
import { BicycleFigure, BicycleGoals, LegsFigure, SurvivalFigure } from './figures3';

const sections: SectionInfo[] = [
  { id: 'better', title: 'Getting better at something' },
  { id: 'right', title: 'Right, relative to what?' },
  { id: 'dials', title: 'Dials and states' },
  { id: 'point', title: 'One point, moving' },
  { id: 'field', title: 'The field' },
  { id: 'determined', title: 'State-determined' },
  { id: 'organism', title: 'Organism as machine' },
  { id: 'loop', title: 'One system, with a loop' },
  { id: 'survival', title: 'Survival' },
];

export function AshbyPart1() {
  const [fieldLines, setFieldLines] = useState(0);
  const [fellOpen, setFellOpen] = useState(false);
  const [held, setHeld] = useState(false);
  const [survival, setSurvival] = useState({ stay: 0, leave: 0 });
  const onFallOpen = useCallback(() => setFellOpen(true), []);
  const onHeld = useCallback(() => setHeld(true), []);
  const onSurvival = useCallback((stay: number, leave: number) => setSurvival((s) => (s.stay === stay && s.leave === leave ? s : { stay, leave })), []);
  const T = TABLE_3_5_1;

  return (
    <Article title="Design for a Brain, part 1: behaviour as a line" kicker="Explorable explanation · W. Ross Ashby's Design for a Brain, chapters 1–3" sections={sections}>
      <Section id="better" n={0} title="Getting better at something">
        <p className="xp-lede">
          Look down a microscope for the first time and try to bring a speck to the middle of the view. Your hand goes the
          wrong way: the instrument shows everything turned around, so the slide has to be pushed toward the side where the
          speck appears. Try it five times.
        </p>
        <MicroscopeFigure />
        <p>
          Most people's times fall. Nothing on this page changed between your first try and your last. You did.
        </p>
        <p>
          W. Ross Ashby, an English psychiatrist, opens <i>Design for a Brain</i> with cases like this one (the microscope
          is his, S. 1/4) and picks out the feature he wants explained (S. 1/5): behaviour that is learned does not merely
          change, it usually changes for the better. A child who has been burned keeps away from the fire afterwards; the
          child does not learn to reach it sooner. What kind of machine does that?
        </p>
        <p>
          He means the question literally. His ground rules (S. 1/10, 1/11) are that the brain is an organ shaped by
          natural selection as a means to survival, and that it is made of ordinary matter: each part does only what its
          own condition and its immediate surroundings make it do. No part may be credited with knowing what the whole is
          for.
        </p>
        <Aside title="About these pages">
          <p>
            This is the first of three pages that walk through the first nine chapters of the second edition (1960), up
            to the Homeostat and the idea Ashby called ultrastability. References such as S. 2/15 are his own numbering:
            chapter 2, section 15. The figures you can handle are ours, built from his descriptions; where he printed a
            figure of his own, a line under ours opens it, cropped from{' '}
            <a href={BOOK.scan} target="_blank" rel="noreferrer">the Internet Archive's scan of the book</a>. Where he
            gives no equations we have supplied ordinary ones and say so.
          </p>
        </Aside>
      </Section>

      <Section id="right" n={1} title="Right, relative to what?">
        <p>
          The obvious design is a rule for each case. An engine-driver sees a red signal and closes the throttle, sees
          green and opens it. Two chains of nerve cells, one from each colour to its own movement of the arm, would do
          (S. 1/8).
        </p>
        <Predict question="The driver crosses to the other side of the cab. The signal turns red, and the arm makes the movement that has always been right at red. What does the throttle do?"
          options={[{ label: 'It closes, as before' }, { label: 'It opens', correct: true }, { label: 'It stays where it is' }]}>
          The lever is now on the driver's other side, so drawing the hand in pushes the lever the other way. The train
          speeds up at a red signal.
        </Predict>
        <CabFigure />
        <p>
          The arm did exactly what it did before. What changed was everything around it. Ashby's conclusion (S. 1/8) is
          that no movement, and so no activity of any nerve cell, is right in itself. It is right or wrong only in relation
          to what the other parts are doing, as they are in relation to it. "Better" therefore cannot be handed to the
          parts one at a time. The parts have to come to fit one another, and the question becomes what kind of machine
          can bring its own parts into co-ordination.
        </p>
        <p>
          He keeps one plain case in view for the whole book (S. 1/17). A kitten meeting a fire for the first time may walk
          into it, spit at it, dab at a coal, or stalk it. A grown cat sits where the warmth is moderate, moves nearer as
          the fire burns low, and jumps away from a coal that falls out. The problem has two parts: what has changed in the
          cat, and why should a change of that kind be a change for the better?
        </p>
        <p>
          Before he can answer, he needs a way to say exactly what a machine does without saying what it is made of. That
          is his chapter 2, and most of this page.
        </p>
      </Section>

      <Section id="dials" n={2} title="Dials and states">
        <p>
          Ashby begins with what an experimenter can write down (S. 2/3). A <b>variable</b> is anything whose value could
          be shown, moment by moment, by a pointer on a dial. A <b>system</b> is not the object on the bench: it is the
          list of variables the observer has chosen to record (S. 2/4), and a real object offers endless lists. A{' '}
          <b>state</b> of the system is the set of readings on all its dials at one instant (S. 2/6).
        </p>
        <p>
          He allows himself one basic experiment, the <b>primary operation</b> (S. 2/8): put the system in a state of your
          choosing, let a unit of time pass, and note the state it has moved to. Do it again from there, and again, and you
          have a <b>line of behaviour</b> (S. 2/11): the states the system passed through, in order, with the times between.
        </p>
        <p>
          A line of behaviour can be kept as a table, which Ashby prefers because a table holds the observations and
          nothing more (S. 2/12). It can also be drawn, in a way that will carry the rest of the book (S. 2/13). Use the
          variables as the axes. A state is then a point, called the representative point, and a line of behaviour is the
          path that point takes. He calls the space <b>phase-space</b>.
        </p>
        <TableLineFigure />
        <BookFigure id="2/13/1" />
        <BookFigure id="2/12/1">
          A record of the more usual kind, each variable against time. The four values at any instant are one state, and
          the four traces together are one line of behaviour.
        </BookFigure>
      </Section>

      <Section id="point" n={3} title="One point, moving">
        <p>
          Here is a machine with two dials: a pendulum 40 cm long, with one dial for its angle from the vertical and one
          for how fast that angle is changing. It is the example Ashby uses himself (S. 2/15).
        </p>
        <Predict question="The pendulum is let go from rest, well out to one side. In a plane with the angle across and the angular velocity up, what path does its state trace?"
          options={[{ label: 'A straight line, back and forth' }, { label: 'A closed loop', correct: true }, { label: 'A wave' }]}>
          At each end of a swing the angle is at its largest and the velocity is zero; at the bottom the angle is zero and
          the velocity is at its largest. The point goes round and round, once for each swing there and back. (This
          pendulum has no friction.)
        </Predict>
        <WhenNear minHeight={420}><PendulumFigure /></WhenNear>
        <p>
          The panel <i>Each variable against time</i> is the familiar kind of record. The panel <i>Phase-space</i> holds
          the same facts with time folded in: it survives only as the strokes across the path. What is gained is that
          everything the machine is doing at one moment is a single point, and everything it did is a single curve. A
          machine with twenty dials would need twenty traces, but still one point and one curve, even though a space of
          twenty dimensions cannot be drawn.
        </p>
      </Section>

      <Section id="field" n={4} title="The field">
        <p>
          One line of behaviour says what the machine did once. Ashby wants what it does. So the primary operation is
          repeated from many different states, with the surrounding conditions kept the same, and all the lines are
          collected in one phase-space. He calls the result the system's <b>field</b> (S. 2/14).
        </p>
        <WhenNear minHeight={420}><FieldFigure onCount={setFieldLines} /></WhenNear>
        <Goal done={fieldLines >= 8}>Run at least eight experiments, some starting at rest and some with a velocity.</Goal>
        <BookFigure id="2/15/1">
          Ashby drew three gentle swings. Our field runs further out, to swings wide enough to carry the pendulum over the
          top.
        </BookFigure>
        <BookFigure id="2/14/1">
          A field from living animals: dogs that had been severely bled and were then kept on a standard diet. Each line is
          a recovery, body weight against the haemoglobin in the blood.
        </BookFigure>
        <p>
          Two things make the field the central object of the book (S. 2/14). It is built from observations only, so two
          observers can agree on it. And it replaces the loose phrase "how this machine behaves" with one fixed thing that
          can be set beside another machine's, or beside the same machine's after it has changed. When Ashby later says
          that a brain has learned, he will mean that a field has been replaced by a different field.
        </p>
      </Section>

      <Section id="determined" n={5} title="Does this state fix the next?">
        <p>
          Look back at the field you drew. However many lines you add, no two of them cross.
        </p>
        <Predict question="A pendulum is 20° from the vertical. A twentieth of a second from now, will its angle be larger or smaller?"
          options={[{ label: 'Larger' }, { label: 'Smaller' }, { label: 'The angle alone does not say', correct: true }]}>
          It depends on which way the pendulum is moving, and how fast. A system that records only the angle does not
          contain enough to say what it will do next.
        </Predict>
        <WhenNear minHeight={420}><StateDeterminedFigure /></WhenNear>
        <p>
          This is Ashby's test for whether a list of variables hangs together as a machine (S. 2/15). A system is{' '}
          <b>state-determined</b> if, with the surrounding conditions fixed, a given state is always followed by the same
          next state. In its field, then, only one line of behaviour passes through each point: lines may run together,
          but they cannot cross, because at a crossing the state would have two futures. Leave out a variable that
          matters and the behaviour looks capricious; put it back and the caprice goes.
        </p>
        <p>He gives a short record of a system that fails the test (Table 2/15/1). Two lines of behaviour were observed:</p>
        <div className="xp-record-wrap">
          <table className="xp-record">
            <tbody>
              <tr><th scope="row">Time (s)</th>{[0, 0.1, 0.2, 0.3].map((t) => <td key={t}>{t}</td>)}</tr>
              {TABLE_2_15_1.map((l, k) => [
                <tr key={`x${k}`}><th scope="row">Line {k + 1}: x</th>{l.x.map((v, i) => <td key={i}>{v}</td>)}</tr>,
                <tr key={`y${k}`}><th scope="row">Line {k + 1}: y</th>{l.y.map((v, i) => <td key={i}>{v.toFixed(1)}</td>)}</tr>,
              ])}
            </tbody>
          </table>
        </div>
        <p>
          The state x = 0, y = 2.0 occurs in both. In the first line it is followed by x = 0.2, y = 2.1; in the second by
          x = 0.1, y = 1.8. Knowing x and y is not enough to know what comes next, so something that matters is not on
          the list.
        </p>
        <BookFigure id="2/15/2">
          A field of a system that is not state-determined: lines of behaviour cross at C.
        </BookFigure>
        <p>
          Science, Ashby remarks, always looks for the state-determined (S. 2/16): the working rule is that any list of
          variables can be enlarged until it becomes one. From here on, "machine" means a state-determined system.
        </p>
      </Section>

      <Section id="organism" n={6} title="The organism as a machine">
        <p>
          Chapter 3 turns the method on living things. The first question is whether behaviour can be put on dials at
          all (S. 3/2 to 3/4). Positions, joint angles, tensions, rates of secretion, pulse and temperature plainly can.
          Events can too: a light switched on is a variable that was at zero until then. And what one dial cannot
          express, several together often can. As an example he prints four angles of a man's legs, taken from a film,
          every tenth of a second (Table 3/5/1): w and x are the right and left thighs' angles from the vertical, y and
          z the angles at the right and left knees.
        </p>
        <div className="xp-record-wrap">
          <table className="xp-record">
            <tbody>
              <tr><th scope="row">Time (s)</th>{T.w.map((_, k) => <td key={k}>{(k * T.dt).toFixed(1)}</td>)}</tr>
              {(['w', 'x', 'y', 'z'] as const).map((r) => <tr key={r}><th scope="row">{r}</th>{T[r].map((v, k) => <td key={k}>{v}</td>)}</tr>)}
            </tbody>
          </table>
        </div>
        <Predict question="Ashby leaves the reader to recognise the activity from the numbers. The man moves forward with his body upright. What is he doing?"
          options={[{ label: 'Walking' }, { label: 'Running', correct: true }, { label: 'Climbing stairs' }, { label: 'Pedalling a bicycle' }]}>
          Ashby never says, so this is our reading. Drawn from his numbers, each knee comes up high in front and each foot
          kicks up behind, the foot under the body moves back at about three metres a second for a man with legs 90 cm
          long, and twice in each cycle neither foot is as low as a straight leg reaches: he is off the ground. Play
          the figure and judge for yourself.
        </Predict>
        <WhenNear minHeight={380}><LegsFigure /></WhenNear>
        <p>
          Four numbers at each instant were enough to hold a run. The state of this system is those four numbers, and the
          run is one line of behaviour in a space of four dimensions: a closed loop, travelled once every 0.8 s.
        </p>
        <p>
          His other example (S. 3/5) is a dog losing blood, with three dials: the flow of blood through a great vein,
          through the muscles of a leg, and through the gut. Plotted as one line in a space of three dimensions, the way
          the animal responds is the direction the line takes. A line that set off in another direction would be a
          different pattern of response.
        </p>
        <BookFigure id="3/5/1" />
        <BookFigure id="3/5/2">The same record as one line of behaviour.</BookFigure>
      </Section>

      <Section id="loop" n={7} title="Organism and environment are one system">
        <p>
          A nervous system on a laboratory bench can be made state-determined by isolating it. A free-living animal
          cannot be isolated from its surroundings, and Ashby does not try. He defines the <b>environment</b> by what it
          does (S. 3/8): the variables whose changes affect the organism, together with the variables the organism's
          behaviour changes. Then he treats organism and environment as a single state-determined system (S. 3/9).
        </p>
        <p>
          His example is a rider balancing on a bicycle (S. 3/10). Follow one disturbance round. The hand turns the front
          wheel; the points where the wheels touch the road move sideways; the rider's weight is no longer over them; the
          rider begins to fall; the organs of balance report it; and in a trained rider the nervous system moves the hand
          to push the wheel back. Rider acts on bicycle and bicycle acts on rider. Ashby gives the chain of causes and no
          equations, so the bicycle here is the simplest textbook one, with a rider who steers toward the fall.
        </p>
        <WhenNear minHeight={460}><BicycleFigure onFallOpen={onFallOpen} onHeld={onHeld} /></WhenNear>
        <BicycleGoals fellOpen={fellOpen} held={held} />
        <p>
          When each of two parts acts on the other, the system has <b>feedback</b> (S. 3/11). The balancing is not in the
          rider, who falls with the hands tied, and not in the bicycle, which falls alone. It is a property of the two
          joined in a loop. The loop also has to be the right way round: set the steering below zero and the same hands,
          moving just as readily, throw the rider off faster than no steering at all. That is the engine-driver's cab
          again.
        </p>
        <p>
          Most laboratory preparations are arranged to have no such loop, Ashby notes, which is convenient for analysis
          and unlike life. Where behaviour looks one-way, cutting the return path often shows it was not. Walking is
          wrecked by a disease that destroys the sensations coming back from the legs and leaves the nerves to the muscles
          intact.
        </p>
        <Aside title="Where does the organism end?">
          <p>
            If organism and environment are one system, the line between them is partly a matter of convenience
            (S. 3/12). A mechanic with an artificial arm, a sculptor with a chisel: the arm and the chisel can be counted
            on either side. So can the bones of the hand that holds the chisel. Ashby uses this freedom later, when he
            treats one part of the brain as the environment of another. From here on "the system" means organism and
            environment together, and a property shown for the whole is not thereby a property of the nervous system.
          </p>
        </Aside>
      </Section>

      <Section id="survival" n={8} title="Survival is a line that stays inside">
        <p>
          One thing is still missing: what "better" is measured against. Ashby takes the biologist's answer, survival,
          and puts it in the terms built so far (S. 3/14). For an animal to stay alive, certain variables must stay
          within limits: the oxygen in the blood, the pressure of the blood, the temperature of the body. He calls them
          the <b>essential variables</b>. They can be found by experiment: displace most variables and the displacement
          dies away; displace an essential variable far enough and the others follow it, until the machine has become
          something else.
        </p>
        <p>
          Survival then needs no talk of life or purpose. In his words, "it occurs when a line of behaviour takes no
          essential variable outside given limits" (S. 3/15). For the bicycle and rider, let the lean stand in for an
          essential variable. To draw the whole field in a plane the hands here follow the rider's intention at once,
          which leaves two variables: the lean and how fast it is changing.
        </p>
        <WhenNear minHeight={420}><SurvivalFigure onCount={onSurvival} /></WhenNear>
        <Goal done={survival.stay >= 3 && survival.leave >= 1}>Find at least three states from which the system survives and one from which it does not.</Goal>
        <p>
          Now untick <i>the rider feels the lean</i>. The limits have not moved and the bicycle is the same, but the field
          is a different field, and every line in it leaves. Whether an animal survives is a fact about the field of the
          whole system, organism and environment together, and where its lines go.
        </p>
        <div className="xp-summary">
          <h3>What Ashby has built by the end of chapter 3</h3>
          <ul>
            <li>Learned behaviour changes for the better, and "better" cannot be defined for one part alone: the parts must come to fit each other.</li>
            <li>A system is a list of variables; its state is their values at one instant; a line of behaviour is the path of that state through phase-space.</li>
            <li>A field is all the lines of behaviour from all starting states: one object that stands for what the machine does.</li>
            <li>In a state-determined system each state has one successor, so lines in the field never cross.</li>
            <li>Organism and environment act on each other and are treated as one system, with feedback.</li>
            <li>Survival is a line of behaviour that keeps the essential variables within their limits.</li>
          </ul>
        </div>
        <p>
          The kitten's problem can now be put more sharply. The kitten and the fire form one system. Its first fields
          send lines of behaviour outside the limits; the cat's field keeps them in. Chapters 4 and 5, in part 2, give
          the property that separates the two kinds of field its name: stability.
        </p>
        <p className="muted small">
          W. Ross Ashby (1960), <i>Design for a Brain: The Origin of Adaptive Behaviour</i>, 2nd edition, Chapman &amp;
          Hall, chapters 1–3. The scanned copy is{' '}
          <a href={BOOK.scan} target="_blank" rel="noreferrer">at the Internet Archive</a> (MBLWHOI Library; no known
          copyright restrictions). The pendulum, the bicycle and the stick figure's proportions are ours; the tables and
          the figures shown as "Ashby's original" are his.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
