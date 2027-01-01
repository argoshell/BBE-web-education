// Equations that take part in the explanation: each term shows its value at this moment under its symbol, taken from
// the figure it stands in; choosing a term says what it is and draws a line to its place in the figure; and bars show the terms adding up.
// A derivation opens one line at a time.

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

export interface EqTerm {
  id: string;
  /** The term as written, sign included where it is part of the term (−y). */
  sym: ReactNode;
  /** The term read aloud. */
  say: string;
  /** Its value now. */
  value?: number;
  /** The color the same quantity has in the figure. */
  color?: string;
  /** What it is, shown when it is chosen. */
  about: ReactNode;
  /** Not in the equation of the step before. */
  isNew?: boolean;
}

const signed = (v: number, digits = 2) => { const s = Math.abs(v).toFixed(digits); return v < 0 && Number(s) !== 0 ? `−${s}` : s; };

/** Where a term is in the figure: a point (px) inside one of its elements. `bare`: without a ring, which would hide a small mark. */
export type Place = { el: Element | null; x: number; y: number; bare?: boolean } | null;

/** The picture and its equation: the frame a leader line is drawn across. */
export function EqFrame({ children }: { children: ReactNode }) { return <div className="xp-eqframe">{children}</div>; }

/**
 * An equation written as terms and the signs between them ('\n' starts a new line, set smaller if it is a definition, "where …"). The figure owns `pick`,
 * the term chosen (null for none), and says where each term is in its picture: a dotted line runs from the chosen
 * symbol to that place, where its value is tagged. Goes inside an `EqFrame` with the picture.
 */
export function LiveEquation({ items, label, pick, onPick, place, marked = 'new in this step' }: {
  items: (EqTerm | string)[]; label: string; pick: string | null; onPick: (id: string | null) => void; place?: (id: string) => Place;
  /** What the underlined terms (`isNew`) have in common, to finish "What is underlined is …". */
  marked?: string;
}) {
  const terms = items.filter((x): x is EqTerm => typeof x !== 'string'), chosen = terms.find((x) => x.id === pick);
  const root = useRef<HTMLDivElement>(null), line = useRef<SVGLineElement>(null), ring = useRef<SVGCircleElement>(null), tag = useRef<HTMLSpanElement>(null);
  const rows: (EqTerm | string)[][] = [[]];
  for (const x of items) if (x === '\n') rows.push([]); else rows[rows.length - 1].push(x);
  const fresh = terms.filter((x) => x.isNew).length;
  // Drawn straight into the elements after every render: the figure moves many times a second
  useLayoutEffect(() => {
    const frame = root.current?.closest('.xp-eqframe'), from = root.current?.querySelector('[aria-pressed="true"]'), to = pick && place ? place(pick) : null;
    const on = !!(frame && from && to?.el);
    for (const e of [line.current, ring.current, tag.current]) if (e) e.style.visibility = on ? 'visible' : 'hidden';
    if (ring.current && to?.bare) ring.current.style.visibility = 'hidden';
    if (!on || !line.current || !ring.current || !tag.current) return;
    const f = frame.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to!.el!.getBoundingClientRect();
    const x = b.left - f.left + to!.x, y = b.top - f.top + to!.y;
    line.current.setAttribute('x1', String(a.left - f.left + a.width / 2)); line.current.setAttribute('y1', String(a.top - f.top));
    line.current.setAttribute('x2', String(x)); line.current.setAttribute('y2', String(y + 6));
    ring.current.setAttribute('cx', String(x)); ring.current.setAttribute('cy', String(y));
    const w = tag.current.offsetWidth, right = x + 14 + w <= f.width;
    tag.current.style.left = `${right ? x + 14 : Math.max(0, x - 14 - w)}px`; tag.current.style.top = `${Math.max(0, y - 28)}px`;
  });
  const next = () => onPick(terms[(terms.findIndex((x) => x.id === pick) + 1) % terms.length].id);
  const term = (x: EqTerm) => (
    <button key={x.id} className={`xp-leq-term${x.isNew ? ' new' : ''}`} aria-pressed={pick === x.id} onClick={() => onPick(pick === x.id ? null : x.id)}
      aria-label={`${x.say}${x.value === undefined ? '' : `, now ${signed(x.value)}`}${x.isNew ? `, ${marked}` : ''}`} style={{ '--term': x.color ?? 'var(--text-primary)' } as React.CSSProperties}>
      <span className="xp-leq-sym">{x.sym}</span>
      <span className="xp-leq-val num">{x.value === undefined ? '\u00a0' : signed(x.value)}</span>
    </button>
  );
  return (
    <div className="xp-leq" ref={root}>
      <svg className="xp-leader" aria-hidden style={{ color: chosen?.color ?? 'var(--text-primary)' }}>
        <line ref={line} stroke="currentColor" strokeWidth={1.75} strokeDasharray="2 4" /><circle ref={ring} r={6} fill="none" stroke="currentColor" strokeWidth={2} />
      </svg>
      <span className="xp-leader-tag num" ref={tag} aria-hidden style={{ borderColor: chosen?.color ?? 'var(--text-primary)' }}>{chosen && <>{chosen.sym}{chosen.value !== undefined && <b>{signed(chosen.value)}</b>}</>}</span>
      <div role="group" aria-label={`Equation: ${label}`}>
        {rows.map((r, k) => <div key={k} className={`xp-leq-row${typeof r[0] === 'string' && r[0].startsWith('where') ? ' def' : ''}`}>{r.map((x, i) => (typeof x === 'string' ? <span key={i} className="xp-leq-op" aria-hidden>{x}</span> : term(x)))}</div>)}
      </div>
      <p className="xp-leq-about" aria-live="polite">
        {chosen ? chosen.about : <span className="muted">Choose a symbol to see what it is and where it is in the figure.{fresh > 0 && ` What is underlined is ${marked}.`}</span>}
      </p>
      <div className="xp-leq-step"><button className="btn small" onClick={next}>{chosen ? 'Next symbol' : 'Go through the symbols'}</button></div>
    </div>
  );
}

