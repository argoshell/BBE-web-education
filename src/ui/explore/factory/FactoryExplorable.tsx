// "A factory that makes itself": the first computer model of autopoiesis (Varela, Maturana and Uribe 1974), with Beer's
// (2024) introduction and McMullin's (2004) missing rule. The claims on the page are checked in tests/scl.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { FormationFigure, Glyph, LifetimeFigure, ReactionsFigure, RepairFigure, SandboxFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'factory', title: 'Self-production' },
  { id: 'chemistry', title: 'Three molecules, three reactions' },
  { id: 'forms', title: 'A cell forms' },
  { id: 'repair', title: 'Repair and turnover' },
  { id: 'decay', title: 'How fast can the parts wear out?' },
  { id: 'missing', title: 'The rule that went missing' },
  { id: 'autopoietic', title: 'Is it autopoietic?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function FactoryExplorable() {
  return (
    <Article id="factory" sections={sections}>
      <Section id="factory" n={0} title="Self-production">
        <p className="xp-lede">
          A factory takes in raw materials and turns out products, phones or aircraft, that are quite unlike the factory
          itself. Its own machines wear out, and their replacements come from other factories. Now suppose it made its own
          spare parts, and then gave all its work over to that: raw materials still come in and waste still goes out, but
          the only thing it produces is itself. Could a few kinds of molecule, bumping into one another, build something
          like that and keep it going?
        </p>
        <p>
          Randall Beer (2024) offers this picture of what Humberto Maturana and Francisco Varela meant by
          <i> autopoiesis</i>, self-production. An autopoietic system is a network of processes that produces the components
          whose interactions make up that same network (self-production), and that builds and keeps up its own boundary
          (self-distinction). It is not reproduction: a self-reproducing system makes another one like itself, while a
          self-producing system makes itself, all the time.
        </p>
        <p>
          In 1974 Varela, Maturana and Ricardo Uribe published the first account of autopoiesis in English, and with it one
          of the earliest computer simulations aimed at a basic question in biology: a tiny artificial chemistry on a grid,
          in which something like a cell might make itself. This page rebuilds that model, and you can watch it work.
        </p>
        <WhenNear minHeight={480}><FormationFigure /></WhenNear>
      </Section>

      <Section id="chemistry" n={1} title="Three molecules, three reactions">
        <p>
          The model’s world is a grid. Most of its cells hold <i>substrate</i> <Glyph kind="S" />, the raw material; one
          holds a <i>catalyst</i> <Glyph kind="K" />. Things move about at random, one cell at a time, and react when they
          meet. There are three reactions.
        </p>
        <WhenNear minHeight={260}><ReactionsFigure /></WhenNear>
        <p>
          Motion has rules of its own. Substrate moves only into holes, but it can slip through a single thickness of bonded
          links. Links and the catalyst are heavier: they push substrate aside, and the catalyst can push free links too, but
          neither can pass a bonded link. Bonded links do not move at all. So a closed chain of bonded links is a membrane
          that lets substrate in and keeps links and the catalyst inside.
        </p>
        <p>
          Bonds have rules too: a link holds at most two, so chains do not branch, and the angle at a link between its two
          bonds must be at least a right angle (Varela, Maturana and Uribe’s Figure 4).
        </p>
        <Predict question="On this page each link decays with probability 0.005 per step, so a single link lasts 200 steps on average. A membrane of 20 links: how often does one of them break?"
          options={[{ label: 'about every 200 steps' }, { label: 'about every 10 steps', correct: true }, { label: 'about every 4,000 steps' }]}>
          Each of the 20 links has its own 0.005 chance each step, so the membrane loses a link with a chance of about 0.1
          per step: once every 10 steps or so. The authors point out that failures grow with the size of a structure, while
          repair is slow, since it waits on links being made and wandering to the gap. That is what limits how big a cell can
          be.
        </Predict>
      </Section>

      <Section id="forms" n={2} title="A cell forms">
        <p>
          Start the grid with nothing but substrate and one catalyst, as the 1974 paper does, and watch the first figure
          again (or press <i>New run</i>). The catalyst makes a link at almost every step. The links drift away, meet, and
          bond into chains. Every so often chains close round the catalyst, and then something changes: the links it makes
          next are trapped inside with it.
        </p>
        <p>
          In the site’s tests a lone catalyst on a 24 × 24 grid ends up inside a closed membrane, with room for at least five
          other cells, in 19 or more runs out of 20, usually within a hundred steps. The figure tints the room inside a closed
          membrane, and counts it as a cell only when there is that much room: a catalyst sealed into a pocket of its own
          links is a crust, not a cell, because it has nowhere to put the links it makes.
        </p>
      </Section>

      <Section id="repair" n={3} title="Repair and turnover">
        <p>
          Once closed, the membrane keeps breaking, because its links decay. What makes the closed chain more than a ring is
          what happens next: links made inside, with nowhere else to go, drift into the gap and bond to the chain ends on
          either side. The authors’ Figure 2 shows a break being mended over four successive steps.
        </p>
        <WhenNear minHeight={560}><RepairFigure /></WhenNear>
        <p>
          A gap left by a decayed link is usually mended within about ten steps; the two links you break leave a wider gap,
          which takes about twenty. But gaps open so often
          that at this decay rate the membrane is open about half the time: this version’s cell is a leaky one.
          Over a thousand steps or so, every link the cell started with decays and is replaced, and the cell can still be
          there. The parts change; what persists is the way they are related.
        </p>
        <Aside title="Does the cell keep its shape?">
          <p>
            No. The ring you start with is a square, 6 cells across, with 16 cells of room inside. Within a few hundred steps
            it has become a rounder, thicker and smaller enclosure, with room for about four to seven cells, and it keeps
            changing shape as it is repaired. The authors make the point that the cell is not defined by its shape: if all
            its processes were stopped while the catalyst was enclosed, what remained would be a fixed arrangement, like a
            crystal, and not an autopoietic unity. Pausing the figure does exactly that.
          </p>
        </Aside>
      </Section>

      <Section id="decay" n={4} title="How fast can the parts wear out?">
        <p>
          The decay probability is the model’s one adjustable number, and the authors report that it has to be less than
          about 0.01 per step for any lasting structure to form (and that a closed structure needs at least about ten links
          to have any room inside).
        </p>
        <WhenNear minHeight={320}><LifetimeFigure /></WhenNear>
        <p>
          This version agrees about the limit. Cells last longest, a median of over a thousand steps, at decay
          probabilities from 0.005 to 0.01. At 0.02 they last a few hundred steps, and at 0.05 the membrane falls apart
          almost at once. More surprising is the other end: with very little decay, cells die sooner. Links made inside
          pile up, and with nothing to break them they bond to the membrane and to one another, until the catalyst is
          walled into a pocket with too little room. In this version, at least, a cell needs its parts to wear out.
        </p>
      </Section>

      <Section id="missing" n={5} title="The rule that went missing">
        <p>
          When Barry McMullin tried to rebuild this model in the 1990s, his cells kept failing in the same way, as did two
          other independent attempts: links inside the membrane bonded to one another and stopped moving, so they were not
          free to patch the gaps, and they clogged the inside until the catalyst had no room to make more. Then a shipment of
          Varela’s old papers turned up from the University of Chile, with an early description of the model and a listing
          of a version of the original FORTRAN program. With them, McMullin and Varela found an interaction the paper had
          left out, <i>chain-based bond inhibition</i>: free links close to the membrane, or to any chain, may not bond to
          one another, though they can still bond to a chain’s end. With it put back, the paper’s self-repair was easily
          reproduced (McMullin 2004). McMullin adds that the rule is enough only while the cell is fairly small.
        </p>
        <p>
          The chart’s second series shows what happens without that rule in this version. At decay probabilities of 0.005
          and below, where links have time to crowd together, cells without it die sooner, often in half the time or less.
          At 0.01 and above it doesn’t help: links decay before they can crowd together.
        </p>
        <p>
          This version also needed two rules of its own, which you can switch off in the sandbox at the end. With the
          published rules, and McMullin’s, the catalyst here kept walling itself in: each new link is made right next to it
          and bonds there at once. So here, links next to a catalyst do not bond, and the catalyst moves on only one step in
          twenty (the paper calls it the most massive of the components, and in its Figure 1 it barely moves). These are
          guesses at what the original program did, not facts about it.
        </p>
        <Aside title="Every choice this version makes">
          <ul>
            <li>The grid is a rectangle, not a torus, as in the paper. Neighbours are numbered as in its Figure 3. Things move to one of the four side neighbours; reactions and bonds use all eight.</li>
            <li>Each step runs the appendix’s phases in order: substrate moves into holes (also through one thickness of bonded links), free links move, the catalyst moves, the catalyst makes at most one link, and links decay. Within a phase, things are taken in a random order.</li>
            <li>A link that moves or is made bonds if it can: to two chain ends at once, else to one chain end (and perhaps a free link), else to free links. When a link decays, the chain ends around it rebond where they can.</li>
            <li>The angle at a link between its two bonds is at least 90 degrees, and two diagonal bonds may not cross.</li>
            <li>A decaying link leaves substrate where it was, and puts its second unit of substrate into a neighbouring hole if there is one. The paper does not say where it goes; here it is lost if there is no hole.</li>
            <li>Bond inhibition: McMullin (2004) says free links near the membrane or any chain may not bond to one another; Beer (2024) puts it as bonding with a doubly bonded link. Here, a free link with a doubly bonded link among its eight neighbours bonds only to chain ends, and other free links may not bond to it.</li>
            <li>Ours: links next to a catalyst do not bond, and the catalyst tries to move on only 5% of steps.</li>
            <li>A cell counts as closed when the cells the catalyst could reach, moving sideways and never through a bonded link, do not touch the edge of the grid, and as a cell when there are at least six of them.</li>
          </ul>
          <p>
            McMullin needed the original program to reproduce the paper; this version was built without it, so its cells
            are not the 1974 cells, and they are leakier than the paper’s figures. What it does show is the phenomenon the paper
            describes: a membrane that forms, breaks, and is repaired from inside.
          </p>
        </Aside>
      </Section>

      <Section id="autopoietic" n={6} title="Is it autopoietic?">
        <p>
          The 1974 paper ends with a key of six questions for deciding whether a unity is autopoietic. In brief: Can you
          find its boundary by interacting with it? Does it have components? Do the components behave by fixed rules, as
          parts of a mechanism? Do the components of the boundary make the boundary themselves, by how they relate to one
          another? Are the boundary’s components produced inside the unity, from what comes in through the boundary? And
          are all its other components produced the same way, apart from any that take a necessary, permanent part in the
          producing?
        </p>
        <p>
          The model’s cell passes each in turn. Its membrane is found by what it stops: links and the catalyst stay inside.
          It is made of substrate, links and a catalyst, which follow the model’s rules. The membrane’s links hold it
          together by bonding to one another. And they are made inside the cell, by the catalyst, from substrate that came in
          through the membrane.
        </p>
        <p>
          The last question is where the argument has been. The catalyst is not made by the cell. The authors answer this
          with the last clause of their key, which lets a permanent component count if the production needs it. Beer notes
          that the catalyst has been a point of some controversy, and that the key itself never received the attention it
          deserved.
        </p>
        <p>
          McMullin (2004) finds the key’s exception clumsy but thinks some exception is needed anyway, since the substrate
          comes from outside too, and later models make the catalyst as well. He raises a different doubt. With bond
          inhibition, two cells side by side tend to merge rather than stay apart, so by his test of individuality, whether
          two cells in contact keep their separate identities, the 1974 cell is not properly autopoietic. He calls that
          conclusion controversial, and notes that the experiments behind it were not presented in detail. The sandbox’s
          three catalysts are a place to look.
        </p>
        <p>
          The model is also hard to analyse: it is random, and what matters, the network of productions, has to be read off
          a jumble of molecules. Beer later took the same questions to a simpler world, Conway’s Game of Life, where every
          process can be listed and every perturbation counted. That is the next page,
          <a href="#/explore/glider"> autopoiesis in the Game of Life</a>.
        </p>
      </Section>

      <Section id="sandbox" n={7} title="Your turn">
        <p>The whole model, with every rule this page discusses on a switch.</p>
        <WhenNear minHeight={640}><SandboxFigure /></WhenNear>
        <ul>
          <li>Turn off <i>no bonding next to a catalyst</i> and start from one catalyst. What does the catalyst do to itself?</li>
          <li>Start from a cell, turn off bond inhibition, and set the decay probability to 0.001. Where do the new links go?</li>
          <li>Start from three catalysts. Do they make three cells, one big one, or none?</li>
          <li>Put a catalyst outside a cell, next to its membrane. Does the cell survive the links made outside?</li>
        </ul>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Autopoiesis is self-production: a network of processes that makes the components that make it, including its own boundary.</li>
            <li>In the 1974 model a catalyst makes links from substrate; the links bond into a membrane round the catalyst that lets substrate in and keeps links inside.</li>
            <li>The membrane keeps breaking and is mended from inside, so the cell outlasts every one of its parts.</li>
            <li>Decay must be slow enough for repair to keep up, below about 0.01 per step, and in this version fast enough to stop the inside filling up.</li>
            <li>The published rules were not enough: McMullin and Varela found a missing one in a listing of the original program, and this version needed two guesses of its own.</li>
            <li>Whether the cell is autopoietic is argued over: it needs a catalyst it does not make, and, McMullin argues, neighbouring cells merge instead of staying apart.</li>
          </ul>
        </div>
        <Sources ids={['varela1974', 'beer2024', 'mcmullin2004']} more={['maturanaVarela1980', 'beer2015']}>
          <p>
            The model on this page is a reconstruction from the published algorithm, with the choices listed in section 5. The
            claims about it (formation, repair, turnover, the decay limit and the effect of bond inhibition) are measured by
            the site’s tests. The story of the missing rule follows McMullin (2004). Neither he nor Beer (2024) gives the
            rule’s exact form: here it follows Beer’s wording (a doubly bonded neighbour), which is narrower than McMullin’s
            (any chain nearby). McMullin and Varela’s detailed account and the recovered program were not on hand.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
