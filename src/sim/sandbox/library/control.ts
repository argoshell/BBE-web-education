// Control tasks: a body, a controller, and the question of what the closed loop does. The cart and pole, the
// pendulum and the one-legged walker are this site's own bodies (src/sim/agents/minimal/reuse.ts, src/sim/agents/
// legged/body.ts), written so that a run follows the site's code step for step; the evolved network and the walker's
// circuit are read from the site's modules, so the entries cannot drift from them. The mountain car, the bouncing
// ball and the thermostat are standard examples new to the site. Each claim below is a test in
// tests/sandboxLibraryControl.test.ts.

import type { CTRNNParams } from '../../core/ctrnn';
import { chielCpg } from '../../agents/legged';
import { defaultBody, type LegBodyParams } from '../../agents/legged/body';
import { decodeReuse, N_H, N_OUT, TASK_IN, TASK_OUT, type ReuseNet } from '../../agents/minimal/reuse';
import presets from '../../agents/minimal/reusePresets.json';
import { num } from '../circuit';
import type { LibraryEntry } from './types';

const list = (a: ArrayLike<number>) => `[${Array.from(a, num).join(', ')}]`;

// ---- the cart and pole (PoleBody in reuse.ts): the same operations in the same order, so that a run with
// `method euler` and step 0.05 gives the site's numbers exactly

const POLE_CONSTANTS = `g = 9.8                  # gravity
mc = 1                   # mass of the cart
mp = 0.1                 # mass of the pole
l = 0.5                  # half the pole's length`;

const POLE_BODY = `s = sin(angle)
c = cos(angle)
push = (F + mp*l*omega*omega*s)/(mc + mp)
alpha = (g*s - c*push)/(l*(4/3 - mp*c*c/(mc + mp)))    # the pole's angular acceleration
acc = push - mp*l*alpha*c/(mc + mp)                    # the cart's acceleration

x' = v
v' = acc
angle' = omega           # 0 is upright
omega' = alpha`;

const POLE_LIMITS = `# The site's limits: past either one the pole counts as fallen
stop when abs(x) > 2.4
stop when abs(angle) > 12*pi/180`;

const poleFree = `# A pole on a cart, left alone
# The cart and pole of this site's "One network, three jobs" page, with a constant force F in place of the network.
${POLE_CONSTANTS}
F = 0 in -10..10         # force on the cart

${POLE_BODY}
angle(0) = 0.05

# The energy of cart and pole. With F = 0 nothing adds or removes any, so an exact solution keeps it constant
E = (mc + mp)*v^2/2 + mp*l*v*omega*c + (2/3)*mp*l^2*omega^2 + mp*g*l*c

# As the site runs it: forward Euler, 200 steps of 0.05
method euler
step 0.05
duration 10
`;

/** The gains of the feedback entry: chosen so that upright is stable for the differential equation and for its
 *  Euler steps of 0.05 (the test computes both). */
export const POLE_GAINS = [2, 3, 30, 7] as const;

const poleFeedback = `# A pole on a cart, held up by feedback
# The cart and pole of this site's "One network, three jobs" page, with a linear rule in place of the network:
# the force is a weighted sum of the four things the network senses.
${POLE_CONSTANTS}
k1 = ${POLE_GAINS[0]} in 0..10          # how hard to push for each unit the cart is off center
k2 = ${POLE_GAINS[1]} in 0..10          # ... for each unit of the cart's speed
k3 = ${POLE_GAINS[2]} in 0..60         # ... for each radian the pole leans
k4 = ${POLE_GAINS[3]} in 0..20          # ... for each unit of the pole's turning rate
F = clip(k1*x + k2*v + k3*angle + k4*omega, -10, 10)   # no more than 10 either way, as on the site

${POLE_BODY}
angle(0) = 0.1

${POLE_LIMITS}

method euler
step 0.05
duration 30
`;

/** The part of one of the site's networks that the cart and pole use: the four inputs it senses (the other six read
 *  0 during this task, and adding 0 changes nothing), both hidden layers, and the output that pushes the cart. The
 *  sums are written out term by term in the order of ReuseBrain.step, so that rounding is the same. */
