// The sandbox's model language: reading. A model is a few lines of mathematics,
//
//   # Van der Pol oscillator
//   x' = y
//   y' = mu*(1 - x^2)*y - x
//   mu = 1 in 0..4
//   x(0) = 2
//
// and this file turns such text into a syntax tree (`parseModel`). What the names mean (states, parameters,
// auxiliary quantities) and how the tree is evaluated are in model.ts.
//
// Statements, one per line (a line may continue while a bracket is open; `#` and `//` start a comment):
//   x' = expr                     the rate of change of a state (a flow)
//   x(t+1) = expr                 the next value of a state (a map)
//   x(0) = expr                   where a state starts (default 0)
//   name = number [in lo..hi]     a parameter, with the range its slider covers
//   name = [1, 2, 3]              a list of parameters name[1..3]; [[..], [..]] is a table name[row, column]
//   name = expr                   an auxiliary quantity (anything that depends on a state or on t)
//   f(a, b) = expr                a function of your own
//   when cond: x = expr, y = expr an event: after any step that leaves the condition true, states jump
//   stop when cond                the run ends when the condition holds
//   method rk4 | euler            how a flow is integrated
//   step 0.01                     the time step
//   duration 100                  how long a run lasts
// Any statement may end with `for i in 1..N` (several, separated by commas) and is then made once per value of i;
// names can carry indices, y[i] or w[j, i], counted from 1. sum(j in 1..N, expr) and prod(...) add and multiply.

export class ModelError extends Error {
  line: number;
  col: number;
  constructor(message: string, line: number, col: number) {
    super(message);
    this.name = 'ModelError';
    this.line = line;
    this.col = col;
  }
}

export type Expr =
  | { k: 'num'; v: number; line: number; col: number }
  | { k: 'ref'; name: string; idx: Expr[]; line: number; col: number }
  | { k: 'call'; fn: string; args: Expr[]; line: number; col: number }
  | { k: 'un'; op: '-' | 'not'; a: Expr; line: number; col: number }
  | { k: 'bin'; op: BinOp; a: Expr; b: Expr; line: number; col: number }
  | { k: 'fold'; op: 'sum' | 'prod'; v: string; lo: Expr; hi: Expr; body: Expr; line: number; col: number }
  | { k: 'list'; items: Expr[]; line: number; col: number };

export type BinOp = '+' | '-' | '*' | '/' | '^' | '<' | '<=' | '>' | '>=' | '==' | '!=' | 'and' | 'or';

export interface Loop { v: string; lo: Expr; hi: Expr }

export interface Target { name: string; idx: Expr[]; line: number; col: number }

export type Statement =
  | { k: 'rate' | 'next' | 'init' | 'def'; target: Target; rhs: Expr; range: [Expr, Expr] | null; loops: Loop[]; line: number }
  | { k: 'func'; name: string; params: string[]; rhs: Expr; line: number; col: number }
  | { k: 'when'; cond: Expr; sets: { target: Target; rhs: Expr }[]; loops: Loop[]; line: number }
  | { k: 'stop'; cond: Expr; loops: Loop[]; line: number }
  | { k: 'setting'; name: 'method' | 'step' | 'duration'; word: string | null; value: Expr | null; line: number; col: number };

export interface Parsed {
  /** The first comment line, as the model's name. */
  title: string;
  statements: Statement[];
}

interface Tok { t: 'num' | 'name' | 'op' | 'nl' | 'end'; s: string; v: number; line: number; col: number }

const OPS = ['..', '<=', '>=', '==', '!=', '+', '-', '*', '/', '^', '(', ')', '[', ']', ',', '=', "'", '<', '>', ':'];
const isLetter = (ch: string) => /[\p{L}_]/u.test(ch);
const isDigit = (ch: string) => ch >= '0' && ch <= '9';

