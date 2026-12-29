// Textbook systems whose answers are known, for learning the sandbox's views on ground that can be checked:
// each claim below is a test in tests/sandboxLibraryClassics.test.ts.

import type { LibraryEntry } from './types';

export const classicEntries: LibraryEntry[] = [
  {
    id: 'saddle-node', group: 'classics', title: 'Two resting states meet and vanish (saddle-node)',
    about: 'The simplest way for a resting state to appear or disappear: a stable and an unstable one approach each other as a parameter changes, meet, and are gone.',
    source: 'The normal form of the fold bifurcation',
    text: `# Saddle-node: two resting states meet and vanish
x' = r + x^2
r = -1 in -2..1
x(0) = -2
duration 20
`,
    tryIt: [
      { view: 'equilibria', text: 'With r = −1 there are two resting states, at −1 (stable) and +1 (unstable). Raise r toward 0 and watch them close in.' },
      { view: 'bifurcation', text: 'Over r the two states trace a parabola that turns back at r = 0, the fold. Past it nothing is at rest.' },
      { view: 'series', text: 'Set r just above 0 (0.01) and start at −2: the state lingers near 0, where the resting states used to be, before running off.' },
    ],
    open: { view: 'bifurcation', param: 'r', range: [-2, 1], of: 'x' },
  },
  {
    id: 'pitchfork', group: 'classics', title: 'One resting state becomes two (pitchfork)',
    about: 'A symmetric system whose single resting state loses stability and hands over to a pair. A small bias h breaks the symmetry and turns the fork into a fold beside an unbroken branch.',
    source: 'The normal form of the pitchfork bifurcation, with an imperfection',
    text: `# Pitchfork: one resting state becomes two
x' = h + r*x - x^3
r = 1 in -1..2
h = 0 in -0.5..0.5
x(0) = 0.1
duration 40
`,
    tryIt: [
      { view: 'bifurcation', text: 'Over r, with h = 0: one stable state for r below 0, then an unstable one flanked by a stable pair at plus and minus the square root of r.' },
      { view: 'bifurcation', text: 'Set h = 0.1 and draw it again: the fork comes apart into one branch that runs straight through and a separate pair joined at a fold.' },
      { view: 'basins', text: 'With r = 1 and h = 0, starts below zero go to −1 and starts above it to +1.' },
    ],
    open: { view: 'bifurcation', param: 'r', range: [-1, 2], of: 'x' },
  },
  {
    id: 'hopf', group: 'classics', title: 'A rhythm is born (Hopf)',
    about: 'A resting state that spirals loses stability and sheds a rhythm. With s = −1 the rhythm grows gently from nothing (supercritical); with s = +1 it appears at full size, and coexists with rest before the change (subcritical).',
    source: 'The normal form of the Hopf bifurcation, with a fifth-order term',
    text: `# Hopf: a resting state gives way to a rhythm
r2 = x^2 + y^2
x' = mu*x - w*y + (s*r2 - c*r2^2)*x
y' = w*x + mu*y + (s*r2 - c*r2^2)*y
mu = 0.3 in -1..1
w = 1 in 0.2..3
s = -1 in -1..1
c = 0 in 0..1
x(0) = 0.1
duration 100
`,
    tryIt: [
      { view: 'rhythm', text: 'With mu = 0.3 the rhythm has period 2π/w and radius √mu; its second multiplier, exp(−4π·mu/w), says how fast nearby states are drawn onto it.' },
      { view: 'bifurcation', text: 'Over mu: the resting state is stable below 0 and unstable above, with a Hopf point at 0 and the rhythm’s swing growing as √mu.' },
      { view: 'basins', text: 'Set s = 1, c = 1 and mu = −0.1: rest and a rhythm now coexist. Starts inside a circle of radius 0.34 come to rest; the others join the rhythm.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-1.5, 1.5], yr: [-1.5, 1.5], param: 'mu', range: [-1, 1], of: 'x' },
  },
  {
    id: 'damped-oscillator', group: 'classics', title: 'A mass on a spring, with friction',
    about: 'The linear oscillator: it rings at its own frequency and dies away. Its two eigenvalues tell the whole story, which makes it the place to learn to read the table of equilibria.',
    source: 'The damped harmonic oscillator',
    text: `# A mass on a spring, with friction
x' = v
v' = -w^2*x - 2*z*w*v
w = 2 in 0.5..6      # natural frequency
z = 0.1 in -0.2..1.5 # damping ratio
x(0) = 1
duration 30
`,
    tryIt: [
      { view: 'equilibria', text: 'The eigenvalues at the origin are −z·w ± w·√(1 − z²)·i: a stable spiral for z between 0 and 1.' },
      { view: 'equilibria', text: 'Raise z past 1: the imaginary parts vanish and the spiral becomes a node (no more ringing). Lower it below 0: the spiral turns unstable.' },
      { view: 'rhythm', text: 'At z = 0 every orbit is closed. The search reports a cycle that is neither stable nor unstable: both multipliers are 1.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'v', xr: [-1.5, 1.5], yr: [-3, 3] },
  },
  {
    id: 'van-der-pol', group: 'classics', title: 'A self-sustained oscillation (van der Pol)',
    about: 'Friction that pumps energy in at small swings and takes it out at large ones, so that every start ends on the same rhythm. Raising mu turns a nearly sinusoidal rhythm into slow drifts and sudden jumps.',
    source: 'van der Pol (1926)',
    text: `# van der Pol oscillator
x' = y
y' = mu*(1 - x^2)*y - x
mu = 1 in 0..8
x(0) = 0.1
duration 60
`,
    tryIt: [
      { view: 'rhythm', text: 'At mu = 1 the period is 6.663 and x swings to ±2.009. The multiplier beside the trivial one is far below 1: a strongly attracting cycle.' },
      { view: 'portrait', text: 'Start anywhere, inside or outside: every run winds onto the same loop.' },
      { view: 'series', text: 'Raise mu to 6: the rhythm becomes a relaxation oscillation, crawling along the cubic nullcline and then jumping across.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-3, 3], yr: [-4, 4] },
  },
  {
    id: 'fitzhugh-nagumo', group: 'classics', title: 'An excitable cell (FitzHugh–Nagumo)',
    about: 'A two-variable caricature of a nerve cell: a fast voltage and a slow recovery. At rest, a small kick dies away and a larger one sets off one full spike; with enough steady input the cell fires again and again.',
    source: 'FitzHugh (1961); Nagumo, Arimoto and Yoshizawa (1962)',
    text: `# FitzHugh-Nagumo: an excitable cell
v' = v - v^3/3 - w + I
w' = eps*(v + a - b*w)
I = 0 in 0..2         # steady input
a = 0.7
b = 0.8
eps = 0.08 in 0.01..0.3
v(0) = -0.6      # a kick away from rest (which is at v = -1.2)
w(0) = -0.62
duration 200
step 0.02
`,
    tryIt: [
      { view: 'portrait', text: 'With I = 0 the nullclines cross once, at a stable resting state near v = −1.2. The run starts at v = −0.6 and goes the long way round before it comes to rest: a spike. Click a little to the right of the resting state (v = −0.9) and that run returns directly.' },
      { view: 'bifurcation', text: 'Over I the resting state loses stability at a Hopf point near 0.331 and regains it near 1.419; between them the cell fires repeatedly.' },
      { view: 'rhythm', text: 'At I = 0.5 the firing is a stable limit cycle.' },
    ],
    open: { view: 'portrait', x: 'v', y: 'w', xr: [-2.5, 2.5], yr: [-1, 2], param: 'I', range: [0, 2], of: 'v' },
  },
  {
    id: 'lotka-volterra', group: 'classics', title: 'Predators and prey (Lotka–Volterra)',
    about: 'The original predator and prey equations. Every start lies on its own closed orbit, so there is no one rhythm that attracts: the textbook case of cycles that are not limit cycles.',
    source: 'Lotka (1925); Volterra (1926)',
    text: `# Predators and prey
x' = a*x - b*x*y       # prey
y' = d*x*y - g*y       # predators
a = 1 in 0.2..3
b = 0.5 in 0.1..2
d = 0.2 in 0.05..1
g = 0.6 in 0.1..2
x(0) = 2
y(0) = 1
duration 40
`,
    tryIt: [
      { view: 'equilibria', text: 'Besides extinction (a saddle) there is one state of coexistence, at x = g/d, y = a/b, with purely imaginary eigenvalues: neither attracting nor repelling.' },
      { view: 'portrait', text: 'Click a few starts: each run closes on itself, and no run approaches another.' },
      { view: 'rhythm', text: 'The search finds a closed orbit through the start and reports it as neutral: its multipliers are both 1.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [0, 8], yr: [0, 6] },
  },
  {
    id: 'brusselator', group: 'classics', title: 'A chemical clock (Brusselator)',
    about: 'Two reacting chemicals whose concentrations settle for small b and oscillate for large b: a model of a chemical clock.',
    source: 'Prigogine and Lefever (1968)',
    text: `# Brusselator: a chemical clock
x' = a - (b + 1)*x + x^2*y
y' = b*x - x^2*y
a = 1 in 0.5..2
b = 1.5 in 0..4
x(0) = 1
y(0) = 1
duration 80
`,
    tryIt: [
      { view: 'equilibria', text: 'The one resting state is at x = a, y = b/a.' },
      { view: 'bifurcation', text: 'Over b it loses stability at a Hopf point where b = 1 + a² (2, for a = 1), and a rhythm grows from there.' },
      { view: 'rhythm', text: 'At b = 3 the rhythm is strongly attracting.' },
    ],
    open: { view: 'bifurcation', x: 'x', y: 'y', xr: [0, 4], yr: [0, 5], param: 'b', range: [0, 4], of: 'x' },
  },
  {
    id: 'double-well', group: 'classics', title: 'Two wells and the ridge between them',
    about: 'A ball with friction in a landscape of two hollows. Which hollow it ends in depends on the start, and the dividing line is the pair of curves that lead into the saddle on the ridge.',
    source: 'The unforced Duffing oscillator',
    text: `# Two wells and the ridge between them
x' = y
y' = x - x^3 - k*y
k = 0.3 in 0..2    # friction
x(0) = 0.5
y(0) = 1.2
duration 80
`,
    tryIt: [
      { view: 'portrait', text: 'Three resting states: a well at −1, a well at +1, and a saddle at 0. The curves into the saddle wind out through the plane.' },
      { view: 'basins', text: 'The two basins are interleaved bands, and their boundary is exactly the curves into the saddle.' },
      { view: 'basins', text: 'Lower the friction k to 0.1: the bands grow thinner and more numerous, since the ball crosses the ridge more times before it settles.' },
    ],
    open: { view: 'basins', x: 'x', y: 'y', xr: [-2.5, 2.5], yr: [-2.5, 2.5] },
  },
  {
    id: 'forced-duffing', group: 'classics', title: 'A driven double well (chaos from forcing)',
    about: 'The same two wells, now shaken back and forth. For some strengths of shaking the ball hops between the wells with no pattern, and two nearly equal starts soon disagree.',
    source: 'Duffing (1918); the chaotic regime follows Guckenheimer and Holmes (1983)',
    text: `# A driven double well
x' = y
y' = x - x^3 - k*y + F*cos(w*t)
k = 0.3 in 0..1
F = 0.5 in 0..1
w = 1.2 in 0.5..2
x(0) = 1
duration 300
step 0.02
`,
    tryIt: [
      { view: 'series', text: 'With F = 0.5 the ball hops between the wells irregularly.' },
      { view: 'chaos', text: 'The largest Lyapunov exponent is positive (about 0.15): two starts a hundred-millionth apart separate until they are as far apart as the attractor is wide.' },
      { view: 'series', text: 'Lower F to 0.2: the ball stays in one well and swings with the period of the forcing.' },
    ],
    open: { view: 'series' },
  },
  {
    id: 'lorenz', group: 'classics', title: 'The Lorenz attractor',
    about: 'Three equations for a layer of fluid heated from below, and the best-known picture of chaos: an orbit that circles one wing, then the other, never repeating.',
    source: 'Lorenz (1963)',
    text: `# The Lorenz system
x' = s*(y - x)
y' = x*(r - z) - y
z' = x*y - b*z
s = 10
r = 28 in 0..50
b = 8/3
x(0) = 1
y(0) = 1
z(0) = 20
duration 60
step 0.005
`,
    tryIt: [
      { view: 'chaos', text: 'At r = 28 the exponents are about 0.91, 0 and −14.57: one direction of stretching, one of no change (along the flow), one of strong squeezing. Their sum, −(s + 1 + b), is the rate at which volumes shrink.' },
      { view: 'bifurcation', text: 'Over r: the origin is stable below 1; a pitchfork there creates the two wing states, which lose stability at a Hopf point at r = 24.74.' },
      { view: 'portrait', text: 'Plot x against z for the butterfly.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'z', xr: [-25, 25], yr: [0, 55], param: 'r', range: [0, 30], of: 'x' },
  },
  {
    id: 'rossler', group: 'classics', title: 'Period doubling to chaos (Rössler)',
    about: 'A spiral with one fold in it. As c grows its rhythm doubles its period again and again, and then is chaotic.',
    source: 'Rössler (1976)',
    text: `# The Rossler system
x' = -y - z
y' = x + a*y
z' = b + z*(x - c)
a = 0.2
b = 0.2
c = 5.7 in 1..8
x(0) = 1
y(0) = 1
duration 300
step 0.02
`,
    tryIt: [
      { view: 'bifurcation', text: 'Choose the orbit diagram over c from 2 to 6: the peaks of x split from one to two near c = 2.8, to four near 3.8, and smear into chaos past about 4.2.' },
      { view: 'rhythm', text: 'At c = 2.5 there is one stable loop; at c = 3.5 the stable rhythm takes two turns to close, so its period is about twice as long.' },
      { view: 'chaos', text: 'At c = 5.7 the largest exponent is about 0.07.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-12, 14], yr: [-13, 10], param: 'c', range: [2, 6], of: 'x' },
  },
  {
    id: 'henon', group: 'classics', title: 'A folded map of the plane (Hénon)',
    about: 'A map that stretches the plane, folds it over and squeezes it. Its attractor is a curve folded on itself without end.',
    source: 'Hénon (1976)',
    text: `# The Henon map
x(t+1) = 1 - a*x^2 + y
y(t+1) = b*x
a = 1.4 in 0..1.4
b = 0.3
x(0) = 0.1
y(0) = 0.1
duration 5000
`,
    tryIt: [
      { view: 'portrait', text: 'Plot x against y: the iterates fill in the folded attractor.' },
      { view: 'chaos', text: 'The exponents are about 0.42 and −1.62. Their sum is exactly ln b, because each step shrinks areas by the factor b.' },
      { view: 'bifurcation', text: 'The orbit diagram over a from 0 to 1.4 shows period doubling on the way to chaos, the first at a = 0.3675.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-1.5, 1.5], yr: [-0.45, 0.45], param: 'a', range: [0, 1.4], of: 'x' },
  },
];
