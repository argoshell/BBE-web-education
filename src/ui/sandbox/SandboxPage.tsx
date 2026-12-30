// The sandbox: write a model as a few lines of mathematics (or open one from the library, or bring in a circuit) and
// analyze it with the tools of dynamical systems. The page is a lab frame: the run on a stage that stays in view,
// the model's text, its parameters and a guide beside it, and a workbench of views named for the questions they answer.

import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_ENTRY, entryById, library, libraryGroups } from '../../sim/sandbox/library';
import type { ViewId } from '../../sim/sandbox/library/types';
import { writeValues } from '../../sim/sandbox/rewrite';
import { startOf } from '../../sim/sandbox/run';
import { useCanvas } from '../hooks/useCanvas';
import { useJob } from '../hooks/useJob';
import { LabShell, type LabSide, type LabView } from '../labs/LabShell';
import { LAB_NARROW, useLabLayout, useMaxWidth } from '../labs/useLabLayout';
import { fmt } from '../plot';
import { useTheme } from '../theme';
import { hashParam, parseHash, setHashParam, writeHash } from '../urlState';
import { BasinsView } from './BasinsView';
import { BifurcationView } from './BifurcationView';
import { ChaosView } from './ChaosView';
import { EquilibriaView } from './EquilibriaView';
import { GuidePanel } from './GuidePanel';
import { ModelPanel } from './ModelPanel';
import { ParamsPanel } from './ParamsPanel';
import { PortraitView } from './PortraitView';
import { RhythmView } from './RhythmView';
import { RunEnd, SeriesView } from './SeriesView';
import { BLANK, boxOf, entryState, seedsOf, stateFromUrl, tidy, tryCompile, type SandboxState, type Sb } from './state';
import { VIEW_IDS, VIEWS } from './views';
import './sandbox.css';
import '../labs/labs.css';

const PAGE = 'sandbox';

function initialState(): SandboxState {
  return stateFromUrl(parseHash().state) ?? entryState(entryById(hashParam('m') ?? undefined) ?? entryById(DEFAULT_ENTRY) ?? library[0]);
}

const pristine = (s: SandboxState) => { const e = entryById(s.lib); return e && e.text === s.text && !Object.keys(s.over).length && !Object.keys(s.x0).length && s.seed === 1 ? e : undefined; };