export function poleNetworkText(net: ReuseNet): string {
  const [i0, i1] = TASK_IN.pole, out = TASK_OUT.pole[0], senses = ['x', 'v', 'angle', 'omega'], units = Array.from({ length: N_H }, (_, i) => i + 1);
  const w1 = Array.from({ length: i1 - i0 }, (_, i) => `  ${list(net.ih.subarray((i0 + i) * N_H, (i0 + i + 1) * N_H))}`);
  const w2 = units.map((i) => `  ${list(net.hh.subarray((i - 1) * N_H, i * N_H))}`);
  return `# A pole on a cart, balanced by an evolved network
# One of the networks this site evolved for its "One network, three jobs" page, opened up as equations: four senses,
# two layers of five units that pass on only what is above zero, and one output that pushes the cart.
${POLE_CONSTANTS}

# W1[sense, unit]: from x, v, angle and omega (one row each) to the first layer
W1 = [
${w1.join(',\n')}
]
b1 = ${list(net.b1)}
# W2[unit, unit]: from the first layer to the second
W2 = [
${w2.join(',\n')}
]
b2 = ${list(net.b2)}
# From the second layer to the output
W3 = ${list(units.map((i) => net.ho[(i - 1) * N_OUT + out]))}
b3 = ${num(net.bo[out])}

h1[j] = max(0, b1[j] + ${senses.map((s, i) => `${s}*W1[${i + 1}, j]`).join(' + ')}) for j in 1..${N_H}
h2[j] = max(0, b2[j] + ${units.map((i) => `h1[${i}]*W2[${i}, j]`).join(' + ')}) for j in 1..${N_H}
out = 2/(1 + exp(-(b3 + ${units.map((i) => `h2[${i}]*W3[${i}]`).join(' + ')}))) - 1    # between -1 and 1
F = 10*out

${POLE_BODY}
angle(0) = 0.05

${POLE_LIMITS}

method euler
step 0.05
duration 10
`;
}

/** Which of the site's evolved networks the entry shows. */
export const POLE_PRESET = 0;

// ---- the pendulum (PendulumBody in reuse.ts) as a map: the new speed moves the angle, then the speed is limited

const pendulum = `# Swinging a pendulum up with a weak motor
# The pendulum of this site's "One network, three jobs" page. The angle is measured from upright; gravity pulls the
# pendulum away from there. The controller is NOT the site's network: it is a hand-written rule, to read and change.
h = 0.05                 # the time step (keep it equal to "step" below)
umax = 2 in 0..2         # the most torque the motor gives: too little to lift the pendulum directly
kp = 10 in 0..20         # near the top: how hard to pull back toward upright
kd = 2 in 0..5           # ... and how hard to brake

E = omega^2/2 + 15*(cos(angle) - 1)             # energy: 0 at rest upright, -30 hanging at rest
near = cos(angle) > 0.9                         # within about 26 degrees of upright
pump = -umax*sign(E)*if(omega < 0, -1, 1)       # too little energy: push with the motion; too much: against it
hold = -kp*sin(angle) - kd*omega
u = clip(if(near, hold, pump), -umax, umax)     # the torque

# The body, step for step as the site's code has it
wn = omega + h*(-15*sin(angle + pi) + 3*u)
angle(t+1) = angle + h*wn
omega(t+1) = clip(wn, -8, 8)
angle(0) = pi            # hanging straight down

step 0.05
duration 20
`;

const mountainCar = `# Mountain car: up a hill with too weak an engine
power = 0.0015 in 0..0.004   # what a full push adds to the speed in one step
pump = 1 in 0..1             # 1: push the way the car is already moving; 0: always push toward the goal
dir = if(v < 0, -1, 1)
u = pump*dir + (1 - pump)    # the engine's push, between -1 and 1
height = sin(3*x)            # the shape of the hill: the valley floor is at x = -0.52

# One step: push and slope change the speed (0.07 at most), the speed moves the car; the track ends in a wall at -1.2
vn = clip(v + power*u - 0.0025*cos(3*x), -0.07, 0.07)
xn = clip(x + vn, -1.2, 0.6)
x(t+1) = xn
v(t+1) = if(xn <= -1.2 and vn < 0, 0, vn)
x(0) = -0.5

stop when x >= 0.45          # the goal, high on the far slope
duration 1000
`;

const bouncingBall = `# A bouncing ball
g = 9.8
e = 0.8 in 0..1          # the share of its speed the ball keeps at a bounce
y' = v
v' = -g
y(0) = 1

# A step can carry the ball a little way through the floor. The bounce puts it back on the floor with the speed
# it had there (v^2 + 2*g*y, from its energy), turned around and cut by e.
when y < 0 and v < 0: y = 0, v = e*sqrt(max(0, v^2 + 2*g*y))

method rk4
step 0.001
duration 5
`;

