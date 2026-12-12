// Design for a Brain, part 3: chapters 6 to 9 of W. Ross Ashby's book (2nd edition, 1960). Parameters and the fields
// they select, the veto each part has over the equilibria of the whole, the second feedback, step-functions and
// critical states, the ultrastable system, the Homeostat, and how the scheme fits the living organism.

import { useCallback, useState } from 'react';
import { Article, Section, type SectionInfo } from '../../Article';
import { Aside, Goal, Predict, WhenNear } from '../../widgets';
import { BOOK } from '../book';
import { BookFigure } from '../BookFigure';
import { KittenFigure, ParameterFieldFigure, PendulumLengthFigure, SecondFeedbackDiagram, TimeScaleFigure, VetoFigure } from './figures6';
import { SeekerFigure } from './figures7';
import { HandFigure, MachineFigure, ReversalFigure } from './figures8';

const sections: SectionInfo[] = [
  { id: 'knob', title: 'A knob outside' },
  { id: 'field', title: 'State or field?' },
  { id: 'veto', title: 'The veto' },
  { id: 'second', title: 'The second feedback' },
  { id: 'steps', title: 'Variables that jump' },
  { id: 'fields', title: 'Fields thrown away' },
  { id: 'homeostat', title: 'The Homeostat' },
  { id: 'reversal', title: 'A reversed connection' },
  { id: 'machine', title: 'All four units' },
  { id: 'organism', title: 'In the organism' },
];

type Flags = Record<string, boolean>;

