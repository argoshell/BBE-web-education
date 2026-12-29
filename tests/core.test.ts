// Small pieces of src/sim/core that no C++ fixture reaches: CTRNN.setCenterCrossing (checked by hand against
// CTRNN.cpp's SetCenterCrossing and against what "center-crossing" means) and the addressing of single circuit
// parameters by key (core/circuitParams.ts, the site's own).

import { describe, expect, it } from 'vitest';
import { getParam, paramKeys, paramLabel, setParam } from '../src/sim/core/circuitParams';
import { CTRNN, type CTRNNParams } from '../src/sim/core/ctrnn';

describe('CTRNN.setCenterCrossing', () => {
  // CTRNN.cpp: bias(i) = -(sum over j of the weight from j to i) / 2. With w[from][to] =
  //   from 0: 1  -2   4
  //   from 1: 3   5  -6
  //   from 2: 8   0.5 7
  // the incoming sums are 12, 3.5, 5, so the biases are -6, -1.75, -2.5.
  const weights = [1, -2, 4, 3, 5, -6, 8, 0.5, 7];
  const net = () => {
    const c = new CTRNN(3);
    for (let from = 0; from < 3; from++) for (let to = 0; to < 3; to++) c.setWeight(from, to, weights[from * 3 + to]);
    c.setNeuronTimeConstant(1, 2.5);
    c.gains[2] = 1.7;
    return c;
  };

  it('sets each bias to minus half the sum of the weights coming in', () => {
    const c = net();
    c.setCenterCrossing();
    expect(Array.from(c.biases)).toEqual([-6, -1.75, -2.5]);
  });

  it('puts an equilibrium where every output is 1/2', () => {
    // With all outputs at 1/2 a neuron's input is half its incoming weights, its state at rest equals that input,
    // and state + bias = 0 gives output 1/2 again, whatever the gains and time constants
    const c = net();
    c.setCenterCrossing();
    for (let i = 0; i < 3; i++) c.setNeuronOutput(i, 0.5);
    expect(Array.from(c.states)).toEqual([6, 1.75, 2.5]);
    for (let k = 0; k < 50; k++) c.eulerStep(0.1);
    for (let i = 0; i < 3; i++) {
      expect(c.outputs[i]).toBe(0.5);
      expect(c.states[i]).toBe(-c.biases[i]);
    }
  });
});

describe('circuit parameters by key', () => {
  const circuit: CTRNNParams = { size: 3, taus: [1, 2, 3], biases: [-1, -2, -3], gains: [1.1, 1.2, 1.3], weights: [10, 11, 12, 13, 14, 15, 16, 17, 18] };

  it('labels a parameter with 1-based neuron numbers', () => {
    expect(paramLabel('bias:0')).toBe('θ1');
    expect(paramLabel('tau:2')).toBe('τ3');
    expect(paramLabel('gain:1')).toBe('g2');
    expect(paramLabel('w:0:2')).toBe('w1→3');
    expect(paramLabel('w:2:0')).toBe('w3→1');
  });

  it('lists every parameter of a circuit once: biases, weights by source neuron, time constants, gains', () => {
    expect(paramKeys(2)).toEqual(['bias:0', 'bias:1', 'w:0:0', 'w:0:1', 'w:1:0', 'w:1:1', 'tau:0', 'tau:1', 'gain:0', 'gain:1']);
    const keys = paramKeys(3);
    expect(new Set(keys).size).toBe(3 * 3 + 3 * 3);
    // Each key reads one number of the circuit, and together they read all of them, each once
    const read = keys.map((k) => getParam(circuit, k)).sort((a, b) => a - b);
    expect(read).toEqual([...circuit.taus, ...circuit.biases, ...circuit.gains, ...circuit.weights].sort((a, b) => a - b));
  });

  it('reads and writes the entry the key names (weights from row to column) and nothing else', () => {
    expect(getParam(circuit, 'tau:1')).toBe(2);
    expect(getParam(circuit, 'bias:2')).toBe(-3);
    expect(getParam(circuit, 'gain:0')).toBe(1.1);
    // w:1:2 is the weight from neuron 1 to neuron 2: weights[from * size + to]
    expect(getParam(circuit, 'w:1:2')).toBe(15);
    expect(getParam(circuit, 'w:2:1')).toBe(17);
    const flat = (c: CTRNNParams) => [...c.taus, ...c.biases, ...c.gains, ...c.weights];
    const before = flat(circuit);
    for (const key of paramKeys(3)) {
      const changed = setParam(circuit, key, 99);
      expect(getParam(changed, key), key).toBe(99);
      const after = flat(changed);
      expect(after.filter((v, i) => v !== before[i]), key).toEqual([99]);
      // (the original is left alone, so React state built from it stays valid)
      expect(flat(circuit)).toEqual(before);
    }
  });
});
