// Recordings of the minimally cognitive visual tasks (recordFalls in src/sim/agents/minimal/common.ts, reached through each
// agent's simulate). No code was published for these experiments, so the reference is twofold: an independent
// step-by-step run of the same body and circuit (MinimalRun, whose outcome is checked against runFalls in
// minimalExplore.test.ts), read sample by sample and channel by channel; and relations that must hold between the recorded
// channels themselves (the ray a sensor neuron read one step earlier gives its input now, the motor outputs give the
// velocity, the velocity moves the agent, a falling object's height drops by its fall speed).

import { describe, expect, it } from 'vitest';
import type { CTRNNParams } from '../src/sim/core/ctrnn';
import type { Recording } from '../src/sim/core/recording';
import { attentionAgent, attentionEye, START_Y } from '../src/sim/agents/minimal/attention';
import type { Eye, Fall } from '../src/sim/agents/minimal/body';
import { MinimalRun } from '../src/sim/agents/minimal/explore';
import { FALL_SPEED, memoryAgent, memoryEye, MEMORY_START_Y } from '../src/sim/agents/minimal/memory';
import { ORIENT_START_Y, orientationAgent, orientEye } from '../src/sim/agents/minimal/orientation';

const DT = 0.1;
/** The papers' body: agent diameter 30 (an object lands when its center reaches y = 15), world walls at x = ±200, sensor input 10 at contact. */
const TOP = 15, WALL = 200, INPUT_GAIN = 10;

/** Index of the first sample at which the two series differ (NaN equals NaN), or −1. */
function firstDifference(got: ArrayLike<number>, want: number[]): number {
  if (got.length !== want.length) return Math.min(got.length, want.length);
  for (let i = 0; i < want.length; i++) if (!Object.is(got[i], want[i]) && got[i] !== want[i]) return i;
  return -1;
}

/** Every channel the recording must hold, from an independent run of the trial: key → one value per sample. */
function stepByStep(circuit: CTRNNParams, eye: Eye, velGain: number, falls: Fall[], blindAfter?: number): Record<string, number[]> {
  const run = new MinimalRun(circuit, eye, velGain, falls, blindAfter === undefined ? {} : { blindAfter });
  const want: Record<string, number[]> = {};
  const put = (key: string, v: number) => { (want[key] ??= []).push(v); };
  const wasFalling = falls.map(() => true);
  const sample = () => {
    const a = run.agent, ns = a.nervousSystem;
    put('agentX', a.cx); put('vx', a.vx); put('blind', a.blind ? 1 : 0);
    run.objects.forEach((o, k) => {
      const falling = run.active[k];
      put(`ox${k + 1}`, o.cx); put(`oy${k + 1}`, o.cy);
      put(`act${k + 1}`, falling ? 1 : 0);
      // The offset is kept through the step on which the object lands, and is undefined after it
      put(`relX${k + 1}`, falling || wasFalling[k] ? a.cx - o.cx : NaN);
      put(`seen${k + 1}`, falling && a.sees(o) ? 1 : 0);
      wasFalling[k] = falling;
    });
    // What the eye would read now: the objects still falling block the rays, landed ones do not
    a.rayLengths(run.objects.filter((_, k) => run.active[k])).forEach((len, r) => put(`ray${r + 1}`, len));
    for (let i = 0; i < ns.size; i++) { put(`o${i + 1}`, ns.outputs[i]); put(`y${i + 1}`, ns.states[i]); put(`I${i + 1}`, ns.externalInputs[i]); }
  };
  sample();
  while (!run.done) { run.step(DT); sample(); }
  return want;
}

function expectSameChannels(rec: Recording, want: Record<string, number[]>): void {
  // Exactly the channel families of the independent run: none missing, none extra
  expect(Object.keys(rec.channels).sort()).toEqual(Object.keys(want).sort());
  for (const key of Object.keys(want)) expect({ key, firstDifference: firstDifference(rec.channels[key], want[key]) }).toEqual({ key, firstDifference: -1 });
  // Sample 0 is the initial state at t = 0 and every later sample is one step on
  expect(rec.t[0]).toBe(0);
  for (let j = 0; j < rec.t.length; j += 37) expect(rec.t[j]).toBeCloseTo(j * DT, 9);
}

