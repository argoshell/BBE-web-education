# Framing review: the site against Beer's own account of his work (2026-12-16)

A review of how the site presents Randall Beer's research program, made by reading his five most cited works and comparing
them with the home page, the start-here steps and the explorables. Every item below is a proposal: **nothing here is to be
built until its review is filled in.** Each item ends with a **Review** line for the verdict (accept, change, reject) and notes.

Items: [A](#a-not-true-to-beers-framing-or-motivation) fix what the site now says, [B](#b-reorganization) reorganize the
front of the site, [C](#c-missing-from-the-current-scope) add what the current scope lacks, [D](#d-new-branches-ecological-and-autopoietic-explorables-and-labs)
new branches (ecological and autopoietic explorables and labs, and a bigger map), [E](#e-reading-still-to-do) reading still to do, [F](#f-the-site-laid-out-as-beers-framework) the whole site laid out as
Beer's own framework, [G](#g-works-beer-2023-names-that-the-site-lacks) works that framework names that the site lacks.

**Added the same day.** Beer's essay "On the proper treatment of dynamics in cognitive science" (2023) is his own short
statement of the whole program, from Ashby to today. Section F proposes it as the outline of the whole site, taking in B1,
B2, B4 and D3; section G lists the models and works it names that the site lacks. His 2021 note on the history of minimally
cognitive behavior was read too. Where either bears on an earlier item, the item has a note starting **Beer (2023)** or
**Beer (2021)**, and A8 is new.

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
- **Beer (2023), (2021):** both put behavior first. The field's basic task is to understand the mechanisms of behavior,
  cognitive or not (2023, section 3); in the end there is an organism engaging its world on many timescales for the sake of its
  own existence (2021). Learning isn't left out: it is one of the capacities (with memory, decision and prediction) that
  long-timescale internal state gives an agent, and when timescales overlap it can't be cleanly separated from behavior
  (2023, section 4). So the theme should be behavior, with learning the subject of one chapter (F1).
- **Review:** _pending_

### A2. Ashby presented as the only ancestor, in the site's own voice
- **Where:** `src/ui/explore/ExploreHome.tsx:13–20`; `homeMap.start.blurb` in `src/ui/explore/catalog.ts:29`.
- **Issue:** the debt is real and Beer states it (1995, sections 3, 3.1 and 3.2; Chiel & Beer 1997), but both name other
  strands as equally formative: Maturana and Varela, ecological psychology, situated robotics (Brooks), neuroethology. The site
  tells the Ashby link as its own narrative rather than as Beer's account.
- **Proposal:** cite Beer's own statement of the debt and name the other strands (draft in B1; forward notes in B3).
- **Beer (2023):** confirms it. The essay opens with Ashby as the earliest source of dynamical ideas about brain and mind,
  then the renaissance of the late 1980s and 1990s across fields; its framework names seven other strands (situatedness,
  embodiment, ecological psychology, enaction, neuroethology and neuroscience, artificial life, biogenic approaches).
- **Review:** _pending_

### A3. "Randall Beer began evolving tiny neural circuits"
- **Where:** `src/ui/explore/ExploreHome.tsx:15–17`.
- **Issue:** he began with computational neuroethology and a hand-designed artificial insect (1990). Evolution came because the
  neural data were missing (1990) and because designers build in unwarranted assumptions (1995). The Locomotion explorable
  tells this (`src/ui/explore/walker/WalkerExplorable.tsx:148`, "Why an artificial insect?"); the home page doesn't.
- **Proposal:** say it in one clause in the intro, linking to that section.
- **Beer (2021):** confirms it, with dates: a thesis in computational neuroethology (1985–89) with a hand-built artificial
  insect; in spring 1990 he turned to evolution because the electrophysiological data needed to copy real mechanisms were too
  scarce; by that autumn he had evolved CTRNNs for walking and chemotaxis (Beer & Gallagher 1992).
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
- **Beer (2023):** goes further. Dynamics plays five roles: a phenomenon, a kind of model, a mathematics, a framework and
  language, and van Gelder's literal hypothesis, which Beer rejects. Whether a cognitive system *is* dynamical or computational
  has no fact of the matter; the question is only which language serves research better. The CTRNN page could say which roles
  it plays: a dynamical model, analyzed with dynamical systems theory.
- **Review:** _pending_

### A6. Representation: Beer's agnosticism
- **Where:** `src/ui/explore/catch/CatchExplorable.tsx:41–45` (Beer grouped with Brooks and van Gelder as arguing intelligent
  behavior might not need representations); `src/ui/explore/minimal/MinimalExplorable.tsx:152–157` ("the useful question is
  not whether an agent has representations").
- **Issue:** Beer (1995, section 5.4) is explicitly agnostic: internal state isn't representation, and whether representation
  fits a given agent is an empirical question about that agent; Beer (2000) leaves open whether dynamics replaces or adds to
  the older approaches. The 2003 quotations on the Categorization page are accurate; the agnostic baseline should sit beside them.
  The line on the Minimally cognitive behaviour page is a step stronger than his stated position.
- **Proposal:** add the 1995 agnostic position to Categorization section 1; soften that page's sentence to the
  empirical framing.
- **Beer (2021), (2023):** correct part of this item. The grouping on Categorization is Beer's own telling (2021): Clark and
  Toribio criticized work by Brooks, van Gelder and Beer that questioned the need for representations, and minimally cognitive
  behavior was his answer. What still needs adding: he has always rejected van Gelder's "Dynamical Hypothesis" (Beer 1998;
  2023, section 2), and his position now is that information processing, representation, prediction or inference can describe
  particular features of a dynamical agent in particular circumstances, which the framework accommodates without requiring
  (2023, section 5). So: keep section 1's grouping, add a sentence on how Beer differs from van Gelder and on that position, and
  soften the Minimally cognitive behaviour page's line as before.
- **Review:** accepted 2026-12-28 with H1; built there.

### A7. Whose site this is
- **Where:** `src/App.tsx:94` (tagline "Web port of Randall Beer's EvolutionaryAgents"); `src/ui/AboutPage.tsx:10–20`.
- **Issue:** the start path is Ashby and the branches include Di Paolo, Iizuka and Di Paolo, Auvray, Lenay and Stewart,
  Sangati and Fukushima, and Yoder. The About page covers only the code port. Readers may take the narrative as Beer's own.
- **Proposal:** an "About the ideas" paragraph: Beer's program is the spine; what else is included and why; the framing is
  the site's reading of his work (and say so differently if he reviews it). Possibly retire the tagline or widen it.
- **Review:** _pending_

### A8. "Minimal cognition" as the map's name for minimally cognitive behavior
- **Where:** `src/ui/explore/catalog.ts:111` (`short: 'Minimal cognition'`).
- **Issue:** Beer (2021) says he has never used "minimal cognition" in print. He meant minimally cognitive behavior as a method:
  start with the simplest behavior that raises cognitively interesting issues. "Minimal cognition" has since come to mean a claim
  about what cognition minimally requires, which the program never set out to define. The page title is right; only the map's
  short name uses the other term.
- **Proposal:** a short name such as "Minimally cognitive", and one sentence on the page about the two readings.
- **Review:** accepted (2026-12-16). Keep the page and its title; the map's node becomes "Out of sight", after the
  page's opening section and its question (acting on what the agent can no longer see). Tried in the mock-up first.
  Still open: the sentence on the page about the two readings of the term.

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
- **Beer (2023):** a second draft, following the essay's opening, is in F2; choose one, or neither.
- **Review:** superseded by F2, which the user chose (2026-12-16).

### B2. Locomotion as step 5 of the start path
- **Why:** it is Beer's own worked example of the framework (1995, section 4) and already has the coupled-system figure, the
  reflexive, central and mixed controllers, computational neuroethology and "evolve, then explain". The branches would then
  begin after the page that makes his central claim.
- **How:** the start path is derived as the root and each only child (`startPath` in `src/ui/explore/tree/layout.ts`), so the
  other CTRNN branches would list `walker` first in `requires` (keeping `ctrnn` as a second entry where it matters), and
  Modulated walking stays under Locomotion. Update `tests/exploreTree.test.ts` (path, columns, marks) and `docs/explorables.md`.
  Superseded if D3 declares the start path explicitly.
- **Cost:** the other branches would nominally "build on" Locomotion; defensible, since it introduces the method.
- **Beer (2023):** taken in by F1, where Locomotion opens the brain, body and world chapter. If F1 is rejected, this item
  stands on its own.
- **Review:** taken in by F1 (2026-12-16): Locomotion opens chapter 4, Brain, body and world.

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
- **Beer (2023):** the chapter headings in F1 would do this job.
- **Review:** taken in by F1 (2026-12-16): the chapter headings and claims do this job.

## C. Missing from the current scope

### C1. An explorable on the partial information decomposition (Williams & Beer 2010)
- **Proposal:** unique, redundant and synergistic information with copy, AND and XOR, the two-source lattice and I_min, then
  two neurons of the relational agent; placed before Two lenses, which it would feed. The math is already in
  `src/sim/analysis/information.ts`. Say that I_min was later criticized and other redundancy measures proposed: the field
  is still open.
- **Built as a draft (2026-12-17):** *Partial information* (`#/explore/pid`, PLAN row 44). It follows Two lenses on the map
  (requires `infodyn`) rather than preceding it, since its last section uses Two lenses' active agent; the gates, I_min,
  the lattices and the agent's synergy are computed and tested. Williams & Beer (2010) was not on hand at first; the user
  supplied it (arXiv:1004.2515) and it was read on 2026-12-17. The page had interaction information with the opposite sign
  (co-information); it now uses the paper's, I(S; A, B) − I(S; A) − I(S; B) = synergy − redundancy (Eq. 14), and its other
  claims about the paper (specific information, I_min, the four parts, the lattice and its Dedekind-number sizes) match.
- **Review:** _pending_

### C2. What the body contributes (Chiel & Beer 1997)
- **Proposal:** an aside on Locomotion with the four lines of evidence (body filters sensing and motor output; co-evolution and
  co-development match body and nervous system; body plan as constraint and opportunity; continuous feedback) and one example
  each.
- **Built as a draft (2026-12-17):** a page rather than an aside, *What the body contributes* (`#/explore/body`, PLAN row 48),
  second in chapter 4 after Locomotion. One small model per line of evidence, all the site's own illustrations: a muscle as
  a low-pass filter of a burst of pulses; the site's evolved walkers in legs with other swing ranges (every one walks slower
  at +-24 and +-36 degrees; longer legs or stronger muscles speed them all up, which the page says); a joint held by two
  spring-like muscles with an equilibrium point; and Locomotion's cut-sensor figure reused. The biology (crickets, canals,
  Hamburger, leech, lamprey, the jazz metaphor) is paraphrased from the paper.
- **Review:** _pending_

### C3. Open questions
- **Proposal:** a short panel (home or About) with the questions Beer (2000) and (1995, section 5.5) leave open, so the program
  reads as research in progress rather than settled doctrine.
- **Beer (2023):** section 5 names the three standing criticisms of the method (does it scale to more cognitive behavior,
  can we understand larger dynamical systems, does it make contact with experiment), and G2 lists the papers that make them and
  Beer's replies. The panel should give both sides.
- **Built as a draft (2026-12-17):** a page, *What the method can't do yet* (`#/explore/limits`, PLAN row 49), last in chapter
  8. One section per criticism, each with the critics' position and the reply: scaling (Clark & Toribio's
  representation-hungry problems, Edelman 2003; Beer 1996's minimally cognitive behaviour, Beer 2003b by title), understanding
  larger systems (Beer 2006 on why the drawings stop at three neurons, active subcircuits, information theory), and contact
  with experiment (Webb 2009; Beer & Williams 2009 by title; the connectome-based klinotaxis models and the
  braking experiments). The one live piece is a scaling problem made concrete: random CTRNNs fill up with saturated neurons as
  they grow while center-crossing ones resist it (after Beer 2006; the sampling and criteria are the site's own). Not on hand:
  Clark & Toribio, Edelman, Beer 2003b and Beer & Williams 2009, so those are cited by title and the page says so.
  Webb (2009) was at first read only in its abstract; the user supplied the author's preprint, read on 2026-12-17. The
  page's claims about her held, but it left out that her argument concerns animats meant to tell us about biology, that she
  does not object to simplification, her answer to Beer's (2003) frictionless planes (an idealization needs a real target),
  and her alternative of simplified models of real animals; the page now gives them. Clark & Toribio's term is as Beer
  quotes it (1996, 2021); Edelman's view is his title. The user's links for Clark & Toribio (typeset.io, refused) and
  Edelman (his archive page, unreachable) did not give the papers.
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
- **Built as a draft (2026-12-17):** *Braking by time to contact* (`#/explore/braking`, PLAN row 47), in chapter 4 after
  Klinotaxis, building on Ashby part 1. Tau as image size over growth (an Aside notes the visual-angle version), tau-dot and
  its critical value -1/2 under constant braking, holding tau-dot with limited brakes, and a driver of the site's own that
  brakes from the image alone across five starts. The evolved-driver section paraphrases Kadihasanoglu, Beer & Bingham's
  2015 abstract only (read through crossref; the papers themselves were not on hand, and the 2017 and 2021 papers are cited
  by title). No braking lab yet, so no lab tag.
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
- **Review:** the user asked (2026-12-16) for these to be built soon, as chapter 3, *Life and what behaviour is for*, now
  that the homeostasis pages have moved to the Adaptivity chapter, and supplied Varela, Maturana & Uribe (1974) and Beer
  (2014) to start from. Built: *Autopoiesis in the Game of Life* (`#/explore/glider`, after Beer 2004, 2014 and 2015; PLAN row
  40). Built as a draft (2026-12-17), awaiting review: *A factory that makes itself* (`#/explore/factory`, the 1974 model
  with McMullin's missing rule and two choices of ours, all listed on the page; PLAN row 42) and *Precarious and viable*
  (`#/explore/viability`, after Beer & Di Paolo 2023, McShaffrey & Beer 2023 and Beer, McShaffrey & Gaul 2024; PLAN row 43).
  The chapter has no planned pages left.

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
- **Beer (2023):** F1 is a worked version of option 2, with chapters in the order of Beer's argument.
- **Review:** done through F1 (2026-12-16): chapters in the order of the essay (option 2).

## E. Reading still to do

1. **Beer's latest statements of the program.** Read 2026-12-16: Beer (2023), "On the proper treatment of dynamics in
   cognitive science" (section F), and Beer (2021), "Some historical context for minimal cognition", *Adaptive Behavior*
   29(1):89–92 (notes on A1, A3, A6, A8). Still to read: Beer (2020), "Lost in words", *Adaptive Behavior* 28(1):19–21; Beer
   (1995b), "Computational and dynamical languages for autonomous agents", the companion of the 1995 paper in *Mind as Motion*;
   Beer (1998), his commentary on van Gelder; Beer (2003b), "Arches and stones in cognitive architecture"; Beer & Williams
   (2009), "Animals and animats: why not both iguanas?".
2. **The 1990 book itself**, if a copy is at hand, to confirm what B1 and A3 say about where he started.
3. **The sources for each D candidate**, before choosing.
- **Review:** _pending_

## F. The site laid out as Beer's framework

**Source:** Beer, R. D. (2023), "On the proper treatment of dynamics in cognitive science", *Topics in Cognitive Science* 18
(2026): e12686, doi:10.1111/tops.12686; online in 2023, in an issue on the dynamical hypothesis three decades on. Open access
under CC BY-NC-ND: the site can link to it and paraphrase it, but shouldn't reproduce or adapt its text.

It is Beer's own short statement of the whole program. Its opening places Ashby, the renaissance of the 1990s and current work
in one line, and its framework is a sequence of claims, each illustrated by some existing pages and missing others. The proposal
is to make that sequence the site's outline.

### What the essay says (paraphrased)

- **Section 1, introduction.** Dynamical ideas about brain and mind go back at least to Ashby's *Design for a Brain*. They
  returned in force in the late 1980s and early 1990s across cognitive science, psychology, neuroscience, AI, robotics and
  philosophy (Beer, Elman, Kelso, Kugler and Turvey, Thelen and Smith, van Gelder and others), were gathered in Port and van
  Gelder's *Mind as Motion* (1995), were cast by van Gelder (1998) as a "Dynamical Hypothesis" that drew critics, and have kept
  growing since (Beer & Williams 2015; Chemero 2011; dynamic field theory; Spivey 2008; Warren 2006).
- **Section 2, five roles of dynamics.** (1) A phenomenon: change over time is everywhere and needs explaining. (2) Dynamical
  models: equations, usually studied by simulation. (3) Dynamical systems theory: the mathematics, from Poincaré, for systems
  whose equations can't be solved; anything with a state space, a set of times and an evolution rule qualifies, cellular
  automata and Turing machines included. (4) A framework and language: find the states, seen and hidden, and the laws that
  generate the observed patterns. Laws can be phenomenal, written at the level of the pattern (Kepler's ellipses; Kelso's order
  parameters for finger coordination) and so local in scope, or mechanistic, written over components whose interaction produces
  the pattern (Newton) and so able to cover a family of behaviors. (5) A literal hypothesis that cognitive systems *are*
  dynamical systems: Beer rejects it as confusing a system with the mathematics used to model it, and as making no testable
  prediction. Computation plays the same five roles; a computer is a dynamical system with extra structure; the only real
  dispute is which language serves research better.
- **Section 3, what "cognition" means.** The word names both a kind of behavior to explain and a supposed internal mechanism
  (computation over representations) that explains it. Where cognitive behavior begins is unclear across animals, more a matter
  of degree than of kind. The basic task is to understand the mechanisms of behavior, cognitive or not.
- **Section 4, the framework, in order:**
  1. *Life:* an organism is a self-supporting network of processes far from equilibrium that has to keep itself together
     (autopoiesis and enaction; biogenic approaches).
  2. *What cognition is for:* contributing to the behavior that keeps the organism going. Only action has consequences that
     selection can act on; this is not behaviorism.
  3. *The unit of analysis:* behavior is shaped by environment, body and the internal processes between them, so the minimal
     unit is the whole brain–body–environment system (situatedness, embodiment, neuroethology, ecological psychology, enaction).
  4. *Coupling:* a coupled system behaves differently from its parts in isolation, so behavior belongs to the whole; studying a
     part alone means studying the dynamics that inputs from the other parts can evoke in it.
  5. *Internal state, depth:* a purely reactive agent is a function from stimulus to action; internal state lets an agent use
     the regularities of its world. How much state sits between sensing and acting varies widely, needn't be neural (basal
     cognition: metabolic and genetic networks), and should match what the environment demands.
  6. *Internal state, timescales:* environments change on many timescales, so agents need dynamics on many. When timescales
     overlap, the state is always in transit toward shifting attractors, behaviors correspond at best to temporary partial
     attractors of the coupled system, and switching between actions, or learning, can't be cleanly separated from behavior.
  7. *Evolution and other agents:* evolution tunes internal dynamics to the environment's; agents are part of each other's
     environments, which drives an arms race. Memory, decision, prediction and learning get plain dynamical definitions.
  8. *Continuity:* human abilities are elaborations of simpler ones, so understanding the simplest cases first is the way in
     (minimally cognitive behavior; basal cognition).
- **Section 5, method.** The questions: what environments offer agents, what agents can do, across which scales, how behavior
  arises from coupling, how agents hold and switch between behaviors, the physiology underneath, and technology. Beer's own
  method: evolve brain–body–environment models of one behavior at a time, making agent, environment and coupling richer step by
  step, then analyze them with dynamical systems theory and, where it helps, information theory. Information processing,
  representation, prediction or inference can describe particular features of a dynamical agent in particular circumstances;
  the framework accommodates them without requiring them. He names the standing criticisms (scaling, understanding larger
  systems, contact with experiment) and says other methods should be explored too.

### F1. The home page and map as chapters in the essay's order
- **Proposal:** the home page tells the argument as a sequence of chapters, each with a heading, one sentence stating its claim,
  and its explorables beneath. Every explorable sits in one chapter; a prerequisite in an earlier chapter shows as a corner mark,
  as the Homeostat mark does now. Chapters listed in `homeMap` replace the derived start path (`startPath` in
  `src/ui/explore/tree/layout.ts`); this takes in B2, B4 and D3. The essay's sections 3 and 4.8 (what cognition is; continuity)
  go into the intro (F2) rather than an explorable.

| Chapter | Its claim, in one sentence on the page | Essay | On the site now | Candidates |
|---|---|---|---|---|
| 1. Where the ideas come from | Ashby treated a brain and its world as one dynamical system, and adaptation as staying within limits. | §1 | Adapting machines, Adaptation, The Homeostat | |
| 2. Dynamics as a language | A kind of model, a mathematics and a way of explaining, not a claim about what minds are. | §2 | CTRNNs, Two-neuron map | Phenomenal and mechanistic; a computer as a dynamical system (F4) |
| 3. Life and what behavior is for | An organism has to keep itself going, and behavior is how it does. | §4.1–2 | Neural homeostasis, Extended adaptation, Ultrastable CTRNNs | Autopoiesis, the Game of Life glider, precariousness, viability (D2) |
| 4. Brain, body and world | Behavior belongs to the coupled system, not to the brain. | §4.3–4 | Locomotion (opens the chapter), Modulated walking, Klinotaxis | What the body contributes (C2); braking by time to contact (D1) |
| 5. Internal state | What lies between sensing and acting lets an agent use the regularities of its world. | §4.5, 4.8 | Categorization, Out of sight (was Minimal cognition), Affordances, Relations | Reactive and dynamical agents (the orientation lab, Beer 1996); pointing; self and nonself (G1); internal state without neurons (G2) |
| 6. Many timescales | An agent needs dynamics as slow and as fast as its world's; switching and learning live there. | §4.6 | Associative learning, Wobble and reward | Action switching; sequential behavior and learning; associative learning circuits; several behaviors from one circuit (G1) |
| 7. Other agents | Each agent is part of the others' world. | §4.7 | Perceptual crossing | Referential communication (G1) |
| 8. Explaining what evolved | Take the models apart with dynamics and, where it helps, information, and say what the method can't do yet. | §5 | Two lenses | Partial information decomposition (C1); criticisms and open questions (C3) |

- **Prerequisites stay forward:** every existing page's `requires` points into the same or an earlier chapter (Ultrastable
  CTRNNs needs Two-neuron map and The Homeostat; Two lenses needs Categorization and Relations; and so on).
- **Choices for review:**
  - The homeostasis pages put a CTRNN in a robot body before Locomotion does. In chapter 3 they follow the essay's order; the
    alternative is a chapter on adaptivity after chapter 4.
  - Affordances is ecological (passability, after Gibson) but builds on Categorization, so it sits in chapter 5 unless its page
    is made to stand alone, when it could join braking in chapter 4.
  - Wobble and reward (Yoder et al. 2022) sits in chapter 6 as learning on a slow timescale.
  - Layout: chapters 1 and 2 as the numbered "start here" steps and the rest as chapter columns, or one column of chapters
    throughout; to be tried on a phone.
- **Touches:** `src/ui/explore/catalog.ts` (`homeMap` chapters), `src/ui/explore/tree/layout.ts`, `ExploreTree.tsx`, `tree.css`,
  `src/ui/explore/ExploreHome.tsx`, `tests/exploreTree.test.ts`, `docs/explorables.md`.
- **Review:** accepted and live (2026-12-16), with the chapters and placements in the table above. Homeostasis pages
  decided the same day: a ninth chapter, *Adaptivity*, after Brain, body and world, following Di Paolo (2005, "Autopoiesis,
  adaptivity, teleology, agency", *Phenomenology and the Cognitive Sciences* 4:429–452), which separates being alive from
  adaptivity; chapter 3 keeps what life is and shows its planned pages until they are built, which the user wants soon.
  Still open: Affordances in chapter 4 or 5, and column or row order on wide screens.

### F2. An intro that follows the essay's opening (alternative to the B1 draft)
- *Heading:* Brain, body and world, one idea at a time
- *First paragraph:* Dynamical ideas about brains and behavior go back at least to W. Ross Ashby's *Design for a Brain*, and
  returned in force in the late 1980s and 1990s across psychology, neuroscience, robotics and philosophy. Randall Beer has spent
  the decades since building them into a framework for understanding behavior, cognitive or otherwise.
- *Second paragraph:* In outline: a living thing has to keep itself going, and behavior is how it does so. Behavior belongs to
  the coupled system of nervous system, body and environment, not to the brain alone. Internal state, deep and spread over many
  timescales, lets an agent use the regularities of its world; memory, decisions and learning come from there. And the most
  sophisticated abilities are elaborations of simpler ones, so start with the simplest.
- *Third paragraph:* The framework joins dynamical systems theory with situated and embodied cognition, ecological psychology,
  enaction, neuroethology, artificial life and biogenic approaches. Its method is the one these pages follow: build small
  brain–body–environment models one behavior at a time, evolve them, then take them apart with the mathematics of dynamics and,
  where it helps, information theory. The chapters below follow his argument in order.
- **Review:** accepted and live (2026-12-16), as drafted.

### F3. Labs grouped by the same chapters
- **Proposal:** the Labs page lists labs under the chapter headings (with year and papers, as now), so a reader can move between
  an explorable and its lab within one part of the argument:
  - 2: Small CTRNNs: oscillation and center-crossing.
  - 3: none yet (autopoiesis lab candidates in D2).
  - 4: Model CPGs for walking; Klinotaxis in *C. elegans*; the braking candidate (D1).
  - 5: Visually guided orientation: reactive and dynamical agents; Short-term memory; Selective attention; Perceiving size and
    affordances; Active categorical perception; Relational categorization.
  - 6: Associative learning on a continuum.
  - 7: Perceptual crossing.
  - 8: Information processing and dynamics.
- **Touches:** `src/ui/labs/catalog.ts`, `src/ui/labs/LabsPage.tsx`.
- **Review:** _pending_

### F4. New explorables for chapter 2
- **Phenomenal and mechanistic explanation.** Kelso's finger coordination: a law for relative phase alone (Haken, Kelso & Bunz
  1985, *Biological Cybernetics* 51:347–356; Kelso 1995) predicts the switch from anti-phase to in-phase as the tempo rises, and
  only that. Beside it, a small CTRNN with two outputs whose own dynamics produce the same switch and also behaviors the phase law
  doesn't cover: Beer's local and global scope (2023, section 2; Zednik 2011). The CTRNN would be the site's own illustration,
  evolved and checked here, not a model from Beer's papers, and the page must say so.
- **Built as a draft (2026-12-17):** *Phenomenal and mechanistic laws* (`#/explore/laws`, PLAN row 46). Instead of an evolved
  CTRNN, the mechanistic level is HKB's own: two coupled nonlinear oscillators of the van der Pol / Rayleigh kind, which keeps
  the page on a published model; the parameter values, the small random kicks and the averaging that turns the pair into the
  phase law are the site's own and the page says so. It opens with the essay's Kepler and Newton example. The scope point is
  made with detuning, which shifts and then unlocks the phase while the oscillators stay the same. HKB 1985 itself was not on
  hand: its oscillator equations are as remembered and checked only for consistency (the averaged law has the HKB form and
  predicts the simulated switch within 2%); Kelso (2010, open access) was read for the potential, b/a as the control parameter,
  hysteresis and critical fluctuations.
- **A computer is a dynamical system too.** A short page or a section: a finite-state machine, or the Game of Life, drawn as a
  state space with an evolution rule, to show that "dynamical or computational" is a choice of description (2023, section 2;
  Beer 1995b). The Game of Life would lead on to the glider in chapter 3.
- **Built as a draft (2026-12-17):** *A computer as a dynamical system* (`#/explore/computer`, PLAN row 45), with the essay's
  own examples instead of a finite-state machine: Euclid's algorithm as an iterated map (Beer's "iterated map over the
  integers" with an input, a stopping condition and an output), Newton's method studied as dynamics (Campos, Canela & Vindel
  2022) and the logistic map read as symbols (Hao & Zheng 2018). Life appears only as the pointer to chapter 3. Beer 1995b
  (in *Mind as Motion*) was not on hand and is not cited.
