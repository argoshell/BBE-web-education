# Explorable explanations

Each model system gets its own explorable explanation: a page that builds the system up one idea at
a time, interactively, before the reader meets the all-in-one lab page. The overview lives at `#/explore`
(the site's home), where the explorables form a map: numbered steps to start on (Ashby's three parts, then CTRNNs:
the root and each only child after it, up to the first explorable with several), then the branches after the last step,
in any order, in balanced columns on wide screens (`src/ui/explore/tree/layout.ts`). Each explorable sits after what it
builds on, with an animated icon per node and a card (a modal dialog) on tap; a branch node that also builds on a step
other than its parent's carries a small still copy of that step's icon on its corner. The home page also shows which explorables this browser has opened and
how many of their goals it has met (`src/ui/explore/progress.ts`, localStorage only). What follows an explorable in a
branch folds away and stays folded (`src/ui/explore/tree/folds.ts`); a first visit shows everything. Explorables live at
`#/explore/<id>`. The catalog is `src/ui/explore/catalog.ts`; the tree is in `src/ui/explore/tree/`.

Open framing work (2026-12-16): `docs/framing-review.md` lists proposed changes to how the site presents Beer's program,
and new ecological and autopoietic branches with a bigger map. Its items wait for review; check it before changing the home
page, the start path or the map, or starting a new branch.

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
- **Scrubbable numbers** (`Scrub`) in the prose own the shared parameters, so sentences and figures stay in sync.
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

## Layout rules (permanent)

- **Controls live with their figure, in the closest caption.** Every scrubbable number, slider or checkbox that changes
  a figure sits in the caption closest to the plot it changes. In a multi-panel figure that is the panel's own caption,
  directly under it (`xp-panel-caption`); only controls that change every panel go in the shared caption. Prose can state the current value as plain text and say "change it in the figure's
  caption", but never holds the control itself. (Readers on phones otherwise scroll between a number and the
  figure it moves.)
- **No positional panel references.** Multi-panel figures stack on phones, so "left/right/above/below" break.
  Give each panel a visible title and refer to it by name ("the *resting states* panel").

## Engineering rules

- Simulations use the ported classes (`CTRNN`, agent bodies) so explorables show exactly what the lab does.
  Pure math for a page goes in `src/sim/analysis/` with tests (e.g. `neuron1d.ts`).
- Live figures use `useLiveCircuit` (`src/ui/explore/useLive.ts`): Euler steps in scaled real time, paused off
  screen, paused at start for reduced motion. Pass the figure's container as `box`.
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
  is shown by a plus/minus badge on the connection and its end shape: filled circle for excitatory, bar for
  inhibitory. External inputs are gray arrows.
- Give every panel of a multi-panel figure a visible title, and refer to panels by name, never by position.
- Labels on canvases must pick the side where they fit (and shorten on narrow screens); equations wrap on phones.
- Translucent cell grids need integer, non-overlapping edges, or they show seams.

**Process**
- Check every section on desktop and an emulated phone with interactions, not just a static load, and measure
  long tasks at 1x and 4x CPU throttle.
- Push to `main` when a change is verified; the site deploys from it. The user reviews on a phone.
