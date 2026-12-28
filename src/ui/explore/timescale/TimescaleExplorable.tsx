// "Meeting at different speeds": perceptual crossing when one of the two agents lives faster or slower, after Severino,
// Winkler & Barwich (2025) and Severino, Winkler, Beer & Barwich (2026). The model is a port of the authors' code; the pair is
// one this site evolved, and the account of how it stays together (a rhythm at the edge of reach that needs an answering
// partner) is this site's own analysis. Numbers checked in tests/timescaleExplore.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { AnswerFigure, MistakenFigure, PaceFigure, RhythmFigure, WorldFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Meeting in time' },
  { id: 'rhythm', title: 'A rhythm for two' },
  { id: 'answer', title: 'What a partner does that an object doesn’t' },
  { id: 'pace', title: 'How far apart?' },
  { id: 'mistaken', title: 'Mistaken for what?' },
  { id: 'brainbody', title: 'Brain or body?' },
  { id: 'summary', title: 'What you built' },
];

export function TimescaleExplorable() {
  return (
    <Article id="timescale" sections={sections}>
      <Section id="hook" n={0} title="Meeting in time">
        <p className="xp-lede">
          Can two agents still recognize each other if one of them lives ten times faster? People fall into step with each
          other without thinking about it: in conversation, on a crowded sidewalk, across a table. A reply that comes a
          little late already feels wrong. Gabriel Severino, Sasha Winkler and Ann-Sophie Barwich (2025) asked how much of
          a mismatch in pace an interaction can take, using the smallest social task there is.
        </p>
        <p>
          The task is perceptual crossing, the subject of the <a href="#/explore/pce">Perceptual crossing</a> page. Two
          agents move round a ring. Each has one touch sensor and three neurons, and the two are copies of one evolved
          circuit facing opposite ways. The sensor cannot tell what it touches. There are three things it might be: the
          other agent, the other agent’s <i>shadow</i> (a decoy that trails the other at a fixed distance and so moves
          exactly as it does, but feels nothing), and a fixed object. The agents are scored on how close they end up to
          each other, so a good pair has to find each other and stay, and pass by everything else.
        </p>
        <p>
          The authors then kept one agent as it was and made the other run faster or slower: its neurons and its
          movement together, as though its clock ran at another rate. Try it on a pair this site evolved for the same task.
        </p>
        <WhenNear minHeight={560}><WorldFigure /></WhenNear>
        <p>
          At the same pace, each agent brushes past a fixed object or a shadow on the way, and then the two meet and stay
          together for good. A partner that is a little faster or slower is still found and kept. One that is four times
          faster or slower is met and lost again. Nothing in either circuit has changed, and the slower or faster partner
          is still a partner. Why does the meeting fail?
        </p>
        <p>
          To answer that, we first need to know how the two stay together when it works. The sections below take the pair
          apart in the same order as the authors do: what the circuit would do for each steady reading of its sensor, and
          then the path it follows as the reading changes.
        </p>
      </Section>

      <Section id="rhythm" n={1} title="A rhythm for two">
        <p>
          Staying together sounds like standing still, and it is not. A touch sensor that reads “something is here” cannot
          say on which side, or whether it is leaving. The evolved pair solves this with a rhythm.
        </p>
        <WhenNear minHeight={420}><RhythmFigure /></WhenNear>
        <p>
          Start with the panel <i>Its path over the equilibria</i>. The gray dots are a map of the circuit taken out of
          the world: hold the sensor at one reading, and the dots above it are the speeds at which the whole circuit
          could rest. With nothing in reach it cruises forward. That is the agent searching.
        </p>
        <p>
          The circuit has one slow neuron and two fast ones, and they do different jobs. The slow neuron is the drive to
          cruise. A touch shuts it off, and it takes a long time to come back. The purple dots are the map again with
          the slow neuron held off: what the two fast neurons do by themselves. It says something simple. For a touch
          weaker than about three quarters, <i>back up</i>. For a fuller touch, switch on the third neuron and creep{' '}
          <i>forward</i>. (In a narrow band around three quarters it keeps doing whichever it was doing.)
        </p>
        <p>
          Now follow the blue path. The two agents have passed through each other, so for each of them forward means
          apart and back means together. A full touch sends both creeping forward: the gap opens and the touch fades.
          A fading touch sends both back: the gap closes and the touch returns. The fast neurons take a moment to
          respond each time, so the pair overshoots in both directions and circles the place where the purple dots
          cross zero speed, once every 28 time units or so, never more than about one and a half units apart. The
          circuit never rests on a dot of either color. It is always on its way, and the togetherness is that
          motion.
        </p>
        <p>
          The slow neuron is what ends a meeting. As long as touches keep coming, it stays off. Leave the agent without
          a touch for long enough and it switches back on, and the agent cruises away. Staying together means keeping
          the touches coming often enough.
        </p>
        <p>
          This is a property of the pair. Each agent’s touch depends on where the other is, and where the other is
          depends on its own touch. Neither circuit contains the rhythm by itself.
        </p>
      </Section>

      <Section id="answer" n={2} title="What a partner does that an object doesn’t">
        <p>
          A fixed object can be touched too, and backed up to. Why doesn’t the agent settle into the same rhythm with it?
          Here is an experiment the paper does not make. Put one agent on a line with a single thing, and decide how much
          the thing <i>answers</i>: for each step the agent takes, the thing takes some share of a step the opposite way.
          A fixed object answers nothing. A partner that mirrors the agent exactly answers 1, which is what the second
          agent does in the rhythm above.
        </p>
        <Predict question="The agent stays with a thing that answers 1 and leaves one that answers 0. What about a thing that answers 2, twice as eagerly as a partner?"
          options={[{ label: 'it stays: more answer, more contact' }, { label: 'it leaves', correct: true }]}>
          It leaves, and sooner than it leaves a fixed object. The agent stays only with things that answer about as much
          as a partner would.
        </Predict>
        <WhenNear minHeight={560}><AnswerFigure /></WhenNear>
        <p>
          The three ways to fail are worth seeing one at a time. With a <b>fixed object</b>, the agent arrives at cruising
          speed and brakes, and because nothing is coming the other way it stops right on top of the object: a long, full
          touch. The agent creeps forward and off the far side, and when the touch has faded its small step back is not
          enough to regain it. A partner would have stepped back too, and closed the gap twice as fast. With no touch,
          the slow neuron comes back on and the agent cruises away. With a thing that <b>answers too much</b>, the two fly through each other and out
          of reach before the agent has stopped. And a <b>shadow</b> answers nothing and keeps moving: the touch is over
          almost as soon as it begins.
        </p>
        <p>
          So the agent does not recognize a partner by any mark it carries. A partner is whatever closes half the gap:
          the thing whose movements are an answer to the agent’s own, of about the same size. The 2026 paper, with Beer
          as a coauthor, calls mechanisms of this kind co-constructed. Each agent supplies half.
        </p>
      </Section>

      <Section id="pace" n={3} title="How far apart?">
        <p>
          An answer has a size and it also has a timing. A partner that lives at another pace answers at another speed,
          in neurons and in movement both. How much of that can the rhythm take?
        </p>
        <Predict question="The pair was evolved with both agents at the same pace. How much faster or slower can one of them live before the two lose each other?"
          options={[{ label: 'hardly at all: a tenth' }, { label: 'about twice', correct: true }, { label: 'a hundred times' }]}>
          About twice, either way, for this pair. The authors report a wider band for theirs, about ten times either way,
          and a second pair evolved by this site manages only a tenth. Every pair has such a band, and it has two edges.
        </Predict>
        <WhenNear minHeight={520}><PaceFigure /></WhenNear>
        <p>
          The band has sharp edges. A partner half as fast is kept from every starting gap tried, and one a little slower
          than that from almost none. The same holds at the fast edge, just past twice. Inside the band the rhythm
          changes its shape and its period but stays a rhythm. Outside it the two still meet, touch a few times, and part.
        </p>
        <p>
          This is the paper’s first result, and it is the shape of the result that carries over: a bounded region of
          paces around the one the pair evolved at. The width differs from pair to pair, because different evolved
          circuits keep together in different ways.
        </p>
      </Section>

      <Section id="mistaken" n={4} title="Mistaken for what?">
        <p>
          The paper’s second result is about what the failure looks like from the inside. Following the path of each
          circuit over its equilibria, the authors found that an agent treats a much slower partner the way it treats a
          fixed object, and a much faster one the way it treats a shadow. The partner has not changed what it is. It has
          drifted, in the only terms the circuit has, into one of the other two kinds of thing.
        </p>
        <WhenNear minHeight={420}><MistakenFigure /></WhenNear>
        <p>
          The same holds for this site’s pair, in what the sensor reads. A fixed object gives one long, full touch. A
          partner four times slower gives a few long touches, each about as long as an object’s: it answers, but too
          slowly to cut a touch short. A shadow gives one brief touch. A partner four times as fast gives a few brief ones: it
          answers, and has gone before the agent has finished braking. Only the partner at the agent’s own pace gives the
          steady beat of the rhythm.
        </p>
        <p>
          The opening figure shows where this ends when shadows and objects are there to be found. At four times apart,
          the faster of the two often finishes the run beside the slower one’s shadow (in 13 and 22 of 26 starting
          positions tried, for a slower and a faster partner), and the slower one never does. A slow shadow moves slowly
          enough to be touched again and again, and since it never answers there is no rhythm with it to break.
        </p>
      </Section>

      <Section id="brainbody" n={5} title="Brain or body?">
        <p>
          The paper changes the partner’s whole clock: neurons and movement together. That leaves a question it does not
          ask. Is it the partner’s thinking at another pace that breaks the meeting, or its moving at another pace?
        </p>
        <Predict question="Speed up only the partner’s neurons, or only its movement. Compared with speeding up both together, the pair should tolerate…"
          options={[{ label: 'more: only half of it has changed' }, { label: 'less', correct: true }, { label: 'the same' }]}>
          Less. A partner whose brain and body keep pace with each other is easier to meet than one that is out of step
          with itself.
        </Predict>
        <WhenNear minHeight={560}><PaceFigure kinds /></WhenNear>
        <p>
          With brain and body together, the band runs from half to twice the evolved pace. With the brain alone it runs
          only from the evolved pace to about 1.4 times it (and there is a second, narrow island near eight times, which
          this page has not explained). With the body alone it runs from about two thirds to the evolved pace. A whole
          agent at another tempo is still a well-made agent: its neurons are matched to how far it moves in the time they
          take. Change one without the other and that match is gone.
        </p>
        <p>
          That is a small version of a point the site keeps returning to. A circuit’s time constants mean something only
          against the body and world they evolved with; the <a href="#/explore/body">What the body contributes</a>{' '}
          page makes the same case for a walker’s leg.
        </p>
        <Aside title="This site’s choices">
          <p>
            The model is a port of the authors’ published code (Severino’s <i>Evolving_Interaction</i>), checked against
            the original to rounding. The agents are not theirs. This site ran 440 searches with its own evolutionary
            search at a coarser time step; two pairs held their score at the model’s fine step, and this page uses the
            better one (0.997). The authors ran 1,000 searches and analyzed many pairs, which is why they can say what is
            typical and this page cannot: its band of twice either way is one pair’s, and the second pair’s band of a
            tenth either way shows how much pairs differ.
          </p>
          <p>
            As in the authors’ analysis, a partner’s pace is changed by scaling its time step, here written as a rate on
            its neurons and its movement. “Ends together” means within 2 units for the last 100 of 1,600 time units,
            from 12 starting gaps with nothing else on the ring. The thing that answers, the brain-or-body split and the
            account of the rhythm are this site’s additions and analysis. The paper’s account of its own agents differs
            in detail: there, a touch pulls the circuit into a region of its state space that the fixed object and the
            shadow do not reach.
          </p>
        </Aside>
      </Section>

      <Section id="summary" n={6} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>Two copies of one three-neuron circuit find each other on a ring and pass by a fixed object and a shadow, with one touch sensor each.</li>
            <li>They stay together by a rhythm at the edge of each other’s reach: a full touch slowly sends each forward and apart, and a fading touch sends each back. The circuit never rests on an equilibrium; it travels between them.</li>
            <li>The rhythm needs an answer. The agent stays with a thing that moves in reply to it about as much as a partner would, and leaves one that answers too little, too much, or not at all.</li>
            <li>It also needs the answer in time. This pair keeps a partner living between half and twice its pace; the authors’ pairs managed about ten times, and another of this site’s only a tenth.</li>
            <li>Outside the band, a slow partner is felt as a fixed object is and a fast one as a shadow is, as the paper found.</li>
            <li>Changing only the partner’s neurons or only its movement is tolerated less than changing both together.</li>
          </ul>
        </div>
        <p>
          Next: <a href="#/explore/referential">Referential communication</a>, where two agents that sense each other only
          up close have to pass on something one of them knows. For more on circuits that work on the way and never at
          rest, see the section “Systems that never settle” of <a href="#/explore/limits">What the method can’t do yet</a>.
        </p>
        <Sources ids={['severino2025', 'severino2026']} more={['auvray2009', 'izquierdo2022', 'beer2023']} />
      </Section>
    </Article>
  );
}
