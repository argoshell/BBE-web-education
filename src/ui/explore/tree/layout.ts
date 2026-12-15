// Layout of an explorable tree on the home page. Wide: depth runs across, a first child on its parent's row and
// later children on new rows below. Narrow (phones): an indented outline, one node per row, depth as indent.

export type TreeMode = 'wide' | 'narrow';
export interface NodeBox { id: string; depth: number; x: number; y: number; w: number; h: number }
export interface TreeEdge { from: string; to: string; d: string }
export interface TreeLayout { mode: TreeMode; nodes: NodeBox[]; edges: TreeEdge[]; width: number; height: number }

export const WIDE = { nodeH: 64, gapX: 36, gapY: 12, minW: 150, maxW: 220, icon: 44, pad: 8 };
export const NARROW = { nodeH: 52, gapY: 8, indent: 32, icon: 36, pad: 6, gap: 8, knob: 40, maxWidth: 560 };

/** Wide if every column of the deepest tree fits at its minimum width. */
export function treeMode(width: number, maxDepth: number): TreeMode {
  return (width - WIDE.gapX * maxDepth) / (maxDepth + 1) >= WIDE.minW ? 'wide' : 'narrow';
}

/** Depth of the deepest node below (and including) a root. */
export function treeDepth(root: string, children: (id: string) => string[]): number {
  const kids = children(root);
  return kids.length ? 1 + Math.max(...kids.map((k) => treeDepth(k, children))) : 0;
}

/**
 * Place one tree. `maxDepth` is the deepest of all the trees shown, so that every tree gets the same columns and
 * mode. Arrowheads end at the child's edge. Narrow rows grow to `heightOf` a node at its width, when that is taller
 * (a name that wraps on a phone).
 */
export function layoutTree(root: string, children: (id: string) => string[], width: number, maxDepth: number,
  heightOf?: (id: string, w: number) => number): TreeLayout {
  const mode = treeMode(width, maxDepth);
  const nodes: NodeBox[] = [];
  const edges: TreeEdge[] = [];
  const byId = new Map<string, NodeBox>();
  const add = (n: NodeBox) => { nodes.push(n); byId.set(n.id, n); };

  if (mode === 'wide') {
    const w = Math.min(WIDE.maxW, (width - WIDE.gapX * maxDepth) / (maxDepth + 1));
    const { nodeH: h, gapX, gapY } = WIDE;
    let lastRow = 0;
    const place = (id: string, depth: number, row: number) => {
      add({ id, depth, x: depth * (w + gapX), y: row * (h + gapY), w, h });
      children(id).forEach((k, i) => place(k, depth + 1, i === 0 ? row : ++lastRow));
    };
    place(root, 0, 0);
    for (const n of nodes) for (const k of children(n.id)) {
      const c = byId.get(k)!;
      const x0 = n.x + n.w, trunk = x0 + gapX / 2, y0 = n.y + h / 2, y1 = c.y + h / 2;
      edges.push({ from: n.id, to: k, d: y0 === y1 ? `M${x0} ${y0}H${c.x}` : `M${x0} ${y0}H${trunk}V${y1}H${c.x}` });
    }
    return { mode, nodes, edges, width, height: (lastRow + 1) * (h + gapY) - gapY };
  }

  // An outline wider than a phone would only stretch its nodes
  const { nodeH: h, gapY, indent, icon, pad } = NARROW;
  const outer = Math.min(width, NARROW.maxWidth);
  let y = 0;
  const place = (id: string, depth: number) => {
    const x = depth * indent, w = outer - x, hh = Math.max(h, Math.ceil(heightOf?.(id, w) ?? h));
    add({ id, depth, x, y, w, h: hh });
    y += hh + gapY;
    for (const k of children(id)) place(k, depth + 1);
  };
  place(root, 0);
  for (const n of nodes) for (const k of children(n.id)) {
    const c = byId.get(k)!;
    const trunk = n.x + pad + icon / 2;
    edges.push({ from: n.id, to: k, d: `M${trunk} ${n.y + n.h}V${c.y + c.h / 2}H${c.x}` });
  }
  return { mode, nodes, edges, width, height: y - gapY };
}
