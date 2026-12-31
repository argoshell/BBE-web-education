// Playback controls shared by every agent page: play/pause, speed, scrubber, view window.

import { useEffect, useRef } from 'react';
import { fmt } from '../plot';
import { DraftNumberInput } from './controls';

interface Props {
  t: Float64Array;
  idx: number;
  onSeek: (i: number) => void;
  playing: boolean;
  onPlaying: (p: boolean) => void;
  speed: number;
  onSpeed: (s: number) => void;
  window: [number, number];
  onWindow: (w: [number, number]) => void;
  /** One row (a stage pinned to the top of a phone screen): play, the scrubber, the time and the speed; the view window is left out. */
  compact?: boolean;
}

export function Transport({ t, idx, onSeek, playing, onPlaying, speed, onSpeed, window: [i0, i1], onWindow, compact = false }: Props) {
  const n = t.length;
  const end = Math.min(i1, n - 1);
  const idxRef = useRef(idx);
  useEffect(() => { idxRef.current = idx; }, [idx]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const dt = n > 1 ? t[1] - t[0] : 0.1;
    let acc = 0;
    const tick = (now: number) => {
      // speed = simulated time units per second
      acc += ((now - last) / 1000) * speed;
      last = now;
      const steps = Math.floor(acc / dt);
      if (steps > 0) {
        acc -= steps * dt;
        let next = idxRef.current + steps;
        if (next >= n) next = 0;
        onSeek(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, n, t, onSeek]);

  const speedSelect = (
    <select aria-label="Playback speed" value={speed} onChange={(e) => onSpeed(Number(e.target.value))}>
      {[2, 5, 10, 20, 50, 100].map((s) => <option key={s} value={s}>{s}×</option>)}
    </select>
  );
  return (
    <div className="inline" style={compact ? { gap: 6, flexWrap: 'nowrap' } : { gap: 10 }}>
      <button className="btn primary" onClick={() => onPlaying(!playing)} style={compact ? { minWidth: 62, padding: '5px 8px' } : { minWidth: 70 }}>
        {playing ? 'Pause' : 'Play'}
      </button>
      <input type="range" min={0} max={n - 1} value={idx} onChange={(e) => onSeek(Number(e.target.value))}
        style={{ flex: 1, minWidth: compact ? 40 : 120, accentColor: 'var(--accent)' }} aria-label="Time" />
      <span className="num small" style={{ minWidth: compact ? 60 : 70, whiteSpace: 'nowrap' }}>t = {fmt(t[idx] ?? 0, 1)}</span>
      {compact ? speedSelect : <>
      <label className="chip">speed {speedSelect}</label>
      <span className="chip">view
        <DraftNumberInput aria-label="View from time" style={{ width: 64 }} value={fmt(t[i0] ?? 0, 1)} step={10}
          accept={(v) => v >= (t[0] ?? 0) && v <= (t[i1 - 2] ?? 0)} fix={(v) => v}
          onChange={(v) => onWindow([clampIdx(t, v, 0, i1 - 2), i1])} />
        –
        <DraftNumberInput aria-label="View to time" style={{ width: 64 }} value={fmt(t[end] ?? 0, 1)} step={10}
          accept={(v) => v >= (t[i0 + 2] ?? 0) && v <= (t[n - 1] ?? 0)} fix={(v) => v}
          onChange={(v) => onWindow([i0, clampIdx(t, v, i0 + 2, n - 1)])} />
      </span>
      <button className="btn small" onClick={() => onWindow([0, n - 1])}>all</button>
      </>}
    </div>
  );
}

function clampIdx(t: Float64Array, time: number, lo: number, hi: number): number {
  const dt = t.length > 1 ? t[1] - t[0] : 1;
  return Math.max(lo, Math.min(hi, Math.round((time - t[0]) / dt)));
}
