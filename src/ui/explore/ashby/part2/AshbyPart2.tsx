// Design for a Brain, part 2: chapters 4 and 5 of W. Ross Ashby's book (2nd edition, 1960). Stability as a property
// of a region of a field, the diagram of immediate effects, feedback and its polarity, goal-seeking, stability as a
// property of the whole; then adaptation as stability: homeostasis, the cat by the fire, and the problem restated.

import { useCallback, useState } from 'react';
import { Article, Section, type SectionInfo } from '../../Article';
import { Aside, Goal, Predict, WhenNear } from '../../widgets';
import { BOOK } from '../book';
import { BookFigure } from '../BookFigure';
import { ArrowsFigure, CubeFigure, GovernorFigure, JoinFigure, RegionFigure, ThermostatFigure } from './figures4';
import { BodyFigure, FireFigure, RoundaboutFigure } from './figures5';

const sections: SectionInfo[] = [
  { id: 'ball', title: 'A ball on a slope' },
  { id: 'cube', title: "The cube's field" },
  { id: 'arrows', title: 'Who acts on whom?' },
  { id: 'feedback', title: 'Round the ring' },
  { id: 'goal', title: 'Seeking a goal' },
  { id: 'whole', title: 'Parts and whole' },
  { id: 'homeostasis', title: 'Homeostasis' },
  { id: 'cat', title: 'The cat by the fire' },
  { id: 'roundabout', title: 'The long way home' },
  { id: 'problem', title: 'The problem, restated' },
];

type Flags = Record<string, boolean>;

