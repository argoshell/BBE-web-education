// "Behavior from metabolism": cells with no sensor whose tumbling follows their own catalyst find food, avoid poison and act on
// their past (Egbert, Barandiaran & Di Paolo 2010), and this site's test of what does the gathering: not stopping where food is
// plentiful, but the catalyst's lag, which works as a memory. Numbers checked in tests/metabolism.test.ts.

import data from '../../../sim/analysis/metabolismData.json';
import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Aside, Predict, WhenNear } from '../widgets';
import { CountsFigure, CrossingFigure, DishFigure, HistoryFigure, MixtureFigure, OneCellFigure, SteeringFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Finding food without sensing it' },
  { id: 'cell', title: 'A metabolism and a motor' },
  { id: 'lag', title: 'What does the gathering?' },
  { id: 'counts', title: 'What counts as food' },
  { id: 'past', title: 'What a cell has been through' },
  { id: 'mixture', title: 'Everything at once' },
  { id: 'means', title: 'What this shows' },
  { id: 'summary', title: 'What you built' },
];

const end = (world: string, steering = 'metabolism') => data.cases.find((c) => c.world === world && c.steering === steering)!.distance[0][2].mean.toFixed(0);
const plenty = data.cases.find((c) => c.world === 'plenty')!.distance[0][2].mean.toFixed(1);
const start = data.cases[0].distance[0][0].mean.toFixed(0);

