// What the ultrastability explorable (src/ui/explore/ultrastable) shows and says, checked numerically.

import { describe, expect, it } from 'vitest';
import { basinsCrossed, inputPlane, planeSpecAt } from '../src/sim/agents/ultrastable/analysis';
import { outputNullclines, portraits } from '../src/sim/agents/ultrastable/explore';
import { cornerDistance, UltrastableNet, type UltrastableCircuit } from '../src/sim/agents/ultrastable/model';
import { presetCircuits as P } from '../src/sim/agents/ultrastable/presets';
import { PlaneSlice } from '../src/sim/analysis/phasePlane';

/** The live figure's test: from rest in `from`, time to the start of an unbroken 30-unit adapted stretch in `to`. */
const READAPTED = 30;
function readaptTime(c: UltrastableCircuit, from: number, to: number, limit = 1500): number {
  const net = new UltrastableNet(c);
  net.reset(from);
  const settle = (e: number) => {
    net.setEnvironment(e);
    let ad = 0;
    for (let k = 0; k < 8000; k++) { net.step(0.1); ad = net.adapted ? ad + 0.1 : 0; if (ad > 100) return; }
    throw new Error(`no rest in environment ${e + 1}`);
  };
  settle(from);
  net.setEnvironment(to);
  let t = 0, ad = 0;
  while (t < limit) { net.step(0.1); t += 0.1; ad = net.adapted ? ad + 0.1 : 0; if (ad >= READAPTED) return t - ad; }
  return Infinity;
}

describe('the ultrastability explorable', () => {
  it('draws exact nullclines: each neuron is at rest on its own', () => {
    for (const c of [P.paperFigure4, P.paperFigure10, P.twoNeuron]) for (const E of [0, 0.5, 1]) {
      const slice = new PlaneSlice(planeSpecAt(c, E));
      const [n1, n2] = outputNullclines(c, E);
      for (const [k, line] of [n1, n2].entries()) for (const [a, b] of line) {
        if (a < 0.01 || a > 0.99 || b < 0.01 || b > 0.99) continue;
        const v = slice.velocity(a, b);
        expect(Math.abs(v[k])).toBeLessThan(1e-9);
      }
    }
  });

  it("the paper's two-neuron circuit: three resting states (regions 1-3) at E = 0; one unstable point and a cycle through all four regions at E = 1", () => {
    const p = portraits(P.paperFigure4);
    const rest = p.eq[0].filter((q) => q.stable);
    expect(rest.map((q) => q.region).sort()).toEqual([0, 1, 2]);
    const top = p.eq[p.eq.length - 1];
    expect(top.length).toBe(1);
    expect(top[0].stable).toBe(false);
    expect(p.cycle).not.toBeNull();
    const visited = new Set<number>();
    for (const o of p.cycle!) for (let e = 0; e < 4; e++) if (cornerDistance(o, e, 2) < 0.49) visited.add(e);
    expect([...visited].sort()).toEqual([0, 1, 2, 3]);
    // Shaded basins exist for the resting portrait
    expect(p.basins?.regions.slice().sort()).toEqual([0, 1, 2]);
    // The cycle passes through the basin of every resting state (so wherever it enters a region, it can fall in)
    expect(new Set(basinsCrossed(P.paperFigure4).regions)).toEqual(new Set([0, 1, 2]));
  }, 30000);

  it("along the proxy's line the number of equilibria changes only where it crosses a saddle-node curve", () => {
    const c = P.paperFigure4;
    const p = portraits(c);
    const plane = inputPlane(c);
    const path = plane.paths[0].points;
    const at = (E: number): [number, number] => [path[0][0] + (path[path.length - 1][0] - path[0][0]) * E, path[0][1] + (path[path.length - 1][1] - path[0][1]) * E];
    const folds = plane.curves.filter((cv) => cv.kind === 'fold');
    // Distance from a point to the nearest fold curve
    const dist = (q: [number, number]) => Math.min(...folds.flatMap((cv) => cv.points.map((r) => Math.hypot(r[0] - q[0], r[1] - q[1]))));
    const changes: number[] = [];
    for (let k = 1; k < p.eq.length; k++) if (p.eq[k].length !== p.eq[k - 1].length) changes.push((k - 0.5) * p.step);
    expect(changes.length).toBeGreaterThan(0);
    const span = Math.hypot(path[path.length - 1][0] - path[0][0], path[path.length - 1][1] - path[0][1]);
    for (const E of changes) expect(dist(at(E)), `E = ${E}`).toBeLessThan(0.05 * span);
  }, 60000);

  it("the paper's two-neuron circuit re-adapts to environments 2 and 3, and only passes through region 4", () => {
    expect(readaptTime(P.paperFigure4, 0, 1)).toBeLessThan(80);
    expect(readaptTime(P.paperFigure4, 1, 2)).toBeLessThan(80);
    // Going back against the cycle takes most of a turn of it
    expect(readaptTime(P.paperFigure4, 2, 1)).toBeGreaterThan(150);
    for (const from of [0, 1, 2]) expect(readaptTime(P.paperFigure4, from, 3)).toBe(Infinity);
    // Its visits to region 4 are shorter than the live figure's test for having re-adapted
    const net = new UltrastableNet(P.paperFigure4);
    net.reset(0);
    for (let k = 0; k < 3000; k++) net.step(0.1);
    net.setEnvironment(3);
    let ad = 0, longest = 0, visits = 0;
    for (let k = 0; k < 20000; k++) {
      net.step(0.1);
      if (net.adapted) ad += 0.1; else { if (ad > 0) visits++; longest = Math.max(longest, ad); ad = 0; }
    }
    expect(visits).toBeGreaterThan(3);
    expect(longest).toBeLessThan(READAPTED / 2);
  }, 60000);

  it('the three-neuron and gain circuits move between any two environments (three neurons: 7 to 39 time units)', () => {
    const times = (c: UltrastableCircuit) => [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].filter((b) => b !== a).map((b) => readaptTime(c, a, b)));
    const three = times(P.threeNeuron);
    expect(Math.min(...three)).toBeGreaterThan(6.5);
    expect(Math.max(...three)).toBeLessThan(40);
    for (const c of [P.paperFigure10, P.gain]) expect(Math.max(...times(c))).toBeLessThan(40);
  }, 60000);

  it('the evolved three-resting-state circuit rests in regions 2, 3 and 4, not 1', () => {
    const p = portraits(P.twoNeuron);
    expect(p.eq[0].filter((q) => q.stable).map((q) => q.region).sort()).toEqual([1, 2, 3]);
    expect(readaptTime(P.twoNeuron, 1, 2)).toBeLessThan(80);
  }, 30000);
});
