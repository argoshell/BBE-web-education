// Layout of one chapter of the home page's map: its explorables as outlines, one under another, each an explorable
// and the ones after it in the chapter indented below it. Wide screens and phones differ only in the node metrics.

export type TreeMode = 'wide' | 'narrow';
export interface NodeBox { id: string; depth: number; x: number; y: number; w: number; h: number }
export interface TreeEdge { from: string; to: string; d: string }
export interface SectionLayout { mode: TreeMode; nodes: NodeBox[]; edges: TreeEdge[]; width: number; height: number }

/** Inside a node: its least height, the icon, padding and the gap after the icon. Outlines: the indent of a child, the
 * gap between rows (room for the mark on a node's top corner, tree.css) and between outlines. */
export interface Metrics { nodeH: number; icon: number; pad: number; gap: number; indent: number; gapY: number; outlineGap: number }
export const WIDE: Metrics = { nodeH: 64, icon: 44, pad: 8, gap: 10, indent: 44, gapY: 12, outlineGap: 20 };
export const NARROW: Metrics = { nodeH: 52, icon: 36, pad: 6, gap: 8, indent: 32, gapY: 10, outlineGap: 16 };

/** Height of a node at a width, when its name wraps (measured by the page). */
export type HeightOf = (id: string, w: number, m: Metrics) => number;

interface Row { id: string; depth: number; h: number }

/** One outline: an explorable followed by the ones after it, a level deeper. */
function outline(root: string, children: (id: string) => string[], w: number, m: Metrics, heightOf?: HeightOf): Row[] {
  const rows: Row[] = [];
  const walk = (id: string, depth: number) => {
    rows.push({ id, depth, h: Math.max(m.nodeH, Math.ceil(heightOf?.(id, w - depth * m.indent, m) ?? 0)) });
    for (const k of children(id)) walk(k, depth + 1);
  };
  walk(root, 0);
  return rows;
}

/** A chapter: its outlines one under another, as wide as the chapter, with connectors from each node to those after it. */
export function layoutChapter(roots: string[], children: (id: string) => string[], width: number, mode: TreeMode,
  heightOf?: HeightOf): SectionLayout {
  const m = mode === 'wide' ? WIDE : NARROW;
  const trunk = m.pad + m.icon / 2;
  const nodes: NodeBox[] = [];
  const edges: TreeEdge[] = [];
  let y = 0;
  roots.forEach((root, j) => {
    if (j) y += m.outlineGap - m.gapY;
    const at = new Map<string, NodeBox>();
    for (const r of outline(root, children, width, m, heightOf)) {
      const n = { id: r.id, depth: r.depth, x: r.depth * m.indent, y, w: width - r.depth * m.indent, h: r.h };
      nodes.push(n); at.set(n.id, n);
      y += r.h + m.gapY;
    }
    for (const n of at.values()) for (const k of children(n.id)) {
      const c = at.get(k)!;
      edges.push({ from: n.id, to: k, d: `M${n.x + trunk} ${n.y + n.h}V${c.y + c.h / 2}H${c.x}` });
    }
  });
  return { mode, nodes, edges, width, height: Math.max(0, y - m.gapY) };
}
