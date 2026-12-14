// The explorable explanations as trees: each entry lists what it builds on. The first entry of `requires` is its
// parent in the tree on the home page; any others are listed on its card. Siblings appear in the order of this list,
// which is the suggested reading order. Lab pages hold the full tools for each system.

export interface ExplorableEntry {
  id: string;
  title: string;
  /** Name on the tree's node (a word or two). */
  short: string;
  question: string;
  /** Lab page with the full tools for this system. */
  lab?: string;
  /** Explorables this one builds on: the first is its parent in the tree. Empty for the start of a tree. */
  requires: string[];
}

/** The trees on the home page, by their first explorable. */
export const trees: { root: string; title: string; blurb: string }[] = [
  {
    root: 'ctrnn', title: 'Circuits, bodies and behaviour',
    blurb: "Randall Beer's continuous-time recurrent neural networks, and agents evolved to use them: walking, smelling, seeing, learning, and finding each other.",
  },
  {
    root: 'ashby1', title: 'Adaptation and homeostasis',
    blurb: "W. Ross Ashby's Design for a Brain, and the robots and networks that took up his idea of ultrastability.",
  },
];

export const explorables: ExplorableEntry[] = [
  {
    id: 'ctrnn', title: 'What can a few neurons do?', short: 'Neurons', lab: 'oscillator', requires: [],
    question: 'How can a circuit with no clock keep a beat? Build a continuous-time recurrent neural network one neuron at a time: leak, output, memory, rhythm.',
  },
  {
    id: 'ctrnn-maps', title: 'The map of all two-neuron circuits', short: 'Circuit maps', lab: 'oscillator', requires: ['ctrnn'],
    question: "CTRNN part 2. Step back from single circuits to all of them: how do equilibria and rhythms appear and vanish as parameters change, and what does Beer's map of every two-neuron circuit look like?",
  },
  {
    id: 'walker', title: 'Learning to walk', short: 'Walking', lab: 'walker', requires: ['ctrnn'],
    question: 'A leg, a foot that can grip, and a few neurons. How does an evolved circuit turn rhythm into forward motion, with and without sensory feedback?',
  },
  {
    id: 'neuromod', title: 'Walking through a changing brain', short: 'Modulation', lab: 'walker', requires: ['walker'],
    question: 'Neuromodulators turn every connection in a circuit up or down, all day long. Why do some walkers break under modulation, and how do others, especially those that feel their own leg, keep walking?',
  },
  {
    id: 'chemotaxis', title: 'Following a scent', short: 'Scent', lab: 'chemotaxis', requires: ['ctrnn'],
    question: 'A worm with one chemical sensor steers up a gradient by weaving. How do two neurons turn a single number into a heading?',
  },
  {
    id: 'visual', title: 'Catch or avoid', short: 'Catch or avoid', lab: 'visual', requires: ['ctrnn'],
    question: 'An agent with seven eye rays must catch circles and avoid lines. Watch a decision form while it scans the falling object.',
  },
  {
    id: 'guided', title: 'Size and affordances', short: 'Size', lab: 'guided', requires: ['visual'],
    question: 'Is the object bigger than me? Will I fit through the gap? Perceiving what the world affords through active movement.',
  },
  {
    id: 'relcat', title: 'Comparing two things', short: 'Comparing', lab: 'relcat', requires: ['visual'],
    question: 'Catch the second object only if it is smaller than the first. Where does a circuit keep the first size while it waits?',
  },
  {
    id: 'minimal', title: 'When the object is gone', short: 'Out of sight', lab: 'orientation', requires: ['visual'],
    question: 'Orientation when the object leaves view, catching while blind, and catching two objects at once: how little does it take to act on what you can no longer see?',
  },
  {
    id: 'learning', title: 'Learning without changing weights', short: 'Learning', lab: 'learning', requires: ['ctrnn'],
    question: 'A circuit whose weights never change can still learn which temperature is rewarding. How can dynamics alone hold what was learned?',
  },
  {
    id: 'rlctrnn', title: 'Learning a rhythm by trial and error', short: 'Trial and error', lab: 'oscillator', requires: ['ctrnn'],
    question: 'Instead of evolving a circuit, let its weights wobble and reward it when it does better. Can a CTRNN learn to oscillate during its own lifetime, and how does it know when to stop learning?',
  },
  {
    id: 'pce', title: 'Finding each other', short: 'Each other', lab: 'pce', requires: ['ctrnn'],
    question: 'Two agents on a line, each with a single touch sensor, must find each other among decoys that move exactly like them. Is recognizing another mind something either of them does?',
  },
  {
    id: 'ashby1', title: 'Design for a Brain 1: behaviour as a line', short: 'Lines of behaviour', requires: [],
    question: "How could a machine get better at something when no part of it can be told what better means? The first three chapters of W. Ross Ashby's book: the problem, and his language of states, lines of behaviour and fields.",
  },
  {
    id: 'ashby2', title: 'Design for a Brain 2: stability and adaptation', short: 'Stability', requires: ['ashby1'],
    question: "Ashby's chapters 4 and 5: stability as a property of a whole field, feedback, and the claim that adapted behaviour is the behaviour of a stable system that keeps its essential variables within limits.",
  },
  {
    id: 'ashby3', title: 'Design for a Brain 3: the Homeostat', short: 'The Homeostat', requires: ['ashby2'],
    question: "Ashby's chapters 6 to 9: parameters, step-functions and the ultrastable system, with a working Homeostat that searches for a stable field after you reverse its wiring.",
  },
  {
    id: 'homeostatic', title: 'Adapting to an upside-down world', short: 'Upside-down', requires: ['ashby3', 'ctrnn'],
    question: 'Di Paolo (2000) evolved robots to seek light while keeping their own neurons in bounds, then swapped their eyes. Can a plastic network that was never trained for it recover? And what changes when the robot runs on light (Di Paolo 2003)?',
  },
  {
    id: 'extended', title: 'Homeostasis that has to be earned', short: 'Earned', requires: ['homeostatic'],
    question: 'Iizuka and Di Paolo (2008) made the link between inner stability and behaviour less of an accident: neurons that fall quiet without light, connection strengths that go round a circle, and selection for restlessness in the dark.',
  },
  {
    id: 'ultrastable', title: 'Ultrastability in a few neurons', short: 'Few neurons', requires: ['ashby3', 'ctrnn-maps'],
    question: 'Izquierdo, Aguilera and Beer (2013) asked how small a dynamical network can be and still re-adapt like the Homeostat, with no random switches inside it.',
  },
];

export const explorableById = new Map(explorables.map((e) => [e.id, e]));

/** The explorables that list this one first in `requires`, in catalog order. */
export const childrenOf = (id: string) => explorables.filter((e) => e.requires[0] === id);

/** The explorables that build on this one in any way, in catalog order. */
export const leadsTo = (id: string) => explorables.filter((e) => e.requires.includes(id));
