// Writing parameter values back into a model's text, so that what the sliders were moved to becomes the model:
// each changed number replaces the one written, and everything else (comments, ranges, layout) stays.

import { num } from './circuit';
import { compileModel, type Model } from './model';

export interface Rewritten {
  text: string;
  /** Parameters whose new values could not be written (they are made by a rule, not listed one by one). */
  left: string[];
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where a comment starts on a line (`#` or `//`), or its length. */
function codeEnd(line: string): number {
  const a = line.indexOf('#'), b = line.indexOf('//');
  return Math.min(a < 0 ? line.length : a, b < 0 ? line.length : b);
}

/** The list or table of a parameter's values, as text. */
function listText(model: Model, base: string, value: (name: string, was: number) => number): string | null {
  const ps = model.params.filter((q) => q.base === base && q.idx.length > 0);
  if (!ps.length) return null;
  const dims = ps[0].idx.length;
  if (dims === 1) {
    const n = Math.max(...ps.map((q) => q.idx[0])), out = new Array<string>(n).fill('0');
    for (const q of ps) out[q.idx[0] - 1] = num(value(q.name, q.value));
    return `[${out.join(', ')}]`;
  }
  if (dims !== 2) return null;
  const rows = Math.max(...ps.map((q) => q.idx[0])), cols = Math.max(...ps.map((q) => q.idx[1]));
  const cells = Array.from({ length: rows }, () => new Array<string>(cols).fill('0'));
  for (const q of ps) cells[q.idx[0] - 1][q.idx[1] - 1] = num(value(q.name, q.value));
  const width = Math.max(...cells.flat().map((c) => c.length));
  return `[\n${cells.map((r) => `  [${r.map((c) => c.padStart(width)).join(', ')}]`).join(',\n')}\n]`;
}

/** The model's text with the given parameter values written in (by name, as the model lists them). Returns null if
 *  the result would not be the same model with those values, in which case nothing should be changed. */
export function writeValues(text: string, values: Record<string, number>): Rewritten | null {
  let model: Model;
  try { model = compileModel(text); } catch { return null; }
  const lines = text.split('\n'), left: string[] = [];
  const want = (name: string, was: number) => (name in values && Number.isFinite(values[name]) ? values[name] : was);
  const bases = new Set<string>();
  // Later lines first, so that a list that grows or shrinks does not move the lines still to be changed
  const changed = model.params.filter((q) => q.name in values && Number.isFinite(values[q.name]) && values[q.name] !== q.value).sort((a, b) => b.line - a.line);
  for (const q of changed) {
    const li = q.line - 1;
    if (li < 0 || li >= lines.length) { left.push(q.name); continue; }
    if (q.idx.length === 0) {
      const line = lines[li], end = codeEnd(line), code = line.slice(0, end);
      // The statement `name = value [in lo..hi]` among those on the line
      const re = new RegExp(`(^|;)(\\s*${escape(q.name)}\\s*=(?!=)\\s*)([^;]*?)(\\s+in\\s+[^;]*?)?(\\s*)(?=;|$)`);
      const m = re.exec(code);
      if (!m) { left.push(q.name); continue; }
      const next = code.slice(0, m.index) + m[1] + m[2] + num(values[q.name]) + (m[4] ?? '') + m[5] + code.slice(m.index + m[0].length);
      lines[li] = next + line.slice(end);
      continue;
    }
    if (bases.has(q.base)) continue;
    bases.add(q.base);
    // A list written out: from its opening bracket to the one that closes it, over as many lines as it takes
    const head = new RegExp(`(^|;)\\s*${escape(q.base)}\\s*=\\s*\\[`).exec(lines[li].slice(0, codeEnd(lines[li])));
    const body = listText(model, q.base, want);
    if (!head || !body) { for (const o of changed) if (o.base === q.base) left.push(o.name); continue; }
    let depth = 0, l = li, c = head.index + head[0].length - 1, closed = false;
    for (; l < lines.length && !closed; l++) {
      const end = codeEnd(lines[l]);
      for (let k = l === li ? c : 0; k < end; k++) {
        const ch = lines[l][k];
        if (ch === '[') depth++;
        else if (ch === ']' && --depth === 0) { c = k; closed = true; break; }
      }
      if (closed) break;
    }
    if (!closed) { for (const o of changed) if (o.base === q.base) left.push(o.name); continue; }
    const before = lines[li].slice(0, head.index + head[0].length - 1), after = lines[l].slice(c + 1);
    lines.splice(li, l - li + 1, ...(before + body + after).split('\n'));
  }
  const out = lines.join('\n');
  // The same model, with exactly the values asked for (and the others as they were)
  let again: Model;
  try { again = compileModel(out); } catch { return null; }
  if (again.params.length !== model.params.length || again.states.join() !== model.states.join()) return null;
  for (let k = 0; k < model.params.length; k++) {
    const q = model.params[k], r = again.params[k];
    if (r.name !== q.name) return null;
    const target = left.includes(q.name) ? q.value : want(q.name, q.value);
    if (r.value !== target) return null;
  }
  return { text: out, left };
}
