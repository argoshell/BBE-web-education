import { describe, expect, it } from 'vitest';
import { CTRNN, sigmoid } from '../src/sim/core/ctrnn';
import { PlaneSlice, type FixedPoint } from '../src/sim/analysis/phasePlane';

// The bistable/oscillatory 2-neuron circuit from SimpleCTRNNMain.cpp
const circuit = { size: 2, taus: [1, 1], biases: [-2.75, -1.75], gains: [1, 1], weights: [4.5, -1, 1, 4.5] };

describe('PlaneSlice', () => {
  it('finds fixed points that are zeros of the flow', () => {
    for (const space of ['state', 'output'] as const) {
      const s = new PlaneSlice({
        circuit, i: 0, j: 1, space, outputs: [0, 0], inputs: [0, 0],
        xRange: space === 'output' ? [0, 1] : [-10, 10], yRange: space === 'output' ? [0, 1] : [-10, 10],
      });
      const fps = s.fixedPoints();
      expect(fps.length).toBeGreaterThan(0);
      for (const p of fps) {
        const [dx, dy] = s.velocity(p.x, p.y);
        expect(Math.abs(dx) + Math.abs(dy)).toBeLessThan(1e-7);
      }
    }
  });

  it('nullcline points have zero derivative for their neuron', () => {
    const s = new PlaneSlice({ circuit, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] });
    const { xNull, yNull } = s.nullclines(80);
    expect(xNull.length).toBeGreaterThan(10);
    expect(yNull.length).toBeGreaterThan(10);
    // (0.2 would pass a third of all points in the box; the contour's worst point is about 0.002)
    for (const [x, y] of xNull) expect(Math.abs(s.stateDerivs(x, y)[0])).toBeLessThan(0.01);
    for (const [x, y] of yNull) expect(Math.abs(s.stateDerivs(x, y)[1])).toBeLessThan(0.01);
  });

  it('includes frozen neurons in the input', () => {
    const c3 = { size: 3, taus: [1, 1, 1], biases: [0, 0, 0], gains: [1, 1, 1], weights: [0, 0, 0, 0, 0, 0, 5, -5, 0] };
    const s = new PlaneSlice({ circuit: c3, i: 0, j: 1, space: 'state', outputs: [0, 0, 1], inputs: [0.5, 0, 0], xRange: [-10, 10], yRange: [-10, 10] });
    const [fp] = s.fixedPoints();
    expect(fp.x).toBeCloseTo(5.5, 8);
    expect(fp.y).toBeCloseTo(-5, 8);
    expect(fp.stable).toBe(true);
    expect(sigmoid(0)).toBe(0.5);
  });
});

