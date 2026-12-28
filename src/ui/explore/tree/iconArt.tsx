// The drawings of ExplorableIcon (icons.tsx), by explorable id: a small sketch of each system, in plain SVG animated by
// tree.css. Each one's still frame (reduced motion) must make sense too. Colours: the agent is the accent, what it
// senses (light, scent, objects, reward) is amber, structure is grey.

import type { JSX } from 'react';

const star = (cx: number, cy: number, r: number) => {
  const pts: string[] = [];
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? r * 0.45 : r;
    pts.push(`${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
};

// Archimedean spiral that a dot rotating twice while moving from radius 18 to 2 follows (ashby2)
const spiral = (() => {
  const pts: string[] = [];
  for (let k = 0; k <= 96; k++) {
    const t = k / 96, th = t * 4 * Math.PI, r = 18 - 16 * t;
    pts.push(`${(24 + r * Math.cos(th)).toFixed(2)},${(24 + r * Math.sin(th)).toFixed(2)}`);
  }
  return pts.join(' ');
})();

// The four states a glider passes through in an empty lattice (W0R, RpiL, Wpi/2L, R-pi/2R), each in its 3 x 3 square
const GLIDER_PHASES: [number, number][][] = [
  [[0, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
  [[0, 0], [0, 2], [1, 1], [1, 2], [2, 1]],
  [[0, 2], [1, 0], [1, 2], [2, 1], [2, 2]],
  [[0, 0], [1, 1], [1, 2], [2, 0], [2, 1]],
];

// The border cells of a 5 x 5 grid in order round it: a ring of 16 bonded links (factory)
const FACTORY_RING: [number, number][] = [
  ...[0, 1, 2, 3].map((c): [number, number] => [0, c]), ...[0, 1, 2, 3].map((r): [number, number] => [r, 4]),
  ...[4, 3, 2, 1].map((c): [number, number] => [4, c]), ...[4, 3, 2, 1].map((r): [number, number] => [r, 0]),
];
const fx = (c: number) => 12 + 6 * c;

const rays = (x: number, y: number, tips: [number, number][]) => tips.map(([tx, ty]) => `M${x} ${y}L${tx} ${ty}`).join('');

export const ICONS: Record<string, () => JSX.Element> = {
  ctrnn: () => (
    // Two neurons, each exciting or inhibiting the other, taking turns: a rhythm with no clock
    <>
      <path className="st" d="M15 16.5C19 9 29 9 33 16.5M30.2 15.6L33 16.5L33.9 13.5" />
      <path className="st" d="M33 31.5C29 39 19 39 15 31.5M17.8 32.4L15 31.5L14.1 34.5" />
      {([[13, 0], [35, 1]] as const).map(([cx, k]) => (
        <g key={k}>
          <circle className="bg" cx={cx} cy="24" r="7.5" />
          <circle className={`ag xt-beat${k ? ' xt-beat-late' : ''}`} cx={cx} cy="24" r="7.5" />
          <circle className="st" cx={cx} cy="24" r="7.5" />
        </g>
      ))}
    </>
  ),
  'ctrnn-maps': () => (
    <>
      <path className="ag" fillOpacity={0.22} d="M7 7H41V20C30 18 22 26 7 24Z" />
      <path className="wo" fillOpacity={0.3} d="M7 41V30C18 32 26 26 41 30V41Z" />
      <path className="mu" d="M7 24C22 26 30 18 41 20M7 30C18 32 26 26 41 30" />
      <rect className="st" x="7" y="7" width="34" height="34" rx="2" />
      <circle className="ag xt-maps-dot" cx="14" cy="14" r="2.6" />
    </>
  ),
  rlctrnn: () => (
    <>
      <path className="mu" d="M5 26H43" />
      <path className="agS xt-rl-wave" d="M5 26C9 14 13 14 17 26S25 38 29 26S37 14 41 26" />
      <polygon className="wo xt-rl-star" points={star(40, 8, 4.5)} />
    </>
  ),
  walker: () => (
    <>
      <path className="mu" d="M4 42H44" />
      <rect className="st" x="14" y="9" width="20" height="7" rx="2" />
      <g className="xt-walk-leg">
        <path className="st thick" d="M24 16V38" />
        <circle className="ag xt-walk-foot" cx="24" cy="39.5" r="2.6" />
      </g>
    </>
  ),
  neuromod: () => (
    <>
      <path className="mu" d="M4 42H32" />
      <rect className="st" x="8" y="9" width="18" height="7" rx="2" />
      <g className="xt-mod-leg">
        <path className="st thick" d="M17 16V38" />
        <circle className="ag" cx="17" cy="39.5" r="2.4" />
      </g>
      <rect className="wo xt-mod-level" x="37" y="8" width="6" height="34" rx="1.5" />
      <rect className="st" x="37" y="8" width="6" height="34" rx="1.5" />
    </>
  ),
  chemotaxis: () => (
    <>
      <circle className="wo" fillOpacity={0.14} cx="34" cy="14" r="13" />
      <circle className="wo" fillOpacity={0.28} cx="34" cy="14" r="8" />
      <circle className="wo" cx="34" cy="14" r="3.5" />
      <path className="mu dashed" d="M7 42C14 36 10 32 17 29S20 22 26 21S28 15 32 15" />
      <circle className="ag xt-scent-worm" cx="7" cy="42" r="2.6" />
    </>
  ),
  visual: () => (
    <>
      <circle className="wo xt-catch-obj" cx="30" cy="6" r="3.5" />
      <g className="xt-catch-agent">
        <path className="mu" d={rays(18, 40, [[6, 9], [12, 7], [18, 6], [24, 7], [30, 9]])} />
        <rect className="ag" x="12" y="39" width="12" height="4" rx="2" />
      </g>
    </>
  ),
  guided: () => (
    <>
      <rect className="ink" x="4" y="18" width="15" height="5" rx="1" />
      <rect className="ink" x="29" y="18" width="15" height="5" rx="1" />
      <rect className="ag xt-gap-agent" x="19.5" y="38" width="9" height="4" rx="2" />
    </>
  ),
  relcat: () => (
    <>
      <circle className="wo xt-rel-a" cx="16" cy="7" r="5.5" />
      <circle className="wo xt-rel-b" cx="32" cy="6" r="3" />
      <rect className="ag xt-rel-agent" x="10" y="40" width="12" height="4" rx="2" />
    </>
  ),
  limits: () => (
    // A staircase rising toward a question mark: research in progress
    <>
      <path className="st" d="M6 42H14V34H22V26H30V18" />
      <path className="mu dashed" d="M30 18H36V12" />
      <path className="agS xt-li-q" d="M36 4.5C39 4.5 41 6.2 41 8.6C41 11.4 37.6 11.6 37.6 14.4" />
      <circle className="ag xt-li-q" cx="37.6" cy="18.2" r="1.5" />
    </>
  ),
  body: () => (
    // A limb at a joint between two muscles, nudged and springing back to where the pulls balance
    <>
      <path className="mu dashed" d="M14 30L6 40M14 30L34 10" />
      <g className="xt-bo-limb">
        <path className="st thick" d="M14 30L36 22" />
      </g>
      <circle className="ag" cx="14" cy="30" r="3.4" />
    </>
  ),
  braking: () => (
    // A car closing on an obstacle and slowing: the image of the obstacle grows less and less fast
    <>
      <path className="mu" d="M4 36H44" />
      <rect className="wo" x="38" y="20" width="5" height="16" />
      <rect className="ag xt-br-car" x="6" y="29" width="11" height="6" rx="2" />
    </>
  ),
  laws: () => (
    // The phase landscape: a valley at in-phase and a shallower one at anti-phase, with a ball that rolls between them
    <>
      <path className="mu" d="M5 41H43" />
      <path className="st" d="M5 22C9 22 10 36 16 36S22 18 26 18S30 28 34 28S39 18 43 18" />
      <circle className="ag xt-la-ball" cx="34" cy="25" r="3.2" />
    </>
  ),
  rhythm: () => (
    // A neuron's activity rising and falling between the two edges of the range it tries to stay in, going round for ever
    <>
      <path className="st" strokeDasharray="3 3" d="M5 15H43M5 33H43" />
      <path className="agS" d="M5 38C10 38 9 10 15 10S20 38 25 38S30 10 35 10S39 30 43 36" />
      <circle className="ag xt-rh-dot" cx="25" cy="38" r="3.2" />
    </>
  ),
  evolution: () => (
    // A landscape with a ridge: a scattered population, and one that has climbed to the top
    <>
      <path className="st" d="M4 38H14C20 38 21 33 24 24S29 9 32 9S37 22 38 38H44" />
      <circle className="wo" cx="7" cy="33.5" r="2.4" />
      <circle className="wo" cx="13" cy="33" r="2.4" />
      <circle className="ag xt-ev-dot" cx="32" cy="4.8" r="2.8" />
    </>
  ),
  anotb: () => (
    // A field over reaching direction: the toy is at B, but the peak that decides the reach rises at A, where the
    // infant reached before
    <>
      <path className="mu" d="M4 40H44" />
      <path className="st" d="M4 39C20 39 24 39 27 37S30 33 33 33S36 37 39 38.5S42 39 44 39" />
      <path className="agS xt-ab-peak" d="M6 39.5C10 39.5 11 39 12.5 34S14 16 15.5 16S17.5 29 18.5 34S21 39.5 24 39.5" />
      <circle className="wo" cx="33" cy="11" r="3.4" />
      <path className="mu" d="M33 17V27" />
    </>
  ),
  computer: () => (
    // Euclid's algorithm as a flow: a state hops down a staircase of steps to a fixed point on the axis
    <>
      <path className="mu" d="M8 40H42M8 40V8" />
      <path className="st dashed" d="M30 12L19 27L12 33L9.5 39" />
      <circle className="ink" cx="30" cy="12" r="2.6" />
      <circle className="ink" cx="19" cy="27" r="2.2" />
      <circle className="ink" cx="12" cy="33" r="2" />
      <circle className="wo" cx="9.5" cy="39.5" r="3" />
      <circle className="ag xt-co-dot" cx="30" cy="12" r="3" />
    </>
  ),
  pid: () => (
    // The two-source redundancy lattice: shared at the bottom, each source's own in the middle, synergy at the top; the
    // parts light up in turn
    <>
      <path className="mu" d="M24 37L13 24.5L24 12M24 37L35 24.5L24 12" />
      <circle className="bg" cx="24" cy="38" r="4.6" />
      <circle className="wo xt-pi-n xt-pi-n1" cx="24" cy="38" r="4.2" />
      <circle className="ag xt-pi-n xt-pi-n2" cx="12" cy="24.5" r="4.2" />
      <circle className="ink xt-pi-n xt-pi-n2" cx="36" cy="24.5" r="4.2" />
      <circle className="bg" cx="24" cy="11" r="4.6" />
      <circle className="st xt-pi-n xt-pi-n3" cx="24" cy="11" r="4.2" />
      <circle className="ink xt-pi-n xt-pi-n3" cx="24" cy="11" r="2" />
    </>
  ),
  infodyn: () => (
    // Two lenses on one agent: through one, bars of information rising and falling; through the other, the state
    // moving along a trajectory
    <>
      <circle className="st" cx="13.5" cy="25" r="9.5" />
      <circle className="st" cx="34.5" cy="25" r="9.5" />
      <path className="st" d="M23 23.5Q24 21.5 25 23.5" />
      <rect className="wo xt-id-bar" x="8" y="22" width="3" height="9" />
      <rect className="wo xt-id-bar xt-id-bar2" x="12" y="22" width="3" height="9" />
      <rect className="wo xt-id-bar xt-id-bar3" x="16" y="22" width="3" height="9" />
      <path className="mu" d="M28 30C29 21 35 18 41 23" />
      <circle className="ag xt-id-dot" cx="28" cy="30" r="2.4" />
    </>
  ),
  minimal: () => (
    <>
      <g className="xt-min-agent">
        <path className="mu" d={rays(24, 40, [[16, 8], [24, 6], [32, 8]])} />
        <rect className="ag" x="18" y="39" width="12" height="4" rx="2" />
      </g>
      <circle className="wo xt-min-obj" cx="24" cy="13" r="3.5" />
    </>
  ),
  reactive: () => (
    // An agent keeps sliding after the object it was chasing has passed out of view, then catches it at the wall
    <>
      <path className="mu" d="M4 42H44M44 6V42" />
      <circle className="wo dashed" cx="38" cy="14" r="3.5" />
      <g className="xt-re-agent">
        <path className="mu dashed" d="M14 38L8 22M14 38L20 22" />
        <rect className="ag" x="8" y="37" width="12" height="4" rx="2" />
      </g>
    </>
  ),
  pointing: () => (
    // A fixed agent sweeps its arm to the centre of a circle between its rays
    <>
      <path className="mu" d="M24 38L14 8M24 38L19 7M24 38L24 6M24 38L29 7M24 38L34 8" />
      <circle className="wo" cx="31" cy="15" r="6" />
      <g className="xt-po-arm">
        <path className="st thick" d="M24 38L24 15" />
      </g>
      <circle className="ag" cx="24" cy="38" r="4" />
    </>
  ),
  selfnonself: () => (
    <>
      <path className="mu" d="M24 40L14 9M24 40L19 8M24 40L24 7M24 40L29 8M24 40L34 9" />
      <circle className="wo xt-sn-obj" cx="31" cy="9" r="4.5" />
      <g className="xt-sn-arm">
        <path className="st dashed" d="M24 40L24 27" />
        <circle className="ink" cx="24" cy="25.5" r="2.8" />
      </g>
      <circle className="ag" cx="24" cy="40" r="4" />
    </>
  ),
  sequence: () => (
    <>
      <path className="mu" d="M6 38H12V32H15V38H24V32H27V38H36V32H39V38H43" />
      <path className="st thick" d="M6 12H15V24H27V12H39V24H43" />
      <path className="ink dashed xt-sq-head" d="M8 7V41" />
    </>
  ),
  onecircuit: () => (
    // An agent with wheels and a leg steps along under a falling circle
    <>
      <path className="mu" d="M4 43H44" />
      <circle className="wo xt-oc-obj" cx="30" cy="9" r="5" />
      <g className="xt-oc-agent">
        <path className="st thick" d="M16 35L11 43" />
        <circle className="ink" cx="11" cy="43" r="1.6" />
        <circle className="ag" cx="16" cy="35" r="5.5" />
        <circle className="mu" cx="13" cy="41.6" r="1.4" />
        <circle className="mu" cx="19" cy="41.6" r="1.4" />
      </g>
    </>
  ),
  learning: () => (
    <>
      <path className="mu thick" d="M8 30H40" />
      <circle className="wo" cx="7" cy="30" r="3.5" />
      <circle className="ink" fillOpacity={0.35} cx="41" cy="30" r="3.5" />
      <circle className="ag xt-learn-agent" cx="24" cy="30" r="3" />
      <polygon className="wo xt-learn-star" points={star(9, 17, 4.5)} />
    </>
  ),
  pce: () => (
    <>
      <circle className="mu" cx="24" cy="24" r="15" />
      <g className="xt-pce-a">
        <circle className="ag" cx="24" cy="9" r="3" />
        <circle className="ag" fillOpacity={0.3} cx="39" cy="24" r="2.4" />
      </g>
      <g className="xt-pce-b">
        <circle className="ink" cx="24" cy="39" r="3" />
        <circle className="ink" fillOpacity={0.3} cx="9" cy="24" r="2.4" />
      </g>
    </>
  ),
  reuse: () => (
    // Three inputs, one shared unit that pulses for each in turn, three outputs
    <>
      <path className="mu" d="M9 11L24 24M9 24L24 24M9 37L24 24M24 24L39 11M24 24L39 24M24 24L39 37" />
      <circle className="st" cx="9" cy="11" r="3" /><circle className="st" cx="9" cy="24" r="3" /><circle className="st" cx="9" cy="37" r="3" />
      <circle className="st" cx="39" cy="11" r="3" /><circle className="st" cx="39" cy="24" r="3" /><circle className="st" cx="39" cy="37" r="3" />
      <circle className="ag xt-reuse" cx="24" cy="24" r="5.5" />
    </>
  ),
  timescale: () => (
    <>
      <circle className="mu" cx="24" cy="24" r="15" />
      <g className="xt-ts-a"><circle className="ag" cx="24" cy="9" r="3.2" /></g>
      <g className="xt-ts-b"><circle className="ink" cx="31" cy="11" r="3.2" /></g>
    </>
  ),
  referential: () => (
    // A sender rocks near its home at the bottom of a ring; the receiver goes round to the target (diamond) at the top
    <>
      <circle className="mu" cx="24" cy="24" r="15" />
      <polygon className="wo" points="24,3 27,6 24,9 21,6" />
      <g className="xt-ref-s"><circle className="ink" cx="24" cy="39" r="3" /></g>
      <g className="xt-ref-r"><circle className="ag" cx="24" cy="9" r="3" /></g>
    </>
  ),
  factory: () => (
    // A catalyst inside a membrane of bonded links: one link decays and a free link made inside takes its place
    <>
      {FACTORY_RING.map(([r, c], k) => {
        const [r2, c2] = FACTORY_RING[(k + 1) % 16];
        const gap = k === 2 || k === 3;
        return <path key={k} className={`st${gap ? ' xt-fa-gap' : ''}`} d={`M${fx(c)} ${fx(r)}L${fx(c2)} ${fx(r2)}`} />;
      })}
      {FACTORY_RING.map(([r, c], k) => (
        <rect key={k} className={`ag${k === 3 ? ' xt-fa-gap' : ''}`} x={fx(c) - 2.4} y={fx(r) - 2.4} width="4.8" height="4.8" rx="1" />
      ))}
      <rect className="ag xt-fa-free" x={fx(3) - 2.4} y={fx(2) - 2.4} width="4.8" height="4.8" rx="1" />
      <polygon className="wo" points={star(24, 24, 5)} />
    </>
  ),
  metabolism: () => (
    // Food in rings on one side; a cell runs and turns its way in from the other, and turns on the spot once it is fed
    <>
      <circle className="mu dashed" cx="33" cy="17" r="12" />
      <circle className="mu dashed" cx="33" cy="17" r="6" />
      <path className="st" d="M6 41L15 30L9 21L21 25L27 19" />
      <circle className="ag xt-mb-dot" cx="27" cy="19" r="3.2" />
    </>
  ),
  viability: () => (
    // A viable region drawn as a dashed boundary: a state inside it is carried to the stable state, while one that
    // brushes the boundary on the way dies
    <>
      <path className="mu dashed" d="M9 16C9 9 17 7 25 8C35 9 40 14 39 24C38 34 32 40 22 39C13 38 9 31 9 23Z" />
      <path className="st" d="M14 33C19 33 24 29 28 22" />
      <path className="wo-s" d="M30 13C35 13 38 11 41 7" />
      <circle className="ag" cx="28" cy="22" r="2.6" />
      <circle className="ag xt-vi-dot" cx="14" cy="33" r="2.2" />
      <path className="wo-s" d="M39.5 5L42.5 9M42.5 5L39.5 9" />
    </>
  ),
  glider: () => (
    // A glider remaking itself in place, phase after phase, inside the ring of OFF cells that is its boundary
    <>
      <rect className="st dashed" x="8.5" y="8.5" width="31" height="31" rx="5" />
      {GLIDER_PHASES.map((on, k) => (
        <g key={k} className={`xt-gl-p xt-gl-p${k}`}>
          {on.map(([r, c]) => <rect key={`${r}${c}`} className="ag" x={15 + 6.2 * c} y={15 + 6.2 * r} width="5.6" height="5.6" rx="1" />)}
        </g>
      ))}
    </>
  ),
  ashby1: () => (
    <>
      <path className="mu" d="M9 15L14 10M21 15L26 11M33 16L38 13M9 27L13 21M21 26L26 22M33 26L38 25M9 39L12 33M21 37L25 32M33 36L38 35" />
      <path className="st dashed" d="M8 38C14 20 30 10 40 14" />
      <circle className="ag xt-a1-dot" cx="8" cy="38" r="2.6" />
    </>
  ),
  ashby2: () => (
    <>
      <polyline className="mu" points={spiral} />
      <circle className="ink" cx="24" cy="24" r="2" />
      <g className="xt-a2-turn">
        <circle className="ag xt-a2-dot" cx="24" cy="24" r="2.6" />
      </g>
    </>
  ),
  ashby3: () => (
    <>
      {([[14, 14, 0], [34, 14, 1], [14, 34, 2], [34, 34, 3]] as const).map(([cx, cy, k]) => (
        <g key={k}>
          <circle className="st" cx={cx} cy={cy} r="8" />
          <path className={`agS xt-a3-needle xt-a3-n${k}`} style={{ transformOrigin: `${cx}px ${cy}px` }} d={`M${cx} ${cy}V${cy - 6}`} />
        </g>
      ))}
    </>
  ),
  homeostatic: () => (
    <>
      <circle className="wo" cx="38" cy="10" r="4" />
      <path className="wo-s" d="M38 2.5V4M38 16V17.5M30.5 10H32M44 10H45.5M32.7 4.7L33.8 5.8M42.2 14.2L43.3 15.3M32.7 15.3L33.8 14.2M42.2 5.8L43.3 4.7" />
      <g className="xt-ud-robot">
        <circle className="bg" cx="18" cy="32" r="8" />
        <circle className="st" cx="18" cy="32" r="8" />
        <circle className="ag xt-ud-eye1" cx="15" cy="25.6" r="1.9" />
        <circle className="ink xt-ud-eye2" cx="21" cy="25.6" r="1.9" />
      </g>
    </>
  ),
  extended: () => (
    <>
      <circle className="wo xt-ear-light" cx="39" cy="9" r="4.5" />
      <circle className="mu" cx="20" cy="28" r="12" />
      <g className="xt-ear-w">
        <path className="st" d="M20 28V17.5" />
        <circle className="ag" cx="20" cy="16" r="2.8" />
      </g>
    </>
  ),
  ultrastable: () => (
    <>
      <path className="mu" d="M17 34H31M27.5 30.5L22.5 17.5" />
      <path className="agS xt-us-plus" d="M14.5 30.5L19.5 17.5" />
      <path className="agS dashed xt-us-minus" d="M14.5 30.5L19.5 17.5" />
      <circle className="bg" cx="12" cy="35" r="5" />
      <circle className="st" cx="12" cy="35" r="5" />
      <circle className="bg" cx="36" cy="35" r="5" />
      <circle className="st" cx="36" cy="35" r="5" />
      <circle className="bg" cx="21" cy="13" r="5" />
      <circle className="wo xt-us-hot" cx="21" cy="13" r="5" />
      <circle className="st" cx="21" cy="13" r="5" />
    </>
  ),
};
