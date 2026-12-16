# Framing review: the site against Beer's own account of his work (2026-12-16)

A review of how the site presents Randall Beer's research program, made by reading his five most cited works and comparing
them with the home page, the start-here steps and the explorables. Every item below is a proposal: **nothing here is to be
built until its review is filled in.** Each item ends with a **Review** line for the verdict (accept, change, reject) and notes.

Items: [A](#a-not-true-to-beers-framing-or-motivation) fix what the site now says, [B](#b-reorganization) reorganize the
front of the site, [C](#c-missing-from-the-current-scope) add what the current scope lacks, [D](#d-new-branches-ecological-and-autopoietic-explorables-and-labs)
new branches (ecological and autopoietic explorables and labs, and a bigger map), [E](#e-reading-still-to-do) reading still to do.

## Basis: the five works

Beer's most cited works on Google Scholar (his profile, 2026-12-16), with what each says that bears on the framing.
Paraphrased; section and page numbers point into the papers.

1. **Chiel & Beer (1997), "The brain has a body", *Trends in Neurosciences* 20:553–557** (1,538 citations; `chiel1997` in
   `src/ui/explore/bibliography.ts`).
   - Adaptive behavior (behavior that enhances survival and reproduction) depends on nervous system, body and environment
     together. Four lines of evidence: the body pre-processes sensing and post-processes motor output (cricket ears, muscle as
     a low-pass filter); nervous system and periphery co-evolve and co-develop, so they match; the body plan constrains and
     simplifies control; and feedback from body and world is continuous (Pearson: perhaps no pure central pattern generator;
     the lamprey needs the water's hydrodynamics to swim normally).
   - The nervous system is one player in a jazz group, not the conductor: its role is to shape and evoke patterns in the
     coupled system, and credit for behavior can't be assigned to one part. The question to ask is what each component and
     their interactions contribute.
   - Antecedents named: cybernetics and Ashby's brain as a dynamical system, Maturana and Varela, ecological psychology
     (Gibson, Kugler and Turvey, Thelen, Warren), Altman and Kien, Clark, Brooks, Raibert and Hodgins.
   - Method: computational neuroethology, joint models of neural control, body and environment, in three kinds: realistic
     models, abstract models for theoretical questions (most of Beer's work), and physical models (robots).
2. **Beer (2000), "Dynamical approaches to cognitive science", *Trends in Cognitive Sciences* 4:91–99** (1,300).
   - A conceptual framework shapes the phenomena studied, the questions asked, the experiments run and how results are read.
   - Three examples: Elman's recurrent networks for grammar, Thelen, Schöner, Scheier and Smith's dynamic field model of the
     A-not-B error, and Beer's evolved categorizing agent.
   - Dynamical explanation looks at the unfolding trajectory and the forces that shape it, not the representational content of
     states; inputs perturb intrinsic dynamics; internal state need not represent anything.
   - Careful about the borders: the boundary with connectionism is fuzzy; what counts as representation or computation is
     contested, and if any state is a representation the computational theory loses its empirical force. Whether dynamics is
     an alternative or an adjunct to the older approaches is left open.
   - Most powerful when joined to a situated, embodied view: nervous system, body and environment as coupled dynamical systems.
     The evolved agent's network alone doesn't know circles from diamonds; the distinction arises in the coupled system. Not a
     return to behaviorism: internal state matters, and the working hypothesis is that more cognitive behavior comes from more
     sophisticated uses of internal state in situated action. Minimally cognitive behavior is the strategy for studying this.
   - Open questions: a hybrid of approaches? are dynamical systems tools enough? what representation means for embodied agents?
     can the approach reach offline reasoning and language?
3. **Beer (1995), "A dynamical systems perspective on agent-environment interaction", *Artificial Intelligence* 72:173–215**
   (1,276; `beer1995ai`).
   - The aim is a general theoretical framework for explaining and designing autonomous agents; the central problem is doing
     the right thing at the right time as internal state and situation change.
   - Section 3.1: agent and environment are two coupled dynamical systems (sensory and motor maps), modeled *following Ashby*;
     neither can steer the other, they are mutual sources of perturbation; behavior is a property of the coupled system, and an
     agent holds only a latent potential for it. The framework owes a debt to cybernetics, naming Ashby and Maturana and Varela.
   - Section 3.2: adaptive fit is keeping the coupled trajectory inside a constraint region (after Ashby's figure), grounded for
     animals in autopoiesis and for artificial agents in an external task criterion.
   - Section 4: evolved walkers. With sensors, reflexive controllers evolved; without, central pattern generators; with
     unreliable sensors, mixed ones (the most biological). The mixed controller adapts to growing legs with no learning,
     a functional plasticity unlike what is normally called learning. Evolved controllers have no clean functional
     organization, so imposing our functional preconceptions on them is a mistake.
   - Caveats: no claim that the CTRNN model applies generally (chosen for simplicity and wide use); no particular commitment to
     CTRNNs or genetic algorithms; a GA read as a model of evolution has extrinsic fitness where nature's is intrinsic; GA
     scaling is a known problem.
   - Section 5.4: internal state is not representation. The framework is agnostic about representation and computation; whether
     representation fits a given agent is an empirical question about that agent. Section 5.5: the paper is an argument about
     which language to use; deliberate reasoning still has to be explained.
4. **Williams & Beer (2010), "Nonnegative decomposition of multivariate information", arXiv:1004.2515** (1,145).
   - Splits the information that several sources give about a variable into unique, redundant and synergistic parts (the
     partial information decomposition), using a redundancy measure I_min and a lattice of source sets; explains why
     interaction information can be negative. The number of terms explodes beyond a few variables.
   - On the site: only an aside in Two lenses (`src/ui/explore/infodyn/InfodynExplorable.tsx:121`) and the lab's analyses
     (`src/sim/analysis/information.ts`).
5. **Beer (1990), *Intelligence as Adaptive Behavior: An Experiment in Computational Neuroethology*, Academic Press** (921).
   Not available online; read in its place: **Beer, Chiel & Sterling (1990), "A biological perspective on autonomous agent
   design", *Robotics and Autonomous Systems* 6:169–186**, the paper on the same project (it cites Beer's 1989 dissertation, of
   the book's title).
   - Classical AI is criticized as limited for agents acting in the world (brittle, sensitive to the designer's choices, poor
     scaling), not as wrong; they grant that much of human behavior can't be reached through simpler animals.
   - Computational neuroethology: study and simulate the mechanisms of simpler animals' autonomous behavior. Principles drawn:
     heterogeneous neurons with functional intrinsic dynamics, structured circuits, distributed behavioral choice.
   - The artificial insect (78 neurons) was **designed by hand** from cockroach and *Aplysia* data and tuned by trial and error;
     nothing was evolved or learned. They would have preferred a more principled method but the neural data didn't exist.
   - Plasticity is described as fine-tuning designs that evolution already made good, not a way to make good designs from
     unstructured controllers (p. 184).

Next in citation order: Beer & Gallagher (1992), 877; Beer (2003), 762. The site already follows both.

## A. Not true to Beer's framing or motivation

### A1. The theme "Behaviour and learning"
- **Where:** `src/ui/explore/ExploreHome.tsx:12` (heading) and `:19` ("Between them they make a long argument about what
  behaviour and learning are").
- **Issue:** none of the five is organized around learning; the subject is adaptive behavior and cognition and how to explain
  them. Beer 1995 lists learning as one phenomenon a dynamical account still owes, and shows adaptation without learning;
  Beer et al. 1990 make plasticity fine-tuning of evolved designs, the opposite emphasis from Ashby's ultrastability, where
  random parameter search produces the adaptation. The "long argument" glosses over that difference.
- **Proposal:** retitle around behavior, cognition and the coupled system (draft in B1), and state the Ashby–Beer difference
  over learning where it matters (Ashby part 3, Ultrastable CTRNNs).
- **Review:** _pending_

### A2. Ashby presented as the only ancestor, in the site's own voice
- **Where:** `src/ui/explore/ExploreHome.tsx:13–20`; `homeMap.start.blurb` in `src/ui/explore/catalog.ts:29`.
- **Issue:** the debt is real and Beer states it (1995, sections 3, 3.1 and 3.2; Chiel & Beer 1997), but both name other
  strands as equally formative: Maturana and Varela, ecological psychology, situated robotics (Brooks), neuroethology. The site
  tells the Ashby link as its own narrative rather than as Beer's account.
- **Proposal:** cite Beer's own statement of the debt and name the other strands (draft in B1; forward notes in B3).
- **Review:** _pending_

### A3. "Randall Beer began evolving tiny neural circuits"
- **Where:** `src/ui/explore/ExploreHome.tsx:15–17`.
- **Issue:** he began with computational neuroethology and a hand-designed artificial insect (1990). Evolution came because the
  neural data were missing (1990) and because designers build in unwarranted assumptions (1995). The Locomotion explorable
  tells this (`src/ui/explore/walker/WalkerExplorable.tsx:148`, "Why an artificial insect?"); the home page doesn't.
- **Proposal:** say it in one clause in the intro, linking to that section.
- **Review:** _pending_

### A4. The CTRNN page opens with the picture Beer argued against
- **Where:** `src/ui/explore/ctrnn/CtrnnExplorable.tsx:80–85` (the isolated lamprey spinal cord as the motivating example).
- **Issue:** the hook presents the rhythm as made by the network alone. Chiel & Beer (1997) use the lamprey for the opposite
  point (normal swimming needs the water) and cite Pearson's doubt that any pattern generator is purely central; in Beer (1995)
  central pattern generators evolved only when sensors were withheld. Nothing in the hook is false; its framing is the
  "brain as conductor" one.
- **Proposal:** keep the hook; add a sentence that in an animal the rhythm is shaped by body and world too, pointing to
  Locomotion ("The rhythm lives in the loop", `WalkerExplorable.tsx:275`).
- **Review:** _pending_

### A5. CTRNNs and evolution without Beer's caveats
- **Where:** `src/ui/explore/catalog.ts:58` (subtitle "The model neuron behind every agent here"),
  `src/ui/explore/ctrnn/CtrnnExplorable.tsx:98–101` ("Randall Beer and his colleagues don't design these networks: they
  evolve them").
- **Issue:** Beer (1995) says he has no particular commitment to CTRNNs or genetic algorithms; CTRNNs were chosen for
  simplicity and wide use with no claim of general applicability; a GA is a search through a family of dynamics, and read as a
  model of evolution it has fitness imposed from outside. The reason to evolve (evolved circuits lack the clean organization a
  designer would impose, which is why they must be analyzed as dynamical systems) is missing at the front.
- **Proposal:** two or three sentences on the CTRNN page (and one in B4) with these caveats and the reason.
- **Review:** _pending_

### A6. Representation: Beer's agnosticism
- **Where:** `src/ui/explore/catch/CatchExplorable.tsx:41–45` (Beer grouped with Brooks and van Gelder as arguing intelligent
  behavior might not need representations); `src/ui/explore/minimal/MinimalExplorable.tsx:152–157` ("the useful question is
  not whether an agent has representations").
- **Issue:** Beer (1995, section 5.4) is explicitly agnostic: internal state isn't representation, and whether representation
  fits a given agent is an empirical question about that agent; Beer (2000) leaves open whether dynamics replaces or adds to
  the older approaches. The 2003 quotations on the Categorization page are accurate; the agnostic baseline should sit beside them.
  The Minimal cognition line is a step stronger than his stated position.
- **Proposal:** add the 1995 agnostic position to Categorization section 1; soften the Minimal cognition sentence to the
  empirical framing.
- **Review:** _pending_

### A7. Whose site this is
- **Where:** `src/App.tsx:94` (tagline "Web port of Randall Beer's EvolutionaryAgents"); `src/ui/AboutPage.tsx:10–20`.
- **Issue:** the start path is Ashby and the branches include Di Paolo, Iizuka and Di Paolo, Auvray, Lenay and Stewart,
  Sangati and Fukushima, and Yoder. The About page covers only the code port. Readers may take the narrative as Beer's own.
- **Proposal:** an "About the ideas" paragraph: Beer's program is the spine; what else is included and why; the framing is
  the site's reading of his work (and say so differently if he reviews it). Possibly retire the tagline or widen it.
- **Review:** _pending_

## B. Reorganization

### B1. Rewrite the home page intro around Beer's claims
- **Where:** `src/ui/explore/ExploreHome.tsx:10–24`; `homeMap` blurbs in `src/ui/explore/catalog.ts:25–34`.
- **Draft** (to check against Beer's latest statements first, see E1):
  - *Heading:* Brain, body and world, one idea at a time
  - *First paragraph:* Randall Beer's work starts from one claim: behavior is not something a brain produces and a body carries
    out, but something that happens in the coupled system of nervous system, body and environment. To study it, he evolves
    small neural circuits for simulated bodies, simple enough to understand completely, and explains what evolved with the
    mathematics of dynamical systems rather than as programs and symbols.
  - *Second paragraph:* His starting point comes from W. Ross Ashby's cybernetics, which treated a machine and its world as
    one system and adaptation as keeping essential variables within limits. The steps below begin with Ashby, build Beer's
    networks, then put one in a body; after that, take the branches in any order.
- **Review:** _pending_

### B2. Locomotion as step 5 of the start path
- **Why:** it is Beer's own worked example of the framework (1995, section 4) and already has the coupled-system figure, the
  reflexive, central and mixed controllers, computational neuroethology and "evolve, then explain". The branches would then
  begin after the page that makes his central claim.
- **How:** the start path is derived as the root and each only child (`startPath` in `src/ui/explore/tree/layout.ts`), so the
  other CTRNN branches would list `walker` first in `requires` (keeping `ctrnn` as a second entry where it matters), and
  Modulated walking stays under Locomotion. Update `tests/exploreTree.test.ts` (path, columns, marks) and `docs/explorables.md`.
  Superseded if D3 declares the start path explicitly.
- **Cost:** the other branches would nominally "build on" Locomotion; defensible, since it introduces the method.
- **Review:** _pending_

### B3. Ashby pages point forward to Beer
- **Where:** Ashby part 1 (`src/ui/explore/ashby/part1/`), part 2 (`src/ui/explore/ashby/part2/`).
- **Proposal:** two short asides: part 1's machine coupled to its environment is what Beer (1995, section 3.1) builds his
  framework on; part 2's essential variables kept within limits become his adaptive fit as a constraint on the coupled
  trajectory (section 3.2). Then the Ashby-first order is Beer's own lineage, not the site's.
- **Review:** _pending_

### B4. The approach in three parts on the home page
- **Proposal:** a short strip under the intro, each part linking to where it is developed: behavior belongs to the coupled
  system (Locomotion, "Where is the walking?"); idealized model agents and minimally cognitive behavior (Categorization,
  sections 1–2); explaining with dynamics and with information (Two-neuron map; Two lenses).
- **Review:** _pending_

## C. Missing from the current scope

### C1. An explorable on the partial information decomposition (Williams & Beer 2010)
- **Proposal:** unique, redundant and synergistic information with copy, AND and XOR, the two-source lattice and I_min, then
  two neurons of the relational agent; placed before Two lenses, which it would feed. The math is already in
  `src/sim/analysis/information.ts`. Say that I_min was later criticized and other redundancy measures proposed: the field
  is still open.
- **Review:** _pending_

### C2. What the body contributes (Chiel & Beer 1997)
- **Proposal:** an aside on Locomotion with the four lines of evidence (body filters sensing and motor output; co-evolution and
  co-development match body and nervous system; body plan as constraint and opportunity; continuous feedback) and one example
  each.
- **Review:** _pending_

### C3. Open questions
- **Proposal:** a short panel (home or About) with the questions Beer (2000) and (1995, section 5.5) leave open, so the program
  reads as research in progress rather than settled doctrine.
- **Review:** _pending_

### C4. Fitness: imposed versus intrinsic
- **Proposal:** one line in the evolution panel or on Locomotion: a GA's fitness is set from outside, natural selection's is not;
  Chiel & Beer define adaptive behavior by survival and reproduction, not task scores. Links to D2 (viability).
- **Review:** _pending_

## D. New branches: ecological and autopoietic explorables and labs

Labs reproduce published work and are named for their papers; explorables build one idea at a time (`docs/explorables.md`).
Candidates below need their sources read and checked before any is chosen.

### D1. Ecological psychology
Named by Chiel & Beer (1997) as a main antecedent; Beer collaborated with Geoffrey Bingham's lab on it.
- **Lab candidate: visually guided braking.** Kadihasanoglu, Beer & Bingham (2015), "Evolutionary robotics techniques used to
  model information and control of visually-guided braking", *Adaptive Behavior* 23(3):125–142; also their 2010 SAB and
  2017 ECAL papers and Kadihasanoglu, Beer, Bingham & Bingham (2021), *Experimental Brain Research* 239:217–235 (constant
  tau versus proportional rate). Evolved CTRNN agents braking from optical variables: it fits the site's tools directly.
- **Explorable candidate: time to contact.** Lee's tau and its rate of change as information for braking (Lee 1976), building to
  the braking lab. Gibson's optic flow and the idea that information specifies action.
- **Existing page to regroup:** Perceiving affordances (Gibson 1979; Slocum, Downey & Beer 2000) belongs in this branch.
- **Further candidates** (to weigh): Thelen, Schöner, Scheier & Smith (2001), the dynamic field model of the A-not-B error
  (one of Beer's three examples in 2000); Haken, Kelso & Bunz (1985), coordination dynamics; Fajen & Warren (2003), the
  behavioral dynamics of steering and obstacle avoidance; Warren (1984), stair climbing as a body-scaled affordance.
- **Review:** _pending_

### D2. Autopoiesis, life and autonomy
Named by Beer (1995) alongside Ashby, and the subject of much of his work since 2004.
- **Explorable candidate: a factory that makes itself.** Varela, Maturana & Uribe (1974), "Autopoiesis: the organization of
  living systems, its characterization and a model", *BioSystems* 5:187–196, with Beer's annotated introduction (2024, in
  *Foundational Papers in Complexity Science*, vol. 3). Lab candidate: the 1974 model (substrate, catalyst and links; its
  rules are underspecified, so a port must list its choices, as other reimplementations have).
- **Explorable and lab candidates: is a glider alive?** Beer (2004), "Autopoiesis and cognition in the game of Life", *Artificial
  Life* 10(3):309–326; Beer (2014), "The cognitive domain of a glider in the Game of Life", *Artificial Life* 20(2):183–206;
  Beer (2015), "Characterizing autopoiesis in the Game of Life", *Artificial Life* 21(1):1–19. A glider as a minimal
  individual: its boundary, its domain of interactions, what perturbations it survives.
- **Further candidates:** Beer (2020), "Bittorio revisited: structural coupling in the Game of Life", *Adaptive Behavior*
  28(4):197–212; Beer (2020), "An investigation into the origin of autopoiesis", *Artificial Life* 26:5–22; Agmon, Gates,
  Churavy & Beer (2016), metabolism–boundary co-construction in a model protocell, *Artificial Life* 22:153–171; Beer & Di Paolo
  (2023), "The theoretical foundations of enaction: precariousness", *BioSystems* 223:104823; viability spaces (McShaffrey &
  Beer 2023–2026; Beer, McShaffrey & Gaul 2024); Di Paolo (2005) on adaptivity, which would join this branch to the
  homeostatic one.
- **Links to what exists:** Ashby's essential variables and viability; Beer 1995's adaptive fit grounded in autopoiesis;
  Di Paolo's homeostatic branch.
- **Review:** _pending_

### D3. A bigger map
- **Why:** the map now has one start path (the root and each only child up to the first explorable with several) and the
  branches after its last step. The new branches don't all leave from CTRNNs: autopoiesis follows Ashby, and an extra child of
  an Ashby step would cut the start path short. Ecological pages leave partly from CTRNNs (the braking lab) and partly from
  categorization (affordances).
- **Options:**
  1. Declare the start path in `homeMap` instead of deriving it, and let branches leave from any step, drawn below the step
     they leave from.
  2. Themed groups under the start path, each with a heading, e.g. circuits; bodies and worlds; minimal cognition; learning and
     adaptation; perception and action (ecological); life and autonomy (autopoietic); meeting others.
  3. More than one track: a second start path for life and autonomy beginning from Ashby.
- **Touches:** `src/ui/explore/catalog.ts` (`homeMap`), `src/ui/explore/tree/layout.ts`, `src/ui/explore/tree/ExploreTree.tsx`,
  `tests/exploreTree.test.ts`, `docs/explorables.md`; perhaps themes on the Labs page too.
- **Review:** _pending_

## E. Reading still to do

1. **Beer's latest statements of the program**, to check B1 and A1–A6 against before writing: Beer (2026), "On the proper
   treatment of dynamics in cognitive science", *Topics in Cognitive Science* 18:e12686; Beer (2021), "Some historical context
   for minimal cognition", *Adaptive Behavior* 29(1):89–92; Beer (2020), "Lost in words", *Adaptive Behavior* 28(1):19–21.
2. **The 1990 book itself**, if a copy is at hand, to confirm what B1 and A3 say about where he started.
3. **The sources for each D candidate**, before choosing.
- **Review:** _pending_
