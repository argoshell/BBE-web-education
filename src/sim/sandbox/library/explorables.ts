// Library entries that restate the small models of this site's explorables in the sandbox's language: the two kinds
// of law, the protocell, braking, the body's part, computations as maps, and the chemistry of one cell. Numbers that
// the site's code exports are imported from it, so an entry cannot drift from its page; the ones that are only
// default arguments there (the muscle's pulse train, the joint's damping) are checked against the site's functions
// called with their defaults. Every statement an entry makes is a test in tests/sandboxLibraryExplorables.test.ts.

import { REST } from '../../analysis/braking';
import { EXTENSOR_END, FLEXOR_END } from '../../analysis/body';
import { OSC_DEFAULTS } from '../../analysis/laws';
import { BIND, DECAY, DT, MAKE, START_LEVEL, TUMBLE_BASE, TUMBLE_C, UNBIND, UPTAKE } from '../../analysis/metabolism';
import { PROTO_DEFAULTS } from '../../analysis/protocell';
import { num } from '../circuit';
import type { LibraryEntry } from './types';

/** A rate written as the power of e it is (the site derives each rate from an energy barrier). */
const barrier = (k: number) => `e^${num(Math.round(Math.log(k) * 1000) / 1000)}`;

const O = OSC_DEFAULTS, P = PROTO_DEFAULTS;

const kepler = `# A planet round a sun
# Newton’s law of gravity, in units where the sun’s pull (G times its mass) is 1
x' = vx
y' = vy
vx' = -x/r^3
vy' = -y/r^3
r = sqrt(x^2 + y^2)

# Launched from (1, 0) sideways at speed v0: 1 gives a circle, sqrt(2) or more escapes
v0 = 0.8 in 0.5..1.6
x(0) = 1
vy(0) = v0

# What the law keeps fixed along the way
energy = (vx^2 + vy^2)/2 - 1/r
swept = x*vy - y*vx                     # angular momentum: twice the area swept per unit of time
a = -1/(2*energy)                       # half the long axis of the ellipse
period = if(a > 0, 2*pi*a^1.5, 0)       # Kepler’s third law (0 for a planet that escapes)

method rk4
step 0.002
duration 20
`;

const hkbPhase = `# Two fingers keeping time: the Haken–Kelso–Bunz phase law
# phi is how far one finger’s rhythm runs ahead of the other’s: 0 is together, pi is in alternation
phi' = -a*sin(phi) - 2*b*sin(2*phi)
a = 1 in 0..2
b = 0.8 in 0..1                         # b/a falls as the fingers move faster
phi(0) = 2.8

# The landscape that phi rolls down: its valleys are the patterns that hold
V = -a*cos(phi) - b*cos(2*phi)

method rk4
step 0.01
duration 40
`;

const hkbOscillators = `# Two coupled oscillators beneath the phase law
# Each finger is an oscillator that swings less the faster it goes:
#   x'' + eps x' + w^2 x + gamma x^2 x' + delta x'^3 = coupling
x1' = v1
v1' = -eps*v1 - w^2*x1 - gamma*x1^2*v1 - delta*v1^3 + c
x2' = v2
v2' = -eps*v2 - w^2*x2 - gamma*x2^2*v2 - delta*v2^3 - c
c = (v1 - v2)*(alpha + beta*(x1 - x2)^2)        # each feels the other through their difference

w = ${num(O.w1)} in 0.6..2                            # the tempo
eps = ${num(O.eps)}
gamma = ${num(O.gamma)}
delta = ${num(O.delta)}
alpha = ${num(O.alpha)}
beta = ${num(O.beta)}

# Both start with the swing of one alone, the second phi0 out of step with the first
phi0 = 3.04 in 0..3.1416
swing = sqrt(-4*eps/(gamma + 3*delta*w^2))
x1(0) = swing
x2(0) = swing*cos(phi0)
v2(0) = swing*w*sin(phi0)

# How far the first runs ahead of the second, from -pi/2 to 3 pi/2: 0 is together, pi is in alternation
phase = mod(atan2(-v1/w, x1) - atan2(-v2/w, x2) + pi/2, 2*pi) - pi/2

method rk4
step 0.01
duration 400
`;

