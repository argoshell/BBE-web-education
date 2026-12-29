# Test review (2026-12-29)

The question: do the tests catch faults, or do some only raise line coverage? This file records how that was
measured, what was found, what was fixed and what is still open.

## Method

Three checks, each of which can fail in a different way.

1. **Reading.** Every test (about 1,030 at the time) was read and put in one of four kinds: compared with an
   independent reference (the C++ or Python originals, a paper's number, a closed form, a hand calculation); a property
   that must hold; a pinned output of this site's own code; or weak (cannot fail for the fault its name describes).
2. **Coverage.** v8 coverage of `src/sim/**` by the whole suite.
3. **Fault injection.** 996 single faults were planted in `src/sim/**`, one at a time (a number changed, an arithmetic or
   comparison operator swapped, a condition negated, `min` and `max` exchanged), and the tests that cover that line were
   run. A fault that no test notices is a survivor. Each survivor was then read and sorted: a real gap, equivalent (the
   change cannot alter any result), or harmless (plot-only or a tolerance). The script is
   `.claude/check-scripts/mutate.mjs` (not committed; it is a few hundred lines and uses only the repository's own tools).

## Verdict

Coverage overstated the tests. The suite executed 93.4% of statements (89.4% of functions, 88.7% of branches), but
caught only 60.5% of planted faults (74.4% once equivalent and harmless ones are set aside). The gap was concentrated,
not spread evenly:

- **Strong:** the ports checked against the originals (`reference`, `visual`, `relcat`, `pce`, `rlctrnn`, `ultrastable`,
  `tsearchResume`, `timescale`), the hand-derived suites (`phototaxis`, `modules`, `linalg`, `laws`, `pid`), and the
  Dynamica comparison. These compare with something outside the code, mostly to 1e-9.
- **Weak by construction:** about 60 tests asserted only on committed JSON (no code ran, so no fault in the code could
  fail them), and 105 cases of `tests/jobs.test.ts` checked only that a job returned something that can be cloned.
- **Weak by accident:** about 55 tests could not fail for the fault their name describes (a guard that never fires, a
  bound equal to the noise, a value compared with the helper that produced it), and a handful had titles or comments that
  were false.
- **Not tested at all:** the lab adapters (`simulate`, `decode`, `evaluate`, `circuitView` of several agents), four
  hand-written RK4 integrators, `linearScaleFactor` in the search, the worker pool, and several figure helpers.

No test was found that had been added only to raise coverage. The weak ones read as tests of the right thing whose
assertion was too loose, or as records of stored results that had never been tied back to the code.

## What was fixed

Every fix was confirmed the same way: the fault is planted in a private copy of the source, the new or changed test must
fail there, and it must pass on the real source.

### Gaps closed, by area

| Area | Survivors closed | New or rewritten tests |
|---|---|---|
| Analysis (`src/sim/analysis`) | 55 of 57 | 27 test files edited: phase-plane velocity, classification and RK4 order; the CTRNN RK4 against the C++ fixture; protocell integrator; folds against Dynamica at 1e-13; FFT against a direct transform; PCA with known axes; and others |
| Walker, hexapod, information dynamics | all but 4 left to the shared contract test | `hexapodGaps`, `leggedAdapter` (all five C++ walker fixtures through the lab's adapter), `infodynAdapter`, `infodynFlow` |
| Minimal agents, learning, relational, RL-CTRNN, timescale | all but 3 left to the contract test | `minimalRecording`, `minimalEnsembles`, `relcatAdapter` (against the Python traces) |
| Phototaxis, extended homeostasis, perceptual crossing | all | `phototaxisGaps`, `pceAdapter`; the swap test of Figure 3; the nine gain disruptions against the paper's section 5.3 |
| Core search and circuits | all of importance 2–3 | `tsearchByHand` (Goldberg's fitness scaling worked by hand on both branches; each individual's random seed from the C++ generator's own draws; crossover with a template), `core` |
| Jobs (`src/sim/jobs.ts`) | 155 of 193 planted faults caught (was 4 of 15 sampled) | `jobs.test.ts` grew from 109 to 241 tests: 91 jobs compared with a direct call of what they wrap, 22 jobs that compute something themselves checked against an independent reference |
| Every agent's adapter | 31 of 35 wrong-key faults | `agentContracts`: for all 14 agents and every preset, the channels a lab is told about exist and hold numbers, the circuit view's keys are the recorded neurons, the recording obeys one Euler step of that circuit, every gene changes what `decode` returns |
| Worker pool (0% covered before) | 23 of 25 | `workerPool`: the real worker script behind a stand-in `Worker`, same results for 1, 2, 3 and 8 workers, a search identical to the in-thread one, errors and restarts |

### Tests that only read stored data

These now recompute part of what they read, so the stored numbers are tied to the code:

- Phototaxis presets: 50 evaluations per preset reproduce the stored fitness to 1e-12; stability runs, inversion trials
  (3 of 10 per robot, all 10 for the robots the explorable discusses) and one Figure 5 point per preset are replayed.
- Homeostatic explorable: the ten inversion trials, the gain disruptions and the battery runs it quotes are replayed.
- RL-CTRNN explorable: the comparison with simple searches is recomputed in full; the metaparameter table in full; 8 of
  900 size-ensemble entries and 4 of 6,561 learning runs (the rest are too slow for a test and remain trusted data).
- Neuromodulation: all 60 stored speeds; robustness of every third walker.
- Extended homeostasis, metabolism, homeostatic rhythms, evolution: a sample of each stored set is regenerated.

### Titles and comments that were false

- `information.test.ts`: "independent sources are unique" was untrue of the measure used (it gives redundancy 1,
  synergy 1); replaced by three tests that state what the measure does.
- `walker.test.ts`: "faster with its sensor at every muscle strength" is false between 104% and 110%; the test now says
  so and checks every 1%.
- `dynamics.test.ts`: a comment gave the folds as −1.04 and −2.96; they are ±1.0657 (now pinned to the closed form).
- `learning.test.ts`: referred to "the C++ loop shape" for a paper that published no code.

### Tolerances tightened

- Dynamica: equilibria to 1e-10 and eigenvalues to 1e-12 (was 1e-3 absolute, which let a 30% error in a small
  multiplier pass); multipliers relative to their size.
- Perceptual crossing without shadows: 5e-10 for 87 trials, 1e-3 only for the three that need it (was 5e-4 for all).

## Faults in the site that the review found

Found by the new tests or while writing them, and fixed:

1. **Braking model** (`src/sim/analysis/braking.ts`, `drive`): a drive that ran out of its 30 s was reported as stopped
   at its starting gap with speed 0. No setting of the page reaches that case (the longest drive it can ask for takes
   16.6 s; a test pins this). `drive` now reports `timedOut`, the gap and the speed it had. A gap a fraction of a
   millimeter below zero is clamped to 0.
2. **Orientation figures** (`src/sim/analysis/reactive.ts`, `chase`): the motor readings were one sample shorter than
   the path in some trials (the catch itself had none). Each recorded moment now has its motors.
3. **Walking explorable** text said the mixed walker is faster with its sensor "at every muscle strength from 50% to
   150% (at 110% the two are within 0.001)". Measured at every 1%: the sensor costs it up to 0.0017 from 104% to 110%.
   The sentence now says that, and a test checks it.
4. **Labs page and the attention lab's notes** said the preset "catches 92.7% of random trials" and that a continuation
   "lifted performance … to 93%". The lab's own measure on its 300 trials is 90.2% (91.8% on 5,000 others); neither
   92.7% nor 93% could be reproduced. Both texts now give the measured numbers, and `tests/pageNumbers.test.ts` holds
   the text to the code.
5. **Klinotaxis explorable, "Turning versus timing"** (`src/sim/agents/chemotaxis/explore.ts`, `phaseResponse`): the
   step was delivered `phase / HSP` after 60 s of settling, and 60 s is 14 and 2/7 head sweeps, so the curve was drawn
   2/7 of a sweep away from the phase the figure's own marker and dots use (the worm's turning differed from the curve
   by up to 1.7 rad at a given phase). The step is now delivered when the oscillator itself is at the phase asked for,
   whatever the settling time. No number in the page's text depended on it; the figure's curve has moved.
6. **Walker lab, trace of the leg angle**: the trace's range was the swing limits (±30°, drawn to ±34°), but a planted
   leg is carried back to about −57° before the body stops, so the lower part of every stance was cut off. The range
   now comes from the leg's geometry (`angleReach` in `legged/body.ts`), as does the default range of the diagram
   over the leg angle for walkers with a sensor.
7. **Learning explorable** (`src/sim/agents/learning/explore.ts`): two comments said "at the end of a pairing" for a
   moment one step into the delay. The comments were corrected; the page's claims do not depend on the difference.

Fixed in a second pass: an information ensemble of the minimally cognitive labs held an object's offset from one
step before its landing and now holds the landing offset, as the recording does; `circuitTrace` of the learning
circuits took 1,001 steps where the fitness takes 1,000; the walker's planted leg went just past the range its input
sweep covered (the sweep now covers every angle the leg can reach); "Neuromodulation" pointed to lesions the walker lab
does not have; and `docs/PLAN.md` item 14 now says which trial sets its attention scores come from.

Noted, not changed (no visible consequence; each is a judgment call):

- `analysis/oscillation.ts` `totalVariation` with a transient counts the one change into the first sample after it.
  Correcting it moves the oscillator presets' recorded fitness in the fifth digit, so it is kept, documented in the
  code and pinned by a test.
- `battery/model.ts`: `alternateFrom` makes its first exchange at the next light (the comment now says so).
- `relcat/index.ts` `firstGroups`: a size exactly on a quarter boundary goes to the lower group (it has to go to one).
- `simulatePce` records time as the step index (the experiment is defined in steps).

## Still open

The four fixtures this list first asked for have since been made from the C++ (`native/harness/fixtures.cpp`,
`tests/reference.test.ts`): fitness-proportionate searches on a plateau, where the scaling takes its other branch in
every generation and in most; searches whose evaluation draws from each individual's random state, with and without
re-evaluation, for both reproduction modes, every draw compared in order; uniform and two-point crossover with a
crossover template; and `SetCenterCrossing` for a random four-neuron circuit. The newer search cases also hold the whole
final population. The port agreed with the C++ on all of them as it stood; six planted faults (the scaling's second
branch, the random states not carried on, the template's cross points, the last module of a uniform exchange, the
re-evaluation of parents, the weights summed the wrong way) each fail a new test.

Other open items:


- `metabolism.ts:39` (the poison barrier 0.01): the paper's Table 1 is an image this review could not read, so the value
  is not pinned to its source.
- `glider.ts:314` (the verification pass over 2^24 patterns) and `cycles.ts:148` (guards on failed Newton steps): no
  honest case was found that takes these lines.
- `information.ts:130–137` (the shuffle baseline's index): pinning it means writing the shuffle again in the test.
- `biasMap.ts:48, 129`: the Dynamica fixture has no two-parameter curves for the oscillator, so there is no reference.
  Regenerating the fixture with them needs the Wolfram Engine (`npm run fixtures:dynamica`).
- `ashby.test.ts:47`: the table is retyped from the book and could not be checked against a copy.
- Stored results that remain trusted rather than recomputed, because recomputing takes minutes: most of the RL-CTRNN
  size ensemble and learning runs, inversion trials 4–10 of five phototaxis robots, and the long battery runs after
  settling.
- The fault-injection run was not repeated in full after the fixes; each closed survivor was re-run on its own line,
  and `src/sim/jobs.ts` and `workerPool.ts` in full. A few injections were made before late additions to the same test
  file and not repeated.
- 38 planted faults in `jobs.ts` still pass; they were read one by one and are search settings (step sizes, caps,
  thresholds that never bind) or equivalent.
- The worker pool is tested with a stand-in `Worker`, not in a browser.

## Cost

Outside the sandbox's own tests (about 250, written with it), the suite grew from about 1,030 tests to about 1,600.
The whole suite is 1,847 tests in 108 files: about 12 minutes of summed test time, a little over 3 minutes with four
workers on the machine it was written on (2 minutes with all 48 cores), so expect several minutes on a CI runner. The
replays of stored phototaxis and homeostasis runs are a third of it. Because CI runs with the default limits, the
default time limit per test is now 60 s (`vite.config.ts`) and no test sets a shorter one: before that, two tests
passed locally only because the suite had been run with a longer limit on the command line.

If that is too slow for everyday use, the cheapest cuts are the
per-preset Figure 5 replay (about 33 s) and the extra inversion replays (about 38 s).
