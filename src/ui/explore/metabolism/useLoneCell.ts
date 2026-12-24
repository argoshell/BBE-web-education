// One cell where food is the same everywhere, running live, for "Behavior from metabolism".

// The running simulation is one mutable object for the figure's lifetime; its state is copied out after each change
/* oxlint-disable react/immutability */

import { useCallback, useState } from 'react';
import { Colony, DT, START_LEVEL, type World } from '../../../sim/analysis/metabolism';
import { reducedMotion, useFrameLoop, useVisible } from '../useLive';

const CELL_SPEED = 60;
/** Time shown in the figure, and between notes of the cell's state. */
export const CELL_WIN = 600, CELL_NOTE = 2;
const uniform = (l: number): World => ({ spreads: { M: { kind: 'everywhere', level: l }, E: { kind: 'everywhere', level: l } } });

/** One cell where food is the same everywhere, with its recent catalyst and path. Its dish has no walls: it is brought back to the middle unseen. */
export function useLoneCell(food: number, box: React.RefObject<HTMLElement | null>, onStarved: () => void) {
  const visible = useVisible(box);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  // Kept as state, since the colony changes them in place
  const [now, setNow] = useState({ time: 0, c: START_LEVEL });
  const make = () => ({ co: new Colony(uniform(food), 3, 'metabolism', [[0, 0]]), food, ox: 0, oy: 0, t: [] as number[], c: [] as number[], x: [] as number[], y: [] as number[], next: 0, fed: false });
  const [holder] = useState(() => ({ s: make() }));
  const advance = useCallback((T: number) => {
    const s = holder.s, { co } = s;
    if (s.food !== food) { s.food = food; co.setWorld(uniform(food)); }
    for (let left = T; left > DT / 2; left -= DT) {
      co.step();
      if (co.t < s.next) continue;
      s.next = co.t + CELL_NOTE;
      if (Math.abs(co.x[0]) > 50) { s.ox += co.x[0]; co.x[0] = 0; }
      if (Math.abs(co.y[0]) > 50) { s.oy += co.y[0]; co.y[0] = 0; }
      s.t.push(co.t); s.c.push(co.c[0]); s.x.push(s.ox + co.x[0]); s.y.push(s.oy + co.y[0]);
      if (co.c[0] > 2) s.fed = true;
      const n = s.t.length, back = n - 1 - 200 / CELL_NOTE;
      if (s.fed && s.food === 0 && back >= 0 && Math.hypot(s.x[n - 1] - s.x[back], s.y[n - 1] - s.y[back]) > 8) { s.fed = false; onStarved(); }
      if (n > (2 * CELL_WIN) / CELL_NOTE) for (const a of [s.t, s.c, s.x, s.y]) a.splice(0, CELL_WIN / CELL_NOTE);
    }
    setNow({ time: co.t, c: co.c[0] });
  }, [holder, food, onStarved]);
  useFrameLoop(playing && visible, CELL_SPEED, DT, advance);
  const restart = () => { holder.s = make(); setNow({ time: 0, c: START_LEVEL }); };
  return { s: holder.s, ...now, playing, setPlaying, restart };
}
