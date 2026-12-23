// Plays a recorded trial: a frame number that runs from the start to the last frame, `msPerFrame` each, and stops there.

import { useEffect, useState } from 'react';

export function usePlayer(last: number, msPerFrame: number) {
  // Past the end means the last frame, so a new recording of another length still shows its end
  const [k, setK] = useState(Number.MAX_SAFE_INTEGER);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    let raf = 0, f = 0, prev = performance.now();
    const tick = (now: number) => {
      f += (now - prev) / msPerFrame;
      prev = now;
      const next = Math.floor(f);
      if (next >= last) { setK(last); setPlaying(false); return; }
      setK(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, last, msPerFrame]);
  return {
    frame: Math.min(k, last), playing,
    /** Stop, and show the end. */
    reset: () => { setPlaying(false); setK(Number.MAX_SAFE_INTEGER); },
    seek: (v: number) => { setPlaying(false); setK(v); },
    /** Play from the start, or pause. */
    toggle: () => { if (!playing) setK(0); setPlaying(!playing); },
  };
}
