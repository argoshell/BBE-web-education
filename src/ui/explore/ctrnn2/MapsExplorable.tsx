// "The map of all two-neuron circuits": CTRNN explorable, part 2. Climbs from one circuit to a line of
// circuits (bifurcation diagrams) to a plane of circuits (Beer 1995's bias maps), then to how weights reshape
// the map and how saturation dominates larger circuits (Beer 2006).

import { useMemo, useState } from 'react';
import { centerCrossingBiases, circuitAt, classifyTwoNeuron } from '../../../sim/analysis/biasMap';
import { hashFor } from '../../urlState';
import { Article, Section, type SectionInfo } from '../Article';
import { Act, Aside, Goal, Predict, Scrub, WhenNear } from '../widgets';
import { CenterFigure, InputSpaceFigure, LineFigure, MapFigure, SampleFigure, type LineSpec, type MapLine, type Point, type Weights } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Ten numbers, how many behaviors?' },
  { id: 'point', title: 'A circuit is a point' },
  { id: 'line', title: 'Walking along a line' },
  { id: 'map', title: 'The whole map' },
  { id: 'methods', title: 'Three ways to know' },
  { id: 'center', title: 'Exact answers at the center' },
  { id: 'weights', title: 'Weights reshape the map' },
  { id: 'saturation', title: 'Saturation and bigger circuits' },
  { id: 'sandbox', title: 'Your turn' },
];

/** The opening circuit of part 1: self-weights 7, neuron 1 inhibits neuron 2 (-5), neuron 2 excites neuron 1 (+5). */
const MAIN: Weights = { w: [7, -5, 5, 7], taus: [1, 1] };
const LINES: Record<'horizontal' | 'drive', (t2: number) => LineSpec> = {
  horizontal: (t2) => ({ from: [-12, t2], to: [0, t2], param: 'bias θ₁ of neuron 1', range: [-12, 0] }),
  drive: () => ({ from: [-8.5, -3.5], to: [-5.5, -0.5], param: 'drive added to both biases (part 1)', range: [0, 3] }),
};
const weightsOf = (self: number, cross: number, sym: boolean): Weights => ({ w: [self, sym ? cross : -cross, cross, self], taus: [1, 1] });

