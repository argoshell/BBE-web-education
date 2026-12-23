// Homeostatic plasticity: Di Paolo (2000), "Homeostatic adaptation to inversion of the visual field and
// other sensorimotor disruptions". Robots evolved for phototaxis while keeping their neurons within bounds, then
// tested with their sensors swapped. Our replication: src/sim/agents/phototaxis/ (choices listed in docs/PLAN.md).

import { useCallback, useState } from 'react';
import { neuronColor, useTheme } from '../../theme';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Goal, Predict, WhenNear } from '../widgets';
import { HardeningFigure, LifeFigure, SynapseFigure, TrialsFigure, type LifeEvent, type RobotChoice, type SynEvent } from './figures';
import { batterySummary, measured, storyPace, type Reading } from './homeoData';
import { BatteryFigure, BatteryRunsFigure, type BatteryEvent } from './battery';
import { fmtInt } from './homeoDraw';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'question', title: 'Goggles' },
  { id: 'robot', title: 'A light-seeking robot' },
  { id: 'bounds', title: 'Neurons with bounds' },
  { id: 'evolve', title: 'Evolving for two things' },
  { id: 'swap', title: 'Swapping the eyes' },
  { id: 'often', title: 'How often' },
  { id: 'later', title: 'Later swaps' },
  { id: 'gains', title: 'Other disruptions' },
  { id: 'why', title: 'Why it might work' },
  { id: 'light', title: 'A robot that feeds on light' },
  { id: 'goggles', title: 'Goggles on and off' },
  { id: 'sandbox', title: 'Sandbox' },
];

const ADAPTS: RobotChoice = { preset: 'adapts', label: 'recovers in some trials', short: 'recovers' };
const STABLE: RobotChoice = { preset: 'stable', label: 'stable for 200 sources', short: 'stable 200' };
const QUIET: RobotChoice = { preset: 'quiet', label: 'half the noise, stable for 400', short: 'half noise' };
const T800: RobotChoice = { preset: 't800', label: 'evolved with T = 800', short: 'T = 800' };
const NOFH: RobotChoice = { preset: 'nofh', label: 'evolved without F_H', short: 'no F_H' };
const ALLELES: RobotChoice = { preset: 'alleles3', label: 'three alleles, not stable', short: '3 alleles' };
const DIRECTIONAL: RobotChoice = { preset: 'directional', label: 'directional damping, not stable', short: 'directional' };
const PREVIEW = [ADAPTS], ALL = [ADAPTS, ALLELES, STABLE, QUIET, T800, NOFH], GAINS = [ADAPTS, STABLE, T800];
/** The sandbox also has the robot evolved with Di Paolo's (2003) directional damping (section 10). */
const SANDBOX = [ADAPTS, DIRECTIONAL, ALLELES, STABLE, QUIET, T800, NOFH];

/** What the text says about the directional-damping robot, from its measured trials. */
function directionalSummary() {
  const m = measured('directional');
  const rec = m.inversion.filter((o) => o.adapted && o.timeToAdaptation! > 0).map((o) => o.timeToAdaptation!);
  const frozen = m.frozenInversion.filter((o) => o.adapted && o.timeToAdaptation! > 0).length;
  const frozenLoose = m.frozenInversion.filter((o) => (o.looseTime ?? 0) > 0).length;
  return { trials: m.inversion.length, recovered: rec.length, min: Math.min(...rec), max: Math.max(...rec), frozen, frozenLoose };
}
const SWAPS = ['swap', 'swapFrozen', 'unswap', 'freeze', 'thaw'];
const GAIN_OPTIONS = ['gain2', 'gain0', 'gain1', 'gain3', 'gain4', 'gain5', 'gain6', 'gain7', 'gain8'];
const EVERYTHING = [...SWAPS, ...GAIN_OPTIONS, 'restore'];

type Flags = Record<string, boolean>;

/** The opening figure plays trial 2 slowly around the swap and the recovery, and fast in between. */
const PREVIEW_PACE = storyPace(measured('adapts').inversion[1]);