describe('saddle manifolds', () => {
  // Strong self-excitation and mutual inhibition: two stable nodes separated by a saddle
  const bi = { size: 2, taus: [1, 1], biases: [-1.5, -1.5], gains: [1, 1], weights: [6, -3, -3, 6] };
  const slice = new PlaneSlice({ circuit: bi, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [-8, 10], yRange: [-8, 10] });

  it('unstable manifolds of the saddle end at the two stable nodes', () => {
    const fps = slice.fixedPoints();
    const saddle = fps.find((p) => p.kind === 'saddle')!;
    const nodes = fps.filter((p) => p.stable);
    expect(nodes.length).toBe(2);
    const m = slice.saddleManifolds(saddle);
    expect(m.unstable.length).toBe(2);
    expect(m.stable.length).toBe(2);
    const ends = m.unstable.map((tr) => tr[tr.length - 1]);
    for (const [x, y] of ends) expect(nodes.some((n) => Math.hypot(n.x - x, n.y - y) < 0.05)).toBe(true);
    expect(Math.hypot(ends[0][0] - ends[1][0], ends[0][1] - ends[1][1])).toBeGreaterThan(1);
  });

  it('stable manifolds lie on the symmetry axis y1 = y2, leave the box in opposite directions, and flow back into the saddle', () => {
    // The circuit is unchanged by swapping its neurons, so the diagonal is invariant and holds the saddle (1.5, 1.5)
    // with its stable direction (1, 1): the two stable branches are the two halves of the diagonal.
    const saddle = slice.fixedPoints().find((p) => p.kind === 'saddle')!;
    expect(saddle.x).toBeCloseTo(1.5, 9);
    expect(saddle.y).toBeCloseTo(1.5, 9);
    const { stable } = slice.saddleManifolds(saddle);
    for (const tr of stable) for (const [x, y] of tr) expect(Math.abs(x - y)).toBeLessThan(1e-6);
    const ends = stable.map((tr) => tr[tr.length - 1][0]).sort((a, b) => a - b);
    // Backward in time each runs to the edge of the box (xRange [-8, 10], traced to 5% beyond it; one step is under 0.3)
    expect(ends[0]).toBeLessThan(-8);
    expect(ends[1]).toBeGreaterThan(10);
    // Forward in time from a far point of a branch (an Euler run of this test's own), the state comes back to the saddle
    for (const tr of stable) {
      let [x, y] = tr[tr.length - 1];
      let closest = Infinity;
      for (let k = 0; k < 40000; k++) {
        const [vx, vy] = slice.velocity(x, y);
        x += 0.001 * vx; y += 0.001 * vy;
        closest = Math.min(closest, Math.hypot(x - saddle.x, y - saddle.y));
      }
      expect(closest).toBeLessThan(1e-3);
    }
  });

  it('the stable manifold is a separatrix: starting points on either side go to different nodes', () => {
    const fps = slice.fixedPoints();
    const saddle = fps.find((p) => p.kind === 'saddle')!;
    const [branch] = slice.saddleManifolds(saddle).stable;
    // A point a little way along the separatrix, nudged perpendicular to it
    const [px, py] = branch[Math.min(40, branch.length - 1)], [qx, qy] = branch[Math.min(41, branch.length - 1)];
    const nx = -(qy - py), ny = qx - px, nn = Math.hypot(nx, ny);
    const settle = (x: number, y: number) => {
      for (let k = 0; k < 20000; k++) { const [vx, vy] = slice.velocity(x, y); x += 0.01 * vx; y += 0.01 * vy; }
      return [x, y];
    };
    const a = settle(px + (0.05 * nx) / nn, py + (0.05 * ny) / nn), b = settle(px - (0.05 * nx) / nn, py - (0.05 * ny) / nn);
    expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(1);
  });
});

