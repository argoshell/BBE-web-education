// Library entries that restate the systems of the three Ashby explorables (Design for a Brain, chapters 1 to 9) in
// the sandbox's language. The numbers are taken from the site's own modules (src/sim/analysis/ashby*.ts) where those
// export them, so an entry cannot drift from its page; tests/sandboxLibraryAshby.test.ts runs each entry against the
// site's flow, step for step.

import { BICYCLE, BICYCLE_FALL, PENDULUM } from '../../analysis/ashby';
import { BODY, FIRE, FIRE_ROOM, GOVERNOR, THERMOSTAT } from '../../analysis/ashby2';
import { RATE, SELF, TRAVEL, uniselectorValues } from '../../analysis/ashby3';
import { num } from '../circuit';
import type { LibraryEntry } from './types';

const two = (v: number) => Math.round(v * 100) / 100;

// ---------------------------------------------------------------- part 1: the pendulum and the bicycle

const pendulum = `# A pendulum: angle and angular velocity
# x: the angle from the vertical (radians); y: the angular velocity (radians per second)
x' = y
y' = -(g/L)*sin(x) - friction*y

g = ${num(PENDULUM.g)} in 100..2000      # gravity, cm/s^2
L = ${num(PENDULUM.length)} in 10..100         # length, cm
friction = 0 in 0..3      # per second; 0 is the pendulum of the page

x(0) = 0.05
y(0) = 0

method rk4
step 0.0025
duration 10
`;

/** The bicycle's equations; `wind` adds the page's gusts, which depend on the time. */
const bicycle = (wind: boolean) => `# ${wind ? 'A bicycle and rider in a gusty wind' : 'A bicycle kept upright by steering'}
# lean: the angle from upright (radians); rate: how fast it is changing; bar: the handlebar's angle
lean' = rate
rate' = (g/height)*sin(lean) - (speed^2/(wheelbase*height))*bar*cos(lean)${wind ? ' + wind' : ''}
bar' = muscles*(want - bar)/lag

# what the rider's nervous system asks of the hands, from what the organs of balance report
want = senses*(gain*lean + rateGain*rate)
${wind ? `
# a slow torque that tips the rider one way and then the other
wind = gust*(0.6*sin(1.3*t) + 0.4*sin(2.9*t + 1))
gust = 0.15 in 0..1
` : ''}
gain = ${num(BICYCLE.gain)} in -2..6         # steering per unit of lean
rateGain = ${num(BICYCLE.rateGain)} in -1..2   # steering per unit of the lean's rate
lag = ${num(BICYCLE.lag)} in 0.02..0.6   # seconds the hands take to follow
senses = ${num(BICYCLE.senses)} in 0..1        # 0: the rider does not feel the lean
muscles = ${num(BICYCLE.muscles)} in 0..1       # 0: the rider does not move the hands
speed = ${num(BICYCLE.speed)} in 0.5..10      # m/s
height = ${num(BICYCLE.height)} in 0.5..2      # of the center of gravity, m
wheelbase = ${num(BICYCLE.wheelbase)} in 0.5..2   # m
g = ${num(BICYCLE.g)}

# beyond 35 degrees the rider has fallen
fall = ${num(Math.round((BICYCLE_FALL * 180) / Math.PI))}*pi/180
stop when abs(lean) > fall
${wind ? '' : `
rate(0) = 0.5
`}
method rk4
step 0.0025
duration ${wind ? 60 : 10}
`;

// ---------------------------------------------------------------- part 2: stability and feedback

const ball = `# A ball on a corrugated surface
# x: the ball's distance along the surface. With enough friction to neglect its momentum, it moves downhill.
x' = -sin(pi*x)

height = 0.5*(1 - cos(pi*x))      # troughs at even x, ridges at odd x

x(0) = 0.9

method rk4
step 0.0125
duration 30
`;

