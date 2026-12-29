// The sandbox's editor: the model as text, with line numbers, the first error found, the language in brief, and
// ways to bring a model in (a circuit file) and take it out (a link, a file).

import { useRef, useState } from 'react';
import { parseNs, type CTRNNParams } from '../../sim/core/ctrnn';
import { circuitText } from '../../sim/sandbox/circuit';
import { FUNCTION_NAMES, type Model } from '../../sim/sandbox/model';
import { hashFor } from '../urlState';
import type { SandboxState, TextError } from './state';

interface Props {
  draft: string;
  onEdit: (text: string) => void;
  error: TextError | null;
  model: Model | null;
  state: SandboxState;
  /** Replace the model with another text. */
  onText: (text: string) => void;
  /** Write the changed parameter values into the text (null when none are changed). */
  onBake: (() => string | null) | null;
}

function asCircuit(v: unknown): CTRNNParams | null {
  const c = v && typeof v === 'object' && 'circuit' in v ? (v as { circuit: unknown }).circuit : v;
  if (!c || typeof c !== 'object') return null;
  const q = c as Partial<CTRNNParams>, n = q.size;
  const nums = (a: unknown, len: number) => Array.isArray(a) && a.length === len && a.every((x) => typeof x === 'number' && Number.isFinite(x));
  return typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= 40 && nums(q.taus, n) && nums(q.biases, n) && nums(q.gains, n) && nums(q.weights, n * n) ? (q as CTRNNParams) : null;
}

/** A file's contents as a model: a circuit (Beer's .ns format, or JSON with the circuit's numbers) written out as
 *  equations, or the text itself. */
function importText(name: string, text: string): string {
  const title = name.replace(/\.[^.]*$/, '');
  try { const c = asCircuit(JSON.parse(text)); if (c) return circuitText(c, { title, notes: [`Brought in from ${name}`] }); } catch { /* not JSON */ }
  if (/^[\s\d.eE+-]+$/.test(text)) { try { return circuitText(parseNs(text), { title, notes: [`Brought in from ${name}`] }); } catch { /* not a circuit */ } }
  return text;
}

