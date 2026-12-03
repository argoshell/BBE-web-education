// A hand-designed tripod gait on the insect body: tripod A (L1, R2, L3) and tripod B (R1, L2, R3) alternate; the
// stance tripod pushes until its legs reach the back limit, then the swing tripod (already forward) plants.
import mixed from '../../src/sim/agents/legged/mixedWalker.json';
import { Insect } from '../../src/sim/agents/hexapod/body';
const A = [0, 4, 2], B = [3, 1, 5];
for (const push of [1, 0.6, 0.4, 0.25]) {
  const ins = new Insect({ leg: mixed.circuit, sensorWeights: mixed.sensorWeights, cross: [0,0,0,0,0], inter: [0,0,0,0,0] });
  ins.resetLikeSingleLeg();
  let stance = A, swing = B;
  const lim = ins.body.leg.backwardAngleLimit, fl = ins.body.leg.forwardAngleLimit, F = ins.body.leg.maxLegForce;
  for (const l of B) ins.legs[l].angle = fl;
  const motor = (I: Insect) => {
    if (stance.every((l) => I.legs[l].footState === 1 && I.legs[l].angle <= lim) && swing.every((l) => I.legs[l].angle >= fl - 1e-6)) [stance, swing] = [swing, stance];
    for (const l of stance) { const g = I.legs[l]; if (g.footState !== 1) g.omega = 0; g.footState = 1; g.forwardForce = push * F; g.backwardForce = 0; }
    for (const l of swing) { const g = I.legs[l]; g.footState = 0; g.forwardForce = 0; g.backwardForce = F; }
  };
  let un = 0, n = 0;
  for (let t = 0; t < 220; t += 0.1) { ins.step(0.1, motor); if (!ins.stable) un++; n++; }
  console.log('push', push, 'speed', (ins.cx / 220).toFixed(3), 'unsupported', (un / n).toFixed(2), 'vx', ins.vx.toFixed(2));
}
