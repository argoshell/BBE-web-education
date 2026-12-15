import { FeedbackLinks } from './Feedback';
import { Cite } from './explore/Sources';

export function AboutPage() {
  return (
    <div style={{ maxWidth: 760, margin: '0 auto', padding: '16px' }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>About</h2>
        <p>
          This site ports Randall Beer's <a href="https://rdbeer.pages.iu.edu/" target="_blank" rel="noreferrer">EvolutionaryAgents</a> C++ code
          (CTRNN, TSearch, LeggedAgent, …) to TypeScript, so evolved agents can be simulated, edited, analyzed and
          re-evolved in the browser.
        </p>
        <p>
          The port is tested against the original: the C++ is compiled to WebAssembly with emscripten and its output
          is compared with the TypeScript output. Random number generation, CTRNN integration, the walker body
          and short TSearch runs agree to within floating-point rounding (random numbers match bit-for-bit;
          JavaScript's <code>Math.exp</code> can differ from C's <code>exp</code> in the last bit).
        </p>
        <p>
          The <a href="#/labs">labs</a> reproduce published work, each named for its paper; the{' '}
          <a href="#/explore">explorables</a> build the same systems up an idea at a time. Below, the code and works behind each.
        </p>
        <h3>Feedback</h3>
        <p style={{ display: 'flex', flexDirection: 'column', gap: 4, margin: 0 }}>
          <span>If something on the site is wrong, broken or unclear, or you have an idea for it, please say so:</span>
          <FeedbackLinks />
        </p>
        <h3>Small CTRNNs: oscillation and center-crossing</h3>
        <ul>
          <li><Cite id="beer1995" /></li>
          <li><Cite id="mathayomchan2002" /></li>
          <li>Default circuit: <code>SimpleCTRNNMain.cpp</code> from EvolutionaryAgents.</li>
        </ul>
        <h3>Model CPGs for walking</h3>
        <ul>
          <li><Cite id="beer1992" /></li>
          <li><Cite id="chiel1999" /></li>
          <li><Cite id="beer1999" /></li>
        </ul>
        <h3>Active categorical perception</h3>
        <ul>
          <li><Cite id="beer2003" /></li>
          <li>C++ implementation by Matthew Setzler (EvolutionaryAgents v1.2).</li>
        </ul>
        <h3>Perceiving size and affordances</h3>
        <ul>
          <li>Izquierdo, E.J., Beer, R.D. and Setzler, M. <a href="https://github.com/edizquierdo/VisuallyGuidedAgent" target="_blank" rel="noreferrer">VisuallyGuidedAgent</a>: object-size discrimination and perceiving affordances (C++; agent by Matthew Setzler and Eduardo Izquierdo). Ported from commit df626ab, which carries no license, so it is fetched for testing and not redistributed.</li>
        </ul>
        <h3>Klinotaxis in <i>C. elegans</i></h3>
        <ul>
          <li>Model and C++ code by Eduardo Izquierdo: <a href="https://github.com/edizquierdo/CE_orientation" target="_blank" rel="noreferrer">CE_orientation</a> (built on Beer's CTRNN and TSearch; earlier parts in collaboration with Shawn Lockery and Randall Beer). The code has no license, so it is downloaded for testing, not redistributed.</li>
          <li><Cite id="izquierdoLockery2010" /></li>
          <li><Cite id="izquierdo2013" /></li>
          <li>Body, gradient, sensors, network, genome encoding and fitness follow <code>WormAgent.cpp</code> and <code>main.cpp</code> and are tested against them. Differences: <code>pastTheta</code>, uninitialized in the C++, starts at 0; the speed window spans one head sweep at any step size (420 steps at the original 0.01 s); the presets were evolved with this site's TSearch rather than the threaded C++ search.</li>
        </ul>
        <h3>Relational categorization</h3>
        <ul>
          <li><Cite id="williams2008" /></li>
          <li><Cite id="williamsBeer2013" /></li>
          <li><Cite id="beerWilliams2015" /></li>
          <li>Python code by Nathaniel Rodriguez: <a href="https://github.com/Nathaniel-Rodriguez/relcat" target="_blank" rel="noreferrer">relcat</a>. Ported from commit e12fc84, which carries no license, so it is fetched for testing and not redistributed. Body, rays, network, genome decoding and fitness are checked step by step against it, including its quirks (neuron outputs σ(g·y + θ), ray hits on the far side of the circle, the 20–65 size grid).</li>
        </ul>
        <h3>Minimally cognitive behavior</h3>
        <ul>
          <li><Cite id="beer1996" /></li>
          <li><Cite id="slocum2000" /></li>
          <li><Cite id="gallagher1999" /></li>
          <li><Cite id="goldenberg2004" /></li>
          <li>No code was published for these experiments. The orientation, delayed response and selective attention pages follow the papers, reuse the tested geometry of Beer&apos;s VisualAgent, and match the papers&apos; parameter counts. Each page lists what the papers leave open.</li>
        </ul>
        <h3>Associative learning on a continuum</h3>
        <ul>
          <li><Cite id="izquierdo2008" /></li>
          <li><Cite id="phattanasri2007" /></li>
          <li>No code was published, so the task follows the paper. Its two evolved circuits (Tables A1 and A2) are the presets and are used to check the port. The page lists the details the paper leaves open and how they are filled.</li>
        </ul>
        <h3>Perceptual crossing</h3>
        <ul>
          <li><Cite id="auvray2009" /> The perceptual crossing experiment.</li>
          <li><Cite id="sangati2023" /> The model and the evolved agents come from its code, and the port is tested against fixtures made with that code.</li>
        </ul>
        <h3>Neuromodulated walker</h3>
        <ul>
          <li><Cite id="yoder2018" /></li>
        </ul>
        <h3>Reinforcement learning in CTRNNs (RL-CTRNN)</h3>
        <ul>
          <li><Cite id="yoder2022" /></li>
          <li>Ported from their code, <a href="https://github.com/jasonayoder/RL_CTRNN" target="_blank" rel="noreferrer">RL_CTRNN</a> (MIT license, Copyright (c) 2021 rl-ctrnn), and tested against it.</li>
          <li>The learning rule is that of Wei and Webb (2018): reward-modulated fluctuating synapses.</li>
          <li><Cite id="weiWebb2018a" /></li>
        </ul>
        <h3>Design for a Brain (Ashby)</h3>
        <ul>
          <li><Cite id="ashby1960" /> The walkthrough follows chapters 1 to 9 and cites his sections by his own numbers (S. 2/15 is chapter 2, section 15).</li>
          <li>The figures shown as "Ashby's original" are cropped from <a href="https://archive.org/details/designforbrainor00ashb" target="_blank" rel="noreferrer">the Internet Archive's scan of the book</a>, contributed by the MBLWHOI Library and marked by the scanning institution as having no known copyright restrictions. Each is shown with its caption, its page, and a link to that page of the scan.</li>
          <li>The interactive figures are this site's. Where the book gives a table, the table is used as printed; where it gives a description and no equations (the pendulum, the bicycle and its rider, and every system in part 2: the cube, the governor, the thermostat, body temperature, the cat by the fire), the page uses the simplest ordinary equations that do what his text describes and says so.</li>
        </ul>
        <h3>Differences from the original</h3>
        <ul>
          <li>Search individuals carry ids and parent ids so lineages can be explored.</li>
          <li>The "CTRNN + angle sensor" controller is new: <code>Step</code> with leg-angle input Iᵢ = sᵢ·angle/30° to every neuron.</li>
          <li>Crossover decisions use a dedicated random stream seeded like the C++ global state, so runs are reproducible from the seed.</li>
          <li>The visual agent's fitness (catch circles, avoid lines; distance clipped at 45) and its symmetric genome follow Beer (2003); the C++ package ships no fitness function for it.</li>
          <li>The visually guided tasks follow Izquierdo's <code>main.cpp</code> exactly (trial grid, scores, product fitness for both tasks, symmetric genome). Identical repetitions are scored once and counted twice, and evolution in the browser defaults to this site's search settings (main.cpp uses uniform crossover with probability 0.5).</li>
          <li>The oscillator's fitness functions (average output change, or amplitude × closeness to a target period) are this site's, after the oscillation measures in the papers above.</li>
          <li>Phase portrait nullclines and fixed points are computed for 2-neuron slices with the other neurons frozen at the current instant.</li>
        </ul>
      </div>
    </div>
  );
}