export function AshbyPart3() {
  // Things the reader has made happen, for the goals
  const [seen, setSeen] = useState<Flags>({});
  const mark = useCallback((k: string) => setSeen((s) => (s[k] ? s : { ...s, [k]: true })), []);
  // Several figures report under the same names, so each gets its own
  const onDisplaced = useCallback((v: string) => mark(v === 'held' ? 'held' : 'displaced'), [mark]);
  const onHand = useCallback((v: string) => mark(v === 'returned' ? 'returned2' : v), [mark]);
  const onMachine = useCallback((v: string) => mark(v === 'pushed' ? 'pushed4' : v), [mark]);

  return (
    <Article title="Design for a Brain, part 3: ultrastability and the Homeostat" kicker="Explorable explanation · W. Ross Ashby's Design for a Brain, chapters 6–9" sections={sections}>
      <Section id="knob" n={0} title="The same state, a different line">
        <p className="xp-lede">
          A pendulum hanging straight down is given a push, so that it leaves the vertical at 147 degrees a second, and
          its line of behaviour is recorded. Then it is stopped, some string is let out, and it is started again from
          exactly the same state.
        </p>
        <Predict question="Will the second line of behaviour be the same as the first?"
          options={[{ label: 'Yes: the system is state-determined, and the state is the same' }, { label: 'No: with a longer string the same state is followed by a different line', correct: true }, { label: 'Only for the first moment' }]}>
          It is a different line. <a href="#/explore/ashby1">Part 1</a> called a system state-determined when a state is
          always followed by the same line of behaviour. For the pendulum that is true only for as long as the string
          keeps its length.
        </Predict>
        <p>
          <a href="#/explore/ashby2">Part 2</a> ended with a question: how can a machine pass from an organisation whose
          behaviour is unadapted to one that holds its essential variables within limits? Ashby's answer needs one more
          distinction, and he gives chapter 6 to it. Forming a system means choosing some variables out of all there
          are. A variable that was left out he calls a <b>parameter</b> (S. 6/2), and from here on "variable" means one
          that is in. The pendulum's variables are its angle and its angular velocity. The length of its string is a
          parameter. So are the strength of gravity, the movement of the support, the thickness of the air and a list
          with no end. Most have effects too small to find, and the rest he calls effective parameters.
        </p>
        <PendulumLengthFigure onSeen={mark} />
        <Goal done={!!seen.sixty}>Let the string out to 60 cm and see which of Ashby's readings the line now passes through.</Goal>
        <p>
          His Table 6/3/1 has four lines of behaviour, two at each length. At either length the system is
          state-determined: his second line at 40 cm starts from a state on his first, and repeats the first from there
          on. Between the lengths, the line from one and the same state is different. So (S. 6/3): while a parameter is
          constant the system has one field; give the parameter a new constant value and the system has a field again,
          but another one. A system has as many fields as its parameters have combinations of values.
        </p>
        <BookFigure id="6/3/1">
          The solid line is the pendulum at 40 cm and the dotted line the pendulum at 60 cm, both from the state x = 0,
          y = 147.
        </BookFigure>
        <Aside title="About these pages">
          <p>
            This is the last of three pages on the first nine chapters of the second edition (1960). References such as
            S. 7/23 are Ashby's own numbering: chapter 7, section 23. The figures you can handle are ours; where he
            printed a figure, a line under ours opens it, cropped from{' '}
            <a href={BOOK.scan} target="_blank" rel="noreferrer">the Internet Archive's scan of the book</a>. Unlike
            chapters 4 and 5, these chapters lean on equations printed in his appendix (chapters 19 to 22). Where a
            figure uses them the text says so. Where the book gives no numbers (how fast the Homeostat's needles move,
            the values wired to its uniselectors) ours are stand-ins, and the text says that too. The pendulum's line
            above is the one for small swings, which his table fits to within its rounding.
          </p>
        </Aside>
      </Section>

      <Section id="field" n={1} title="Change of state, change of field">
        <p>
          The distinction settles something left open at the start of the book (S. 2/1). Some of the changes in an animal
          are its behaviour, and some are changes from one way of behaving to another. A change of a variable is a{' '}
          <b>change of state</b>: the representative point moves along a line of a field. A change of a parameter is a{' '}
          <b>change of field</b>: every line is replaced (S. 6/4). The figure has both in it. Its system is one from
          Ashby's appendix (S. 21/8), with two variables and one parameter, a: x₁ changes at the rate −x₁ + a·x₂, and x₂
          at the rate x₁ − x₂ + 1.
        </p>
        <WhenNear minHeight={440}><ParameterFieldFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.returned}>Displace the point and watch it come back.</Goal>
        <Goal done={!!seen.none}>Change a until the field has no state of equilibrium at all.</Goal>
        <Goal done={!!seen.unstable}>Change it further, until the field has a state of equilibrium that is unstable.</Goal>
        <p>
          The click is what he calls an impulsive stimulus (S. 6/5). The point is knocked to another state, the field is
          what it was, and the point runs back along a line of that same field. A tap on a tendon is of this kind.
          Moving a and leaving it is the other kind of stimulus: from then on the field is a different one, as when a
          light is turned up and left up. Many of an experimenter's stimuli are changes of parameter, and Ashby asks
          that a description say exactly what the experimenter has his hand on.
        </p>
        <p>
          The second and third goals are the chapter's main point (S. 6/7). Stability belongs to a field, and a change of
          parameter changes the field. So a change of parameter can do anything to stability: move a state of
          equilibrium, abolish it, or turn a stable one into an unstable one. And in a state-determined system nothing
          else can. If a system's stability has changed, some parameter has changed.
        </p>
        <p>
          Parameters also say what joining is (S. 6/6). To join system A to system B so that A acts on B, some parameter
          of B is made to depend on a variable of A. Join them in both directions and there is feedback. Each part then
          has a field that the other part's movements are all the time reshaping.
        </p>
        <BookFigure id="6/4/1">
          His example from physiology of one system with two fields: the blood glucose of a normal subject (A) and of a
          diabetic (B) after the same dose of glucose. The parameter is the degree of diabetes.
        </BookFigure>
      </Section>

      <Section id="veto" n={2} title="Every part has a veto">
        <p>
          Chapter 6 closes with a short theorem that the rest of the argument stands on (S. 6/8). Take a whole made of
          parts that are joined, and any state of it. The whole is at a state of equilibrium there if, and only if,
          every part is at a state of equilibrium there, in the conditions that the other parts' states give it.
        </p>
        <p>
          The whole in the figure has two parts of one variable each. Part A's variable, x, moves toward whatever value
          y has. Part B's variable, y, moves toward a value that depends on x. Given the state of the other part, each
          part has one state at which it would stay, and the two coloured lines show those states.
        </p>
        <WhenNear minHeight={440}><VetoFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen['a-only']} hint={<>
          Click on the line labelled "A rests", anywhere away from where it crosses the "B rests" line. A click near a
          line snaps onto it. While the point is held, the figure's caption should say that part A would stay where it is
          and part B would move.
        </>}>Put the whole in a state where part A would stay and part B would not.</Goal>
        <Goal done={!!seen.low && !!seen.high}>Bring the whole to rest in each of the two places where it can rest.</Goal>
        <p>
          Put the point on part A's line and A, taken alone, has no reason to move. But B is not on its own line there,
          so B moves; and once B has moved, A's conditions have changed and A is moving too. A state that suits one part
          and not the other is not a state of equilibrium of the whole. Ashby calls this a power of veto (S. 6/9): any
          one part can refuse an equilibrium of the whole. The whole can rest only where no part objects, which here
          means where the two lines cross. (They cross three times. The middle crossing is a state of equilibrium, but
          an unstable one, so the point never ends there.)
        </p>
        <p>
          Here, then, is something that selects among equilibria and is nothing but mechanism (S. 6/10). He has been
          looking for it since chapter 1, and chapter 7 puts it to work. (The two parts in the figure are ours. The book
          argues the theorem in words, with a whole of five variables.)
        </p>
      </Section>

      <Section id="second" n={3} title="The second feedback">
        <p>
          Chapter 7 starts by arguing backwards: from the fact that the kitten of <a href="#/explore/ashby2">part 2</a>{' '}
          becomes a cat, to what must be inside it. The diagram can be built up as he builds it.
        </p>
        <SecondFeedbackDiagram onSeen={mark} />
        <Goal done={!!seen.complete}>Step through to the complete diagram.</Goal>
        <p>
          Two steps of the argument are easy to pass over. The first is why the kitten has to go by trial and error
          (S. 7/4). In the hard case nothing tells R how the environment will act on the essential variables: a kitten
          is not born knowing what a glowing coal does. To R the environment is a Black Box, and what is in a Black Box
          can be learned only by sending actions in and seeing what comes back. Trial and error, he argues, is not a
          second-rate method that a cleverer animal would skip. When the information is not there, it is how the
          information is got.
        </p>
        <p>
          The second is what the rule of trial and error asks of S (S. 7/7). The rule is: after a trial that fails,
          change the way of behaving; after one that succeeds, keep it. For S that means: while the essential variables
          are outside their limits, no value of S is to last; while they are within, S is to stay as it is. All of this
          is necessary (S. 7/8). Anything, alive or not, that adapts by trying ways of behaving and judging them by what
          they do to its essential variables must have this second feedback.
        </p>
        <p>
          Then he turns the question round (S. 7/9). Suppose only that a thing is built to the diagram and obeys the
          rule for S. Does it have to end up adapted?
        </p>
        <Predict question="Give part 2's kitten the second feedback. Its way of behaving, S, can be: moving the wrong way (nearer the fire when too warm, further off when too cool), taking no notice, or the cat's way. Whenever its skin temperature is outside its limits, S is changed to one of the other two, picked blindly. How does this end?"
          options={[{ label: 'With whichever way it happened to pick last' }, { label: "With the cat's way", correct: true }, { label: 'It does not end: S goes on changing' }]}>
          Use the veto. The whole can rest only where every part rests, and S rests only while the skin temperature is
          within its limits. Of the three ways, only the cat's keeps it there whatever the fire does. So that is the
          only way the whole can stay with.
        </Predict>
        <WhenNear minHeight={520}><KittenFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.settled}>Watch until the kitten's way of behaving stops changing.</Goal>
        <Goal done={!!seen.tested}>Then try to drive it out of its limits: build the fire up, let it sink, or drop a coal.</Goal>
        <p>
          No part of this kitten knows what a fire is, and nothing in it prefers the cat's way to the others: each new
          value of S is picked blindly. The limits on skin temperature do all the choosing, by not letting S rest
          anywhere else. This is the forward half of the argument (S. 7/10, 7/11). Given the two feedbacks and the rule
          for S, if the whole comes to rest at all, it rests adapted. With the backward half, that is his answer to the
          question of chapter 1.
        </p>
        <p>
          A kitten that begins by taking no notice shows what the answer does not promise. Put down where the warmth is
          moderate, it sits there with its skin within limits, and S has no occasion to change. It is adapted to the
          fire as it is. Change the fire and it is not, and only then does the search begin. What is found is a way of
          behaving that suits the conditions the animal has actually met.
        </p>
        <p className="muted small">
          The kitten and its three ways of behaving are ours, as in part 2: Ashby argues the case in general and gives
          no model. In the figure S changes at the moment the skin temperature passes a limit, and again after every
          ten seconds spent outside.
        </p>
        <BookFigure id="7/5/1">
          The complete diagram. The heavy arrow from the dial to S is the second feedback.
        </BookFigure>
      </Section>

      <Section id="steps" n={4} title="Variables that jump">
        <p>
          The kitten's S did something no variable on these pages had done before. It stayed exactly constant for a
          time, and then it jumped. Ashby sorts variables by this (S. 7/13). A <b>full-function</b> is always changing.
          A <b>part-function</b> changes for a while and is constant for a while. A <b>step-function</b> is constant
          except for sudden jumps. A <b>null-function</b> does not change for as long as it is watched. He makes S a
          step-function because the argument is then easy to follow (S. 7/12), and asks in chapter 9 whether it has to
          be one.
        </p>
        <BookFigure id="7/13/1" />
        <p>
          Step-functions are common (S. 7/14): the resistance of a switch, or of a fuse; the pull of a rubber band,
          which rises with its stretch until the band breaks; anything all-or-none. But whether a given variable is one
          depends on how it is watched (S. 7/15).
        </p>
        <WhenNear minHeight={330}><TimeScaleFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.step}>Widen the stretch of time until the curve is all but a jump.</Goal>
        <p>
          It is one curve throughout. Watched for four units of time it is a smooth rise. Watched for two hundred it is
          constant, jumps, and is constant again. A telephone relay is a step-function to someone who looks at it once
          a second, a continuous movement of contacts to someone with a fast enough instrument, and a slow drift to
          someone who comes back once a year (S. 7/16). To ask whether the relay really is a step-function is to ask of
          an object a question that only a system, with its way of being observed, can answer.
        </p>
        <BookFigure id="7/15/1" />
        <p>
          Inside a state-determined system a step-function changes value when the system comes to certain states. He
          calls them its <b>critical states</b> (S. 7/18). A fuse's are the states in which the current is more than the
          fuse will carry. The kitten's S had its critical states wherever the skin temperature was outside its limits.
          A thing whose main feature is that it shows a step-function he calls a <b>step-mechanism</b>. And he points
          out that this is what breaking is (S. 7/19): nearly anything, driven far enough from its usual values, turns
          suddenly into a different thing with a different field, and there is no reason to think nervous tissue an
          exception.
        </p>
      </Section>

      <Section id="fields" n={5} title="Fields thrown away">
        <p>
          Now put step-mechanisms into a system whose other variables change continuously (S. 7/20). Call the
          continuous ones the <b>main variables</b>. While no step-mechanism changes, the main variables are a
          state-determined system with one field. When one changes, they have another. Someone who watches only the main
          variables sees their field change as if of its own accord; yet the whole, step-mechanisms included, is one
          determinate machine with one field (S. 7/21). A few step-mechanisms go a long way: ten of them, with two
          values each, give the main variables 1,024 fields (S. 7/22).
        </p>
        <BookFigure id="7/20/1">
          Two main variables, A and B, and a step-mechanism S with two values. The point moves in one plane until it
          meets the critical states, drawn as the dotted line, and then jumps to the other plane.
        </BookFigure>
        <p>
          In the system of the diagram the step-mechanisms are S, and their critical states are wherever the essential
          variables are outside their limits. Ashby follows such a system through four fields in his Figure 7/23/1. The
          figure here is that one, running. It has two main variables. Each value of its step-mechanism gives them a
          field drawn blindly: a state of equilibrium somewhere in the plane, with lines that run in to it or away from
          it.
        </p>
        <Predict question="Fields are being supplied blindly, and most of them carry the point out among the critical states. What will stop the changes?"
          options={[{ label: 'Nothing: the field will go on changing for ever' }, { label: 'The system will work out what kind of field it needs' }, { label: 'A field that keeps the point clear of the critical states gives the step-mechanism no occasion to change', correct: true }]}>
          The step-mechanism changes only at critical states. A field whose lines keep the point away from them is
          therefore kept, for no better reason than that nothing happens to remove it. A field that carries the point
          out is removed by that very fact.
        </Predict>
        <WhenNear minHeight={520}><SeekerFigure onSeen={onDisplaced} /></WhenNear>
        <Goal done={!!seen.held}>Watch until a field holds the point.</Goal>
        <Goal done={!!seen.displaced}>Then click inside the clear region to displace the point. Does the field survive?</Goal>
        <p>
          The field that is kept has a state of equilibrium inside the clear region, with lines running in to it. So it
          is stable, and it holds the essential variables within their limits: the system has become adapted, by a
          process that at no step looked ahead. Displace the point and, as a rule, the same field brings it back
          (S. 7/24). Now and then a displacement puts the point on a line that swings out among the critical states
          before it gets home, and the field is lost after all; his field III is lost in that way.
        </p>
        <p>
          He draws attention to the proportions. The trials are the conspicuous part, but what matters to an animal is
          the long time afterwards in which the adaptation is simply in use. In the panel "The step-mechanism" that is
          the flat stretch at the end.
        </p>
        <p>
          Nothing was asked of the fields (S. 7/25). They need not be designed, or put in any order, or bear any relation
          to the problem. If a fraction p of them are of the kind that ends the search, the number tried before it ends
          averages 1/p (S. 22/7). In this figure it averages about seven.
        </p>
        <p>
          He gives the system a name (S. 7/26). There are two sets of continuous variables, the environment and the
          reacting part, joined by a first feedback. A second feedback, slower, runs from the environment through the
          essential variables to step-mechanisms, which set the reacting part's parameters and change only when the
          essential variables go outside their limits. A system of this form he calls <b>ultrastable</b>.
        </p>
        <BookFigure id="7/23/1" />
      </Section>

      <Section id="homeostat" n={6} title="The Homeostat">
        <p>
          Ashby built a machine to the definition, so that its behaviour could be watched (S. 8/1, 8/2). The Homeostat
          has four units. On top of each is a magnet on a pivot, carrying a wire that dips into a trough of water with a
          voltage along it. The voltage the wire picks up says where the magnet has swung to, and a valve turns that
          into the unit's output: a current in proportion to the needle's distance from the centre. Each unit's output
          goes to the other three, where it flows through a coil and pushes on that unit's magnet. On the way in, each
          input passes a commutator, which sets which way it pushes, and a potentiometer, which sets how hard. A fourth
          coil feeds each unit's output back on its own magnet.
        </p>
        <BookFigure id="8/2/1" />
        <BookFigure id="8/2/2" />
        <BookFigure id="8/2/3">
          One unit. M is the magnet, A, B and C the coils for the three inputs and D the coil for the unit's effect on
          itself. X is a commutator and P a potentiometer. U, F and G come into the next section.
        </BookFigure>
        <p>
          The four needle positions are the main variables. With the commutators and potentiometers set by hand, the
          machine is an ordinary state-determined system. Its field has one state of equilibrium, with every needle at
          the centre. With some settings that state is stable, and the needles come back to the centre from wherever
          they are pushed. With others it is unstable, and they run away to the ends of their troughs. Two units are
          enough to see both.
        </p>
        <WhenNear minHeight={480}><HandFigure onSeen={onHand} /></WhenNear>
        <Goal done={!!seen.returned2}>Push a needle and watch both come back to the centre.</Goal>
        <Goal done={!!seen.runaway}>Now find settings that give a runaway.</Goal>
        <p>
          With two units the rule is part 2's rule for a ring. If one unit pushes the other the way it has itself moved,
          and the other pushes back the opposite way, the feedback round the ring is negative and the needles return.
          If the two effects have the same sign the feedback is positive, and once it is strong enough to outdo each
          needle's own pull toward the centre, the needles run away. With four units there are twenty circuits through
          the diagram (S. 4/15) and no rule of thumb.
        </p>
        <p className="muted small">
          The equations are his (S. 19/11): with enough friction in the troughs, each needle moves at a rate that is the
          sum of the four needle positions, each multiplied by the setting of the connection it comes in by. Settings
          here run from −1 to +1, as in his S. 22/6. Each unit's effect on itself is set at −0.4 and the needles are
          given a speed; both of those are ours, because the book states neither.
        </p>
      </Section>

      <Section id="reversal" n={7} title="A reversed connection">
        <p>
          What makes the machine more than a system of four variables is a second way of setting its connections
          (S. 8/2). A switch takes an input off its hand controls and puts it on a <b>uniselector</b>: a stepping switch
          with twenty-five positions, each with its own commutator and potentiometer settings. Ashby took the values
          from a published table of random numbers. Each unit has one uniselector, which carries that unit's three
          inputs, and each unit has a relay in its output. Every few seconds the relay is tested. If the needle is then
          more than about 45° from the centre, the uniselector moves on one position, and the unit's inputs have new
          values that bear no relation to the old ones or to what went wrong.
        </p>
        <p>
          That is the ultrastable system in metal (S. 8/3). The needles are the main variables. The relays stand for the
          essential variables, with their limits at 45° either side. The uniselectors are the step-mechanisms.
        </p>
        <p>
          His first experiment (S. 8/4) uses two units. Unit 1 acts on unit 2 through a commutator set by hand. Unit 2
          acts on unit 1 through unit 1's uniselector. When the two are stable together, he reverses the commutator.
        </p>
        <Predict question="Before the reversal the two connections make a ring with negative feedback. Reversing one of them makes the feedback positive, and the needles run away. The uniselector then steps through values picked at random. When the machine settles, what will be true of the connection the uniselector controls?"
          options={[{ label: 'It will be about what it was before' }, { label: 'It will push the opposite way to before, or too weakly to matter', correct: true }, { label: 'Nothing can be said: the values are random' }]}>
          The values are random; which of them is kept is not. Any value that leaves the feedback positive and strong
          sends needle 1 past 45° again and is stepped away from. The only values that can last are ones that make the
          ring stable with the commutator the way it now is.
        </Predict>
        <WhenNear minHeight={520}><ReversalFigure onSeen={mark} /></WhenNear>
        <Goal done={!!seen.pushed}>Push needle 2, and note which way needle 1 goes.</Goal>
        <Goal done={!!seen.adapted}>Reverse the commutator, and wait for the machine to settle.</Goal>
        <Goal done={!!seen.compared}>Push needle 2 again and compare.</Goal>
        <p>
          The machine has met a reversal in one connection with a reversal in another, though nothing in it records what
          the operator did. Ashby sets this beside two experiments on animals (S. 8/4). Marina cut the muscles that turn
          a monkey's eye inward and outward and attached each in the other's place, and the two eyes came to move
          together again. Sperry crossed the nerves to the muscles that bend and straighten a monkey's arm, and the arm
          got its co-ordination back. To the part of the brain that adapts, he argues, muscles, nerves and the outside
          world are all environment, and a reversal anywhere in them is met in the same way.
        </p>
        <p>
          Reverse the commutator a second time and the first adaptation is not there waiting. The uniselector has moved
          on, and a setting has to be found afresh. Ashby remarks on this himself (S. 10/5); it is one of the
          difficulties that the second half of his book is about.
        </p>
        <p>
          He also draws the contrast that gives the system its name (S. 8/6). An automatic pilot joined to the ailerons
          the right way round keeps an aircraft level. Joined the wrong way round, it turns every small roll into a
          large one, and goes on doing so. A stable system wrongly joined is unstable and stays unstable. A Homeostat
          wrongly joined is unstable only until its needles pass their limits. It has the stability of whatever field
          is in force and, beyond that, the means of getting another field when that one fails.
        </p>
        <BookFigure id="8/4/1">
          His record of this experiment. D marks a push on needle 2 and R a reversal. The first reversal is met after one
          move of the uniselector, the second after three.
        </BookFigure>
      </Section>

      <Section id="machine" n={8} title="All four units">
        <p>
          Here is the whole machine, with every connection between units on the uniselectors. Twelve values are in
          force at a time, and the four uniselectors have 390,625 combinations of positions between them (S. 8/2, 8/3).
          The machine starts with its uniselectors wherever they happen to be, and you are the operator.
        </p>
        <WhenNear minHeight={760}><MachineFigure onSeen={onMachine} /></WhenNear>
        <Goal done={!!seen.found}>Wait for the machine to find a field that holds all four needles.</Goal>
        <Goal done={!!seen.pushed4}>Push a needle. Do the uniselectors move?</Goal>
        <Goal done={!!seen.readapted}>Turn unit 1's output leads round, and wait for the needles to be held again.</Goal>
        <Goal done={!!seen.insoluble}>Hold needle 4 hard over for a while. What can the uniselectors do about it?</Goal>
        <p>
          A push and a turning-round of leads are chapter 6's two kinds of disturbance (S. 9/14). The push is a change
          of state: the field is what it was, and the machine shows that the field is stable. Turning the leads round is
          a change of parameter: the old field is gone, and the machine shows its ultrastability by getting a field that
          is stable with the leads the new way round. (Sometimes the values in force happen to be stable both ways
          round, and then nothing has to change.)
        </p>
        <p>
          Ashby put the machine through several changes of this kind. In a ring of three units he reversed one link by
          hand, and the uniselector reversed another (S. 8/5). He reversed a commutator to and fro, and the machine
          settled on values that were stable either way (S. 8/10). He joined two of the magnets with a glass fibre so
          that they had to move as one, and it found a field that was stable with the fibre on, and proved unstable when
          he lifted the fibre off (S. 8/11). And he trained it (S. 8/9). Acting as trainer, he forced one needle to the
          end of its trough whenever the machine answered a movement of needle 1 with a movement of needle 2 in the
          forbidden direction. After two punishments it gave the other response and kept to it. In his terms, to punish
          is to arrange that the unwanted behaviour belongs to an unstable field.
        </p>
        <BookFigure id="8/5/1" />
        <BookFigure id="8/9/1" />
        <BookFigure id="8/10/1" />
        <BookFigure id="8/11/1" />
        <p>
          Holding needle 4 over shows the other side of this (S. 8/11). Unit 4's uniselector goes round and round, and
          nothing it has to offer is any use, because the trouble is not in anything it controls. A problem with no
          solution among the machine's possible settings does not get solved. He remarks that the same is true of an
          animal.
        </p>
        <p>
          The control for each unit's effect on itself changes how long the search takes, and Ashby measured why
          (S. 20/10). He assembled linear systems from a table of random numbers and tested each for stability. Of 320
          with two variables, 77 were stable; of 100 with three, 12; of 100 with four, 1. When every variable was made
          stable when taken by itself the proportions were much higher, and still fell as variables were added. Our
          counts for the systems on this page agree: about 25, 11 and 4 per cent for two, three and four variables with
          every value drawn evenly between −1 and +1, and about 73, 52 and 28 per cent with each variable's effect on
          itself fixed at −0.4. His conclusion was that a large system assembled at random should be assumed unstable
          until shown otherwise.
        </p>
        <p>
          He ends the chapter with the machine's failings, and counts them as evidence (S. 8/12 to 8/17). An ultrastable
          system whose critical states are in the wrong place seeks the wrong thing, or sits still in danger: animals
          refuse what tastes bitter and are helpless against a poison with no taste. It cannot foresee a sudden
          discontinuity, and would walk into a trap, as animals do. Its trials must last a suitable time: change too
          soon and a good field gets no chance to show itself, too late and a bad one does damage. And it finds an
          environment whose variables are richly joined hard. To the objection that an ultrastable system surely could
          not do this or that, his reply is often that a human being could not do it either.
        </p>
      </Section>

      <Section id="organism" n={9} title="In the organism">
        <p>
          Chapter 9 asks what in a real animal answers to the diagram, and is careful about it (S. 9/1 to 9/9). A diagram
          of immediate effects is not a drawing of anatomy. The essential variables are set by heredity and can often be
          found: some in the brain-stem, some as pain. The step-mechanisms cannot yet be found, and he goes through
          candidates without choosing one: rings of neurons that keep themselves active, nerve endings that grow out and
          draw back, changes inside a cell or even inside a single molecule. All he requires of a candidate is that it
          be a step-mechanism, that the essential variables can change it, and that it acts on the reacting part
          (S. 9/8).
        </p>
        <BookFigure id="9/5/1" />
        <p>
          Must they be step-mechanisms at all (S. 9/10 to 9/13)? His evidence is in behaviour. An animal working at a
          problem does not as a rule drift through one long continuous change. It tries something, keeps at it for a
          time, drops it, and tries something else. Trials that persist, with sudden changes between them, are what
          step-functions would give.
        </p>
        <p>
          The form with two feedbacks suits a world that disturbs an animal in two ways (S. 9/14, 9/19): often and
          slightly, by knocking its variables about, and now and then by changing the conditions it lives under. The
          first is met by the stability of the field in force, and the second by getting a new field. The second, he
          says, is what a biologist calls learning.
        </p>
        <p>
          One idea in the chapter is easily missed (S. 9/16). In everything so far the goal was fixed: needles at the
          centre, skin temperature within limits. But nothing in the process of trial and error mentions the goal. The
          goal is wherever the critical states are not.
        </p>
        <WhenNear minHeight={520}><SeekerFigure aim onSeen={mark} /></WhenNear>
        <Goal done={!!seen.a}>Wait for the system to hold the point in region A.</Goal>
        <Goal done={!!seen.a && !!seen.b}>Then move the critical states so that they surround region B, and wait again.</Goal>
        <p>
          The same system, with the same blind supply of fields, now holds x between 15 and 20 where before it held it
          between 0 and 5 (the regions, and the numbers, are those of his Figure 9/16/1). Whatever decides where the
          critical states lie decides what the system will seek, however complicated the behaviour that does the
          seeking. He suggests this is how something as simple as the level of a hormone can switch an animal from one
          elaborate pattern of behaviour to another.
        </p>
        <BookFigure id="9/16/1" />
        <p>
          What heredity has to supply is therefore short (S. 9/17, 9/18): the essential variables and their limits,
          step-mechanisms of some kind, and the rule that connects the two. It need not supply the values the
          step-mechanisms take, because those are found. And he argues that natural selection could build such a thing
          one step-mechanism at a time, each a gain by itself.
        </p>
        <div className="xp-summary">
          <h3>What Ashby has built by the end of chapter 9</h3>
          <ul>
            <li>A parameter is a variable outside the system. A change of parameter is a change of field, and can do anything to stability.</li>
            <li>A whole is at equilibrium only where every part is: each part has a veto.</li>
            <li>Anything that adapts by trial and error must have a second feedback, from its essential variables to the parameters of its reacting part: changing them while the essential variables are outside their limits, and leaving them alone while they are within.</li>
            <li>A system built that way, if it comes to rest at all, rests adapted. With step-mechanisms whose critical states lie at the limits, it is an ultrastable system.</li>
            <li>The Homeostat is one: four needles, relays that close at 45°, and uniselectors carrying random values. It finds a stable field by itself, and finds another when its conditions are changed.</li>
            <li>What such a system seeks is set by where its critical states lie, and not by anything in its trials.</li>
          </ul>
        </div>
        <p>
          <a href="#/explore/ashby1">Part 1</a> asked what kind of machine gets better at something. This is Ashby's
          answer in its simplest form, and he does not claim it is a brain (S. 9/20). The Homeostat lost its first
          adaptation in gaining its second, and a system built like it with many more variables would take far too long
          to find a field. Those difficulties are the subject of the second half of the book, which these pages do not
          cover.
        </p>
        <p>
          Two later papers carried the idea into simulated agents controlled by small neural networks. Izquierdo,
          Aguilera and Beer (2013) asked how small a continuous network can be and still re-adapt as the Homeostat does,
          with no random switch inside it: <a href="#/explore/ultrastable">Ultrastability in a few neurons</a> follows
          their answer. Di Paolo (2000) evolved robots that seek light while keeping their own neurons within bounds, and
          then inverted their visual field, as Marina and Sperry rearranged their monkeys:{' '}
          <a href="#/explore/homeostatic">Adapting to an upside-down world</a> follows that paper.
        </p>
        <p className="muted small">
          W. Ross Ashby (1960), <i>Design for a Brain: The Origin of Adaptive Behaviour</i>, 2nd edition, Chapman &amp;
          Hall, chapters 6–9, with sections 19/11, 20/10, 21/8 and 22/6–7 of its appendix. The scanned copy is{' '}
          <a href={BOOK.scan} target="_blank" rel="noreferrer">at the Internet Archive</a> (MBLWHOI Library; no known
          copyright restrictions). The Homeostat here follows his equations and his description of the machine; its
          time-scale, its units' effects on themselves and the values on its uniselectors are ours, as are the kitten,
          the two joined parts and the fields of the system that changes its own field. The figures shown as "Ashby's
          original" are his.
        </p>
        <p><a href="#/explore/ashby2">← Part 2: stability and adaptation</a> · <a href="#/explore">All explorables</a></p>
      </Section>
    </Article>
  );
}