/** Relations among the recorded channels that hold whatever the circuit does. */
function expectConsistent(rec: Recording, circuit: CTRNNParams, eye: Eye, velGain: number, falls: Fall[]): void {
  const ch = rec.channels, n = circuit.size, T = rec.t.length;
  const sigma = (x: number) => 1 / (1 + Math.exp(-x));
  let worstOutput = 0, worstInput = 0, worstVel = 0, worstMove = 0, worstFall = 0, worstDrift = 0;
  for (let j = 0; j < T; j++) {
    // CTRNN: o = σ(g (y + θ))
    for (let i = 0; i < n; i++) worstOutput = Math.max(worstOutput, Math.abs(ch[`o${i + 1}`][j] - sigma(circuit.gains[i] * (ch[`y${i + 1}`][j] + circuit.biases[i]))));
    // vx = velGain (o[M1] − o[M2]), M1 and M2 being the last two neurons
    worstVel = Math.max(worstVel, Math.abs(ch.vx[j] - velGain * (ch[`o${n - 1}`][j] - ch[`o${n}`][j])));
    if (j === 0) continue;
    // The agent senses, then moves: its input at a sample is what the rays read at the sample before (0 once blind), 10 (L − length) / L
    for (let i = 0; i < n; i++) {
      const input = i < eye.rays && ch.blind[j - 1] === 0 ? (INPUT_GAIN * (eye.length - ch[`ray${i + 1}`][j - 1])) / eye.length : 0;
      worstInput = Math.max(worstInput, Math.abs(ch[`I${i + 1}`][j] - input));
    }
    if (Math.abs(ch.agentX[j]) < WALL) worstMove = Math.max(worstMove, Math.abs(ch.agentX[j] - (ch.agentX[j - 1] + DT * ch.vx[j])));
    falls.forEach((f, k) => {
      if (ch[`act${k + 1}`][j - 1] !== 1) return;
      // A falling object drops by dt · vy a step and drifts by dt · vx until a wall stops it
      worstFall = Math.max(worstFall, Math.abs(ch[`oy${k + 1}`][j] - (ch[`oy${k + 1}`][j - 1] + DT * f.vy)));
      if (Math.abs(ch[`ox${k + 1}`][j]) < WALL) worstDrift = Math.max(worstDrift, Math.abs(ch[`ox${k + 1}`][j] - (ch[`ox${k + 1}`][j - 1] + DT * f.vx)));
    });
  }
  expect({ worstOutput, worstInput, worstVel, worstMove, worstFall, worstDrift }).toEqual({
    worstOutput: expect.closeTo(0, 12), worstInput: expect.closeTo(0, 12), worstVel: expect.closeTo(0, 12),
    worstMove: expect.closeTo(0, 12), worstFall: expect.closeTo(0, 12), worstDrift: expect.closeTo(0, 12),
  });
  // The initial state: the agent at rest in the middle, each object where the trial puts it, all states 0, nothing sensed yet
  expect([ch.agentX[0], ch.vx[0], ch.blind[0]]).toEqual([0, 0, 0]);
  falls.forEach((f, k) => {
    expect([ch[`ox${k + 1}`][0], ch[`oy${k + 1}`][0], ch[`act${k + 1}`][0], ch[`relX${k + 1}`][0]]).toEqual([f.x, f.y, 1, 0 - f.x]);
    // It lands (act falls to 0) on the first sample with its center at or below the agent's top, and stays there
    const land = Array.from(ch[`oy${k + 1}`]).findIndex((y) => y <= TOP);
    expect(land).toBeGreaterThan(0);
    expect(Array.from(ch[`act${k + 1}`]).findIndex((a) => a === 0)).toBe(land);
    for (let j = land; j < T; j++) expect(ch[`oy${k + 1}`][j]).toBe(ch[`oy${k + 1}`][land]);
    expect(Number.isNaN(ch[`relX${k + 1}`][land])).toBe(false);
    if (land + 1 < T) expect(ch[`relX${k + 1}`][land + 1]).toBeNaN();
    // Nothing that has landed is seen
    for (let j = land; j < T; j++) expect(ch[`seen${k + 1}`][j]).toBe(0);
  });
  for (let i = 0; i < n; i++) expect([ch[`y${i + 1}`][0], ch[`I${i + 1}`][0]]).toEqual([0, 0]);
  // The trial ends on the sample at which the last object lands
  expect(falls.map((_, k) => ch[`act${k + 1}`][T - 1])).toEqual(falls.map(() => 0));
  expect(falls.some((_, k) => ch[`act${k + 1}`][T - 2] === 1)).toBe(true);
}