export function MetabolismExplorable() {
  return (
    <Article id="metabolism" sections={sections}>
      <Section id="hook" n={0} title="Finding food without sensing it">
        <p className="xp-lede">
          Many bacteria swim in straight runs, broken by tumbles that leave them facing a random way. They can’t steer, but by choosing when to tumble they
          find food. The best-known ones do it with sensors on their surface, wired to the motor by a pathway of their own that takes no notice of
          whether the cell is starving. Could a cell do without all that? What if the only thing that affects its tumbling is how well it is doing?
        </p>
        <p>
          Matthew Egbert, Xabier Barandiaran and Ezequiel Di Paolo (2010) built the simplest such cell they could. Here are a hundred of them. Nothing in them
          detects food.
        </p>
        <DishFigure />
        <p>
          They gather, slowly and untidily, and follow the food when it moves. <a href="#/explore/viability">Precarious and viable</a> asked what
          it takes for a living thing to go on existing. These cells do something about it, and with nothing but the processes that keep them going.
        </p>
      </Section>

      <Section id="cell" n={1} title="A metabolism and a motor">
        <p>
          Each cell takes up two things from around it: a material M and a source of energy E. Inside, a catalyst C uses the energy to turn the material into more C.
          So C is both what does the work and what the work makes. It also breaks down steadily, so without M and E it runs out. That is all there is to
          this metabolism: matter and energy flowing through, and an organization that decays when the flow stops.
        </p>
        <p>
          The link to behavior is just as simple. The more C there is, the more often the cell tumbles. A well-fed cell tumbles so often that it hardly moves. A starving one
          swims on in long straight runs.
        </p>
        <WhenNear minHeight={480}><OneCellFigure /></WhenNear>
        <p>
          Look at how long each change takes. When food runs out, half of the catalyst is still there about 38 time units later. When food comes back
          to a starved cell, for a while hardly anything happens, since it takes C to make C, and then the catalyst shoots up. In this model a starved cell never quite
          dies: a trace of catalyst is always left to start from.
        </p>
        <Aside title="The equations">
          <p>M + C ⇌ MC, then MC + E → 2C + W, where W is waste. With the rates from the paper’s Table 1, and M<sub>out</sub> and E<sub>out</sub> the levels outside the cell:</p>
          <p className="num" style={{ textAlign: 'center' }}>
            dM/dt = 0.2 · M<sub>out</sub> − 0.0183 · M · C + 0.368 · MC<br />
            dE/dt = 0.2 · E<sub>out</sub> − 0.607 · MC · E<br />
            dMC/dt = 0.0183 · M · C − 0.368 · MC − 0.607 · MC · E<br />
            dC/dt = −0.0183 · M · C + 0.368 · MC + 2 · 0.607 · MC · E − 0.0183 · C
          </p>
          <p>
            The rates aren’t picked one by one. Each is exp(−<i>A</i>), or exp(−<i>A</i> − <i>climb</i>) for a reaction that runs uphill in energy, where <i>A</i> is the barrier
            to the reaction. Each M and E taken up makes one more C in the end, so a cell that stays where both are at level <i>f</i> settles at C = 0.2 <i>f</i> / 0.0183, or
            10.9 <i>f</i>. A cell swims at 0.05 units per time unit and tumbles 0.001 + C times per time unit.
          </p>
        </Aside>
      </Section>

      <Section id="lag" n={2} title="What does the gathering?">
        <p>
          It seems obvious why they gather: cells swim until they come across food, and stop there. The paper calls this <i>selective stopping</i>. If that is all, a cell’s
          metabolism is just a slow and roundabout food sensor, and a real one should do better.
        </p>
        <Predict question="Give each cell a perfect sensor in place of its metabolism. At every instant it tumbles exactly as often as a cell that had settled at that food level would. How well do they gather?"
          options={[{ label: 'better: they respond at once' }, { label: 'about as well' }, { label: 'not at all', correct: true }]}>
          Not at all. After a whole trial they are as scattered as they were at the start, and in a trial ten times as long they still don’t gather.
        </Predict>
        <WhenNear minHeight={560}><SteeringFigure /></WhenNear>
        <p>
          A cell with the sensor does all but stop where there is plenty of food. But a cell that hardly moves in good places is also slow to get any deeper into them. Cells take
          as long to work their way in as to work their way out, and the two cancel. Cells spread evenly stay that way.
        </p>
        <p>
          The metabolic cell differs in one respect. Its catalyst lags behind the food.
        </p>
        <WhenNear minHeight={360}><CrossingFigure /></WhenNear>
        <p>
          On the way in, the cell has less catalyst than the place is worth, and almost none until it is well into the food, so it tumbles less and keeps going. On the way out it has more, so it tumbles
          more and is soon turned round. Runs toward food last longer than runs away from it. The lag is a memory: how much C the cell has now depends on where it has just been.
          Give the sensor a memory, by letting it average over the recent past, and those cells begin to gather too.
        </p>
        <Aside title="The bump on the way in">
          <p>
            The cell arrives half starved. While it has hardly any catalyst, the M and E it takes up pile up unused. When the catalyst takes off it runs through that store at
            once, and for a moment overshoots.
          </p>
        </Aside>
        <Aside title="How this is known, and where it differs from the paper">
          <p>
            Comparing the metabolism with sensors is this site’s addition. The paper explains gathering by selective stopping, which describes well what one sees, and doesn’t try cells without the lag.
            In {data.cells.toLocaleString('en-US')} cells, the mean distance from the food goes from {start} units to {end('food')} with the metabolism, {end('food', 'memory')} with
            the remembering sensor, and {end('food', 'sensor')} with the instant one. That last is a little <i>more</i> than at the start, because cells collect along the walls.
          </p>
          <p>
            A short argument says why. Take cells spread evenly, facing every way equally. Swimming at one speed moves an even spread to an even spread, and a tumble only
            shuffles directions that were already mixed. So nothing changes, however often cells tumble in one place or another, as long as the rate depends only on
            where they are. Mark Schnitzer (1993) gives a general theory of such swimmers, in which it matters whether a cell compares or averages what it meets.
          </p>
        </Aside>
        <p>
          Real bacteria such as <i>E. coli</i> use a memory as well, but theirs is the opposite way round: they compare now with a moment ago, and tumble <i>less</i> when things are improving. That lets them
          climb all the way to the top. These cells mostly stop where food first becomes good enough: at the end of a trial they are packed most densely 40 to 80
          units from the center of the food, not on it.
        </p>
      </Section>

      <Section id="counts" n={3} title="What counts as food">
        <p>
          A sensor for E responds to E. A metabolism responds to whatever makes a difference to it. Gladys Alexandre and Igor Zhulin (2001) had listed signs that some
          real bacteria steer by their metabolism, and Egbert and colleagues tried them on their cells one at a time.
        </p>
        <Predict question="A poison is added that no cell has ever met. It binds the energy source E inside the cell, and nothing in the cell can detect it. What do cells close to it do?"
          options={[{ label: 'nothing: they can’t tell it is there' }, { label: 'starve where they are' }, { label: 'leave', correct: true }]}>
          They leave. The poison uses up their E, their catalyst runs down, and a cell without catalyst swims. In the figure, choose “Poison in the food”.
        </Predict>
        <WhenNear minHeight={620}><CountsFigure /></WhenNear>
        <p>
          With plenty of something else, the first food attracts nobody: every cell is already fed, and stays where it is. With two foods, spoiling one
          ends the attraction to that food and no other. And the poison works as a repellent, although no cell has anything for detecting it.
        </p>
        <p>
          All three come from one rule. A place is worth what a cell’s metabolism can make of it: as much as the scarcer of M and E, counting only the E that the
          poison leaves. Tick the box under the dish to shade it that way, and the chemicals give way to a single map of better and worse.
        </p>
      </Section>

      <Section id="past" n={4} title="What a cell has been through">
        <p>
          What a cell can make of a place also depends on what it brings. In the next dish M lies on one side and E on the other, too far apart to be of any use together.
        </p>
        <Predict question="Is E an attractant in this dish?"
          options={[{ label: 'yes: it is what cells run on' }, { label: 'no: there is no M where it is' }, { label: 'only for cells that have been to the M', correct: true }]}>
          It depends on the cell. One that has picked up M on the left carries it along, and E then keeps it in place. To a cell without M, the same E is worth nothing, and it swims straight through.
        </Predict>
        <WhenNear minHeight={600}><HistoryFigure /></WhenNear>
        <p>
          In the map of the end, tick the box to see only cells that carry M. They collect in a ring around the E. Far out, where E is scarce, a cell uses its M so slowly that
          it can stay a long time. Closer in, it burns through what it brought, starves in the middle of all that E, and swims off, for all the world as if
          to fetch more.
        </p>
        <p>
          So whether E attracts isn’t a fact about E. It is a fact about E and a cell with a certain past. The authors make the same point about real bacteria: calling a
          compound an attractant or a repellent leaves out the cell.
        </p>
      </Section>

      <Section id="mixture" n={5} title="Everything at once">
        <p>
          In the paper’s last experiment, E increases one way and M the other, and there is poison where both are plentiful. Each chemical by itself would suggest a different
          place to go.
        </p>
        <WhenNear minHeight={600}><MixtureFigure /></WhenNear>
        <p>
          The cells don’t weigh the three against one another. The metabolism has already done that, simply by running or failing to run. They clear the region where the
          poison takes all the E, and stay almost anywhere else, since even a little food is enough to slow them down.
        </p>
      </Section>

      <Section id="means" n={6} title="What this shows">
        <p>
          In 1969 Julius Adler showed that <i>E. coli</i> is drawn to some chemicals it can’t use, and not to some that it can. After that, chemotaxis was mostly studied as
          something separate from metabolism. This model doesn’t say he was wrong about <i>E. coli</i>. It is a proof of concept: a metabolism can steer a cell without sensors or signals, and what it
          then produces looks like what has been seen in other bacteria.
        </p>
        <p>
          It also bears on a question from <a href="#/explore/viability">Precarious and viable</a>: must an organism sense how close it is to its limits in order to
          stay within them? These cells don’t measure their catalyst. The catalyst turns the motor, and it happens to be the very thing that has to be kept up. That is why a poison no cell has met
          still drives them away. A sensor for poison would have had to evolve first.
        </p>
        <p>
          Such steering has its price. It is slow, it settles for good enough, and it reacts only once the metabolism has already suffered. A sensor can
          respond to food that hasn’t been eaten yet and to danger that hasn’t done harm. <a href="#/explore/chemotaxis">Klinotaxis</a> shows a worm that
          climbs a gradient with a sensor and a nervous system.
        </p>
      </Section>

      <Section id="summary" n={7} title="What you built">
        <div className="xp-summary">
          <ul>
            <li>A minimal metabolism, a catalyst that makes itself from matter and energy and decays, can steer a cell if it sets how often the cell tumbles.</li>
            <li>Stopping where food is plentiful doesn’t gather cells. The catalyst’s lag does: a memory that makes runs toward food last longer than runs away from it.</li>
            <li>A place is worth what the metabolism can make of it. Other food cancels an attraction, and a poison that nothing detects repels.</li>
            <li>What attracts a cell depends on its past: E draws only cells that carry M.</li>
          </ul>
        </div>
        <Aside title="This site’s choices">
          <p>
            Rates, equations, speed, tumbling, food and poison are the paper’s, for trials of the same length. The paper uses time steps of 0.01; this site uses 0.05, with a step that can’t use
            up more of a chemical than there is, and gets the same results.
          </p>
          <p>
            One result matches closely and one doesn’t. With plenty of a second food, the cells’ mean distance from the first stays at {plenty} units, as in the paper (118.17). With one food only, the paper’s
            cells end at 56.03 on average, and this site’s at {end('food')}. Cells three times as fast would end at about 56, so a difference in how speed or time is counted could explain it, but the paper
            doesn’t say enough to tell. The gathering is the same in kind and weaker here.
          </p>
          <p>
            In the last experiment, the paper’s cells favor places with much M over places with much E. This site’s don’t show that clearly.
          </p>
        </Aside>
        <Sources ids={['egbert2010']} more={['alexandre2001', 'adler1969', 'schnitzer1993', 'goldstein2008']}>
          <p>
            Egbert, Barandiaran and Di Paolo (2010) was read in full. Alexandre and Zhulin (2001) and Adler (1969) are described from its account, and Schnitzer (1993) from its abstract. It took the idea that a product of
            metabolism could set the tumbling from Goldstein and Soyer (2008). The maps of {data.cells.toLocaleString('en-US')} cells come from scripts/metabolism-runs.ts and are checked in the site’s tests.
          </p>
        </Sources>
      </Section>
    </Article>
  );
}
