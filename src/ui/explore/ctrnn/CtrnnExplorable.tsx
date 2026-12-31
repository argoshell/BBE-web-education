// "Continuous-time recurrent neural networks": an explorable explanation of continuous-time recurrent neural
// networks (CTRNNs), built up one idea at a time, after Beer (1995).

import { useCallback, useMemo, useState } from 'react';
import { foldInputs } from '../../../sim/analysis/neuron1d';
import type { CTRNNParams } from '../../../sim/core/ctrnn';
import { neuronColor, useTheme } from '../../theme';
import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Act, Aside, FnRef, FnText, Goal, Predict, Scrub, Sym, WhenNear } from '../widgets';
import { centerCrossing, twoNeuron } from './circuits';
import {
  EulerFigure, HookFigure, LeakyFigure, MemoryFigure, ParamTable, PlaneFigure, SelfLoopFigure, SigmoidFigure, StepResponseFigure, TimeStepFigure,
} from './figures';
import { Derivation } from '../Equation';
import { Sources } from '../Sources';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'A steady push, a rhythm back' },
  { id: 'leak', title: 'A leaky container' },
  { id: 'output', title: 'From state to output' },
  { id: 'self', title: 'Listening to itself' },
  { id: 'memory', title: 'A switch that remembers' },
  { id: 'plane', title: 'Two neurons, one plane' },
  { id: 'rhythm', title: 'Rhythm' },
  { id: 'time', title: 'Why continuous time?' },
  { id: 'sandbox', title: 'Your turn' },
];

const twoSwitches = twoNeuron({ w11: 6, w12: 0, w21: 0, w22: 6, th1: -3, th2: -3 });
const oscillator = twoNeuron({ w11: 4.5, w12: -1, w21: 1, w22: 4.5, th1: -2.75, th2: -1.75 });
const Y0_PLANE = [-2.5, 2.5];
const Y0_RHYTHM = [0.3, -0.2];

