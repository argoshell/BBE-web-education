// The home page's trees of explorables: the catalog's prerequisites, the layout of the trees, and the progress kept
// in the browser.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { childrenOf, explorableById, explorables, leadsTo, trees } from '../src/ui/explore/catalog';
import { explorableIdFromHash, markVisited, nodeStatus, readProgress, recordGoal } from '../src/ui/explore/progress';
import { ICONS } from '../src/ui/explore/tree/iconArt';
import { layoutTree, treeDepth, treeMode } from '../src/ui/explore/tree/layout';

const kids = (id: string) => childrenOf(id).map((e) => e.id);
const maxDepth = Math.max(...trees.map((t) => treeDepth(t.root, kids)));
const members = (root: string): string[] => [root, ...kids(root).flatMap(members)];

describe('catalog', () => {
  it('has unique ids, known prerequisites, a route and an icon for every explorable', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(new Set(explorables.map((e) => e.id)).size).toBe(explorables.length);
    for (const e of explorables) {
      for (const r of e.requires) expect(explorableById.has(r), `${e.id} requires ${r}`).toBe(true);
      expect(new Set(e.requires).size).toBe(e.requires.length);
      expect(app.includes(`'explore/${e.id}'`), `route for ${e.id}`).toBe(true);
      expect(ICONS[e.id], `icon for ${e.id}`).toBeTruthy();
      expect(e.short.length).toBeLessThanOrEqual(18);
    }
  });

  it('forms trees: every explorable is in exactly one, and nothing builds on itself', () => {
    const all = trees.flatMap((t) => members(t.root));
    expect(all.slice().sort()).toEqual(explorables.map((e) => e.id).sort());
    for (const t of trees) expect(explorableById.get(t.root)!.requires).toEqual([]);
    const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
      explorableById.get(from)!.requires.some((r) => r === to || (!seen.has(r) && (seen.add(r), reaches(r, to, seen))));
    for (const e of explorables) expect(reaches(e.id, e.id), e.id).toBe(false);
    // Every prerequisite comes earlier in the list, so the list is a reading order
    const at = new Map(explorables.map((e, i) => [e.id, i]));
    for (const e of explorables) for (const r of e.requires) expect(at.get(r)!).toBeLessThan(at.get(e.id)!);
  });

  it('links both ways', () => {
    for (const e of explorables) for (const r of e.requires) expect(leadsTo(r).map((x) => x.id)).toContain(e.id);
  });
});

describe('tree layout', () => {
  it('is wide on a desktop and narrow on a phone', () => {
    // The home page's content is 1,208 px wide on a 1,280 px screen, 358 px on a 390 px phone
    expect(treeMode(1208, maxDepth)).toBe('wide');
    expect(treeMode(358, maxDepth)).toBe('narrow');
  });

  for (const width of [1208, 1100, 900, 760, 600, 358, 300]) {
    it(`places every node without overlaps at width ${width}`, () => {
      for (const t of trees) {
        const L = layoutTree(t.root, kids, width, maxDepth);
        const ids = members(t.root);
        expect(L.nodes.map((n) => n.id).sort()).toEqual(ids.slice().sort());
        expect(L.edges).toHaveLength(ids.length - 1);
        for (const n of L.nodes) {
          expect(n.x).toBeGreaterThanOrEqual(0);
          expect(n.x + n.w).toBeLessThanOrEqual(Math.min(width, L.mode === 'narrow' ? 560 : width) + 1e-9);
          expect(n.y + n.h).toBeLessThanOrEqual(L.height + 1e-9);
          expect(n.w).toBeGreaterThanOrEqual(width >= 358 ? 150 : 110);
        }
        for (let i = 0; i < L.nodes.length; i++) for (let j = i + 1; j < L.nodes.length; j++) {
          const a = L.nodes[i], b = L.nodes[j];
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect(apart, `${a.id} and ${b.id} at ${width}`).toBe(true);
        }
        // A child sits after its parent: to its right when wide, below and indented when narrow
        const at = new Map(L.nodes.map((n) => [n.id, n]));
        for (const n of L.nodes) for (const k of kids(n.id)) {
          const c = at.get(k)!;
          expect(c.depth).toBe(n.depth + 1);
          if (L.mode === 'wide') expect(c.x).toBeGreaterThan(n.x + n.w);
          else { expect(c.y).toBeGreaterThan(n.y); expect(c.x).toBeGreaterThan(n.x); }
        }
      }
    });
  }
});

describe('progress', () => {
  const fake = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  it('remembers visits and goals, and a met goal stays met', () => {
    const s = fake();
    markVisited('ctrnn', s);
    recordGoal('ctrnn', 'Make it oscillate.', false, s);
    recordGoal('ctrnn', 'Find a bistable circuit.', true, s);
    recordGoal('ctrnn', 'Find a bistable circuit.', false, s);
    const p = readProgress(s);
    expect(nodeStatus('ctrnn', [], p)).toEqual({ visited: true, goalsMet: 1, goalsSeen: 2, next: false });
    // Next: not visited and everything it builds on visited
    expect(nodeStatus('walker', ['ctrnn'], p).next).toBe(true);
    expect(nodeStatus('homeostatic', ['ashby3', 'ctrnn'], p).next).toBe(false);
    expect(nodeStatus('ashby1', [], p).next).toBe(false);
  });

  it('survives missing or broken storage', () => {
    expect(readProgress(null)).toEqual({});
    expect(readProgress({ getItem: () => '{not json' })).toEqual({});
    expect(readProgress({ getItem: () => '[1,2]' })).toEqual({});
    expect(readProgress({ getItem: () => JSON.stringify({ a: { visited: 'yes', goals: { g: 1 } } }) })).toEqual({ a: { visited: false, goals: { g: false } } });
    expect(() => markVisited('x', { getItem: () => null, setItem: () => { throw new Error('full'); } })).not.toThrow();
  });

  it('reads the explorable from the route', () => {
    expect(explorableIdFromHash('#/explore/ctrnn-maps')).toBe('ctrnn-maps');
    expect(explorableIdFromHash('#/explore')).toBeNull();
    expect(explorableIdFromHash('#/walker')).toBeNull();
  });
});
