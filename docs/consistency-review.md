# Consistency review of the explorables (2026-12-23)

**Status (2026-12-23):** the author chose American spelling and asked for everything here to be fixed and for the three "strong fits" in
section E to be built. Sections A, B, C and the bugs, broken rules and test gaps in D are done; the style decisions are now rules in
`docs/explorables.md`. Of the repetition in D, the frame loop of the falling-object figures, the trial player, the waiting box and the grid
cells are shared now; the Play/Pause buttons, option buttons, plot frames, number formats and the two slider styles are still repeated.

All 35 pages were read in full, with their code. ✔ marks what was checked a second
time against the source, a paper on hand or the stored data; the rest was found and checked once. File paths are under `src/ui/explore/`.

## A. Decisions for the author

1. **Spelling.** ✔ Two dialects. American: catch, ctrnn, ctrnn2, guided, learning, minimal, neuromod, pce, relcat, rlctrnn, scent, walker
   (the first pages), and the labs. British: the Ashby pages, anotb, body, braking, computer, factory, glider, homeostatic, laws, limits,
   onecircuit, pointing, referential, selfnonself, sequence, viability (the later ones), and most of the home page and catalog.
   Glider and limits mix both ("behaviour" with "organization", "program", "gray").
   *Recommended: American throughout, as in Beer's papers, the labs and the code; quotations and titles keep their own spelling.*
2. **Quotation marks and apostrophes.** ✔ Straight in the early pages and the adaptivity pages, curly in most later ones.
   *Recommended: curly everywhere, by script.*
3. **Endings.** ✔ Fifteen pages end on a sandbox ("Your turn"), thirteen on a summary ("What you built"), one on "What changed?", and six in
   their own way (Ashby 1 to 3, Extended, Ultrastability, Two lenses). In several "What you built" pages the section and the box in it carry
   the same heading.
   *Recommended: every page ends with a summary headed "What you built"; a sandbox, where there is one, comes just before it.*
4. **Voice.** Early pages say "ours" and "we", later ones "this site's". Departures from a paper are told in an aside in the text, in a
   "This site's choices" aside, or in Sources. *Recommended: "this site's", and always a "This site's choices" aside.*
5. **One word per idea.** The same thing is called *state of equilibrium* (Ashby), *equilibrium* or *resting state* (ctrnn), *fixed point*
   (computer), *rest point* (reactive, pointing) and *resting place* (learning). *Attractor* is used on computer and laws but defined on
   no page before them ✔. Walker and Neuromod say a neuron "would come to rest" at an unstable one.
   *Recommended: "equilibrium" for all, "resting state" for stable ones, "attractor" defined in CTRNN section 6, and one sentence tying
   these to Ashby's words.*

## B. Wrong statements to fix

