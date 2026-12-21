// "Autopoiesis in the Game of Life": a glider as an autopoietic unity, its organization and boundary, its cognitive
// domain and structural coupling (Beer 2004, 2014, 2015). Every number on the page is checked in tests/glider.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { CouplingCountFigure, CouplingFigure, MapFigure, PerturbFigure } from './domain';
import { OrganizationFigure, ProcessFigure, SandboxFigure, SoupFigure } from './figures';
import { St } from './parts';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Is a glider alive?' },
  { id: 'physics', title: 'A physics, not a biology' },
  { id: 'organization', title: 'What a glider is made of' },
  { id: 'domain', title: 'Everything a glider can survive' },
  { id: 'map', title: 'The glider’s map' },
  { id: 'coupling', title: 'A world with the same physics' },
  { id: 'alive', title: 'So, is it alive?' },
  { id: 'sandbox', title: 'Your turn' },
];

export function GliderExplorable() {
  return (
    <Article id="glider" sections={sections}>
      <Section id="hook" n={0} title="Is a glider alive?">
        <p className="xp-lede">
          Start Conway’s Game of Life from a random scatter of cells and watch. Most of the activity dies away within a few
          hundred updates. What is left are a few patterns that last: blocks that sit still, blinkers that flip back and
          forth, and gliders that crawl across the lattice.
        </p>
        <SoupFigure />
        <p>
          A glider moves one cell diagonally every four updates, and none of its cells moves with it: at each update some
          cells turn ON ahead of it and others turn OFF behind. If it is never made of the same cells twice, what makes it the
          same glider? And when something gets in its way, what decides whether it carries on or falls apart?
        </p>
        <p>
          Humberto Maturana and Francisco Varela asked the same questions about living cells, whose molecules are also
          replaced all the time. Their answer was <i>autopoiesis</i>, self-production: a living thing is a network of
          processes that keeps producing the components that make up that same network. Randall Beer took the glider as the
          simplest system in which to see what this answer says (Beer 2004), and then worked it out in full: the glider’s
          organization and boundary (Beer 2015), and everything its surroundings can do to it (Beer 2014). This page follows
          him, and ends with his answer to the question in its title.
        </p>
      </Section>

      <Section id="physics" n={1} title="A physics, not a biology">
        <p>
          Life is usually described in biological words: cells are born, and die of loneliness or overcrowding. Beer sets
          these words aside as metaphors. He treats Life’s rule as a physics: one law, the same everywhere, by which each
          cell’s next state follows from its own state and how many of its eight neighbours are ON.
        </p>
        <p>
          Seen this way, every cell with its neighbourhood takes part in a small reaction, which Beer calls a process. There
          are 512 of them, and each is one of five kinds: <i>production</i> (an OFF cell turns ON), <i>destruction</i> (an ON
          cell turns OFF), <i>1-maintenance</i> and <i>0-maintenance</i> (a cell stays ON, or stays OFF), and
          the <i>null</i> process of an OFF cell with no ON neighbours, the empty background.
        </p>
        <WhenNear minHeight={300}><ProcessFigure /></WhenNear>
        <Predict question="Pick one of the 512 processes at random. Afterwards, is its cell more likely to be ON or OFF?"
          options={[{ label: 'about equally likely' }, { label: 'more likely ON' }, { label: 'more likely OFF', correct: true }]}>
          OFF, nearly three times out of four: 372 processes leave their cell OFF and 140 leave it ON. That is why the soup
          above runs down. Left to itself, Life decays toward an empty lattice; Beer measured the fraction of cells ON
          settling, on average, at about 3%.
        </Predict>
        <p>
          So anything that lasts in Life has to keep making itself against this decay. Even a block, which seems to do
          nothing, is kept up: each of its four ON cells has exactly three ON neighbours, so at every update its four
          1-maintenance processes remake one another. Knock out a corner and the other three produce it again at the next
          update, as you can check in the next figure.
        </p>
      </Section>

      <Section id="organization" n={2} title="What a glider is made of">
        <p>
          Beer (2015) links each process of a pattern to the processes that depend on it: one process depends on another
          when a cell the other produces lies in its neighbourhood at the next update. The network of these dependencies is
          the pattern’s <i>organization</i>. A block’s closes on itself at once: the processes of one update produce exactly
          the cells that enable the same processes at the next. A glider’s closes after four updates, in a new place: the
          glider has moved one cell diagonally, and the same network of processes is running again on different cells.
          In Maturana and Varela’s terms the network is <i>closed</i>: what it produces is what it needs to go on producing.
        </p>
        <WhenNear minHeight={480}><OrganizationFigure /></WhenNear>
        <p>
          Look at which cells the figure colours. The OFF cells around the glider are not mere background. Their
          0-maintenance processes have to keep them OFF, or the ON cells would not make the right next step; and whether they
          stay OFF depends in turn on the ON cells. So Beer counts them as part of the glider. They form its <i>boundary</i>, a
          ring of OFF cells that sets the glider apart from everything else (Beer 2004). A glider is its five ON cells and the
          seventeen OFF cells around them, 22 cells whose processes depend on one another.
        </p>
        <p>
          This is the second condition of autopoiesis made concrete: the network of processes produces its own boundary, and
          needs that boundary to go on. It also says where the outside begins. The ring of 24 cells just beyond the boundary
          is the glider’s immediate environment. Anything that affects the glider at the next update does so through these
          cells.
        </p>
        <Aside title="Is a block with a corner missing still the same block?">
          <p>
            Beer (2015) ties a pattern’s identity to its particular closed organization. Then a block that loses a corner
            has disintegrated, even though a new block stands in the same place one update later. He discusses two
            alternatives: identity as the basin of attraction of an organization (the block was damaged and repaired, but
            then a run of perturbations could postpone the repair forever), or as any closed organization at all (a blinker
            turned into a glider would be the same entity). He does not claim the first choice is the best one, only that a
            model like this one makes the choices concrete enough to compare. This page follows his first choice.
          </p>
        </Aside>
      </Section>

      <Section id="domain" n={3} title="Everything a glider can survive">
        <p>
          Maturana and Varela call the set of all the interactions an autopoietic system can take part in without losing
          its identity its <i>cognitive domain</i> (Beer remarks that “domain of interactions” would be a more neutral name).
          For a glider, this set can be listed in full. Its 24 environment cells can be ON or OFF in
          2<sup>24</sup> = 16,777,216 patterns. Beer put a glider in each of them, in an otherwise empty lattice, and recorded
          what one update did to it. Both forms of glider, the wedge <St name="W0R" /> and the rocket <St name="R0R" />, have
          the same 22-cell shape and the same 24 neighbours.
        </p>
        <Predict question="Turn on a single cell next to a glider. Can that change the glider without destroying it?"
          options={[{ label: 'yes, some single cells turn it' }, { label: 'no: one cell either does nothing or destroys it', correct: true }]}>
          For the wedge, 13 of the 24 cells change nothing when turned on alone, and the other 11 destroy it. Every pattern
          that changes a glider and leaves it a glider has ON cells on opposite sides of it, at least five cells apart: the
          glider responds to its surroundings as a whole, not cell by cell.
        </Predict>
        <WhenNear minHeight={900}><PerturbFigure /></WhenNear>
        <p>
          Press <i>Random</i> a few times: almost every pattern destroys the glider. The patterns it survives fall into six
          classes, which Beer names after the colours of the arcs in his figure (here BLACK is drawn in the page’s ink colour,
          so it looks white in dark mode). Two of them are <i>null</i>, BLACK for the
          wedge and GRAY for the rocket: the glider becomes what it would have become with nothing around it. The other four
          change it, in its form (wedge or rocket), its orientation, its chirality (whether it is mirrored), and so in the
          direction it glides.
        </p>
        <p>
          These six classes are all the glider can tell apart. A class holds thousands of patterns, and whichever of them the
          glider met, it ends up in the same state, so nothing in it afterwards differs between them. In Jakob von Uexküll’s
          term, the classes are the glider’s <i>Umwelt</i>: a world of distinctions that exist only because there is a glider
          to make them. Tick “show what this class needs of each cell” in the figure: each class depends on its own cells, as
          if different sense organs appeared around the glider, depending on its state and what it meets.
        </p>
        <Aside title="How the counts are made">
          <p>
            The figure’s table is not copied from the paper. Your browser places the wedge and then the rocket in each of the
            16,777,216 patterns, runs Life for one update on a small patch around it, and checks whether a glider stands
            within one cell of where it was. The patterns are visited in an order in which each differs from the last in one
            cell, so only three rows of the patch need updating each time. The counts match Beer’s exactly. Only the two
            canonical states need testing: Life’s rule looks the same after turning or mirroring the lattice, so the other
            fourteen states follow by symmetry.
          </p>
        </Aside>
      </Section>

      <Section id="map" n={4} title="The glider’s map">
        <p>
          Once the classes are known, a glider’s life can be described without mentioning cells at all. Beer writes it as a
          map <i>F</i>: given a glider’s state and the class of perturbation it meets, <i>F</i> gives its next state, or its
          destruction. A state is a form in one of four orientations and two chiralities: 16 states in all, written with the
          chirality above the orientation, as in <St name="Wpi/2L" />.
        </p>
        <WhenNear minHeight={720}><MapFigure /></WhenNear>
        <p>
          Life’s rule and the map <i>F</i> describe the same lattice at two levels. The rule applies to any cell anywhere.
          <i> F</i> applies only where there is a glider, and its states (form, orientation, chirality) exist only at the level
          of the whole pattern, not of any cell. Beer calls <i>F</i> the glider’s macrodynamics: a new level of description
          that comes into being with the glider.
        </p>
        <Aside title="What each class keeps, and how many paths there are">
          <p>
            Only BLUE and GREEN keep the glider’s form; only GRAY and ORANGE keep its chirality; only BROWN keeps its
            orientation, while GRAY, BLUE and ORANGE turn it a quarter turn and BLACK and GREEN a half turn. BLACK keeps
            nothing. The direction of travel is kept by BLACK, GRAY and BLUE, reversed by BROWN and ORANGE, and reflected by
            GREEN. From <St name="W0R" />, the map allows 208 sequences of five perturbations that the glider survives, and
            every state can be reached within four.
          </p>
        </Aside>
      </Section>

      <Section id="coupling" n={5} title="A world with the same physics">
        <p>
          So far the environment could be anything at each update, as if an experimenter set its cells by hand. In Life it
          cannot be: the environment follows the same rule as the glider, and the glider changes the environment in turn.
          Maturana and Varela call this history of mutual change <i>structural coupling</i>. Beer studied its simplest case:
          impose one pattern on the 24 cells, once, and then let everything run.
        </p>
        <WhenNear minHeight={620}><CouplingFigure /></WhenNear>
        <p>
          Most patterns a glider survives once, it does not survive for long. The debris they leave keeps hitting it.
          Once the glider is gone, what remains may die out in a few updates or churn on for hundreds; either way it is no
          longer a glider, and the counts here stop when the glider does.
        </p>
        <WhenNear minHeight={360}><CouplingCountFigure /></WhenNear>
        <p>
          About one in sixteen of the patterns a wedge survives still leave a glider two updates later, and about 3% for ten
          updates and more. Of the 208 sequences of classes the map allows over five updates, only five happen, and after the
          first two updates only null classes remain. Structural coupling selects, from all the paths through the map, the
          few that are consistent with the glider going on existing.
        </p>
        <Aside title="Two gliders">
          <p>
            Two gliders can affect each other only where their boundaries overlap, and then each sees ON cells of the other on
            one side only. Since a change of class needs ON cells on opposite sides, two gliders alone can only give each
            other null perturbations: each glides on as if the other were not there, or is destroyed. Beer (2014) shows
            that with extra cells around them, one exchange of non-null perturbations is possible (BLUE for a wedge, GREEN for
            a rocket), after which the two gliders travel on together with their boundaries overlapping. Maturana and Varela
            would call such a lasting coordination between two unities a <i>consensual domain</i>. Here every interaction after
            the first is null, and Beer leaves open whether gliders could keep up a richer one.
          </p>
        </Aside>
      </Section>

      <Section id="alive" n={6} title="So, is it alive?">
        <p>
          Beer’s answer (2015) is no. A glider meets both of Maturana and Varela’s conditions, a closed network of processes
          and a boundary it makes itself, but it meets them in Life’s physics, and Maturana and Varela held that only
          autopoiesis in physical space is life. The glider is, in Beer’s words, “a model of—not an instance of—life”. What
          it offers is a case where the ideas can be checked cell by cell, and where their ambiguities become clear, such as
          what it takes for a pattern to stay the same thing.
        </p>
        <p>
          It also shows what Beer (2004) argued is the link between autopoiesis and the rest of this site. To study behaviour,
          make two abstractions. Describe the agent by a few behavioural variables, as <i>F</i> does with form, orientation
          and chirality, rather than by everything it is made of. And collapse every destructive perturbation into one
          terminal state, a <i>viability constraint</i> that behaviour must avoid. The agents in the later chapters are
          dynamical systems of exactly this kind: their existence is taken for granted, and a task set by the experimenter
          stands in for the viability constraint. Beer notes that this view of behaviour owes much
          to <a href="#/explore/ashby2">Ashby</a>, whose essential variables, kept within limits, play much the same part.
        </p>
        <p>
          Is a glider adaptive? Ezequiel Di Paolo (2005) argued that autopoiesis alone gives only an all-or-nothing norm,
          survive or disintegrate. To have better and worse, a system needs <i>adaptivity</i>: the capacity to regulate
          itself with respect to the limits of its own viability. Beer’s reply (2014) is that a glider already does more
          than tell destruction from survival. It sorts the patterns it survives into classes, ends up in different states,
          and its state changes what it can survive next: a wedge survives 72,440 patterns, a rocket only 22,496. So its past
          changes its future responses, with no mechanism added for the purpose, just as dynamics alone can
          support <a href="#/explore/learning">learning without synaptic plasticity</a>. The chapter on adaptivity follows Di
          Paolo’s side of the question, with robots that regulate their own neurons
          (<a href="#/explore/homeostatic">homeostatic plasticity</a>).
        </p>
      </Section>

      <Section id="sandbox" n={7} title="Your turn">
        <p>Draw anything around a glider and see what it survives.</p>
        <WhenNear minHeight={600}><SandboxFigure /></WhenNear>
        <ul>
          <li>Put a block (four cells in a square) in the glider’s path. What happens when they meet? And when the block is one cell to the side?</li>
          <li>Add a second glider heading the other way. Do they pass, collide, or leave something behind?</li>
          <li>Start the followed glider among random debris. How long does it last, and which classes does it meet?</li>
        </ul>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>Life’s rule, read as a physics, makes 512 kinds of local process, and most of them run the lattice down.</li>
            <li>A glider lasts because its processes form a closed network that remakes itself every four updates, on new cells.</li>
            <li>Its ring of OFF cells belongs to it: a boundary the network makes and needs.</li>
            <li>Of the 16,777,216 patterns of its 24 neighbouring cells, a glider survives fewer than 1%, and sorts those into six classes: its cognitive domain.</li>
            <li>Its states and their transitions form a map, a level of description that exists only where there is a glider.</li>
            <li>When the environment follows the same physics, only a few paths through that map stay open.</li>
            <li>A glider is autopoietic in Life’s physics: a model of life, not a living thing.</li>
          </ul>
        </div>
        <Sources ids={['beer2004', 'beer2014', 'beer2015']} more={['maturanaVarela1980', 'diPaolo2005', 'gardner1970']}>
          <p>
            The counts of processes, dependency links, perturbation classes and structurally coupled paths on this page are
            recomputed by the site and checked against these papers in its tests.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
