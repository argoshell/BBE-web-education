// What a lab page is showing: which view is on the workbench, which one (if any) is beside it, and which side panel
// (the guide or the parameters) is open. The views are named in the address (`v=modules` or `v=modules.portraits`),
// so a link can open a lab at the view it is about.

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { hashParam, setHashParam } from '../urlState';

/** Up to this width a lab page is one column and shows one thing at a time under the stage. */
export const LAB_NARROW = 900;
/** From this width up there is room for a second view beside the first. */
export const LAB_TWO = 1200;
/** From this width up the guide has a column of its own. */
export const LAB_RAIL = 1200;
/** With the guide's column open, a second view needs this width. */
export const LAB_TWO_RAIL = 1440;

const RAIL_KEY = 'lab-guide-hidden';
/** Whether the guide's column is open: folded once, it stays folded on the next visit and in the other labs. */
export function useRailOpen(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(RAIL_KEY) !== '1'; } catch { return true; } });
  const set = useCallback((o: boolean) => {
    setOpen(o);
    try { if (o) localStorage.removeItem(RAIL_KEY); else localStorage.setItem(RAIL_KEY, '1'); } catch { /* storage refused: the choice lasts for this visit */ }
  }, []);
  return [open, set];
}

/** True while the window is at most `px` wide. */
export function useMaxWidth(px: number): boolean {
  const q = `(max-width: ${px}px)`;
  return useSyncExternalStore(
    (cb) => { const m = window.matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia(q).matches,
    () => false,
  );
}

export interface LabLayout {
  view: string;
  /** A second view shown beside the first where there is room. */
  beside: string | null;
  side: string;
  /** On a narrow screen one thing shows at a time: a view or a side panel. */
  front: 'view' | 'side';
  /** Views and side panels opened so far (they stay mounted, so they keep what was set in them). */
  seen: string[];
  /** Put a view on the workbench: alone, or with another beside it. */
  show: (view: string, beside?: string | null) => void;
  /** The same, without taking the place of a side panel on a narrow screen (a guide moving to its next step). */
  prepare: (view: string, beside?: string | null) => void;
  /** Choose a view from the strip: what is beside it stays. */
  pick: (view: string) => void;
  setBeside: (view: string | null) => void;
  setSide: (side: string) => void;
}

interface Start { view: string; beside: string | null; side: string }

export function useLabLayout(page: string, viewIds: string[], start: Start, syncUrl = true): LabLayout {
  const [s, set] = useState(() => {
    const [v, b] = (syncUrl ? hashParam('v') ?? '' : '').split('.');
    const named = viewIds.includes(v);
    const view = named ? v : start.view;
    const beside = named ? (viewIds.includes(b) && b !== v ? b : null) : start.beside;
    return { view, beside, side: start.side, front: (named ? 'view' : 'side') as 'view' | 'side', seen: [view, beside, start.side].filter((x): x is string => !!x) };
  });
  // The address follows the views once the reader has chosen one (a lab opened plainly keeps a plain address)
  const chosen = useRef(false);
  useEffect(() => {
    if (syncUrl && chosen.current) setHashParam(page, 'v', s.beside ? `${s.view}.${s.beside}` : s.view);
  }, [page, syncUrl, s.view, s.beside]);
  const place = useCallback((view: string, beside: string | null | undefined, front: 'view' | 'keep') => {
    chosen.current = true;
    set((p) => {
      const b = beside === undefined ? (p.beside === view ? null : p.beside) : beside === view ? null : beside;
      const add = [view, b].filter((x): x is string => !!x && !p.seen.includes(x));
      return { ...p, view, beside: b, front: front === 'keep' ? p.front : front, seen: add.length ? [...p.seen, ...add] : p.seen };
    });
  }, []);
  const show = useCallback((view: string, beside: string | null = null) => place(view, beside, 'view'), [place]);
  const prepare = useCallback((view: string, beside: string | null = null) => place(view, beside, 'keep'), [place]);
  const pick = useCallback((view: string) => place(view, undefined, 'view'), [place]);
  const setBeside = useCallback((b: string | null) => {
    chosen.current = true;
    set((p) => ({ ...p, beside: b === p.view ? null : b, seen: b && !p.seen.includes(b) ? [...p.seen, b] : p.seen }));
  }, []);
  const setSide = useCallback((side: string) => set((p) => ({ ...p, side, front: 'side', seen: p.seen.includes(side) ? p.seen : [...p.seen, side] })), []);
  return { ...s, show, prepare, pick, setBeside, setSide };
}