| Page | Says | Problem | Fix |
|---|---|---|---|
| ctrnn2 `MapsExplorable:92` ✔ | eleven portraits, by the number of equilibria and whether there is a limit cycle | those two give eight; Beer (1995) also separates arrangements (3a, 3b, 5a–c) | add "how they are arranged" |
| neuromod `:78`, `:160` ✔ | the MPG walks down to about 0.55; later, across the whole range from 0.5 | contradiction; the second is right | only the 1-neuron RPG stops near 0.52 |
| neuromod `:85` ✔ | "reproduces both numbers", but takes one step at M = 1.1 where the paper says not a single one | not quite reproduced | say so |
| homeostatic `:390` | the T = 800 robot keeps its neurons in bounds whatever happens | other sections of the page show it drifting, about 70% in bounds | cut or qualify |
| homeostatic `:329` | "none at 1,000" | earlier, the same robot recovers in 3 of 10 at 1,000 (other seeds) | say these are new trials |
| homeostatic `:398` | small random steps, "as the uniselectors did" | uniselectors jump; that is the contrast | "where the uniselectors jumped" |
| homeostatic `:411` ✔ | the twenty robots "did the same"; the swap broke 15 | 5 were not broken; one of the 15 had never settled | "most"; 14 of the 19 that settled |
| homeostatic `:304` | "never without plasticity" | true only of the robots shown | limit the claim |
| ultrastable `:308` ✔ | split into three things and evolved for each | the paper has two fitness functions, then both at once | "two of the three" |
| limits `:71` ✔ | "the pages in chapters 5 to 7" | chapters were renumbered | name the chapters |
| limits `:25` ✔ | "Every page on this site uses one method" | about a dozen pages evolve nothing (it is the sentence after the new opening question) | "Most agents here" |
| limits `:127` ✔ | the connectome-constrained model is behind the Klinotaxis page | that page says its circuit is the simpler, earlier one | say so |
| learning `:55` ✔ | Yamauchi & Beer's landmark learning, citing the *sequence* paper | landmark learning is their other 1994 paper (doi 10.7551/mitpress/3117.003.0057) | add it; link the Sequences page |
| learning `:163`, `:171` ✔ | "as in the other explorables", states that matter are not resting places; the others close the loop | false for Sequences, the page just before | name the pages meant |
| rlctrnn `:33` ✔ | "Every circuit on this site so far was found by evolution" | the CTRNN pages build theirs by hand, and two pages before it already learn | re-aim the question: can a CTRNN find its *own weights*? |
| rlctrnn `:50`, `:216` ✔ | gradient methods can't train CTRNNs | they can and do (backpropagation through time) | drop, or give the paper's reason as the paper's |
| rlctrnn `:264` ✔ | reward's absence widens the wobble | its own eq. 6: negative reward widens it, zero leaves it | fix |
| infodyn `:31`, relcat `:57` ✔ | "the agent from" the earlier page | another agent, evolved separately, with a different memory | "the task from…, with another agent" |
| reactive `:82` ✔ | a pitchfork "like the ones on the two-neuron map" | that page has none | define it here |
| selfnonself `:41` ✔ | "a little worse" on new trials | 0.6° against about 2.7° | give the number |
| body `:110` | the braking driver is "a circuit, a body and a world" | the live driver is a hand-written rule | "a controller" |
| body `:67`, walker `:331` ✔ | a wider swing breaks every walker's timing; the CPGs "barely notice" | the pages disagree on one experiment | "the CPGs by a few percent" |
| braking `:33` ✔ | Chiel & Beer count ecological psychology among the view's sources | their abstract has it the other way round | "among its earlier forms" |
| scent `:45` ✔ | the worm is "still the only" animal with a complete connectome | true when written (2016); fruit-fly larva and adult since. Needs a source | date it |
| catalog, Klinotaxis ✔ | "two neurons" | the page's circuit has ten | "ten neurons" |
| ctrnn `:98`, pce `:71`, `:164` ✔ | every agent, everywhere on this site | no longer true (braking, the light-powered robot, Life) | "most" |

## C. Unevenness between pages