- **Review:** _pending_

## G. Works Beer (2023) names that the site lacks

### G1. Beer's own models
Section 5 lists the behaviors he has evolved models of. On the site: locomotion, chemotaxis (through Izquierdo's klinotaxis
model), visually guided catching and object discrimination, perceiving passability, short-term memory, selective attention,
associative learning (Izquierdo, Harvey & Beer 2008) and relational categorization. Missing (lab candidates, and explorables
where one carries a chapter's idea):
- **Reactive and dynamical agents (built as a draft, 2026-12-17):** *Reactive and dynamical agents* (`#/explore/reactive`, PLAN
  row 50), after Out of sight in chapter 5. Out of sight already shows the behaviour, so this page opens the circuits: the
  chase as in Beer's Figure 3b, the agents' eyes closed mid-chase (the reactive speed halves in about a time unit, the
  dynamical in about 8), the dynamical agent's motor pair in the dark as a two-neuron circuit whose slow direction is the
  speed (mutual inhibition), a scrub of the cross weight through the pitchfork at about -5.96 that latches the memory, and a
  second world where objects bounce off the walls, in which the reactive agent does best: memory as a bet on the world,
  with Beer 2023's depth and width of internal state. The agents are the site's orientation presets; the analysis and the
  bouncing world are the site's own.
- **Pointing:** Beer (1996), *From Animals to Animats 4*, pp. 421–429, section 6 (already listed as remaining in `docs/PLAN.md`).
  **Built as a draft (2026-12-17):** *Seeing between the rays* (`#/explore/pointing`, PLAN row 51), in chapter 5 after
  Reactive and dynamical agents. A new model in `src/sim/agents/minimal/pointing.ts` follows section 6 (18 parameters, five
  rays, arm of length 45, objects at arm's length, Beer's near-optimal ray bias -9.1 and gain 15), with this site's
  assumptions listed there. One departure: agents scored on the arm's angle at time 20, as in the paper, learned to time a
  moving arm (one ran away from an unstable balance and passed the target as the trial ended), so these are scored over the
  last 10 of 30 time units. The page: what a ray reports for a given bias and gain; binary rays point at 8 angles (mean
  error about 2 degrees), graded rays to about 0.2 degrees (Beer's best: 0.05); tuning curves across rays; the arm resting
  where the steady drive on it is zero; and the graded code failing for objects 5 units nearer or farther (a bet on
  arm's length, which ties it to the chapter's claim). No lab yet.
- **Self and nonself:** Slocum, Downey & Beer (2000), section 4: an agent swings an arm with an opaque hand while objects fall,
  and has to tell what it controls from what it doesn't (also listed as remaining).
  **Built as a draft (2026-12-17):** *Telling your hand from the world* (`#/explore/selfnonself`, PLAN row 53), in chapter 5
  after Seeing between the rays. A new model in `src/sim/agents/minimal/selfnonself.ts` follows section 4 (7 rays over 45°,
  arm 25 with an opaque hand of 5, arm sensors reading 0.1 to 0.9, arm gain 0.15), with assumptions listed there (71
  parameters where the paper has 74; the arm starts at an edge of vision, as in its Figure 7). Twelve agents evolved with
  the paper's search settings. The page reproduces the paper's two lesions for all twelve (arm sensors cut: the arm swings
  out of view; hand transparent: little change) and adds a test of its own, the hand's image mirrored to where the arm
  isn't, which throws 8 of 12 agents: they discount the image where they feel the hand rather than ignoring hand-like
  images. No lab yet.
- **Sequential behavior and learning:** Yamauchi & Beer (1994), *Adaptive Behavior* 2:219–246; Beer (2021) places it right after
  the first evolved walkers and chemotaxis.
  **Built as a draft (2026-12-17):** *Sequences without a clock* (`#/explore/sequence`, PLAN row 52), first in chapter 6
  (Many timescales). Circuits are this site's own, evolved on the paper's tasks (Euler step 1, its parameter ranges) with
  TSearch. A three-neuron toggle answers 1, 0, 1, 0 to identical triggers: two resting states with the trigger off, one with
  it on, and it switches both ways only for triggers 9 to 25 steps long (the paper's SG1 mechanism). Two learners with a
  reward input: one learns once and never changes its mind (the paper's critical period, stricter here); one keeps learning
  because, left alone, it oscillates (period about 144 steps) and rewards hold it at one end (the paper's SL2 limit cycle).
  A late reward teaches the one-time learner the wrong answer for good, which ties it to the chapter's claim. Not covered:
  two-bit and three-bit learning, and the composite ten-neuron circuits. The reward's formula was not fully legible in the
  copy on hand; here it is 1 minus the mean error during the trigger.
- **Associative learning in evolved circuits:** Phattanasri, Chiel & Beer (2007), *Adaptive Behavior* 15:377–396, the step
  before Izquierdo et al. (2008).
- **Action switching:** Agmon & Beer (2014), *Adaptive Behavior* 22:3–20, the essay's example of switching that can't be
  separated from behavior when timescales overlap (chapter 6).
- **Referential communication:** Williams, Beer & Gasser (2008b), *Artificial Life XI*, pp. 702–709 (chapter 7).
  Built as a draft on 2026-12-18 (`#/explore/referential`, PLAN row 55) from the paper the user supplied, in chapter 8
  (Other agents) after perceptual crossing. The page presents the paper's coordinated-behaviour view of communication
  (traced in the paper to Maturana) against the information-transmission view, and its three behavioural marks of
  referential communication, as the paper's. The site's pairs, evolved with less search, reproduce shepherding, sit and
  wait, and the two-crossing exchange, but only one four-target pair shows the paper's staircase; the page says so and
  lets the reader compare pairs. The test of cutting the agents' contact part way is the site's own and labelled so.
- **Several behaviors from one circuit:** Williams & Beer (2013), ECAL, pp. 268–275; an explorable candidate for how one circuit holds and switches behaviors through feedback from its world
  (chapter 6).
  Built as a draft on 2026-12-17 (`#/explore/onecircuit`, PLAN row 54) from the paper the user supplied. The site's agent
  reproduces the paper's main findings (distinct behaviours, playback fails, removal hurts until late, most switches tolerated)
  but not two details: here walking only is the odd behaviour out, and there is no late cost to leaving wheels only. The page
  states both. The relational categorization lab used to cite this paper too, because the
  Python it ports does; the paper has no relational task (only the same body), so on the user's decision (2026-12-17) the
  lab, the About page and the port's comments now cite Williams, Beer & Gasser (2008) alone.
- New bodies follow CLAUDE.md "Adding an agent": a port with C++ fixtures where Beer's code has the agent, otherwise a
  reimplementation from the paper with its gaps documented.
- **Review:** _pending_

### G2. Works the framework rests on
For intros, asides and `Sources`; the bracketed number is the chapter that would cite each.
- **History** [1, 2]: Port & van Gelder (1995), *Mind as Motion*; van Gelder (1998), "The dynamical hypothesis in cognitive
  science", *Behavioral and Brain Sciences* 21:615–628, with Beer's (1998) commentary; Beer (1995b), "Computational and dynamical
  languages for autonomous agents", in *Mind as Motion*, pp. 121–147.
- **Phenomenal laws** [2]: Haken (1983), *Synergetics*; Schöner & Kelso (1988), *Science* 239:1513–1520; Kelso (1995), *Dynamic
  Patterns*; Zednik (2011), "The nature of dynamical explanation", *Philosophy of Science* 78:238–263.
- **Development and fields** [5, 6]: Thelen & Smith (1994), *A Dynamic Systems Approach to the Development of Cognition and
  Action*; Thelen, Schöner, Scheier & Smith (2001), the dynamic field model of the A-not-B error, *Behavioral and Brain Sciences*
  24(1) (one of Beer's three examples in 2000); Schöner, Spencer et al. (2016), *Dynamic Thinking*.
- **Ecological** [4]: Kugler & Turvey (1987), *Information, Natural Law, and the Self-Assembly of Rhythmic Movement*; Warren
  (2006), "The dynamics of perception and action", *Psychological Review* 113:358–389; Chemero (2011), *Radical Embodied
  Cognitive Science*.
- **Life and enaction** [3]: Maturana & Varela (1980), *Autopoiesis and Cognition*; Varela, Thompson & Rosch (1991), *The
  Embodied Mind*; Thompson (2007), *Mind in Life*; Beer & Di Paolo (2023).
- **Biogenic and basal cognition** [3, 5]: Lyon (2006), "The biogenic approach to cognition", *Cognitive Processing* 7:11–29;
  Keijzer (2021), *Synthese* 198:S137–S157; Lyon, Keijzer, Arendt & Levin (2021), *Phil. Trans. R. Soc. B* 376:20190750;
  Levin, Keijzer, Lyon & Arendt (2021), *Phil. Trans. R. Soc. B* 376:20200458. Candidate: a page on internal state without
  neurons (chapter 5); it lies outside Beer's own models, so it needs sources of its own.
- **Behavior first** [intro]: Krakauer, Ghazanfar, Gomez-Marin, MacIver & Poeppel (2017), "Neuroscience needs behavior",
  *Neuron* 93:480–490; Barrett (2012) on why this isn't behaviorism.
- **Criticisms and replies** [8, C3]: Clark & Toribio (1994), *Synthese* 101:401–431; Edelman (2003), *Adaptive Behavior*
  11:273–275; Webb (2009), "Animals versus animats", *Adaptive Behavior* 17:269–286; Beer (1996); Beer (2003b), "Arches and
  stones in cognitive architecture", *Adaptive Behavior* 11:299–305; Beer & Williams (2009), "Animals and animats: why not both
  iguanas?", *Adaptive Behavior* 17:296–302.
- **Dynamics in language-like tasks** [2, optional]: Elman (1990), "Finding structure in time", *Cognitive Science* 14:179–211;
  Pollack (1991), *Machine Learning* 7:227–252.
- **Review:** _pending_

## H. Beer's handbook chapter (2014), read 2026-12-28

Beer, "Dynamical systems and embedded cognition", chapter 6 of *The Cambridge Handbook of Artificial Intelligence* (pp. 129-149),
supplied by the user and read in full. It gives the history of three separate threads (situated activity, embodiment,
dynamics), then joins them in his "situated, embodied, dynamical" (SED) framework of three postulates: brain, body and
environment are dynamical systems; they are coupled; and the agent has to stay viable. Nothing here is built.

**Agrees with the site:** behavior as a property of the whole coupled system (home page, Evolved locomotion, What the body
contributes); reactive agents as functions of what they sense, against agents with internal state (Reactive and dynamical
agents); dynamics as a framework rather than a claim about what minds are, and no mathematical divide between computation and
dynamics (chapter 2, Is the brain a computer?); viability before cognition (chapter 3); evolution as a way to assume less, with
the analysis as the point (Evolved, not designed; What the method can't do yet).

### H1. Representation: a skeptic, not an opponent
- **Where:** Categorization, sections 1 and 7; Minimally cognitive behavior, the closing paragraph on representation.
- **Issue:** the chapter calls his position representational skepticism and says outright that it is not
  anti-representationalism: whether an internal state represents is an empirical question, to be settled for a stated
  definition. The pages quote only his negative findings, so a reader would take him for an opponent.
- **Proposal:** build A6 as it stands, with this chapter as the clearest source for it.
- **Review:** accepted 2026-12-28. Built: Categorization sections 1 and 9 and the closing of Minimally cognitive behavior now give the skeptic’s position and the empirical framing, citing Beer (2014).

### H2. Transients: the missing open problem
- **Where:** What the method can't do yet, section 3.
- **Issue:** the chapter ends on a technical gap the page leaves out. To ask what one component contributes, you cut the loop
  and study that component driven by changing inputs, but the mathematics is best developed for systems left alone.
- **Proposal:** a short section there, pointing to pages that already follow transients (Categorization) and to the
  timescale page now being built, which draws a driven circuit's path over the equilibria of the undriven one.
- **Review:** accepted 2026-12-28. Built: section 4 of What the method can’t do yet (“Systems that never settle”), with a pushed neuron and four lines of work since (Ashwin et al. 2017; Ceni et al. 2020; Koch et al. 2024; Galgali et al. 2023).

### H3. Three frameworks, not two
- **Where:** Is the brain a computer?; What the method can't do yet, section 5.
- **Issue:** the chapter sets computationalism, connectionism and SED side by side as frameworks (vocabularies and styles of
  explanation, not falsifiable theories) and expects all three to be needed. Connectionism is hardly mentioned on the site.
- **Proposal:** a paragraph on the first page. The neural reuse page (Benson et al. 2020), whose network is feed-forward,
  is a natural place to show the difference.
- **Review:** _pending_

### H4. Earlier machines, and the situated thread
- **Issue:** the home page names situated cognition but no page shows where it came from. Missing: Grey Walter's tortoises
  (1953), Braitenberg's vehicles (1984), Agre and Chapman's Pengi, and most of Brooks. Phenomenology (Heidegger,
  Merleau-Ponty) is absent too.
- **Proposal:** one page on Braitenberg's vehicles in *Where the ideas come from*: simple wiring, rich behavior, and the
  temptation to explain it by what is inside. It would lead into *Reactive and dynamical agents*.
- **Review:** _pending_

### H5. The extended mind and stigmergy
- **Issue:** agents that reorganize their world to make their own task easier are absent. The site's worlds act on agents,
  and other agents do, but no agent leaves a lasting mark.
- **Proposal:** optional. It lies outside Beer's own models and he calls the extended mind controversial; a page would need
  its own sources.
- **Review:** _pending_

### H6. Studies it cites that would suit the site
Judged from abstracts, or from the title where marked; none has been read.
- **Di Paolo (2000)**, "Behavioral coordination, structural congruence and entrainment in a simulation of acoustically coupled
  agents", *Adaptive Behavior* 8 (doi 10.1177/105971230000800103, closed). Two agents find each other by sound and fall into
  something like turn-taking. *Other agents*, beside the timescale page. **First choice.**
- **Vickerstaff & Di Paolo (2005)**, "Evolving neural models of path integration", *Journal of Experimental Biology* 208
  (doi 10.1242/jeb.01772, free to read). An evolved network that finds its way home as desert ants do, errors included.
  *Internal state*. **Second choice.**
- **Ward & Ward (2006)**, "Cognitive conflict without explicit conflict monitoring in a dynamical agent", *Neural Networks* 19
  (doi 10.1016/j.neunet.2006.08.003, closed; title only). *Internal state*, after Minimally cognitive behavior.
- **Di Paolo & Harvey (2003)**, "Decisions and noise", *Adaptive Behavior* 11 (doi 10.1177/1059712303114007, closed; title only).
  Perhaps a section on Categorization: the site's agents run without noise.
- **Review:** _pending_

## Drafts audit (2026-12-17)

At the user's request, every overnight draft was checked for whether the page itself (not only these notes) says where it
departs from its sources and which sources were not read. Added on the pages: Laws (HKB 1985 not on hand; the oscillator
equations from secondary accounts), Braking (Lee 1976 not on hand; only the 2015 Kadihasanoglu abstract read; 2017 and
2021 by title), Factory (McMullin 2004 not on hand; his rule as Beer 2024 describes it), Pointing (its assumptions, which
were only in the model file, now in a "This site's choices" aside), Sequence (the paper's five-neuron toggles; its
three-bit generator and two-bit learners not covered), Computer (Campos et al. and Hao & Zheng listed only because Beer
cites them). Laws and Partial information now also name the cited works not on hand (Zednik 2011; Harder et al. 2013;
Bertschinger et al. 2014). Partial information was corrected against the paper (above). The other pages (Viability, Body, Limits,
Reactive, Self and nonself) already said so.

## Papers supplied by the user (2026-12-17)

The user sent links for the works the drafts had not read. Fetched and read (text in the main checkout's gitignored
`reference/papers/`): Haken, Kelso & Bunz 1985 (FAU repository, Haskins SR-81 preprint), McMullin 2004 (author's copy),
Webb 2009 (author's preprint), Harder, Salge & Polani 2013 and Bertschinger et al. 2014 (arXiv), and the ECAL 2017
abstract of Kadihasanoglu, Beer & Bingham (conference programme page). Each page was checked against them:

- **Laws:** HKB 1985 contains the potential, b/a falling with tempo, hysteresis, the hybrid oscillator, the derivative
  coupling and the averaging, which the page had credited to Kelso 2010 or to the site; it now credits them. The site's
  averaged coefficients match HKB's once their amplitude (half the swing) is converted. Departures now stated: van der Pol
  term and beta 0.6 (HKB: Rayleigh only, beta 0.2, with which anti-phase blows up below a tempo of about 1.17, now a test),
  phase-level noise, detuning. Critical fluctuations and slowing down are only named as future work in HKB and follow
  Kelso 2010. The metronome (not in HKB) is gone; the in-phase definition is mirror movement, as HKB define it.
- **Factory:** the story is corrected against McMullin (two other reimplementations failed too; premature bonding also
  clogged the cell; Varela's papers held a listing of a version of the FORTRAN IV program; McMullin and Varela found the
  rule). McMullin's wording of the rule (free links near the membrane or any chain may not bond to each other) is broader
  than Beer 2024's (doubly bonded link), which the model follows; the page says so. The model's inhibition now applies to
  both free links, as both accounts imply (it had checked only the moving one); the tests were re-measured (repair after
  two breaks now a median of about 20 steps, the page says so). McMullin's individuation argument (adjacent cells merge,
  so the 1974 cell may not be properly autopoietic) is added to "Is it autopoietic?".
- **Limits:** see the item above (Webb read in full; Clark & Toribio and Edelman links did not give the papers).
- **Partial information:** Not settled now says how Harder's and Bertschinger's measures work, that both give the two-bit
  copy no redundancy (computed by the site from the copy property and tested), that they agree with I_min on XOR, AND and
  RdnXor (from their tables), that AND's redundancy is disputed, and that both are bivariate, with Bertschinger et al.
  reporting the copy property incompatible with a nonnegative lattice for more sources. Griffith noted the problem first.
- **Braking:** the 2017 abstract is now summarized (five optical variables at once; best agent used proportional rate
  alone, worst mainly tau-dot); the Limits page's "alongside experiments with people" became "on a task taken from
  experiments with people".
- **Not obtained:** Zednik 2011 (archive's firewall refused automated requests), Kadihasanoglu 2015 (server's certificate
  failed verification), ECAL 2017 full text and Kelso 1984 (bot checks), Clark & Toribio 1994 (refused), Edelman 2003
  (server unreachable), Lee 1976 and Williams, Beer & Gasser 2008b (ResearchGate and Academia need a login), and the
  paywalled Agmon & Beer 2014, Beer 2003b, Beer & Williams 2009, Kadihasanoglu 2021 and Beer 1995. The pages keep saying
  these were not on hand. (Several came in a second batch; see below.)

**Second batch (2026-12-18).** The user downloaded and supplied Lee 1976 (journal scan, read as page images), Zednik 2011,
Clark & Toribio 1994 (authors' manuscript), the full ECAL 2017 paper of Kadihasanoglu, Beer & Bingham, and Williams, Beer
& Gasser 2008b (now the source of the Referential communication page). Checked:

- **Braking (Lee 1976, Kadihasanoglu 2017):** tau gives time to contact only if the closing speed holds; holding tau-dot
  from −½ up toward 0 ends with speed and distance reaching zero together (at exactly 0 the car never arrives), higher
  values brake harder at first and take longer; Lee's start-braking rule (a tau margin) and his warning about following a
  braking vehicle, which the figures leave out and the page now says; Lee tested his theory on one driver's stops (Spurr
  1969). The 2017 drivers: small CTRNNs evolved over many distances, speeds and sizes with a jerk penalty; the
  proportional-rate driver stopped well most often (not the highest fitness); the tau-dot driver did worst, since tau-dot
  does not say when to start. New test for the hold claims. The 2015 paper is still read only as its abstract.
- **Laws (Zednik 2011):** Zednik contrasts covering-law with mechanistic explanation (not "phenomenal"/"mechanistic",
  which are Beer's words), takes Newton's gravitation as his model covering law, reads the HKB law as a covering law, notes
  a phase law cannot fix its own scope, and gives Beer's (2003) categorizing agent as a mechanistic dynamical
  explanation. The page no longer credits him with Beer's terms, and adds these points.
- **Limits (Clark & Toribio 1994):** their targets (Brooks's robots, Beer's leg controllers, van Gelder's governor);
  "representation-hungry" defined by both of their conditions (absent or counterfactual states, and properties with
  unruly physical signs) and including everyday perception; their claim is that such models solve problems that are not
  representation-hungry, so they cannot carry a general anti-representationalism (they do not say representation-free
  solutions are impossible). The summary bullet had overstated it.
- **Still not obtained:** Kadihasanoglu 2015 and 2021, Edelman 2003, Kelso 1984, Agmon & Beer 2014 (so Action switching
  stays unbuilt), Beer 2003b, Beer & Williams 2009, Beer 1995.

### G3. Gaps from the essay, second pass (2026-12-21)
- **Short-term memory and selective attention:** already shown by *Out of sight* (Slocum et al. 2000, §§5–6). Added a
  section, *Rare trials*, with Goldenberg, Garcowski & Beer's (2004) task analysis: subproblems of very different
  frequency, the rare "unseen passing" trials their best agent failed, and the fixed "carry on" trick. Numbers are the
  paper's, stated as such.
- **Associative learning in evolved circuits:** Phattanasri, Chiel & Beer (2007) added to the *Learning* page as two
  sections: the four strategy classes of their task analysis, played as rules (`src/sim/analysis/edibility.ts`, tested), with
  a goal to find the world where only association pays; and their plastic circuits (results reported, not reproduced).
- **Dynamic field theory and development (A-not-B):** papers on hand: Smith, Thelen, Titzer & McLin (1999, *Psychological
  Review* 106:235–260; the user supplied it) for the phenomenon and experiments, and Dineva & Schöner (2018, *Connection
  Science* 30(1):53–80, open access) for the field model's equations. Thelen et al. (2001, BBS) is paywalled. Built as a
  draft (2026-12-22): *Reaching where you reached before* (`#/explore/anotb`), in chapter 2 after the phenomenal-laws page,
  since Beer (2000) used it as one of three examples of a dynamical explanation (PLAN row 56). Moved to Many
  timescales on 2026-12-30 at the user's request: a fast decision on a slow memory of past reaches.
- **Review:** _pending_