const protocell = `# A protocell: two metabolites that make each other
# Each is made from its own food with the other as catalyst, and both decay
M1' = vmax*hill(M2)*F1 - kd*M1
M2' = vmax*hill(M1)*F2 - kd*M2
hill(x) = max(0, x)^h/(K^h + max(0, x)^h)

vmax = ${num(P.vmax)}
K = ${num(P.K)}
h = ${num(P.h)} in 1..6
F1 = ${num(P.F1)} in 0..60                        # food for M1
F2 = ${num(P.F2)} in 0..20                         # food for M2
kd = ${num(P.kd)}

# The cell lives only while each metabolite is at least lo and the two together at most hi
lo = ${num(P.lo)}
hi = ${num(P.hi)}
stop when M1 < lo or M2 < lo or M1 + M2 > hi

M1(0) = 6
M2(0) = 2

method rk4
step 0.1
duration 400
`;

const braking = `# Braking by time to contact
z' = -v                                 # distance to the obstacle, meters
v' = -d                                 # speed, meters per second
tau = z/v                               # time to contact at this speed
taudot = -1 + z*d/v^2                   # how fast tau changes

# The driver brakes just hard enough to keep taudot at k, as far as the brakes allow
k = -0.5 in -0.9..-0.1
dMax = 8 in 2..12
d = clip((k + 1)*v^2/max(z, 1e-9), 0, dMax)

z(0) = 60
v(0) = 20
stop when z <= 0                        # contact
stop when v <= ${num(REST)}                     # at rest

method rk4
step 0.005
duration 30
`;

const muscle = `# A muscle smooths its motor neuron’s pulses
a' = (u - a)/tau                        # the activation follows the drive; the force is the activation
tau = 0.01 in 0.005..1                  # the muscle’s time constant, seconds

# The neuron fires in bursts: on for half of each period, and while on a brief pulse every 1/rate seconds
period = 1
rate = 25
width = 0.008
burst = mod(t, period)                  # time since this burst began
u = if(burst < period/2 and mod(burst, 1/rate) < width, 1/(width*rate), 0)

method euler
step 0.0005
duration 4
`;

const joint = `# A joint held by two spring-like muscles
# Each muscle pulls the limb toward its own end of the range, with a stiffness set by its activation
angle' = v
v' = (-b*v - K*(angle - rest))/I

flex = 0.5 in 0.05..3                   # the flexor pulls toward ${num(FLEXOR_END)} degrees
ext = 0.5 in 0.05..3                    # the extensor toward ${num(EXTENSOR_END)}
rest = (flex*(${num(FLEXOR_END)}) + ext*${num(EXTENSOR_END)})/(flex + ext)   # where the two pulls balance
K = gain*(flex + ext)                   # the stiffness of the joint
gain = 40
b = 4                                   # damping
I = 1                                   # inertia of the limb

# The limb rests where the pulls balance and is knocked by a push
push = 120 in 0..240
angle(0) = rest
v(0) = push/I

method rk4
step 0.002
duration 3.5
`;

const logistic = `# The logistic map
x(t+1) = r*x*(1 - x)
r = 4 in 0..4
x(0) = 0.2

# The orbit read as symbols: 1 in the upper half (R), 0 in the lower (L)
symbol = x >= 0.5

duration 100
`;

const newton = `# Newton’s method for z^3 = 1, as a map of the plane
# A guess z = x + i y is replaced by z - (z^3 - 1)/(3 z^2) = (2 z^3 + 1)/(3 z^2)
x2 = x^2 - y^2                          # z^2, real and imaginary parts
y2 = 2*x*y
x3 = x2*x - y2*y                        # z^3
y3 = x2*y + y2*x
nx = 2*x3 + 1                           # the numerator, 2 z^3 + 1
ny = 2*y3
dx = 3*x2                               # the denominator, 3 z^2
dy = 3*y2
den = dx^2 + dy^2
x(t+1) = (nx*dx + ny*dy)/den
y(t+1) = (ny*dx - nx*dy)/den

x(0) = 0.4
y(0) = 0.9
duration 30
`;

const euclid = `# Euclid’s algorithm as a map on two whole numbers
# (a, b) becomes (b, the remainder of a divided by b) until b is 0; a is then their greatest common divisor
a(t+1) = if(b == 0, a, b)
b(t+1) = if(b == 0, 0, mod(a, b))
n(t+1) = n + (b != 0)                   # divisions made so far

a(0) = 84
b(0) = 36
duration 12
`;

