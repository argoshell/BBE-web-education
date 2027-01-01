# Explorable explanations

Each model system gets its own explorable explanation: a page that builds the system up one idea at
a time, interactively, before the reader meets the all-in-one lab page. The overview lives at `#/explore`
(the site's home). Its intro follows the opening of Beer's (2023) essay "On the proper treatment of dynamics in cognitive
science", and the explorables form a map in nine chapters (`chapters` in the catalog): eight in the order of the essay's
argument (where the ideas come from, with Ashby; dynamics as a language; life and what behaviour is for; brain, body and
world; internal state; many timescales; other agents; explaining what evolved) and one added after brain, body and world,
adaptivity, following Di Paolo (2005), which holds the homeostasis pages. Each chapter is a panel with its claim in one
sentence, the essay section it follows, its explorables as outlines (an explorable, the ones after it in the chapter
indented below it; `src/ui/explore/tree/layout.ts`) and, as dashed labels, the explorables proposed for it. Panels flow in
columns on wide screens and stack on phones. What an explorable builds on is in its own chapter or an earlier one; a node
that builds on an explorable in an earlier chapter (other than CTRNNs, which most later chapters build on) carries a
small still copy of that explorable's icon on its corner. A tap opens a card (a modal dialog). The home page also shows
which explorables this browser has opened and how many of their goals it has met (`src/ui/explore/progress.ts`,
localStorage only). Explorables live at `#/explore/<id>`. The catalog is `src/ui/explore/catalog.ts`; the map is
`src/ui/explore/tree/ChapterMap.tsx`.

Framing work (2026-12-16): `docs/framing-review.md` lists proposed changes to how the site presents Beer's program, the
chapter layout (F1, done) and new ecological and autopoietic explorables and labs. Items wait for the user's review; check
it before changing the home page or the map, or starting a new explorable.

## References (from https://explorabl.es/tutorials/)

- Bret Victor, *Explorable Explanations* (2011), http://worrydream.com/ExplorableExplanations/: reactive
  documents (the reader changes the author's assumptions and sees the consequences), explorable examples,
  widgets integrated into prose that still reads as normal text; a sandbox alone is not an explanation.
- Bret Victor, *Up and Down the Ladder of Abstraction* (2011), http://worrydream.com/LadderOfAbstraction/:
  first give control over time and parameters, then abstract over time (draw the whole trajectory), then
  over a parameter (a family of curves, a bifurcation diagram); every abstraction should step back down to
  the concrete case.
- Nicky Case, *How I Make Explorable Explanations* (2017), http://blog.ncase.me/how-i-make-an-explorable-explanation/:
  start with a question the reader cares about; start on the ground with a concrete experience; climb step
  by step, linking steps with "therefore" and "but"; end with an open sandbox.
- Nicky Case, *Explorable Explanations: Design Patterns* (2014), http://blog.ncase.me/explorable-explanations/,
  and *4 More Design Patterns* (2018), https://blog.ncase.me/explorable-explanations-4-more-design-patterns/:
  do / show / tell (interactivity where it explains best), start small and build big (one mechanic at a time,
  then combine), place your bets (predict before reveal), puzzles that prove understanding, sandbox last.
- Nicky Case, *I Do And I Understand* (2015), http://blog.ncase.me/i-do-and-i-understand/: start the model
  simple and keep its whole state visible; let readers prove the result to themselves.
- Amit Patel, *Making of: Line drawing tutorial* (2017), http://www.redblobgames.com/making-of/line-drawing/:
  split the idea into steps, each with its own diagram; scrubbable numbers; one shared state per diagram;
  clear affordances (cursors, hover feedback, large hit areas); show when the reader reaches a goal.

## How these pages apply them

- **Open with a question** and a live preview of the payoff (the CTRNN page opens with the oscillator it ends with).
- **One idea per section**, each reusing the previous section's widget or parameters and adding one thing.
- **Scrubbable numbers** (`Scrub`) in a figure's caption own its parameters, so sentences and figures stay in sync.
- **Predict, then reveal** (`Predict`) before each non-obvious result; **goals** (`Goal`) for puzzles, checked
  by the figure itself (e.g. "find two stable states" from the computed equilibria).
- **Inline actions** (`Act`) apply a configuration the text is talking about ("let neuron 1 inhibit neuron 2").
- **Climb the ladder**: live trace → whole response → family of responses or a bifurcation diagram with a
  live dot on it.
- **Asides** (`Aside`) hold depth (numerics, hints, side conditions) so the main line stays short.
- **Show how it is known.** Where a page shows a computed result (a map, a boundary), explain which parts come from
  simulation, numerical continuation or analysis, and let the reader see an analytical result checked against simulation.
- **Sandbox last**, with a link into the lab page carrying the reader's circuit in the URL.
- Colors of symbols in equations match the figures (neuron slots from `neuronColor`).

## Equations (first page: CTRNN, 2026-12-31; second: two-neuron parameter space, 2027-01-01)

An equation is part of the explanation, not a line to copy down. After the user's example
(https://pitch-stability-math.netlify.app/, "Where is the airplane in this equation?"). Built from `Equation.tsx`.

- **Words, then symbols, then numbers.** Say the relation in a sentence first. The equation stands right under its
  picture, inside the figure (`EqFrame`), and each symbol has its value at this moment beneath it (`LiveEquation`).
- **Every symbol can be pointed at.** Choosing one says what it is and draws a dotted line to its place in the picture,
  where its value is tagged. A symbol with no place in the picture is a sign that the picture lacks something.
- **One symbol per quantity.** τẏ is two symbols, τ and ẏ, each with its own value, meaning and place (τ is a stretch of
  time on the trace); a product shown as one hides whichever factor is not explained.
- **Definitions get a line of their own** ("where o = σ(y + θ)"), which also keeps the main line short enough for a phone.
- **Read it as terms that compete.** `Balance` shows the terms of a sum as bars and their total, and a sentence says
  what follows: the state rises, falls, rests, or is balanced where any disturbance will grow.
- **Equations grow.** A later step keeps the equation of the step before and underlines what is new.
- **Derivations open a line at a time** (`Derivation`), each line with what was done and why. Use one wherever the prose
  states a number or a formula the reader could not check (where a branch ends, when a step starts to flip).
- With one equation per neuron, the symbols of a connection point at that connection in the circuit diagram, the rate at
  the state in the plane, and the bars show one neuron at a time.
- The numbers come from a function in `src/sim/analysis/` that is tested against the simulation, not from the drawing.

From the second page (two-neuron parameter space, 2027-01-01):

- **Stability as two numbers a reader can build.** Not eigenvalues: T, the sum of the two growth rates of a small push,
  and D, their product, each made of pieces with a place in the picture (a neuron's own rate on its axis, once round
  the loop). A sentence reads their signs. A fold is D = 0 and a Hopf point T = 0, so let the control catch on those
  places (`snaps` in `LineCanvas`) and the reader sees the number reach 0.
- **A symbol with no place in a plot points at its control.** The time constants are set by a scrub in the caption; the
  leader line goes there. Where nothing sets them, the sentence says so.
- **The underline can mean something other than "new".** `LiveEquation`'s `marked` says what the underlined symbols
  share: on a map, the two numbers the dot sets.
- **A comparison is an equation too.** d₁ > |w₂₁| with live values and the sign computed says whether a condition holds.
- **Test every verdict over the whole range of its controls.** A sentence the page composes from numbers ("the center
  circuit cycles") is a claim for every setting; loop over the settings in a test. Doing so showed that an older
  sentence ("nine crossings need …") was a guarantee, not a limit.
- **Keep the site's words in the new text.** Equilibrium for any state that stays put, resting state for a stable one.
- **A number a derivation quotes must be the number the figure beside it shows.** Compare each one with the page's
  own readout, at the same setting. Here the derived 15.4 sat next to a readout of 15.7: the readout's measurement
  (Euler steps, a fixed time window) was the one that was off, and fixing it corrected four cells of the map too.
  A period is read only once two turns in a row agree; a fixed window reads a growing spiral as a rhythm.

## Layout rules (permanent)

- **Controls live with their figure, in the closest caption.** Every scrubbable number, slider or checkbox that changes
  a figure sits in the caption closest to the plot it changes. In a multi-panel figure that is the panel's own caption,
  directly under it (`xp-panel-caption`); only controls that change every panel go in the shared caption. Prose can state the current value as plain text and say "change it in the figure's
  caption", but never holds the control itself. (Readers on phones otherwise scroll between a number and the
  figure it moves.)
- **No positional panel references.** Multi-panel figures stack on phones, so "left/right/above/below" break.
  Give each panel a visible title and refer to it by name ("the *resting states* panel").

## Writing style (permanent, 2026-12-23)

- **American spelling** (behavior, center, neighbor, analyze, organize), except in quotations and titles.
- **Curly quotation marks and apostrophes** in reader-visible text, typed as characters rather than entities.
- **"This site's"**, not "our" or "we", for what was built here ("we" is fine for the reader and the page together). Departures from a
  paper go in an aside titled "This site's choices".
- **One word per idea.** *Equilibrium* for any state that stays put, *resting state* for a stable one, *attractor* for a stable state or
  cycle (defined on the CTRNN page). A page that uses another field's word (Ashby's *state of equilibrium*, *fixed point*) ties it to these.
- **Link other pages by their catalog titles**, not their map labels, numbers ("chapter 3") or positions ("the previous page").
- **Don't write "every page" or "every agent on this site"**: later pages make it false.
- **End with a "What you built" box** (`xp-summary`), after the sandbox if there is one. In a section already titled that, the box needs no
  heading.

## Engineering rules

- Simulations use the ported classes (`CTRNN`, agent bodies) so explorables show exactly what the lab does.
  Pure math for a page goes in `src/sim/analysis/` with tests (e.g. `neuron1d.ts`).
- Live figures use `useLiveCircuit` (`src/ui/explore/useLive.ts`): Euler steps in scaled real time, paused off
  screen, paused at start for reduced motion. Pass the figure's container as `box`.
- Other live figures use `useFrameLoop` (same file), which keeps the same pace on any screen; recorded trials play with
  `usePlayer` (`src/ui/explore/usePlayer.ts`). Show `Pending` while a job runs: it also reports a failed one.
- `Goal` keeps its check mark once met and is remembered by its text; give it an `id` if its text changes with the figure.
- Grids of cells are drawn with `fillCell` (`src/ui/plot.ts`).
- Wrap every figure below the first screen in `WhenNear` so the page mounts quickly. Check with a long-task
  measurement (no task over 50 ms on load or while scrubbing, also at 4× CPU throttle).
- Verify every claim the prose makes about the dynamics (counts of equilibria, which settings oscillate) with a
  script or test before publishing.

## Lessons from review (CTRNN parts 1 and 2, 2026-12-02)

What the user's review of the first two explorables taught; apply these to every new page.

**Framing and content**
- Frame questions around behavior and biology, not the author's background: "a circuit with no clock" came from
  engineering habit; the better opening was a central pattern generator (a steady drive in, a rhythm out) set against
  a stateless feedforward network.
- Draw the contrasts that make the model's choices meaningful: feedforward vs. recurrent, discrete-time vs.
  continuous-time (a discrete RNN is a CTRNN stepped with dt = tau), stateless vs. stateful.
- Keep a helpful analogy even when it is only approximately true, and add a footnote stating exactly when it holds
  (the leaky bucket is exact only for slow drainage through a narrow tube; a plain hole follows Torricelli's law).
- End with the big-picture result and where it leads (universal approximation; a "part 2").
- Explain how results are known: simulation vs. continuation vs. analysis, and check analysis against simulation on
  the page. Analysis can catch simulation errors (slow rhythms missed near a fold on a loop).
- Ground every claim about a paper in its text. Read the PDFs (`pdftotext` into gitignored `reference/papers/`),
  quote briefly, cite figures, and say when a number is approximate or an asymptotic limit.
- Verify every dynamical claim numerically before writing it (counts of equilibria, which weights oscillate,
  thresholds), and keep the checks as tests.

**Interaction**
- Controls go in the caption closest to the plot they change (see layout rules); never in a separated paragraph.
- On phones, inline scrubbable numbers must open a real slider on tap; drag only with a mouse. Popovers follow
  their number and flip above it when there is no room below.
- Prefer smooth, direct manipulation over jumps: click in a plot to place the system there; drag to sweep a
  parameter that glides at a limited rate; leave a fading trail; use smooth (sin^2) pulses rather than steps.
- Every checkbox must visibly change its plot (the first "show basins" drew watersheds hidden under nullclines; the
  fix was shading each basin).

**Visual conventions**
- Neuron identity owns the categorical colors 1 and 2. Connections take the color of the sending neuron; the sign
  is shown by a plus/minus badge on the connection and its end shape: short bar for excitatory, filled circle for
  inhibitory, as in Chiel, Beer and Gallagher (1999, Figure 1). External inputs are gray arrows.
- Give every panel of a multi-panel figure a visible title, and refer to panels by name, never by position.
- Labels on canvases must pick the side where they fit (and shorten on narrow screens); equations wrap on phones.
- Translucent cell grids need integer, non-overlapping edges, or they show seams.

**Process**
- Check every section on desktop and an emulated phone with interactions, not just a static load, and measure
  long tasks at 1x and 4x CPU throttle.
- Push to `main` when a change is verified; the site deploys from it. The user reviews on a phone.
