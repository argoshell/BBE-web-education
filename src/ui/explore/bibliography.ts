// Every work the explorables and the About page cite, with a link to it. *Asterisks* mark italics.
// Links are DOIs where the work has one; otherwise the publisher's, the proceedings' or a library's copy.

import { BOOK } from './ashby/book';

export interface Work {
  /** As cited: "R. D. Beer", "E. J. Izquierdo and S. R. Lockery". */
  authors: string;
  year: string;
  title: string;
  /** Where it appeared: journal, volume and pages, or book and publisher. */
  venue: string;
  /** The work itself: its DOI, or a publisher's, proceedings' or library's copy. */
  url: string;
  /** Said after the title when the link is not to the work as published, e.g. a later revision. */
  linkNote?: string;
  /** Other links that go with it, such as the authors' code. */
  also?: { label: string; url: string }[];
}

const doi = (d: string) => `https://doi.org/${d}`;

const LIST = {
  ashwin2017: {
    authors: 'P. Ashwin, C. Perryman and S. Wieczorek', year: '2017', title: 'Parameter shifts for nonautonomous systems in low dimension: bifurcation- and rate-induced tipping',
    venue: '*Nonlinearity* 30(6): 2185–2210', url: doi('10.1088/1361-6544/aa675b'),
  },
  ceni2020: {
    authors: 'A. Ceni, P. Ashwin, L. Livi and C. Postlethwaite', year: '2020', title: 'The echo index and multistability in input-driven recurrent neural networks',
    venue: '*Physica D: Nonlinear Phenomena* 412: 132609', url: doi('10.1016/j.physd.2020.132609'),
  },
  galgali2023: {
    authors: 'A. R. Galgali, M. Sahani and V. Mante', year: '2023', title: 'Residual dynamics resolves recurrent contributions to neural computation',
    venue: '*Nature Neuroscience* 26(2): 326–338', url: doi('10.1038/s41593-022-01230-2'),
  },
  koch2024: {
    authors: 'D. Koch, A. Nandan, G. Ramesan, I. Tyukin, A. Gorban and A. Koseska', year: '2024', title: 'Ghost channels and ghost cycles guiding long transients in dynamical systems',
    venue: '*Physical Review Letters* 133(4): 047202', url: doi('10.1103/PhysRevLett.133.047202'),
  },
  ashby1960: {
    authors: 'W. Ross Ashby', year: '1960', title: '*Design for a Brain: The Origin of Adaptive Behaviour*',
    venue: '2nd edition, Chapman & Hall', url: BOOK.scan, linkNote: 'the MBLWHOI Library’s scan at the Internet Archive',
  },
  anderson2010: {
    authors: 'M. L. Anderson', year: '2010', title: 'Neural reuse: a fundamental organizational principle of the brain',
    venue: '*Behavioral and Brain Sciences* 33(4): 245–266', url: doi('10.1017/S0140525X10000853'),
  },
  auvray2009: {
    authors: 'M. Auvray, C. Lenay and J. Stewart', year: '2009', title: 'Perceptual interactions in a minimalist virtual environment',
    venue: '*New Ideas in Psychology* 27(1): 32–47', url: doi('10.1016/j.newideapsych.2007.12.002'),
  },
  auvray2012: {
    authors: 'M. Auvray and M. Rohde', year: '2012', title: 'Perceptual crossing: the simplest online paradigm',
    venue: '*Frontiers in Human Neuroscience* 6: 181', url: doi('10.3389/fnhum.2012.00181'),
  },
  bargmann2012: {
    authors: 'C. I. Bargmann', year: '2012', title: 'Beyond the connectome: how neuromodulators shape neural circuits',
    venue: '*BioEssays* 34(6): 458–465', url: doi('10.1002/bies.201100185'),
  },
  beer1992: {
    authors: 'R. D. Beer and J. C. Gallagher', year: '1992', title: 'Evolving dynamical neural networks for adaptive behavior',
    venue: '*Adaptive Behavior* 1(1): 91–122', url: doi('10.1177/105971239200100105'),
  },
  beer1995: {
    authors: 'R. D. Beer', year: '1995', title: 'On the dynamics of small continuous-time recurrent neural networks',
    venue: '*Adaptive Behavior* 3(4): 469–509', url: doi('10.1177/105971239500300405'),
  },
  beer1995ai: {
    authors: 'R. D. Beer', year: '1995', title: 'A dynamical systems perspective on agent-environment interaction',
    venue: '*Artificial Intelligence* 72: 173–215', url: doi('10.1016/0004-3702(94)00005-L'),
  },
  beer1996: {
    authors: 'R. D. Beer', year: '1996', title: 'Toward the evolution of dynamical neural networks for minimally cognitive behavior',
    venue: '*From Animals to Animats 4*, pp. 421–429, MIT Press', url: doi('10.7551/mitpress/3118.003.0051'),
  },
  beer1999: {
    authors: 'R. D. Beer, H. J. Chiel and J. C. Gallagher', year: '1999',
    title: 'Evolution and analysis of model CPGs for walking II: general principles and individual variability',
    venue: '*Journal of Computational Neuroscience* 7: 119–147', url: doi('10.1023/A:1008920021246'),
  },
  beer2000: {
    authors: 'R. D. Beer', year: '2000', title: 'Dynamical approaches to cognitive science',
    venue: '*Trends in Cognitive Sciences* 4(3): 91–99', url: doi('10.1016/S1364-6613(99)01440-0'),
  },
  beer2003: {
    authors: 'R. D. Beer', year: '2003', title: 'The dynamics of active categorical perception in an evolved model agent',
    venue: '*Adaptive Behavior* 11(4): 209–243', url: doi('10.1177/1059712303114001'),
  },
  beer2003b: {
    authors: 'R. D. Beer', year: '2003', title: 'Arches and stones in cognitive architecture',
    venue: '*Adaptive Behavior* 11(4): 299–305', url: doi('10.1177/1059712303114013'),
  },
  beer2004: {
    authors: 'R. D. Beer', year: '2004', title: 'Autopoiesis and cognition in the game of Life',
    venue: '*Artificial Life* 10(3): 309–326', url: doi('10.1162/1064546041255539'),
  },
  beer2023: {
    authors: 'R. D. Beer', year: '2023', title: 'On the proper treatment of dynamics in cognitive science',
    venue: '*Topics in Cognitive Science* 18 (2026): e12686, published online 2023', url: doi('10.1111/tops.12686'),
  },
  beer2024: {
    authors: 'R. D. Beer', year: '2024', title: 'A factory that makes itself: introduction to Varela, Maturana and Uribe (1974)',
    venue: 'In D. C. Krakauer (ed.), *Foundational Papers in Complexity Science*, vol. 3, pp. 1423–1444, SFI Press (with the paper reprinted)',
    url: 'https://www.sfipress.org/books/foundational-papers-in-complexity-science',
  },
  beer2006: {
    authors: 'R. D. Beer', year: '2006', title: 'Parameter space structure of continuous-time recurrent neural networks',
    venue: '*Neural Computation* 18(12): 3009–3051', url: doi('10.1162/neco.2006.18.12.3009'),
  },
  beer2008: {
    authors: 'R. D. Beer', year: '2008', title: 'The dynamics of brain–body–environment systems: a status report',
    venue: 'In P. Calvo and A. Gomila (eds), *Handbook of Cognitive Science: An Embodied Approach*, pp. 99–120, Elsevier', url: doi('10.1016/B978-0-08-046616-3.00006-2'),
  },
  beer2010: {
    authors: 'R. D. Beer', year: '2010', title: 'Fitness space structure of a neuromechanical system',
    venue: '*Adaptive Behavior* 18(2): 93–115', url: doi('10.1177/1059712310363163'),
  },
  beer2014: {
    authors: 'R. D. Beer', year: '2014', title: 'The cognitive domain of a glider in the game of Life',
    venue: '*Artificial Life* 20(2): 183–206', url: doi('10.1162/ARTL_a_00125'),
  },
  beer2014b: {
    authors: 'R. D. Beer', year: '2014', title: 'Dynamical systems and embedded cognition',
    venue: 'In K. Frankish and W. M. Ramsey (eds), *The Cambridge Handbook of Artificial Intelligence*, pp. 128–148, Cambridge University Press', url: doi('10.1017/CBO9781139046855.009'),
  },
  beer2015: {
    authors: 'R. D. Beer', year: '2015', title: 'Characterizing autopoiesis in the game of Life',
    venue: '*Artificial Life* 21(1): 1–19', url: doi('10.1162/ARTL_a_00143'),
  },
  beer2021: {
    authors: 'R. D. Beer', year: '2021', title: 'Some historical context for minimal cognition',
    venue: '*Adaptive Behavior* 29(1): 89–92', url: doi('10.1177/1059712320931595'),
  },
  beer2022: {
    authors: 'R. D. Beer', year: '2022', title: 'Codimension-2 parameter space structure of continuous-time recurrent neural networks',
    venue: '*Biological Cybernetics* 116: 501–515', url: doi('10.1007/s00422-022-00938-5'),
  },
  beerDiPaolo2023: {
    authors: 'R. D. Beer and E. A. Di Paolo', year: '2023', title: 'The theoretical foundations of enaction: precariousness',
    venue: '*BioSystems* 223: 104823', url: doi('10.1016/j.biosystems.2022.104823'),
  },
  beerMcShaffreyGaul2024: {
    authors: 'R. D. Beer, C. McShaffrey and T. M. Gaul', year: '2024',
    title: 'Deriving the intrinsic viability constraint of an emergent individual from first principles',
    venue: '*ALIFE 2024: Proceedings of the 2024 Artificial Life Conference*, pp. 192–200, MIT Press', url: doi('10.1162/isal_a_00834'),
  },
  beerWilliams2009: {
    authors: 'R. D. Beer and P. L. Williams', year: '2009', title: 'Animals and animats: why not both iguanas?',
    venue: '*Adaptive Behavior* 17(4): 296–302', url: doi('10.1177/1059712309340844'),
  },
  beerWilliams2015: {
    authors: 'R. D. Beer and P. L. Williams', year: '2015', title: 'Information processing and dynamics in minimally cognitive agents',
    venue: '*Cognitive Science* 39(1): 1–38', url: doi('10.1111/cogs.12142'),
  },
  bertschinger2014: {
    authors: 'N. Bertschinger, J. Rauh, E. Olbrich, J. Jost and N. Ay', year: '2014', title: 'Quantifying unique information',
    venue: '*Entropy* 16(4): 2161–2183', url: doi('10.3390/e16042161'),
    also: [{ label: 'arXiv', url: 'https://arxiv.org/abs/1311.2852' }],
  },
  campos2022: {
    authors: 'B. Campos, J. Canela and P. Vindel', year: '2022', title: 'Dynamics of Newton-like root finding methods',
    venue: '*Numerical Algorithms* 93: 1453–1480', url: doi('10.1007/s11075-022-01474-w'),
  },
  chiel1997: {
    authors: 'H. J. Chiel and R. D. Beer', year: '1997',
    title: 'The brain has a body: adaptive behavior emerges from interactions of nervous system, body and environment',
    venue: '*Trends in Neurosciences* 20(12): 553–557', url: doi('10.1016/S0166-2236(97)01149-1'),
  },
  chiel1999: {
    authors: 'H. J. Chiel, R. D. Beer and J. C. Gallagher', year: '1999', title: 'Evolution and analysis of model CPGs for walking I: dynamical modules',
    venue: '*Journal of Computational Neuroscience* 7: 99–118', url: doi('10.1023/A:1008923704408'),
  },
  clark1997: {
    authors: 'A. Clark', year: '1997', title: '*Being There: Putting Brain, Body, and World Together Again*',
    venue: 'MIT Press', url: doi('10.7551/mitpress/1552.001.0001'),
  },
  clarkToribio1994: {
    authors: 'A. Clark and J. Toribio', year: '1994', title: 'Doing without representing?',
    venue: '*Synthese* 101: 401–431', url: doi('10.1007/BF01063896'),
  },
  deJaegher2007: {
    authors: 'H. De Jaegher and E. A. Di Paolo', year: '2007', title: 'Participatory sense-making',
    venue: '*Phenomenology and the Cognitive Sciences* 6(4): 485–507', url: doi('10.1007/s11097-007-9076-9'),
  },
  diPaolo2000: {
    authors: 'E. A. Di Paolo', year: '2000',
    title: 'Homeostatic adaptation to inversion of the visual field and other sensorimotor disruptions',
    venue: '*From Animals to Animats 6*, pp. 440–449, MIT Press', url: doi('10.7551/mitpress/3120.003.0047'),
  },
  diPaolo2003: {
    authors: 'E. A. Di Paolo', year: '2003',
    title: 'Organismically-inspired robotics: homeostatic adaptation and teleology beyond the closed sensorimotor loop',
    venue: 'In K. Murase and T. Asakura (eds), *Dynamical Systems Approach to Embodiment and Sociality*, pp. 19–42, Advanced Knowledge International',
    url: doi('10.3406/intel.2010.1181'), linkNote: 'the link is to his revised version, “Robotics inspired in the organism”, *Intellectica* 53: 129–162, 2010',
  },
  diPaolo2005: {
    authors: 'E. A. Di Paolo', year: '2005', title: 'Autopoiesis, adaptivity, teleology, agency',
    venue: '*Phenomenology and the Cognitive Sciences* 4(4): 429–452', url: doi('10.1007/s11097-005-9002-y'),
  },
  diPaoloRohde2008: {
    authors: 'E. A. Di Paolo, M. Rohde and H. Iizuka', year: '2008',
    title: 'Sensitivity to social contingency or stability of interaction? Modelling the dynamics of perceptual crossing',
    venue: '*New Ideas in Psychology* 26(2): 278–294', url: doi('10.1016/j.newideapsych.2007.07.006'),
  },
  dineva2018: {
    authors: 'E. Dineva and G. Schöner', year: '2018', title: 'How infants’ reaches reveal principles of sensorimotor decision making',
    venue: '*Connection Science* 30(1): 53–80', url: doi('10.1080/09540091.2017.1405382'),
  },
  edelman2003: {
    authors: 'S. Edelman', year: '2003', title: 'But will it scale up? Not without representations',
    venue: '*Adaptive Behavior* 11(4): 273–275', url: doi('10.1177/1059712303114009'),
  },
  elman1990: {
    authors: 'J. L. Elman', year: '1990', title: 'Finding structure in time',
    venue: '*Cognitive Science* 14(2): 179–211', url: doi('10.1207/s15516709cog1402_1'),
  },
  funahashi1993: {
    authors: 'K. Funahashi and Y. Nakamura', year: '1993', title: 'Approximation of dynamical systems by continuous time recurrent neural networks',
    venue: '*Neural Networks* 6(6): 801–806', url: doi('10.1016/S0893-6080(05)80125-X'),
  },
  gallagher1999: {
    authors: 'J. C. Gallagher and R. D. Beer', year: '1999',
    title: 'Evolution and analysis of dynamical neural networks for agents integrating vision, locomotion, and short-term memory',
    venue: '*Proceedings of GECCO 1999*, pp. 1273–1280, Morgan Kaufmann', url: 'https://gpbib.pmacs.upenn.edu/gecco1999/AA-005.pdf',
  },
  gardner1970: {
    authors: 'M. Gardner', year: '1970', title: 'Mathematical games: The fantastic combinations of John Conway’s new solitaire game “life”',
    venue: '*Scientific American* 223(4): 120–123', url: doi('10.1038/scientificamerican1070-120'),
  },
  gibson1979: {
    authors: 'J. J. Gibson', year: '1979', title: '*The Ecological Approach to Visual Perception*',
    venue: 'Houghton Mifflin', url: doi('10.4324/9781315740218'), linkNote: 'the link is to the classic edition, Psychology Press, 2014',
  },
  goldenberg2004: {
    authors: 'E. Goldenberg, J. Garcowski and R. D. Beer', year: '2004', title: 'May we have your attention: analysis of a selective attention task',
    venue: '*From Animals to Animats 8*, pp. 49–56, MIT Press', url: doi('10.7551/mitpress/3122.003.0008'),
  },
  goldman2001: {
    authors: 'M. S. Goldman, J. Golowasch, E. Marder and L. F. Abbott', year: '2001', title: 'Global structure, robustness, and modulation of neuronal models',
    venue: '*Journal of Neuroscience* 21(14): 5229–5238', url: doi('10.1523/JNEUROSCI.21-14-05229.2001'),
  },
  haken1985: {
    authors: 'H. Haken, J. A. S. Kelso and H. Bunz', year: '1985', title: 'A theoretical model of phase transitions in human hand movements',
    venue: '*Biological Cybernetics* 51: 347–356', url: doi('10.1007/BF00336922'),
  },
  haoZheng2018: {
    authors: 'B. Hao and W. Zheng', year: '2018', title: 'Applied Symbolic Dynamics and Chaos (2nd edition)',
    venue: 'World Scientific', url: doi('10.1142/10887'),
  },
  harder2013: {
    authors: 'M. Harder, C. Salge and D. Polani', year: '2013', title: 'Bivariate measure of redundant information',
    venue: '*Physical Review E* 87: 012130', url: doi('10.1103/PhysRevE.87.012130'),
    also: [{ label: 'arXiv', url: 'https://arxiv.org/abs/1207.2080' }],
  },
  iizuka2008: {
    authors: 'H. Iizuka and E. A. Di Paolo', year: '2008',
    title: 'Extended homeostatic adaptation: improving the link between internal and behavioural stability',
    venue: '*From Animals to Animats 10*, pp. 1–11, Springer', url: doi('10.1007/978-3-540-69134-1_1'),
  },
  izquierdo2008: {
    authors: 'E. Izquierdo, I. Harvey and R. D. Beer', year: '2008', title: 'Associative learning on a continuum in evolved dynamical neural networks',
    venue: '*Adaptive Behavior* 16(6): 361–384', url: doi('10.1177/1059712308097316'),
  },
  izquierdoBuhrmann2008: {
    authors: 'E. Izquierdo and T. Buhrmann', year: '2008',
    title: 'Analysis of a dynamical recurrent neural network evolved for two qualitatively different tasks: walking and chemotaxis',
    venue: '*Artificial Life XI*, pp. 257–264, MIT Press', url: 'https://researchr.org/publication/IzquierdoB08', linkNote: 'its bibliographic record at researchr.org',
  },
  izquierdo2013: {
    authors: 'E. J. Izquierdo and R. D. Beer', year: '2013',
    title: 'Connecting a connectome to behavior: an ensemble of neuroanatomical models of *C. elegans* klinotaxis',
    venue: '*PLoS Computational Biology* 9(2): e1002890', url: doi('10.1371/journal.pcbi.1002890'),
  },
  izquierdo2016: {
    authors: 'E. J. Izquierdo and R. D. Beer', year: '2016', title: 'The whole worm: brain–body–environment models of *C. elegans*',
    venue: '*Current Opinion in Neurobiology* 40: 23–30', url: doi('10.1016/j.conb.2016.06.005'),
  },
  izquierdo2022: {
    authors: 'E. J. Izquierdo, G. J. Severino and H. Merritt', year: '2022',
    title: 'Perpetual crossers without sensory delay: revisiting the perceptual crossing simulation studies',
    venue: '*ALIFE 2022*, MIT Press', url: doi('10.1162/isal_a_00509'),
  },
  izquierdoAguilera2013: {
    authors: 'E. J. Izquierdo, M. Aguilera and R. D. Beer', year: '2013', title: 'Analysis of ultrastability in small dynamical recurrent neural networks',
    venue: '*Advances in Artificial Life, ECAL 2013*, pp. 51–58, MIT Press', url: doi('10.1162/978-0-262-31709-2-ch008'),
  },
  izquierdoLockery2010: {
    authors: 'E. J. Izquierdo and S. R. Lockery', year: '2010',
    title: 'Evolution and analysis of minimal neural circuits for klinotaxis in *Caenorhabditis elegans*',
    venue: '*Journal of Neuroscience* 30(39): 12908–12917', url: doi('10.1523/JNEUROSCI.2606-10.2010'),
  },
  kadihasanoglu2015: {
    authors: 'D. Kadihasanoglu, R. D. Beer and G. P. Bingham', year: '2015',
    title: 'Evolutionary robotics techniques used to model information and control of visually guided braking',
    venue: '*Adaptive Behavior* 23: 125–142', url: doi('10.1177/1059712315576392'),
  },
  kadihasanoglu2017: {
    authors: 'D. Kadihasanoglu, R. D. Beer and G. P. Bingham', year: '2017',
    title: 'An evolutionary robotics model of visually-guided braking: testing optical variables',
    venue: '*ECAL 2017*, pp. 230–236, MIT Press', url: doi('10.7551/ecal_a_040'),
  },
  kadihasanoglu2021: {
    authors: 'D. Kadihasanoglu, R. D. Beer, N. Bingham and G. P. Bingham', year: '2021',
    title: 'Control of visually guided braking using constant-τ and proportional rate',
    venue: '*Experimental Brain Research* 239: 217–235', url: doi('10.1007/s00221-020-05956-y'),
  },
  kelso1984: {
    authors: 'J. A. S. Kelso', year: '1984', title: 'Phase transitions and critical behavior in human bimanual coordination',
    venue: '*American Journal of Physiology: Regulatory, Integrative and Comparative Physiology* 246: R1000–R1004', url: doi('10.1152/ajpregu.1984.246.6.R1000'),
  },
  kelso2010: {
    authors: 'J. A. S. Kelso', year: '2010', title: 'Instabilities and phase transitions in human brain and behavior',
    venue: '*Frontiers in Human Neuroscience* 4: 23', url: doi('10.3389/fnhum.2010.00023'),
  },
  lee1976: {
    authors: 'D. N. Lee', year: '1976', title: 'A theory of visual control of braking based on information about time-to-collision',
    venue: '*Perception* 5: 437–459', url: doi('10.1068/p050437'),
  },
  marder2012: {
    authors: 'E. Marder', year: '2012', title: 'Neuromodulation of neuronal circuits: back to the future',
    venue: '*Neuron* 76(1): 1–11', url: doi('10.1016/j.neuron.2012.09.010'),
  },
  maturanaVarela1980: {
    authors: 'H. R. Maturana and F. J. Varela', year: '1980', title: '*Autopoiesis and Cognition: The Realization of the Living*',
    venue: 'D. Reidel (Boston Studies in the Philosophy of Science 42)', url: doi('10.1007/978-94-009-8947-4'),
  },
  mathayomchan2002: {
    authors: 'B. Mathayomchan and R. D. Beer', year: '2002', title: 'Center-crossing recurrent neural networks for the evolution of rhythmic behavior',
    venue: '*Neural Computation* 14(9): 2043–2051', url: doi('10.1162/089976602320263999'),
  },
  mcmullin2004: {
    authors: 'B. McMullin', year: '2004', title: 'Thirty years of computational autopoiesis: a review',
    venue: '*Artificial Life* 10(3): 277–295', url: doi('10.1162/1064546041255548'),
  },
  mcshaffreyBeer2023: {
    authors: 'C. McShaffrey and R. D. Beer', year: '2023', title: 'Decomposing viability space',
    venue: '*ALIFE 2023: Proceedings of the 2023 Artificial Life Conference*, pp. 357–364, MIT Press', url: doi('10.1162/isal_a_00704'),
  },
  phattanasri2007: {
    authors: 'P. Phattanasri, H. J. Chiel and R. D. Beer', year: '2007', title: 'The dynamics of associative learning in evolved model circuits',
    venue: '*Adaptive Behavior* 15(4): 377–396', url: doi('10.1177/1059712307084688'),
  },
  sangati2023: {
    authors: 'F. Sangati and R. Fukushima', year: '2023', title: 'PCE simulation toolkit: a platform for perceptual crossing experiment research',
    venue: '*Frontiers in Neurorobotics* 17: 1048817', url: doi('10.3389/fnbot.2023.1048817'),
    also: [{ label: 'code', url: 'https://github.com/oist/ecsu-cnru-pce-simulation' }],
  },
  benson2020: {
    authors: 'L. V. Benson, M. Candadai and E. J. Izquierdo', year: '2020', title: 'Neural reuse in multifunctional neural networks for control tasks',
    venue: '*ALIFE 2020: The 2020 Conference on Artificial Life*, pp. 210–218, MIT Press', url: doi('10.1162/isal_a_00319'),
  },
  severino2025: {
    authors: 'G. J. Severino, S. L. Winkler and A.-S. Barwich', year: '2025', title: 'The effect of timescale dependence on dyadic interactions',
    venue: '*Proceedings of the Annual Meeting of the Cognitive Science Society* 47, pp. 2100–2106', url: 'https://escholarship.org/uc/item/8h10z1w6',
  },
  severino2026: {
    authors: 'G. J. Severino, S. L. Winkler, R. D. Beer and A.-S. Barwich', year: '2026', title: 'Social contingency in embodied neural networks relies on co-constructed dynamical mechanisms',
    venue: '*Philosophical Transactions of the Royal Society B* 381(1943): 20250098', url: doi('10.1098/rstb.2025.0098'),
    also: [{ label: 'code', url: 'https://github.com/GJSeverino/Evolving_Interaction' }],
  },
  seys2004: {
    authors: 'C. W. Seys and R. D. Beer', year: '2004', title: 'Evolving walking: the anatomy of an evolutionary search',
    venue: '*From Animals to Animats 8*, pp. 357–363, MIT Press', url: doi('10.7551/mitpress/3122.003.0045'),
  },
  slocum2000: {
    authors: 'A. C. Slocum, D. C. Downey and R. D. Beer', year: '2000',
    title: 'Further experiments in the evolution of minimally cognitive behavior: from perceiving affordances to selective attention',
    venue: '*From Animals to Animats 6*, pp. 430–439, MIT Press', url: doi('10.7551/mitpress/3120.003.0046'),
  },
  smith1999: {
    authors: 'L. B. Smith, E. Thelen, R. Titzer and D. McLin', year: '1999',
    title: 'Knowing in the context of acting: the task dynamics of the A-not-B error',
    venue: '*Psychological Review* 106(2): 235–260', url: doi('10.1037/0033-295X.106.2.235'),
  },
  taylor1962: {
    authors: 'J. G. Taylor', year: '1962', title: '*The Behavioral Basis of Perception*',
    venue: 'Yale University Press', url: 'https://archive.org/details/behavioralbasiso0000jame', linkNote: 'the link is to a library copy at the Internet Archive',
  },
  thelen2001: {
    authors: 'E. Thelen, G. Schöner, C. Scheier and L. B. Smith', year: '2001',
    title: 'The dynamics of embodiment: a field theory of infant perseverative reaching',
    venue: '*Behavioral and Brain Sciences* 24(1): 1–34', url: doi('10.1017/S0140525X01003910'),
  },
  varela1974: {
    authors: 'F. G. Varela, H. R. Maturana and R. Uribe', year: '1974',
    title: 'Autopoiesis: the organization of living systems, its characterization and a model',
    venue: '*BioSystems* 5(4): 187–196', url: doi('10.1016/0303-2647(74)90031-8'),
  },
  warren1987: {
    authors: 'W. H. Warren and S. Whang', year: '1987', title: 'Visual guidance of walking through apertures: body-scaled information for affordances',
    venue: '*Journal of Experimental Psychology: Human Perception and Performance* 13(3): 371–383', url: doi('10.1037/0096-1523.13.3.371'),
  },
  webb2009: {
    authors: 'B. Webb', year: '2009', title: 'Animals versus animats: or why not model the real iguana?',
    venue: '*Adaptive Behavior* 17(4): 269–286', url: doi('10.1177/1059712309339867'),
    also: [{ label: 'author’s preprint', url: 'https://homepages.inf.ed.ac.uk/bwebb/publications/animals_v_animats.pdf' }],
  },
  weiWebb2018a: {
    authors: 'T. Wei and B. Webb', year: '2018', title: 'A bio-inspired reinforcement learning rule to optimise dynamical neural networks for robot control',
    venue: '*IROS 2018*, pp. 556–561, IEEE', url: doi('10.1109/IROS.2018.8594017'),
  },
  weiWebb2018b: {
    authors: 'T. Wei and B. Webb', year: '2018', title: 'A model of operant learning based on chaotically varying synaptic strength',
    venue: '*Neural Networks* 108: 114–127', url: doi('10.1016/j.neunet.2018.08.006'),
  },
  williams2008: {
    authors: 'P. L. Williams, R. D. Beer and M. Gasser', year: '2008', title: 'An embodied dynamical approach to relational categorization',
    venue: '*Proceedings of the 30th Annual Conference of the Cognitive Science Society*, pp. 223–228', url: 'https://escholarship.org/uc/item/7gb1k0rs',
  },
  williams2008b: {
    authors: 'P. L. Williams, R. D. Beer and M. Gasser', year: '2008', title: 'Evolving referential communication in embodied dynamical agents',
    venue: '*Artificial Life XI*, pp. 702–709, MIT Press', url: 'https://researchr.org/publication/WilliamsBG08',
    linkNote: 'its record at researchr.org',
  },
  williamsBeer2010: {
    authors: 'P. L. Williams and R. D. Beer', year: '2010', title: 'Nonnegative decomposition of multivariate information',
    venue: 'arXiv:1004.2515', url: 'https://arxiv.org/abs/1004.2515',
  },
  williamsBeer2010sab: {
    authors: 'P. L. Williams and R. D. Beer', year: '2010', title: 'Information dynamics of evolved agents',
    venue: '*From Animals to Animats 11* (SAB 2010), LNCS 6226, pp. 38–49', url: doi('10.1007/978-3-642-15193-4_4'),
  },
  williamsBeer2013: {
    authors: 'P. L. Williams and R. D. Beer', year: '2013', title: 'Environmental feedback drives multiple behaviors from the same neural circuit',
    venue: '*Advances in Artificial Life, ECAL 2013*, pp. 268–275, MIT Press', url: doi('10.1162/978-0-262-31709-2-ch041'),
  },
  egbert2010: {
    authors: 'M. D. Egbert, X. E. Barandiaran and E. A. Di Paolo', year: '2010', title: 'A minimal model of metabolism-based chemotaxis',
    venue: '*PLoS Computational Biology* 6(12): e1001004', url: doi('10.1371/journal.pcbi.1001004'),
  },
  alexandre2001: {
    authors: 'G. Alexandre and I. B. Zhulin', year: '2001', title: 'More than one way to sense chemicals',
    venue: '*Journal of Bacteriology* 183(16): 4681–4686', url: doi('10.1128/JB.183.16.4681-4686.2001'),
  },
  adler1969: {
    authors: 'J. Adler', year: '1969', title: 'Chemoreceptors in bacteria',
    venue: '*Science* 166(3913): 1588–1597', url: doi('10.1126/science.166.3913.1588'),
  },
  goldstein2008: {
    authors: 'R. A. Goldstein and O. S. Soyer', year: '2008', title: 'Evolution of taxis responses in virtual bacteria: Non-adaptive dynamics',
    venue: '*PLoS Computational Biology* 4(5): e1000084', url: doi('10.1371/journal.pcbi.1000084'),
  },
  schnitzer1993: {
    authors: 'M. J. Schnitzer', year: '1993', title: 'Theory of continuum random walks and application to chemotaxis',
    venue: '*Physical Review E* 48(4): 2553–2568', url: doi('10.1103/PhysRevE.48.2553'),
  },
  stolting2023: {
    authors: 'L. Stolting, R. D. Beer and E. J. Izquierdo', year: '2023', title: 'Characterizing the role of homeostatic plasticity in central pattern generators',
    venue: '*ALIFE 2023*, 35: 92, MIT Press', url: doi('10.1162/isal_a_00599'),
    also: [{ label: 'code', url: 'https://github.com/ljstolting/RoleofHPinCPGs' }],
  },
  stolting2026: {
    authors: 'L. J. Stolting and R. D. Beer', year: '2026', title: 'When can neuronal activity-dependent homeostatic plasticity maintain circuit-level properties?',
    venue: '*Journal of Computational Neuroscience* 54: 365–391', url: doi('10.1007/s10827-026-00936-7'),
  },
  williams2004hp: {
    authors: 'H. Williams', year: '2004', title: 'Homeostatic plasticity in recurrent neural networks',
    venue: '*From Animals to Animats 8*, pp. 344–353, MIT Press', url: 'https://ieeexplore.ieee.org/document/6281987',
  },
  golowasch1999: {
    authors: 'J. Golowasch, M. Casey, L. F. Abbott and E. Marder', year: '1999', title: 'Network stability from activity-dependent regulation of neuronal conductances',
    venue: '*Neural Computation* 11(5): 1079–1096', url: doi('10.1162/089976699300016359'),
  },
  luther2003: {
    authors: 'J. A. Luther, A. A. Robie, J. Yarotsky, C. Reina, E. Marder and J. Golowasch', year: '2003',
    title: 'Episodic bouts of activity accompany recovery of rhythmic output by a neuromodulator- and activity-deprived adult neural network',
    venue: '*Journal of Neurophysiology* 90(4): 2720–2730', url: doi('10.1152/jn.00370.2003'),
  },
  prinz2004: {
    authors: 'A. A. Prinz, D. Bucher and E. Marder', year: '2004', title: 'Similar network activity from disparate circuit parameters',
    venue: '*Nature Neuroscience* 7(12): 1345–1352', url: doi('10.1038/nn1352'),
  },
  yamauchi1994: {
    authors: 'B. Yamauchi and R. D. Beer', year: '1994', title: 'Sequential behavior and learning in evolved dynamical neural networks',
    venue: '*Adaptive Behavior* 2(3): 219–246', url: doi('10.1177/105971239400200301'),
  },
  yamauchi1994a: {
    authors: 'B. Yamauchi and R. D. Beer', year: '1994', title: 'Integrating reactive, sequential, and learning behavior using dynamical neural networks',
    venue: '*From Animals to Animats 3*, pp. 382–391, MIT Press', url: doi('10.7551/mitpress/3117.003.0057'),
  },
  yoder2018: {
    authors: 'J. A. Yoder and E. J. Izquierdo', year: '2018',
    title: 'Behavioral stability in the face of neuromodulation in brain-body-environment systems',
    venue: '*ALIFE 2018*, pp. 268–275, MIT Press', url: doi('10.1162/isal_a_00054'),
  },
  yoder2022: {
    authors: 'J. A. Yoder, C. B. Anderson, C. Wang and E. J. Izquierdo', year: '2022',
    title: 'Reinforcement learning for central pattern generation in dynamical recurrent neural networks',
    venue: '*Frontiers in Computational Neuroscience* 16: 818985', url: doi('10.3389/fncom.2022.818985'),
    also: [{ label: 'code (RL_CTRNN, MIT license)', url: 'https://github.com/jasonayoder/RL_CTRNN' }],
  },
  zednik2011: {
    authors: 'C. Zednik', year: '2011', title: 'The nature of dynamical explanation',
    venue: '*Philosophy of Science* 78(2): 238–263', url: doi('10.1086/659221'),
  },
} satisfies Record<string, Work>;

export type WorkId = keyof typeof LIST;
export const WORKS: Record<WorkId, Work> = LIST;
