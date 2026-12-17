// A clock for the glider explorable's live figures.

import { useEffect, useRef } from 'react';
import { useVisible } from '../useLive';

/** Calls tick(n) about `perSecond` times a second (n updates at once when frames are slow) while `playing` and the
 * element is on screen. */
export function useTicker(box: React.RefObject<HTMLElement | null>, playing: boolean, perSecond: number, tick: (n: number) => void) {
  const visible = useVisible(box);
  const fn = useRef(tick);
  useEffect(() => { fn.current = tick; });
  useEffect(() => {
    if (!playing || !visible) return;
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += (Math.min(250, now - last) / 1000) * perSecond;
      last = now;
      const n = Math.floor(acc);
      if (n > 0) { acc -= n; fn.current(Math.min(n, 4)); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, perSecond]);
}