const metabolism = `# The chemistry inside one cell
# A catalyst C makes more of itself from a material M and an energy source E:
#   M + C <-> MC      MC + E -> 2 C      C decays
# One step, in the order this site’s cells take it: take up, bind, make, decay
Mi = M + uptake*dt*Mout                 # M after taking up from outside
Ei = E + uptake*dt*Eout
bound = meet(bind, Mi, C) - unbind*MC*dt
MCi = MC + bound
made = meet(make, MCi, Ei)
M(t+1) = Mi - bound
E(t+1) = Ei - made
MC(t+1) = MCi - made
C(t+1) = (C - bound + 2*made)*keep

# How much of two reactants meets in a step: k a b dt, held below what there is of either
meet(k, a, b) = k*a*b*dt/(1 + k*dt*(a + b))
keep = 1/(1 + decay*dt)

Mout = 1 in 0..1                        # the level of M outside the cell
Eout = 1 in 0..1                        # and of E
uptake = ${num(UPTAKE)}
bind = ${num(BIND)}              # ${barrier(BIND)}
unbind = ${num(UNBIND)}            # ${barrier(UNBIND)}
make = ${num(MAKE)}               # ${barrier(MAKE)}
decay = ${num(DECAY)}             # ${barrier(DECAY)}
dt = ${num(DT)}                               # the length of a step (the “step” line sets the time axis to match)

# What the catalyst does to the swimming: tumbles per unit of time
tumbles = ${num(TUMBLE_BASE)} + ${TUMBLE_C === 1 ? '' : `${num(TUMBLE_C)}*`}C

M(0) = ${num(START_LEVEL)}
E(0) = ${num(START_LEVEL)}
MC(0) = ${num(START_LEVEL)}
C(0) = ${num(START_LEVEL)}

step ${num(DT)}
duration 600
`;