const governor = `# Watt's governor as a ring of three
# Each variable is a departure from its usual value: the engine's speed,
# the distance between the weights, and the flow of steam.
speed' = c*k*steam - speed
weights' = a*k*speed - weights
steam' = -b*k*weights - steam      # as designed, wider weights close the throttle

strength = ${num(GOVERNOR.strength)} in 0.5..12    # how strongly a change is passed once round the ring
k = cbrt(strength)          # each of the three links passes on its share
# 1: a link assembled as designed; -1: one put in backward
a = ${num(GOVERNOR.links[0])} in -1..1     # speed to weights
b = ${num(GOVERNOR.links[1])} in -1..1     # weights to steam
c = ${num(GOVERNOR.links[2])} in -1..1     # steam to speed
loop = -strength*a*b*c      # a change comes back from one trip round the ring multiplied by this

speed(0) = 1

method rk4
step 0.01
duration 40
`;

const thermostat = `# A thermostat with a relay
# T: the water's temperature; H: how hot the heating element is;
# K: the temperature of the capsule that works the switch. Time is in minutes.
T' = (H - (T - room))/bathLag
H' = (if(on, power, 0) - H)/elementLag
K' = (T - K)/capsuleLag

cold = K < setting                           # 1 while the capsule is below the setting
on = if(reversed > 0.5, not cold, cold)      # the heater's switch

setting = ${num(THERMOSTAT.setting)} in 25..55
reversed = ${THERMOSTAT.reversed ? 1 : 0} in 0..1      # 1: a component put in backward, so it heats when the capsule is already too warm
room = ${num(THERMOSTAT.room)}
power = ${num(THERMOSTAT.power)}
elementLag = ${num(THERMOSTAT.elementLag)}
bathLag = ${num(THERMOSTAT.bathLag)}
capsuleLag = ${num(THERMOSTAT.capsuleLag)}

T(0) = ${num(THERMOSTAT.setting)}
H(0) = ${num(THERMOSTAT.setting - THERMOSTAT.room)}
K(0) = ${num(THERMOSTAT.setting)}

method rk4
step 0.005
duration 60
`;

const joined = `# Two stable systems, joined
# Left alone, x returns to zero and so does y.
x' = -x + yOnX*y
y' = -y + xOnY*x

yOnX = 2 in -3..3       # how strongly y acts on x
xOnY = 0.4 in -3..3     # how strongly x acts on y

x(0) = 1
y(0) = 0.5

method rk4
step 0.005
duration 20
`;

const body = `# Body temperature held by shivering and sweating
# T: the temperature of the body's core. One unit of time is roughly an hour.
T' = basal + effort - (T - air)

err = normal - T
# shivering adds heat when the core is below normal, sweating removes it when above; each has its limit
effort = if(regulated > 0.5, if(err >= 0, min(maxShiver, gain*err), -min(maxSweat, -gain*err)), 0)

air = ${num(BODY.air)} in -10..55
regulated = ${BODY.regulated ? 1 : 0} in 0..1      # 0: the two mechanisms out of action
normal = ${num(BODY.normal)}
basal = ${num(BODY.basal)}
gain = ${num(BODY.gain)}
maxShiver = ${num(BODY.maxShiver)}
maxSweat = ${num(BODY.maxSweat)}

T(0) = ${num(BODY.normal)}

method rk4
step 0.005
duration 12
`;

const cat = `# The cat by the fire
# x: the animal's distance from the fire (m); F: the fire's present size. Time is in seconds.
x' = if((x <= hearth and v < 0) or (x >= wall and v > 0), 0, clip(v, -1.5, 1.5))
F' = (fire - F)/lag

skin = room + F/x^2                    # the skin is warmed by the room and by the fire, less from further off
v = way*quickness*(skin - comfort)     # too warm: move away; too cool: move nearer

fire = ${num(FIRE.fire)} in 10..80       # the size the fire is kept at
way = 1 in -1..1          # 1: the cat; -1: a kitten that moves the wrong way; 0: one that takes no notice
room = ${num(FIRE.room)}
comfort = ${num(FIRE.comfort)}
quickness = ${num(FIRE.quickness)}
lag = 6                   # seconds the fire takes to burn up or die down
hearth = ${num(FIRE_ROOM[0])}              # the nearest the animal can get
wall = ${num(FIRE_ROOM[1])}                  # and the furthest

x(0) = 2
F(0) = ${num(FIRE.fire)}

method rk4
step 0.01
duration 60
`;