export function AshbyPart2() {
  // Things the reader has made happen, for the goals
  const [seen, setSeen] = useState<Flags>({});
  const mark = useCallback((k: string) => setSeen((s) => (s[k] ? s : { ...s, [k]: true })), []);
  const [cube, setCube] = useState({ rest: 0, over: 0 });
  const [pairs, setPairs] = useState(0);
  const [roundabout, setRoundabout] = useState(0);
  const onRegion = useCallback((v: { stable: boolean; ridge: boolean }) => { if (v.stable) mark('region'); if (v.stable && v.ridge) mark('ridge'); }, [mark]);
  const onCube = useCallback((rest: number, over: number) => setCube((c) => (c.rest === rest && c.over === over ? c : { rest, over })), []);
  const onJoin = useCallback((v: { unstable: boolean; strongStable: boolean }) => { if (v.unstable) mark('join-unstable'); if (v.strongStable) mark('join-strong'); }, [mark]);

  return (
    <Article title="Design for a Brain, part 2: stability and adaptation" kicker="Explorable explanation · W. Ross Ashby's Design for a Brain, chapters 4–5" sections={sections}>
      <Section id="ball" n={0} title="Is the ball stable?">
        <p className="xp-lede">
          A ball is rolling down the side of a ridge toward the hollow beside it. Someone photographs it half-way down
          and asks whether the ball is stable.
        </p>
        <Predict question="Is the ball in the photograph stable?"
          options={[{ label: 'No: it is rolling away from where it was' }, { label: 'Yes: it is on its way to rest' }, { label: 'The question cannot be answered as it stands', correct: true }]}>
          Both of the first two answers can be defended, and Ashby takes that as a sign that the question is wrong
          (S. 4/3). Stability is not a property of the ball.
        </Predict>
        <p>
          <a href="#/explore/ashby1">Part 1</a> ended by promising a name for what separates a field that keeps its lines
          of behaviour within limits from one that does not. The name is stability, and Ashby begins chapter 4 by
          rebuilding the word from the field, because it was in loose use. Leave the ball and consider the surface. With
          enough friction that the ball never coasts, its distance across the surface is a state-determined system of
          one variable, and that system has a field.
        </p>
        <RegionFigure onVerdict={onRegion} />
        <Goal done={!!seen.region}>Move the two ends until the marked region is a stable one.</Goal>
        <Goal done={!!seen.ridge}>Now find a stable region that has a ridge inside it.</Goal>
        <p>
          Put down exactly at the bottom of a trough, A, or exactly on the top of a ridge, B, the ball stays where it is.
          Ashby calls any such state a <b>state of equilibrium</b> (S. 4/4): the state it moves to is itself. That says
          nothing about the lines of behaviour nearby, which run in to A from both sides and away from B on both sides.
        </p>
        <p>
          Stability he defines for a region, not for a state (S. 4/8). Mark out a region of the field. The region is{' '}
          <b>stable</b> if every line of behaviour that starts inside it stays inside it. A region around a trough passes.
          A region around a ridge fails, unless it is the ridge-top alone. And the second goal shows what the definition
          does not ask: the lines need not all end in one place. What matters is staying in. He puts the idea in
          practical terms (S. 4/7): after a displacement, a stable system's later movement can be given bounds. A
          thermostat set to 37 °C and displaced to 40° will stay between, say, 36° and 40°. One with a component fitted
          backwards has no bound short of the melting point of its solder.
        </p>
        <BookFigure id="4/3/1" />
        <Aside title="About these pages">
          <p>
            This is the second of three pages on the first nine chapters of the second edition (1960). References such
            as S. 4/8 are Ashby's own numbering: chapter 4, section 8. The figures you can handle are ours, built from
            his descriptions; where he printed a figure, a line under ours opens it, cropped from{' '}
            <a href={BOOK.scan} target="_blank" rel="noreferrer">the Internet Archive's scan of the book</a>. These two
            chapters contain no equations at all, so every system on this page is the simplest ordinary one that does
            what his text describes, and its numbers are ours.
          </p>
        </Aside>
      </Section>

      <Section id="cube" n={1} title="Stable, within what region?">
        <p>
          The textbook picture of stable equilibrium is a cube resting on one face, and it is the first example in
          Ashby's chapter (S. 4/1). As a system it has two variables (S. 4/5): the angle of the face to the ground, and
          the rate at which that angle is changing.
        </p>
        <Predict question="The cube is tilted up on one edge and let go from rest. For which tilts does it come back down on the face it started on?"
          options={[{ label: 'Any tilt at all' }, { label: 'Any tilt short of 45°', correct: true }, { label: 'Only tilts of a few degrees' }]}>
          At 45° its centre is exactly over the edge. Short of that it falls back; beyond it, the cube goes over on to
          the next face.
        </Predict>
        <WhenNear minHeight={440}><CubeFigure onCount={onCube} /></WhenNear>
        <Goal done={cube.rest >= 2 && cube.over >= 1}>Find a state from which the cube comes back to rest and one from which it goes over.</Goal>
        <p>
          So is the cube stable? Tick <i>fill in the field</i>. Around the centre the lines form ovals, and the region
          inside any one of them is stable: a line that starts inside stays inside. The whole field as drawn is not
          stable, because from some of its states the lines leave. Ashby's conclusion (S. 4/8) is that a system cannot
          in general be called stable or unstable without conditions. The field has to be named, and the region within
          it. Only when a field has a single state of equilibrium and every line runs to it may one say simply that the
          system is stable (S. 4/9).
        </p>
        <p>
          One object can even give two answers at once (S. 4/2). A square card balanced on its edge is unstable to a
          push at right angles to the edge and, in theory, stable to a push along it. What is stable or unstable is
          never the object. It is a region in the field of some chosen variables.
        </p>
        <BookFigure id="4/5/1">
          Ashby's field of the cube, with the cube drawn underneath at the matching tilts. His lines, like ours, reach
          the vertical axis as the face comes down and then run along it to the centre.
        </BookFigure>
        <BookFigure id="4/5/2">The card on its edge: displaced to A it returns to O; displaced to B it leaves.</BookFigure>
      </Section>

      <Section id="arrows" n={2} title="Who acts on whom?">
        <p>
          The cube has a fixed store of energy and runs down. Ashby cares more about systems that are supplied with
          energy freely, and his standing example is Watt's governor on a steam engine (S. 4/1). If the engine runs
          faster, the governor's weights fly further apart; as they part they close the throttle; less steam reaches the
          engine; the engine slows. Take three variables (S. 4/5): the speed of the engine, the distance between the
          weights, and the flow of steam.
        </p>
        <p>
          That description borrowed from knowing how governors are built. Ashby holds that the same facts can be had
          with the case shut, from the primary operation alone (S. 4/12). To find out whether A acts directly on B, hold
          every other variable fixed, start A at different values, and watch B. If what B does depends on where A was
          started, A has an <b>immediate effect</b> on B, written A → B. Then exchange the two and test again, and go on
          through every pair. The arrows together are the system's <b>diagram of immediate effects</b>.
        </p>
        <WhenNear minHeight={440}><ArrowsFigure onTested={setPairs} /></WhenNear>
        <Goal done={pairs >= 6}>Test all six pairs.</Goal>
        <p>
          Three of the six experiments find an effect, and the arrows close into a ring: speed → weights → steam →
          speed. The engine's speed acts on the weights. With the steam held fixed, the weights do nothing to the speed.
          (Ashby gives the ring and no equations. In ours each variable follows the one before it with a lag.)
        </p>
        <p>
          An arrow often corresponds to something that can be pointed at, a rod or a wire or a nerve. But what it
          records is a relation between two behaviours (S. 4/13). In 1888 Hertz had two pieces of apparatus with nothing
          material between them. Closing a switch in one made a spark jump in the other, and that was accepted as proof
          of a connexion.
        </p>
      </Section>

      <Section id="feedback" n={3} title="Round the ring">
        <p>
          A system whose diagram of immediate effects contains a circuit has <b>feedback</b> (S. 4/14). The word is the
          radio engineers'. Part 1 used it for the loop between rider and bicycle; here it gets its general meaning.
        </p>
        <Predict question="One link is fitted backwards, so that the throttle now opens as the weights fly apart. The engine happens to be running a shade fast. What follows?"
          options={[{ label: 'It settles at a slightly higher speed' }, { label: 'It runs faster and faster', correct: true }, { label: 'It swings back and forth about its usual speed' }]}>
          A faster engine parts the weights, which now admit more steam, which makes the engine faster still. Each trip
          round the ring enlarges the departure. Ashby calls it a runaway, the vicious circle (S. 4/14).
        </Predict>
        <WhenNear minHeight={460}><GovernorFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.runaway}>Fit one link backwards and watch what a small disturbance becomes.</Goal>
        <Goal done={!!seen.hunting}>With every link as designed, find a strength at which the governor still fails.</Goal>
        <p>
          With the links as designed, a disturbance goes round the ring and comes back reversed: the speed rises, the
          weights part, the steam falls, the speed falls (S. 4/5). Every line of behaviour runs in to the resting state.
          At that state nothing in the governor is changing, though the engine is running hard: a state of equilibrium
          does not mean an idle machine (S. 4/4).
        </p>
        <p>
          The first goal reverses the polarity of the feedback and gets the runaway. The second shows that polarity is
          not the whole of it. With every link the right way round but too much strength, each correction overshoots
          further than the last. Ashby's summary (S. 4/14, 4/15) is that feedback usually makes a system either actively
          stable or actively unstable, and that the kind, amount and direction of the feedback in the particular
          arrangement decide which. Feedback is not in itself a source of stability.
        </p>
        <BookFigure id="4/5/3">
          One line of behaviour of the governor in its phase-space of three dimensions, running in from a displacement A
          to the resting state O.
        </BookFigure>
      </Section>

      <Section id="goal" n={4} title="Seeking a goal">
        <p>
          Look again at the cube or the governor. Whatever the displacement, the movement that follows is matched to it
          and ends in the same place. Behaviour of that kind has been taken for a mark of life or of mind. Ashby points
          out (S. 4/16) that a pendulum shows it: pulled to either side it is driven back toward the centre, and a
          mediaeval scientist, he says, would have described it as seeking the centre. A stable system may fairly be
          said to seek a goal, with nothing mysterious meant. And in some machines the goal can be moved from outside.
        </p>
        <WhenNear minHeight={400}><ThermostatFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.followed}>Move the control at least five degrees and wait for the water to follow.</Goal>
        <Goal done={!!seen.extreme}>Fit a component backwards and see where the water ends up.</Goal>
        <p>
          Wherever the control goes, the temperature follows, as if the setting were its goal. A machine like this is{' '}
          <b>error-controlled</b>: part of what drives it is the difference between the state it is in and a state of
          equilibrium that can be moved from outside. So the saying that a machine acts blindly and cannot correct its
          own errors is false of machines with feedback. A radar-directed anti-aircraft gun that takes echoes from both
          the target and its own shell-bursts, Ashby remarks, cannot be told by its behaviour from one aimed by a man.
        </p>
        <p>
          Two details of the trace matter later. The water never comes quite to rest, because the heater is either on
          or off: it ends in a small steady swing about the setting. Ashby counts that as stable (S. 4/6, 4/10). A line
          of behaviour that rejoins itself is a cycle, and the cycle is stable when it lies inside the region and the
          lines near it run into it. And stable does not mean rigid (S. 4/17). A stable system may move widely and in
          complicated ways after a displacement. The one thing it does not do is diverge without limit, which is what
          the thermostat with a component backwards does until something outside the system stops it.
        </p>
        <BookFigure id="4/16/1" />
        <BookFigure id="4/10/1" />
      </Section>

      <Section id="whole" n={5} title="A property of the whole">
        <Predict question="Two systems are each stable alone: disturbed, each returns to rest. They are joined, so that each now acts on the other. Is the whole stable?"
          options={[{ label: 'Yes: it is made of stable parts' }, { label: 'No: joining always upsets them' }, { label: 'It depends on how they are joined', correct: true }]}>
          Ashby states it here and proves it later in the book (S. 4/18): two stable systems may form a stable whole or
          an unstable one, and the same two may be stable joined one way and unstable joined another.
        </Predict>
        <WhenNear minHeight={420}><JoinFigure onSeen={onJoin} /></WhenNear>
        <Goal done={!!seen['join-unstable']}>Join the two so that the whole is unstable.</Goal>
        <Goal done={!!seen['join-strong']}>Find a stable whole in which both actions are strong: each of size 2 or more.</Goal>
        <p>
          Neither part changed when the whole became unstable. Only the joining did. In this small model of ours the
          whole fails once the product of the two strengths passes 1, and strong actions are harmless when they oppose
          one another. So stability cannot be credited to a part (S. 4/18). Ashby adds two more statements of the same
          kind: two unstable systems may form a stable whole, and holding one variable of a stable system fixed may
          leave the rest unstable.
        </p>
        <p>
          His worked case is a gas thermostat, a ring of six variables (S. 4/14): the temperature of a capsule, the
          capsule's diameter, the position of a lever, the position of the gas tap, the flow of gas, the size of the
          flame, and so back to the temperature of the capsule. The designer has six questions to settle, one for each
          link, such as which way the lever moves the tap. With five of them fixed, whether the whole is stable still
          hangs on the sixth. Put together at random, he says, a thermostat has an even chance (S. 4/19). The governor
          of the last section agrees: of the eight ways to fit its three links, four run away.
        </p>
        <p>
          Wherever there is stability, then, the actions of the parts are co-ordinated with one another (S. 4/19). This
          is the co-ordination that part 1 found missing between the engine-driver's arm and the cab. It is harder to
          come by as systems grow. Four variables that all act on one another already contain twenty circuits
          (S. 4/15), and each added variable and each added feedback makes instability more likely, as radio engineers
          knew well.
        </p>
        <BookFigure id="4/15/1" />
      </Section>

      <Section id="homeostasis" n={6} title="Holding a variable steady">
        <p>
          Chapter 5 uses all this to say what "adapted" means. The usual definition was responding correctly to a
          stimulus. Ashby rejects it (S. 5/2): it needs an experimenter to supply the stimulus, and "correctly" means
          only what the experimenter thinks the animal ought to do. His own definition (S. 5/3) uses the essential
          variables of part 1. Behaviour is <b>adaptive</b> if it keeps the essential variables within their
          physiological limits.
        </p>
        <p>
          The clearest cases are the mechanisms the physiologist Walter Cannon named homeostatic, and the plainest of
          those is the temperature of the body (S. 5/4). Chilled, the body shivers, and its metabolism rises. Heated, it
          flushes and sweats.
        </p>
        <Predict question="The air cools from 28 °C to 10 °C. With shivering working, about how far does the temperature of the body's core fall?"
          options={[{ label: 'About 18°, as far as the air' }, { label: 'About 1°', correct: true }, { label: 'Not at all' }]}>
          A little under a degree in our model. It cannot be nothing, because the fall itself is what sets the shivering
          going. But 18° of change outside has become less than 1° inside.
        </Predict>
        <WhenNear minHeight={440}><BodyFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.held}>With the mechanisms working, take the air to 12° or below, or to 42° or above, and let the body settle within its limits.</Goal>
        <Goal done={!!seen.beaten}>Find air in which the mechanisms are beaten.</Goal>
        <p>
          One formula covers every example Ashby gives (S. 5/4). A disturbance from outside starts to drive an essential
          variable toward its limit, and the beginning of that change sets going a mechanism that opposes the
          disturbance. The variable then moves through a narrower range than it would have otherwise, and that narrowing
          is the objective sign of adaptation. Untick the box to see the otherwise. His list runs from the sugar in the
          blood, held between about 0.06 and 0.18 per cent by five separate activities, through the pupil of the eye
          and the darkening of skin in sunshine, to the reflexes that keep the stress on a bone below what would break
          it.
        </p>
        <p>
          The panel <i>What the body does about it</i> answers an objection (S. 5/10). Animals are strikingly active,
          and this account puts constancy at the centre. The two fit together: the steadiness of one variable is paid
          for by the activity of others, and a good regulator reacts strongly to a small change. The constancy of the
          essential variables is what matters, and the activity elsewhere matters only as it serves that.
        </p>
        <p>
          Many of these mechanisms work through the surroundings (S. 5/5). Sweating cools only in air that is not
          already saturated. A thirsty fish has only to swallow; an antelope must search, travel, and find a way down to
          the water. Ashby treats them as two ends of one series, working on the same principle.
        </p>
      </Section>

      <Section id="cat" n={7} title="The cat by the fire">
        <p>
          Cannon's mechanisms are inborn, and Ashby says plainly that they are not his subject (S. 5/3). His subject is
          learning. But the same test judges behaviour that has been learned (S. 5/6). Go back to the kitten and the
          fire from part 1, and take as the essential variable the temperature of the animal's skin.
        </p>
        <WhenNear minHeight={440}><FireFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen['cat-held']}>With the cat, let the fire sink to 16 or less and build it up to 55 or more, and see the cat settle within its limits both times.</Goal>
        <Goal done={!!seen['kitten-out']}>See what becomes of each kitten.</Goal>
        <p>
          The cat sits where the warmth is moderate, moves back when the fire is built up, moves nearer as it sinks, and
          gets out of the way of a coal. Its behaviour is homeostatic for skin temperature. The kittens' is not. One
          takes no notice and is at the mercy of the fire. The other reacts as briskly as the cat does, but the wrong
          way round, and ends either on the hearth or against the far wall: the governor with a link backwards.
          Whatever has changed in the brain between kitten and cat, Ashby says, behaviour that did not hold the variable
          within limits has been replaced by behaviour that does. (The two kittens are ours. He lists what a kitten
          might do; he gives no model of it.)
        </p>
        <p>
          That gives the chapter's main statement (S. 5/8). Adaptive behaviour is the behaviour of a stable system, the
          stable region being the part of phase-space in which every essential variable is within its limits. He notes
          that the idea is old, and quotes the psychologist McDougall's contrast between a billiard ball, which stays
          where it is put and goes where it is pushed, and a timid guinea-pig, which comes back to its hole from
          wherever it is pushed and round whatever is in the way. McDougall gave it as the behaviour most characteristic
          of living things. Ashby reads it as a clear description of stability.
        </p>
        <p>
          He pushes the test further than one might expect, and also says where it stops. A house holds temperature,
          dryness and light within limits for the people in it, and nearly every part of a motor-car narrows the range
          of some variable that matters to its passengers (S. 5/6). But whether survival is the only measure (was the
          soldier who killed Archimedes the better adapted of the two?) he calls a hard question, and he keeps his claim
          mainly to simpler creatures (S. 5/9).
        </p>
        <p>
          One distinction has to be carried forward (S. 5/7). "Adaptation" is used of two different things. One is a
          finished mechanism going into action, as when a cold cat moves nearer the fire. The other is the getting of
          the mechanism in the first place: by the species through evolution, or by the kitten through learning. This
          chapter describes only finished mechanisms.
        </p>
      </Section>

      <Section id="roundabout" n={8} title="The long way home">
        <p>
          Two properties of stable systems can pass for intelligence, and Ashby shows that neither needs any. The first
          (S. 5/12) is that a line of behaviour need not run straight to the state of equilibrium.
        </p>
        <WhenNear minHeight={400}><RoundaboutFigure onCount={setRoundabout} /></WhenNear>
        <Goal done={roundabout >= 4}>Displace the machine to at least three more states.</Goal>
        <p>
          From the first starting state, A, x begins below its resting value, passes it, goes far out, waits there while y
          comes down, and only then returns. The construction of the machine requires it. In this machine of ours y is
          free to move only while x is far out, as a gear can be changed only with the clutch pressed. Ashby gives no
          particular machine, only that something in its build, such as a moving part in the way, forces the
          intermediate states. An observer who took the machine for a living thing might credit x with foresight: it
          saw that it had to go round. Both descriptions are fair, he says: a machine blindly obeying its nature, and a
          skilful return to equilibrium in spite of an obstacle.
        </p>
        <BookFigure id="5/12/1" />
        <p>
          The second property (S. 5/13) comes from stability belonging to the whole. If the system of animal and
          environment together is stable, the co-ordination holds across all of it, and so the animal's behaviour is
          co-ordinated with variables in the environment that it never touches directly. In people this is called
          imagination or abstract thought. Here it is an elementary property of a stable system.
        </p>
        <BookFigure id="5/13/1">
          A diagram of immediate effects divided into animal and environment. No arrow joins the animal to the variable
          marked X.
        </BookFigure>
        <p>
          Skill of movement comes under the same heading (S. 5/11). A movement is co-ordinated when it keeps within
          limits of its proper path, and a mechanism that holds variables within narrow limits is what that needs.
        </p>
        <BookFigure id="5/11/1" />
        <BookFigure id="5/11/2" />
      </Section>

      <Section id="problem" n={9} title="The problem, restated">
        <div className="xp-summary">
          <h3>What Ashby has built by the end of chapter 5</h3>
          <ul>
            <li>A state of equilibrium is a state that moves to itself. It need not be stable, and it need not be a machine at rest.</li>
            <li>Stability belongs to a region of a field: every line of behaviour that starts in the region stays in it.</li>
            <li>The diagram of immediate effects is found by experiment, pair by pair. A circuit in it is feedback, which makes a system actively stable or actively unstable according to its polarity and amount.</li>
            <li>A stable system's return can be called goal-seeking, and a stable system is not a rigid one.</li>
            <li>Stability is a property of the whole. It means the parts are co-ordinated, and it gets harder to have as a system grows.</li>
            <li>Adaptive behaviour is the behaviour of a stable system whose stable region is where the essential variables are within their limits.</li>
          </ul>
        </div>
        <p>
          Part 1 began with a question: what kind of machine gets better at something? It can now be asked exactly
          (S. 5/14). How can a determinate machine pass from an organisation whose behaviour is chaotic and unadapted to
          one in which the parts are so co-ordinated that the whole is stable and holds its essential variables within
          limits? Ashby's own instance: what kind of thermostat, put together at random, could rearrange its own parts
          until it was stable for temperature?
        </p>
        <p>
          Everything on this page had its organisation fixed, or changed by you. A machine that changes its own is the
          subject of chapters 6 to 9 and of part 3: parameters, step-functions, the ultrastable system, and the machine
          Ashby built to show it working, the Homeostat.
        </p>
        <p className="muted small">
          W. Ross Ashby (1960), <i>Design for a Brain: The Origin of Adaptive Behaviour</i>, 2nd edition, Chapman &amp;
          Hall, chapters 4–5. The scanned copy is{' '}
          <a href={BOOK.scan} target="_blank" rel="noreferrer">at the Internet Archive</a> (MBLWHOI Library; no known
          copyright restrictions). Every model on this page, and every number in one, is ours; the figures shown as
          "Ashby's original" are his.
        </p>
        <p><a href="#/explore/ashby1">← Part 1: behaviour as a line</a> · <a href="#/explore">All explorables</a></p>
      </Section>
    </Article>
  );
}
