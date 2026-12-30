// The frame of a lab page: a stage (the body and the time control) that stays in view, side panels (a guide, the
// parameters), and a workbench of views, each named for the question it answers. One or two views show at a time;
// the strip of their names is the list of what the lab has. A view opened once stays mounted while hidden, so what was
// set in it is kept, but it does no work until it is shown again.
// Where there is room the guide has a column of its own (the rail) that stays put whatever else is open and can be
// folded away. On a phone one row under the stage holds the side panels and the open view, with a menu of all views.

import { Activity, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { LAB_NARROW, LAB_RAIL, LAB_TWO, LAB_TWO_RAIL, useMaxWidth, useRailOpen, type LabLayout } from './useLabLayout';
import './labs.css';

export interface LabView {
  id: string;
  /** Short name for the strip. */
  label: string;
  /** The question this view answers, shown under the strip. */
  question: string;
  node: ReactNode;
}

export interface LabSide {
  id: string;
  label: string;
  node: ReactNode;
  /** Takes the column of its own where there is room (the guide). */
  rail?: boolean;
}

interface Props {
  stage: ReactNode;
  sides: LabSide[];
  views: LabView[];
  layout: LabLayout;
  embedded?: boolean;
}

export function LabShell({ stage, sides, views, layout, embedded = false }: Props) {
  const narrow = useMaxWidth(LAB_NARROW);
  const wide = !useMaxWidth(LAB_RAIL - 1), veryWide = !useMaxWidth(LAB_TWO_RAIL - 1), roomBeside = !useMaxWidth(LAB_TWO - 1);
  const [railOpen, setRailOpen] = useRailOpen();
  const railSide = wide ? sides.find((s) => s.rail) : undefined;
  const rail = railSide && railOpen ? railSide : undefined;
  const panels = sides.filter((s) => s !== railSide);
  const side = panels.some((s) => s.id === layout.side) ? layout.side : panels[0]?.id;
  const roomForTwo = rail ? veryWide : roomBeside;
  const beside = roomForTwo && layout.beside !== layout.view ? layout.beside : null;
  const sideFront = narrow && layout.front === 'side';
  const current = views.find((v) => v.id === layout.view) ?? views[0];
  const shown = (id: string) => !sideFront && (id === current.id || id === beside);
  const labRef = useRef<HTMLDivElement>(null);
  useKeptScroll(labRef, narrow, sideFront ? `side:${side}` : `view:${current.id}`);

  const sidePanels = panels.filter((s) => layout.seen.includes(s.id) || s.id === side).map((s) => (
    <Activity key={s.id} mode={s.id === side && (!narrow || sideFront) ? 'visible' : 'hidden'}>
      <div className="lab-side-body" role={panels.length > 1 || narrow ? 'tabpanel' : 'group'} aria-label={s.label}>{s.node}</div>
    </Activity>
  ));
  const sideTabs = panels.map((s) => (
    <button key={s.id} role="tab" className="tab" aria-selected={s.id === side && (!narrow || sideFront)} onClick={() => layout.setSide(s.id)}>{s.label}</button>
  ));
  const strip = narrow ? (
    <div className="lab-strip">
      <div className="lab-tabs" role="tablist" aria-label="Guide and parameters">{sideTabs}</div>
      <ViewMenu views={views} current={current} front={!sideFront} onPick={layout.pick} />
    </div>
  ) : (
    <div className="lab-strip">
      {railSide && !rail && <button className="btn small" onClick={() => setRailOpen(true)}>Show {railSide.label.toLowerCase()}</button>}
      <div className="lab-tabs" role="tablist" aria-label="Views">
        {views.map((v) => (
          <button key={v.id} role="tab" className={v.id === beside ? 'tab also' : 'tab'} aria-selected={v.id === current.id} onClick={() => layout.pick(v.id)}>{v.label}</button>
        ))}
      </div>
      {roomForTwo && (
        <label className="chip nowrap">beside it
          <select value={beside ?? ''} onChange={(e) => layout.setBeside(e.target.value || null)}>
            <option value="">nothing</option>
            {views.filter((v) => v.id !== current.id).map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
      )}
    </div>
  );

  return (
    <div className={`lab${rail ? ' railed' : ''}${embedded ? ' embedded' : ''}`} ref={labRef}>
      {rail && (
        <section className="card lab-side lab-rail" aria-label={rail.label}>
          <button className="btn small lab-rail-hide" onClick={() => setRailOpen(false)}>Hide {rail.label.toLowerCase()}</button>
          {rail.node}
        </section>
      )}
      <div className="lab-left">
        <div className="lab-stage">{stage}</div>
        {narrow ? strip : (
          <div className="card lab-side">
            {panels.length > 1 && <div className="lab-tabs" role="tablist" aria-label={panels.map((s) => s.label).join(', ')}>{sideTabs}</div>}
            {sidePanels}
          </div>
        )}
      </div>
      <div className="lab-bench">
        {!narrow && strip}
        {narrow && <div className="card lab-side" style={sideFront ? undefined : { display: 'none' }}>{sidePanels}</div>}
        {!sideFront && <p className="lab-question">{current.question}{beside && <> <span className="muted">Beside it: {views.find((v) => v.id === beside)?.question}</span></>}</p>}
        <div className={beside ? 'lab-views two' : 'lab-views'}>
          {views.filter((v) => layout.seen.includes(v.id) || shown(v.id)).map((v) => (
            <Activity key={v.id} mode={shown(v.id) ? 'visible' : 'hidden'}>
              <div className="lab-view" data-on={shown(v.id) ? '' : undefined} role="tabpanel" aria-label={v.label}>{v.node}</div>
            </Activity>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The open view's name and a menu of all the views, each with its question (a phone has no room for a strip of names). */
function ViewMenu({ views, current, front, onPick }: { views: LabView[]; current: LabView; front: boolean; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus(); } };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div className="lab-menu" ref={box}>
      {/* From a side panel the name goes straight back to the view; the arrow always opens the list */}
      <button className="tab lab-menu-name" aria-current={front ? 'page' : undefined} onClick={() => { if (front) setOpen(!open); else { setOpen(false); onPick(current.id); } }}>{current.label}</button>
      <button className="tab lab-menu-arrow" ref={toggle} aria-expanded={open} aria-label="All views" onClick={() => setOpen(!open)}><span aria-hidden="true">▾</span></button>
      {open && (
        <ul className="lab-menu-list" aria-label="Views">
          {views.map((v) => (
            <li key={v.id}>
              <button aria-current={front && v.id === current.id ? 'page' : undefined} onClick={() => { setOpen(false); onPick(v.id); }}>
                <b>{v.label}</b><span>{v.question}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Where one thing shows at a time, each keeps its own place on the page: back in the guide, the reader is where they left it. */
function useKeptScroll(lab: RefObject<HTMLDivElement | null>, on: boolean, key: string) {
  const places = useRef<Record<string, number>>({}), now = useRef(key);
  useEffect(() => {
    if (!on) return;
    const save = () => { places.current[now.current] = window.scrollY; };
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [on]);
  useLayoutEffect(() => {
    if (now.current === key) return;
    now.current = key;
    if (!on || !lab.current) return;
    // Something not opened before starts at its top, just under the stage
    const top = lab.current.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, places.current[key] ?? Math.min(window.scrollY, top));
  }, [lab, on, key]);
}