// ---------------------------------------------------------------- part 3: parts, wholes and the Homeostat

const partAndWhole = `# Part and whole: where each part rests, and where both do
# Part A's variable x moves toward the value of y; part B's variable y moves toward top*tanh(steep*x).
x' = y - x
y' = top*tanh(steep*x) - y

top = 2 in 0..4
steep = 2 in 0..4

x(0) = -0.4
y(0) = 2.3

method rk4
step 0.005
duration 40
`;

/** The page's first experiment on the Homeostat: unit 1's uniselector as wired for the page's seed. */
export const HOMEOSTAT_LOOP_SEED = 6;
const loopValues = uniselectorValues(HOMEOSTAT_LOOP_SEED, 0, 2).map((row) => row[1]);

const stops = `# a needle stops at the end of its trough
travel = ${num(TRAVEL)}
when x[i] > travel: x[i] = travel for i in 1..N
when x[i] < -travel: x[i] = -travel for i in 1..N`;

const homeostatLoop = `# The Homeostat: two units in a loop, at one setting
# x[i]: how far needle i stands from its central position
N = 2
x[i]' = rate*sum(j in 1..N, a[i, j]*x[j]) for i in 1..N

# a[i, j]: the effect of unit j on unit i
a[1, 1] = ${num(SELF)} in -1..0      # each unit's effect on itself, set by hand
a[2, 2] = ${num(SELF)} in -1..0
a[2, 1] = 1 in -1..1         # unit 1 on unit 2, through the commutator set by hand: 1 or -1
a[1, 2] = ${num(loopValues[0])} in -1..1     # unit 2 on unit 1: position 1 of unit 1's uniselector
# the next three positions of that uniselector hold ${loopValues.slice(1, 4).map((v) => num(two(v))).join(', ')}
rate = ${num(RATE)}

x(0) = [0, 0.5]

${stops}

method rk4
step 0.01
duration 30
`;

/** The page's four-unit machine: its seed, and the positions (counted from 0) its uniselectors start at and come to
 *  rest at when it is switched on and left alone. */
export const HOMEOSTAT_FOUR = { seed: 4, first: [0, 0, 0, 0], last: [2, 1, 2, 2] };
/** The effects between four units with their uniselectors at the given positions, to two decimals. */
export const homeostatSetting = (pos: number[]): number[][] =>
  pos.map((k, i) => uniselectorValues(HOMEOSTAT_FOUR.seed, i, 4)[k].map((v, j) => (i === j ? SELF : two(v))));
const table = (A: number[][]) => A.map((row) => `  [${row.map(num).join(', ')}]`).join(',\n');

const homeostatFour = `# The Homeostat: four units, before and after its search
# x[i]: how far needle i stands from its central position
N = 4
x[i]' = rate*sum(j in 1..N, a[i, j]*x[j]) for i in 1..N

# a[i, j]: the effect of unit j on unit i, at one of two settings of the four uniselectors
a[i, j] = if(found > 0.5, last[i, j], first[i, j]) for i in 1..N, j in 1..N
found = 1 in 0..1      # 0: the setting the machine is switched on with; 1: the one its search ended at

first = [
${table(homeostatSetting(HOMEOSTAT_FOUR.first))}
] in -1..1
last = [
${table(homeostatSetting(HOMEOSTAT_FOUR.last))}
] in -1..1
rate = ${num(RATE)}

x(0) = [0.3, -0.2, 0.1, 0.25]

${stops}

method rk4
step 0.01
duration 30
`;