describe('PlaneSlice.velocity away from the nullclines', () => {
  // Unequal time constants, gains, biases and weights, so that no term can be dropped or swapped unnoticed.
  // weights[from * n + to]: w00 = 1.5, w01 = -2, w10 = 3, w11 = 0.5
  const c = { size: 2, taus: [0.5, 2], biases: [0.3, -0.4], gains: [2, 0.5], weights: [1.5, -2, 3, 0.5] };
  const spec = { circuit: c, i: 0, j: 1, outputs: [0, 0], inputs: [0.2, -0.1] };

  it('in state space is the CTRNN equation, computed by hand at (y1, y2) = (0.1, 0.4)', () => {
    const s = new PlaneSlice({ ...spec, space: 'state', xRange: [-5, 5], yRange: [-5, 5] });
    // o1 = sigma(2 (0.1 + 0.3)) = sigma(0.8), o2 = sigma(0.5 (0.4 - 0.4)) = 1/2
    const o1 = 1 / (1 + Math.exp(-0.8)), o2 = 0.5;
    // dy1/dt = (I1 + w00 o1 + w10 o2 - y1) / tau1,  dy2/dt = (I2 + w01 o1 + w11 o2 - y2) / tau2
    const dy1 = (0.2 + 1.5 * o1 + 3 * o2 - 0.1) / 0.5, dy2 = (-0.1 - 2 * o1 + 0.5 * o2 - 0.4) / 2;
    const [vx, vy] = s.velocity(0.1, 0.4);
    expect(vx).toBeCloseTo(dy1, 13);
    expect(vy).toBeCloseTo(dy2, 13);
    // Both well away from zero (about 5.27 and -0.81), so this is not a check at a nullcline
    expect(vx).toBeGreaterThan(5);
    expect(vy).toBeLessThan(-0.8);
  });

  it('in output space is do/dt = g o (1 - o) dy/dt, computed by hand at (o1, o2) = (0.8, 0.25)', () => {
    const s = new PlaneSlice({ ...spec, space: 'output', xRange: [0, 1], yRange: [0, 1] });
    // States behind those outputs: y = ln(o / (1 - o)) / g - theta
    const y1 = Math.log(4) / 2 - 0.3, y2 = Math.log(1 / 3) / 0.5 + 0.4;
    const dy1 = (0.2 + 1.5 * 0.8 + 3 * 0.25 - y1) / 0.5, dy2 = (-0.1 - 2 * 0.8 + 0.5 * 0.25 - y2) / 2;
    const [sx, sy] = s.stateDerivs(0.8, 0.25);
    expect(sx).toBeCloseTo(dy1, 13);
    expect(sy).toBeCloseTo(dy2, 13);
    const [vx, vy] = s.velocity(0.8, 0.25);
    // g1 o1 (1 - o1) = 2 * 0.8 * 0.2 = 0.32 and g2 o2 (1 - o2) = 0.5 * 0.25 * 0.75 = 0.09375
    expect(vx).toBeCloseTo(0.32 * dy1, 13);
    expect(vy).toBeCloseTo(0.09375 * dy2, 13);
    expect(Math.abs(vx)).toBeGreaterThan(0.5);
    expect(Math.abs(vy)).toBeGreaterThan(0.01);
  });

  it('agrees in both spaces with the change over one very short step of the CTRNN port, a frozen third neuron included', () => {
    // An independent route to the same numbers: the CTRNN class (checked against the C++ in reference.test.ts) takes an
    // Euler step of 1e-7; the difference quotient of its states and outputs is the velocity up to O(1e-7).
    const c3 = { size: 3, taus: [0.5, 2, 1], biases: [0.3, -0.4, 0.1], gains: [2, 0.5, 1.5], weights: [1.5, -2, 0.7, 3, 0.5, -1.2, -2.5, 4, 0.9] };
    const inputs = [0.2, -0.1, 0.6], o3 = 0.7, h = 1e-7;
    for (const [a, b] of [[0.8, 0.25], [0.15, 0.6], [0.5, 0.95]]) {
      const out = new PlaneSlice({ circuit: c3, i: 0, j: 1, space: 'output', outputs: [0, 0, o3], inputs, xRange: [0, 1], yRange: [0, 1] });
      const net = CTRNN.fromParams(c3);
      net.setNeuronOutput(0, a); net.setNeuronOutput(1, b); net.setNeuronOutput(2, o3);
      for (let k = 0; k < 3; k++) net.externalInputs[k] = inputs[k];
      const y0 = [net.states[0], net.states[1]];
      net.eulerStep(h);
      const st = new PlaneSlice({ circuit: c3, i: 0, j: 1, space: 'state', outputs: [0, 0, o3], inputs, xRange: [-9, 9], yRange: [-9, 9] });
      const [dy1, dy2] = st.velocity(y0[0], y0[1]);
      expect(dy1).toBeCloseTo((net.states[0] - y0[0]) / h, 6);
      expect(dy2).toBeCloseTo((net.states[1] - y0[1]) / h, 6);
      const [do1, do2] = out.velocity(a, b);
      expect(do1).toBeCloseTo((net.outputs[0] - a) / h, 5);
      expect(do2).toBeCloseTo((net.outputs[1] - b) / h, 5);
      expect(Math.abs(do1) + Math.abs(do2)).toBeGreaterThan(0.05);
    }
  });
});

