// A lab's exercise as a guide beside the stage: one step at a time, with the numbered steps as its map. The page
// moves the workbench to the view a step needs when the step is opened.

import { useRef, type ReactNode } from 'react';
import { LAB_NARROW } from './useLabLayout';

export interface GuideStep { title: string; body: ReactNode }

interface Props {
  title: string;
  /** How long it takes, in a few words. */
  note: string;
  /** What the exercise is, shown with the first step. */
  intro: ReactNode;
  steps: GuideStep[];
  step: number;
  onStep: (k: number) => void;
  /** The work the exercise follows. */
  footer: ReactNode;
  /** The name of the view the open step works in, and how to bring it to the front. */
  viewName?: string;
  onShowView?: () => void;
}

export function Guide({ title, note, intro, steps, step, onStep, footer, viewName, onShowView }: Props) {
  const k = Math.min(Math.max(step, 0), steps.length - 1);
  const box = useRef<HTMLDivElement>(null);
  // A new step starts at its top: the guide scrolls inside its own panel, or on a phone with the page, under the stage
  const go = (i: number) => {
    onStep(i);
    const el = box.current;
    el?.closest('.lab-side')?.scrollTo({ top: 0 });
    if (!el || !window.matchMedia(`(max-width: ${LAB_NARROW}px)`).matches) return;
    const hidden = (el.closest('.lab')?.querySelector('.lab-left')?.getBoundingClientRect().height ?? 0) + 12 - el.getBoundingClientRect().top;
    if (hidden > 0) window.scrollBy(0, -hidden);
  };
  return (
    <div className="guide exercise" ref={box}>
      <h2>{title}</h2>
      <p className="muted small" style={{ margin: '2px 0 8px' }}>{note}</p>
      <nav className="guide-steps" aria-label="Steps">
        {steps.map((s, i) => (
          <button key={s.title} className="tab" aria-current={i === k ? 'step' : undefined} aria-label={`Step ${i + 1}: ${s.title}`} title={s.title} onClick={() => go(i)}>{i + 1}</button>
        ))}
      </nav>
      {k === 0 && intro}
      <h3>Step {k + 1} of {steps.length}: {steps[k].title}</h3>
      {/* keyed, so a step starts with its answer closed */}
      <div key={k}>{steps[k].body}</div>
      <div className="inline guide-nav">
        <button className="btn small" disabled={k === 0} onClick={() => go(k - 1)}>Back</button>
        <button className="btn small primary" disabled={k === steps.length - 1} onClick={() => go(k + 1)}>Next step</button>
        {viewName && onShowView && <button className="btn small" onClick={onShowView}>Go to {viewName}</button>}
      </div>
      {footer}
    </div>
  );
}
