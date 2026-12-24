// "Precarious and viable": three kinds of fragility (Beer & Di Paolo 2023), viability limits imposed from outside on a
// protocell (McShaffrey & Beer 2023), and a glider's viability constraint derived from within (Beer, McShaffrey & Gaul
// 2024). The numbers on the page are checked in tests/protocell.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { FragilityFigure, FragilitySetsFigure, IntrinsicFigure, ProtocellFigure, ViabilityFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'A stone and a cell' },
  { id: 'fragility', title: 'Three kinds of fragility' },
  { id: 'limits', title: 'Limits set from outside' },
  { id: 'inside', title: 'Inside the limits is not enough' },
  { id: 'edges', title: 'The edges of the viable region' },
  { id: 'food', title: 'Too little food, and too much' },
  { id: 'within', title: 'Limits from within' },
  { id: 'summary', title: 'What you built' },
];

export function ViabilityExplorable() {
  return (
    <Article id="viability" sections={sections}>
      <Section id="hook" n={0} title="A stone and a cell">
        <p className="xp-lede">
          A stone can sit on a hillside for a million years without doing anything to stay a stone. A cell that stops
          remaking itself is gone within hours. Living things are fragile in a way that stones are not, and behavior, on
          the view this chapter follows, is part of how they keep going.
        </p>
        <p>
          The two pages before this one built things that make themselves: a cell in a 1974 artificial chemistry, and a
          glider in the Game of Life. This page asks two questions about such things. What exactly makes them fragile?
          Randall Beer and Ezequiel Di Paolo (2023) separate three kinds of fragility. And where is the line between living
          on and dying? Connor McShaffrey and Beer (2023) map that line in a model protocell, where it is drawn from
          outside, and Beer, McShaffrey and Thomas Gaul (2024) derive it from within, for a glider.
        </p>
      </Section>

      <Section id="fragility" n={1} title="Three kinds of fragility">
        <p>
          In the enactive approach to cognition, which grew out of Maturana and Varela’s work, an autonomous system is one
          whose processes form a closed network, each enabled by others in it, under <i>precarious</i> conditions. Beer and
          Di Paolo (2023) ask what “precarious” can mean, and find at least three readings.
        </p>
        <p>
          The first is <i>systemic fragility</i>: the network as a whole can fall apart. A glider has it. The same physics
          that makes it can unmake it, and whether it survives depends on what it meets.
        </p>
        <WhenNear minHeight={420}><FragilityFigure /></WhenNear>
        <p>
          This is less trivial than it sounds. Many models of cells take the cell as given and declare it dead when some
          quantity crosses a limit the modeler chose; nothing in them can fall apart on its own. A system is systemically
          fragile, Beer and Di Paolo argue, to the extent that its organization emerges from something underneath, which it
          can decay back into.
        </p>
        <p>
          The second is <i>processual fragility</i>, Di Paolo’s earlier proposal: not only the network but each process in
          it would run down without the others. A glider has this too. Beer and Di Paolo follow one of the processes that
          make a glider. Inside a glider, what it makes enables other processes, and the cascade that follows triggers it
          again. Set the same arrangement of cells somewhere else and the cascade never comes back to it: the whole
          configuration dies away. Processes in Life are emergent, like gliders; only the physics is fixed.
        </p>
        <p>
          The third is <i>thermodynamic fragility</i>: the very form of the network is set by the flows of energy that keep
          it going, as in a living cell, which must work against the second law. A glider does not have this. It needs no
          flow of matter or energy, and Life has nothing like energy to conserve. Life has a hint of it all the same: almost
          every configuration decays to an empty lattice unless a special organization of processes resists. Beer and Di Paolo know of no computational
          model that fully captures this kind of fragility.
        </p>
        <FragilitySetsFigure />
        <Predict question="Is the cell of the 1974 chemistry, on the page before last, processually fragile? Think about the catalyst’s composition reaction."
          options={[{ label: 'yes: every process needs the cell' }, { label: 'not entirely: composition runs with or without a cell', correct: true }, { label: 'no: none of its processes needs the cell' }]}>
          The catalyst never wears out and makes links from substrate whether or not a membrane surrounds it, so composition
          does not depend on the network. Bonding and repair do: without a membrane there is nothing to mend. This is this
          site’s reading, not Beer and Di Paolo’s; they cite the 1974 model as one that shows systemic fragility, and the
          catalyst, which the cell does not make, is the same point on which its claim to autopoiesis has been disputed.
        </Predict>
      </Section>

      <Section id="limits" n={2} title="Limits set from outside">
        <p>
          The other side of fragility is viability: the range of conditions in which a living thing can go on. W. Ross Ashby
          put this as limits on an organism’s <a href="#/explore/ashby2">essential variables</a>, quantities such as blood
          sugar or temperature that must stay within bounds if it is to survive. Ashby did not ask where the limits come
          from; he assumed they could be measured, and imposed them on a model.
        </p>
        <p>
          McShaffrey and Beer (2023) follow Ashby’s line with a protocell whose limits are imposed in just this way. Two
          metabolites, M1 and M2, each made from its own food with the other as catalyst, and each decaying. The protocell
          counts as alive while each metabolite is at least 0.1 and their sum is at most 20: below the first it starves,
          above the second it bursts.
        </p>
        <ProtocellFigure />
        <Aside title="The equations">
          <p>
            The rate at which each metabolite is made rises steeply with the other’s level (a Hill function with exponent 3
            and half-saturation 4), times its food level, times a maximum rate of 0.04; each decays at rate 0.05:
          </p>
          <p className="num" style={{ textAlign: 'center' }}>
            dM1/dt = 0.04 · F1 · M2³ / (4³ + M2³) − 0.05 · M1<br />dM2/dt = 0.04 · F2 · M1³ / (4³ + M1³) − 0.05 · M2
          </p>
          <p>
            With F1 = 28 and F2 = 6, as in the paper, the site finds the paper’s three equilibria: no metabolites at all, a
            saddle at (4.008, 2.407), and a stable state at (13.811, 4.686). The page integrates the equations with fourth-order
            Runge–Kutta steps of 0.1 time units.
          </p>
        </Aside>
      </Section>

      <Section id="inside" n={3} title="Inside the limits is not enough">
        <p>
          If the limits are drawn from outside, the equations don’t know about them. So starting inside the limits does not
          mean staying there. The figure maps how long a protocell lasts from each starting state, as McShaffrey and Beer do,
          and lets you start your own.
        </p>
        <WhenNear minHeight={700}><ViabilityFigure /></WhenNear>
        <p>
          Two things decide a protocell’s fate. One is which stable state it is heading for. The state with no metabolites
          lies outside the limits, so everything in its basin dies, however long it takes: that whole region is only
          <i> transiently viable</i>. The other stable state lies inside, and protocells headed for it can live on. But not
          all of them: some cross a limit on the way, burst, and die before they get there. The most strongly shaded region, the
          <i> asymptotically viable</i> one, is where protocells live on for good.
        </p>
      </Section>

      <Section id="edges" n={4} title="The edges of the viable region">
        <p>
          The basins don’t explain where the most strongly shaded region ends, so McShaffrey and Beer look at the limits themselves. At
          each point of a limit, the flow either carries a protocell back inside (a <i>recovery</i> point) or out
          (a <i>fatality</i> point). Between a stretch of one and a stretch of the other there must be a point where the
          flow runs along the limit, neither in nor out: a <i>mortality</i> point. Tick the boxes for the flow and the mortality points in the figure’s caption.
        </p>
        <p>
          There is one mortality point on each limit. Two lie near the corner, in the dying basin, and tell us little. The
          third lies on the bursting limit at M1 = 14.84, M2 = 5.16. Run the equations backward from it and the path it
          traces separates the protocells that burst on their way to the stable state from those that don’t: a
          <i> mortality boundary</i>, which reaches all the way to the M1 limit at M2 ≈ 10.3. Nothing in the classical phase
          portrait marks this boundary; it exists only because of the limits imposed on it.
        </p>
        <Aside title="A misprint in the paper">
          <p>
            The paper gives this point as (14.8632, 5.16385). Since it lies on the limit M1 + M2 = 20, its first coordinate
            must be 14.8362, and that is where the site finds it: the last digits of the first coordinate were swapped.
          </p>
        </Aside>
      </Section>

      <Section id="food" n={5} title="Too little food, and too much">
        <p>
          The food levels are the protocell’s environment. Change F2 under the figure and the map redraws. Below about 4.56
          the saddle and the viable stable state merge and vanish (a fold), and every protocell dies. Above about 6.43 the
          stable state still exists, but it has crossed the bursting limit, so every protocell bursts in the end. With F1 at
          28, a protocell can live on only between these two food levels.
        </p>
        <p>
          McShaffrey and Beer call changes like these <i>viability bifurcations</i>: changes in which states can survive,
          not always in the phase portrait itself. Crossing the bursting limit changes nothing about the dynamics, and
          everything about survival.
        </p>
      </Section>

      <Section id="within" n={6} title="Limits from within">
        <p>
          The protocell’s limits are the modeler’s choice. Nothing inside it fails at 0.1; the model just stops calling it
          alive. Beer, McShaffrey and Gaul (2024) call such a constraint <i>extrinsic</i>, and ask what an <i>intrinsic</i> one
          would be: limits that come from the organization of the system itself. Only a systemically fragile system can
          have them, since only it can actually fall apart.
        </p>
        <p>
          A glider can, and from the closed network of its processes they derive its viability constraint, the first time
          this has been done for an emergent individual, as far as they know. Its space holds every setting of the 78 cells
          made up of a glider, its immediate environment and the ring of cells beyond. In some there is a glider at the
          center that will still be there after the next update: the constraint’s interior. In others there is a glider
          that will not: its boundary. In the rest there is no glider at all.
        </p>
        <WhenNear minHeight={360}><IntrinsicFigure /></WhenNear>
        <p>
          Two things stand out. The boundary is nearly eight hundred times as large as the interior: almost every setting
          that contains a glider destroys it, as the previous page found for its immediate environment. And the boundary is
          made differently from the protocell’s. There, a point on a limit can turn back, die, or run along it. Here, a
          configuration is on the boundary because it is about to die.
        </p>
        <p>
          The ring of cells two away is included because a glider moves: it takes over cells of its immediate environment,
          and the ring beyond helps decide what those cells will be. A glider responds to its own cells and to its immediate
          environment, but not to the cells two away, so part of its viability boundary is out of its reach. Beer, McShaffrey
          and Gaul set this against Di Paolo’s account of adaptivity, in which an organism senses whether it is moving
          toward the edge of its viability region or away from it. Here that edge is partly beyond what the glider can
          sense, in line with earlier work showing that adaptive behavior does not need its limits to be sensed directly.
          <a href="#/explore/metabolism">Behavior from metabolism</a> shows cells that keep themselves going without sensing any limit, and
          the <a href="#/explore/homeostatic">adaptivity chapter</a> takes up Di Paolo’s side with robots.
        </p>
      </Section>

      <Section id="summary" n={7} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>Precariousness has at least three readings: the network can fall apart (systemic), its processes can run down without it (processual), and its form can be set by energy flows (thermodynamic).</li>
            <li>A glider is systemically and processually fragile, not thermodynamically. Systemic fragility needs an organization that emerges from something it can decay back into.</li>
            <li>Limits imposed from outside, as on Ashby’s essential variables, don’t make a system stay inside them: a protocell can start viable and still die.</li>
            <li>The limits split the protocell’s states into transiently and asymptotically viable regions, separated in part by a boundary traced back from a mortality point.</li>
            <li>Food is the protocell’s environment: too little and it starves, too much and it bursts.</li>
            <li>A glider’s viability constraint can be derived from its own organization, and part of it lies beyond what the glider can sense.</li>
          </ul>
        </div>
        <Sources ids={['beerDiPaolo2023', 'mcshaffreyBeer2023', 'beerMcShaffreyGaul2024']} more={['ashby1960', 'diPaolo2005', 'beer2014', 'beer2015']}>
          <p>
            The protocell’s equilibria, mortality points, mortality boundary and the food levels where survival appears and
            disappears are recomputed by the site and checked in its tests. The counts for the glider’s viability constraint
            are quoted from Beer, McShaffrey and Gaul (2024).
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