const thermostat = `# A thermostat with hysteresis
outside = 5 in -10..30   # temperature outdoors
heater = 25 in 0..40     # how far above the outdoors the heater can hold the room
tau = 2 in 0.5..10       # how slowly the room follows (hours)
low = 19 in 10..25       # the heater switches on below this
high = 21 in 10..25      # ... and off above this

T' = (outside + heater*on - T)/tau
on' = 0                  # the heater is on (1) or off (0): nothing changes it but the two events
T(0) = 15
when on == 0 and T < low: on = 1
when on == 1 and T > high: on = 0

step 0.001
duration 5
`;

/** This site's one-legged walker (LeggedAgent.stepCpg and move in legged/body.ts) as a map: each line is one thing
 *  the code does in a step, in its order of operations, so a run gives the site's numbers exactly. `duration` is the
 *  site's run length; its loop `for (t = 0; t < duration; t += dt)` takes one step more than duration / dt. */
export function walkerText(c: CTRNNParams, b: LegBodyParams = defaultBody, dt = 0.1, duration = 220): string {
  const n = c.size;
  let steps = 0;
  for (let t = 0; t < duration; t += dt) steps++;
  return `# A one-legged walker driven by a pattern generator
# The body of this site's walker lab, one line for each thing its code does in a step. Neuron 1 puts the foot down
# (output above 0.5), neuron 2 swings the leg backward, which pushes the body forward while the foot is down, and
# neuron 3 swings the leg forward again. Nothing is sensed: the circuit keeps its own time.
N = ${n}
tau = ${list(c.taus)}
theta = ${list(c.biases)}
g = ${list(c.gains)}
# w[from, to]: one row for each sending neuron
w = [
${Array.from({ length: n }, (_, i) => `  ${list(c.weights.slice(i * n, (i + 1) * n))}`).join(',\n')}
]
h = ${num(dt)}                  # the time step (keep it equal to "step" below)
legLength = ${num(b.legLength)}
maxForce = ${num(b.maxLegForce)}
fwd = ${num(b.forwardAngleLimit)}     # the leg's forward limit, 30 degrees
back = ${num(b.backwardAngleLimit)}   # and its backward limit
maxSpeed = ${num(b.maxVelocity)}
maxTorque = ${num(b.maxTorque)}
maxOmega = ${num(b.maxOmega)}
hip = ${num(b.jointHeight)}               # height of the leg's joint
tooFar = ${num(b.instabilityDistance)}              # the body stops when it gets this far ahead of its foot

# The circuit takes one Euler step; its new outputs drive the leg
o[i] = sigma(g[i]*(y[i] + theta[i])) for i in 1..N
yn[i] = y[i] + h*(1/tau[i])*(sum(j in 1..N, w[j, i]*o[j]) - y[i]) for i in 1..N
out[i] = sigma(g[i]*(yn[i] + theta[i])) for i in 1..N
y[i](t+1) = yn[i] for i in 1..N

down = out[1] > 0.5
Ff = out[2]*maxForce
Fb = out[3]*maxForce
f = Ff - Fb
# A planted leg pushes the body, except further past its limits
force = if(down and ((angle >= back and angle <= fwd) or (angle < back and f < 0) or (angle > fwd and f > 0)), f, 0)
vn = clip(vx + h*force, -maxSpeed, maxSpeed)
cxn = cx + h*vn

# Foot down: the leg's angle follows from where the foot stands
stance = atan2(footX - cxn, footY - hip)
# Foot up: the leg swings under its torque, as far as its limits, and takes the foot with it
wn = clip(omega + h*maxTorque*(Fb - Ff), -maxOmega, maxOmega)
an = angle + h*wn
swing = clip(an, back, fwd)
footXn = if(down, footX, cxn + legLength*sin(swing))

foot(t+1) = down
cx(t+1) = cxn
vx(t+1) = if(down and cxn - footXn <= tooFar, vn, 0)
angle(t+1) = if(down, stance, swing)
omega(t+1) = if(down, (stance - angle)/h, if(an < back or an > fwd, 0, wn))
footX(t+1) = footXn
footY(t+1) = if(down, footY, hip + legLength*cos(swing))

angle(0) = fwd
footX(0) = legLength*sin(fwd)
footY(0) = hip + legLength*cos(fwd)

step ${num(dt)}
duration ${num(Math.round(steps * dt * 1e6) / 1e6)}
`;
}