- **Names.** Links use map labels ("Out of sight", "the Two-neuron map page", "the Locomotion page"), old names ("the scent page",
  Ashby's "Part 1: behaviour as a line") or titles. Use titles everywhere.
- **One circuit** ✔ is the only page with no question in its opening. Smallest change, after the first sentence: "What decides which one
  you get?" (Reactive has only its Predict question, and *Out of sight*, just before it, has already given that answer: it needs a new one.)
- **Missed neighbours.** laws → anotb (Zednik's other example of a mechanistic explanation *is* the A-not-B field ✔); Ashby 3 → ctrnn2
  (a change of parameter changing stability is a bifurcation); learning and rlctrnn → sequence; catch → its relatives' explorables.
- **Neuron counts** include the sensors on catch ("fourteen") and minimal, but not on relcat ("five").
- **anotb** says the toy hardly matters, then that a very interesting one weakens the error, and never reconciles them.
- **Author's jargon.** "the hook's starting circuit" (rlctrnn), repository paths and "in the tests" (selfnonself, onecircuit, pointing),
  "chapter 3" for the home page's (computer), undefined "phase portrait" (ctrnn2), "covering law" defined only in a closed aside (laws).
- **Home, Adaptivity.** The claim says an agent senses itself drifting toward its limits; the three pages show change only *after* a limit
  is crossed.
- **CTRNN card** still asks about "no clock", which the page dropped.
- Leftover "← previous · All explorables" lines on Ashby 2 and 3, Homeostatic, Extended and Ultrastability repeat the new footer.

## D. Code

**Bugs**
1. ✔ Goals are remembered by their text, and six change their text when met (walker, ctrnn ×2, ctrnn2 ×2, factory), so the home map can never
   show those pages complete. Give `Goal` an `id`. (`widgets.tsx`, `progress.ts`)
2. ✔ Reactive and Referential share the CSS prefix `xr-`; the later rules re-align Reactive's table.
3. Five live figures (catch, guided, minimal, relcat, infodyn) run faster on high-refresh screens: about 20% at 144 Hz, double at 240 Hz.
4. Failed jobs show "Running…" for ever, and Referential and PCE show old numbers beside a newly chosen setting.

**Project rules broken**
5. ✔ The phase-law figure (laws) runs for ever: no pause, not paused off screen, no reduced motion. The sensor figure (scent) ignores
   reduced motion.
6. ✔ One circuit's paths figure runs 21 trials while rendering (about 100 ms). Make it a job.
7. ✔ Relcat's timer figure uses neuron colours for caught and avoided beside a figure that uses them for neurons.
8. Sliders outside captions: ctrnn's drive, scent's concentration. Two-panel figures without titles: pce, learning.
9. Goals un-tick on nine pages and stay ticked on the rest. Latch them inside `Goal`.

**Repetition worth sharing:** the frame loop (22 files), Play/Pause (43 copies in 27 files), option buttons (about 25), the recorded-trial
player (3), the plot frame (about 20), percent and number formats (about 15), two styles of slider.

**Clean:** no `Math.random` or DOM in the simulations, no agent trials in render, tokens for colours, labels on every canvas, `WhenNear`,
`Sources` and routes on all pages, no figure panel referred to by position in a figure (one "beneath it" on anotb, in prose).

**Tests:** 38 jobs, all from early pages, are on a skip list in `tests/jobs.test.ts`; a dozen analysis functions have no test that names them.

## E. Studies that would fit

From the Crossref publication lists of Beer, Izquierdo and Di Paolo, filtered for what the site's own argument sets up but does not show.
Read as abstracts only so far. *Open* means a free copy is available.

**Strong fits**
1. **Behaviour that keeps an organism going** (chapter 3). The chapter claims this is what behaviour is for, but its three pages show only
   things that persist. Egbert, Barandiaran & Di Paolo (2010), "A minimal model of metabolism-based chemotaxis", *PLoS Computational Biology*
   (doi 10.1371/journal.pcbi.1001004, open; read 2026-12-24 from a saved page without its Tables 1 and 2, the rate constants and
   equations, which the gathering depends on strongly: the page waits for them): a protocell that climbs a gradient because of how its metabolism is doing. It would also show
   Di Paolo's adaptivity properly, and leads on to McShaffrey & Beer (2022), "Maintaining viability with multiple needs"
   (doi 10.1109/SSCI51031.2022.10022260, closed). *A new page, after Precarious and viable.*
2. **Homeostatic plasticity and rhythm (built 2026-12-24, `#/explore/rhythm`).** Stolting, Beer & Izquierdo (2023), "Characterizing the role of homeostatic plasticity in
   central pattern generators" (doi 10.1162/isal_a_00599, open): some oscillations exist only while the plasticity keeps running. Stolting & Beer
   (2026, *Journal of Computational Neuroscience*, doi 10.1007/s10827-026-00936-7, open): when it can restore a circuit. It joins the
   two-neuron map, walking and homeostasis. *A new page.*
3. **How evolution finds these circuits (built 2026-12-23, `#/explore/evolution`).** Nearly every page relies on it and none shows it. Seys & Beer (2004), "Evolving walking: the anatomy of an
   evolutionary search" (doi 10.7551/mitpress/3122.003.0045), and Beer (2010), "Fitness space structure of a neuromechanical system"
   (doi 10.1177/1059712310363163), both closed; the site's own search and walkers could carry it. *A new page after Evolved locomotion.*

**Good sections on existing pages**

4. Izquierdo, Williams & Beer (2015), information flow through the klinotaxis circuit, *PLoS ONE* (doi 10.1371/journal.pone.0140397, open) → Two lenses.
5. Izquierdo (2024), evolved agents that count up to five landmarks (doi 10.1162/isal_a_00750, open) → Sequences, or a short page of its own.
6. Izquierdo-Torres & Di Paolo (2005), "Is an embodied system ever purely reactive?" (doi 10.1007/11553090_26, closed) → Reactive; no abstract seen.
7. Wood & Di Paolo (2007), the A-not-B error in evolved robots (doi 10.1007/978-3-540-74913-4_114, closed) → A not B; no abstract seen.
8. Beer, Barwich & Severino (2024), "Milking a spherical cow: toy models in neuroscience" (doi 10.1111/ejn.16529, open) → Limits.
9. Severino, Winkler, Beer & Barwich (2026), social contingency in evolved pairs (doi 10.1098/rstb.2025.0098, open) → Perceptual crossing.

**Possible, further from the present pages**

10. Beer (2019), "Bittorio revisited: structural coupling in the Game of Life" (doi 10.1177/1059712319859907, closed): the glider and its world shaping each other.
11. Izquierdo & Beer (2018), "From head to tail", the crawling worm's body and nerve cord (doi 10.1098/rstb.2017.0374, open): a page after Klinotaxis; a large model.
12. Egbert & Barandiaran (2014), habits as self-sustaining patterns of behaviour (doi 10.3389/fnhum.2014.00590, open): chapter 7.

**Action switching** still waits for Agmon & Beer (2014). A preprint, Pak & Beer (2026), "Between behaviors" (bioRxiv, doi 10.64898/2026.02.26.708303),
compares two dynamical models of the worm's switch between going forward and reversing, and could carry the page instead.
