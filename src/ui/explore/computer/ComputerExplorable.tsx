// "A computer as a dynamical system": Beer's (2023, section 2) point that a computation is a dynamical system with extra
// structure, so that "dynamical or computational" is a choice of description, shown with Euclid's algorithm, Newton's
// method and the logistic map's symbols. Numbers checked in tests/computer.test.ts.

import { Article, Section, type SectionInfo } from '../Article';
import { Sources } from '../Sources';
import { Predict, WhenNear } from '../widgets';
import { EuclidFigure, NewtonFigure, SymbolsFigure } from './figures';

const sections: SectionInfo[] = [
  { id: 'hook', title: 'Computer or dynamical system?' },
  { id: 'what', title: 'States, times and a rule' },
  { id: 'euclid', title: 'An algorithm as a flow' },
  { id: 'extra', title: 'What makes it a computation' },
  { id: 'newton', title: 'Reading a computation as dynamics' },
  { id: 'symbols', title: 'Reading dynamics as a computation' },
  { id: 'language', title: 'A choice of language' },
  { id: 'summary', title: 'What you built' },
];

export function ComputerExplorable() {
  return (
    <Article id="computer" sections={sections}>
      <Section id="hook" n={0} title="Computer or dynamical system?">
        <p className="xp-lede">
          Is the brain a computer, or a dynamical system? The question was argued for decades, and the agents on this site
          might seem to have taken a side: they are built from differential equations and analysed with attractors and
          bifurcations.
        </p>
        <p>
          Randall Beer’s answer (2023) is that there is no fact of the matter. Mathematically, a computation is a dynamical
          system with a little extra structure, and a dynamical system can be studied as a computation. Which description to
          use is a question of which one helps more. This page shows why, with an algorithm from ancient Greece, Newton’s
          method for finding roots, and one of the simplest chaotic systems.
        </p>
      </Section>

      <Section id="what" n={1} title="States, times and a rule">
        <p>
          A dynamical system has three parts: a set of possible states, a set of times, and a rule that takes the state at
          one time to the state at a later one. This is the state-determined system Ashby built his book on
          (see <a href="#/explore/ashby1">How can a machine adapt?</a>): given the state, the rule fixes what comes next.
        </p>
        <p>
          Nothing in this requires the states to be numbers on a continuum or the times to flow continuously. Beer lists what
          can be cast in this form: differential and difference equations, graph rewriting, cellular automata such as the
          Game of Life, finite-state machines and Turing machines. The states can be symbols; the times can be steps.
        </p>
      </Section>

      <Section id="euclid" n={2} title="An algorithm as a flow">
        <p>
          Euclid’s algorithm finds the greatest common divisor of two whole numbers: replace the pair (a, b) by (b, the
          remainder of a divided by b), and repeat until the remainder is zero. Read as a dynamical system, its states are
          pairs of whole numbers, its times are steps, and its rule is that replacement. The pairs with b = 0 never change:
          they are fixed points, and every other state flows to one of them.
        </p>
        <WhenNear minHeight={640}><EuclidFigure /></WhenNear>
        <p>
          Shaded by the fixed point each state reaches, the diagonal stands out: every pair (a, a) ends at (a, 0). Along
          any line through the corner, the pairs share a ratio, and the fixed point they reach grows as you move out along
          it. The states that end at the same fixed point form its basin of attraction. Shaded by steps, the square shows how long the transients last. The longest in
          the square starts from 34 and 55, neighbours in the Fibonacci sequence: Gabriel Lamé showed in 1844 that
          consecutive Fibonacci numbers are the smallest pairs needing any given number of steps.
        </p>
      </Section>

      <Section id="extra" n={3} title="What makes it a computation">
        <p>
          What does a computation add to a dynamical system? Beer’s answer is three things: an initial condition read as the
          input, a condition for stopping, and some of the state variables whose final values are read as the output. Here
          the input is the starting pair, the algorithm stops when b reaches 0, and the output is the first number of the
          fixed point.
        </p>
        <Predict question="Suppose we stopped reading the output one step earlier, at the state before the fixed point. What would change in the dynamical system?"
          options={[{ label: 'its rule' }, { label: 'its fixed points' }, { label: 'nothing: only how we read it', correct: true }]}>
          Nothing. The states, the rule and the flow are the same; only the extra structure laid over them changes. That
          structure is where the computational reading lives, and it is chosen by whoever reads the system.
        </Predict>
      </Section>

      <Section id="newton" n={4} title="Reading a computation as dynamics">
        <p>
          Sometimes studying a computation as a dynamical system shows things the computational view hides. Newton’s method
          finds a root of an equation by guessing and improving the guess; Beer cites dynamical analyses of it (Campos,
          Canela and Vindel 2022). Take the equation z³ = 1 over the complex numbers. It has three roots, and the method
          turns each guess z into z − (z³ − 1)/(3z²).
        </p>
        <WhenNear minHeight={640}><NewtonFigure /></WhenNear>
        <p>
          As a computation, the method takes a guess and returns a root. As a dynamical system, the roots are attracting
          fixed points, each with a basin, and the borders between the basins are fractal: wherever two colours meet, the
          third is there too, in ever smaller pieces. Near a border, guesses a hair apart return different roots, and the
          method takes a long time to decide. That structure is a fact about the computation, but it is stated in the
          language of dynamics.
        </p>
      </Section>

      <Section id="symbols" n={5} title="Reading dynamics as a computation">
        <p>
          It works the other way too. The logistic map x → 4x(1 − x) is a standard example of chaos: nearby starts drift
          apart until they have nothing to do with each other. Record only whether each step lands left or right of ½,
          and the orbit becomes a string of symbols. This is <i>symbolic dynamics</i>, which Beer also cites (Hao and Zheng
          2018): a chaotic system read as something that writes out symbols.
        </p>
        <WhenNear minHeight={560}><SymbolsFigure /></WhenNear>
        <p>
          Each further symbol the two starts share needs them about twice as close, so every decimal digit of agreement buys
          about three more symbols. Each word of symbols belongs to one interval of starts, and the orbit writes out, one
          symbol per step, where in the interval its start was: the map reads its initial condition out like the digits of a
          number. That is a computational description of a chaotic flow, and it is how chaos is often proved.
        </p>
      </Section>

      <Section id="language" n={6} title="A choice of language">
        <p>
          So the question “computer or dynamical system?” has no answer to discover. Beer separates the roles each idea
          plays in cognitive science. Computation, for instance, is a phenomenon to explain (following a procedure step by
          step, as when doing one’s taxes), a technology for simulating models, a mathematics, a framework and language, and,
          supposedly, a hypothesis about what minds are. The roles are easily confused: simulating the solar system on a
          computer is no evidence that planets compute their orbits, and simulating a model of the mind is no evidence that
          minds compute either.
        </p>
        <p>
          What is left to argue about is which language is more productive for a given question. This site mostly uses the
          dynamical one, for a reason that fits its agents: they run continuously, coupled to a body and a world, with no
          stopping point and no final state to read as an answer. Their behaviour is the ongoing trajectory itself. Chapter 3
          takes the Game of Life, a system that can carry out any computation, and studies it through the dynamics of
          a <a href="#/explore/glider">glider</a>.
        </p>
      </Section>

      <Section id="summary" n={7} title="What you built">
        <div className="xp-summary">
          <h3>What you built</h3>
          <ul>
            <li>A dynamical system is a set of states, a set of times and a rule; the states can be symbols and the times steps.</li>
            <li>Euclid’s algorithm is an iterated map whose fixed points are its outputs and whose basins are the pairs with the same greatest common divisor.</li>
            <li>A computation is a dynamical system plus an input read from the initial condition, a stopping condition and an output read from the final state.</li>
            <li>Read as dynamics, Newton’s method has basins with fractal borders, where nearby guesses find different roots.</li>
            <li>Read as a computation, a chaotic map writes out its initial condition one symbol per step.</li>
            <li>Whether a system is dynamical or computational is not a fact to discover but a choice of language.</li>
          </ul>
        </div>
        <Sources ids={['beer2023']} more={['ashby1960', 'campos2022', 'haoZheng2018']}>
          <p>
            Euclid’s transients, the basins of Newton’s method and the symbol intervals of the logistic map are computed by
            the site and checked in its tests. Campos, Canela and Vindel (2022) and Hao and Zheng (2018) are listed because
            Beer (2023) cites them for these two directions; the page does not draw on them.
          </p>
        </Sources>
        <p><a href="#/explore">← Back to all explorables</a></p>
      </Section>
    </Article>
  );
}