function tokenize(text: string): { toks: Tok[]; title: string } {
  const toks: Tok[] = [];
  let line = 1, col = 1, depth = 0, title = '', i = 0;
  const push = (t: Tok['t'], s: string, v = 0) => toks.push({ t, s, v, line, col });
  while (i < text.length) {
    const ch = text[i];
    if (ch === '\n') {
      if (depth === 0 && toks.length && toks[toks.length - 1].t !== 'nl') push('nl', '\n');
      i++; line++; col = 1;
      continue;
    }
    if (ch === ' ' || ch === '\t' || ch === '\r') { i++; col++; continue; }
    if (ch === '#' || (ch === '/' && text[i + 1] === '/')) {
      let j = i;
      while (j < text.length && text[j] !== '\n') j++;
      if (!title && !toks.length) title = text.slice(i, j).replace(/^(#+|\/\/)\s*/, '').trim();
      col += j - i; i = j;
      continue;
    }
    if (ch === ';') {
      if (depth === 0 && toks.length && toks[toks.length - 1].t !== 'nl') push('nl', ';');
      i++; col++;
      continue;
    }
    if (isDigit(ch) || (ch === '.' && isDigit(text[i + 1] ?? '') && text[i - 1] !== '.')) {
      let j = i;
      while (isDigit(text[j] ?? '')) j++;
      // A dot belongs to the number unless it starts a range (1..N)
      if (text[j] === '.' && text[j + 1] !== '.') { j++; while (isDigit(text[j] ?? '')) j++; }
      if ((text[j] === 'e' || text[j] === 'E') && (isDigit(text[j + 1] ?? '') || ((text[j + 1] === '+' || text[j + 1] === '-') && isDigit(text[j + 2] ?? '')))) {
        j += 2;
        while (isDigit(text[j] ?? '')) j++;
      }
      push('num', text.slice(i, j), Number(text.slice(i, j)));
      col += j - i; i = j;
      continue;
    }
    if (isLetter(ch)) {
      let j = i + 1;
      while (j < text.length && (isLetter(text[j]) || isDigit(text[j]))) j++;
      push('name', text.slice(i, j));
      col += j - i; i = j;
      continue;
    }
    // Typographic forms a reader may paste: a curly prime, a real minus sign, a middle dot
    const plain = ch === '’' || ch === '′' ? "'" : ch === '−' ? '-' : ch === '·' || ch === '×' ? '*' : ch;
    const op = OPS.find((o) => (o.length === 1 ? o === plain : text.startsWith(o, i)));
    if (!op) throw new ModelError(`“${ch}” is not something a model can contain`, line, col);
    if (op === '(' || op === '[') depth++;
    if (op === ')' || op === ']') depth = Math.max(0, depth - 1);
    push('op', op);
    i += op.length; col += op.length;
  }
  if (toks.length && toks[toks.length - 1].t !== 'nl') push('nl', '\n');
  push('end', '');
  return { toks, title };
}

const SETTINGS = new Set(['method', 'step', 'duration']);
const RESERVED = new Set(['for', 'in', 'and', 'or', 'not', 'when', 'sum', 'prod', 't', 'pi']);

export function parseModel(text: string): Parsed {
  const { toks, title } = tokenize(text);
  let pos = 0;
  const peek = (o = 0) => toks[Math.min(pos + o, toks.length - 1)];
  const at = (s: string, o = 0) => { const k = peek(o); return (k.t === 'op' || k.t === 'name') && k.s === s; };
  const fail = (msg: string, k: Tok = peek()): never => { throw new ModelError(msg, k.line, k.col); };
  const shown = (k: Tok) => (k.t === 'nl' || k.t === 'end' ? 'the end of the line' : `“${k.s}”`);
  const eat = (s: string, what = `“${s}”`): Tok => { if (!at(s)) fail(`expected ${what} here, found ${shown(peek())}`); return toks[pos++]; };
  const name = (what: string): Tok => { const k = peek(); if (k.t !== 'name') fail(`expected ${what} here, found ${shown(k)}`); pos++; return k; };

  // ---- expressions, loosest binding first
  const expr = (): Expr => or();
  const or = (): Expr => { let a = and(); while (at('or')) { const k = toks[pos++]; a = { k: 'bin', op: 'or', a, b: and(), line: k.line, col: k.col }; } return a; };
  const and = (): Expr => { let a = not(); while (at('and')) { const k = toks[pos++]; a = { k: 'bin', op: 'and', a, b: not(), line: k.line, col: k.col }; } return a; };
  const not = (): Expr => { if (at('not')) { const k = toks[pos++]; return { k: 'un', op: 'not', a: not(), line: k.line, col: k.col }; } return compare(); };
  const compare = (): Expr => {
    const a = additive(), k = peek();
    if (k.t === 'op' && ['<', '<=', '>', '>=', '==', '!='].includes(k.s)) { pos++; return { k: 'bin', op: k.s as BinOp, a, b: additive(), line: k.line, col: k.col }; }
    return a;
  };
  const additive = (): Expr => {
    let a = term();
    while (at('+') || at('-')) { const k = toks[pos++]; a = { k: 'bin', op: k.s as BinOp, a, b: term(), line: k.line, col: k.col }; }
    return a;
  };
  const term = (): Expr => {
    let a = unary();
    while (at('*') || at('/')) { const k = toks[pos++]; a = { k: 'bin', op: k.s as BinOp, a, b: unary(), line: k.line, col: k.col }; }
    return a;
  };
  // -x^2 is -(x^2), and 2^-x is 2^(-x)
  const unary = (): Expr => {
    if (at('-')) { const k = toks[pos++]; return { k: 'un', op: '-', a: unary(), line: k.line, col: k.col }; }
    if (at('+')) { pos++; return unary(); }
    return power();
  };
  const power = (): Expr => {
    const a = atom();
    if (at('^')) { const k = toks[pos++]; return { k: 'bin', op: '^', a, b: unary(), line: k.line, col: k.col }; }
    return a;
  };
  const indices = (): Expr[] => {
    const out: Expr[] = [];
    eat('[');
    do out.push(expr()); while (at(',') && ++pos);
    eat(']', 'a closing “]”');
    return out;
  };
  const atom = (): Expr => {
    const k = peek();
    if (k.t === 'num') { pos++; return { k: 'num', v: k.v, line: k.line, col: k.col }; }
    if (at('(')) { pos++; const e = expr(); eat(')', 'a closing “)”'); return e; }
    if (at('[')) {
      pos++;
      const items: Expr[] = [];
      if (!at(']')) do items.push(expr()); while (at(',') && ++pos);
      eat(']', 'a closing “]”');
      return { k: 'list', items, line: k.line, col: k.col };
    }
    if (k.t !== 'name') return fail(`expected a number, a name or “(” here, found ${shown(k)}`);
    pos++;
    if (k.s === 'for' || k.s === 'in' || k.s === 'and' || k.s === 'or' || k.s === 'when') return fail(`“${k.s}” cannot be used as a name`, k);
    if ((k.s === 'sum' || k.s === 'prod') && at('(')) {
      pos++;
      const v = name('the counting name, as in sum(j in 1..N, …)');
      eat('in', '“in”, as in sum(j in 1..N, …)');
      const lo = additive();
      eat('..', '“..” between the two ends of the range');
      const hi = additive();
      eat(',', 'a comma and then what to add up');
      const body = expr();
      eat(')', 'a closing “)”');
      return { k: 'fold', op: k.s, v: v.s, lo, hi, body, line: k.line, col: k.col };
    }
    if (at('(')) {
      pos++;
      const args: Expr[] = [];
      if (!at(')')) do args.push(expr()); while (at(',') && ++pos);
      eat(')', 'a closing “)”');
      return { k: 'call', fn: k.s, args, line: k.line, col: k.col };
    }
    return { k: 'ref', name: k.s, idx: at('[') ? indices() : [], line: k.line, col: k.col };
  };

  const loops = (): Loop[] => {
    const out: Loop[] = [];
    if (!at('for')) return out;
    pos++;
    do {
      const v = name('a counting name, as in “for i in 1..N”');
      if (RESERVED.has(v.s)) fail(`“${v.s}” cannot be used as a counting name`, v);
      eat('in', '“in”, as in “for i in 1..N”');
      const lo = additive();
      eat('..', '“..” between the two ends of the range');
      out.push({ v: v.s, lo, hi: additive() });
    } while (at(',') && ++pos);
    return out;
  };
  const endOfLine = () => { const k = peek(); if (k.t !== 'nl' && k.t !== 'end') fail(`did not expect ${shown(k)} here`); if (k.t === 'nl') pos++; };
  const target = (): Target => {
    const k = name('the name of a state');
    if (RESERVED.has(k.s)) fail(`“${k.s}” has a meaning of its own and cannot be defined`, k);
    return { name: k.s, idx: at('[') ? indices() : [], line: k.line, col: k.col };
  };

  const statements: Statement[] = [];
  while (peek().t !== 'end') {
    const k = peek();
    if (k.t === 'nl') { pos++; continue; }
    if (k.t !== 'name') fail(`a line starts with a name, as in “x' = -x” or “a = 1”; found ${shown(k)}`);
    // A setting: a keyword followed by a value, with no “=”
    if (SETTINGS.has(k.s) && !at('=', 1) && !at('[', 1) && !at("'", 1) && !at('(', 1)) {
      pos++;
      const v = peek();
      if (k.s === 'method') { const w = name('“euler” or “rk4”'); statements.push({ k: 'setting', name: 'method', word: w.s, value: null, line: k.line, col: v.col }); }
      else statements.push({ k: 'setting', name: k.s as 'step' | 'duration', word: null, value: additive(), line: k.line, col: v.col });
      endOfLine();
      continue;
    }
    if (k.s === 'stop' && at('when', 1)) {
      pos += 2;
      const cond = expr();
      statements.push({ k: 'stop', cond, loops: loops(), line: k.line });
      endOfLine();
      continue;
    }
    if (k.s === 'when') {
      pos++;
      const cond = expr();
      eat(':', 'a colon after the condition, as in “when x > 1: x = 0”');
      const sets: { target: Target; rhs: Expr }[] = [];
      do { const tg = target(); eat('=', '“=” and the new value'); sets.push({ target: tg, rhs: expr() }); } while (at(',') && ++pos);
      statements.push({ k: 'when', cond, sets, loops: loops(), line: k.line });
      endOfLine();
      continue;
    }
    const tg = target();
    let kind: 'rate' | 'next' | 'init' | 'def' = 'def';
    if (at("'")) { pos++; kind = 'rate'; }
    else if (at('(')) {
      // x(0), x(t+1), or a function f(a, b)
      const a = peek(1), b = peek(2);
      if (a.t === 'num' && at(')', 2)) {
        if (a.v !== 0) fail(`only the start can be set this way: write ${tg.name}(0)`, a);
        pos += 3; kind = 'init';
      } else if (a.t === 'name' && a.s === 't' && b.t === 'op' && b.s === '+') {
        pos += 3;
        const one = peek();
        if (one.t !== 'num' || one.v !== 1) fail(`a map gives the next value: write ${tg.name}(t+1)`, one);
        pos++;
        eat(')', 'a closing “)”');
        kind = 'next';
      } else {
        if (tg.idx.length) fail('a function’s name cannot carry an index', a);
        pos++;
        const params: string[] = [];
        if (!at(')')) do { const p = name('the name of an argument'); if (params.includes(p.s)) fail(`the argument “${p.s}” is named twice`, p); params.push(p.s); } while (at(',') && ++pos);
        eat(')', 'a closing “)”');
        eat('=', '“=” and the function’s formula');
        const rhs = expr();
        statements.push({ k: 'func', name: tg.name, params, rhs, line: k.line, col: k.col });
        endOfLine();
        continue;
      }
    }
    eat('=', kind === 'def' ? `“=”, as in “${tg.name} = 1” or “${tg.name}' = …”` : '“=”');
    const rhs = expr();
    let range: [Expr, Expr] | null = null;
    if (at('in')) {
      if (kind !== 'def') fail('only a parameter can be given a range');
      pos++;
      const lo = additive();
      eat('..', '“..” between the two ends of the range');
      range = [lo, additive()];
    }
    statements.push({ k: kind, target: tg, rhs, range, loops: loops(), line: k.line });
    endOfLine();
  }
  return { title, statements };
}
