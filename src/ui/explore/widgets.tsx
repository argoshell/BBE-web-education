// Building blocks for explorable explanations: scrubbable numbers in the prose, predict-then-reveal
// questions, press-and-hold buttons, inline actions, figures and asides.

import { useEffect, useRef, useState, type ReactNode } from 'react';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * A number in the text that the reader drags left/right (or changes with the arrow keys) to change a
 * value; everything that depends on it updates as they drag (Bret Victor's Tangle, Red Blob Games).
 */
export function Scrub({ value, onChange, min, max, step = 0.1, digits, color, label, unit = '' }: {
  value: number; onChange: (v: number) => void; min: number; max: number; step?: number; digits?: number;
  color?: string; label: string; unit?: string;
}) {
  const drag = useRef<{ x: number; v: number } | null>(null);
  const d = digits ?? Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const set = (v: number) => onChange(clamp(Math.round(v / step) * step, min, max));
  // The full range spans ~300 px of drag
  const perPx = (max - min) / 300;
  return (
    <span
      className="xp-scrub num" role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
      aria-valuetext={`${value.toFixed(d)}${unit}`} title={`Drag left or right to change ${label}`}
      style={color ? { color, borderColor: color } : undefined}
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); drag.current = { x: e.clientX, v: value }; }}
      onPointerMove={(e) => { if (drag.current) set(drag.current.v + (e.clientX - drag.current.x) * perPx); }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
      onKeyDown={(e) => {
        const k = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(value + step * k); }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); set(value - step * k); }
      }}
    >{value.toFixed(d)}{unit}</span>
  );
}

/** "Place your bets": the reader commits to an answer before the explanation is revealed. */
export function Predict({ question, options, children }: { question: ReactNode; options: { label: ReactNode; correct?: boolean }[]; children: ReactNode }) {
  const [choice, setChoice] = useState<number | null>(null);
  const right = choice !== null && options[choice].correct;
  return (
    <div className="xp-predict" role="group">
      <div className="xp-predict-q"><span className="xp-kicker">Predict</span> {question}</div>
      <div className="xp-predict-opts">
        {options.map((o, k) => (
          <button key={k} className={`btn${choice === k ? (o.correct ? ' xp-right' : ' xp-wrong') : ''}`} aria-pressed={choice === k} onClick={() => setChoice(k)}>{o.label}</button>
        ))}
      </div>
      {choice !== null && (
        <div className="xp-predict-a" aria-live="polite">
          <b>{right ? 'Yes.' : 'Not quite.'}</b> {children}
        </div>
      )}
    </div>
  );
}

/** A button that acts while held down (pointer or Space/Enter). */
export function HoldButton({ onHold, children, className = '' }: { onHold: (down: boolean) => void; children: ReactNode; className?: string }) {
  const [down, setDown] = useState(false);
  const set = (v: boolean) => { if (v !== down) { setDown(v); onHold(v); } };
  return (
    <button className={`btn xp-hold ${down ? 'xp-held' : ''} ${className}`} aria-pressed={down}
      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); set(true); }}
      onPointerUp={() => set(false)} onPointerCancel={() => set(false)} onLostPointerCapture={() => set(false)}
      onKeyDown={(e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); set(true); } }}
      onKeyUp={(e) => { if (e.key === ' ' || e.key === 'Enter') set(false); }}
      onBlur={() => set(false)}>
      {children}
    </button>
  );
}

/** An action written into the prose ("try making neuron 1 inhibit neuron 2"). */
export function Act({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return <button className="xp-act" onClick={onClick}>{children}</button>;
}

export function Figure({ children, caption, wide }: { children: ReactNode; caption?: ReactNode; wide?: boolean }) {
  return (
    <figure className={`xp-fig${wide ? ' wide' : ''}`}>
      {children}
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** Optional depth: collapsed by default so the main line of the argument stays short. */
export function Aside({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <details className="xp-aside">
      <summary>{title}</summary>
      <div className="xp-aside-body">{children}</div>
    </details>
  );
}

/** A colored math symbol, matching the color the same quantity has in the figures. */
export function Sym({ c, children }: { c?: string; children: ReactNode }) {
  return <span className="xp-sym" style={c ? { color: c } : undefined}>{children}</span>;
}

/** A goal for the reader, with a check mark once the widget reports it reached. */
export function Goal({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div className={`xp-goal${done ? ' done' : ''}`} aria-live="polite">
      <span className="xp-goal-mark" aria-hidden>{done ? '✓' : '○'}</span>
      <span>{children}</span>
    </div>
  );
}

/** Mount children only once they come near the viewport, so a long article doesn't analyse every figure on load. */
export function WhenNear({ minHeight, children }: { minHeight: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    const el = ref.current;
    if (near || !el) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return <div ref={ref} style={near ? undefined : { minHeight }}>{near && children}</div>;
}
