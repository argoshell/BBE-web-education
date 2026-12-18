// "Referential communication": Williams, Beer & Gasser (2008). Two agents on a circle sense each other only up close;
// the sender also senses where a target is, and the pair is scored on whether the receiver gets there. Communication as
// coordinated behaviour rather than signals carrying information, the paper's three marks of referential
// communication, the free condition's strategies, and the confined sender's "words" and continuous "pointing".
// Model in src/sim/agents/minimal/referential.ts; analysis in src/sim/analysis/referential.ts; claims checked in
// tests/referential.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Figure, Predict, WhenNear } from '../widgets';
import { refAssumptions } from '../../../sim/agents/minimal/referential';
import { refPreset } from '../../../sim/analysis/referential';
import { BlindFigure, FanFigure, GeneralizationFigure, OneTrackFigure, PairsTable, PerTargetFigure, RingFigure } from './figures';

const pct = (v: number) => `${Math.round(v * 100)}%`;
const PRESET_FIT = { free: refPreset('free').fitness, discrete: refPreset('discrete').fitness, continuum: refPreset('continuum').fitness };

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Telling someone where to go' },
  { id: 'world', title: 'Two agents on a circle' },
  { id: 'free', title: 'Going along' },
  { id: 'refer', title: 'What counts as telling' },
  { id: 'words', title: 'Four places, four dances' },
  { id: 'point', title: 'Pointing' },
  { id: 'cut', title: 'When is it said?' },
  { id: 'summary', title: 'What you built' },
];