export function MapsExplorable() {
  // 1. A circuit is a point
  const [p1, setP1Raw] = useState<Point>([-10, 3]);
  const [found, setFound] = useState<Set<string>>(() => new Set());
  // Record each kind of circuit the reader finds (for the goal)
  const setP1 = (p: Point) => {
    setP1Raw(p);
    const k = classifyTwoNeuron(circuitAt({ weights: MAIN.w, taus: MAIN.taus }, p[0], p[1]));
    const key = k.rhythm ? 'rhythm' : String(k.equilibria);
    setFound((f) => (f.has(key) ? f : new Set(f).add(key)));
  };
  // 2. Along a line
  const [lineKind, setLineKind] = useState<'horizontal' | 'drive'>('horizontal');
  const [t2, setT2] = useState(-1);
  const [s, setS] = useState(0.5);
  const line = useMemo(() => LINES[lineKind](t2), [lineKind, t2]);
  // 3. The whole map
  const [p3, setP3] = useState<Point>([-6, -1]);
  const [curves, setCurves] = useState(true);
  const mapLines: MapLine[] = useMemo(() => [
    { from: LINES.horizontal(t2).from, to: LINES.horizontal(t2).to, label: 'line 1' },
    { from: LINES.drive(0).from, to: LINES.drive(0).to, label: 'drive' },
  ], [t2]);
  // 4. Three ways to know
  const [inputW, setInputW] = useState<number[]>([6.5, 1, 1, 6.5]);
  const [inputTheta, setInputTheta] = useState<Point>([-3.2, -4.4]);
  const [inputCount, setInputCount] = useState(1);
  // 5. Exact answers at the center
  const [centerC, setCenterC] = useState(5);
  // 6. Weights reshape the map
  const [self4, setSelf4] = useState(7);
  const [cross4, setCross4] = useState(5);
  const [sym4, setSym4] = useState(false);
  const weights4 = useMemo(() => weightsOf(self4, cross4, sym4), [self4, cross4, sym4]);
  const [p4, setP4] = useState<Point>(() => centerCrossingBiases(MAIN.w));
  const preset = (self: number, cross: number, sym: boolean) => { setSelf4(self); setCross4(cross); setSym4(sym); setP4(centerCrossingBiases(weightsOf(self, cross, sym).w)); };
  // Keep the chosen circuit inside the map when the weights move the map
  const recenter4 = (w: Weights) => setP4(centerCrossingBiases(w.w));
  // 7. Saturation
  const [p5, setP5] = useState<Point>([-6, -1]);
  // 8. Sandbox
  const [sw, setSw] = useState<number[]>([7, -5, 5, 7]);
  const [ratio, setRatio] = useState(1);
  const sandboxW = useMemo<Weights>(() => ({ w: sw, taus: [1, ratio] }), [sw, ratio]);
  const [p6, setP6] = useState<Point>([-6, -1]);
  const [curves6, setCurves6] = useState(false);
  const [sat6, setSat6] = useState(false);
  const setW6 = (k: number, v: number) => { const next = [...sw]; next[k] = v; setSw(next); setP6(centerCrossingBiases(next)); };

  return (
    <Article title="The map of all two-neuron circuits" kicker="Explorable explanation · CTRNNs, part 2" sections={sections}>
      <Section id="hook" n={0} title="Ten numbers, how many behaviors?">
        <p className="xp-lede">
          In <a href="#/explore/ctrnn">part 1</a> you met a handful of two-neuron circuits: a switch, a winner-take-all
          choice, a rhythm. Each was a particular set of numbers. A two-neuron CTRNN has ten of them: four weights, two
          biases, two time constants and two gains. What happens at all the other settings?
        </p>
        <Predict question="Ignoring the exact shapes and speeds, how many qualitatively different kinds of phase portrait can a two-neuron CTRNN have?"
          options={[{ label: 'about 3' }, { label: 'about a dozen', correct: true }, { label: 'hundreds' }, { label: 'infinitely many' }]}>
          Randall Beer (1995) found only eleven, counting how many equilibria there are (always an odd number: 1, 3, 5, 7
          or 9) and whether there is a limit cycle. The numbers can be set in infinitely many ways, but the behaviors
          fall into a few families. This page builds a map of where each family lives, in the spirit of Beer's figures.
        </Predict>
        <p>
          Ten parameters are too many to picture at once, so we'll climb in steps: from one circuit, to a line of circuits,
          to a plane of them.
        </p>
      </Section>

      <Section id="point" n={1} title="A circuit is a point">
        <p>
          Fix the weights and time constants (the circuit from part 1's opening: each neuron excites itself with weight 7;
          neuron 1 inhibits neuron 2 with weight −5; neuron 2 excites neuron 1 with weight 5). That leaves the two biases.
          Every pair of biases is a different circuit, so every point in a square is a circuit. Here the square is
          blank: drag the dot and watch the circuit change.
        </p>
        <WhenNear minHeight={520}><MapFigure weights={MAIN} point={p1} setPoint={setP1} classes={false}
          caption={<><i>Every circuit with these weights</i> is the plane of the two biases, with the center-crossing circuit marked +. <i>The circuit at the dot</i> shows that circuit, live.</>} /></WhenNear>
        <Goal done={found.has('1') && found.has('3') && found.has('rhythm')}>
          Find a circuit with <b>one</b> equilibrium {found.has('1') ? '✓' : ''}, one with <b>three</b> {found.has('3') ? '✓' : ''},
          and one with a <b>rhythm</b> {found.has('rhythm') ? '✓' : ''}.
        </Goal>
        <p>
          Most of the square is quiet: one equilibrium that every path leads to. Near the center, things get interesting.
          The <b>center-crossing</b> circuit (+), which part 1 met, sits at the middle of the action, which is no accident.
        </p>
      </Section>

      <Section id="line" n={2} title="Walking along a line">
        <p>
          Wandering is slow. Instead, walk along one line through the square and record what you pass. Hold θ₂ fixed and
          slide θ₁ from left to right. At each θ₁, plot neuron 1's output at every equilibrium. Where the circuit
          oscillates, shade the range its output swings through. The result is a <b>bifurcation diagram</b>.
        </p>
        <WhenNear minHeight={520}><LineFigure weights={MAIN} line={line} s={s} setS={setS}
          caption="The bifurcation diagram along a line through the bias plane, and the circuit at the chosen point on it."
          lineControls={<>
            Line: <button className="btn small" aria-pressed={lineKind === 'horizontal'} onClick={() => { setLineKind('horizontal'); setS(0.5); }}>θ₁ varies, θ₂ fixed</button>{' '}
            <button className="btn small" aria-pressed={lineKind === 'drive'} onClick={() => { setLineKind('drive'); setS(0.4); }}>part 1's drive slider</button>
            {lineKind === 'horizontal' && <> · θ₂ = <Scrub label="theta 2" value={t2} onChange={setT2} min={-7} max={5} step={0.25} digits={2} /></>}
          </>} /></WhenNear>
        <p>
          Reading from the left: one stable equilibrium (solid). At the first <b>fold</b> a new pair appears, a stable one
          and an unstable one (dashed): three equilibria, as in part 1's switch. At the next fold, a stable and an unstable
          equilibrium meet and vanish together, and the circuit has nowhere to rest: it oscillates.
        </p>
        <Predict question="Drag the dot along the diagram toward either edge of the green band. Just inside the edge, the rhythm…"
          options={[{ label: 'shrinks and fades away' }, { label: 'keeps its full size but slows down more and more', correct: true }, { label: 'speeds up' }]}>
          Watch the period panel shoot up near the edges. The equilibria vanished, but their ghost lingers: the circuit
          still crawls through the spot where they were, a little more slowly each time you move closer. Right at the
          fold the period becomes infinite. This is a <b>saddle-node bifurcation on a loop</b>, the way Beer (1995)
          describes oscillation ending near the center of his maps.
        </Predict>
        <p>
          Now switch to <i>part 1's drive slider</i>. That slider added the same steady input to both neurons, which
          shifts both biases equally: it walks along a diagonal line through the square.
        </p>
        <Predict question="Along the drive line, where the rhythm begins it is…"
          options={[{ label: 'full-size but extremely slow' }, { label: 'tiny, at a steady pace', correct: true }]}>
          Here the green band starts as a point and widens, while the period starts finite (about 15). The equilibrium
          doesn't vanish; it turns from a stable spiral into an unstable one and sheds a small cycle that grows as you go.
          This is a <b>Hopf bifurcation</b>. A rhythm can be born either way: at full size and infinitely slow, or tiny and at a
          definite pace.
        </Predict>
      </Section>

      <Section id="map" n={3} title="The whole map">
        <p>
          One line at a time is still slow. Step up once more: classify every point of the square and color it by what the
          circuit does. The two lines from step 2 are drawn on it, so you can see where each diagram came from.
        </p>
        <WhenNear minHeight={520}><MapFigure weights={MAIN} point={p3} setPoint={setP3} curves={curves} lines={mapLines}
          mapControls={<label className="chip"><input type="checkbox" checked={curves} onChange={(e) => setCurves(e.target.checked)} /> show bifurcation curves</label>}
          caption="Each point is classified by its number of equilibria and whether it oscillates. Click anywhere to step back down to that circuit." /></WhenNear>
        <p>
          The rhythm lives in a diamond around the center-crossing circuit. Its edges are fold curves, where the rhythm ends
          infinitely slowly, except near the diamond's corners, where Hopf curves take over and the rhythm starts small; part
          1's drive line enters through one of those corners. Outside the diamond, arms with three equilibria stretch away in
          a cross: in each arm, one neuron is a switch on its own, with two resting states, while the other sits on or off.
          Far from the center, both neurons sit on or off whatever happens: one equilibrium, and nothing much else.
          Beer (1995) noted the same thing in his maps: most of the interesting behavior happens near their centers.
        </p>
        <p>
          How do we know these colors are right, and where exactly the boundaries lie? That is the next step.
        </p>
      </Section>

      <Section id="methods" n={4} title="Three ways to know">
        <p>
          The map above took about four thousand little computations, each finding a circuit's equilibria and, where
          needed, simulating it. That's the brute-force route. Beer's 1995 maps came from a different mix: in his words,
          "a combination of elementary analysis and numerical studies". There are three kinds of tool, and they answer
          different questions:
        </p>
        <div className="xp-table-wrap">
          <table className="xp-table">
            <thead><tr><th /><th>Simulation</th><th>Continuation</th><th>Analysis</th></tr></thead>
            <tbody>
              <tr><th>How</th><td>Start the circuit somewhere and run the equations forward.</td><td>Solve for equilibria and for the conditions of a bifurcation, then follow the solutions as parameters change.</td><td>Reason about the shapes of the equations and derive formulas.</td></tr>
              <tr><th>Gives</th><td>What the circuit does from those starting points: rhythms, their periods and sizes.</td><td>Exact equilibria, including unstable ones, and exact fold and Hopf curves.</td><td>Why a boundary is where it is, for whole families of circuits at once.</td></tr>
              <tr><th>Misses</th><td>Unstable states, behaviors reached only from other starting points, regions thinner than its grid, and anything slower than the time it runs.</td><td>Needs a starting solution, and only sees local events (not, for example, a rhythm colliding with a saddle).</td><td>Usually only special cases: center-crossing circuits, or limits where the weights are large.</td></tr>
              <tr><th>On this page</th><td>The green rhythm bands, periods, and part of the map's coloring.</td><td>The fold and Hopf curves and the equilibrium branches (the same code as the lab's Dynamics card). Equilibria are found by Newton's method, solving the equations rather than simulating.</td><td>The saturation lines, the center-crossing point, and the next two figures.</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          Beer's central analytical trick reuses part 1. Call neuron 1's input from neuron 2 J₁ = w₂₁ o₂, and neuron 2's input
          from neuron 1 J₂ = w₁₂ o₁. Neuron 1 is at rest exactly when its state sits on the resting curve of a single
          self-connected neuron receiving input J₁: the curve from part 1's step 4, with its fold. Plot each neuron's
          resting curve against these two inputs and you get two copies of that one curve, one lying on its side. Where they
          cross, both neurons rest: those crossings are the circuit's equilibria.
        </p>
        <WhenNear minHeight={480}><InputSpaceFigure w={inputW} theta={inputTheta} setTheta={setInputTheta} onCount={setInputCount}
          controls={<>Weights: <Act onClick={() => { setInputW(MAIN.w); setInputTheta([-5, 0]); }}>part 1's circuit</Act> <Act onClick={() => { setInputW([6.5, 1, 1, 6.5]); setInputTheta([-3.2, -4.4]); }}>Beer 1995, Fig. 7A</Act></>} /></WhenNear>
        <Goal done={inputCount === 9}>With Beer's Fig. 7A weights, slide the two curves until they cross <b>nine</b> times. Right now they cross {inputCount} time{inputCount === 1 ? '' : 's'}.</Goal>
        <p>
          Now the geometry does the work. In Beer's words, biases slide the curves, cross-weights "merely scale" them, and
          self-weights decide whether and how far each one folds. Nine crossings need each curve's fold to be wider than the
          range of input that neuron receives, so the folds can hook around each other. That is a condition you can check with
          a calculator before simulating anything. Each crossing that appears or vanishes as a curve slides past a fold is a
          saddle-node bifurcation, so the folds' edges predict where the boundaries of the map must lie.
        </p>
      </Section>

      <Section id="center" n={5} title="Exact answers at the center">
        <p>
          At one special place, everything can be computed by hand: the center-crossing circuit. There, every neuron sits
          at the middle of its sigmoid, where its slope is exactly 1/4, so the circuit's behavior near its central
          equilibrium follows from a formula. For two neurons with time constants 1, the central equilibrium's eigenvalues
          (its growth rates) are
        </p>
        <div className="xp-eq" role="math" aria-label="lambda equals minus 1 plus the sum of the self weights over 8, plus or minus the square root of the difference of the self weights over 8 squared plus w12 w21 over 16">
          λ = −1 + (w₁₁ + w₂₂)/8 ± √( ((w₁₁ − w₂₂)/8)² + w₁₂w₂₁/16 )
        </div>
        <p>
          With equal self-weights w and cross-weights −c and +c, this becomes λ = −1 + w/4 ± i·c/4: a spiral that turns at a
          rate set by the cross-weights and grows or shrinks at a rate set by the self-weights. It switches from shrinking to
          growing at exactly <b>w = 4</b>, whatever c is. That is a Hopf bifurcation, located with pencil and paper.
        </p>
        <WhenNear minHeight={320}><CenterFigure c={centerC}
          controls={<>Cross-weight size c = <Scrub label="cross-weight size" value={centerC} onChange={setCenterC} min={1} max={8} step={0.5} />.</>} /></WhenNear>
        <p>
          The rhythm's other end comes from the geometry of step 4. As the self-weights grow, the folds widen; once each fold
          is wider than the cross-weight, the two curves cross nine times at the center, and the rhythm gives way to resting
          states. For c = 5 the two answers agree to two decimals (w ≈ 11.74); for c = 1 the rhythm ends a little earlier,
          near 6.2, because the geometric condition is exact only for large weights. (The same condition, fold width equal
          to the cross-weight, gives the boundary Beer computed in 1995: w ≈ 6.28755 for a cross-weight of 1.) Formula,
          geometry and simulation agree.
        </p>
        <Aside title="When analysis caught the simulation out">
          <p>
            When this page was first built, the map's simulation stopped finding the rhythm a little before that geometric
            limit. The circuits there still had a single, repelling equilibrium. Analysis says such a circuit <i>must</i>
            oscillate: in a plane, a path that stays inside a bounded region and avoids every equilibrium has to settle onto
            a closed loop (the Poincaré–Bendixson theorem). The rhythm was there, only too slow to show up within the simulated
            time, because near the boundary its period grows without limit. The classifier now uses the theorem: a single
            repelling equilibrium means a rhythm, however slow. That is the trade-off in miniature: simulation measures what it
            can see, and analysis tells you what must be there.
          </p>
        </Aside>
      </Section>

      <Section id="weights" n={6} title="Weights reshape the map">
        <p>
          The map was for one set of weights. Change the weights and the whole map changes: biases slide the nullclines
          past each other, while the weights set their shapes, and so decide which crossings are possible at all.
        </p>
        <Predict question="Raise both self-weights from 7 to 12, keeping the cross-weights. The rhythm diamond will…"
          options={[{ label: 'grow' }, { label: 'stay about the same' }, { label: 'vanish, giving way to circuits with more resting states', correct: true }]}>
          Strong self-excitation makes each neuron a decisive switch, so the nullclines fold deeply and cross more often: the
          circuits fill with three, five and, at the center, nine equilibria instead, just as step 5 predicted. Beer (1995)
          chose self-weights "sufficiently small that limit cycles were possible" for his oscillatory map. Too little
          self-excitation fails too: below 4 the center becomes a stable spiral. Rhythms live in a window of self-weights.
        </Predict>
        <WhenNear minHeight={520}><MapFigure weights={weights4} point={p4} setPoint={setP4} curves
          caption="The bias map for the chosen weights, and the circuit at the dot."
          mapControls={<>
            Self-weights w₁₁ = w₂₂ = <Scrub label="self-weights" value={self4} onChange={(v) => { setSelf4(v); recenter4(weightsOf(v, cross4, sym4)); }} min={2} max={14} step={0.5} />,
            cross-weights of size <Scrub label="cross-weights" value={cross4} onChange={(v) => { setCross4(v); recenter4(weightsOf(self4, v, sym4)); }} min={0.5} max={8} step={0.5} />,{' '}
            <button className="btn small" aria-pressed={!sym4} onClick={() => { setSym4(false); recenter4(weightsOf(self4, cross4, false)); }}>one excites, one inhibits</button>{' '}
            <button className="btn small" aria-pressed={sym4} onClick={() => { setSym4(true); recenter4(weightsOf(self4, cross4, true)); }}>both excite</button>.
            Presets: <Act onClick={() => preset(7, 5, false)}>part 1's circuit</Act> <Act onClick={() => preset(5.5, 1, false)}>Beer 1995, Fig. 7B</Act> <Act onClick={() => preset(6.5, 1, true)}>Beer 1995, Fig. 7A</Act>
          </>} /></WhenNear>
        <p>
          Try Beer's two bias maps from his 1995 paper. With weak cross-weights of opposite sign (Fig. 7B), the rhythm
          shrinks to a small region at the center of a diamond. With cross-weights of the same sign (Fig. 7A), there is no
          rhythm at all, but the center now holds circuits with five, seven and even nine equilibria, the maximum a
          two-neuron circuit can have: four stable states, two bits of memory, as in part 1's two switches.
        </p>
        <Aside title="What about the time constants?">
          <p>
            Only their ratio matters, since scaling both just rescales time. The nullclines don't depend on them, so they
            can't change the number of equilibria, but they can change stability: changing the ratio can create or destroy a
            rhythm through a Hopf bifurcation (Beer 1995). Try it in the sandbox below.
          </p>
        </Aside>
      </Section>

      <Section id="saturation" n={7} title="Saturation and bigger circuits">
        <p>
          Why is most of the map so dull? Look at the bias of one neuron. If it is very negative, the neuron stays off no
          matter what the other neuron sends it; if very positive, it stays on. A neuron in either state is
          <b> saturated</b>: it stops taking part in the dynamics and acts like a constant input to the rest. Beer (2006)
          showed that these saturation boundaries divide parameter space into regions where the circuit effectively has
          fewer neurons.
        </p>
        <WhenNear minHeight={520}><MapFigure weights={MAIN} point={p5} setPoint={setP5} saturation
          caption="Dashed lines: beyond them, a neuron is saturated off or on whatever the other neuron does (computed from where its input range clears its folds). Click in a corner and in the center to compare." /></WhenNear>
        <p>
          These lines aren't simulated. They come straight from the folds of step 4: a neuron is saturated when the whole
          range of input it can receive lies beyond one edge of its fold. Beer (1995) derived lines like these as the
          large-weight limits of the map's saddle-node curves; Beer (2006) showed that the outermost of them divide
          parameter space into regions with different numbers of active neurons. The dashed lines cut the square into nine
          regions. In the four corners both neurons are saturated: the circuit is
          effectively zero-dimensional, one fixed state. Along the edges one neuron is saturated and the other is alone: the
          arms of three equilibria that reach out there are that single self-exciting neuron switching, as in part 1's step 3.
          Only the central region has both neurons active, and only there can the two interact to make a rhythm.
        </p>
        <Predict question="Pick a two-neuron circuit at random, with every weight and bias uniform between −16 and 16. What is the chance it has nine equilibria, the richest phase portrait?"
          options={[{ label: 'about 10%' }, { label: 'about 1%' }, { label: 'about 0.1%' }, { label: 'about 0.006%', correct: true }]}>
          Beer (2006) calculated about 0.0060%, and a sample of a million random circuits gave 0.0059%. With random
          parameters, most circuits have at least one neuron saturated, and the rich center is a small target.
        </Predict>
        <WhenNear minHeight={260}><SampleFigure /></WhenNear>
        <p>
          The central region shrinks fast as circuits grow: Beer showed that as the number of neurons increases, the chance
          of a random circuit having some saturated neurons <i>exponentially overwhelms</i> the chance of all of them being
          active. This matters for evolution, which starts from random circuits: it mostly explores saturated, simpler ones.
          Beer (1995) suggested focusing the search near center-crossing circuits, either by seeding the first generation
          with them (like the <i>Biases near center-crossing</i> button) or by evolving offsets from center-crossing biases, which the lab's
          oscillator page offers as an option. Saturated circuits aren't useless, though: a large circuit with some neurons saturated
          can still have rich dynamics in the rest, and inputs can switch which neurons are active.
        </p>
      </Section>

      <Section id="sandbox" n={8} title="Your turn">
        <p>Every weight and the ratio of the time constants, with the map recomputed as you go:</p>
        <WhenNear minHeight={520}><MapFigure weights={sandboxW} point={p6} setPoint={setP6} curves={curves6} saturation={sat6}
          caption="The bias map for any weights and time-constant ratio, and the circuit at the dot."
          mapControls={<>
            <label className="chip"><input type="checkbox" checked={curves6} onChange={(e) => setCurves6(e.target.checked)} /> bifurcation curves</label>
            <label className="chip"><input type="checkbox" checked={sat6} onChange={(e) => setSat6(e.target.checked)} /> saturation lines</label>
            <span>
            w₁₁ = <Scrub label="w11" value={sw[0]} onChange={(v) => setW6(0, v)} min={-10} max={14} step={0.5} />,
            w₂₂ = <Scrub label="w22" value={sw[3]} onChange={(v) => setW6(3, v)} min={-10} max={14} step={0.5} />,
            w₁₂ (1 → 2) = <Scrub label="w12" value={sw[1]} onChange={(v) => setW6(1, v)} min={-10} max={10} step={0.5} />,
            w₂₁ (2 → 1) = <Scrub label="w21" value={sw[2]} onChange={(v) => setW6(2, v)} min={-10} max={10} step={0.5} />,
            τ₂ / τ₁ = <Scrub label="time constant ratio" value={ratio} onChange={setRatio} min={0.2} max={5} step={0.1} />.
            </span>
          </>} /></WhenNear>
        <ul>
          <li>Find weights where a rhythm coexists with stable equilibria, so pulses could switch the circuit between beating and resting. (Beer found these regions very thin.)</li>
          <li>Make neuron 2 much slower than neuron 1. Does the rhythm region change shape?</li>
          <li>With both cross-weights negative, what does the center of the map hold?</li>
        </ul>
        <p>
          <a href={hashFor('oscillator', { circuit: circuitAt({ weights: sandboxW.w, taus: sandboxW.taus }, p6[0], p6[1]), centerCrossing: false })}>Open the circuit at the dot in the lab's oscillator page →</a>{' '}
          Its parameter map can sweep any two parameters, not just the biases, and its Dynamics card follows equilibria and
          limit cycles as a parameter changes.
        </p>
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A circuit is a point in parameter space; a slice through it is a map you can color by behavior.</li>
            <li>A bifurcation diagram is a line through the map; its folds and Hopf points are where the map's colors change.</li>
            <li>A rhythm can be born at a fold on a loop (full size, infinitely slow) or at a Hopf bifurcation (small, steady pace).</li>
            <li>Weights decide which behaviors exist at all; biases decide which one you get.</li>
            <li>Saturation makes most of parameter space simple, and more so for bigger circuits. The richest dynamics sit near center-crossing.</li>
          </ul>
        </div>
        <p className="muted small">
          Further reading: R. D. Beer (1995), On the dynamics of small continuous-time recurrent neural networks, <i>Adaptive
          Behavior</i> 3(4): 469–509. R. D. Beer (2006), Parameter space structure of continuous-time recurrent neural
          networks, <i>Neural Computation</i> 18: 3009–3051. R. D. Beer (2022), Codimension-2 parameter space structure of
          continuous-time recurrent neural networks, <i>Biological Cybernetics</i> 116: 501–515.
        </p>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