export const controlEntries: LibraryEntry[] = [
  {
    id: 'cart-pole-free', group: 'control', title: 'An unstable balance: a pole on a cart, left alone',
    about: 'A pole hinged on a cart that rolls on a track, with nothing holding it up. Upright is a resting state, but the smallest lean grows: the pole falls. This is the body the next two entries have to control.',
    from: { kind: 'explorable', id: 'reuse' },
    differs: 'There is no network: the force on the cart is a number, F, zero to begin with. The site’s page stops counting the score once the pole has fallen; here nothing marks the fall and the run goes on.',
    text: poleFree,
    tryIt: [
      { view: 'series', text: 'Run it. The pole starts 0.05 rad from upright and falls: at t = 0.6 it passes 12° (0.209 rad), where the site counts it as fallen. It then swings down, through, and around.' },
      { view: 'series', text: 'Plot E, the energy. No force acts, so it should stay put, but with the site’s Euler steps of 0.05 it climbs from 0.49 to 2.4 and the pole ends up whirling over the top. Change the last lines to “method rk4” and “step 0.01”: E holds to six digits, and the pole swings between 0.05 and 2π − 0.05 without ever going over.' },
      { view: 'series', text: 'Add the line “stop when abs(angle) > 12*pi/180” to end the run where the site would stop scoring, at t = 0.6.' },
    ],
    open: { view: 'series', series: ['angle', 'E'], x: 'angle', y: 'omega', xr: [-0.5, 7], yr: [-10, 10] },
  },
  {
    id: 'cart-pole-feedback', group: 'control', title: 'Balancing by feedback: a pole on a cart',
    about: 'The same cart and pole, with a push on the cart that is a weighted sum of what can be sensed: where the cart is, how fast it moves, how far the pole leans and how fast it turns. With the right weights the upright state becomes stable, within limits.',
    from: { kind: 'explorable', id: 'reuse' },
    differs: 'The site’s evolved network is replaced by a linear rule with four gains chosen for this entry (the next entry has the network). The run stops at the site’s limits, a lean past 12° or a cart more than 2.4 from the center; on the site the run goes on and only the score stops.',
    text: poleFeedback,
    tryIt: [
      { view: 'series', text: 'Run it from a lean of 0.1 rad. The cart first drives under the pole, as far as x = 0.26, then brings pole and cart back to the center together.' },
      { view: 'equilibria', text: 'Upright with the cart at the center is a stable resting state: all four eigenvalues have negative real parts (−2.19 ± 2.41i and −1.47 ± 0.74i). Any other row of the table is the pole hanging straight down with the cart far along the track, which is not stable.' },
      { view: 'basins', text: 'In the plane of angle and omega (cart at rest at the center), the starts that are saved form a slanted band. A pole leaning 0.2 rad but already swinging back at −1 is saved; one leaning only 0.15 and swinging outward at 1 is lost within two steps.' },
      { view: 'bifurcation', text: 'Lower k3, the gain on the lean. At k3 = 19.46 upright loses its stability in a Hopf bifurcation: a pair of eigenvalues crosses the imaginary axis, so the pole does not tip straight over but wobbles, with a period near 2.6, more widely each time until it passes 12°. Run in Euler steps of 0.05, as the site runs it, the wobble already grows from k3 = 20.9: at k3 = 20 the pole falls at t = 6.2 with “method euler” and stays up with “method rk4”. (The diagram also follows the pole hanging straight down, at angle ±π, which has a Hopf point of its own at 13.2.)' },
    ],
    open: { view: 'basins', x: 'angle', y: 'omega', xr: [-0.21, 0.21], yr: [-2, 2], series: ['angle', 'x', 'F'], param: 'k3', range: [0, 60], of: 'angle' },
  },
  {
    id: 'cart-pole-evolved', group: 'control', title: 'A learned controller, opened up: the evolved network on the cart and pole',
    about: 'One of the networks this site evolved to do three jobs, written out as the equations it is, on the job of balancing the pole. It keeps the pole up, but not by bringing it to rest: it slams the cart one way and the other, at full force nearly all the time.',
    from: { kind: 'explorable', id: 'reuse' },
    differs: 'Only the part of the network this job uses is written out: its four inputs from the cart and pole (the other six read 0 during this job) and the one output that pushes the cart. The run stops at the site’s limits, a lean past 12° or a cart more than 2.4 from the center; on the site the run goes on and only the score stops.',
    text: poleNetworkText(decodeReuse((presets as { genes: number[] }[])[POLE_PRESET].genes)),
    tryIt: [
      { view: 'series', text: 'Run it. For the ten time units the site scores, the pole never leans more than 0.051 rad, hardly beyond where it started. Plot F: the push is above 9 or below −9 at every step, and it changes sign more than a hundred times.' },
      { view: 'series', text: 'Plot x: the cart is not brought back to the center. It wanders, and has drifted half a unit by the end. Set “duration 300”: well before the end the cart runs off the track (x beyond 2.4), something the ten time units of each trial in evolution never tested.' },
      { view: 'series', text: 'Replace the line for F by “F = clip(2*x + 3*v + 30*angle + 7*omega, -10, 10)”, the linear rule of the entry before this one: pole and cart now come smoothly to rest at the center, with a push that never exceeds 1.5.' },
    ],
    open: { view: 'series', series: ['angle', 'F', 'x'], x: 'angle', y: 'omega', xr: [-0.21, 0.21], yr: [-2, 2] },
  },
  {
    id: 'pendulum-swing-up', group: 'control', title: 'Pumping energy: swinging a pendulum up with a weak motor',
    about: 'A pendulum whose motor is too weak to lift it. The way up is to pump: push with the swing, a little higher each time, until the pendulum has just enough energy to reach the top, and there switch to a rule that holds it.',
    from: { kind: 'explorable', id: 'reuse' },
    differs: 'The pendulum is the site’s, step for step (the same torque limit of 2 and speed limit of 8). The controller is not: on the site an evolved network does this job; here it is a rule written for this entry, pumping energy until the pendulum is near the top and holding it there.',
    text: pendulum,
    tryIt: [
      { view: 'series', text: 'Run it from hanging straight down. The pendulum swings back and forth, higher each time, changes direction four times, and stands upright (at angle 2π, one turn from where the angle is counted) from about t = 4.5. Plot E: it climbs from −30 to 0, the energy of standing still at the top.' },
      { view: 'series', text: 'Halve the motor twice (umax = 0.5): it still gets there, with eleven changes of direction, by about t = 11. At umax = 0.25 it still climbs to the top but can no longer be held there, and keeps turning.' },
      { view: 'basins', text: 'In the plane of angle and omega every start ends upright. The colors are the same resting state counted a full turn apart (angle 0, 2π or −2π): they show which way round the pendulum arrived.' },
      { view: 'equilibria', text: 'Upright is a stable fixed point (multipliers of size 0.84). Beside it, at ±0.41 rad, sit two saddles: the steepest lean the motor can hold against gravity, where 15 sin(angle) equals 3·umax. The table repeats these every full turn, and also lists the leans 2.73 rad from upright where full torque just balances gravity on the way up.' },
    ],
    open: { view: 'series', series: ['angle', 'u', 'E'], x: 'angle', y: 'omega', xr: [-3.1416, 3.1416], yr: [-8, 8] },
  },
  {
    id: 'mountain-car', group: 'control', title: 'Going away to get there: the mountain car',
    about: 'A car in a valley has to reach a goal high on one slope, with an engine too weak to drive straight up. Pushing the way the car is already moving pumps energy into the rocking until it gets there. Always pushing toward the goal does not.',
    source: 'Moore (1990); Sutton and Barto, Reinforcement Learning (2018): the mountain car benchmark, here with a continuous push',
    text: mountainCar,
    tryIt: [
      { view: 'series', text: 'Run it. Pushing with its own motion, the car climbs as far as x = −0.08, rolls back and pushes on up the other slope to the wall at −1.2, and from there has the run-up to reach the goal, at step 106.' },
      { view: 'series', text: 'Set pump = 0, so that the car always pushes toward the goal: it rocks between −0.5 and −0.08 for as long as you care to run it and never gets higher.' },
      { view: 'series', text: 'With pump = 0, raise power: at 0.0018 the car still falls short, at 0.002 the engine is strong enough to drive straight up, in 58 steps.' },
      { view: 'basins', text: 'With pump = 0, in the plane of x and v: the starts that reach the goal (their runs stop) surround an island of starts in the valley that never do. With pump = 1 the island is gone: every start reaches the goal.' },
    ],
    open: { view: 'series', series: ['x'], x: 'x', y: 'v', xr: [-1.2, 0.6], yr: [-0.07, 0.07] },
  },
  {
    id: 'bouncing-ball', group: 'control', title: 'A flow with jumps: a bouncing ball',
    about: 'A ball falls under gravity and, at the floor, its speed turns around and shrinks. The fall is a differential equation, the bounce is an event, and together they do something neither does alone: infinitely many bounces in a finite time.',
    source: 'A standard example of a system that flows and jumps (a hybrid system); see Goebel, Sanfelice and Teel (2009)',
    text: bouncingBall,
    tryIt: [
      { view: 'series', text: 'Run it. Each flight lasts e = 0.8 of the one before, and each rise reaches e² = 0.64 of the last height.' },
      { view: 'series', text: 'The flights add up to a finite time: the ball has stopped by t = 4.07, which is √(2/g)·(1 + e)/(1 − e) for a drop from height 1.' },
      { view: 'portrait', text: 'With y across and v up, each flight is an arch that leaves the line y = 0 with v positive and comes back to it at the same speed downward, and each bounce a jump straight back up to positive v. The arches shrink toward the origin. Set e = 1 and the ball retraces one arch forever, returning to height 1 every time.' },
    ],
    open: { view: 'series', series: ['y'], x: 'y', y: 'v', xr: [-0.1, 1.1], yr: [-5, 5] },
  },
  {
    id: 'thermostat-hysteresis', group: 'control', title: 'A switch that makes a rhythm: the thermostat',
    about: 'A room loses heat to the outdoors, and a heater switches on when the room is too cold and off when it is too warm. Because the two thresholds differ, the heater’s state remembers which one was crossed last, and the room never settles: it cycles between them.',
    source: 'A standard example of a hybrid system: the thermostat of Henzinger (1996)',
    text: thermostat,
    tryIt: [
      { view: 'series', text: 'Run it. Once warm, the room saws between 19 and 21 with a period of 0.67: tau·ln(11/9) with the heater on, approaching 30, and tau·ln(16/14) with it off, approaching 5. The heater is on 60% of the time.' },
      { view: 'portrait', text: 'With T across and on up, the cycle is a loop round a rectangle: between 19 and 21 the heater may be on or off, depending on which threshold the room crossed last. That is hysteresis.' },
      { view: 'series', text: 'Bring the thresholds together (low = 19.9, high = 20.1): the room holds closer to 20 and the heater switches ten times as often.' },
      { view: 'series', text: 'Set heater = 15: the heater can now only hold the room at 20, below the upper threshold, so it stays on for good and the rhythm is gone. Or set outside = 25: the heater switches off once and the room settles at 25.' },
    ],
    open: { view: 'series', series: ['T', 'on'], x: 'T', y: 'on', xr: [14, 22], yr: [-0.2, 1.2] },
  },
  {
    id: 'one-legged-walker', group: 'control', title: 'Walking as a map: a pattern generator and one leg',
    about: 'This site’s one-legged walker written as a map, one line for each thing its code does in a time step: three neurons take an Euler step, the first puts the foot down or lifts it, and the leg either pushes the body past the planted foot or swings forward for the next step.',
    from: { kind: 'lab', id: 'walker' },
    differs: 'Nothing: it follows the walker lab’s code step for step, with the three-neuron circuit of Chiel, Beer and Gallagher (1999). The run is 2201 steps, as the lab’s is.',
    text: walkerText(chielCpg),
    tryIt: [
      { view: 'series', text: 'Run it and plot cx, the body’s position, with foot. The body advances while the foot is down and waits while the leg swings forward: a step every 45.5 time units, 121.9 units covered by the end.' },
      { view: 'series', text: 'Set w[1, 3] = 0, cutting the connection from the foot neuron to the forward-swing neuron. The rhythm is gone: the foot comes down at t = 12.9 and never lifts, and the body stops for good at 27.6, more than 20 ahead of its foot.' },
      { view: 'series', text: 'Double the three values of tau: the circuit runs at half its pace, a step every 91 time units, and the body covers less than half the ground.' },
    ],
    open: { view: 'series', series: ['cx', 'angle', 'foot'], x: 'angle', y: 'omega', xr: [-0.6, 0.6], yr: [-0.2, 0.2] },
  },
];
