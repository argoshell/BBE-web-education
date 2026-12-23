// Building blocks for explorable explanations: scrubbable numbers in the prose, predict-then-reveal
// questions, press-and-hold buttons, inline actions, figures and asides.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { explorableIdFromHash, recordGoal } from './progress';
import { reducedMotion } from './useLive';

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * A number in the text the reader can change (Bret Victor's Tangle, Red Blob Games). With a mouse, drag it left
 * or right; tap or click it to open a slider with − and + buttons (the way to change it on a touch screen, where a
 * sideways drag would fight with scrolling); arrow keys work when it has focus. Everything that depends on it updates.
 */
export function Scrub({ value, onChange, min, max, step = 0.1, digits, color, label, unit = '' }: {
  value: number; onChange: (v: number) => void; min: number; max: number; step?: number; digits?: number;
  color?: string; label: string; unit?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; v: number; moved: boolean; mouse: boolean } | null>(null);
  const [open, setOpen] = useState<{ left: number; top: number } | null>(null);
  const d = digits ?? Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
  const set = (v: number) => onChange(clamp(Math.round(v / step) * step, min, max));
  // The full range spans ~300 px of drag
  const perPx = (max - min) / 300;
  const place = () => {
    const r = ref.current!.getBoundingClientRect(), W = 280;
    // Below the number, or above it when there isn't room below
    const H = pop.current?.offsetHeight ?? 110;
    const top = r.bottom + 8 + H <= window.innerHeight - 8 ? r.bottom + 8 : Math.max(8, r.top - 8 - H);
    return { left: clamp(r.left + r.width / 2 - W / 2, 8, window.innerWidth - W - 8), top, gone: r.bottom < 0 || r.top > window.innerHeight };
  };
  const toggle = () => { if (open) setOpen(null); else { const { left, top } = place(); setOpen({ left, top }); } };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { const t = e.target as Node; if (!pop.current?.contains(t) && !ref.current?.contains(t)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(null); ref.current?.focus(); } };
    // Follow the number when the page scrolls or reflows (figures resize as values change); close once it's off screen
    const follow = () => { const q = place(); if (q.gone) setOpen(null); else setOpen((o) => (o && (o.left !== q.left || o.top !== q.top) ? { left: q.left, top: q.top } : o)); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    window.addEventListener('scroll', follow, { passive: true });
    window.addEventListener('resize', follow);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); window.removeEventListener('scroll', follow); window.removeEventListener('resize', follow); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open !== null]);
  const text = `${value.toFixed(d)}${unit}`;
  return (
    <>
      <span
        ref={ref} className={`xp-scrub num${open ? ' open' : ''}`} role="slider" tabIndex={0} aria-label={label} aria-valuemin={min} aria-valuemax={max} aria-valuenow={value}
        aria-valuetext={text} aria-haspopup="dialog" aria-expanded={!!open} title={`Drag, or click for a slider, to change ${label}`}
        style={color ? { color, borderColor: color } : undefined}
        onPointerDown={(e) => {
          const mouse = e.pointerType === 'mouse' || e.pointerType === 'pen';
          drag.current = { x: e.clientX, y: e.clientY, v: value, moved: false, mouse };
          // Only a mouse drags; on touch, leave the gesture to scrolling and treat a tap as "open the slider"
          if (mouse) { e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId); }
        }}
        onPointerMove={(e) => {
          const g = drag.current; if (!g) return;
          if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 4) g.moved = true;
          if (g.mouse && g.moved) set(g.v + (e.clientX - g.x) * perPx);
        }}
        onPointerUp={() => { const g = drag.current; drag.current = null; if (g && !g.moved) toggle(); }}
        onPointerCancel={() => { drag.current = null; }}
        onKeyDown={(e) => {
          const k = e.shiftKey ? 10 : 1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); set(value + step * k); }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); set(value - step * k); }
          if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
        }}
      >{text}</span>
      {open && createPortal(
        <div ref={pop} className="xp-pop" role="dialog" aria-label={`Change ${label}`} style={{ left: open.left, top: open.top }}>
          <div className="xp-pop-head"><span>{label}</span><b className="num">{text}</b></div>
          <div className="xp-pop-row">
            <button className="btn" aria-label={`Decrease ${label}`} onClick={() => set(value - step)}>−</button>
            <input type="range" min={min} max={max} step={step} value={value} aria-label={label} autoFocus
              onChange={(e) => set(Number(e.target.value))} style={color ? { accentColor: color } : undefined} />
            <button className="btn" aria-label={`Increase ${label}`} onClick={() => set(value + step)}>+</button>
          </div>
          <div className="xp-pop-range num"><span>{min}</span><span>{max}</span></div>
        </div>, document.body)}
    </>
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

/**
 * A goal for the reader, with a check mark once the widget reports it reached (it stays checked), and an optional hint to
 * reveal. Give it an `id` when its text changes with the figure: it is remembered by its text otherwise.
 */
export function Goal({ done, id, hint, children }: { done: boolean; id?: string; hint?: ReactNode; children: ReactNode }) {
  const [showHint, setShowHint] = useState(false);
  const [met, setMet] = useState(done);
  if (done && !met) setMet(true);
  // Remembered in this browser for the home page's map
  const text = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const page = explorableIdFromHash(location.hash), goal = id ?? text.current?.textContent?.trim();
    if (page && goal) recordGoal(page, goal, met);
  }, [met, id]);
  return (
    <div className={`xp-goal${met ? ' done' : ''}`} aria-live="polite">
      <span className="xp-goal-mark" aria-hidden>{met ? '✓' : '○'}</span>
      <span>
        <span ref={text}>{children}</span>
        {hint && !met && !showHint && <> <button className="xp-hint-btn" onClick={() => setShowHint(true)}>Hint</button></>}
        {hint && showHint && <span className="xp-hint">{hint}</span>}
      </span>
    </div>
  );
}

/** Stands in for a figure while its background job runs, and says so if the job fails. */
export function Pending({ job, height, children = 'Running…' }: { job?: { error?: string }; height: number; children?: ReactNode }) {
  return <div className="xp-pending" style={{ height }} role="status">{job?.error ? 'This calculation failed. Reload the page to try again.' : children}</div>;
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

/** A footnote mark that scrolls to its note (buttons, not #links, because the URL hash is the router). */
export function FnRef({ id, n }: { id: string; n: number }) {
  return <button className="xp-fn" id={`fnref-${id}`} aria-label={`Footnote ${n}`} onClick={() => document.getElementById(`fn-${id}`)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' })}>{n}</button>;
}

export function FnText({ id, n, children }: { id: string; n: number; children: ReactNode }) {
  return (
    <p id={`fn-${id}`} style={{ margin: '4px 0' }}>
      {n}. {children}{' '}
      <button className="xp-fn" style={{ verticalAlign: 'baseline' }} aria-label="Back to the text" onClick={() => document.getElementById(`fnref-${id}`)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'center' })}>↩</button>
    </p>
  );
}
