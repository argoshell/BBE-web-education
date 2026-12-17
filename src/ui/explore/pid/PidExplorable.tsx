// "Partial information": the partial information decomposition of Williams & Beer (2010), built up from logic gates, with
// its later criticism and Beer & Williams' (2015) use of synergy in an agent. Numbers checked in tests/pid.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { AgentSynergyFigure, DecompositionFigure, LatticeFigure, SourcesFigure, SpecificFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Two witnesses' },
  { id: 'sources', title: 'What each source tells' },
  { id: 'adding', title: 'Information doesn’t add' },
  { id: 'parts', title: 'Four parts' },
  { id: 'imin', title: 'Redundancy, outcome by outcome' },
  { id: 'lattice', title: 'More sources' },
  { id: 'open', title: 'Not settled' },
  { id: 'agent', title: 'Inside an agent' },
  { id: 'summary', title: 'What you built' },
];

export function PidExplorable() {
  return (
    <Article id="pid" sections={sections}>
      <Section id="hook" n={0} title="Two witnesses">
        <p className="xp-lede">
          Two witnesses describe the same event. Sometimes they say the same thing, and hearing the second adds nothing. Sometimes
          each saw something the other missed. And sometimes neither story makes sense alone, but together they settle it.
        </p>
        <p>
          The same three cases arise whenever two variables carry information about a third: two neurons about a stimulus, a
          sensor and a body’s position about an object. <a href="#/explore/infodyn">Two lenses</a> used a tool that tells them
          apart, the partial information decomposition that Paul Williams and Randall Beer introduced in 2010. This page builds
          it from logic gates, shows where it is still argued over, and comes back to the agent at the end.
        </p>
      </Section>

      <Section id="sources" n={1} title="What each source tells">
        <p>
          The mutual information between two variables is how much knowing one narrows down the other, on average. It is measured
          in bits: if S is a fair coin, knowing it exactly is one bit, and a variable that settles it carries one bit about it.
          The figure computes it for a target S made from two inputs, A and B, by a logic gate.
        </p>
        <WhenNear minHeight={420}><SourcesFigure /></WhenNear>
        <p>
          For a copy of A, A carries everything and B nothing, and the two together carry what A does. When both inputs are the
          same bit, each carries everything, and together still only that. XOR is the strange one. Knowing A alone tells nothing
          about S, since S is equally likely to be 0 or 1 whatever A is; the same for B. Yet the two together fix S completely.
        </p>
      </Section>

      <Section id="adding" n={2} title="Information doesn’t add">
        <p>
          The bars for the sum and for both together rarely agree. The gap between them, I(S; A, B) − I(S; A) − I(S; B), has a
          name, interaction information, and it was for a long time the usual way to measure how sources interact. When it is
          positive, the sources give more together than apart; when negative, they overlap. (Some authors use the opposite sign,
          under the same name or as co-information; this page follows Williams and Beer.) Its sign has puzzled people, since an amount of
          information that can be negative is hard to interpret.
        </p>
        <p>
          Williams and Beer argued that the sign mixes two different things. Overlap and the extra that comes only from
          combining can both be present at once, and interaction information is their difference, so they can cancel.
        </p>
        <Predict question="Suppose A and B share one bit, and each also has a private bit; S is the shared bit together with the XOR of the private bits. What is the interaction information?"
          options={[{ label: 'negative: the shared bit is redundant' }, { label: 'zero', correct: true }, { label: 'positive: the XOR is synergistic' }]}>
          It is zero. Each input gives one bit about S (the shared bit), together they give two, and 2 − 1 − 1 = 0. A measure that
          reads zero as “no interaction” would miss both a whole bit of redundancy and a whole bit of synergy. The next figure
          has this gate.
        </Predict>
      </Section>

      <Section id="parts" n={3} title="Four parts">
        <p>
          Williams and Beer split what the two inputs give about S into four parts that cannot be negative: a part both give
          (redundant), a part only A gives, a part only B gives, and a part only the two together give (synergy). What A gives
          alone is its unique part plus the redundant part; likewise for B; and everything together is all four.
        </p>
        <WhenNear minHeight={440}><DecompositionFigure /></WhenNear>
        <p>
          Those are three equations for four unknowns, so one more ingredient is needed: a way to measure the redundant part.
          Once it is fixed, the other three follow. Interaction information turns out to be synergy minus redundancy, which is
          why its sign could mislead.
        </p>
      </Section>

      <Section id="imin" n={4} title="Redundancy, outcome by outcome">
        <p>
          The measure Williams and Beer proposed, I<sub>min</sub>, works one outcome of S at a time. For each value s, it asks how
          much each source tells about that particular value: its <i>specific information</i>. It takes the smaller of the two,
          the amount both are sure to provide about s, and averages over the values of S, weighted by how likely each is.
        </p>
        <WhenNear minHeight={440}><SpecificFigure /></WhenNear>
        <p>
          With AND, either input being 0 says a lot about S being 0, but S is usually 0 anyway, so the specific information
          about it is small; when S is 1, each input tells a full bit. Both inputs are equally informative about each outcome,
          so their redundancy is everything either gives, and the rest of what they give together is synergy.
        </p>
        <Aside title="Why not the smaller of the two totals?">
          <p>
            Taking the smaller of I(S; A) and I(S; B) would count two sources as redundant whenever both are informative, even
            if one tells only about some values of S and the other only about others. Going outcome by outcome counts as
            redundant only what both tell about the same outcomes.
          </p>
        </Aside>
      </Section>

      <Section id="lattice" n={5} title="More sources">
        <p>
          With more than two sources, the parts multiply. Some information is shared by all three, some by two of them, some
          only by a pair taken together but shared with the third alone, and so on. Williams and Beer showed that the parts are
          arranged in a lattice, each with its own amount of information, and that I<sub>min</sub> fixes them all.
        </p>
        <WhenNear minHeight={400}><LatticeFigure /></WhenNear>
        <p>
          The number of parts grows very fast with the number of sources, which limits the decomposition in practice to a few
          variables at a time. Studies of agents and neurons usually take sources two at a time.
        </p>
      </Section>

      <Section id="open" n={6} title="Not settled">
        <Predict question="Let A and B be independent fair bits, and let S be the pair (A, B), a copy of both. How much of what they give about S should count as redundant?"
          options={[{ label: 'none: A and B share nothing', correct: true }, { label: 'one bit' }, { label: 'two bits' }]}>
          Intuitively none: A gives S’s first digit and B its second, a bit unique to each. I<sub>min</sub> says otherwise.
          Choose S = (A, B) in the outcome-by-outcome figure: for every outcome, each input tells exactly one bit, so I<sub>min</sub>
          counts one bit as redundant and, to make up the two, one bit as synergy.
        </Predict>
        <p>
          The trouble is that I<sub>min</sub> compares how <i>much</i> each source tells about an outcome, not <i>what</i> it
          tells. Malte Harder, Christoph Salge and Daniel Polani (2013) made this criticism with this very example, a problem
          Virgil Griffith had noted before them. They asked that when S is just a copy of both sources, the redundancy be what
          the sources share with each other, here nothing, and built a measure that does so. For each value of A it takes the
          picture of S that value gives, finds the nearest picture that some mix of B’s values could give, and counts only
          what survives; the redundancy is the smaller of the two directions.
        </p>
        <p>
          Nils Bertschinger and colleagues (2014) started instead from unique information: A knows something B does not only
          if some decision about S could be made better knowing A than knowing B. That, they argued, depends only on how S
          goes with A and how S goes with B, each pair on its own. So they consider every joint distribution with those two
          pairings, take as A’s unique information the least that A adds to B in any of them, and derive redundancy and
          synergy from it.
        </p>
        <p>
          On the copy, both measures give no redundancy, a bit unique to each input and no synergy; in general they put the
          redundancy of a copy at what the inputs share with each other. On XOR, AND and the shared bit with XOR, with even
          odds, they agree with I<sub>min</sub>. AND is itself disputed: its inputs are independent, yet all three measures
          count 0.31 bits as redundant, which Harder and colleagues defend as redundancy created by the mechanism and others
          reject. Both new measures handle two sources only, and Bertschinger and colleagues report that the copy property
          cannot hold on Williams and Beer’s lattice for more sources with every part nonnegative. So the lattice still frames
          the question, but which measure should fill it, and for more than two sources whether any can, is still open.
        </p>
      </Section>

      <Section id="agent" n={7} title="Inside an agent">
        <p>
          Beer and Williams (2015) used the decomposition in their study of an agent that compares the sizes of two circles,
          the agent of <a href="#/explore/infodyn">Two lenses</a>. One version, the active agent, moves during the first circle
          by a distance that depends on its size, keeping the size in its position. When the second circle falls, what a
          sensor sees depends both on the circle’s size and on where the agent is.
        </p>
        <WhenNear minHeight={360}><AgentSynergyFigure /></WhenNear>
        <p>
          In Beer and Williams’ active agent, a sensor alone carried no information about the second circle’s size, but the
          sensor and the agent’s position together did: the information was purely synergistic. In the site’s active agent,
          evolved separately, the sensors carry some information on their own, and the synergy with position is there as well.
          Neither the sensor nor the position contains the size; it is in their relation, which the agent set up by moving.
        </p>
      </Section>

      <Section id="summary" n={8} title="What you built">
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Information from two sources doesn’t add: together they can give less than the sum (overlap) or more (synergy).</li>
            <li>Interaction information is synergy minus redundancy, so its sign can hide both.</li>
            <li>The partial information decomposition splits what two sources give into redundant, unique and synergistic parts, none negative.</li>
            <li>It needs a measure of redundancy; Williams and Beer’s I<sub>min</sub> takes the smaller specific information, outcome by outcome.</li>
            <li>The parts form a lattice that grows very fast with the number of sources.</li>
            <li>I<sub>min</sub> counts a bit of the two-bit copy as redundant; later measures count none but handle only two sources; the choice is still open.</li>
            <li>In an agent, synergy can show information carried by a relation, such as between a sensor and the body’s position.</li>
          </ul>
        </div>
        <Sources ids={['williamsBeer2010', 'beerWilliams2015', 'harder2013', 'bertschinger2014']}>
          <p>
            The decomposition, the lattice and their sizes are computed by the site and checked in its tests, as is the agent
            figure’s synergy, from the active agent of Two lenses. Harder, Salge and Polani (2013) and Bertschinger and
            colleagues (2014) were read in their arXiv versions. What Not settled says their measures give on a copy is
            computed by the site (it is what the inputs share) and checked in its tests; their values on XOR, AND and the
            shared bit with XOR, and the dispute over AND, are taken from the two papers.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
