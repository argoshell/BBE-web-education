// The Dynamics card's limit-cycle jobs must return for any range a reader can type, including one that
// takes a time constant to zero or below (the integration step is tau / 20).

import { describe, expect, it } from 'vitest';
import { jobs } from '../src/sim/jobs';
import { agentModules } from '../src/sim/agents/registry';

describe('dynamics jobs with a time constant range that reaches zero', () => {
  const agent = agentModules.oscillator;
  const circuit = agent.circuitView(agent.defaultParams())!.circuit;
  const inputs = new Array(circuit.size).fill(0), state = new Array(circuit.size).fill(0.1);
  const family = { circuit, key: 'tau:0', inputs };

  it('envelope skips the values it cannot integrate', () => {
    for (const range of [[0, 4], [-1, 4]] as [number, number][]) {
      const out = jobs['dynamics.envelope']({ family, range, state, neuron: 0 });
      expect(out.every((p) => p.l >= 0.01)).toBe(true);
    }
  }, 20000);

  it('cycle continuation returns nothing', () => {
    expect(jobs['dynamics.cycles']({ family, range: [0, 4], branches: [], state })).toEqual([]);
  });
});