export function CtrnnExplorable() {
  const theme = useTheme();
  const c1 = neuronColor(theme, 1), c2 = neuronColor(theme, 2);

  const [demo, setDemo] = useState(5);
  const [drive, setDrive] = useState(2);
  // 1. Leaky integration
  const [tau, setTau] = useState(1);
  const [input, setInput] = useState(3);
  // 2. Output
  const [theta, setTheta] = useState(0);
  // 3. Self-connection
  const [w3, setW3] = useState(0);
  const [th3, setTh3] = useState(0);
  const [nEq, setNEq] = useState(1);
  const [foundSwitch, setFoundSwitch] = useState(false);
  const onEquilibria = useCallback((n: number) => { setNEq(n); if (n >= 3) setFoundSwitch(true); }, []);
  // 4. Memory
  const memW = 6, memTh = -3;
  const folds = foldInputs({ w: memW, theta: memTh })!;
  // 5. Phase plane
  const [plane, setPlane] = useState<CTRNNParams>(twoSwitches);
  const [basins, setBasins] = useState(false);
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const onSettled = useCallback((key: string) => setVisited((v) => (v.has(key) ? v : new Set(v).add(key))), []);
  const planeIsSwitches = plane === twoSwitches;
  // 6. Rhythm
  const [w12, setW12] = useState(0);
  const [w21, setW21] = useState(0);
  const [tau6, setTau6] = useState(1);
  const rhythm = useMemo(() => centerCrossing(twoNeuron({ w11: 4.5, w12, w21, w22: 4.5, th1: 0, th2: 0, tau1: tau6, tau2: tau6 })), [w12, w21, tau6]);
  const [rhythmPeriod, setRhythmPeriod] = useState(NaN);
  const oscillates = Number.isFinite(rhythmPeriod);
  // 7. Continuous vs. discrete time
  const [wT, setWT] = useState(-8);
  const [hT, setHT] = useState(0.05);
  // 8. Sandbox
  const [sandbox, setSandbox] = useState<CTRNNParams>(oscillator);

  return (
    <Article id="ctrnn" sections={sections}>
      <Section id="hook" n={0} title="A steady push, a rhythm back">
        <p className="xp-lede">
          Give a network a single, steady signal that means “go”, and ask it to answer with a rhythm: on, off, on,
          off, at a regular pace. What kind of network can do that?
        </p>
        <p>
          Animals do it all the time. Breathing, walking, chewing and swimming are driven by <b>central pattern
          generators</b>: networks of neurons that turn a steady drive into a rhythm. A lamprey’s spinal cord, isolated
          from its brain and body and given only a steady chemical stimulus, still produces the alternating bursts that
          would make it swim.
        </p>
        <p>
          Many artificial neural networks can’t. In the next figure, the same steady drive goes into two small
          networks. Move its slider and compare them.
        </p>
        <HookFigure drive={drive} setDrive={setDrive} />
        <p>
          The feedforward network computes its output from its input at this moment, so a steady input gives a steady
          output, whatever its weights: try shuffling them. The recurrent network is a
          <b> continuous-time recurrent neural network</b>, or CTRNN. Its neurons have a state that changes over time,
          and its connections loop back. Above a drive of about 1 it produces a rhythm, and more drive makes it faster.
        </p>
        <p>
          Almost every evolved agent on this site, the walkers, the object catchers and the worm that follows a scent,
          is controlled by a small CTRNN. Randall Beer and his colleagues don’t design these networks: they evolve them. To understand what
          evolution builds, you first need to know what such a circuit can do on its own. By the end of this page you
          will have built a rhythm generator yourself, one piece at a time, and you’ll be able to say why it oscillates.
        </p>
        <p className="secondary" style={{ fontSize: 15 }}>
          Every number in <Scrub label="example number" value={demo} onChange={setDemo} min={0} max={10} step={1} /> this
          style can be changed: drag it, or tap it for a slider.
        </p>
      </Section>

      <Section id="leak" n={1} title="A leaky container">
        <p>
          Start with a single neuron, and forget outputs and connections for now. A CTRNN neuron has one number that changes
          over time: its <b>state</b> <Sym c={c1}>y</Sym>. Picture the water level in a container with a hole in the bottom.
          An <b>input</b> <Sym>I</Sym> pours in, and the fuller the container, the faster water leaks out.<FnRef id="bucket" n={1} />
        </p>
        <p>
          In words: <i>the state changes by what pours in, minus what leaks out.</i> The equation in the figure says the
          same thing in symbols. The number under each symbol is its value at this moment, and the bars show the terms
          adding up.
        </p>
        <WhenNear minHeight={260}><LeakyFigure tau={tau} setTau={setTau} input={input} setInput={setInput} /></WhenNear>
        <p>
          Hold the button and watch the bars. At first there is only input, and the state rises quickly. As it rises the
          leak grows, less is left over, and the rise slows. It levels off exactly at <Sym>I</Sym>, where the leak has
          grown as large as the inflow and the two cancel. Let go and it drains back to 0 the same way.
        </p>
        <p>
          So −<Sym c={c1}>y</Sym> + <Sym>I</Sym> is also how far the state still has to go, and the equation can be read as: <i>the
          state moves toward the input at a rate proportional to how far away it is.</i> The <b>time constant</b> <Sym>τ</Sym> sets how sluggish the neuron is.
          Change it in the figure’s caption (it is {tau.toFixed(1)} now) and try the button again.
        </p>
        <Predict question="If you double τ, the time it takes the state to get 63% of the way to I will…"
          options={[{ label: 'halve' }, { label: 'stay the same' }, { label: 'double', correct: true }, { label: 'quadruple' }]}>
          Time only appears in the equation divided by τ, so doubling τ stretches the whole response in time without changing
          its shape. The state always gets 63% (that is, 1 − 1/e) of the way to its target in exactly one time constant.
        </Predict>
        <p>
          A live trace shows one moment at a time. To compare time constants, it helps to step up a level and draw the
          whole response at once:
        </p>
        <WhenNear minHeight={300}><StepResponseFigure tau={tau} setTau={setTau} /></WhenNear>
        <Aside title="How does the computer simulate this?">
          <p>
            The equation says how fast <Sym>y</Sym> changes, not what it is. A simulation takes small steps of size dt:
            <span className="xp-eq" style={{ display: 'block', fontSize: 18 }}>y ← y + (dt / τ)(−y + I)</span>
            This is Euler’s method, which Beer’s EvolutionaryAgents code uses (with dt between 0.01 and 0.1). The step has to
            be small compared with τ:
          </p>
          <EulerFigure tau={tau} />
          <p>
            When a page in the lab lets you change the step size, this is what you’re trading off: speed against fidelity.
            This page uses dt = 0.01.
          </p>
        </Aside>
        <div className="xp-footnotes">
          <FnText id="bucket" n={1}>
            Strictly, this holds only if the water drains slowly through a long, narrow tube or a porous plug, where the
            outflow is proportional to the depth of the water. Through a simple hole the outflow grows with the square root
            of the depth (Torricelli’s law). The neuron’s equation is exactly the proportional case.
          </FnText>
        </div>
      </Section>

      <Section id="output" n={2} title="From state to output">
        <p>
          A neuron’s state isn’t what other neurons see. Neurons communicate through their <b>output</b> <Sym c={c1}>o</Sym>,
          a firing rate between 0 (silent) and 1 (firing as fast as it can). The output is a squashed version of the state: add a constant, the <b>bias</b> <Sym>θ</Sym>, then pass
          the sum through a function σ that turns any number into one between 0 and 1.
        </p>
        <WhenNear minHeight={320}><SigmoidFigure theta={theta} setTheta={setTheta} /></WhenNear>
        <p>
          Drag along the curve. Very negative states give an output near 0 and very positive states an output near 1: the
          output <b>saturates</b>. Only in a middle band does the output follow the state. The bias <Sym>θ</Sym> slides
          that band along (change θ in the figure’s caption). The output is exactly one half where
          <Sym c={c1}> y</Sym> = −<Sym>θ</Sym>, so with θ = {theta.toFixed(2)} the neuron needs a state above
          {' '}{(-theta).toFixed(2)} before it fires at more than half its maximum rate.
        </p>
        <Aside title="A third knob: gain">
          <p>
            The full CTRNN also has a <b>gain</b> g that sets how steep the sigmoid is: o = σ(g(y + θ)). A large gain makes
            the neuron behave almost like an on/off switch. Every circuit on this page uses g = 1, as do most of Beer’s
            examples. Some agents in the lab evolve their sensor gains.
          </p>
        </Aside>
      </Section>

      <Section id="self" n={3} title="Listening to itself">
        <p>
          Now connect the neuron’s output back to its own input through a <b>weight</b> <Sym>w</Sym>. This loop is what the
          “recurrent” in CTRNN means. The equation from step 1 gains one term: the neuron’s own output <Sym c={c1}>o</Sym>, from step 2, times
          the weight.
        </p>
        <p>
          The input the neuron receives now depends on its own state. Where does it come to rest? Where the state stops
          changing: where the total input, <Sym>w</Sym> σ(<Sym>y</Sym> + <Sym>θ</Sym>) + <Sym>I</Sym>, equals the leak,
          <Sym> y</Sym>. The figure draws both sides, so the <b>equilibria</b>, the states that stay put (Ashby’s states
          of equilibrium), are where the curve crosses the line. An equilibrium that nearby states return to is
          <b>stable</b>, and that is where the neuron comes to rest: a <b>resting state</b>. To the right of a crossing where the curve is below the line, the leak wins and the state moves back left;
          the arrows show these directions. Click anywhere to drop the state there and watch it flow.
        </p>
        <WhenNear minHeight={420}><SelfLoopFigure w={w3} theta={th3} I={0} setW={setW3} setTheta={setTh3} onEquilibria={onEquilibria} /></WhenNear>
        <p>
          With w = 0 the curve is flat, the crossing sits at <Sym>I</Sym> = 0, and you have the leaky neuron from step 1.
          Raise the weight to make the neuron excite itself, or make it negative so that it inhibits itself.
        </p>
        <Goal id="two-states" done={foundSwitch}>
          Find a self-weight and bias that give the neuron <b>two stable resting states</b>.{' '}
          {foundSwitch ? 'Found one: a neuron that can rest either low or high.' : nEq === 1 ? 'Right now it has one.' : ''}
        </Goal>
        <Aside title="Hint">
          <p>
            The line has slope 1. The curve is steepest at the neuron’s threshold, where its slope is <Sym>w</Sym>/4, so it
            can only cross the line three times if <Sym>w</Sym> &gt; 4 (worked out in “Why more than 4?”). Then slide the threshold to where the curve rises, by
            setting θ near −w/2. <Act onClick={() => { setW3(6); setTh3(-3); }}>Show me w = 6, θ = −3</Act>
          </p>
        </Aside>
        <Aside title="Why more than 4?">
          <Derivation lines={[
            { why: <>At a resting state nothing changes, so the terms cancel (with <Sym>I</Sym> = 0): the curve meets the line.</>, math: <>w o = y, &nbsp; where o = σ(y + θ)</> },
            { why: <>The line climbs by 1 for each step of 1. Between two crossings next to each other the curve has to leave the line and come back to it, so with three crossings it must be steeper than the line somewhere.</>, math: <>slope of the curve &gt; 1, for some y</> },
            { why: <>The slope of σ is the output times what the output lacks of 1, so the curve’s slope is:</>, math: <>w · o (1 − o)</> },
            { why: <>That product is largest when the output is one half, at the neuron’s threshold.</>, math: <>o (1 − o) ≤ ½ · ½ = ¼</> },
            { why: <>So the curve is never steeper than w/4, and to be steeper than the line anywhere it needs:</>, math: <>w / 4 &gt; 1, &nbsp; that is, w &gt; 4</> },
          ]} />
        </Aside>
        <p>
          With three crossings, the middle one is a watershed. Drop the state just to its right and the input beats the
          leak, so the state climbs to the upper crossing. Drop it just to the left and it slides to the lower one. The
          outer crossings are <b>stable</b> and the middle one is <b>unstable</b>. A self-inhibiting neuron (w &lt; 0)
          always has exactly one resting state: its curve slopes downward and can cross the line only once.
        </p>
      </Section>

      <Section id="memory" n={4} title="A switch that remembers">
        <p>
          A neuron with two stable states can remember. Here is the bistable neuron (w = {memW}, θ = {memTh}) resting in its
          low state with no input. Brief pulses of input push it around.
        </p>
        <Predict question="Press “Pulse +3” once. When the pulse ends, the neuron will…"
          options={[{ label: 'fall back to its low state' }, { label: 'stay high', correct: true }, { label: 'start to oscillate' }]}>
          The pulse pushes the state past the unstable watershed; once the pulse is over, the neuron’s own excitation holds
          it up. It has stored one bit: whether it last received a positive or a negative pulse.
        </Predict>
        <WhenNear minHeight={340}><MemoryFigure w={memW} theta={memTh} /></WhenNear>
        <p>
          The <i>resting states</i> panel steps up another level. Instead of one input, it shows the resting states for
          every steady input: the lower and upper stable branches, joined by the unstable middle (dashed). The dot is the neuron right now.
        </p>
        <p>
          Drag across the resting states panel slowly from left to right and back (or change the steady input in the
          caption); the input glides after your pointer. On the way up the state clings to the lower branch until
          that branch ends near I = {folds[1].toFixed(2)}, then jumps up. On the way down it stays high until the upper branch
          ends near I = {folds[0].toFixed(2)}. Between those values, the neuron’s state depends on its history, not just on
          its input: this is <b>hysteresis</b>. At each branch end a stable and an unstable resting state meet and vanish
          together, an event called a <b>saddle-node bifurcation</b> (or fold).
        </p>
      </Section>

      <Section id="plane" n={5} title="Two neurons, one plane">
        <p>Now take two neurons. Each obeys the same rule, and each also listens to the other:</p>
        <div className="xp-eq" role="math" aria-label="two coupled equations">
          <div><Sym>τ</Sym><sub>1</sub> <Sym c={c1}>ẏ<sub>1</sub></Sym> = −<Sym c={c1}>y<sub>1</sub></Sym> + <Sym>w</Sym><sub>11</sub> <Sym c={c1}>o<sub>1</sub></Sym> + <Sym>w</Sym><sub>21</sub> <Sym c={c2}>o<sub>2</sub></Sym> + <Sym>I</Sym><sub>1</sub></div>
          <div><Sym>τ</Sym><sub>2</sub> <Sym c={c2}>ẏ<sub>2</sub></Sym> = −<Sym c={c2}>y<sub>2</sub></Sym> + <Sym>w</Sym><sub>12</sub> <Sym c={c1}>o<sub>1</sub></Sym> + <Sym>w</Sym><sub>22</sub> <Sym c={c2}>o<sub>2</sub></Sym> + <Sym>I</Sym><sub>2</sub></div>
        </div>
        <p>
          Here <Sym>w</Sym><sub>21</sub> is the weight from neuron 2 to neuron 1, and each output is
          o<sub>i</sub> = σ(y<sub>i</sub> + θ<sub>i</sub>) as before. The circuit’s state is now a pair of numbers, so picture it
          as a point in a plane with one axis per neuron’s output. From every point, a small arrow shows which way the
          circuit heads: the <b>flow</b>.
        </p>
        <p>
          Start with two copies of the switch from step 4 that don’t talk to each other (w<sub>12</sub> = w<sub>21</sub> = 0).
          The blue curves are where neuron 1 is at rest. They are called its <b>nullcline</b>. Because neuron 1 ignores
          neuron 2, they are three vertical lines: its low, middle and high resting states. The orange nullcline does the same
          for neuron 2. Where blue meets orange, <i>both</i> neurons are at rest: an equilibrium of the circuit.
        </p>
        <WhenNear minHeight={560}><PlaneFigure circuit={plane} y0={Y0_PLANE} showBasins={basins} onSettled={planeIsSwitches ? onSettled : undefined}
          caption={<>The phase plane of two neurons. Blue and orange curves are the nullclines; the dark line is the path the circuit has taken in the last 60 time units.{basins && ' Dashed lines divide the plane into the regions (basins) that lead to each stable state.'}</>}
          planeControls={<label className="chip"><input type="checkbox" checked={basins} onChange={(e) => setBasins(e.target.checked)} /> show basins (the region that leads to each stable state)</label>} /></WhenNear>
        {planeIsSwitches && (
          <Goal id="four-memories" done={visited.size >= 4}>
            Click in the plane to find all <b>four</b> stable states. Found {Math.min(visited.size, 4)} of 4.
            {visited.size >= 4 && ' Two independent switches store two bits: four memories.'}
          </Goal>
        )}
        <p>
          Nine equilibria, but only four are stable (filled). A stable one is an <b>attractor</b>: every state in the
          region around it, its <b>basin</b>, flows there. Four are <b>saddles</b>: stable in one direction and
          unstable in the other, so they act as watersheds between memories. The one in the middle is unstable in every
          direction. Turn on <i>show basins</i> to see the watersheds.
        </p>
        <p>
          What happens when the neurons do talk? <Act onClick={() => setPlane(twoNeuron({ w11: 6, w12: -3, w21: 0, w22: 6, th1: -3, th2: -3 }))}>Let neuron 1 inhibit neuron 2 (w<sub>12</sub> = −3)</Act>.
          The orange nullcline bends: when neuron 1 fires, neuron 2 needs more of its own excitation to stay on. The memory
          with both neurons on vanishes as a stable state and a saddle merge, the same fold as in step 4, now in two
          dimensions. <Act onClick={() => setPlane(twoNeuron({ w11: 6, w12: -3, w21: -3, w22: 6, th1: -3, th2: -3 }))}>Make the inhibition mutual</Act>,
          and either neuron can stay on, but never both: a winner-take-all choice (both can still rest off). <Act onClick={() => { setPlane(twoSwitches); }}>Back to two switches</Act>
        </p>
      </Section>

      <Section id="rhythm" n={6} title="Rhythm">
        <p>
          Back to the question from the start: how does a network turn a steady drive into a rhythm? Each neuron below
          excites itself enough to be (just) bistable (w<sub>11</sub> = w<sub>22</sub> = 4.5), and the biases are set to the
          middle of each neuron’s range, so for now the circuit simply comes to rest. The two cross weights, in the
          figure’s caption, are yours.
        </p>
        <WhenNear minHeight={560}><PlaneFigure circuit={rhythm} y0={Y0_RHYTHM} onPeriod={setRhythmPeriod}
          caption={<>
            Weight from neuron 1 to neuron 2: w<sub>12</sub> = <Scrub label="w12" value={w12} onChange={setW12} min={-3} max={3} step={0.25} digits={2} color={c1} />.
            Weight from neuron 2 to neuron 1: w<sub>21</sub> = <Scrub label="w21" value={w21} onChange={setW21} min={-3} max={3} step={0.25} digits={2} color={c2} />.
            Time constants τ<sub>1</sub> = τ<sub>2</sub> = <Scrub label="time constants" value={tau6} onChange={setTau6} min={0.5} max={4} step={0.5} />.
            The biases are recomputed as you change the weights (θ<sub>1</sub> = {rhythm.biases[0].toFixed(2)}, θ<sub>2</sub> = {rhythm.biases[1].toFixed(2)}).
          </>} /></WhenNear>
        <Goal done={oscillates}>Make the circuit oscillate by choosing the two cross weights.</Goal>
        <Aside title="Hint">
          <p>
            Try having one neuron excite the other while the other inhibits it back.{' '}
            <Act onClick={() => { setW12(-1); setW21(1); }}>Show me w<sub>12</sub> = −1, w<sub>21</sub> = 1</Act>
          </p>
        </Aside>
        <p>
          Follow the chase. When neuron 2 is on, it excites neuron 1, so neuron 1 switches on. Neuron 1 inhibits neuron 2,
          so neuron 2 switches off. Without neuron 2’s excitation neuron 1 switches off too, which releases neuron 2, and
          the cycle starts again. Each neuron is a switch, and each keeps flipping the other.
        </p>
        <p>
          In the plane, the nullclines now cross only once, at an unstable equilibrium in the middle. There is nowhere to
          rest, so the path settles onto a closed loop, a <b>limit cycle</b>, that it then repeats forever. Click anywhere
          in the plane: inside or outside the loop, every path ends up on it.
        </p>
        <p>
          Where is the drive from the opening? A steady input to a neuron has exactly the same effect as a shift in its
          bias: the input can be folded into θ (and the state shifted by the same amount). So the drive slider was really
          sliding both biases. The opening circuit oscillates only while the drive keeps its biases near the middle of
          each neuron’s range; with too little drive, it rests.
        </p>
        <Predict question="With the circuit oscillating, double both time constants. The period will…"
          options={[{ label: 'stay the same' }, { label: 'double', correct: true }, { label: 'halve' }, { label: 'the oscillation stops' }]}>
          Just as in step 1, the time constants only rescale time. Try it with the time constants in the figure’s
          caption, and watch the period readout under the trace.
        </Predict>
        <Aside title="Why put the biases in the middle?">
          <p>
            Beer (1995) called a circuit <b>center-crossing</b> when each bias is minus half the total weight into the
            neuron: θ<sub>i</sub> = −Σ<sub>j</sub> w<sub>ji</sub> / 2. Then the middle of each neuron’s sigmoid sits in the
            middle of the range its inputs can drive it through, where it is most sensitive. Center-crossing circuits have
            the richest dynamics, and oscillations are much easier to find there. The oscillator you just built is the
            example circuit that ships with Beer’s EvolutionaryAgents code.
          </p>
        </Aside>
      </Section>

      <Section id="time" n={7} title="Why continuous time?">
        <p>
          The rhythm needed recurrence: connections that loop back. Recurrent networks are common in machine learning
          too, but most of them update in discrete ticks, every neuron at once. Elman’s simple recurrent networks, for
          example, work like this:
        </p>
        <div className="xp-eq" role="math" aria-label="y i at t plus 1 equals the sum over j of w j i sigma of y j at t plus theta j, plus I i">
          <Sym>y</Sym><sub>i</sub>(t + 1) = Σ<sub>j</sub> <Sym>w</Sym><sub>ji</sub> σ(<Sym>y</Sym><sub>j</sub>(t) + <Sym>θ</Sym><sub>j</sub>) + <Sym>I</Sym><sub>i</sub>
        </div>
        <p>
          There are no time constants: in one tick, a neuron’s new value replaces its old one completely. Compare this
          with the Euler step from the aside in step 1, y ← y + (Δt / τ)(−y + input). Set Δt = τ and the old y cancels,
          leaving y ← input. <b>A discrete-time recurrent network is a CTRNN stepped forward with a time step as large as
          its time constants</b>, which is exactly the regime that aside warned about.
        </p>
        <Predict question="A single neuron that inhibits itself (w = −8) settles quietly in continuous time. Updated in ticks of Δt = τ, as a discrete-time network, it will…"
          options={[{ label: 'settle too' }, { label: 'flip back and forth every tick', correct: true }, { label: 'run away to full output' }]}>
          Each tick overshoots. High output means strong self-inhibition, so the next value is low; low output means weak
          inhibition, so the next is high. That rhythm belongs to the clock, not to the neuron. In continuous time a
          single neuron can never oscillate: its state moves along a line, and it can only approach an equilibrium,
          never turn around. Check it below with the two buttons.
        </Predict>
        <WhenNear minHeight={320}><TimeStepFigure w={wT} setW={setWT} h={hT} setH={setHT} /></WhenNear>
        <p>
          Slide the time step up from 0.05τ. The stepped neuron follows the gray continuous curve, then lags it, and
          above a threshold (2τ / (1 − w/4), so 2τ/3 for w = −8) it starts to flip. Its behavior depends on the size of
          the step, so in a discrete-time network the step is part of the model. In a CTRNN the step is only a numerical
          approximation to continuous time: make it smaller and nothing important changes.
        </p>
        <p>What continuous time buys:</p>
        <ul>
          <li><b>Behavior belongs to the circuit, not to a clock.</b> Periods can take any value, not just whole numbers of ticks, and the simulation step can be shrunk until it no longer matters.</li>
          <li><b>Every neuron has its own pace.</b> Time constants let one circuit mix fast and slow processes. In the sandbox below, try making neuron 2 ten times slower than neuron 1.</li>
          <li><b>Brains, bodies and worlds share one clock.</b> Legs, eyes and falling objects move continuously. A CTRNN couples to them directly, so brain, body and environment can be analyzed as a single dynamical system, which is what the agent pages on this site do.</li>
        </ul>
        <p>
          Discrete-time networks are enormously useful; they are easy to train with backpropagation through time, for
          example. But their dynamics are those of a map, stepped tick by tick, and they can do things, like this flip,
          that no continuous-time circuit of the same size can.
        </p>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>
          Here is the whole two-neuron circuit with every parameter exposed. Start from{' '}
          <Act onClick={() => setSandbox(oscillator)}>the oscillator</Act>,{' '}
          <Act onClick={() => setSandbox(twoSwitches)}>two switches</Act> or{' '}
          <Act onClick={() => setSandbox(twoNeuron({ w11: 6, w12: -3, w21: -3, w22: 6, th1: -3, th2: -3 }))}>winner-take-all</Act>, or{' '}
          <Act onClick={() => setSandbox(centerCrossing(sandbox))}>make the current circuit center-crossing</Act>. Some questions to try:
        </p>
        <ul>
          <li>How large can the cross weights get before the oscillator stops? What happens to the period on the way?</li>
          <li>Can you make an oscillator in which both cross weights are excitatory?</li>
          <li>Make neuron 2 ten times slower than neuron 1. What shape does the limit cycle take?</li>
        </ul>
        <WhenNear minHeight={560}><PlaneFigure circuit={sandbox} y0={Y0_RHYTHM} caption="Every parameter of the circuit. Drag any number in the table.">
          <ParamTable c={sandbox} onChange={setSandbox} />
        </PlaneFigure></WhenNear>
        <p>
          <a href={hashFor('oscillator', { circuit: sandbox, centerCrossing: false })}>Open this circuit in the lab’s oscillator page →</a>{' '}
          There you can add more neurons, measure periods and spectra, map parameter space, follow bifurcations, and evolve
          circuits toward a target rhythm.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A neuron’s state leaks toward its input, at a speed set by its time constant.</li>
            <li>Its output is a squashed version of its state, shifted by its bias.</li>
            <li>A strong enough self-connection gives two stable states: one bit of memory, with hysteresis.</li>
            <li>Two neurons give a plane of states. Nullclines locate the equilibria, and saddles separate memories.</li>
            <li>A switch that excites a switch that inhibits it back never settles: a limit cycle. A steady drive can switch that rhythm on.</li>
            <li>Continuous time gives each neuron its own pace and makes behavior a property of the circuit, not of a clock.</li>
          </ul>
        </div>
        <h3>How far does this go?</h3>
        <p>
          Two neurons gave a switch, a choice and a rhythm. How much more can CTRNNs do? In principle, everything a smooth
          dynamical system can do. Funahashi and Nakamura (1993) proved that CTRNNs are <b>universal approximators</b> of
          smooth dynamical systems: for any such system, any finite span of time and any tolerance, some CTRNN, with enough
          hidden neurons and the right starting state, has output neurons that follow the system’s trajectory within that
          tolerance. Rhythms, memories, decisions and, with three or more neurons, even chaos are all within reach.
        </p>
        <p>
          That is one reason Beer uses CTRNNs: evolution searches a space of circuits that contains every behavior a smooth
          dynamical system can produce. The theorem doesn’t say how many neurons a behavior needs or how to find the
          weights. Evolution finds the weights, and the analysis tools on this site, which part 2 introduces, help us
          understand what it found.
        </p>
        <Sources ids={['beer1995']} more={['beer2006', 'funahashi1993', 'elman1990']} />
        <p>
          <b>Next, <a href="#/explore/ctrnn-maps">part 2: two-neuron parameter space</a>.</b> Instead of one circuit at a time, step
          back to see how behavior changes across all of them, through bifurcation diagrams and Beer’s maps of parameter
          space.
        </p>
      </Section>
    </Article>
  );
}