describe('fixed-point classification', () => {
  it('an equilibrium with det > 0 and trace > 0 is an unstable focus, not a stable point', () => {
    // SimpleCTRNNMain's oscillator: its one equilibrium (2.75, 1.75) has Jacobian [[0.125, 0.25], [-0.25, 0.125]]
    // (both outputs 1/2, so each sigma' = 1/4), eigenvalues 0.125 +- 0.25i as in tests/fixtures/dynamica.json.
    const s = new PlaneSlice({ circuit, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [-10, 10], yRange: [-10, 10] });
    const fps = s.fixedPoints();
    expect(fps.length).toBe(1);
    expect(fps[0].x).toBeCloseTo(2.75, 9);
    expect(fps[0].y).toBeCloseTo(1.75, 9);
    expect(fps[0].kind).toBe('focus');
    expect(fps[0].stable).toBe(false);
  });

  it('labels the bistable circuit as Dynamica does: two stable nodes and a saddle', () => {
    const bi = { size: 2, taus: [1, 1], biases: [-1.5, -1.5], gains: [1, 1], weights: [6, -3, -3, 6] };
    const fps = new PlaneSlice({ circuit: bi, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [-8, 10], yRange: [-8, 10] }).fixedPoints();
    // tests/fixtures/dynamica.json, bistable.equilibria
    const expected: [number, number, FixedPoint['kind'], boolean][] = [
      [-2.8897312158290718, 5.889731215829071, 'node', true], [1.5, 1.5, 'saddle', false], [5.88973121582907, -2.8897312158290713, 'node', true]];
    expect(fps.length).toBe(3);
    for (const [x, y, kind, stable] of expected) {
      const m = fps.find((p) => Math.hypot(p.x - x, p.y - y) < 1e-9);
      expect(m, `fixed point (${x}, ${y})`).toBeTruthy();
      expect(m!.kind).toBe(kind);
      expect(m!.stable).toBe(stable);
    }
  });
});