export function HomeostaticExplorable() {
  const theme = useTheme();
  const [seen, setSeen] = useState<Flags>({});
  const [reading, setReading] = useState<Reading>('strict');
  const mark = useCallback((k: string) => setSeen((s) => (s[k] ? s : { ...s, [k]: true })), []);
  const onSyn = useCallback((k: SynEvent) => mark(`syn:${k}`), [mark]);
  const onRobot = useCallback((k: LifeEvent) => mark(`robot:${k}`), [mark]);
  const onNormal = useCallback((k: LifeEvent) => mark(`normal:${k}`), [mark]);
  const onSwap = useCallback((k: LifeEvent) => mark(`swap:${k}`), [mark]);
  const onGain = useCallback((k: LifeEvent) => mark(`gain:${k}`), [mark]);
  const onBattery = useCallback((k: BatteryEvent) => mark(`bat:${k}`), [mark]);
  const onGoggles = useCallback((k: BatteryEvent) => mark(`gog:${k}`), [mark]);
  const bs = batterySummary();
  const ds = directionalSummary();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2), c3 = neuronColor(theme, 3), c4 = neuronColor(theme, 4);

  return (
    <Article id="homeostatic" sections={sections}>
      <Section id="question" n={0} title="Goggles that turn the world around">
        <p className="xp-lede">
          Put on goggles that swap left and right, and at first you walk into furniture and reach for things that
          are not there. Keep them on for a few weeks and you can ride a bicycle again. Nobody evolved to cope with
          inverting goggles. So what in us does the adapting?
        </p>
        <p>
          Experiments with distorting lenses go back to Helmholtz and to George Stratton, who wore an inverting lens in
          the 1890s. In the 1940s and 50s Ivo Kohler’s group at Innsbruck had people wear such goggles for weeks.
          James Taylor (1962) tried to explain what they found with Ross Ashby’s ultrastability: the goggles upset
          something inside that has to stay within limits, and changes go on inside until it is stable again.
        </p>
        <p>
          In 2000 Ezequiel Di Paolo put the idea into a simulated robot. It was evolved to find lights while keeping
          the activity of its own neurons within bounds. Then its two light sensors were swapped. Here is one of the
          robots evolved for this page: phototaxis, the swap, a long time lost (played fast), and then phototaxis again.
        </p>
        <LifeFigure robots={PREVIEW} trial={2} experiment="swap" panels={['distance']} tools={{ options: [], speed: true }} pace={PREVIEW_PACE} span={36000} />
        <p>
          This page follows Di Paolo’s paper. Nothing in it comes with code, so every robot here was re-implemented
          from the paper and evolved here, and where this site’s results differ from the paper’s, the page says so. They
          differ most in how often a robot recovers.
        </p>
        <p>
          It builds on <a href="#/explore/ashby3">part 3 of the Design for a Brain walkthrough</a> (essential
          variables and ultrastability). <a href="#/explore/ultrastable">Ultrastability in dynamical networks</a> is a later
          look at the same idea, with no plasticity at all.
        </p>
      </Section>

      <Section id="robot" n={1} title="A light-seeking robot">
        <p>
          The robot is a disc of radius 4 with two wheels on opposite sides and two light sensors in front, 120 degrees
          apart. Its controller is a continuous-time recurrent neural network of eight neurons, all connected to each
          other. Neurons 1 and 2 drive the <b style={{ color: c1 }}>left</b> and <b style={{ color: c2 }}>right</b> motors,
          and neurons 3 and 4 receive the light at the <b style={{ color: c3 }}>left</b> and <b style={{ color: c4 }}>right</b> sensors.
          Light falls off with the square of the distance, and the body casts a shadow on a sensor facing away from
          the light.
        </p>
        <p>
          The robot sees one light at a time. Each lasts for around 400 time units, then goes out, and a new one
          appears 50 to 100 units away in a random direction, with a random brightness. Noise is added to both
          sensors and both motors, and the sensors are turned a little at random, so the robot cannot rely on exact
          readings.
        </p>
        <Predict question="Swap the two sensors: the left sensory neuron now gets the light at the right sensor, and the other way round. What will the robot do?"
          options={[{ label: 'Head for the light anyway' }, { label: 'Turn away from the light', correct: true }, { label: 'Stop moving' }]}>
          A robot that steers toward the brighter side now steers toward the darker side. In all ten trials of the
          robot in this figure, it holds none of the next ten sources. Try it.
        </Predict>
        <WhenNear minHeight={520}>
          <LifeFigure robots={PREVIEW} tools={{ speed: true }} onSeen={onRobot} />
        </WhenNear>
        <Goal done={!!seen['robot:lost']}>Swap the eyes and watch the robot lose five sources in a row.</Goal>
        <p>
          Di Paolo chose this swap as the robot’s nearest thing to inverting goggles, and placed the sensors far apart
          so that it would not be trivial. In preliminary runs, robots without plasticity were evolved to cope with
          both arrangements at once. With the sensors closer than 60 degrees that was easy. With wider angles, evolution
          tended to settle on robots that steered by one sensor and ignored the other.
        </p>
      </Section>

      <Section id="bounds" n={2} title="Neurons that keep themselves in bounds">
        <p>
          Ashby defined adaptive behavior as behavior that keeps an organism’s essential variables within limits.
          His Homeostat made it concrete: whenever a needle went too far, a step-mechanism changed the wiring at
          random, and kept changing it until the needles were held. Di Paolo moves the essential variables inside
          each neuron. A neuron’s firing rate should stay neither too high nor too low. When it strays, the neuron
          turns on plastic change in the weights of the connections coming into it.
        </p>
        <p>
          How much change, and in which direction, depends on a facilitation p that rises from 0 to 1 as the cell
          potential goes past the upper bound, and falls from 0 to −1 past the lower one. Each connection follows one of
          four rules, picked by evolution along with a rate η between −0.9 and 0.9. Rule R0 is Hebbian or
          anti-Hebbian (Δw = δ η p z<sub>i</sub> z<sub>j</sub>); R1 and R2 compare the firing rate of the sending or
          receiving neuron with a threshold that rises with the weight; R3 never changes. A damping factor δ shrinks
          change to zero at the ends of the weight range, ±8.
        </p>
        <Predict question="Neuron 2 fires too much, so p is positive, but with the rate η at 0 its weight stays put. Give it a positive rate under rule R0: which way will the weight go?"
          options={[{ label: 'Up, pushing the neuron further out', correct: true }, { label: 'Down, bringing it back' }, { label: 'Nowhere' }]}>
          Δw = δ η p z<sub>1</sub> z<sub>2</sub>, and every factor is positive, so the weight grows, drives neuron 2 harder,
          and grows on until damping stops it at the limit. Plastic change triggered by leaving the bounds does not, by
          itself, bring a neuron back. That depends on the rule and on the sign of its rate.
        </Predict>
        <WhenNear minHeight={420}>
          <SynapseFigure onSeen={onSyn} />
        </WhenNear>
        <Goal done={!!seen['syn:away']}>Let the weight run to its limit with the neuron still out of bounds.</Goal>
        <Goal done={!!seen['syn:back']}>Find a rate that brings neuron 2 back into bounds by plastic change.</Goal>
        <Goal done={!!seen['syn:stuck']} hint={<>Try rule R1 with the rate at 0.9 and the input at 4, starting from weight 0. R1 stops changing where the sending neuron’s rate equals the threshold, which rises with the weight.</>}>
          Find a setting where neuron 2 stays out of bounds but its weight stops changing short of the limit.
        </Goal>
        <p>
          With R0 and a negative rate, the weight moves whichever way returns the neuron to its bounds, from above
          or from below. It returns to the edge of its bounds, not to the middle, because facilitation falls to zero
          there. The same rule with a positive rate drives the neuron further out. Nothing in the network says which
          sign helps, so in a robot with 64 such connections, plastic change is not homeostatic by design. Di Paolo’s
          plan was to let evolution select robots in which it is.
        </p>
      </Section>

      <Section id="evolve" n={3} title="Evolving for two things at once">
        <p>
          A genetic algorithm evolved 60 robots at a time. Every weight, bias, time constant, rate and gain, and every
          connection’s rule, was in the genome. Each robot was scored on a few runs of six lights by three terms
          added together: how much closer it got to each light (F<sub>D</sub>), how long it spent within 4 body radii
          of one (F<sub>P</sub>), and the share of its neurons in bounds over time (F<sub>H</sub>). The paper’s first
          robot had weights 0.21, 0.64 and 0.15 on the three. Too much weight on F<sub>H</sub> gives robots that keep
          their neurons in bounds by never moving.
        </p>
        <p>
          The swap was never part of evolution. What was selected was phototaxis together with stable weights: a robot
          whose plasticity wrecked its own phototaxis scored badly. Di Paolo’s hypothesis is that selecting for both at
          once shapes the space of weight change, so that weights settle when phototaxis is going on and keep moving
          when it is not.
        </p>
        <p>
          The paper tested evolved robots for long-term stability, phototaxis over 100 to 400 lights instead of
          six, and counted searches whose robots failed it as failures. About half of its searches gave mostly stable
          robots. The robots here did worse. The robot in this figure holds nearly every light at first, and then, after about 190
          of them, loses phototaxis by itself, with no swap at all.
        </p>
        <WhenNear minHeight={560}>
          <LifeFigure robots={PREVIEW} panels={['distance', 'homeo']} tools={{ speed: true, options: [] }} speed={500} span={80000} onSeen={onNormal} />
        </WhenNear>
        <Goal done={!!seen['normal:decayed']} hint={<>Use the fastest speed. In this run it happens at about source 190, around t = 75,000.</>}>
          Watch the robot lose phototaxis with nothing changed.
        </Goal>
        <p>
          Notice also how few of its neurons stay in bounds, under half on average even while it does well. Plastic
          change goes on all the time in this robot. Of the robots evolved here, the one stable for 400 sources is the
          one evolved with half the noise (see <a href="#sandbox">the sandbox</a>), and it never recovers from the swap.
        </p>
        <Aside title="What the paper leaves open, and this site’s choices">
          <p>
            The paper gives the network equation, the parameter ranges, the four rules, the facilitation curve, the
            step size, the evaluation and the fitness terms. It does not give the form of the damping factor δ (we
            use 1 − |w|/8), how the noise is drawn (uniform over the stated range, every step), how the sensors are
            turned (the pair together, by up to 5 degrees), where the robot starts, the mutation size, or whether
            weights carry over between evaluations (here they are reset). It says both that each rule gene has three
            alleles and that it is an integer from 0 to 3, one for each of the four rules; here there are four. Each choice is marked in the code and listed in
            the project plan. Some of them may matter a great deal; see <a href="#often">how often</a>.
          </p>
        </Aside>
      </Section>

      <Section id="swap" n={4} title="Swapping the eyes">
        <p>
          The experiment: run a robot for a while, swap its sensors just after a new light appears (here, the first
          after t = 1,000), and keep presenting lights for a long time. In this figure, phototaxis has come back when
          the robot holds ten lights in a row, spending at least half of each light’s time within 4 body radii.
        </p>
        <WhenNear minHeight={700}>
          <LifeFigure robots={PREVIEW} trial={2} experiment="swap" panels={['distance', 'weights']} tools={{ trial: true, speed: true, options: ['swapFrozen', 'freeze', 'unswap'] }} speed={500} span={60000} onSeen={onSwap} />
        </WhenNear>
        <Goal done={!!seen['swap:recovered']} hint={<>Trials 2, 4 and 6 recover, after about 29,000, 59,000 and 42,000 time units. The fastest speed gets there in seconds.</>}>
          Watch the robot find the lights again with its sensors still swapped.
        </Goal>
        <Goal done={!!seen['swap:frozen-lost']}>Start again, and this time swap the eyes with every weight frozen.</Goal>
        <p>
          In trial 2, the robot wanders for 29,000 time units, about 70 lights, and then holds them again. The paper’s
          examples took 25,000 to 40,000 (its Figures 3 and 4). After recovery the robot holds most lights but not all:
          77% in this trial, against all of them before the swap. With every weight frozen at the swap, no trial
          recovers. The recovery is the work of plastic change.
        </p>
        <p>
          The paper’s Figure 8 shows weights into the motor neurons changing little during the time lost, then
          jumping near the moment of recovery, then staying put. Trial 2 here looks much the same: weights into the
          right motor move soon after the swap, while those into the left motor creep for most of the time lost and
          then run to the end of their range just before the robot recovers. Trials 4 and 6 are different: their motor
          weights stopped changing long before recovery, so whatever changed last was elsewhere in the network.
        </p>
        <p>
          The way of approaching changes too. Before the swap the robot turns mostly one way, and now and then the
          other; after recovery, in all three trials, it turns the other way less than 1% of the time and approaches the
          light in loops (watch the arena). The paper’s robot did the same: its approach after adaptation was a cycloid, with the angle
          only ever increasing.
        </p>
      </Section>

      <Section id="often" n={5} title="How often?">
        <p>
          The paper reports that about half of the robots tested eventually adapt. It judged recovery by eye, from
          plots of the distance to the light. This figure shows ten trials of each robot kept here, all with the swap
          at the first light after t = 1,000, with plasticity on and with every weight frozen at the swap. Its caption
          chooses what counts as recovery: the strict reading used elsewhere on this page, ten lights held in a row,
          or a looser one closer to reading a distance plot by eye, eight of ten lights in a window ended at under a
          fifth of the distance the robot started from.
        </p>
        <WhenNear minHeight={400}>
          <figure className="xp-fig wide">
            <TrialsFigure robots={ALL} reading={reading} />
            <figcaption>
              <div className="xp-controls" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span>Phototaxis is back at:</span>
                <label className="chip"><input type="radio" name="homeo-reading" checked={reading === 'strict'} onChange={() => setReading('strict')} /> ten lights held in a row</label>
                <label className="chip"><input type="radio" name="homeo-reading" checked={reading === 'loose'} onChange={() => setReading('loose')} /> eight of ten lights approached</label>
              </div>
              Each dot is a trial. <b>kept</b>: phototaxis from the first light after the swap. A time: phototaxis came
              back that long after the swap. <b>never</b>: not within 300 lights. The shaded span covers the times in
              the paper’s examples.
            </figcaption>
          </figure>
        </WhenNear>
        <p>
          The looser reading finds more recoveries, and sooner, for the robot that recovers in some trials: two more
          trials, and all five between 21,000 and 25,000 time units, inside the paper’s range. It finds none with
          every weight frozen. The robot evolved with T = 800 is often unbroken at first, and frozen it keeps
          holding the lights. With plasticity on it loses them later: its plastic change destroys a behavior that
          worked.
        </p>
        <p>
          Across forty evolution runs, with every robot of each final population tested three times, 120 of 7,200
          trials recovered by the strict reading and 208 by the loose one. Most of them did just as well with every
          weight frozen at the swap: 90 of the strict ones came from one run whose robots, frozen, either never lost
          the lights or found them again too. Only 27 strict and 68 loose recoveries needed plasticity, and they came
          from 10 of the 40 runs.
        </p>
        <p>
          One reading of the paper made a difference. This site gave each connection’s rule four alleles, one per rule. With
          three, as the paper also says, leaving out R3, the rule that never changes, plasticity-dependent recoveries
          came in 5 of 7 runs instead of 5 of 33, and in 17 of 1,260 trials instead of 10 of 5,940. The robot kept
          here as <i>three alleles, not stable</i> is the best of them. It recovers in 9 of its 10 trials, never with
          its weights frozen, and in 8 of the 9 it then holds more than 80% of the remaining lights. But with nothing
          changed it holds about 20 lights early in its life and then loses phototaxis by itself, so it would have
          failed the paper’s test of long-term stability, which every robot had to pass before its sensors were
          swapped.
        </p>
        <p>
          So this replication reproduces the phenomenon (a long time lost, then phototaxis again, and, in the robots
          kept here, not with the weights frozen) but not its frequency in robots that are stable. Other readings of what the paper leaves open
          did not close the gap: noise of half the width, longer trials, re-evaluating robots during evolution, and
          larger mutations. This site’s robots also kept fewer of their neurons in bounds than the hypothesis needs, and on
          average the swap did not push more of them out of bounds, which is what is supposed to start the search.
        </p>
      </Section>

      <Section id="later" n={6} title="Later swaps, slower recovery?">
        <p>
          One result in the paper looks like development: the later the swap, the longer the recovery takes. Its
          Figure 5 shows the time to recover rising from about 16,000 for a swap near t = 900 to about 54,000 for one
          at t = 6,000. Plasticity “hardens”, as in animals that adapt to prisms only when young.
        </p>
        <WhenNear minHeight={300}>
          <figure className="xp-fig">
            <HardeningFigure preset="adapts" />
            <figcaption>
              Squares: the paper’s means and standard deviations over five runs, read off its Figure 5. Dots: every
              trial of this site’s robot that recovered, five trials per time of swap, with the count below.
            </figcaption>
          </figure>
        </WhenNear>
        <p>
          This site’s robot shows nothing like it. In these new trials it recovers in 4 of 5 when the swap comes at t =
          6,000 and in none at 1,000 (in the ten trials of the last section, also at 1,000, it recovered in 3), and its
          times do not rise. Since this robot’s weights drift in normal life too, a
          later swap meets a different robot, but not, it seems, a harder one.
        </p>
      </Section>

      <Section id="gains" n={7} title="Other disruptions">
        <p>
          If the plasticity was never selected to deal with the swap, it should deal with other disruptions too.
          The paper changed single gains: either motor by ±50%, the right sensor by −25% or +50%, and the left sensor
          by −75% or +100%. Each gave a time lost followed by adaptation, typically within 10,000 time units. Its
          Figure 9 shows recovery from a 40% cut in the right motor’s gain. In this figure the chosen change is made at
          the first new light after t = 2,000; choosing another starts the run again.
        </p>
        <WhenNear minHeight={560}>
          <LifeFigure robots={GAINS} experiment="gain" panels={['distance']} tools={{ trial: true, speed: true, options: GAIN_OPTIONS }} speed={500} span={30000} onSeen={onGain} />
        </WhenNear>
        <Goal done={!!seen['gain:recovered-gain']} hint={<>The robot that recovers in some trials, with its left sensor’s gain cut by 75%, recovers in trials 1 and 2.</>}>
          Find a change of gain that the robot loses phototaxis over and then recovers from.
        </Goal>
        <p>
          The results here are mixed. In three trials of each change, the robot that recovers from the swap kept phototaxis through
          both changes to its right sensor. It recovered within 4,000 time units from the 75% cut in its left sensor
          and from a 50% rise in its left motor’s gain (twice each, the third trial unbroken), and from the 40% cut in
          its right motor once. It never recovered from doubling its left sensor, from a 50% cut in its left motor, or
          from either change of 50% to its right motor. The robot that never recovers from the swap did recover from
          some motor changes.
        </p>
      </Section>

      <Section id="why" n={8} title="Why it might work">
        <p>
          Di Paolo’s explanation is Ashby’s. Selecting for phototaxis and stable weights as one and the same end
          shapes the space of weight change, so that there is a stable attractor while the robot’s sensorimotor
          activity is that of being near a light: the weights stop changing. In other situations, such as the swapped
          sensors, they will most probably keep changing, until the robot is back in a pattern of activity in which
          they are stable. No part of the robot judges what is good. The change is driven by neurons out of bounds.
        </p>
        <p>
          He also listed the problems. Weights change slowly while the robot is lost and then abruptly near
          recovery, as if adaptation needed a lucky coincidence of internal state and environment rather than a steady
          search. The weights could find a stable arrangement that is not phototaxis, and the method cannot rule that
          out. And plasticity that hardens has a cost: robots that had recovered were not seen to recover again when
          their sensors were swapped back.
        </p>
        <p>
          Later work tightened the link between internal stability and behavior: Di Paolo’s own light-powered robot
          (2003), in the next two sections, and Iizuka and Di Paolo (2008), in
          <a href="#/explore/extended">Extended homeostatic adaptation</a>. Izquierdo, Aguilera and Beer (2013) went the other way and asked how much of
          Ashby’s ultrastability a few neurons can show with no plasticity at all;
          see <a href="#/explore/ultrastable">Ultrastability in dynamical networks</a>.
        </p>
      </Section>

      <Section id="light" n={9} title="A robot that feeds on light">
        <p>
          Three years later Di Paolo (2003) listed what was wrong with these robots. Their rules of plastic change
          settle into stable weights rather than searching, the positional damping pins weights to the ends of their
          range, and initial weights come from the genome. The task allows only three kinds of behavior: approach,
          avoid or ignore the light. Above all, performance and internal stability are disjoint. Evolution is asked
          for both, and it may find robots in which each needs the other, which adapt, or robots in which the two
          simply do not interfere, which keep their neurons in bounds whatever happens to phototaxis. The robot evolved
          with T = 800 on this page leans that way: the swap rarely upsets it at first, though its weights still drift.
        </p>
        <p>
          His answer was a second robot in which the link is built in. It is powered by light: an internal battery
          runs down over time and recharges when light falls on the sensors. The battery is the essential variable.
          There is no neural network and no evolution. Each sensor drives each motor through a map, a line through four
          points, and each motor takes the mean of its two maps. While the battery is within bounds nothing changes.
          Outside them, the points of every map take small random steps, where the Homeostat’s uniselectors jumped to a
          new setting. The only
          condition stable both inside and in behavior is phototaxis.
        </p>
        <WhenNear minHeight={640}>
          <BatteryFigure onSeen={onBattery} />
        </WhenNear>
        <Goal done={!!seen['bat:settled']} hint={<>Robot 1 settles after about 1,200 lights. At 100,000 time units per second that takes a little over a second.</>}>
          Watch the robot’s maps stop changing, with its battery above the bound for 200 lights in a row.
        </Goal>
        <Goal done={!!seen['bat:resettled']} hint={<>Once robot 1 has settled, swap its eyes. Its battery runs down below the bound within about 25 lights, and it settles again after some thousands.</>}>
          Swap the eyes of a settled robot, and watch it lose the lights and find new maps.
        </Goal>
        <p>
          The paper’s Figure 6 shows one run of 20,000 lights with the eyes swapped halfway: about 150,000 time units
          of random change before the battery stays up, then the swap, a fall below the bound, and recovery. Most of the
          twenty robots in this figure did the same. {bs.settled} of {bs.robots} settled before the swap, after a median
          of {fmtInt(bs.medianSettle)} lights ({bs.timeUnit(bs.medianSettle)} time units). The swap took the battery out of
          bounds in {bs.lost} of the twenty (one of which had not settled before it), and all {bs.back} settled again, after a median of {fmtInt(bs.medianBack)} lights.
        </p>
        <WhenNear minHeight={420}>
          <figure className="xp-fig wide">
            <BatteryRunsFigure />
            <figcaption>
              Each row is one robot over 20,000 lights. Gray: the mean battery level over 100 lights, darker when higher;
              tinted where it is below the bound. Dots: where the robot settled ({fmtInt(bs.settle)} lights in a row with its
              battery above the bound), before the swap and, if the swap broke it, after.
            </figcaption>
          </figure>
        </WhenNear>
        <p>
          Two things differ from the paper. In {bs.robots - bs.lost} of the twenty robots the swap did not take the
          battery out of bounds at all: the maps they had found gathered enough light with the eyes either way round,
          so nothing changed. And a settled robot comes within 25 units of between 5% and 63% of the lights, 38% for
          the median robot. A battery bound of 3 is easy to keep above. The paper’s Figure 7 also shows missed lights,
          but fewer.
        </p>
        <Aside title="What the 2003 paper leaves open, and this site’s choices">
          <p>
            The paper gives the maps (four points, the outer ones at sensor values 0 and 10), the averaging at each
            motor, the battery equation with its time constant of 2,500 and charge of 10, the clipping of the sensors at
            10, the mean duration of a light (100), the soft bounds, and the size of the random change (a standard
            deviation of 0.0005 to 0.001 per step of 0.2, on parameters scaled to [0, 1], reflected at the ends). We use
            0.001; at 0.0005 the median robot took about six times as long to settle, and one of ten did not settle in
            10,000 lights. Its Figures 5 and 8 show map outputs from −10 to 10
            and inner points at a third and two thirds of the range, and say only the outputs changed. The bounds are
            the figure’s: below 3 and above 20, softened over 0.5 to 3 and 20 to 30.
          </p>
          <p>
            The body, the light and the noise are not described. This site uses the 2000 robot’s body and sensors (light
            falling with the square of the distance, the body’s shadow), lights 50 to 100 away with intensity 500 to
            1,500 lasting 75 to 125, wheel speeds equal to the motor outputs, and noise of ±0.25 on each sensor and ±2.5
            on each motor. One choice had to differ from 2000: there, sensor noise has a mean of 0.25, which alone
            would hold this battery near 2.5. In Figure 6 a robot that has lost the lights sits near 0.6, so the noise
            here has a mean of 0. This site’s robots without phototaxis sit near 1.5.
          </p>
        </Aside>
      </Section>

      <Section id="goggles" n={10} title="Goggles on in the morning, off in the afternoon">
        <p>
          James Taylor once wore left-right inverting goggles in the mornings and took them off in the afternoons, for
          several days. In the end he was adapted to both, and could put the goggles on or take them off while riding a
          bicycle. Di Paolo gave the light-powered robot the same treatment: its eyes swapped at every new light. In the
          paper’s Figure 8 it found maps that work both ways round, after about 4.4 million time units, some 44,000
          lights.
        </p>
        <WhenNear minHeight={640}>
          <BatteryFigure alternate onSeen={onGoggles} />
        </WhenNear>
        <Goal done={!!seen['gog:both']}>Watch a robot settle with its eyes swapped at every light.</Goal>
        <p>
          The robots here found such maps far sooner. All {bs.alt} of them settled, after {fmtInt(bs.altMin)} to{' '}
          {fmtInt(bs.altMax)} lights, and afterwards their battery stayed within bounds almost all the time. That fits
          the difference above: a robot that only has to keep its battery above 3, and gets there by approaching a third
          of the lights, has many maps to choose from that work with the eyes either way.
        </p>
        <p>
          Di Paolo named two more problems this robot makes plain. Nothing guarantees how long adaptation takes, and
          nothing guarantees that a new adaptation will not undo an old one. The link between battery and behavior is
          so direct that the result is almost trivial, and maps have none of a neural network’s inner dynamics.
          His proposal for bringing the link back into a neural network (a single generic rule, random initial weights,
          damping that depends on the direction of change) is what Iizuka and Di Paolo (2008) later built on; see{' '}
          <a href="#/explore/extended">Extended homeostatic adaptation</a>.
        </p>
        <p>
          This site tried the last of those changes alone in the 2000 robot: damping that slows a weight only as it moves toward
          the nearer end of its range, so nothing pins it there. Six evolutions, otherwise as before, gave 1,080 test
          trials. In 67 of them the robot lost the light after the swap, held it again by the strict reading, and did not
          get it back with plasticity frozen, against 27 of 7,200 with the 2000 rule. One run supplied nine robots
          that recovered in at least two of their three trials. A small change to the rule that pins weights made
          adaptation far more common, though still not usual.
        </p>
        <p>
          The best of those nine is in the <a href="#sandbox">sandbox</a> as <i>directional damping, not stable</i>.
          Tested like the robots above, it recovered in{' '}
          {ds.recovered === ds.trials ? `all ${ds.trials} of its trials` : `${ds.recovered} of its ${ds.trials} trials`}, after {fmtInt(Math.round(ds.min))} to {fmtInt(Math.round(ds.max))} time units, and{' '}
          {ds.frozen ? `in ${ds.frozen}` : 'never'} with its weights frozen at the swap
          {ds.frozenLoose > ds.frozen ? <> (by the looser reading, {ds.frozenLoose === 1 ? 'one frozen trial comes' : `${ds.frozenLoose} frozen trials come`} back)</> : null}.
          Like the three-allele robot, though, its phototaxis fades by
          itself: it holds about two thirds of the lights early in its life and about a third late, so the paper’s
          test of long-term stability would have rejected it too.
        </p>
      </Section>

      <Section id="sandbox" n={11} title="Sandbox">
        <p>
          Every robot evolved here, every disruption, and every plot. The robots are described in the project plan,
          with the commands that evolved them.
        </p>
        <WhenNear minHeight={760}>
          <LifeFigure robots={SANDBOX} panels={['distance', 'weights', 'homeo']} tools={{ trial: true, speed: true, options: EVERYTHING }} speed={500} span={60000} />
        </WhenNear>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A light-seeking robot whose connections change only while a neuron’s activity is out of its bounds: Ashby’s essential variables, put inside the neurons.</li>
            <li>With its eyes swapped it can lose the light, drift for a long time and find it again, though nothing in its evolution prepared it for that.</li>
            <li>That happens only when losing the light also upsets the neurons. Nothing forces evolution to tie the two together, and here it seldom did.</li>
            <li>A robot that feeds on light has the tie built in: missing the light runs its battery down, and that is what sets it searching.</li>
          </ul>
        </div>
        <Sources ids={['diPaolo2000', 'diPaolo2003']} more={['taylor1962', 'ashby1960']}>
          <p>The robots were evolved here from the paper’s text; the settings it does not give are this site’s.</p>
        </Sources>
        
      </Section>
    </Article>
  );
}
