// The state of one gate figure on "Partial information": which gate, and how likely each input is to be 1.

import { useMemo, useState } from 'react';
import { decompose, GATES, type GateId } from '../../../sim/analysis/pid';

export function useGate(initial: GateId) {
  const [id, setId] = useState<GateId>(initial);
  const [pa, setPa] = useState(0.5);
  const [pb, setPb] = useState(0.5);
  const gate = GATES.find((g) => g.id === id)!;
  const J = useMemo(() => gate.build({ pa, pb }), [gate, pa, pb]);
  const d = useMemo(() => decompose(J), [J]);
  return { id, setId, pa, setPa, pb, setPb, gate, J, d };
}

export type GateState = ReturnType<typeof useGate>;
