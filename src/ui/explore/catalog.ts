// The explorable explanations, each listing what it builds on, and the home page's chapters, which follow the order of
// Beer's (2023) essay "On the proper treatment of dynamics in cognitive science" (docs/framing-review.md, F1). Inside a
// chapter, an explorable sits under the first entry of its `requires` when that is in the same chapter; any others are
// listed on its card. Siblings appear in the order of this list, which is the suggested reading order. Lab pages hold
// the full tools for each system.

export interface ExplorableEntry {
  id: string;
  title: string;
  /** Name on the map's node (a word or two). */
  short: string;
  /** Shown under the title on the page and the card: the idea in plain words. *Asterisks* mark italics. */
  subtitle: string;
  /** The work it follows, shown above the title. *Asterisks* mark italics. */
  source: string;
  question: string;
  /** The lab that reproduces the work this explorable follows (only then: a lab is named for its papers). */
  lab?: string;
  /** Explorables this one builds on: the first is its parent in the map. Empty for the start of the map. */
  requires: string[];
  /** Built but not yet reviewed by the site's author: labelled as a draft on its page, its map node and its card. */
  draft?: true;
}

/** A chapter of the home page: one step of Beer's (2023) argument, with the explorables that illustrate it. */
export interface Chapter {
  id: string;
  title: string;
  /** The chapter's claim, in one sentence. */
  claim: string;
  /** Where the essay makes it. */
  essay: string;
  /** Another work the chapter follows, beside the essay. */
  with?: string;
  /** Its explorables, each in exactly one chapter; what they build on is in the same chapter or an earlier one. */
  members: string[];
  /** Explorables proposed for it, not yet built (docs/framing-review.md). */
  planned: string[];
}

/** The home page as chapters in the order of Beer's (2023) essay, with one added on adaptivity after Di Paolo (2005)
 * (docs/framing-review.md, F1); what an explorable builds on is in its own chapter or an earlier one. A chapter with
 * nothing built yet shows only what is planned for it. */
export const chapters: Chapter[] = [
  {
    id: 'origins', title: 'Where the ideas come from', essay: '§1', members: ['ashby1', 'ashby2', 'ashby3'], planned: [],
    claim: 'Ashby treated a brain and its world as one dynamical system, and adaptation as staying within limits.',
  },
  {
    id: 'dynamics', title: 'Dynamics as a language', essay: '§2', members: ['ctrnn', 'ctrnn-maps', 'computer', 'laws'], planned: [],
    claim: 'A kind of model, a mathematics and a way of explaining, not a claim about what minds are.',
  },
  {
    id: 'life', title: 'Life and what behavior is for', essay: '§4.1–2', members: ['factory', 'glider', 'viability', 'metabolism'],
    planned: [],
    claim: 'An organism has to keep itself going, and behavior is how it does.',
  },
  {
    id: 'bbe', title: 'Brain, body and world', essay: '§4.3–4', members: ['walker', 'evolution', 'body', 'neuromod', 'chemotaxis', 'braking'], planned: [],
    claim: 'Behavior belongs to the coupled system, not to the brain.',
  },
  {
    // Not a section of its own in the essay: Di Paolo's (2005) adaptivity, split from what life is (chapter 3) and placed
    // once agents have bodies, since two of its pages are robots
    id: 'adapt', title: 'Adaptivity', essay: '§4.1–2', with: 'Di Paolo (2005)', members: ['homeostatic', 'extended', 'ultrastable', 'rhythm'],
    planned: [],
    claim: 'An agent adapts when losing its inner balance sets off changes that go on until it is regained.',
  },
  {
    id: 'state', title: 'Internal state', essay: '§4.5, 4.8', members: ['visual', 'guided', 'relcat', 'minimal', 'reactive', 'pointing', 'selfnonself'],
    planned: [],
    claim: 'What lies between sensing and acting lets an agent use the regularities of its world.',
  },
  {
    id: 'time', title: 'Many timescales', essay: '§4.6', members: ['sequence', 'anotb', 'learning', 'rlctrnn', 'onecircuit'],
    planned: ['Action switching'],
    claim: 'An agent needs dynamics as slow and as fast as its world’s; switching and learning live there.',
  },
  {
    id: 'others', title: 'Other agents', essay: '§4.7', members: ['pce', 'timescale', 'referential'], planned: [],
    claim: 'Each agent is part of the others’ world.',
  },
  {
    id: 'explain', title: 'Explaining what evolved', essay: '§5', members: ['infodyn', 'reuse', 'pid', 'limits'], planned: [],
    claim: 'Take the models apart with dynamics and, where it helps, information.',
  },
];

