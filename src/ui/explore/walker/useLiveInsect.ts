// The six-legged insect (src/sim/agents/hexapod) running in scaled real time, for the opening of the walking
// explorable. It can walk over rolling hills (the ground's slope changes with position) and grow while it walks.

// The running insect is one mutable object kept for the hook's lifetime (as in useLive.ts); a frame counter re-renders
/* oxlint-disable react/immutability, react/set-state-in-effect */
import { useCallback, useEffect, useRef, useState } from 'react';
import { grownBody, Insect, NUM_LEGS, type InsectController } from '../../../sim/agents/hexapod/body';
import { hillSlope } from '../../../sim/agents/hexapod/terrain';
import { RandomState } from '../../../sim/core/random';
import { reducedMotion, useVisible } from '../useLive';


export interface InsectOptions {
  speed?: number;
  box?: React.RefObject<HTMLElement | null>;
  /** Steepest slope of the hills, in degrees (0 = flat ground). */
  hills?: number;
  /** Size relative to normal (all lengths scaled). */
  size?: number;
  sensorCut?: boolean;
  /** Cut the connections between the legs' circuits (both kinds). */
  uncoupled?: boolean;
  /** Cut only the connections across the body / only those along each side. */
  cutCross?: boolean;
  cutInter?: boolean;
  /** Muscle strength relative to normal. */
  strength?: number;
  seed?: number;
  /** Time units of gait history kept. */
  window?: number;
}

export function useLiveInsect(controller: InsectController, opts: InsectOptions = {}) {
  const { speed = 20, hills = 0, size = 1, sensorCut = false, uncoupled = false, cutCross = false, cutInter = false, strength = 1, seed = 1, window: win = 60 } = opts;
  const fallback = useRef<HTMLElement>(null);
  const visible = useVisible(opts.box ?? fallback);
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const [, setFrame] = useState(0);
  const make = useCallback((size: number) => {
    const c = { ...controller, cross: uncoupled || cutCross ? controller.cross.map(() => 0) : controller.cross, inter: uncoupled || cutInter ? controller.inter.map(() => 0) : controller.inter };
    const a = new Insect(c, grownBody(size, strength));
    if (sensorCut) a.sensorScale = 0;
    a.reset(new RandomState(seed));
    return { a, t: 0, gait: { t: [] as number[], feet: Array.from({ length: NUM_LEGS }, () => [] as number[]), stable: [] as number[] }, size };
  }, [controller, sensorCut, uncoupled, cutCross, cutInter, strength, seed]);
  const [sim] = useState(() => ({ cur: make(size) }));
  // Size changes are applied to the running insect (it grows) and do not start it over, so a restart reads the
  // current size from a ref
  const sizeRef = useRef(size);
  useEffect(() => { sizeRef.current = size; }, [size]);
  const restart = useCallback(() => { sim.cur = make(sizeRef.current); setFrame((f) => f + 1); }, [sim, make]);
  useEffect(() => { restart(); }, [restart]);

  // Growing: rescale the body in place, keeping each leg's angle
  useEffect(() => {
    const s = sim.cur;
    if (s.size === size) return;
    s.a.resize(size);
    s.size = size;
  }, [sim, size]);

  const advance = useCallback((T: number) => {
    const s = sim.cur, a = s.a, g = s.gait;
    const steps = Math.max(1, Math.round(T / 0.1));
    for (let k = 0; k < steps; k++) {
      a.slope = hills ? hillSlope(a.cx, hills) : 0;
      a.step(0.1); s.t += 0.1;
      g.t.push(s.t); g.stable.push(a.stable ? 1 : 0);
      for (let l = 0; l < NUM_LEGS; l++) g.feet[l].push(a.legs[l].footState);
    }
    let drop = 0;
    while (drop < g.t.length && g.t[drop] < s.t - win) drop++;
    if (drop > 64) { g.t.splice(0, drop); g.stable.splice(0, drop); for (const f of g.feet) f.splice(0, drop); }
  }, [sim, hills, win]);

  useEffect(() => {
    if (!playing || !visible) return;
    // Bank the time not yet simulated, so the speed does not depend on the display's refresh rate
    let raf = 0, last = performance.now(), acc = 0;
    const loop = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000) * speed; last = now;
      if (acc >= 0.1) { const T = Math.floor(acc / 0.1) * 0.1; acc -= T; advance(T); setFrame((f) => f + 1); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, visible, speed, advance]);

  const s = sim.cur, a = s.a;
  return {
    playing, setPlaying, visible, restart, time: s.t, window: win, gait: s.gait,
    cx: a.cx, vx: a.vx, stable: a.stable, body: a.body, slope: a.slope,
    legs: a.legs.map((l) => ({ jx: l.jointX, jy: l.jointY, fx: l.footX, fy: l.footY, down: l.footState === 1, angle: l.angle })),
    outputs: Array.from(a.nervousSystem.outputs),
  };
}

export type LiveInsect = ReturnType<typeof useLiveInsect>;
