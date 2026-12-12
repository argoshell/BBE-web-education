// Adapting to an upside-down world: Di Paolo (2000), "Homeostatic adaptation to inversion of the visual field and
// other sensorimotor disruptions". Robots evolved for phototaxis while keeping their neurons within bounds, then
// tested with their sensors swapped. Our replication: src/sim/agents/phototaxis/ (choices listed in docs/PLAN.md).

import { useCallback, useState } from 'react';
import { neuronColor, useTheme } from '../../theme';
import { Article, Section, type SectionInfo } from '../Article';
import { Aside, Goal, Predict, WhenNear } from '../widgets';
import { HardeningFigure, LifeFigure, SynapseFigure, TrialsFigure, type LifeEvent, type RobotChoice, type SynEvent } from './figures';
import type { Reading } from './homeoData';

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
  { id: 'sandbox', title: 'Sandbox' },
];

const ADAPTS: RobotChoice = { preset: 'adapts', label: 'recovers in some trials', short: 'recovers' };
const STABLE: RobotChoice = { preset: 'stable', label: 'stable for 200 sources', short: 'stable 200' };
const QUIET: RobotChoice = { preset: 'quiet', label: 'half the noise, stable for 400', short: 'half noise' };
const T800: RobotChoice = { preset: 't800', label: 'evolved with T = 800', short: 'T = 800' };
const NOFH: RobotChoice = { preset: 'nofh', label: 'evolved without F_H', short: 'no F_H' };
const ALLELES: RobotChoice = { preset: 'alleles3', label: 'three alleles, not stable', short: '3 alleles' };
const PREVIEW = [ADAPTS], ALL = [ADAPTS, ALLELES, STABLE, QUIET, T800, NOFH], GAINS = [ADAPTS, STABLE, T800];
const SWAPS = ['swap', 'swapFrozen', 'unswap', 'freeze', 'thaw'];
const GAIN_OPTIONS = ['gain2', 'gain0', 'gain1', 'gain3', 'gain4', 'gain5', 'gain6', 'gain7', 'gain8'];
const EVERYTHING = [...SWAPS, ...GAIN_OPTIONS, 'restore'];