export const explorables: ExplorableEntry[] = [
  {
    id: 'ashby1', title: 'How can a machine adapt?', short: 'Adapting machines', requires: [], draft: true,
    subtitle: 'Nothing inside it knows what better means: Ashby’s problem, and the language he built for it',
    source: 'W. Ross Ashby, *Design for a Brain* (1960), chapters 1–3 · part 1 of 3',
    question: 'How could a machine get better at something when no part of it can be told what better means? The first three chapters of W. Ross Ashby’s book: the problem, and his language of states, lines of behavior and fields.',
  },
  {
    id: 'ashby2', title: 'Adaptation as stability', short: 'Adaptation', requires: ['ashby1'], draft: true,
    subtitle: 'Ashby’s claim that adapted behavior is the behavior of a stable system, feedback included',
    source: 'W. Ross Ashby, *Design for a Brain* (1960), chapters 4–5 · part 2 of 3',
    question: 'Ashby’s chapters 4 and 5: stability as a property of a whole field, feedback, and the claim that adapted behavior is the behavior of a stable system that keeps its essential variables within limits.',
  },
  {
    id: 'ashby3', title: 'Ultrastability and the Homeostat', short: 'The Homeostat', requires: ['ashby2'], draft: true,
    subtitle: 'Step-functions that change a system’s parameters until its essential variables are held again',
    source: 'W. Ross Ashby, *Design for a Brain* (1960), chapters 6–9 · part 3 of 3',
    question: 'Ashby’s chapters 6 to 9: parameters, step-functions and the ultrastable system, with a working Homeostat that searches for a stable field after you reverse its wiring.',
  },
  {
    id: 'ctrnn', title: 'Continuous-time recurrent neural networks', short: 'CTRNNs', lab: 'oscillator', requires: ['ashby3'], draft: true,
    subtitle: 'The model neuron behind most agents here: leak, sigmoid output, self-connection, oscillation',
    source: 'Beer (1995) · part 1 of 2',
    question: 'What kind of network can turn a steady push into a rhythm? Build a continuous-time recurrent neural network one neuron at a time: leak, output, memory, rhythm.',
  },
  {
    id: 'ctrnn-maps', title: 'Two-neuron parameter space', short: 'Two-neuron map', lab: 'oscillator', requires: ['ctrnn'], draft: true,
    subtitle: 'Beer’s maps of two-neuron circuits, slice by slice and region by region',
    source: 'Beer (1995, 2006) · part 2 of 2',
    question: 'CTRNN part 2. Step back from single circuits to all of them: how do equilibria and rhythms appear and vanish as parameters change, and what do Beer’s maps of two-neuron circuits look like?',
  },
  {
    id: 'computer', title: 'A computer as a dynamical system', short: 'Computation', requires: ['ashby1'], draft: true,
    subtitle: 'An algorithm is a dynamical system with an input, a stopping rule and an output read off it, so “computer or dynamical system?” is a choice of language',
    source: 'Beer (2023)',
    question: 'Is the brain a computer or a dynamical system? Watch Euclid’s algorithm flow to its fixed points, Newton’s method carve the plane into fractal basins, and a chaotic map write out its own initial condition.',
  },
  {
    id: 'laws', title: 'Phenomenal and mechanistic laws', short: 'Two kinds of law', requires: ['ctrnn'], draft: true,
    subtitle: 'A law for an observed pattern covers that pattern; a law for the parts that produce it reaches further',
    source: 'Beer (2023); Haken, Kelso & Bunz (1985)',
    question: 'Why do two wagging fingers switch from anti-phase to in-phase as they speed up? Compare a law for the phase alone with the coupled oscillators beneath it, and find where the simple law runs out.',
  },
  {
    id: 'factory', title: 'A factory that makes itself', short: 'Self-production', requires: ['ashby2'], draft: true,
    subtitle: 'The first model of autopoiesis: a catalyst turns substrate into links that bond into a membrane round it, and keep repairing it',
    source: 'Varela, Maturana and Uribe (1974); Beer (2024)',
    question: 'In 1974 Varela, Maturana and Uribe simulated the simplest system they could think of that makes itself: a catalyst that turns substrate into links, which bond into a membrane around it. Does such a cell form, repair itself and last? And what had to be added to the published rules to make it work?',
  },
  {
    id: 'glider', title: 'Autopoiesis in the Game of Life', short: 'Autopoiesis', requires: ['ashby2'], draft: true,
    subtitle: 'Is a glider alive? A pattern that keeps remaking itself, the boundary it makes, and everything it can survive',
    source: 'Beer (2004, 2014, 2015)',
    question: 'A glider in Conway’s Game of Life is never made of the same cells twice, yet it persists. What keeps it the same thing, what can its surroundings do to it without destroying it, and is it alive? Beer’s answers, checked cell by cell over all 16,777,216 possible surroundings.',
  },
  {
    id: 'viability', title: 'Precarious and viable', short: 'Viability', requires: ['glider', 'ashby2'], draft: true,
    subtitle: 'What it means for a living thing to be at risk: three kinds of fragility, and the line between living on and dying, set from outside or derived from within',
    source: 'Beer and Di Paolo (2023); McShaffrey and Beer (2023); Beer, McShaffrey and Gaul (2024)',
    question: 'A stone can sit for a million years; a cell has to keep making itself or it is gone. What exactly makes a living thing fragile, and where is the line between living on and dying? Imposed from outside, as in a model protocell, or derived from within, as for a glider?',
  },
  {
    id: 'metabolism', title: 'Behavior from metabolism', short: 'Metabolic steering', requires: ['viability'], draft: true,
    subtitle: 'Cells that cannot sense food gather around it, because how often they turn depends on how well they are doing',
    source: 'Egbert, Barandiaran and Di Paolo (2010)',
    question: 'A cell with no sensor swims in straight lines and turns at random. If the only thing that affects its turning is its own metabolism, can it find food, avoid poison, and act on what has happened to it?',
  },
  {
    id: 'walker', title: 'Evolved locomotion', short: 'Locomotion', lab: 'walker', requires: ['ctrnn'], draft: true,
    subtitle: 'Circuits that drive a leg, with and without sensory feedback',
    source: 'Beer and Gallagher (1992); Chiel, Beer and Gallagher (1999)',
    question: 'A leg, a foot that can grip, and a few neurons. How does an evolved circuit turn rhythm into forward motion, with and without sensory feedback?',
  },
  {
    id: 'evolution', title: 'Evolved, not designed', short: 'Evolution', lab: 'walker', requires: ['walker', 'ctrnn-maps'], draft: true,
    subtitle: 'Trial, error and selection find walkers that nobody planned, and the walkers they find are not all alike',
    source: 'Beer (2008); Seys and Beer (2004); Chiel, Beer and Gallagher (1999)',
    question: 'Nobody designed the circuits on these pages. How can blind trial and error find one that walks? See every small walker as a landscape, send a population up it, and find out why the average of ten good walkers can’t walk.',
  },
  {
    id: 'body', title: 'What the body contributes', short: 'The body’s part', requires: ['walker'], draft: true,
    subtitle: 'The body filters, matches, constrains and feeds back to the nervous system, so behavior belongs to all of them together',
    source: 'Chiel & Beer (1997)',
    question: 'Is the nervous system the body’s conductor, or one player in a jazz group? Four lines of evidence, each with a small model: a muscle as a filter, walkers matched to their legs, a springy joint, and a rhythm that lives in the loop.',
  },
  {
    id: 'neuromod', title: 'Walking under neuromodulation', short: 'Modulated walking', requires: ['walker'], draft: true,
    subtitle: 'A pattern generator whose connections are turned up and down all day: what keeps it stepping?',
    source: 'Yoder and Izquierdo (2018)',
    question: 'Neuromodulators turn every connection in a circuit up or down, all day long. Why do some walkers break under modulation, and how do others, especially those that feel their own leg, keep walking?',
  },
  {
    id: 'chemotaxis', title: 'Klinotaxis', short: 'Klinotaxis', lab: 'chemotaxis', requires: ['ctrnn'], draft: true,
    subtitle: 'How a model *C. elegans* steers up a chemical gradient with a single sensor',
    source: 'Izquierdo and Lockery (2010); Izquierdo and Beer (2013)',
    question: 'A worm with one chemical sensor steers up a gradient by weaving. How does a circuit of ten neurons turn a single number into a heading?',
  },
  {
    id: 'braking', title: 'Braking by time to contact', short: 'Time to contact', requires: ['ashby1'], draft: true,
    subtitle: 'The growing image of an obstacle tells a driver the time left and whether the braking is enough, with no distance or speed needed',
    source: 'Lee (1976); Kadihasanoglu, Beer & Bingham (2015)',
    question: 'How can a driver know when and how hard to brake without knowing distance or speed? Read τ off the growing image, find the critical value of τ̇, and close the loop with a driver that sees only the image.',
  },
  {
    id: 'visual', title: 'Active categorical perception', short: 'Categorization', lab: 'visual', requires: ['ctrnn'], draft: true,
    subtitle: 'An evolved agent with seven eye rays sorts falling circles from lines by moving',
    source: 'Beer (1996, 2003)',
    question: 'An agent with seven eye rays must catch circles and avoid lines. Watch a decision form while it scans the falling object.',
  },
  {
    id: 'guided', title: 'Perceiving affordances', short: 'Affordances', lab: 'guided', requires: ['visual'], draft: true,
    subtitle: 'Is it bigger than me? Will I fit through the gap? Perception scaled to the agent’s own body',
    source: 'Gibson (1979); Slocum, Downey and Beer (2000)',
    question: 'Is the object bigger than me? Will I fit through the gap? Perceiving what the world affords through active movement.',
  },
  {
    id: 'relcat', title: 'Relational categorization', short: 'Relations', lab: 'relcat', requires: ['visual'], draft: true,
    subtitle: 'Catch the second object only if it is smaller than the first',
    source: 'Williams, Beer and Gasser (2008)',
    question: 'Catch the second object only if it is smaller than the first. Where does a circuit keep the first size while it waits?',
  },
  {
    id: 'infodyn', title: 'Two lenses on one agent', short: 'Two lenses', lab: 'infodyn', requires: ['visual', 'relcat'], draft: true,
    subtitle: 'Information theory and dynamical systems theory explain the same relational decision, each in its own terms',
    source: 'Beer and Williams (2015)',
    question: 'Where is the first circle kept, and how does the decision get made? Answer twice: by following information about the sizes through the agent, and by following its state through a changing dynamical landscape.',
  },
  {
    id: 'reuse', title: 'One network, three jobs', short: 'Neural reuse', requires: ['infodyn'], draft: true,
    subtitle: 'Silencing the units of a network that does three tasks shows which ones the tasks share, and that the answer depends on how a unit is silenced',
    source: 'Benson, Candadai and Izquierdo (2020)',
    question: 'One small network swings up a pendulum, balances a pole and walks on one leg. If one network does three jobs, does each of its neurons have a job of its own?',
  },
  {
    id: 'pid', title: 'Partial information', short: 'Partial information', requires: ['infodyn'], draft: true,
    subtitle: 'When two sources tell about one thing, how much of it both tell, how much each tells alone, and how much appears only when you know both',
    source: 'Williams and Beer (2010); Beer and Williams (2015)',
    question: 'Two neurons, or a sensor and the body’s position, carry information about a stimulus. Is it the same information twice, different information, or something neither carries alone?',
  },
  {
    id: 'limits', title: 'What the method can’t do yet', short: 'Open questions', requires: ['infodyn', 'ctrnn-maps'], draft: true,
    subtitle: 'The three standing criticisms of evolving and analyzing model agents, what the critics argued, and how Beer answered',
    source: 'Beer (2023, 2006, 1996); Clark & Toribio (1994); Edelman (2003); Webb (2009)',
    question: 'Does the method scale, can bigger circuits be understood, and does it make contact with experiment? See why random circuits fill up with saturated neurons as they grow, and what the replies have been.',
  },
  {
    id: 'minimal', title: 'Minimally cognitive behavior', short: 'Out of sight', lab: 'orientation', requires: ['visual'], draft: true,
    subtitle: 'Orienting, catching blind, and catching two objects at once with a small evolved circuit',
    source: 'Beer (1996); Slocum, Downey and Beer (2000)',
    question: 'Orientation when the object leaves view, catching while blind, and catching two objects at once: how little does it take to act on what you can no longer see?',
  },
  {
    id: 'reactive', title: 'Reactive and dynamical agents', short: 'React or remember', lab: 'orientation', requires: ['minimal', 'ctrnn-maps'], draft: true,
    subtitle: 'A reactive agent is a function of what it senses now; a dynamical agent keeps its recent past, and how long it keeps it is a bet on its world',
    source: 'Beer (1996, 2023)',
    question: 'Close an agent’s eyes mid-chase: why does the reactive one stop, where does the dynamical one keep the memory that carries it on, and when does remembering hurt?',
  },
  {
    id: 'pointing', title: 'Seeing between the rays', short: 'Pointing', requires: ['minimal'], draft: true,
    subtitle: 'Five rays 7.5° apart and an arm that points to a fraction of a degree: graded sensors let a small circuit read positions between its rays',
    source: 'Beer (1996)',
    question: 'How can an agent with five rays point more finely than the gaps between them, and what does that precision assume about the world?',
  },
  {
    id: 'selfnonself', title: 'Telling your hand from the world', short: 'Self and nonself', requires: ['pointing'], draft: true,
    subtitle: 'An agent catches falling circles with a hand its own eyes can see, and has to discount the hand it feels from what it sees',
    source: 'Slocum, Downey and Beer (2000)',
    question: 'An agent’s own hand shows up in its eyes just like the object it is trying to catch. How does it tell what it controls from what it doesn’t?',
  },
  {
    id: 'sequence', title: 'Sequences without a clock', short: 'Sequences', requires: ['ctrnn'], draft: true,
    subtitle: 'A circuit answers 1, 0, 1, 0 to identical triggers, and learns from reward which answer is wanted, with nothing that counts and no weight that changes',
    source: 'Yamauchi and Beer (1994)',
    question: 'Triggers come at irregular times and all look alike. How can a small circuit answer them in a fixed sequence, or learn from reward which answer is wanted, when nothing in it counts and no weight ever changes?',
  },
  {
    id: 'onecircuit', title: 'Several behaviors, one circuit', short: 'Several behaviors', requires: ['visual', 'walker'], draft: true,
    subtitle: 'One fixed circuit catches falling circles with wheels, with a leg, or with both, and nothing tells it which body it has',
    source: 'Williams and Beer (2013)',
    question: 'A circuit with fixed weights drives wheels and a leg. Lesion either and it still catches, moving in a different way each time. With no signal saying which body it has, where do the different behaviors come from?',
  },
  {
    id: 'anotb', title: 'Reaching where you reached before', short: 'A not B', requires: ['ctrnn'], draft: true,
    subtitle: 'Infants look for a toy where they found it last; a field over reaching directions shows how that comes from the history of reaching, not from a missing idea of objects',
    source: 'Smith, Thelen, Titzer & McLin (1999); Dineva & Schöner (2018)',
    question: "A toy hidden at A six times is hidden at B, in full view, and the infant reaches back to A. Does the infant not yet know that objects stay where they are put, or is the error made by the processes that take a hand to a place?",
  },
  {
    id: 'learning', title: 'Learning without synaptic plasticity', short: 'Associative learning', lab: 'learning', requires: ['ctrnn'], draft: true,
    subtitle: 'A circuit whose weights never change still learns which temperature means food',
    source: 'Izquierdo, Harvey and Beer (2008)',
    question: 'A circuit whose weights never change can still learn which temperature is rewarding. How can dynamics alone hold what was learned?',
  },
  {
    id: 'rlctrnn', title: 'Learning by fluctuation and reward', short: 'Wobble and reward', requires: ['ctrnn'], draft: true,
    subtitle: 'Weights that wobble, and a reward that decides which wobbles stay',
    source: 'Yoder, Anderson, Wang and Izquierdo (2022)',
    question: 'Instead of evolving a circuit, let its weights wobble and reward it when it does better. Can a CTRNN learn to oscillate during its own lifetime, and how does it know when to stop learning?',
  },
  {
    id: 'pce', title: 'Perceptual crossing', short: 'Perceptual crossing', lab: 'pce', requires: ['ctrnn'], draft: true,
    subtitle: 'Two agents with one touch sensor each tell a partner from a shadow that moves just like it',
    source: 'Auvray, Lenay and Stewart (2009); Sangati and Fukushima (2023)',
    question: 'Two agents on a line, each with a single touch sensor, must find each other among decoys that move exactly like them. Is recognizing another mind something either of them does?',
  },
  {
    id: 'timescale', title: 'Meeting at different speeds', short: 'Different speeds', requires: ['ctrnn', 'pce'], draft: true,
    subtitle: 'Two agents keep together by a shared rhythm, and lose each other when one lives much faster or slower',
    source: 'Severino, Winkler and Barwich (2025); Severino, Winkler, Beer and Barwich (2026)',
    question: 'Two agents that find each other by touch are copies of one circuit. Can they still recognize each other if one of them lives ten times faster?',
  },
  {
    id: 'referential', title: 'Referential communication', short: 'Telling where', requires: ['pce'], draft: true,
    subtitle: 'Two agents that can only sense each other up close evolve a way for one to send the other somewhere it has never been',
    source: 'Williams, Beer and Gasser (2008)',
    question: 'A sender knows where a target is; a receiver does not, and the two sense each other only when they are close. Can the sender tell the receiver where to go without taking it there, and what would count as telling?',
  },
  {
    id: 'homeostatic', title: 'Homeostatic plasticity', short: 'Neural homeostasis', requires: ['ctrnn', 'ashby3'], draft: true,
    subtitle: 'Robots evolved to keep their neurons in bounds, tested by swapping their light sensors',
    source: 'Di Paolo (2000, 2003)',
    question: 'Di Paolo (2000) evolved robots to seek light while keeping their own neurons in bounds, then swapped their eyes. Can a plastic network that was never trained for it recover? And what changes when the robot runs on light (Di Paolo 2003)?',
  },
  {
    id: 'extended', title: 'Extended homeostatic adaptation', short: 'Extended adaptation', requires: ['homeostatic'], draft: true,
    subtitle: 'Tying a robot’s inner stability to how it behaves, not just to what its neurons do',
    source: 'Iizuka and Di Paolo (2008)',
    question: 'Iizuka and Di Paolo (2008) made the link between inner stability and behavior less of an accident: neurons that fall quiet without light, connection strengths that go round a circle, and selection for restlessness in the dark.',
  },
  {
    id: 'ultrastable', title: 'Ultrastability in dynamical networks', short: 'Ultrastable CTRNNs', requires: ['ctrnn-maps', 'ashby3'], draft: true,
    subtitle: 'How small a CTRNN can be and still re-adapt like the Homeostat, with no random switches',
    source: 'Izquierdo, Aguilera and Beer (2013)',
    question: 'Izquierdo, Aguilera and Beer (2013) asked how small a dynamical network can be and still re-adapt like the Homeostat, with no random switches inside it.',
  },
  {
    id: 'rhythm', title: 'Rhythms that homeostasis makes and mends', short: 'Self-tuned rhythms', requires: ['ctrnn', 'ctrnn-maps', 'homeostatic'], draft: true,
    subtitle: 'Neurons that only keep themselves in range can make a rhythm that stops without them, and can restore an order that none of them senses',
    source: 'Stolting, Beer and Izquierdo (2023); Stolting and Beer (2026)',
    question: 'A neuron that has been too quiet makes itself more excitable. Is that just upkeep, or can it be what keeps a rhythm going? And how can neurons that each sense only their own average activity put a broken rhythm back in order?',
  },
];

