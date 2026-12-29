// The sandbox's parameters: a slider for each number the model names, a grid for each list or table, where the
// states start, and how a run is made.

import { DraftNumberInput, NumberField } from '../components/controls';
import type { ParamInfo } from '../../sim/sandbox/model';
import { fmt } from '../plot';
import type { SandboxState, Sb } from './state';

const stepFor = (q: ParamInfo) => { const span = Math.abs(q.max - q.min) || 1; return 10 ** Math.floor(Math.log10(span / 200)); };

export function ParamsPanel({ sb, state, onState }: { sb: Sb; state: SandboxState; onState: (s: SandboxState) => void }) {
  const { model } = sb;
  const scalars = model.params.filter((q) => q.idx.length === 0 && !q.structural), fixed = model.params.filter((q) => q.structural);
  const bases = [...new Set(model.params.filter((q) => q.idx.length > 0 && !q.structural).map((q) => q.base))];
  const changed = Object.keys(state.over).filter((k) => model.indexOfParam(k) >= 0).length, moved = Object.keys(state.x0).filter((k) => model.indexOfState(k) >= 0).length;
  const value = (q: ParamInfo) => sb.p[model.indexOfParam(q.name)];
  return (
    <div>
      <div className="card-head">
        <h2>Parameters</h2>
        <div className="spacer" />
        {changed > 0 && <button className="btn small" onClick={() => onState({ ...state, over: {} })} title="Back to the values written in the model">Reset {changed} changed</button>}
      </div>
      {model.params.length === 0 && <p className="small muted">The model names no parameters. Give a number a name (<code>k = 0.5 in 0..2</code>) and it gets a slider here.</p>}
      <div className="section-body" style={{ paddingTop: 0 }}>
        {scalars.map((q) => <NumberField key={q.name} label={q.name} value={value(q)} min={Math.min(q.min, q.max)} max={Math.max(q.min, q.max)} step={stepFor(q)} onChange={(v) => sb.setParam(q.name, v)} title={`${q.name} (${fmt(q.value, 4)} in the model, line ${q.line})`} />)}
      </div>
      {bases.map((base) => {
        const ps = model.params.filter((q) => q.base === base && q.idx.length > 0), dims = ps[0].idx.length;
        const rows = dims === 2 ? Math.max(...ps.map((q) => q.idx[0])) : 1, cols = Math.max(...ps.map((q) => q.idx[dims - 1]));
        const at = (r: number, c: number) => ps.find((q) => (dims === 2 ? q.idx[0] === r && q.idx[1] === c : q.idx[0] === c));
        return (
          <details key={base} className="section">
            <summary>{base} <span className="muted small" style={{ fontWeight: 400 }}>{dims === 2 ? `${rows} × ${cols}, ${base}[row, column]` : dims === 1 ? `${cols} numbers` : `${ps.length} numbers`}</span></summary>
            <div className="section-body" style={{ overflowX: 'auto' }}>
              {dims <= 2 ? (
                <div className="sb-grid" style={{ gridTemplateColumns: `repeat(${cols}, minmax(4.4em, 1fr))` }}>
                  {Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
                    const q = at(r + 1, c + 1);
                    return q ? <DraftNumberInput key={q.name} aria-label={q.name} value={Number(value(q).toPrecision(8))} step={stepFor(q)} onChange={(v) => sb.setParam(q.name, v)} />
                      : <span key={`${r}:${c}`} />;
                  }))}
                </div>
              ) : <p className="small muted">Change these in the text.</p>}
            </div>
          </details>
        );
      })}
      {fixed.length > 0 && <p className="small muted" style={{ margin: '8px 0' }}>{fixed.map((q) => `${q.name} = ${fmt(q.value, 4)}`).join(', ')} set{fixed.length === 1 ? 's' : ''} the model’s size: change {fixed.length === 1 ? 'it' : 'them'} in the text.</p>}

      <div className="card-head" style={{ marginTop: 14 }}>
        <h2>Where it starts</h2>
        <div className="spacer" />
        {moved > 0 && <button className="btn small" onClick={() => sb.setStart(null)} title="Back to the starts written in the model">Reset</button>}
      </div>
      <div className="sb-starts">
        {model.states.slice(0, 24).map((s, i) => (
          <label key={s} className="chip nowrap"><span className="swatch" style={{ background: sb.color(i) }} />{s}
            <DraftNumberInput aria-label={`Start of ${s}`} value={Number(sb.start[i].toPrecision(8))} style={{ width: '6.4em' }} onChange={(v) => sb.setStart({ [s]: v })} /></label>
        ))}
      </div>
      {model.states.length > 24 && <p className="small muted">The other {model.states.length - 24} states start as the model says.</p>}
      {model.random && (
        <p className="small secondary" style={{ margin: '8px 0 0' }}>
          This model draws random numbers. <label className="chip nowrap">Seed
            <DraftNumberInput aria-label="Seed of the random numbers" value={state.seed} step={1} style={{ width: '5em' }} accept={(v) => Number.isInteger(v) && v >= 0} onChange={(v) => onState({ ...state, seed: v })} /></label>{' '}
          <button className="btn small" onClick={() => onState({ ...state, seed: state.seed + 1 })}>Another draw</button>
        </p>
      )}
      <p className="small muted" style={{ margin: '10px 0 0' }}>
        A run takes {model.kind === 'map' ? <>{fmt(model.settings.duration / model.settings.step, 0)} steps</> : <>{model.settings.method === 'rk4' ? 'Runge–Kutta' : 'Euler'} steps of {fmt(model.settings.step, 5)} for {fmt(model.settings.duration, 4)} time units</>}.
        To change that, write <code>duration</code>{model.kind === 'flow' && <>, <code>step</code> or <code>method</code></>} in the model.
      </p>
    </div>
  );
}
