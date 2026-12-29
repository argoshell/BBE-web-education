# beer_web

Web ports of Randall Beer's EvolutionaryAgents C++ (CTRNN, TSearch, agents) with interactive
analysis and in-browser evolution. Plan and status: `docs/PLAN.md`.

## Commands

- `npm run dev`: dev server (http://localhost:5173)
- `npm test`: Vitest (TS port vs. C++ fixtures, analysis, lineage)
- `npm run typecheck` / `npm run lint` / `npm run build`
- `npm run typecheck:tools`: type-checks `tests/` and `scripts/` (the plain typecheck does not); CI runs it, so run it before pushing
- `npm run fixtures`: rebuild `tests/fixtures/*.json` from the original C++ via emscripten (needs emsdk in `../emsdk`)
- `npm run fixtures:dynamica`: regenerate `tests/fixtures/dynamica.json` by running Beer's Dynamica in the Free Wolfram Engine
  Docker image (`wolframresearch/wolframengine`); needs a one-time `wolframscript -activate` with your own Wolfram ID, license kept in
  `../wolfram-license` (outside the repo). CI only checks the committed fixtures.
- `npx tsx scripts/evolve.ts --agent walker|visual ...`: command-line evolution (used for presets)
- `node scripts/screenshot.mjs <url> <out.png>`: headless screenshot with local Chrome
- `node scripts/perf-check.mjs [--throttle 4]`: main-thread long tasks per page (against `npx vite preview --port 4173` after a build)

## Rules

- Beer's C++ has no license: never commit it. `scripts/fetch-beer-sources.mjs` puts it in gitignored `reference/` and checks
  every file against `scripts/beer-sources.sha256` (EvolutionaryAgents 1.2 as retrieved; the fixture build checks it again).
  The same goes for other authors' code, papers and data: fetched at pinned commits, never committed.
- The original C++ is needed only to regenerate `tests/fixtures/` (`npm run fixtures`; in CI the Fixtures workflow, which runs
  only when its inputs change). The site and the ordinary tests use the committed fixtures and download nothing.
- Ports must match the C++ to floating-point rounding (RandomState is bit-exact; `Math.exp` may differ from libm
  by 1 ulp, so compare trajectories with ~1e-9 relative tolerance): same operation order, same random draws, same loop structure
  (e.g. `for (t = 0; t < T; t += dt)` gives 2001 steps for T=200, dt=0.1). Add a C++ harness in
  `native/harness/` and a fixture test for every ported class before building UI on it.
- Index conventions: TS is 0-based; CTRNN weights are row-major by source neuron (`w[from * n + to]`).
- Everything in `src/sim/` is worker-safe (no DOM/React); configs passed to workers must be structured-cloneable.
- Pages never call `agent.simulate` during render for trials that follow the parameters: the displayed trial comes from `useExplorer`
  and companion or pinned trials from `useSimulations` / `usePinRecordings` (`src/ui/agents/useSimulations.ts`), which run in a worker.
- Anything slower than ~50 ms per change runs as a named job (`src/sim/jobs.ts`) through `useJob`, not in a `useMemo` (`useDeferredValue` doesn't stop a slow computation from freezing the page).

## Adding an agent

1. Port the body/environment to `src/sim/agents/<name>/` and test it against new C++ fixtures.
2. Implement `AgentModule` (`src/sim/agent.ts`): params, `simulate` → named channels, `circuitView`,
   genome (`genomeSize`/`decode`/`evaluate`/`genomeLabels`), optional `inputSweep`.
3. Register it in `src/sim/agents/registry.ts` (the evaluation workers look agents up there).
4. Build a page from `useExplorer` (`src/ui/agents/useExplorer.ts`), the generic `TraceStack`,
   `PhasePortrait`, `EvolutionPanel`, `CompareCard`, plus an agent-specific body view and controls
   (see `src/ui/agents/legged/` and `src/ui/agents/visual/`). Add it to `src/App.tsx`.

## Adding an explorable

Explorable explanations (`src/ui/explore/`; design notes, references and the lessons from review in
`docs/explorables.md`, read before starting a new one) build one
model system up an idea at a time. Add an entry to `src/ui/explore/catalog.ts` (with `requires`: what it builds on,
its parent on the home page's map first, placed after its prerequisites; put its id in one of the home page's `chapters` there,
the step of Beer's argument it illustrates, in the same chapter as what it builds on or a later one, and take it off that
chapter's `planned` list; a concept-first `title`, a `subtitle` with the idea in
plain words, the `source` it follows, and a `short` node name), an animated icon
in `src/ui/explore/tree/iconArt.tsx` (animations in `tree.css`; its still frame must make sense too), a page under
`src/ui/explore/<id>/` built from `Article` (given the `id`, it takes its heading from the catalog), `Section`, and the widgets in
`src/ui/explore/widgets.tsx`
(`Scrub`, `Predict`, `Goal`, `Act`, `Aside`, `WhenNear`), live figures from `useLiveCircuit`, `Sources` at the foot (the works go in
`src/ui/explore/bibliography.ts`, each with its DOI or another link to it), and a route in `src/App.tsx`. Put the page's math in `src/sim/analysis/` with tests, and check its claims numerically.

Explorable rules (permanent):
- Controls that change a figure (scrubbable numbers, sliders, checkboxes) go in the caption closest to the plot they
  change: in a multi-panel figure, that panel's own caption directly under it (`xp-panel-caption`), not the figure's
  shared caption or controls row. Controls that change every panel go in the shared caption. Never in a paragraph
  separated from the figure. Prose may show the current value as plain text and point
  to the caption. Numbers in prose are only for things that change no figure.
- Never describe panels by position ("left", "right", "above", "below"): figures stack on phones. Give each panel a
  visible title (`xp-panel-title`) and refer to it by name. Positions inside a single plot ("to the right of a
  crossing") are fine.

## The sandbox

`#/sandbox` (`src/ui/sandbox/`, design and choices in `docs/PLAN.md` item 68) analyzes any model written in its small
language: `src/sim/sandbox/lang.ts` (grammar), `model.ts` (compiled closures with exact derivatives), `run.ts`,
`equilibria.ts`, `cycles.ts`, `portrait.ts`, and `jobs.ts` (every analysis is a `sandbox.*` job).

To add a model to its library, add a `LibraryEntry` to the file of its group in `src/sim/sandbox/library/` (fields in
`types.ts`): the text, where it comes from, what differs from the page or paper it restates, and `tryIt` steps. Rules:
- An entry that restates a model of this site is checked in `tests/sandboxLibrary<Group>.test.ts` against the site's
  own code (bit-identical where the stepping scheme allows), and one from a textbook against a closed form or a
  published value.
- Every `tryIt` statement with a number in it is a test: a reader will do the step and compare.
- `tests/sandboxLibrary.test.ts` opens every entry as the page does (its run, resting states, opening view); a new
  entry must pass it without changes to the test.
- A search that gets a new model wrong is fixed in the search, with the case kept in `tests/sandboxSearch.test.ts`.

## Charts

Colors come from CSS tokens in `src/index.css` (validated categorical palette, light/dark).
Neuron identity uses fixed categorical slots (`neuronColor`); never reuse a slot for a different
meaning in the same view. Canvas views read tokens via `useTheme()`.