export const ashbyEntries: LibraryEntry[] = [
  {
    id: 'ashby-pendulum', group: 'explorables', from: { kind: 'explorable', id: 'ashby1' },
    title: 'A pendulum’s field: angle and angular velocity',
    about: 'Ashby’s 40 cm pendulum. Its state is two numbers, the angle and the angular velocity, and from each state exactly one line of behavior leaves. Without friction every line is a closed loop; with friction they all wind in to the pendulum hanging still.',
    text: pendulum,
    differs: 'The page’s pendulum has no friction. Friction is a slider here, set to 0.',
    tryIt: [
      { view: 'series', text: 'Run it: a swing of 0.05 rad repeats every 1.269 s. Start it at x(0) = 2.5 and a swing takes 2.08 s: wide swings are slower.' },
      { view: 'equilibria', text: 'Hanging still (x = 0) has eigenvalues ±4.95i, so it neither attracts nor repels (the table calls it nonhyperbolic), and 2π/4.95 is the 1.269 s of small swings. Balanced upside down (x = π) is a saddle. Set friction to 0.7 and hanging still becomes a stable spiral, −0.35 ± 4.94i.' },
      { view: 'rhythm', text: 'With no friction the loop through the start is found, with period 1.269 s, and marked neutral: it is one of a family of loops, not a cycle that draws its neighbors in. With friction 0.7 no rhythm is found.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-4, 4], yr: [-12, 12] },
  },
  {
    id: 'ashby-bicycle', group: 'explorables', from: { kind: 'explorable', id: 'ashby1' },
    title: 'Balancing a bicycle by steering into the lean',
    about: 'A bicycle on a moving band and a rider who turns the handlebar toward the side the bicycle is falling to. Whether it stays up depends on the numbers of the loop: how hard the rider steers, how much the rider attends to the rate of leaning, and how quickly the hands follow.',
    text: bicycle(false),
    differs: 'The page’s bicycle rides in a gusty wind and is pushed by the reader. This one starts from a single push and has no wind (the wind is in the next entry).',
    tryIt: [
      { view: 'series', text: 'Run it: after a push the lean, its rate and the handlebar all return to zero. Set senses or muscles to 0, cutting one of the two actions between rider and bicycle, and the run ends within 0.7 s at the 35° lean that counts as a fall.' },
      { view: 'bifurcation', text: 'Sweep gain from 0 to 6. Upright is stable only between 0.613 (g × wheelbase / speed²), where a real eigenvalue crosses zero in a pitchfork, and 4 (rateGain / lag), a Hopf point with period 0.85 s. Steering too weakly lets the bicycle topple; steering too hard for the hands’ lag makes it weave.' },
      { view: 'series', text: 'Set gain to 4.5: the weave grows from swing to swing until the run ends in a fall, 9 s after the push.' },
      { view: 'bifurcation', text: 'Sweep lag from 0.02 to 0.6: one Hopf point, at 0.3 (rateGain / gain). Hands slower than that cannot hold the bicycle up.' },
    ],
    open: { view: 'series', series: ['lean', 'bar'] },
  },
  {
    id: 'ashby-bicycle-wind', group: 'explorables', from: { kind: 'explorable', id: 'ashby1' },
    title: 'A bicycle held upright against gusts',
    about: 'The same bicycle and rider with a slow, uneven torque from the wind. With the loop between rider and bicycle closed the lean stays tiny; with either action cut the wind alone brings the bicycle down.',
    text: bicycle(true),
    differs: 'On the page the reader can also push the rider; here only the wind disturbs the bicycle.',
    tryIt: [
      { view: 'series', text: 'Run it: over a minute of gusts the lean never reaches 0.4°.' },
      { view: 'series', text: 'Set senses to 0 (or muscles to 0): the run ends in a fall after 1.6 s.' },
      { view: 'series', text: 'Cross the hands, gain −2 and rateGain −0.6, so that the rider steers away from the fall: the bicycle is down in 0.9 s, sooner than with no steering at all.' },
    ],
    open: { view: 'series', series: ['lean', 'bar'] },
  },
  {
    id: 'ashby-ball', group: 'explorables', from: { kind: 'explorable', id: 'ashby2' },
    title: 'Troughs and ridges: a ball on a corrugated surface',
    about: 'One variable, the ball’s distance along a wavy surface, moving downhill. Troughs and ridges are both states of equilibrium; which trough the ball ends in depends on which side of a ridge it starts.',
    text: ball,
    tryIt: [
      { view: 'series', text: 'Run it: from 0.9 the ball rolls to the trough at 0. Change x(0) to 1.1 and it rolls to the trough at 2. Started exactly on the ridge, x(0) = 1, it stays there.' },
      { view: 'equilibria', text: 'Every whole number is a state of equilibrium: the even ones (troughs) are stable with eigenvalue −π, the odd ones (ridges) unstable with eigenvalue +π.' },
    ],
    open: { view: 'series', series: ['x'] },
  },
  {
    id: 'ashby-governor', group: 'explorables', from: { kind: 'explorable', id: 'ashby2' },
    title: 'Feedback round a ring: Watt’s governor',
    about: 'Engine speed, the governor’s weights and the flow of steam, each following the one before it round a ring. A change passed once round comes back multiplied by “loop”; the ring returns to rest only while that number lies between −8 and 1.',
    text: governor,
    differs: 'On the page a variable can also be held fixed by the experimenter; that is left out.',
    tryIt: [
      { view: 'series', text: 'Run it: the speed is pushed up by 1; the weights move apart, the steam is cut, and all three return, the speed dipping below its usual value on the way.' },
      { view: 'bifurcation', text: 'Sweep strength from 0.5 to 12: one Hopf point, at 8, with period 3.63. Beyond it the correction is too strong and the governor hunts with growing swings.' },
      { view: 'bifurcation', text: 'Set b to −1 (a link put in backward) and sweep strength again: stability now ends at 1, and not in a Hopf point. One real eigenvalue crosses zero, so past it the speed runs away without swinging.' },
      { view: 'equilibria', text: 'As set, the eigenvalues are −2.44 and −0.28 ± 1.25i: a stable return with a swing in it.' },
    ],
    open: { view: 'bifurcation', param: 'strength', range: [0.5, 12], of: 'speed' },
  },
  {
    id: 'ashby-thermostat', group: 'explorables', from: { kind: 'explorable', id: 'ashby2' },
    title: 'Holding a temperature with an on-off switch',
    about: 'A water bath, a heating element and the capsule that switches the heater on when it is below the setting. The right-hand side jumps when the switch moves, and because element and capsule each lag, the bath ends in a small steady swing about the setting and not at a point.',
    text: thermostat,
    tryIt: [
      { view: 'series', text: 'Run it: the water never settles. It swings between 36.54 and 37.60 about every 1.69 minutes as the heater switches on and off (plot “on”).' },
      { view: 'series', text: 'Move setting to 45: the water climbs and then swings between 44.36 and 45.41. The swing follows the setting.' },
      { view: 'equilibria', text: 'None is found: with the heater on the bath heads for 60, with it off for 20, and the setting lies between. Set reversed to 1 and those two become stable states of equilibrium: with T(0) and K(0) at 36.9, just below the setting, the bath goes cold; at 37.1 it goes to full heat.' },
    ],
    open: { view: 'series', series: ['T', 'K'] },
  },
  {
    id: 'ashby-joined', group: 'explorables', from: { kind: 'explorable', id: 'ashby2' },
    title: 'Two stable parts, joined',
    about: 'Two systems of one variable each, both stable when left alone, joined so that each acts on the other. The whole is stable only while the product of the two strengths is below 1: the stability of the parts does not settle the stability of the whole.',
    text: joined,
    tryIt: [
      { view: 'equilibria', text: 'As set the product is 0.8 and the whole is stable, with eigenvalues −1.89 and −0.11: one direction returns very slowly.' },
      { view: 'bifurcation', text: 'Sweep xOnY from −3 to 3: stability ends at 0.5, where the product reaches 1 and a real eigenvalue crosses zero. Each part alone is as stable as before.' },
      { view: 'series', text: 'Set xOnY to 0.6: x and y grow together without limit.' },
      { view: 'portrait', text: 'Set yOnX to 3 and xOnY to −3. The product is −9 and the whole is stable however strong the joins: the lines of behavior spiral in (eigenvalues −1 ± 3i).' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-2.6, 2.6], yr: [-2.6, 2.6] },
  },
  {
    id: 'ashby-body-temperature', group: 'explorables', from: { kind: 'explorable', id: 'ashby2' },
    title: 'Shivering and sweating: a body that holds its temperature',
    about: 'The body’s core makes heat at a basal rate and loses it to the air. Shivering adds heat when the core is below normal and sweating removes it when above, each up to a limit, so the core stays in a narrow range while the air ranges widely.',
    text: body,
    tryIt: [
      { view: 'series', text: 'Run it: in air at 28 the core stays at 37. Set air to 5 and it settles at 35.90, held there by shivering (plot “effort”, which settles at 21.9). Set air to 45 and it settles at 37.81.' },
      { view: 'bifurcation', text: 'Sweep air from −10 to 55: one stable branch with two corners. While the air goes from 1.75 to 49 the core only goes from 35.75 to 38. Outside that range one mechanism is at its limit and the core follows the air degree for degree.' },
      { view: 'bifurcation', text: 'Set regulated to 0 and sweep again: the core is 9 above the air everywhere.' },
      { view: 'equilibria', text: 'As set the eigenvalue is −21; with regulated at 0 it is −1. The mechanisms bring the core back 21 times as fast.' },
    ],
    open: { view: 'bifurcation', param: 'air', range: [-10, 55], of: 'T' },
  },
  {
    id: 'ashby-cat-and-fire', group: 'explorables', from: { kind: 'explorable', id: 'ashby2' },
    title: 'The cat by the fire: behavior that holds a variable',
    about: 'An animal moves away from the fire when its skin is too warm and nearer when too cool, between the hearth and the far wall. The cat comes to rest at the distance where its skin is at the temperature it seeks, √(fire / (comfort − room)), whatever the fire’s size.',
    text: cat,
    differs: 'The coal that falls out of the fire on the page is left out.',
    tryIt: [
      { view: 'series', text: 'Run it: the cat walks in from 2 m and stops at 1.291 m, where “skin” is 33.' },
      { view: 'series', text: 'Set fire to 80: the fire burns up over some seconds and the cat backs away to 2.108 m, where its skin is at 33 again.' },
      { view: 'bifurcation', text: 'Sweep fire from 10 to 80 and plot x: the resting distance rises from 0.745 to 2.108 m as the square root of the fire’s size. (Any marks at negative distances are not places in the room: behind the hearth the model holds the animal still.)' },
      { view: 'series', text: 'Set way to −1, the kitten that moves toward what it should leave: from 2 m it backs away to the far wall and stays there with its skin at 16. Started at x(0) = 1 it ends on the hearth.' },
    ],
    open: { view: 'series', series: ['x', 'skin'] },
  },
  {
    id: 'ashby-part-and-whole', group: 'explorables', from: { kind: 'explorable', id: 'ashby3' },
    title: 'A whole rests only where every part rests',
    about: 'Two parts of one variable each, joined both ways. Each part, given the other’s state, has a state at which it rests; the whole is at equilibrium only where both rest at once. Here that happens at three states, and the middle one is unstable.',
    text: partAndWhole,
    differs: 'On the page the two 2s are fixed; here they are the sliders “top” and “steep”.',
    tryIt: [
      { view: 'portrait', text: 'Each nullcline is where one part rests. They cross three times, at (0, 0) and at ±(1.9987, 1.9987), and only there does the whole rest.' },
      { view: 'equilibria', text: 'The two outer states are stable nodes. The middle one is a saddle with eigenvalues 1 and −3.' },
      { view: 'basins', text: 'The plane divides evenly between the two outer states, along the curve that runs into the saddle. The start as set, (−0.4, 2.3), ends at the state where x and y are positive, although x begins negative.' },
      { view: 'bifurcation', text: 'Sweep steep from 0 to 4: below 0.5 the whole has a single state of equilibrium, stable; at 0.5 (top × steep = 1) it splits in a pitchfork.' },
    ],
    open: { view: 'portrait', x: 'x', y: 'y', xr: [-3, 3], yr: [-3, 3] },
  },
  {
    id: 'ashby-homeostat-field', group: 'explorables', from: { kind: 'explorable', id: 'ashby3' },
    source: 'W. Ross Ashby, Design for a Brain, 2nd edition (1960)',
    title: 'The Homeostat’s field at one setting: two units',
    about: 'Two units of Ashby’s Homeostat joined in a loop. With its switches held at one setting the machine is a linear system, and the needles either return to the center or run to the ends of their troughs. Its uniselectors do nothing but replace one such field by another.',
    text: homeostatLoop,
    differs: 'Left out: the uniselectors’ stepping (on the machine a needle that stays beyond 45° moves its unit’s uniselector on, which changes a[1, 2]) and the small vibration of the needles. This site moves the needles by a midpoint rule; the sandbox’s Runge–Kutta step gives the same run to within 0.00003.',
    tryIt: [
      { view: 'series', text: 'Run it: needle 2 is pushed up by 0.5; needle 1 swings down, and both return to the center.' },
      { view: 'equilibria', text: 'The center is a stable spiral, with eigenvalues −0.8 ± 1.55i.' },
      { view: 'series', text: `Reverse the commutator, a[2, 1] = −1: the center is now a saddle and both needles run to the ends of their troughs. Then do what the uniselector did, stepping a[1, 2] on to ${loopValues.slice(1, 4).map((v) => num(two(v)).replace('-', '−')).join(', then ')}: the first two are still unstable, and the third is stable again, with needle 1 now swinging up when needle 2 is pushed up.` },
      { view: 'bifurcation', text: 'With a[2, 1] back at 1, sweep a[1, 2] from −1 to 1: stable below 0.16 (the self-effects multiplied, divided by a[2, 1]), where a real eigenvalue crosses zero.' },
    ],
    open: { view: 'series', series: ['x[1]', 'x[2]'] },
  },
  {
    id: 'ashby-homeostat-four', group: 'explorables', from: { kind: 'explorable', id: 'ashby3' },
    source: 'W. Ross Ashby, Design for a Brain, 2nd edition (1960)',
    title: 'The Homeostat’s field before and after its search',
    about: 'All four units of the Homeostat at two settings of its uniselectors: the one the page’s machine is switched on with, and the one its search ends at two tests later. The first field is unstable and the last is stable. That is all the search found.',
    text: homeostatFour,
    differs: 'Left out: the stepping itself and the vibration of the needles; the uniselectors’ values are rounded to two decimals. This site moves the needles by a midpoint rule; the sandbox’s Runge–Kutta step gives the same run to within 0.0001.',
    tryIt: [
      { view: 'series', text: 'Run it: with the last setting (found = 1) the four needles swing and return to the center.' },
      { view: 'series', text: 'Set found to 0, the setting the machine starts with: within 5 s three of the four needles are at the ends of their troughs, and they stay there.' },
      { view: 'equilibria', text: 'With found at 1 the eigenvalues are −1.10 ± 0.52i and −0.50 ± 2.33i: all in the stable half. With found at 0 one of the four is +1.92, and that is enough to send the needles away.' },
    ],
    open: { view: 'series' },
  },
];
