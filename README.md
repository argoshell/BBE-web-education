# beer_web

Interactive web ports of Randall Beer's evolutionary agent simulations
([EvolutionaryAgents](https://rdbeer.pages.iu.edu/): CTRNN, TSearch, LeggedAgent, …).

Agents so far: a bodiless **CTRNN oscillator** (central pattern generator), the **one-legged walker**, the
**visual categorizer** (Beer 2003), the **visually guided tasks** of Eduardo Izquierdo, Randall Beer and Matthew Setzler
([VisuallyGuidedAgent](https://github.com/edizquierdo/VisuallyGuidedAgent): object-size discrimination and perceiving
affordances), and **C. elegans klinotaxis** (Izquierdo's [CE_orientation](https://github.com/edizquierdo/CE_orientation)
model; Izquierdo & Lockery 2010, Izquierdo & Beer 2013), and **relational categorization** (a port of N. Rodriguez's
[relcat](https://github.com/Nathaniel-Rodriguez/relcat); Williams, Beer & Gasser 2008, Beer & Williams 2015), and **associative learning without synaptic plasticity**
(Izquierdo, Harvey & Beer 2008, from the paper; its published circuits are the presets), and Beer's **minimally cognitive
behavior** tasks built from the papers: orientation (Beer 1996), delayed response and selective attention (Slocum, Downey & Beer 2000). For each:

- an animated body/arena, neural traces, and a phase portrait with flow, nullclines and fixed points
  for any two neurons, all linked to one time cursor (plus equilibria-vs-leg-angle sweeps for sensory walkers,
  an all-trials overview for the categorizer, and cycle statistics, a frequency spectrum and parameter-space maps
  for the oscillator);
- every parameter (time constants, biases, gains, weights, sensor weights, body constants) is editable live;
- evolution runs in the browser (TSearch on Web Workers). Every individual is kept, so you can load any of them,
  follow ancestor chains, explore the whole population, and pin up to three individuals to compare gaits,
  trajectories and genomes;
- the URL encodes the current walker, so links are shareable.

See [docs/PLAN.md](docs/PLAN.md) for the architecture and roadmap.

## Development

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # Vitest: TS port vs. fixtures from the original C++
npm run build      # static site in dist/
```

Evolve walkers from the command line (used to make the presets):

```sh
npx tsx scripts/evolve.ts --controller cpg --size 5 --pop 96 --gens 250 --seed 2
```

## Fidelity to the original C++

The original C++ is **not redistributed** here (it has no license). `npm run fetch-sources` downloads Beer's
EvolutionaryAgents (version 1.2) from the author's site into `reference/` (gitignored) and checks each file against the
SHA-256 sums in `scripts/beer-sources.sha256`, so the code the port is compared with cannot change unnoticed.
`npm run fixtures` compiles it plus `native/harness/fixtures.cpp` with
[emscripten](https://emscripten.org/), runs it under Node, and writes `tests/fixtures/reference.json`. The
tests compare the TypeScript port against those fixtures: RandomState, CTRNN (Euler and RK4), all
LeggedAgent step variants, the visual agent and several TSearch runs agree with the C++: random numbers bit-for-bit,
integrated trajectories to within floating-point rounding (`Math.exp` can differ from the C library's `exp` in the last bit,
e.g. 3e-16 after thousands of steps; many fixtures, such as the `cpg.ns` walker, still match exactly).

The visually guided tasks are checked the same way against Izquierdo's code (also unlicensed), which
`scripts/fetch-izquierdo-visual.mjs` downloads at a pinned commit into `reference/visually-guided-agent/`;
`native/harness/guided_fixtures.cpp` writes `tests/fixtures/visual-tasks.json`.

`npm run fixtures` expects emsdk in `../emsdk` (or set `EMSDK`). In CI, the Fixtures workflow rebuilds the
fixtures and fails if they change; it runs only when something it reads changes (the harnesses in `native/`, the fetch
scripts and their pins, the fixtures) or when started by hand. The ordinary tests and the deploy download nothing.

## Checking the dynamics analyses against Dynamica

The Dynamics card (equilibria, limit cycles, bifurcation diagrams) reimplements analyses offered by Beer's
[Dynamica](https://rdbeer.pages.iu.edu/) package for Mathematica. `npm run fixtures:dynamica` runs Dynamica itself in the
Free Wolfram Engine (official Docker image) and writes `tests/fixtures/dynamica.json`; `tests/dynamica.test.ts` checks that
equilibria, eigenvalues, limit-cycle periods, Floquet multipliers and fold/Hopf points agree (bifurcation points match to
~1e-15, periods to ~1e-6). Activating the engine needs your own free Wolfram ID:

```sh
docker run -it --rm -v <license-dir>:/home/wolframengine/.WolframEngine/Licensing wolframresearch/wolframengine wolframscript -activate
```

## Adding an agent

Implement `AgentModule` (`src/sim/agent.ts`): parameters, simulation into named channels, genome
encoding and fitness. Register it in `src/sim/agents/registry.ts` so the evaluation workers can find it.
The trace, phase-portrait, evolution and lineage views are generic; an agent page only adds its body view
and parameter panel (see `src/ui/agents/legged/`).

## Deploying

`.github/workflows/pages.yml` builds and deploys to GitHub Pages on every push to `main`
(enable Pages → "GitHub Actions" in the repository settings).