describe('minimal tasks: the recording of a trial', () => {
  it('selective attention: both objects, every ray and every neuron, sample by sample', () => {
    const s = attentionAgent.defaultParams(), t = s.trial;
    const falls: Fall[] = [{ x: t.x1, vx: t.vx1, vy: -t.vy1, y: START_Y }, { x: t.x2, vx: t.vx2, vy: -t.vy2, y: START_Y }];
    const rec = attentionAgent.simulate(s);
    expectSameChannels(rec, stepByStep(s.circuit, attentionEye, 5, falls));
    expectConsistent(rec, s.circuit, attentionEye, 5, falls);
    // The fast object (vy 3.71) lands first: (190 − 15) / 3.71 = 47.2 time units, the slow one after 175 / 1.39 = 125.9
    const ch = rec.channels, land1 = Array.from(ch.act1).indexOf(0), land2 = Array.from(ch.act2).indexOf(0);
    expect(rec.t[land1]).toBeCloseTo(47.2, 1);
    expect(rec.t[land2]).toBeCloseTo(125.9, 0);
    expect(land2).toBe(rec.t.length - 1);
    // The summary's misses are the offsets recorded as each object lands, and the score is (200 − |miss 1| − |miss 2|) / 200
    expect(rec.summary.dx1).toBe(ch.relX1[land1]);
    expect(rec.summary.dx2).toBe(ch.relX2[land2]);
    expect(rec.summary.score).toBeCloseTo((200 - Math.abs(ch.relX1[land1]) - Math.abs(ch.relX2[land2])) / 200, 12);
    // This agent never goes blind, both objects start in view, and the default trial is one where the slow object is out
    // of view when the fast one lands
    expect(Array.from(ch.blind).every((b) => b === 0)).toBe(true);
    expect([ch.seen1[0], ch.seen2[0]]).toEqual([1, 1]);
    expect(ch.seen2[land1]).toBe(0);
    // Once the fast object has landed it no longer blocks the rays: the eye reads the slow object alone
    expect(Array.from(ch.seen2).slice(land1).some((v) => v === 1)).toBe(true);
  });

  it('delayed response: the blind flag, and inputs that fall to 0 once the agent has moved', () => {
    for (const p of memoryAgent.presets) {
      const s = p.params();
      const falls: Fall[] = [{ x: s.trial.x, vx: s.trial.vx, vy: -FALL_SPEED, y: MEMORY_START_Y }];
      const rec = memoryAgent.simulate(s), ch = rec.channels;
      expectSameChannels(rec, stepByStep(s.circuit, memoryEye, 5, falls, s.blindAfter));
      expectConsistent(rec, s.circuit, memoryEye, 5, falls);
      // Blind from the first sample at which the agent is 0.1 from its start, and for good
      const moved = Array.from(ch.agentX).findIndex((x) => Math.abs(x) >= s.blindAfter);
      expect(moved).toBeGreaterThan(0);
      expect(Array.from(ch.blind)).toEqual(Array.from(ch.blind, (_, j) => (j >= moved ? 1 : 0)));
      expect(rec.summary.blindT).toBe(rec.t[moved]);
      // It saw the object before it moved (some sensor input), and reads nothing afterwards
      const inputAt = (j: number) => Math.max(...Array.from({ length: memoryEye.rays }, (_, i) => Math.abs(ch[`I${i + 1}`][j])));
      expect(Math.max(...Array.from({ length: moved }, (_, j) => inputAt(j + 1)))).toBeGreaterThan(0);
      for (let j = moved + 1; j < rec.t.length; j++) expect(inputAt(j)).toBe(0);
      // ...although, straight down, the rays do reach the object again as the agent closes in
      if (s.task === 'vertical') expect(Array.from(ch.seen1).slice(moved + 1).some((v) => v === 1)).toBe(true);
      // 175 / 2 = 87.5 time units of fall
      expect(rec.t[rec.t.length - 1]).toBeCloseTo((MEMORY_START_Y - TOP) / FALL_SPEED, 0);
      expect(rec.summary.dx).toBe(ch.relX1[rec.t.length - 1]);
    }
  });

  it('visual orientation: one object and five rays', () => {
    for (const p of orientationAgent.presets) {
      const s = p.params();
      const falls: Fall[] = [{ x: s.trial.x, vx: s.trial.vx, vy: s.trial.vy, y: ORIENT_START_Y }];
      const rec = orientationAgent.simulate(s);
      expectSameChannels(rec, stepByStep(s.circuit, orientEye, 5, falls));
      expectConsistent(rec, s.circuit, orientEye, 5, falls);
      // The default trial drifts left at 4.7 while falling for 205 / 0.9 = 227.8 time units: it ends against the left wall
      expect(rec.channels.ox1[rec.t.length - 1]).toBe(-WALL);
      expect(rec.summary.dx).toBe(rec.channels.relX1[rec.t.length - 1]);
      expect(rec.summary.score).toBeCloseTo(Math.max(0, (200 - Math.abs(rec.summary.dx)) / 200), 12);
    }
  });
});
