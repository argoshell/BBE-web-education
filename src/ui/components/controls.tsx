// Basic form controls: slider + number fields, selects.

import { useId, useState, type CSSProperties } from 'react';

interface NumberFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  title?: string;
  color?: string;
}

/** A labelled range slider with a synchronized number input (accepts values outside the slider range). */
export function NumberField({ label, value, min, max, step = 0.01, onChange, title, color }: NumberFieldProps) {
  // While typing, keep the raw text; otherwise show the current value
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? String(round(value));
  const id = useId();
  return (
    <div className="field" title={title ?? label}>
      <label htmlFor={id}>
        {color && <span className="swatch" style={{ background: color, marginRight: 4 }} />}
        {label}
      </label>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={Math.min(max, Math.max(min, value))}
        onChange={(e) => onChange(Number(e.target.value))} />
      <input id={id} type="number" step={step} value={text} className="num"
        onBlur={() => setDraft(null)}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(v)) onChange(v);
        }} />
    </div>
  );
}

function round(v: number): number {
  return Math.abs(v) >= 1000 ? Math.round(v) : Number(v.toPrecision(6));
}

interface DraftNumberProps {
  /** The current value, as a number or as the text to show for it. */
  value: number | string;
  onChange: (v: number) => void;
  /** Whether a typed value can be applied as it stands (default: any number). */
  accept?: (v: number) => boolean;
  /** Turns a typed value that is not acceptable into one that is, when the field is left (default: it is dropped). */
  fix?: (v: number) => number;
  min?: number;
  max?: number;
  step?: number;
  id?: string;
  style?: CSSProperties;
  'aria-label'?: string;
}

/**
 * A number input that keeps what is being typed until the field is left, and applies a typed value only
 * once it is acceptable. Applying and clamping on every keystroke rewrote the text under the cursor
 * (with a minimum of 2, typing 100 gave 200).
 */
export function DraftNumberInput({ value, onChange, accept = () => true, fix, ...rest }: DraftNumberProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const parse = (text: string) => (text.trim() === '' ? NaN : Number(text));
  const settle = () => {
    if (draft !== null && fix) {
      const v = parse(draft);
      if (Number.isFinite(v) && !accept(v)) onChange(fix(v));
    }
    setDraft(null);
  };
  return (
    <input type="number" className="num" value={draft ?? value} {...rest}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = parse(e.target.value);
        if (Number.isFinite(v) && accept(v)) onChange(v);
      }}
      onBlur={settle}
      onKeyDown={(e) => { if (e.key === 'Enter') settle(); }} />
  );
}

export function SelectField<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="field" style={{ gridTemplateColumns: '74px minmax(0, 1fr)' }}>
      <label htmlFor={id} title={label}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function IntField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = useId();
  return (
    <div className="field" style={{ gridTemplateColumns: '74px minmax(0, 1fr)' }}>
      <label htmlFor={id} title={label}>{label}</label>
      <DraftNumberInput id={id} min={min} max={max} step={1} value={value} onChange={onChange}
        accept={(v) => Number.isInteger(v) && v >= min && v <= max}
        fix={(v) => Math.max(min, Math.min(max, Math.round(v)))} />
    </div>
  );
}

export function CheckField({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="chip" style={{ fontSize: 12 }}>
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}