export function SandboxPage() {
  const theme = useTheme();
  const [state, setState] = useState(initialState);
  const [draft, setDraft] = useState(state.text);
  const [first] = useState(() => tryCompile(state.text));
  const [good, setGood] = useState(() => (first.model ? { text: state.text, model: first.model } : null));
  const [error, setError] = useState(first.error ?? null);
  // A new model (not an edit of the one open) starts the views afresh
  const [gen, setGen] = useState(0);
  const [curRaw, setCur] = useState(1e9);
  const [step, setStep] = useState(0);
  const timer = useRef(0);
  const entry = entryById(state.lib);
  const start0 = entry?.open?.view ?? 'series';
  const layout = useLabLayout(PAGE, VIEW_IDS, { view: start0, beside: start0 === 'portrait' ? 'series' : 'portrait', side: 'model' });

  const apply = (text: string) => {
    const r = tryCompile(text);
    setError(r.error ?? null);
    if (r.model) { setGood({ text, model: r.model }); setState((s) => (s.text === text ? s : { ...s, text })); }
    return !!r.model;
  };
  const edit = (text: string) => { setDraft(text); clearTimeout(timer.current); timer.current = window.setTimeout(() => apply(text), 350); };
  const open = (s: SandboxState, view?: ViewId) => {
    clearTimeout(timer.current);
    setDraft(s.text); setState(s); setGen((g) => g + 1); setCur(1e9);
    const r = tryCompile(s.text);
    setError(r.error ?? null);
    if (r.model) setGood({ text: s.text, model: r.model });
    if (view) layout.prepare(view, view === 'portrait' ? 'series' : 'portrait');
  };
  /** Open a library entry on the view it names, or on the views an address asks for (`view.beside`). */
  const loadEntry = (id: string | null, at?: string) => {
    const e = entryById(id ?? undefined), [v, b] = (at ?? '').split('.'), known = (x: string | undefined): x is ViewId => VIEW_IDS.includes(x as ViewId);
    if (e && !known(v)) { open(entryState(e), e.open?.view ?? 'series'); return; }
    if (e) open(entryState(e));
    if (known(v)) layout.show(v, known(b) && b !== v ? b : null);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  // The address: a library entry untouched is named by its id, anything else carries its text
  const calm = pristine(state);
  useEffect(() => {
    if (calm) { setHashParam(PAGE, 's', null); setHashParam(PAGE, 'm', calm.id === DEFAULT_ENTRY ? null : calm.id); return; }
    setHashParam(PAGE, 'm', null);
    const s: Partial<SandboxState> = { text: state.text };
    if (Object.keys(state.over).length) s.over = state.over;
    if (Object.keys(state.x0).length) s.x0 = state.x0;
    if (state.seed !== 1) s.seed = state.seed;
    if (state.lib) s.lib = state.lib;
    return writeHash(PAGE, s);
  }, [state, calm]);
  // A link to another library entry, followed while the page is open
  const libNow = useRef(state.lib);
  useEffect(() => { libNow.current = calm?.id; }, [calm]);
  const loadRef = useRef(loadEntry);
  useEffect(() => { loadRef.current = loadEntry; });
  useEffect(() => {
    // (A link to this page from this page does not start it again, unless it carries a whole state)
    const onHash = () => {
      if (parseHash().page !== PAGE) return;
      const m = hashParam('m'), at = hashParam('v') ?? undefined;
      if (m && m !== libNow.current && entryById(m)) loadRef.current(m, at); else if (at) loadRef.current(null, at);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const model = good?.model ?? null, text = good?.text ?? '';
  const p = useMemo(() => {
    if (!model) return [];
    const out = Array.from(model.p0);
    for (const [name, v] of Object.entries(state.over)) { const k = model.indexOfParam(name); if (k >= 0 && !model.params[k].structural) out[k] = v; }
    return out;
  }, [model, state.over]);
  const ref = useMemo(() => ({ text, p }), [text, p]);
  const x0 = useMemo(() => {
    if (!model) return null;
    const a = model.states.map((s) => (s in state.x0 ? state.x0[s] : null));
    return a.some((v) => v !== null) ? a : null;
  }, [model, state.x0]);
  const start = useMemo(() => (model ? startOf(model, p, x0 ? x0.map((v) => v ?? NaN) : null, state.seed) : new Float64Array(0)), [model, p, x0, state.seed]);
  const runArgs = useMemo(() => (model ? { ...ref, x0, seed: state.seed } : null), [model, ref, x0, state.seed]);
  const runJob = useJob('sandbox.run', runArgs);
  const run = model && runJob.value && runJob.value.states.length === model.states.length && runJob.value.aux.length === model.aux.length ? runJob.value : null;
  const cur = run ? Math.max(0, Math.min(curRaw, run.t.length - 1)) : 0;
  const tNow = model && !model.autonomous && run ? run.t[cur] : 0;
  const xNow = useMemo(() => (run ? Float64Array.from(run.states, (s) => s[cur]) : start), [run, cur, start]);
  const seeds = useMemo(() => seedsOf(run, start), [run, start]);
  const box = useMemo(() => boxOf(run, start), [run, start]);
  const eqArgs = useMemo(() => (model && run ? { ...ref, starts: seeds, box, t: tNow } : null), [model, run, ref, seeds, box, tNow]);
  const eqJob = useJob('sandbox.equilibria', eqArgs);
  const eq = useMemo(() => (model && eqJob.value && eqJob.value.every((e) => e.x.length === model.states.length && e.aux.length === model.aux.length) ? eqJob.value : null), [model, eqJob.value]);
  const names = useMemo(() => (model ? [...model.states, ...model.aux] : []), [model]);
  const scale = useMemo(() => (run ? run.states.map((a) => { let m = 0; for (let k = 0; k < a.length; k++) { const v = Math.abs(a[k]); if (v > m) m = v; } return m; }) : []), [run]);

  const setParam = (name: string, v: number | null) => setState((s) => {
    const over = { ...s.over }, k = model?.indexOfParam(name) ?? -1;
    if (v === null || !Number.isFinite(v) || (k >= 0 && model!.p0[k] === v)) delete over[name]; else over[name] = v;
    return { ...s, over };
  });
  const setStart = (x: Record<string, number> | null) => { setState((s) => ({ ...s, x0: x ? { ...s.x0, ...x } : {} })); setCur(1e9); };
  const narrow = useMaxWidth(LAB_NARROW);

  const { boxRef: overBox, canvasRef: overCanvas } = useCanvas(narrow ? 64 : 92, (ctx, w, h) => {
    if (!run || !model) return;
    const len = run.t.length, t0 = run.t[0], t1 = Math.max(run.t[len - 1], t0 + 1e-9), X = (t: number) => 4 + ((w - 8) * (t - t0)) / (t1 - t0);
    run.states.slice(0, 8).forEach((s, i) => {
      // Each state on its own scale
      let lo = Infinity, hi = -Infinity;
      for (const v of s) if (Math.abs(v) < 1e9) { if (v < lo) lo = v; if (v > hi) hi = v; }
      const d = hi - lo || 1;
      ctx.strokeStyle = theme.series[i]; ctx.lineWidth = 1.25; ctx.beginPath();
      const stride = Math.max(1, Math.floor(len / (2 * w)));
      for (let k = 0; k < len; k += stride) { const y = h - 5 - ((h - 10) * (s[k] - lo)) / d; if (k === 0) ctx.moveTo(X(run.t[k]), y); else ctx.lineTo(X(run.t[k]), y); }
      ctx.stroke();
    });
    const x = Math.round(X(run.t[cur])) + 0.5;
    ctx.strokeStyle = theme.text; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }, [run, cur, theme, model]);
  const seek = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!run || (e.type === 'pointermove' && !e.buttons)) return;
    const r = e.currentTarget.getBoundingClientRect(), frac = (e.clientX - r.left - 4) / Math.max(1, r.width - 8);
    setCur(Math.max(0, Math.min(run.t.length - 1, Math.round(frac * (run.t.length - 1)))));
  };

  const picker = (
    <select className="lab-preset sb-picker" aria-label="Open a model from the library" value="" onChange={(e) => { if (e.target.value === '__new') open({ text: BLANK, over: {}, x0: {}, seed: 1 }, 'series'); else if (e.target.value) loadEntry(e.target.value); }}>
      <option value="">Open a model…</option>
      <option value="__new">A new model of your own</option>
      {libraryGroups.map((g) => {
        const es = library.filter((e) => e.group === g.id);
        return es.length ? <optgroup key={g.id} label={g.label}>{es.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}</optgroup> : null;
      })}
    </select>
  );

  if (!model) {
    // Nothing has compiled yet (a link with a broken text): only the editor can be shown
    return (
      <div className="sb-broken">
        <div className="card">
          <div className="card-head"><h2>Sandbox</h2><div className="spacer" />{picker}</div>
          <ModelPanel draft={draft} onEdit={edit} error={error} model={null} state={state} onText={(t) => open({ text: t, over: {}, x0: {}, seed: 1 })} onBake={null} />
        </div>
      </div>
    );
  }

  const unit = model.kind === 'map' ? 'step' : 't';
  const sb: Sb = {
    model, ref, p, x0, start, seed: state.seed, run, pending: runJob.pending, cur, setCur, tNow, xNow, names, scale,
    color: (i) => theme.series[i] ?? theme.mutedMark, setParam, setStart, entry, eq, eqPending: eqJob.pending, seeds, box,
    show: (v) => layout.show(v, layout.beside === v ? null : layout.beside), theme,
  };
  const changed = Object.keys(state.over).filter((k) => model.indexOfParam(k) >= 0);
  const bake = changed.length ? () => {
    const r = writeValues(text, state.over);
    if (!r) return 'Could not write the values into this text';
    clearTimeout(timer.current);
    const kept = Object.fromEntries(Object.entries(state.over).filter(([k]) => r.left.includes(k)));
    setDraft(r.text); setState((s) => ({ ...s, text: r.text, over: kept }));
    const c = tryCompile(r.text);
    if (c.model) setGood({ text: r.text, model: c.model });
    return r.left.length ? `${r.left.length} could not be written (they are made by a rule)` : '';
  } : null;

  const stage = (
    <div className="card">
      <div className="card-head">
        <h2>Sandbox</h2>
        <div className="spacer" />
        {picker}
      </div>
      <p className="sb-title"><b>{model.title || 'Untitled model'}</b></p>
      <p className="small secondary num lab-stage-stats">
        {model.states.length} state{model.states.length === 1 ? '' : 's'} · {model.kind === 'flow' ? `a flow, ${model.settings.method === 'rk4' ? 'RK4' : 'Euler'} steps of ${fmt(model.settings.step, 5)}` : 'a map'}
        {run && <> · {unit} = <b>{fmt(run.t[cur], 3)}</b> of {fmt(run.tFinal, 3)}</>}
      </p>
      <div ref={overBox} className="canvas-box" style={{ height: narrow ? 64 : 92 }}>
        <canvas ref={overCanvas} role="img" aria-label="The run: every state against time, each on its own scale" style={{ touchAction: 'pan-y', cursor: 'ew-resize' }} onPointerDown={seek} onPointerMove={seek} />
      </div>
      <p className="small muted sb-stage-note">
        {model.states.slice(0, 4).map((s, i) => <span key={s} className="chip" style={{ marginRight: 8 }}><span className="swatch" style={{ background: theme.series[i] }} />{s} <span className="num">{run ? fmt(tidy(run.states[i][cur], scale[i]), 3) : '—'}</span></span>)}
        {model.states.length > 4 && '… '}
        {/* In place of the hint, so that the card keeps its height while the text is being typed */}
        {error ? <span className="error">The text has an error (see Model): this is the last version that worked.</span>
          : !narrow && 'The run, each state on its own scale; drag to move the time marker.'}
      </p>
      <RunEnd sb={sb} />
    </div>
  );

  const sides: LabSide[] = [
    { id: 'model', label: 'Model', node: <ModelPanel draft={draft} onEdit={edit} error={error} model={model} state={state} onText={(t) => open({ text: t, over: {}, x0: {}, seed: 1 }, 'series')} onBake={bake} /> },
    { id: 'params', label: 'Parameters', node: <ParamsPanel sb={sb} state={state} onState={setState} /> },
    { id: 'guide', label: 'Guide', rail: true, node: (
      <GuidePanel entry={entry} edited={!!entry && entry.text !== state.text} step={step} onStep={setStep} onShow={(v) => layout.show(v, layout.beside === v ? null : layout.beside)}
        onPrepare={(v) => layout.prepare(v, layout.beside === v ? null : layout.beside)} onLoad={(id) => loadEntry(id)} has={(id) => !!entryById(id)} />
    ) },
  ];
  const node = (id: ViewId) => {
    switch (id) {
      case 'series': return <SeriesView key={gen} sb={sb} />;
      case 'portrait': return <PortraitView key={gen} sb={sb} />;
      case 'equilibria': return <EquilibriaView key={gen} sb={sb} />;
      case 'rhythm': return <RhythmView key={gen} sb={sb} />;
      case 'bifurcation': return <BifurcationView key={gen} sb={sb} />;
      case 'basins': return <BasinsView key={gen} sb={sb} />;
      case 'chaos': return <ChaosView key={gen} sb={sb} />;
    }
  };
  const views: LabView[] = VIEWS.map((v) => ({ ...v, node: node(v.id) }));
  return (
    <>
      <header className="lab-head compact">
        <p className="lab-kicker"><a href="#/labs">Labs</a></p>
        <h2 className="lab-title">Sandbox: a model of your own</h2>
        <details className="lab-about">
          <summary>About the sandbox: what it does and how far to trust it</summary>
          <div className="lab-notes">
            <p><b>What it is.</b> A place to write a dynamical system as a few lines of mathematics, or to open one of this site’s models as equations, and to analyze it: resting states and their stability, phase portraits with nullclines, limit cycles and their multipliers, bifurcations across a parameter, basins of attraction and Lyapunov exponents.</p>
            <p><b>How it works.</b> The text is compiled into functions with exact derivatives (no finite differences), so the linearizations, Newton searches and continuations are those of the equations as written. A run uses the method and step the model names.</p>
            <p><b>How it was checked.</b> Against Beer’s Dynamica on this site’s circuits, against this site’s own simulations of every model in the library that comes from an explorable or a lab, and against closed forms for the classic systems. Every “thing to try” in the library is a test.</p>
            <p><b>Limits.</b> The searches are numerical: a resting state or rhythm that no start reaches is not found, and an absence in a table is not a proof. Events and stop conditions are part of runs, basins and the run-by-run diagram, but not of the linear analyses, which describe the equations between jumps.</p>
          </div>
        </details>
      </header>
      <LabShell stage={stage} sides={sides} views={views} layout={layout} />
    </>
  );
}