export const explorableById = new Map(explorables.map((e) => [e.id, e]));

/** The explorables that list this one first in `requires`, in catalog order. */
export const childrenOf = (id: string) => explorables.filter((e) => e.requires[0] === id);

/** The explorables that build on this one in any way, in catalog order. */
export const leadsTo = (id: string) => explorables.filter((e) => e.requires.includes(id));

/** Where the map starts: the one explorable that builds on nothing. */
export const mapStart = chapters[0].members[0];

/** The chapter an explorable sits in, by index. */
const chapterIndex = new Map(chapters.flatMap((c, i) => c.members.map((id) => [id, i] as const)));
export const chapterOf = (id: string) => chapterIndex.get(id) ?? -1;

/** A chapter's explorables that start an outline: those whose parent is in an earlier chapter. */
export const chapterRoots = (c: Chapter) => c.members.filter((id) => !c.members.includes(explorableById.get(id)!.requires[0]));

/** Inside a chapter, the explorables after one that are in the same chapter. */
export const childrenInChapter = (c: Chapter) => (id: string) => childrenOf(id).map((e) => e.id).filter((k) => c.members.includes(k));

/** What an explorable builds on in earlier chapters, marked on its node: all but the CTRNN page, which most later chapters
 * build on throughout. */
export const earlierPrereqs = (id: string) =>
  explorableById.get(id)!.requires.filter((r) => r !== 'ctrnn' && chapterOf(r) < chapterOf(id));
