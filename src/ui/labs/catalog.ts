// The lab pages, each named for the published work it reproduces. The Labs page lists them in the order of their
// first paper; each lab page opens with its entry (LabHeader). *Asterisks* mark italics.

import type { WorkId } from '../explore/bibliography';
import { explorables } from '../explore/catalog';

export interface LabEntry {
  /** The page's route, `#/<id>`. */
  id: string;
  /** The lab's name, in the papers' own terms. */
  name: string;
  /** The works it reproduces, the main one first. */
  papers: WorkId[];
  /** Year of the first paper, for the order of the list. */
  year: number;
  /** What the model is: a port of the authors' code (and how it was checked), or built from the paper. */
  basis: string;
  /** What of the papers the lab reproduces. */
  reproduces: string;
  /** Where it departs from the papers, or what the papers leave open. */
  differs: string;
}

export const labs: LabEntry[] = [
  {
    id: 'walker', name: 'Model CPGs for walking', papers: ['beer1992', 'chiel1999', 'beer1999'], year: 1992,
    basis: "A port of *LeggedAgent.cpp* from Beer's EvolutionaryAgents code, checked against the C++ to rounding.",
    reproduces: 'The one-legged body of Beer and Gallagher (1992): a CTRNN sets the foot and the two swing forces, and fitness is '
      + "the distance walked. Evolve 1-, 2- and 5-neuron controllers, load Beer's evolved 5-neuron central pattern generator "
      + 'or the three-neuron CPG that Chiel, Beer and Gallagher (1999) analyze (their Table 1; its quasistable states, the fold '
      + 'of its BS neuron and its timing come out as in the paper), and analyze the dynamics: phase portraits, equilibria, '
      + 'limit cycles, and the paper’s dynamical modules. An exercise on the page takes a walker from evolution to explanation.',
    differs: "Everything follows Beer's C++ rather than the papers' text. The leg-angle sensor for the 5-neuron circuit is an "
      + 'extension of the code; the six-legged insect of the 1992 paper is only in the explorable.',
  },
  {
    id: 'oscillator', name: 'Small CTRNNs: oscillation and center-crossing', papers: ['beer1995', 'mathayomchan2002'], year: 1995,
    basis: "The CTRNN of Beer's EvolutionaryAgents code, checked against the C++; the starting circuit is the one in "
      + '*SimpleCTRNNMain.cpp*.',
    reproduces: 'A circuit of 1 to 8 neurons with no body, evolved to oscillate, with or without the center-crossing condition '
      + 'of Mathayomchan and Beer (2002), in which each bias is minus half the sum of the weights into its neuron. Analysis as '
      + 'in Beer (1995): equilibria, limit cycles, bifurcations, and the map of the bias plane for two neurons.',
    differs: 'The two fitness measures (total change in output, or a target period), the spectrum and the check against a '
      + 'finer integrator are this site\'s additions.',
  },
  {
    id: 'orientation', name: 'Visually guided orientation: reactive and dynamical agents', papers: ['beer1996'], year: 1996,
    basis: "Built from the paper, which published no code, on a ray-sensor body checked against Beer's *VisualAgent.cpp*.",
    reproduces: 'Section 4 of Beer (1996): an agent with proximity rays must catch circles that fall at different speeds and '
      + 'angles. A reactive agent, rays wired straight to the motors (8 parameters), against a dynamical one (12), and '
      + "larger circuits with the paper's parameter counts (56, 82 and 146).",
    differs: 'The paper leaves several details open; the page lists how each is filled: a velocity gain of 5 (the printed '
      + '0.2 can catch nothing), ray biases in [−10, 0], objects starting 220 above the agent, and reconstructed evaluation trials.',
  },
  {
    id: 'memory', name: 'Short-term memory: delayed response', papers: ['slocum2000', 'gallagher1999'], year: 2000,
    basis: 'Built from the paper, which published no code.',
    reproduces: 'Section 5 of Slocum, Downey and Beer (2000): the agent\'s sensors switch off once it moves, so it must catch '
      + 'an object it can no longer see, in the vertical and the diagonal versions (Figures 9 to 12). The evolved presets '
      + "catch 98.7% (vertical) and 95.0% (diagonal); the paper's agents, 99% and 96.2%.",
    differs: 'Assumed where the paper is silent, as listed on the page: the sensors switch off once the agent is 0.1 from its '
      + "start, and objects start 190 above the agent, inside the rays' reach.",
  },
  {
    id: 'attention', name: 'Selective attention', papers: ['slocum2000', 'goldenberg2004'], year: 2000,
    basis: 'Built from the papers, which published no code.',
    reproduces: 'Section 6 of Slocum, Downey and Beer (2000), analysed by Goldenberg, Garcowski and Beer (2004): two circles '
      + "fall at different speeds and the agent must catch both. Evolution is shaped as in the papers; the preset scores 90.2% "
      + "on the page's 300 random trials (the paper's agent, 94.2%), compared on the page kind of trial by kind of trial.",
    differs: "The start height (190, inside the rays' reach) is assumed. With the papers' settings the shaping stalled; the "
      + 'preset comes from continuing the best runs for 6,000 more generations.',
  },
  {
    id: 'guided', name: 'Perceiving size and affordances', papers: ['slocum2000'], year: 2000,
    basis: "A port of Izquierdo, Beer and Setzler's *VisuallyGuidedAgent* code, checked against the C++.",
    reproduces: 'One 15-ray agent, two tasks: catch circles smaller than itself and avoid larger ones, and pass through '
      + 'gaps it fits through and avoid narrower ones. These are the size and affordance tasks of Slocum, Downey and Beer (2000).',
    differs: 'The code has no paper of its own: the tasks follow Slocum et al. (2000), the body, genome and fitness the code.',
  },
  {
    id: 'visual', name: 'Active categorical perception', papers: ['beer2003', 'beer1996'], year: 2003,
    basis: "A port of *VisualAgent.cpp* (M. Setzler's implementation of Beer 2003 in EvolutionaryAgents), checked against the C++.",
    reproduces: 'The agent of Beer (2003): seven rays, five interneurons and two motor neurons, evolved to catch falling '
      + 'circles and avoid lines (as in the C++) or diamonds (as in the paper). Evolution, every trial, the neural traces and '
      + 'the dynamics behind each decision. An exercise takes one agent through the paper’s questions: what it does, what '
      + 'it goes by, its circuit against the steady state the circuit is heading for, and whether the timing matters.',
    differs: "The C++ has circles and lines; the diamonds are this site's addition, and so are the circle/diamond agents among "
      + "the presets. They were evolved here by the paper's protocol and score as its agent does (over 99.5% on the 24 "
      + "evaluation positions a shape, 95.7% to 97.2% on 10,000 random trials against the paper's 97.08%), but they are "
      + "not the paper's agent, whose circuit the paper shows only as a diagram.",
  },
  {
    id: 'relcat', name: 'Relational categorization', papers: ['williams2008'], year: 2008,
    basis: "A port of N. Rodriguez's *relcat* (Python), which implements the paper's task from Beer's C++; checked against the "
      + 'Python to about 1e−15.',
    reproduces: 'Catch the second circle if it is smaller than the first, avoid it otherwise. Fitness combines 40 pairs by the '
      + "paper's row and column averages (Figure 2); the page shows the response over all pairs (Figure 3) and where "
      + 'information about each size is held over the trial.',
    differs: "The Python differs from the paper, and the port keeps its differences: circle sizes run 20 to 65 rather than 20 "
      + 'to 50, and a ray that crosses a circle ends at its far side.',
  },
  {
    id: 'infodyn', name: 'Information processing and dynamics', papers: ['beerWilliams2015', 'williams2008'], year: 2015,
    basis: 'Built from the papers, which published no code: the agent of equation (1) of Beer & Williams, the task and evolutionary '
      + 'setup of Williams, Beer & Gasser, and the analyses of both lenses. The agents were evolved for this site on the same task: '
      + 'the passive one with its fitness divided by 1 + (largest movement during a cue / 5)², which selects for keeping still, '
      + 'the active one without.',
    reproduces: 'The temporal relational categorization task, the information flow through sensors, interneurons and motors in '
      + 'the cue and probe stages (Figures 2 to 4), memory offloaded to position in an active agent (Figure 5), the cue trajectories and ray-crossing discontinuities in interneuron state '
      + 'space (Figure 6), the quasistatic equilibria of the frozen interneurons in the probe stage (Figure 7), and the two read together '
      + '(Figures 8 to 10).',
    differs: "The paper's own agent is not available, so its numbers (times, which neuron stores the cue) are not expected to "
      + 'match; its interneurons are renumbered so that roles line up where they can. The object size is read as a radius; the '
      + '40 evaluation pairs are replaced by all 42 ordered pairs of 20, 25, …, 50; information is sampled every 0.5 time units; '
      + 'position is binned over ±200 around the drop line (the paper does not give its range), so a drift of a fraction of a '
      + 'unit carries no information. The passive agent decides differently from the paper\'s: not by two basins and a race to '
      + 'their boundary but by a single stable point that swings, with the cue acting mostly through a slow creep of the body.',
  },
  {
    id: 'learning', name: 'Associative learning on a continuum', papers: ['izquierdo2008'], year: 2008,
    basis: "Built from the paper, which published no code; the paper's evolved circuits (Tables A1 and A2) are the presets.",
    reproduces: 'The temperature-preference task: learn which of two temperatures means food, with weights that never change. '
      + 'The 5-node circuit reproduces the learning map of Figure 10a; the 3-node one is right on over 98% of the discrete '
      + "task (the paper's, 99.99%).",
    differs: "Details the paper leaves open are listed on the page. Over long lifetimes the 5-node circuit is right on 88% of "
      + "tests here against the paper's 95.8%, so the reward signal probably differs in some detail.",
  },
  {
    id: 'pce', name: 'Perceptual crossing', papers: ['auvray2009', 'sangati2023'], year: 2009,
    basis: "A port of Sangati and Fukushima's PCE Simulation Toolkit, checked against the Python; it reproduces their "
      + 'published performances (0.8917, 0.8646 and 0.9461).',
    reproduces: 'The experiment of Auvray, Lenay and Stewart (2009) with evolved agents: two agents on a ring, each with one '
      + 'touch sensor, must tell each other from a fixed object and from a shadow that copies the other\'s movement.',
    differs: 'The 2009 experiment had human participants; the agents, body and fitness are those of Sangati and Fukushima.',
  },
  {
    id: 'chemotaxis', name: 'Klinotaxis in *C. elegans*', papers: ['izquierdoLockery2010', 'izquierdo2013'], year: 2010,
    basis: "A port of E. Izquierdo's *CE_orientation* code, checked against the C++.",
    reproduces: "A model worm steers up a salt gradient with one sensory neuron pair: ON and OFF cells report rises and falls "
      + 'of concentration, interneurons bias the head\'s sweeps, and the worm curves up the gradient. Evolution, every run of '
      + 'the evaluation, and the evolved presets.',
    differs: "Follows the code rather than the papers' text.",
  },
];

export const labById = (id: string) => labs.find((l) => l.id === id);

/** The explorables whose lab is this one. */
export const explorablesOf = (lab: string) => explorables.filter((e) => e.lab === lab);
