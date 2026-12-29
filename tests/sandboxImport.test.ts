// Bringing a file into the sandbox: a circuit in Beer's .ns format or as JSON becomes equations that run as the
// site's own CTRNN does; anything else is taken as a model's text.

import { describe, expect, it } from 'vitest';
import { CTRNN, formatNs, type CTRNNParams } from '../src/sim/core/ctrnn';
import { asCircuit, circuitText, importText } from '../src/sim/sandbox/circuit';
import { compileModel } from '../src/sim/sandbox/model';
import { runModel } from '../src/sim/sandbox/run';

// A circuit with nothing symmetric in it, so that a transposed weight table or swapped lists would show
const C: CTRNNParams = {
  size: 3, taus: [1.5, 0.7, 2.25], biases: [-2.5, 1.25, -0.5], gains: [1, 1.5, 0.8],
  weights: [4.5, -1.25, 0.5, 2, 3.5, -2.75, -3, 1.75, 5.25],
};

/** The site's CTRNN stepped with its own Euler step from rest: the states at every step. */
function native(c: CTRNNParams, steps: number, h: number): Float64Array[] {
  const net = CTRNN.fromParams(c);
  for (let i = 0; i < c.size; i++) net.setNeuronState(i, 0);
  const out = Array.from({ length: c.size }, () => new Float64Array(steps + 1));
  for (let k = 0; k <= steps; k++) { for (let i = 0; i < c.size; i++) out[i][k] = net.states[i]; net.eulerStep(h); }
  return out;
}

function sameAsNative(text: string, c: CTRNNParams) {
  const m = compileModel(text);
  expect(m.states).toEqual(['y[1]', 'y[2]', 'y[3]']);
  expect(m.settings.method).toBe('euler');
  expect(m.settings.step).toBe(0.1);
  const run = runModel(m, { maxSamples: 1e7 }), steps = run.t.length - 1, site = native(c, steps, 0.1);
  expect(steps).toBe(2000);
  let worst = 0;
  for (let i = 0; i < 3; i++) for (let k = 0; k <= steps; k++) worst = Math.max(worst, Math.abs(run.states[i][k] - site[i][k]));
  expect(worst).toBeLessThan(1e-9);
  // And the run is not a trivial one: every neuron leaves rest
  for (let i = 0; i < 3; i++) expect(Math.abs(run.final[i])).toBeGreaterThan(0.05);
}

describe('a circuit file brought into the sandbox', () => {
  it("Beer's .ns format: the equations run as the site's CTRNN does, step for step", () => {
    const text = importText('walker.ns', formatNs(C));
    expect(text.split('\n')[0]).toBe('# walker');
    expect(text).toContain('# Brought in from walker.ns');
    sameAsNative(text, C);
  });

  it('JSON: the circuit alone, or a saved state that holds it as `circuit`', () => {
    sameAsNative(importText('c.json', JSON.stringify(C)), C);
    sameAsNative(importText('state.json', JSON.stringify({ circuit: C, other: [1, 2, 3] })), C);
  });

  it('a weight table is read row by sending neuron: w[from, to]', () => {
    const m = compileModel(importText('c.ns', formatNs(C)));
    const w = (from: number, to: number) => m.p0[m.indexOfParam(`w[${from}, ${to}]`)];
    expect(w(1, 2)).toBe(C.weights[0 * 3 + 1]);
    expect(w(3, 1)).toBe(C.weights[2 * 3 + 0]);
    expect(w(2, 3)).toBe(C.weights[1 * 3 + 2]);
  });

  it('what is not a circuit is taken as the text of a model, unchanged', () => {
    const model = "x' = -x\nx(0) = 1\n";
    expect(importText('decay.txt', model)).toBe(model);
    // Numbers that are not a circuit: too few for the size they announce
    expect(importText('short.ns', '3\n1 1 1\n0 0 0\n')).toBe('3\n1 1 1\n0 0 0\n');
    // JSON that is not a circuit
    expect(importText('other.json', '{"a": 1}')).toBe('{"a": 1}');
    expect(importText('list.json', '[1, 2, 3]')).toBe('[1, 2, 3]');
  });

  it('a circuit with missing, extra, non-finite or impossible numbers is refused', () => {
    expect(asCircuit(C)).toEqual(C);
    expect(asCircuit({ ...C, weights: C.weights.slice(1) })).toBeNull();
    expect(asCircuit({ ...C, taus: [...C.taus, 1] })).toBeNull();
    expect(asCircuit({ ...C, biases: [0, NaN, 0] })).toBeNull();
    expect(asCircuit({ ...C, gains: ['1', 1, 1] })).toBeNull();
    expect(asCircuit({ ...C, taus: [1, 0, 1] })).toBeNull();
    expect(asCircuit({ ...C, taus: [1, -2, 1] })).toBeNull();
    expect(asCircuit({ ...C, size: 2 })).toBeNull();
    expect(asCircuit({ ...C, size: 2.5 })).toBeNull();
    expect(asCircuit(null)).toBeNull();
    expect(asCircuit('3')).toBeNull();
    // Larger than the page will draw
    const n = 41, big = { size: n, taus: new Array(n).fill(1), biases: new Array(n).fill(0), gains: new Array(n).fill(1), weights: new Array(n * n).fill(0) };
    expect(asCircuit(big)).toBeNull();
    expect(asCircuit({ ...big, size: 40, taus: big.taus.slice(1), biases: big.biases.slice(1), gains: big.gains.slice(1), weights: new Array(1600).fill(0) })).not.toBeNull();
  });

  it('what comes back is a copy with only the circuit in it', () => {
    const got = asCircuit({ circuit: { ...C, extra: 1 } })!;
    expect(Object.keys(got).sort()).toEqual(['biases', 'gains', 'size', 'taus', 'weights']);
    expect(got.weights).not.toBe(C.weights);
  });

  it('a circuit written out and brought back is the same circuit', () => {
    const again = compileModel(importText('again.ns', formatNs(C)));
    const first = compileModel(circuitText(C));
    expect(Array.from(again.p0)).toEqual(Array.from(first.p0));
  });
});