export const explorableEntries: LibraryEntry[] = [
  {
    id: 'kepler-orbit', group: 'explorables', title: 'A planet round a sun',
    about: 'Newton’s inverse-square law for one planet. Kepler’s laws are not written anywhere in it, yet every bound orbit it produces is an ellipse, sweeps area at a steady rate, and has the period his third law gives.',
    text: kepler,
    from: { kind: 'explorable', id: 'laws' },
    source: 'Newton (1687)',
    differs: 'This site’s page steps the same law with a leapfrog rule and stops after one orbit, or when an escaping planet passes r = 8; the sandbox uses Runge–Kutta at the same step and runs for its whole duration. Over one orbit the two paths agree to within 0.0002 for launch speeds from 0.6 to 1.2.',
    tryIt: [
      { view: 'portrait', text: 'With y against x, the path is an ellipse with the sun at one focus, the origin. Set v0 to 1 and it is a circle of radius 1.' },
      { view: 'series', text: 'At v0 = 0.8 the planet is back where it started every 3.96 time units, the value of “period”, which the model works out from the energy alone. “energy” and “swept” stay flat the whole way.' },
      { view: 'series', text: 'Raise v0 to 1.2: the orbit is larger (a = 1.79) and the period is 14.99, which is 2π times a to the power 3/2, as Kepler’s third law says.' },
      { view: 'series', text: 'Set v0 to 1.5, past √2 = 1.41: the energy is positive, “period” reads 0, and r only grows. The planet never comes back.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-3, 1.5], yr: [-2.25, 2.25], series: ['x', 'y', 'energy', 'swept'] },
  },
  {
    id: 'hkb-phase', group: 'explorables', title: 'Two fingers keeping time (the HKB phase law)',
    about: 'One equation for how far one finger’s rhythm runs ahead of the other’s. Moving together (phi = 0) always holds; moving in alternation (phi = π) holds only while b/a is greater than 1/4, which is why speeding up makes alternating fingers fall into step.',
    text: hkbPhase,
    from: { kind: 'explorable', id: 'laws' },
    source: 'Haken, Kelso & Bunz (1985)',
    differs: 'The page adds small random kicks, so that phi leaves a pattern as soon as it stops holding. Here there are none: a run started exactly at π stays there even when π is unstable.',
    tryIt: [
      { view: 'series', text: 'With b = 0.8, phi goes from 2.8 to π and stays: alternation holds. Set b to 0.2 and run again: phi falls to 0 and the fingers move together.' },
      { view: 'equilibria', text: 'At b = 0.8, phi = π is stable (its eigenvalue is a − 4b = −2.2), with an unstable state on either side of it, at 1.89 and 4.39. At b = 0.2 those two are gone and π is unstable (eigenvalue 0.2). phi = 0 is stable at both. Since phi is an angle, the table lists the same states again every 2π.' },
      { view: 'bifurcation', text: 'Over b: phi = π turns from unstable to stable at b = 0.25, where two unstable states split off from it, one to each side. They exist only for b greater than 0.25 and move apart as b grows, toward π/2 and 3π/2. The same picture repeats every 2π in phi.' },
    ],
    open: { view: 'bifurcation', param: 'b', range: [0, 1], of: 'phi', series: ['phi'] },
  },
  {
    id: 'hkb-oscillators', group: 'explorables', title: 'Two coupled oscillators beneath the phase law',
    about: 'Two oscillators, each of which swings less the faster it goes, coupled through their difference. Swinging together attracts at any tempo; swinging in alternation attracts only up to a tempo of about 1.18 (averaging the equations predicts √(4/3) ≈ 1.15), so the phase law’s switch comes out of a mechanism.',
    text: hkbOscillators,
    from: { kind: 'explorable', id: 'laws' },
    source: 'Haken, Kelso & Bunz (1985), with this site’s values of gamma and beta',
    differs: 'The page raises the tempo steadily during a run, can give the two oscillators different tempos, and adds small random kicks. Here both share one fixed tempo w and there is no noise.',
    tryIt: [
      { view: 'series', text: 'At w = 1, x1 and x2 mirror each other and “phase” stays at π (3.14): alternation holds. Set w to 1.5 and run again: the phase leaves π, is near 0 by about t = 55, and stays at 0.' },
      { view: 'series', text: 'Set phi0 to 0.5. At any tempo (try 0.6, 1 and 2) the phase goes to 0: swinging together always holds.' },
      { view: 'rhythm', text: 'At w = 1 the rhythm the run settles on is the alternating one, with period 6.24, and it attracts: the largest of its other multipliers is 0.82. At w = 1.5 the run settles on the together rhythm instead, with period 4.15.' },
    ],
    open: { view: 'series', series: ['x1', 'x2', 'phase'], x: 'x1', y: 'x2', xr: [-1, 1], yr: [-1, 1] },
  },
  {
    id: 'protocell', group: 'explorables', title: 'A protocell that can die',
    about: 'Two metabolites, each made with the help of the other. The equations have a living resting state and a dead one; the limits within which the cell counts as alive are added from outside, and a run stops when it crosses one.',
    text: protocell,
    from: { kind: 'explorable', id: 'viability' },
    source: 'McShaffrey & Beer (2023)',
    tryIt: [
      { view: 'portrait', text: 'There are three resting states: (0, 0), stable, which is death; a saddle at (4.01, 2.41); and the living state at (13.81, 4.69), stable. The curve that runs into the saddle divides starts that run down to nothing from starts that head for the living state.' },
      { view: 'series', text: 'Start at M1 = 3, M2 = 2, on the dying side: the run stops at t = 77.5, when M2 falls below lo. Start at M1 = 10, M2 = 9, on the living side but with too much: it stops at t = 3.8, when M1 + M2 passes hi.' },
      { view: 'basins', text: 'Over 0..20 for both, only part of the plane ends at the living state. Every start on the dying side of the saddle’s curve is stopped, and so are starts on the living side that overshoot hi on the way.' },
      { view: 'bifurcation', text: 'Over F2: the living state and the saddle meet and vanish in a fold at F2 = 4.56. With less food than that, only the dead state is left.' },
    ],
    open: { view: 'portrait', x: 'M1', y: 'M2', xr: [0, 20], yr: [0, 20], param: 'F2', range: [0, 20], of: 'M1' },
  },
  {
    id: 'braking', group: 'explorables', title: 'Braking by time to contact',
    about: 'A driver who never estimates distance or speed, only tau, the time to contact, and how fast it shrinks. Braking so as to hold tau’s rate of change at −0.5 is a constant deceleration that ends at rest at the obstacle; above −0.5 the braking eases off, below it the braking needed grows past what the brakes can give.',
    text: braking,
    from: { kind: 'explorable', id: 'braking' },
    source: 'Lee (1976)',
    differs: 'The page holds the braking fixed within each step of 0.005 s and works out the moment of rest or contact inside the last step. Here the equations are integrated by Runge–Kutta and the run ends at the first step past that moment, so positions differ from the page’s by up to about 1 cm. The page’s other two drivers (constant braking, and one who reads tau from the image) are left out.',
    tryIt: [
      { view: 'series', text: 'With k = −0.5 the braking d is constant at 3.33, taudot stays at −0.5, and the car comes to rest at the obstacle after 5.99 s, less than a millimeter from it.' },
      { view: 'series', text: 'Set k to −0.3: the braking starts harder (4.67) and eases off almost to nothing, and the car creeps to rest about 1 cm short after 9.2 s.' },
      { view: 'series', text: 'Set k to −0.7: the braking starts gently (2.0) and has to grow. It reaches dMax at 3.9 s, taudot then falls away toward −1, and the car hits the obstacle at 4.4 m/s.' },
      { view: 'portrait', text: 'With v against z, each held value of k traces the curve v = 20·(z/60)^(k + 1) toward the corner at rest and contact, until the brakes reach their limit.' },
    ],
    open: { view: 'series', series: ['v', 'd', 'taudot'], x: 'z', y: 'v', xr: [0, 60], yr: [0, 20] },
  },
  {
    id: 'muscle-filter', group: 'explorables', title: 'A muscle smooths its motor neuron’s pulses',
    about: 'A motor neuron fires bursts of brief pulses; the muscle’s activation follows with a time constant tau. A slow enough muscle turns the pulses into a steady pull while still following the bursts; a slower one loses the bursts too.',
    text: muscle,
    from: { kind: 'explorable', id: 'body' },
    differs: 'A pulse that begins or ends exactly on a time step can fall one step earlier or later than on the page, because the two round the remainder differently; the force then differs from the page’s by a few steps’ worth of drive at most.',
    tryIt: [
      { view: 'series', text: 'With tau = 0.01 the force jumps with every pulse: late in a burst it swings between 0.10 and 2.85, and it falls to 0 in each pause.' },
      { view: 'series', text: 'Set tau to 0.25: the pulses are smoothed to a ripple (between 0.67 and 0.95 late in a burst), and the bursts still come through, with the force falling to 0.12 in each pause.' },
      { view: 'series', text: 'Set tau to 1: now the bursts are smoothed away too, and over the last second the force only moves between 0.37 and 0.64.' },
    ],
    open: { view: 'series', series: ['u', 'a'] },
  },
  {
    id: 'joint-spring', group: 'explorables', title: 'A joint held by two spring-like muscles',
    about: 'Two muscles pull a limb toward opposite ends of its range, each with a stiffness set by its activation. The limb rests where the pulls balance and returns there after a push with no change in the commands; tensing both muscles keeps the resting angle and makes the joint stiffer.',
    text: joint,
    from: { kind: 'explorable', id: 'body' },
    differs: 'On the page the limb is knocked half a second into the run, and the motion is stepped with a semi-implicit Euler rule. Here the push is the limb’s starting speed and the equations are integrated by Runge–Kutta, so angles differ from the page’s by up to about 0.1 degrees at its step.',
    tryIt: [
      { view: 'series', text: 'The push carries the limb 12.5 degrees from rest; it swings back, overshoots less each time, and is within 0.1 degrees of rest by the end.' },
      { view: 'equilibria', text: 'The resting state is a stable spiral with eigenvalues −2 ± 6i: the swings die away at rate b/(2I) and come at frequency √(K/I − (b/2I)²).' },
      { view: 'series', text: 'Set flex to 0.25 and ext to 0.75: the limb now rests at 30 degrees, and the same push still carries it 12.5 degrees, since the stiffness flex + ext has not changed.' },
      { view: 'series', text: 'Set flex and ext both to 3: the resting angle is 0 again, but the push now carries the limb only 6.4 degrees, and it rings faster (eigenvalues −2 ± 15.4i).' },
    ],
    open: { view: 'series', series: ['angle'], x: 'angle', y: 'v', xr: [-15, 15], yr: [-130, 130] },
  },
  {
    id: 'logistic-map', group: 'explorables', title: 'The logistic map',
    about: 'One line that never settles and never repeats when r = 4. Read coarsely, as L or R for the lower or upper half, its orbit is a string of symbols as unpredictable as coin tosses, though every step is exact arithmetic.',
    text: logistic,
    from: { kind: 'explorable', id: 'computer' },
    differs: 'The page keeps r at 4; here it is a parameter.',
    tryIt: [
      { view: 'series', text: 'From 0.2 the orbit wanders over the whole interval from 0 to 1. “symbol” reads it as L and R: the first twelve are L R R L R R R L L R L R.' },
      { view: 'chaos', text: 'The Lyapunov exponent is ln 2 = 0.693: on average the gap between two nearby starts doubles at every step. Two runs that start a hundred-millionth apart differ by more than 0.1 after 24 steps.' },
      { view: 'bifurcation', text: 'Over r from 2.5 to 4: the state at 1 − 1/r gives way to a period-2 orbit at r = 3. At r = 3.5 the orbit has period 4; at r = 3.9 and 4 it has no period. Widen the range to start at 0 and the state at 0 hands over to the state at 1 − 1/r at r = 1.' },
    ],
    open: { view: 'bifurcation', param: 'r', range: [2.5, 4], of: 'x', series: ['x'] },
  },
  {
    id: 'newton-basins', group: 'explorables', title: 'Newton’s method as a map of the plane',
    about: 'The rule for improving a guess at a cube root of 1, read as a dynamical system on the complex plane. The three roots are its attractors, and the answer the computation gives is the basin the first guess lies in.',
    text: newton,
    from: { kind: 'explorable', id: 'computer' },
    tryIt: [
      { view: 'series', text: 'From (0.4, 0.9) the guess is thrown about for a dozen steps, as far out as x = −2.69, before it falls onto the root at (−0.5, 0.866), which it reaches to six decimal places at step 17.' },
      { view: 'equilibria', text: 'Three fixed points, the cube roots of 1 at (1, 0) and (−0.5, ±0.866). Each is stable with both eigenvalues 0, which is why the last few steps double the number of correct digits.' },
      { view: 'basins', text: 'Over −2..2 for both, every start ends on one of the three roots, in shares of about a third each (a little more, 36%, for the root at 1). The three basins meet at the origin and interleave along their borders.' },
    ],
    open: { view: 'basins', x: 'x', y: 'y', xr: [-2, 2], yr: [-2, 2], series: ['x', 'y'] },
  },
  {
    id: 'euclid', group: 'explorables', title: 'Euclid’s algorithm as a map',
    about: 'The oldest algorithm, read as a dynamical system on pairs of whole numbers: every start runs to a fixed point (g, 0), and g is the greatest common divisor. The length of the transient is the number of divisions the algorithm makes.',
    text: euclid,
    from: { kind: 'explorable', id: 'computer' },
    source: 'Euclid, Elements, Book VII',
    differs: 'The count n is added here, to show the number of divisions as a state.',
    tryIt: [
      { view: 'series', text: 'From (84, 36) the state goes to (36, 12) and then (12, 0), and stays: the answer is 12, after n = 2 divisions.' },
      { view: 'series', text: 'Change the starts to a(0) = 55 and b(0) = 34, neighbors in the Fibonacci sequence: it takes 8 divisions to reach 1. Among starts up to 100 the slowest is (55, 89), with 10.' },
      { view: 'series', text: 'Swap the starts to a(0) = 36 and b(0) = 84: the first step only exchanges them, so the same answer takes n = 3.' },
    ],
    open: { view: 'series', series: ['a', 'b', 'n'] },
  },
  {
    id: 'metabolism-cell', group: 'explorables', title: 'The chemistry inside one cell',
    about: 'A catalyst that makes more of itself from a material M and an energy source E taken up from outside. Where there is more food the cell comes to hold more catalyst, and since catalyst is what makes the cell tumble, that is all the steering it has.',
    text: metabolism,
    from: { kind: 'explorable', id: 'metabolism' },
    source: 'Egbert, Barandiaran & Di Paolo (2010)',
    differs: 'This is a cell held in one place, where the levels of M and E outside stay fixed. The swimming and its random tumbles are left out, and so are the second pair of foods and the poison.',
    tryIt: [
      { view: 'series', text: 'With both levels at 1, C climbs from 0.05 to 10.92, which is uptake × level / decay; it is at 10.89 by t = 200. “tumbles” is then about 11 per unit of time, so a cell in rich food hardly moves from the spot.' },
      { view: 'series', text: 'Set Mout to 0.5: C settles near 5.46, half as much, and the E the cell cannot use piles up inside it (to about 61 by the end).' },
      { view: 'series', text: 'Set Eout to 0.5 instead (Mout back at 1): now M piles up (to about 50) and holds catalyst bound as MC (about 10), and the free C stays lower, near 4.5.' },
    ],
    open: { view: 'series', series: ['C', 'MC', 'M', 'E'] },
  },
];