export function ModelPanel({ draft, onEdit, error, model, state, onText, onBake }: Props) {
  const lines = draft.split('\n').length;
  const file = useRef<HTMLInputElement>(null);
  const [said, setSaid] = useState('');
  const say = (s: string) => { setSaid(s); window.setTimeout(() => setSaid(''), 2500); };
  const title = model?.title || 'model';
  const copyLink = () => {
    const url = `${window.location.origin}${window.location.pathname}${hashFor('sandbox', state)}`;
    navigator.clipboard?.writeText(url).then(() => say('Link copied'), () => say('Could not copy'));
  };
  const save = () => {
    const a = document.createElement('a'), url = URL.createObjectURL(new Blob([draft], { type: 'text/plain' }));
    a.href = url; a.download = `${title.replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'model'}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="sb-model">
      <div className="card-head">
        <h2>Model</h2>
        <div className="spacer" />
        <span className="small muted" role="status">{said}</span>
        <button className="btn small" onClick={copyLink} title="A link that opens this model with its settings">Copy link</button>
      </div>
      <div className="sb-editor">
        <pre className="sb-gutter" aria-hidden="true">{Array.from({ length: lines }, (_, k) => <span key={k} className={error && error.line === k + 1 ? 'bad' : undefined}>{k + 1}{'\n'}</span>)}</pre>
        <textarea value={draft} onChange={(e) => onEdit(e.target.value)} rows={Math.max(8, lines + 1)} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
          aria-label="The model, as text" aria-invalid={!!error} aria-describedby={error ? 'sb-error' : undefined} />
      </div>
      {error ? (
        <p id="sb-error" className="note sb-error" role="alert">
          <b>{error.line > 0 ? `Line ${error.line}${error.col > 0 ? `, column ${error.col}` : ''}: ` : ''}</b>{error.message}
          {model && <span className="muted"> The views still show the last version that worked.</span>}
        </p>
      ) : model && (
        <p className="small muted" style={{ margin: '6px 0' }}>
          Read as {model.kind === 'flow' ? 'a flow' : 'a map'}: {model.states.length} state{model.states.length === 1 ? '' : 's'}, {model.params.length} parameter{model.params.length === 1 ? '' : 's'}
          {model.aux.length > 0 && `, ${model.aux.length} auxiliary`}{model.events.length > 0 && `, ${model.events.length} event${model.events.length === 1 ? '' : 's'}`}. Edits take effect as you type.
        </p>
      )}
      <div className="inline" style={{ marginBottom: 8 }}>
        {onBake && <button className="btn small" title="Replace the numbers in the text with the values the sliders are at" onClick={() => { const left = onBake(); if (left !== null) say(left || 'Values written'); }}>Write slider values into the text</button>}
        <button className="btn small" onClick={() => file.current?.click()}>Open a file…</button>
        <button className="btn small" onClick={save}>Save as a file</button>
        <input ref={file} type="file" accept=".txt,.ns,.json,.dat" hidden onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) f.text().then((t) => onText(importText(f.name, t)));
        }} />
      </div>
      <p className="small muted" style={{ margin: '0 0 8px' }}>A file can be a model saved from here, or a circuit: Beer’s <code>.ns</code> format, or JSON with a circuit’s <code>size</code>, <code>taus</code>, <code>biases</code>, <code>gains</code> and <code>weights</code>. A circuit is written out as its equations.</p>
      <details className="section">
        <summary>The language</summary>
        <div className="section-body small sb-lang">
          <table className="data">
            <tbody>
              <tr><td><code>x&apos; = y - x^3</code></td><td>the rate of change of a state (a flow)</td></tr>
              <tr><td><code>x(t+1) = r*x*(1 - x)</code></td><td>the next value of a state (a map)</td></tr>
              <tr><td><code>x(0) = 0.5</code></td><td>where a state starts (0 if not said)</td></tr>
              <tr><td><code>r = 2.5 in 0..4</code></td><td>a parameter, and the range of its slider</td></tr>
              <tr><td><code>w = [[4, -2], [3, 1]]</code></td><td>a table of parameters: <code>w[1, 2]</code> is −2</td></tr>
              <tr><td><code>o = sigma(y + theta)</code></td><td>an auxiliary quantity, to use in equations and to plot</td></tr>
              <tr><td><code>f(a, b) = a/(1 + b)</code></td><td>a function of your own</td></tr>
              <tr><td><code>y[i]&apos; = -y[i] for i in 1..N</code></td><td>one statement for each i</td></tr>
              <tr><td><code>sum(j in 1..N, w[j, i]*o[j])</code></td><td>a sum (<code>prod</code> multiplies)</td></tr>
              <tr><td><code>when y &lt; 0 and v &lt; 0: v = -0.9*v</code></td><td>an event: after any step that leaves the condition true, states jump</td></tr>
              <tr><td><code>stop when x &gt; 10</code></td><td>the run ends there</td></tr>
              <tr><td><code>method rk4</code> · <code>step 0.01</code> · <code>duration 100</code></td><td>how a run is made (<code>method euler</code> for plain Euler steps)</td></tr>
              <tr><td><code># a note</code></td><td>a comment; the first one is the model’s title</td></tr>
            </tbody>
          </table>
          <p>Time is <code>t</code>; <code>pi</code> is π. Comparisons give 1 or 0 and combine with <code>and</code>, <code>or</code>, <code>not</code>; <code>if(c, a, b)</code> chooses. <code>uniform(a, b)</code> and <code>normal(m, s)</code> draw random numbers, in starts and in events only.</p>
          <p>Functions: {FUNCTION_NAMES.filter((f) => !['if', 'uniform', 'normal', 'sigmoid', 'σ'].includes(f)).sort().map((f, k) => <span key={f}>{k > 0 && ', '}<code>{f}</code></span>)}.</p>
          <p>Every view except the run itself analyzes the equations as written, with exact derivatives. The run uses the method and step you chose, so that a model stepped the way this site’s agents are stepped gives the same numbers.</p>
        </div>
      </details>
    </div>
  );
}