export function ReferentialExplorable() {
  return (
    <Article id="referential" sections={sections}>
      <Section id="hook" n={0} title="Telling someone where to go">
        <p className="xp-lede">
          A honeybee that has found food comes home and dances. The direction and length of her runs match the direction and
          distance of the food, and bees that follow the dance fly there, to a place they have never been. The dance is
          about something far away.
        </p>
        <p>
          The usual account of communication is that one animal sends a signal carrying information and another decodes it.
          Paul Williams, Randall Beer and Michael Gasser (2008) started from a different account, which they traced to
          Maturana’s autopoietic theory: communication happens whenever one agent’s behaviour shapes another’s, so it is a
          kind of coordinated behaviour, with no signals assumed. Signals and information, if there are any, are for an
          observer to find afterwards. That view had been modelled mostly on tasks like deciding who leads. Could it also
          produce communication <i>about</i> something distant, as the dance does?
        </p>
      </Section>

      <Section id="world" n={1} title="Two agents on a circle">
        <p>
          Two agents live on a circle and can pass through each other. Each has two short-range sensors, one looking each way
          round the circle, that respond only when the other agent is within an eighth of a half-turn (22.5°). They have no
          other channel: no sounds, no lights. Each is driven by a small continuous-time recurrent neural network, five
          interneurons and two motor neurons, whose difference sets its speed.
        </p>
        <p>
          One agent, the <i>sender</i>, also senses where a target is relative to itself. The other, the <i>receiver</i>,
          senses only where it is on the circle. Both start close together, and after 80 time units the pair is scored on
          how near the receiver is to the target, then again 10 units later to make sure it stays. The two circuits were
          evolved together, as a pair, and never told what the sensors mean.
        </p>
        <WhenNear minHeight={520}><RingFigure /></WhenNear>
        <Aside title="Reading the score">
          <p>
            A trial scores 1 when the receiver ends on the target and 0 when it ends on the opposite side of the circle, so
            a receiver parked anywhere, with the targets spread round the whole circle, would average 50%. When all the
            targets lie in one half of the circle, as in the later conditions, a receiver that ignores the sender and parks
            in the middle of that half already scores 67% on four targets and 72% on ten. Scores well above that are what
            show the sender getting through.
          </p>
        </Aside>
      </Section>

      <Section id="free" n={2} title="Going along">
        <p>
          In the first condition the sender may go anywhere, and the targets are spread round the whole circle. The paper
          found two kinds of solution among its twenty runs. In <i>shepherding</i>, the sender heads for the target and
          keeps the receiver with it by bumping it along, then stops there. In <i>sit and wait</i>, the sender goes to a spot
          a fixed distance from the target and stops; the receiver goes round until it finds the sender, then sets itself
          that same distance away, which puts it on the target.
        </p>
        <WhenNear minHeight={420}><OneTrackFigure cond="free" /></WhenNear>
        <p>
          The table lists this site’s five best pairs for this condition: how often the two are in touch, and how much the
          place where the sender ends, measured from the target, varies between trials. A pair that sits and waits ends at
          nearly the same distance from the target every time, and stops touching the receiver early; one that shepherds
          ends near the target and is in touch for much of the trial.
        </p>
        <p>
          Both kinds turned up here. Pair 15 sits and waits: its sender always stops about a third of the way round the
          circle from the target, within a few degrees, and the two have parted for good by time 60. Pairs 10 and 12
          shepherd: their senders end near the target and the two are in touch about half the time. The other two fit
          neither description cleanly, and this page does not try to classify them.
        </p>
        <WhenNear minHeight={260}><Figure caption={<span>Each pair’s score on the targets and starts it was evolved on and on a finer grid of unseen ones (36 targets × 12 starts), the share of time the two sense each other, and how much the sender’s final place relative to the target varies.</span>}><PairsTable cond="free" /></Figure></WhenNear>
        <Predict question="Is shepherding the receiver to the target the kind of communication the bee’s dance is?"
          options={[{ label: 'yes: the receiver ends up at the target' }, { label: 'no: the sender has to go along', correct: true }]}>
          No. The receiver gets there, but only because the sender is there with it the whole way. Sitting and waiting is
          no better: the sender marks the place with its own body, and the receiver must come to it. Neither is about a
          place the sender is not.
        </Predict>
      </Section>

      <Section id="refer" n={3} title="What counts as telling">
        <p>
          Williams, Beer and Gasser gave three marks of referential communication, stated in terms of behaviour rather than
          signals. The interaction must constrain what the receiver does next, out of all it might do. What it does must
          change with the thing referred to: a different target, a different destination. And the interaction must be
          separated from what it refers to, in space or time: the dance happens in the hive, not at the food.
        </p>
        <p>
          The free condition meets the first two but not the third. So they took a step the bees might have taken: keep the
          talk at home. The sender is held within 45° either side of where it starts, and every target lies in the far half
          of the circle, more than 45° beyond the sender’s reach. Now the agents cannot be together when the receiver arrives.
        </p>
      </Section>

      <Section id="words" n={4} title="Four places, four dances">
        <p>
          With four targets, each pair found a way. The sender does something different for each target: a different
          pattern of moves inside its zone, so that the receiver meets it at different times and places, and leaves for a
          different destination.
        </p>
        <WhenNear minHeight={700}><PerTargetFigure cond="discrete" /></WhenNear>
        <p>
          What happens for a target between two of the four? In the paper, the receiver went to one of the four anyway,
          switching sharply from one to the next as the target moved, so that a plot of where it ends against the target
          was a staircase. The sender had a few patterns, each sending the receiver to one place. In that sense, the authors
          suggest, the patterns are like words: a small set of signs, each standing for one place.
        </p>
        <p>
          This site’s pairs are less tidy. Most of them, including the best, send the receiver to places between the four
          as well, sliding more or less smoothly from one to the next; one pair comes close to the paper’s staircase. Try
          the pairs in the figure.
        </p>
        <WhenNear minHeight={420}><OneTrackFigure cond="discrete" /></WhenNear>
        <WhenNear minHeight={380}><GeneralizationFigure cond="discrete" stepGoal /></WhenNear>
      </Section>

      <Section id="point" n={5} title="Pointing">
        <p>
          The dance is not a vocabulary of a few places; a continuous change in the dance gives a continuous range of
          directions and distances. Pointing with a finger works the same way. To push for that, the third condition uses
          ten targets across the far half of the circle, with the sender confined as before.
        </p>
        <WhenNear minHeight={420}><FanFigure cond="continuum" /></WhenNear>
        <p>
          In the paper’s best pair the exchange came down to two crossings: the receiver passes the sender, turns back,
          passes it again and goes on round. For targets further round, the first crossing came earlier and the second
          later, and the receiver travelled further. The timing of the crossings varied smoothly with the target, and so did
          where the receiver ended: a continuous sign, like pointing, rather than a few words.
        </p>
        <p>
          This site’s best pair also meets the receiver in two crossings, early in the trial, around times 15 and 30. The
          first comes earlier the further round the target is, as in the paper; the second hardly moves. Where the
          receiver ends follows the target smoothly through the middle of the range, but levels off near both ends, so
          targets close to 90° or 270° are missed by more. Pair 5 follows the target all the way, rising with every step.
        </p>
        <WhenNear minHeight={340}><GeneralizationFigure cond="continuum" /></WhenNear>
      </Section>

      <Section id="cut" n={6} title="When is it said?">
        <p>
          The paper’s third mark asks for separation between the exchange and its object. One way to see the separation is
          to cut the line part way through a trial: from some moment on, neither agent senses the other. If the receiver
          still arrives, its course was already set. This test is this site’s own, not the paper’s.
        </p>
        <WhenNear minHeight={360}><BlindFigure /></WhenNear>
      </Section>

      <Section id="summary" n={7} title="What you built">
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Two agents on a circle, sensing each other only up close, with no channel for signals; the sender senses a target, the receiver only where it is.</li>
            <li>Communication taken as coordinated behaviour: one agent’s behaviour shaping another’s.</li>
            <li>Three marks of referential communication: the receiver’s behaviour is constrained, varies with the referent, and the exchange is separated from it.</li>
            <li>A free sender shepherds the receiver or waits at a marked spot: neither is separated from the target.</li>
            <li>A sender kept at home uses a few distinct patterns for a few targets, like words, or a smoothly varying one for a continuum, like pointing.</li>
          </ul>
        </div>
        <Aside title="Where this differs from the paper">
          <p>
            No code was published for this experiment. The model follows the paper’s description, with these choices
            where it is silent:
          </p>
          <ul>{refAssumptions.map((x) => <li key={x}>{x}</li>)}</ul>
          <p>
            The pairs were evolved with this site’s evolutionary search (the one the labs use), not the paper’s genetic
            algorithm: a population of 100 rather than 400, run once per condition from 15 random starts, for 1,500
            generations with the sender free and 3,000 with it confined (the paper ran 2,000 and 10,000). The paper’s best
            pairs scored 99% or more in every condition. This site’s best score {pct(PRESET_FIT.free)} with the sender free,
            {' '}{pct(PRESET_FIT.discrete)} on four targets and {pct(PRESET_FIT.continuum)} on ten, so they are rougher
            solutions than the paper’s and differ from them in places, as the sections say.
          </p>
          <p>
            The model uses this site’s own exponential, sine and cosine, so every browser computes the same trials.
          </p>
        </Aside>
        <Sources ids={['williams2008b']} more={['maturanaVarela1980', 'auvray2009']}>
          <p>
            The pairs are this site’s own, evolved following Williams, Beer and Gasser (2008); the paper’s analyses are
            repeated on them and checked in the site’s tests.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