describe('saddle manifolds: starting directions and integration', () => {
  /** Jacobian of the state-space flow at an equilibrium whose outputs are o1, o2. */
  const jac = (c: typeof circuit, o1: number, o2: number) => {
    const s1 = c.gains[0] * o1 * (1 - o1), s2 = c.gains[1] * o2 * (1 - o2);
    return [(c.weights[0] * s1 - 1) / c.taus[0], (c.weights[2] * s2) / c.taus[0], (c.weights[1] * s1) / c.taus[1], (c.weights[3] * s2 - 1) / c.taus[1]];
  };

  it('each branch starts 2e-3 of the box along an eigenvector of the Jacobian, stable ones on the contracting direction', () => {
    // Same equilibria as the bistable circuit (they do not depend on the time constants), saddle at (1.5, 1.5) with both
    // outputs 1/2; unequal time constants make the Jacobian [[0.5, -0.75], [-0.375, 0.25]] asymmetric.
    const c = { size: 2, taus: [1, 2], biases: [-1.5, -1.5], gains: [1, 1], weights: [6, -3, -3, 6] };
    const s = new PlaneSlice({ circuit: c, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [-8, 10], yRange: [-6, 14] });
    const saddle = s.fixedPoints().find((p) => p.kind === 'saddle')!;
    const [a, b, cc, d] = jac(c, 0.5, 0.5);
    expect([a, b, cc, d]).toEqual([0.5, -0.75, -0.375, 0.25]);
    const m = s.saddleManifolds(saddle);
    expect(m.stable.length).toBe(2);
    expect(m.unstable.length).toBe(2);
    for (const [branches, sign] of [[m.stable, -1], [m.unstable, 1]] as const)
      for (const tr of branches) {
        expect(tr[0]).toEqual([saddle.x, saddle.y]);
        const dx = tr[1][0] - tr[0][0], dy = tr[1][1] - tr[0][1];
        // Length 2e-3 in units of the box (18 wide, 20 high)
        expect(Math.hypot(dx / 18, dy / 20)).toBeCloseTo(2e-3, 9);
        // J d is parallel to d, with the eigenvalue's sign: (tr +- sqrt(tr^2 - 4 det)) / 2 = 0.9199 or -0.1699
        const jx = a * dx + b * dy, jy = cc * dx + d * dy;
        expect(Math.abs(jx * dy - jy * dx) / (dx * dx + dy * dy)).toBeLessThan(1e-6);
        const mu = (jx * dx + jy * dy) / (dx * dx + dy * dy);
        expect(mu).toBeCloseTo((0.75 + sign * Math.sqrt(0.75 * 0.75 + 4 * 0.15625)) / 2, 6);
      }
    // The two branches of each manifold leave in opposite directions
    for (const br of [m.stable, m.unstable]) expect(br[0][1][0] - saddle.x).toBeCloseTo(-(br[1][1][0] - saddle.x), 9);
  });

  it('in output space a branch that would start outside the unit square is left out, at each of its four edges', () => {
    // One neuron is almost off or almost on (output about 0.001 from 0 or 1) and the other is a self-exciting neuron at
    // its middle equilibrium: the saddle sits 0.001 from an edge, so the 2e-3 step along the stable direction (nearly
    // the quiet neuron's axis) lands outside the square on one side. That branch must be dropped (it could only be a
    // two-point stub: there is no state behind an output outside (0, 1)); the other three stay inside the square.
    for (const bias of [-7, 7]) for (const [i, j] of [[0, 1], [1, 0]]) {
      const c = { size: 2, taus: [1, 1], biases: [bias, -4], gains: [1, 1], weights: [0, 0.5, 0.5, 8] };
      // The input cancels what the quiet neuron sends the other one, which keeps it at its middle equilibrium
      const s = new PlaneSlice({ circuit: c, i, j, space: 'output', outputs: [0, 0], inputs: [0, bias > 0 ? -0.5 : 0], xRange: [0, 1], yRange: [0, 1] });
      const saddles = s.fixedPoints().filter((p) => p.kind === 'saddle');
      expect(saddles.length).toBe(1);
      const [saddle] = saddles;
      const quiet = i === 0 ? saddle.x : saddle.y;
      expect(Math.min(quiet, 1 - quiet)).toBeGreaterThan(0);
      expect(Math.min(quiet, 1 - quiet)).toBeLessThan(2e-3);
      expect(quiet < 0.5).toBe(bias < 0);
      const m = s.saddleManifolds(saddle);
      expect(m.stable.length).toBe(1);
      expect(m.unstable.length).toBe(2);
      for (const tr of [...m.stable, ...m.unstable]) {
        expect(tr.length).toBeGreaterThan(10);
        for (const [x, y] of tr) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(1); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(1); }
      }
    }
  });

  it('in output space the starting directions are eigenvectors of the output-space flow', () => {
    const c = { size: 2, taus: [1, 1], biases: [-7, -4], gains: [1, 1], weights: [0, 0.5, 0.5, 8] };
    const s = new PlaneSlice({ circuit: c, i: 0, j: 1, space: 'output', outputs: [0, 0], inputs: [0, 0], xRange: [0, 1], yRange: [0, 1] });
    const saddle = s.fixedPoints().find((p) => p.kind === 'saddle')!;
    const m = s.saddleManifolds(saddle);
    // Output-space Jacobian at an equilibrium: S J S^-1 with S = diag(g o (1 - o)); its eigenvectors are S v
    const [a, b, cc, d] = jac(c, saddle.x, saddle.y);
    const s1 = saddle.x * (1 - saddle.x), s2 = saddle.y * (1 - saddle.y);
    const A = [a, (b * s1) / s2, (cc * s2) / s1, d];
    expect(m.stable.length + m.unstable.length).toBe(3);
    for (const [branches, sign] of [[m.stable, -1], [m.unstable, 1]] as const)
      for (const tr of branches) {
        const dx = tr[1][0] - tr[0][0], dy = tr[1][1] - tr[0][1];
        expect(Math.hypot(dx, dy)).toBeCloseTo(2e-3, 9);
        const jx = A[0] * dx + A[1] * dy, jy = A[2] * dx + A[3] * dy;
        expect(Math.abs(jx * dy - jy * dx) / (dx * dx + dy * dy)).toBeLessThan(1e-5);
        expect(Math.sign(jx * dx + jy * dy)).toBe(sign);
      }
  });

  it('integrates with classical RK4: exact on a linear flow, where one step multiplies by 1 + z + z^2/2 + z^3/6 + z^4/24', () => {
    // No connections: dy_k/dt = (I_k - y_k) / tau_k. Both eigenvalues are negative, so every branch is traced backward
    // in time, d(y_k - I_k)/dt = +(y_k - I_k) / tau_k, for which an RK4 step of h multiplies y_k - I_k by R(h / tau_k).
    // Any other stage point or weight gives another polynomial. (The point handed over need not be an equilibrium.)
    const lin = { size: 2, taus: [1, 2.5], biases: [0, 0], gains: [1, 1], weights: [0, 0, 0, 0] };
    const s = new PlaneSlice({ circuit: lin, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [1, -2], xRange: [-50, 50], yRange: [-50, 50] });
    const h = 0.1, R = (z: number) => 1 + z + (z * z) / 2 + z ** 3 / 6 + z ** 4 / 24;
    const m = s.saddleManifolds({ x: 1.5, y: -1.5, stable: false, kind: 'saddle' }, { step: h, maxTime: 3 });
    expect(m.unstable.length).toBe(0);
    expect(m.stable.length).toBe(4);
    for (const tr of m.stable) {
      expect(tr.length).toBe(32); // the point, the start, and 30 steps
      for (let k = 0; k + 1 < tr.length; k++) {
        const ex = 1 + (tr[1][0] - 1) * R(h / 1) ** k, ey = -2 + (tr[1][1] + 2) * R(h / 2.5) ** k;
        expect(Math.abs(tr[1 + k][0] - ex)).toBeLessThan(1e-12 * Math.abs(ex));
        expect(Math.abs(tr[1 + k][1] - ey)).toBeLessThan(1e-12 * Math.abs(ey));
      }
      // and so within RK4's error of the exponential: e^3 against R(0.1)^30 differ by 2e-6 relative
      expect(Math.abs(tr[31][1] + 2 - (tr[1][1] + 2) * Math.exp(3 / 2.5))).toBeLessThan(1e-6);
    }
  });

  it('is fourth-order on the nonlinear flow: halving the step cuts the change in a traced point by about 16', () => {
    const bi = { size: 2, taus: [1, 1], biases: [-1.5, -1.5], gains: [1, 1], weights: [6, -3, -3, 6] };
    const s = new PlaneSlice({ circuit: bi, i: 0, j: 1, space: 'state', outputs: [0, 0], inputs: [0, 0], xRange: [-8, 10], yRange: [-8, 10] });
    const saddle = s.fixedPoints().find((p) => p.kind === 'saddle')!;
    // The point of the first unstable branch at time 6 after its start, traced with three step sizes
    const at = (h: number) => s.saddleManifolds(saddle, { step: h, maxTime: 40 }).unstable[0][1 + Math.round(6 / h)];
    const p1 = at(0.2), p2 = at(0.1), p3 = at(0.05);
    for (const k of [0, 1]) {
      expect(Math.abs(p1[k] - p2[k])).toBeGreaterThan(1e-5); // far above rounding
      const ratio = (p1[k] - p2[k]) / (p2[k] - p3[k]);
      // 2^4 = 16 in the limit (14.8 here); a first-order scheme gives 2, a second-order one 4
      expect(ratio).toBeGreaterThan(12);
      expect(ratio).toBeLessThan(20);
    }
  });
});
