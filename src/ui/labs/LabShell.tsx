// The frame of a lab page: a stage (the body and the time control) that stays in view, side panels beside it (a guide,
// the parameters), and a workbench of views, each named for the question it answers. One or two views show at a time;
// the strip of their names is the list of what the lab has. A view opened once stays mounted while hidden, so what was
// set in it is kept, but it does no work until it is shown again.

import { Activity, useEffect, useRef, type ReactNode } from 'react';
import { LAB_NARROW, LAB_TWO, useMaxWidth, type LabLayout } from './useLabLayout';
import './labs.css';

export interface LabView {
  id: string;
  /** Short name for the strip. */
  label: string;
  /** The question this view answers, shown under the strip. */
  question: string;
  node: ReactNode;
}

export interface LabSide { id: string; label: string; node: ReactNode }

interface Props {
  stage: ReactNode;
  sides: LabSide[];
  views: LabView[];
  layout: LabLayout;
  embedded?: boolean;
}

export function LabShell({ stage, sides, views, layout, embedded = false }: Props) {
  const narrow = useMaxWidth(LAB_NARROW);
  const roomForTwo = !useMaxWidth(LAB_TWO - 1);
  const beside = roomForTwo && layout.beside !== layout.view ? layout.beside : null;
  const sideFront = narrow && layout.front === 'side';
  const current = views.find((v) => v.id === layout.view) ?? views[0];
  const shown = (id: string) => !sideFront && (id === current.id || id === beside);

  // The chosen name stays in sight when the strip is wider than the screen
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = tabsRef.current, on = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (box && on) box.scrollTo({ left: on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2 });
  }, [layout.view, layout.side, layout.front, narrow]);

  const sidePanels = sides.filter((s) => layout.seen.includes(s.id) || s.id === layout.side).map((s) => (
    <Activity key={s.id} mode={s.id === layout.side && (!narrow || sideFront) ? 'visible' : 'hidden'}>
      <div className="lab-side-body" role="tabpanel" aria-label={s.label}>{s.node}</div>
    </Activity>
  ));
  const sideTabs = sides.map((s) => (
    <button key={s.id} role="tab" className="tab" aria-selected={s.id === layout.side && (!narrow || sideFront)} onClick={() => layout.setSide(s.id)}>{s.label}</button>
  ));
  const strip = (
    <div className="lab-strip">
      <div className="lab-tabs" ref={tabsRef} role="tablist" aria-label={narrow ? 'Guide, parameters and views' : 'Views'}>
        {narrow && sideTabs}
        {narrow && <span className="lab-tabs-rule" aria-hidden="true" />}
        {views.map((v) => (
          <button key={v.id} role="tab" className={v.id === beside ? 'tab also' : 'tab'} aria-selected={!sideFront && v.id === current.id} onClick={() => layout.pick(v.id)}>{v.label}</button>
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
    <div className={embedded ? 'lab embedded' : 'lab'}>
      <div className="lab-left">
        <div className="lab-stage">{stage}</div>
        {narrow ? strip : (
          <div className="card lab-side">
            <div className="lab-tabs" role="tablist" aria-label="Guide and parameters">{sideTabs}</div>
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
