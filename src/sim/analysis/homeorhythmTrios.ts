// The three evolved stomach-rhythm circuits shown on "Rhythms that homeostasis makes and mends", each with the plane of
// its LP and PD biases worked out in advance by scripts/homeorhythm-search.ts (a few seconds of work each).

import data from './homeorhythmData.json';
import planes from './homeorhythmPlanes.json';
import { unpackPlane, type Plane, type StoredPlane, type Targets, type Trio } from './homeorhythm';

export interface ShownTrio { seed: number; trio: Trio; targets: Targets; plane: Plane }

export const TRIOS: ShownTrio[] = (planes as (StoredPlane & { seed: number })[]).map((p) => {
  const t = data.trios.find((q) => q.seed === p.seed)!;
  return { seed: p.seed, trio: { taus: t.taus, biases: t.biases, weights: t.weights }, targets: { lp: t.targets[0], pd: t.targets[1] }, plane: unpackPlane(p) };
});
