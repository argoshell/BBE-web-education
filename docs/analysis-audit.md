# Analysis audit: does each page explain its agent, or only show it? (2026-12-28)

Asked for by the user: the models must be understandable through dynamical analysis, not only accessible. Three read-only
reviews covered 37 of the 38 explorables (not *What the method can't do yet*). They read the pages and skimmed or read the
figures; papers were consulted where on hand, not all of them. Claims marked (checked) were tested numerically afterwards.
**Approved so far: the Categorization pilot (built 2026-12-28, see below). Nothing else here is approved yet.**

**The test for each page:** is the explanation *shown* (the reader sees the structure and links it to the behavior), *told*
(prose only), or *absent*? And does the reader do any of the analysis?

| | Pages |
|---|---|
| Shown (16) | Ashby 1–3 (the Homeostat itself mostly watched), CTRNNs, two-neuron map, two kinds of law, computer, Game of Life, viability, metabolism (never named as such), ultrastable CTRNNs, rhythms, modulated walking, reactive and dynamical agents, pointing, two lenses |
| Partly (8) | locomotion (one walker of five), evolution (the search, not the circuits), body, klinotaxis, braking, categorization, relational categorization, associative learning |
| Told or absent (12) | A not B, factory, homeostatic plasticity, extended adaptation, sequences, minimally cognitive behavior, wobble and reward (the rule is shown, not what is learned), affordances, self and nonself, perceptual crossing, referential communication, one circuit |
| Not a dynamics page (1) | partial information |

Findings that cut across pages:
- The site teaches portraits of circuits left alone, then shows agents that are driven. Following a state that chases a moving
  equilibrium is never taught as such, though five or so pages depend on it.
- Behavior and structure are rarely in one picture. Categorization computes the field and the trajectories and never overlays them.
- Goals mostly say "watch until"; only a few ask the reader to predict from a portrait and then test it.
- The labs have equilibria, eigenvalues, cycles and bifurcation diagrams, collapsed by default and written for experts, with no
  question attached. No explorable uses them. `PhasePortrait` freezes the other neurons, so its fixed points are not the circuit's
  when there are more than two: don't reuse it as is.
- For affordances, self and nonself, perceptual crossing, referential communication and one circuit, the reviewers found little
  or no state-space analysis in the source papers. Adding it is new analysis and has to be labeled as the site's own.

## The most valuable missing analysis, by page

- **Categorization:** trajectories over the steady-state field for both shapes (Beer 2003, Plate 1B), time-constant control.
  (checked) In this agent the two fields nearly coincide (opposite directions at 0.6% of positions seen for both shapes), unlike Beer's. The circle comes into
  view about 13 units higher. Making it look 13 lower down the fall cuts catching from 78% to 42–54% (shift ended at 100–200); making the line
  look nearer raises it from 0% to 16% at most. So when it is first seen matters, and is not the whole story.
  **Built (pilot, 2026-12-28):** "One field, two outcomes" (paths over both fields), "A switch that needs a push" (with nothing
  in view the circuit rests only in a drift to one side or the other, ±2.74; an object is caught exactly when the agent is set to
  drift back toward it as it first passes out of view, in 202 of 202 trials) and "Take it apart" (hide the object; change the
  rays' strength and the interneurons' speed; what is still unexplained). Claims in `tests/categorizer.test.ts`. This is the
  pattern proposed for the other pages: show the structure, follow the path over it, then have the reader break it.
- **Sequences:** the paper's own figure, equilibria and basins with the trigger off and on, and the state's path.
- **Associative learning:** equilibria under each input with the live state chasing them.
- **Relational categorization:** equilibria against the second circle's distance (the paper's Fig. 6); whether this agent has the paper's bistable region is not known.
- **Minimally cognitive behavior:** the memory agent once blind is autonomous: draw what its state does then.
- **A not B:** two-site reduction with the basin boundary moving as the memory trace grows (check against the full field).
- **Homeostatic, extended:** with weights frozen, the robot's motion relative to the light as a flow (the 2003 battery robot has only two variables).
- **Locomotion:** the equilibrium-curve view for the central pattern generator. **Evolution:** the fold boundary on the landscape.
- **Wobble and reward:** fold and Hopf curves on the weight plane, with a phase plane as the weights move.
- **Braking:** show that tau-dot = −1/2 is an unstable equilibrium (derive and check). **Klinotaxis:** the neck motor neurons' operating point through a head sweep.
- **Perceptual crossing:** the one-neuron pair as two switched one-dimensional systems.
- **Affordances:** the same field-and-paths figure as Categorization.
- **CTRNNs or the two-neuron map:** the general lesson on driven circuits (a first version is now in *What the method can't do yet*).

Information theory would answer a real question on: minimally cognitive behavior (what survives in the dark, and in which
neuron), metabolism (direction of travel), rhythms (firing order), perceptual crossing (partner against recording), referential
communication, klinotaxis, associative learning, self and nonself (arm sense and sight together). Elsewhere it would mostly be decoration.

Also: `NeuromodExplorable.tsx` sends readers to the walker lab for lesions; the lab has no lesion control beyond editing weights.
