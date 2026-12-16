// Layout of the home page's map of explorables, in two parts: the path to start on, drawn as numbered steps, and the
// branches after its last step, to be read in any order. Wide: the steps in one row, the branches in columns, each
// branch an outline (an explorable, then the ones after it indented below it). Narrow (phones): the steps one under
// another, the branches in one column.

export type TreeMode = 'wide' | 'narrow';
export interface NodeBox { id: string; depth: number; x: number; y: number; w: number; h: number }
export interface TreeEdge { from: string; to: string; d: string }
export interface SectionLayout { mode: TreeMode; nodes: NodeBox[]; edges: TreeEdge[]; width: number; height: number }
/** The branches, with the branch roots that went into each column. */
export interface BranchesLayout extends SectionLayout { columns: string[][] }

/** Inside a node: its least height, the icon, padding, the gap after the icon and room for a fold knob. Outlines: the
 * indent of a child and the gap between rows (room for the mark on a node's top corner, tree.css). */
export interface Metrics { nodeH: number; icon: number; pad: number; gap: number; knob: number; indent: number; gapY: number }
export const WIDE = {
  nodeH: 64, icon: 44, pad: 8, gap: 10, knob: 40, indent: 44, gapY: 12,
  /** Steps in a row: the gap holds an arrow. */
  stepGapX: 36, stepMinW: 170, stepMaxW: 230,
  /** Branch columns, an outline each: a root node and its indented children fit in a column's width. */
  colGapX: 28, colMinW: 250, colMaxW: 300, branchGap: 20,
};
export const NARROW = {
  nodeH: 52, icon: 36, pad: 6, gap: 8, knob: 40, indent: 32, gapY: 10,
  /** Steps one under another: the gap holds an arrow. */
  stepGapY: 16, branchGap: 16,
  /** An outline wider than a phone would only stretch its nodes. */
  maxWidth: 560,
};

/** Height of a node at a width, when its name wraps (measured by the page). */
export type HeightOf = (id: string, w: number, m: Metrics) => number;

/** The path to start on: the root, then each only child, up to the first explorable with several (or none). */
export function startPath(root: string, children: (id: string) => string[]): string[] {
  const path = [root];
  for (let k = children(root); k.length === 1; k = children(k[0])) path.push(k[0]);
  return path;
}

/** Steps go in one row if each gets its least width. */
export function startMode(steps: number, width: number): TreeMode {
  return (width - WIDE.stepGapX * (steps - 1)) / steps >= WIDE.stepMinW ? 'wide' : 'narrow';
}

/** The steps: a row with arrows between them, or one under another with arrows down. */
export function layoutStart(path: string[], width: number, heightOf?: HeightOf): SectionLayout {
  const mode = startMode(path.length, width);
  if (mode === 'wide') {
    const { stepGapX: gapX } = WIDE;
    const w = Math.min(WIDE.stepMaxW, (width - gapX * (path.length - 1)) / path.length);
    // One height for the row, the tallest name's
    const h = Math.max(WIDE.nodeH, ...path.map((id) => Math.ceil(heightOf?.(id, w, WIDE) ?? 0)));
    const nodes = path.map((id, i) => ({ id, depth: 0, x: i * (w + gapX), y: 0, w, h }));
    const edges = nodes.slice(1).map((c, i) => {
      const p = nodes[i];
      return { from: p.id, to: c.id, d: `M${p.x + p.w} ${h / 2}H${c.x}` };
    });
    return { mode, nodes, edges, width: nodes[nodes.length - 1].x + w, height: h };
  }
  const w = Math.min(width, NARROW.maxWidth);
  const nodes: NodeBox[] = [];
  let y = 0;
  for (const id of path) {
    const h = Math.max(NARROW.nodeH, Math.ceil(heightOf?.(id, w, NARROW) ?? 0));
    nodes.push({ id, depth: 0, x: 0, y, w, h });
    y += h + NARROW.stepGapY;
  }
  const trunk = NARROW.pad + NARROW.icon / 2;
  const edges = nodes.slice(1).map((c, i) => {
    const p = nodes[i];
    return { from: p.id, to: c.id, d: `M${trunk} ${p.y + p.h}V${c.y}` };
  });
  return { mode, nodes, edges, width: w, height: y - NARROW.stepGapY };
}

interface Row { id: string; depth: number; h: number }

/** One branch as an outline: each explorable followed by the ones after it, a level deeper. */
function outline(root: string, children: (id: string) => string[], w: number, m: Metrics, heightOf?: HeightOf): Row[] {
  const rows: Row[] = [];
  const walk = (id: string, depth: number) => {
    rows.push({ id, depth, h: Math.max(m.nodeH, Math.ceil(heightOf?.(id, w - depth * m.indent, m) ?? 0)) });
    for (const k of children(id)) walk(k, depth + 1);
  };
  walk(root, 0);
  return rows;
}