/** The terms of a sum as bars from a shared zero, and their total. */
export function Balance({ rows, total, max }: { rows: { label: ReactNode; value: number; color: string }[]; total: { label: ReactNode; value: number; color: string }; max: number }) {
  const bar = (r: { label: ReactNode; value: number; color: string }, k: number, sum = false) => {
    const half = (50 * Math.min(max, Math.abs(r.value))) / max;
    return (
      <div key={k} className={`xp-bal-row${sum ? ' sum' : ''}`}>
        <span className="xp-bal-label">{r.label}</span>
        <span className="xp-bal-track"><span style={{ background: r.color, width: `${half}%`, left: r.value < 0 ? `${50 - half}%` : '50%' }} /></span>
        <span className="num">{signed(r.value)}</span>
      </div>
    );
  };
  return <div className="xp-bal">{rows.map((r, k) => bar(r, k))}{bar(total, rows.length, true)}</div>;
}

/** A short derivation, one line at a time: what is done, and the line it gives. */
export function Derivation({ lines }: { lines: { math: ReactNode; why: ReactNode }[] }) {
  const [shown, setShown] = useState(1);
  return (
    <div className="xp-deriv">
      <ol aria-live="polite">
        {lines.slice(0, shown).map((l, k) => <li key={k}><div className="xp-deriv-why">{l.why}</div><div className="xp-deriv-math">{l.math}</div></li>)}
      </ol>
      {shown < lines.length
        ? <button className="btn small" onClick={() => setShown(shown + 1)}>Next line ({shown} of {lines.length})</button>
        : <button className="btn small" onClick={() => setShown(1)}>Start again</button>}
    </div>
  );
}