type Flags = Record<string, boolean>;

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
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2), c3 = neuronColor(theme, 3), c4 = neuronColor(theme, 4);

  return (
    <Article title="Adapting to an upside-down world" kicker="Explorable explanation · Di Paolo (2000)" sections={sections}>
      <Section id="question" n={0} title="Goggles that turn the world around">
        <p className="xp-lede">
          Put on goggles that swap left and right, and at first you walk into furniture and reach for things that
          are not there. Keep them on for a few weeks and you can ride a bicycle again. Nobody evolved to cope with
          inverting goggles. So what in us does the adapting?
        </p>
        <p>
          Experiments with distorting lenses go back to Helmholtz and to George Stratton, who wore an inverting lens in
          the 1890s. In the 1940s and 50s Ivo Kohler's group at Innsbruck had people wear such goggles for weeks.
          James Taylor (1962) tried to explain what they found with Ross Ashby's ultrastability: the goggles upset
          something inside that has to stay within limits, and changes go on inside until it is stable again.
        </p>
        <p>
          In 2000 Ezequiel Di Paolo put the idea into a simulated robot. It was evolved to find lights while keeping
          the activity of its own neurons within bounds. Then its two light sensors were swapped. Here is one of the
          robots evolved for this page, run fast: phototaxis, the swap, a long time lost, and then phototaxis again.
        </p>
        <LifeFigure robots={PREVIEW} trial={2} experiment="swap" panels={['distance']} tools={{ options: [] }} speed={5000} span={36000} />
        <p>
          This page follows Di Paolo's paper. Nothing in it comes with code, so every robot here was re-implemented
          from the paper and evolved here, and where our results differ from the paper's, the page says so. They
          differ most in how often a robot recovers.
        </p>
        <p>
          It builds on <a href="#/explore/ashby3">part 3 of the Design for a Brain walkthrough</a> (essential
          variables and ultrastability). <a href="#/explore/ultrastable">Ultrastability in a few neurons</a> is a later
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
          Di Paolo chose this swap as the robot's nearest thing to inverting goggles, and placed the sensors far apart
          so that it would not be trivial. In preliminary runs, robots without plasticity were evolved to cope with
          both arrangements at once. With the sensors closer than 60 degrees that was easy. With wider angles, evolution
          tended to settle on robots that steered by one sensor and ignored the other.
        </p>
      </Section>

      <Section id="bounds" n={2} title="Neurons that keep themselves in bounds">
        <p>
          Ashby defined adaptive behaviour as behaviour that keeps an organism's essential variables within limits.
          His Homeostat made it concrete: whenever a needle went too far, a step-mechanism changed the wiring at
          random, and kept changing it until the needles were held. Di Paolo moves the essential variables inside
          each neuron. A neuron's firing rate should stay neither too high nor too low. When it strays, the neuron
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
        <Goal done={!!seen['syn:stuck']} hint={<>Try rule R1 with the rate at 0.9 and the input at 4, starting from weight 0. R1 stops changing where the sending neuron's rate equals the threshold, which rises with the weight.</>}>
          Find a setting where neuron 2 stays out of bounds but its weight stops changing short of the limit.
        </Goal>
        <p>
          With R0 and a negative rate, the weight moves whichever way returns the neuron to its bounds, from above
          or from below. It returns to the edge of its bounds, not to the middle, because facilitation falls to zero
          there. The same rule with a positive rate drives the neuron further out. Nothing in the network says which
          sign helps, so in a robot with 64 such connections, plastic change is not homeostatic by design. Di Paolo's
          plan was to let evolution select robots in which it is.
        </p>
      </Section>

      <Section id="evolve" n={3} title="Evolving for two things at once">
        <p>
          A genetic algorithm evolved 60 robots at a time. Every weight, bias, time constant, rate and gain, and every
          connection's rule, was in the genome. Each robot was scored on a few runs of six lights by three terms
          added together: how much closer it got to each light (F<sub>D</sub>), how long it spent within 4 body radii
          of one (F<sub>P</sub>), and the share of its neurons in bounds over time (F<sub>H</sub>). The paper's first
          robot had weights 0.21, 0.64 and 0.15 on the three. Too much weight on F<sub>H</sub> gives robots that keep
          their neurons in bounds by never moving.
        </p>
        <p>
          The swap was never part of evolution. What was selected was phototaxis together with stable weights: a robot
          whose plasticity wrecked its own phototaxis scored badly. Di Paolo's hypothesis is that selecting for both at
          once shapes the space of weight change, so that weights settle when phototaxis is going on and keep moving
          when it is not.
        </p>
        <p>
          The paper tested evolved robots for long-term stability, phototaxis over 100 to 400 lights instead of
          six, and counted searches whose robots failed it as failures. About half of its searches gave mostly stable
          robots. Ours did worse. The robot in this figure holds nearly every light at first, and then, after about 190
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
        <Aside title="What the paper leaves open, and what we chose">
          <p>
            The paper gives the network equation, the parameter ranges, the four rules, the facilitation curve, the
            step size, the evaluation and the fitness terms. It does not give the form of the damping factor δ (we
            use 1 − |w|/8), how the noise is drawn (uniform over the stated range, every step), how the sensors are
            turned (the pair together, by up to 5 degrees), where the robot starts, the mutation size, or whether
            weights carry over between evaluations (we reset them). It says both that each rule gene has three
            alleles and that it is an integer from 0 to 3, one for each of the four rules; we use four. Each choice is marked in the code and listed in
            the project plan. Some of them may matter a great deal; see <a href="#often">how often</a>.
          </p>
        </Aside>
      </Section>

      <Section id="swap" n={4} title="Swapping the eyes">
        <p>
          The experiment: run a robot for a while, swap its sensors just after a new light appears (here, the first
          after t = 1,000), and keep presenting lights for a long time. In this figure, phototaxis has come back when
          the robot holds ten lights in a row, spending at least half of each light's time within 4 body radii.
        </p>
        <WhenNear minHeight={700}>
          <LifeFigure robots={PREVIEW} trial={2} experiment="swap" panels={['distance', 'weights']} tools={{ trial: true, speed: true, options: ['swapFrozen', 'freeze', 'unswap'] }} speed={500} span={60000} onSeen={onSwap} />
        </WhenNear>
        <Goal done={!!seen['swap:recovered']} hint={<>Trials 2, 4 and 6 recover, after about 29,000, 59,000 and 42,000 time units. The fastest speed gets there in seconds.</>}>
          Watch the robot find the lights again with its sensors still swapped.
        </Goal>
        <Goal done={!!seen['swap:frozen-lost']}>Start again, and this time swap the eyes with every weight frozen.</Goal>
        <p>
          In trial 2, the robot wanders for 29,000 time units, about 70 lights, and then holds them again. The paper's
          examples took 25,000 to 40,000 (its Figures 3 and 4). After recovery the robot holds most lights but not all:
          77% in this trial, against all of them before the swap. With every weight frozen at the swap, no trial
          recovers. The recovery is the work of plastic change.
        </p>
        <p>
          The paper's Figure 8 shows weights into the motor neurons changing little during the time lost, then
          jumping near the moment of recovery, then staying put. Trial 2 here looks much the same: weights into the
          right motor move soon after the swap, while those into the left motor creep for most of the time lost and
          then run to the end of their range just before the robot recovers. Trials 4 and 6 are different: their motor
          weights stopped changing long before recovery, so whatever changed last was elsewhere in the network.
        </p>
        <p>
          The way of approaching changes too. Before the swap the robot turns mostly one way, and now and then the
          other; after recovery, in all three trials, it turns the other way less than 1% of the time and approaches the
          light in loops (watch the arena). The paper's robot did the same: its approach after adaptation was a cycloid, with the angle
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
              the paper's examples.
            </figcaption>
          </figure>
        </WhenNear>
        <p>
          The looser reading finds more recoveries, and sooner, for the robot that recovers in some trials: two more
          trials, and all five between 21,000 and 25,000 time units, inside the paper's range. It finds none with
          every weight frozen. The robot evolved with T = 800 is often unbroken at first, and frozen it keeps
          holding the lights. With plasticity on it loses them later: its plastic change destroys a behaviour that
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
          One reading of the paper made a difference. We gave each connection's rule four alleles, one per rule. With
          three, as the paper also says, leaving out R3, the rule that never changes, plasticity-dependent recoveries
          came in 5 of 7 runs instead of 5 of 33, and in 17 of 1,260 trials instead of 10 of 5,940. The robot kept
          here as <i>three alleles, not stable</i> is the best of them. It recovers in 9 of its 10 trials, never with
          its weights frozen, and in 8 of the 9 it then holds more than 80% of the remaining lights. But with nothing
          changed it holds about 20 lights early in its life and then loses phototaxis by itself, so it would have
          failed the paper's test of long-term stability, which every robot had to pass before its sensors were
          swapped.
        </p>
        <p>
          So this replication reproduces the phenomenon (a long time lost, then phototaxis again, and never without
          plasticity) but not its frequency in robots that are stable. Other readings of what the paper leaves open
          did not close the gap: noise of half the width, longer trials, re-evaluating robots during evolution, and
          larger mutations. Our robots also kept fewer of their neurons in bounds than the hypothesis needs, and on
          average the swap did not push more of them out of bounds, which is what is supposed to start the search.
        </p>
      </Section>

      <Section id="later" n={6} title="Later swaps, slower recovery?">
        <p>
          One result in the paper looks like development: the later the swap, the longer the recovery takes. Its
          Figure 5 shows the time to recover rising from about 16,000 for a swap near t = 900 to about 54,000 for one
          at t = 6,000. Plasticity "hardens", as in animals that adapt to prisms only when young.
        </p>
        <WhenNear minHeight={300}>
          <figure className="xp-fig">
            <HardeningFigure preset="adapts" />
            <figcaption>
              Squares: the paper's means and standard deviations over five runs, read off its Figure 5. Dots: every
              trial of our robot that recovered, five trials per time of swap, with the count below.
            </figcaption>
          </figure>
        </WhenNear>
        <p>
          Our robot shows nothing like it. It recovers more often when the swap comes later (4 of 5 trials at
          t = 6,000, none at 1,000), and its times do not rise. Since this robot's weights drift in normal life too, a
          later swap meets a different robot, but not, it seems, a harder one.
        </p>
      </Section>

      <Section id="gains" n={7} title="Other disruptions">
        <p>
          If the plasticity was never selected to deal with the swap, it should deal with other disruptions too.
          The paper changed single gains: either motor by ±50%, the right sensor by −25% or +50%, and the left sensor
          by −75% or +100%. Each gave a time lost followed by adaptation, typically within 10,000 time units. Its
          Figure 9 shows recovery from a 40% cut in the right motor's gain. In this figure the chosen change is made at
          the first new light after t = 2,000; choosing another starts the run again.
        </p>
        <WhenNear minHeight={560}>
          <LifeFigure robots={GAINS} experiment="gain" panels={['distance']} tools={{ trial: true, speed: true, options: GAIN_OPTIONS }} speed={500} span={30000} onSeen={onGain} />
        </WhenNear>
        <Goal done={!!seen['gain:recovered-gain']} hint={<>The robot that recovers in some trials, with its left sensor's gain cut by 75%, recovers in trials 1 and 2.</>}>
          Find a change of gain that the robot loses phototaxis over and then recovers from.
        </Goal>
        <p>
          Ours are mixed. In three trials of each change, the robot that recovers from the swap kept phototaxis through
          both changes to its right sensor. It recovered within 4,000 time units from the 75% cut in its left sensor
          and from a 50% rise in its left motor's gain (twice each, the third trial unbroken), and from the 40% cut in
          its right motor once. It never recovered from doubling its left sensor, from a 50% cut in its left motor, or
          from either change of 50% to its right motor. The robot that never recovers from the swap did recover from
          some motor changes.
        </p>
      </Section>

      <Section id="why" n={8} title="Why it might work">
        <p>
          Di Paolo's explanation is Ashby's. Selecting for phototaxis and stable weights as one and the same end
          shapes the space of weight change, so that there is a stable attractor while the robot's sensorimotor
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
          Later work changed the model to tighten the link between internal stability and behaviour: Di Paolo (2003)
          and Iizuka and Di Paolo (2008). Izquierdo, Aguilera and Beer (2013) went the other way and asked how much of
          Ashby's ultrastability a few neurons can show with no plasticity at all;
          see <a href="#/explore/ultrastable">Ultrastability in a few neurons</a>.
        </p>
      </Section>

      <Section id="sandbox" n={9} title="Sandbox">
        <p>
          Every robot evolved here, every disruption, and every plot. The robots are described in the project plan,
          with the commands that evolved them.
        </p>
        <WhenNear minHeight={760}>
          <LifeFigure robots={ALL} panels={['distance', 'weights', 'homeo']} tools={{ trial: true, speed: true, options: EVERYTHING }} speed={500} span={60000} />
        </WhenNear>
        <p className="muted small">
          Ezequiel A. Di Paolo (2000), "Homeostatic adaptation to inversion of the visual field and other sensorimotor
          disruptions", <i>From Animals to Animats 6</i>, MIT Press, pages 440–449. J. G. Taylor (1962), <i>The
          Behavioral Basis of Perception</i>. W. Ross Ashby (1960), <i>Design for a Brain</i>, 2nd edition. The robots
          were evolved here from the paper's text; the settings it does not give are ours.
        </p>
        <p><a href="#/explore/ashby3">← Design for a Brain, part 3</a> · <a href="#/explore/ultrastable">Ultrastability in a few neurons →</a> · <a href="#/explore">All explorables</a></p>
      </Section>
    </Article>
  );
}