const outlineHeight = (rows: Row[], m: Metrics) => rows.reduce((s, r) => s + r.h, 0) + m.gapY * (rows.length - 1);

/** Split items, kept in order, into `k` runs so that the tallest run is as short as it can be. */
export function balancedRuns(heights: number[], k: number, gap: number): { runs: number[][]; tallest: number } {
  const n = heights.length;
  const runHeight = (a: number, b: number) => heights.slice(a, b).reduce((s, h) => s + h, 0) + gap * (b - a - 1);
  let best: { cuts: number[]; tallest: number } = { cuts: [], tallest: Infinity };
  const search = (start: number, left: number, cuts: number[], tallest: number) => {
    if (tallest >= best.tallest) return;
    if (left === 1) {
      const t = Math.max(tallest, runHeight(start, n));
      if (t < best.tallest) best = { cuts: [...cuts, n], tallest: t };
      return;
    }
    for (let end = start + 1; end <= n - left + 1; end++) search(end, left - 1, [...cuts, end], Math.max(tallest, runHeight(start, end)));
  };
  search(0, Math.min(k, n), [], 0);
  const runs = best.cuts.map((end, i) => Array.from({ length: end - (i ? best.cuts[i - 1] : 0) }, (_, j) => (i ? best.cuts[i - 1] : 0) + j));
  return { runs, tallest: best.tallest };
}

/** How many branch columns fit: none (a phone's one column) below two. */
export function branchColumnsFit(width: number, branches: number): number {
  const k = Math.min(branches, Math.floor((width + WIDE.colGapX) / (WIDE.colMinW + WIDE.colGapX)));
  return k >= 2 ? k : 1;
}

/**
 * The branches. Columns take the branches in order and are as even as they can be; fewer columns unless more save
 * half a row. Which branch goes in which column comes from `full` (every explorable shown), so that folding a branch
 * only shortens its column.
 */
export function layoutBranches(roots: string[], children: (id: string) => string[], width: number, heightOf?: HeightOf,
  full: (id: string) => string[] = children): BranchesLayout {
  const kMax = branchColumnsFit(width, roots.length);
  const mode: TreeMode = kMax >= 2 ? 'wide' : 'narrow';
  const m: Metrics = mode === 'wide' ? WIDE : NARROW;
  const branchGap = mode === 'wide' ? WIDE.branchGap : NARROW.branchGap;
  const colW = (k: number) => (mode === 'wide' ? Math.min(WIDE.colMaxW, (width - WIDE.colGapX * (k - 1)) / k) : Math.min(width, NARROW.maxWidth));

  let pick = { k: 1, cw: colW(1), runs: [roots.map((_, i) => i)] };
  if (mode === 'wide') {
    const tries = [];
    for (let k = 2; k <= kMax; k++) {
      const cw = colW(k);
      const heights = roots.map((r) => outlineHeight(outline(r, full, cw, m, heightOf), m));
      tries.push({ k, cw, ...balancedRuns(heights, k, branchGap) });
    }
    // Fewest columns within half a row of the shortest map: another column only for a real gain
    const shortest = Math.min(...tries.map((t) => t.tallest));
    pick = tries.find((t) => t.tallest <= shortest + m.nodeH / 2)!;
  }

  const nodes: NodeBox[] = [];
  const edges: TreeEdge[] = [];
  let height = 0;
  const trunk = m.pad + m.icon / 2;
  pick.runs.forEach((run, c) => {
    const x0 = c * (pick.cw + WIDE.colGapX);
    let y = 0;
    run.forEach((bi, j) => {
      if (j) y += branchGap - m.gapY;
      const at = new Map<string, NodeBox>();
      for (const r of outline(roots[bi], children, pick.cw, m, heightOf)) {
        const n = { id: r.id, depth: r.depth, x: x0 + r.depth * m.indent, y, w: pick.cw - r.depth * m.indent, h: r.h };
        nodes.push(n); at.set(n.id, n);
        y += r.h + m.gapY;
      }
      for (const n of at.values()) for (const k of children(n.id)) {
        const c2 = at.get(k)!;
        edges.push({ from: n.id, to: k, d: `M${n.x + trunk} ${n.y + n.h}V${c2.y + c2.h / 2}H${c2.x}` });
      }
    });
    height = Math.max(height, y - m.gapY);
  });
  const columns = pick.runs.map((run) => run.map((i) => roots[i]));
  return { mode, nodes, edges, width: pick.k * pick.cw + WIDE.colGapX * (pick.k - 1), height, columns };
}
