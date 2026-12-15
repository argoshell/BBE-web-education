// The home page's map of explorables: the catalog's prerequisites, the layout of the map, and the progress kept in the
// browser.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alsoSteps, childrenOf, explorableById, explorables, homeMap, leadsTo } from '../src/ui/explore/catalog';
import { explorableIdFromHash, markVisited, nodeStatus, readProgress, recordGoal } from '../src/ui/explore/progress';
import { descendants, readFolds, shownChildren, writeFolds } from '../src/ui/explore/tree/folds';
import { ICONS } from '../src/ui/explore/tree/iconArt';
import {
  balancedRuns, branchColumnsFit, layoutBranches, layoutStart, NARROW, startMode, startPath, WIDE, type NodeBox,
} from '../src/ui/explore/tree/layout';

const kids = (id: string) => childrenOf(id).map((e) => e.id);
const members = (root: string): string[] => [root, ...kids(root).flatMap(members)];
const path = startPath(homeMap.root, kids);
const branches = kids(path[path.length - 1]);
const inBranches = branches.flatMap(members);
const foldable = (id: string) => !path.includes(id) && kids(id).length > 0;
const apart = (a: NodeBox, b: NodeBox) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
describe('catalog', () => {
  it('has unique ids, known prerequisites, a route and an icon for every explorable', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(new Set(explorables.map((e) => e.id)).size).toBe(explorables.length);
    for (const e of explorables) {
      for (const r of e.requires) expect(explorableById.has(r), `${e.id} requires ${r}`).toBe(true);
      expect(new Set(e.requires).size).toBe(e.requires.length);
      expect(app.includes(`'explore/${e.id}'`), `route for ${e.id}`).toBe(true);
      expect(ICONS[e.id], `icon for ${e.id}`).toBeTruthy();
      expect(e.short.length).toBeLessThanOrEqual(20);
    }
  });

  it('gives every explorable a subtitle and a source, and its page takes its heading from the catalog', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    for (const e of explorables) {
      for (const text of [e.subtitle, e.source]) {
        expect(text.trim().length).toBeGreaterThan(5);
        expect((text.match(/\*/g) ?? []).length % 2, `italics in ${e.id}`).toBe(0);
      }
      const m = app.match(new RegExp(`'explore/${e.id}': page\\(\\(\\) => import\\('\\./([^']+)'\\)`));
      expect(m, `route for ${e.id}`).toBeTruthy();
      expect(readFileSync(`src/${m![1]}.tsx`, 'utf8')).toContain(`<Article id="${e.id}"`);
    }
  });

  it('forms one map: a path to start on, then branches after its last step, and nothing builds on itself', () => {
    expect(path).toEqual(['ashby1', 'ashby2', 'ashby3', 'ctrnn']);
    expect([...path, ...inBranches].sort()).toEqual(explorables.map((e) => e.id).sort());
    expect(explorables.filter((e) => e.requires.length === 0).map((e) => e.id)).toEqual([homeMap.root]);
    const reaches = (from: string, to: string, seen = new Set<string>()): boolean =>
      explorableById.get(from)!.requires.some((r) => r === to || (!seen.has(r) && (seen.add(r), reaches(r, to, seen))));
    for (const e of explorables) expect(reaches(e.id, e.id), e.id).toBe(false);
    // Every prerequisite comes earlier in the list, so the list is a reading order
    const at = new Map(explorables.map((e, i) => [e.id, i]));
    for (const e of explorables) for (const r of e.requires) expect(at.get(r)!).toBeLessThan(at.get(e.id)!);
  });

  it('puts the networks that take up ultrastability after the CTRNN pages they need, marked as also after the Homeostat', () => {
    const parent = (id: string) => explorableById.get(id)!.requires[0];
    expect(parent('homeostatic')).toBe('ctrnn');
    expect(parent('ultrastable')).toBe('ctrnn-maps');
    const marked = Object.fromEntries(explorables.map((e) => [e.id, alsoSteps(e.id, path)]).filter(([, k]) => k.length));
    expect(marked).toEqual({ homeostatic: [3], ultrastable: [3] });
    expect(path[2]).toBe('ashby3');
  });

  it('links both ways', () => {
    for (const e of explorables) for (const r of e.requires) expect(leadsTo(r).map((x) => x.id)).toContain(e.id);
  });
});

describe('map layout', () => {
  it('puts the steps in a row on a desktop and one under another on a phone', () => {
    // The home page's content is 1,208 px wide on a 1,280 px screen, about 977 on a 1,024 px one, 358 on a 390 px phone
    for (const w of [1208, 977, 800]) expect(startMode(path.length, w)).toBe('wide');
    // A tablet held upright gets the steps one under another rather than names broken mid-word
    for (const w of [736, 358]) expect(startMode(path.length, w)).toBe('narrow');
  });

  it('puts the branches in three even columns on a desktop, in catalog order, and in one on a phone', () => {
    for (const w of [1208, 977]) {
      const L = layoutBranches(branches, kids, w);
      expect(L.mode).toBe('wide');
      expect(L.columns).toEqual([['ctrnn-maps', 'walker', 'chemotaxis'], ['visual'], ['learning', 'rlctrnn', 'pce', 'homeostatic']]);
    }
    expect(branchColumnsFit(358, branches.length)).toBe(1);
    const P = layoutBranches(branches, kids, 358);
    expect(P.mode).toBe('narrow');
    expect(P.columns).toEqual([branches]);
  });

  it('fits the whole map in one screen of a desktop, deepest two levels', () => {
    const S = layoutStart(path, 1208), B = layoutBranches(branches, kids, 1208);
    // Five rows in the tallest column
    expect(B.height).toBe(5 * WIDE.nodeH + WIDE.gapY + 3 * WIDE.branchGap);
    expect(S.height + B.height).toBeLessThan(460);
    expect(Math.max(...B.nodes.map((n) => n.depth))).toBe(1);
  });

  it('splits items in order into runs with the shortest tallest run', () => {
    expect(balancedRuns([2, 2, 1, 5, 1, 1, 1, 2], 3, 0)).toEqual({ runs: [[0, 1, 2], [3], [4, 5, 6, 7]], tallest: 5 });
    expect(balancedRuns([2, 2, 1, 5, 1, 1, 1, 2], 2, 0).tallest).toBe(10);
    expect(balancedRuns([3, 1], 4, 1)).toEqual({ runs: [[0], [1]], tallest: 3 });
    expect(balancedRuns([1, 1, 1], 1, 2)).toEqual({ runs: [[0, 1, 2]], tallest: 7 });
  });

  for (const width of [1208, 1100, 977, 900, 760, 700, 600, 358, 300]) {
    it(`places every node without overlaps at width ${width}`, () => {
      const S = layoutStart(path, width);
      expect(S.nodes.map((n) => n.id)).toEqual(path);
      expect(S.edges).toHaveLength(path.length - 1);
      S.nodes.forEach((n, i) => {
        expect(n.x).toBeGreaterThanOrEqual(0);
        expect(n.x + n.w).toBeLessThanOrEqual(width + 1e-9);
        expect(n.w).toBeGreaterThanOrEqual(S.mode === 'wide' ? WIDE.stepMinW : width >= 358 ? 300 : 110);
        if (i === 0) return;
        const p = S.nodes[i - 1];
        // Each step after the last: to its right in a row, below it otherwise, with room for the arrow
        if (S.mode === 'wide') { expect(n.y).toBe(0); expect(n.x - (p.x + p.w)).toBeCloseTo(WIDE.stepGapX); }
        else { expect(n.x).toBe(0); expect(n.y - (p.y + p.h)).toBe(NARROW.stepGapY); }
      });

      const B = layoutBranches(branches, kids, width);
      expect(B.columns.flat()).toEqual(branches);
      expect(B.nodes.map((n) => n.id).sort()).toEqual(inBranches.slice().sort());
      expect(B.edges).toHaveLength(inBranches.length - branches.length);
      for (const n of B.nodes) {
        expect(n.x).toBeGreaterThanOrEqual(0);
        expect(n.x + n.w).toBeLessThanOrEqual(Math.min(width, B.mode === 'narrow' ? NARROW.maxWidth : width) + 1e-9);
        expect(n.y + n.h).toBeLessThanOrEqual(B.height + 1e-9);
        expect(n.w).toBeGreaterThanOrEqual(width >= 358 ? 150 : 110);
      }
      for (let i = 0; i < B.nodes.length; i++) for (let j = i + 1; j < B.nodes.length; j++) {
        expect(apart(B.nodes[i], B.nodes[j]), `${B.nodes[i].id} and ${B.nodes[j].id} at ${width}`).toBe(true);
      }
      // A child sits below its parent, indented, and every branch keeps to its column
      const at = new Map(B.nodes.map((n) => [n.id, n]));
      for (const n of B.nodes) for (const k of kids(n.id)) {
        const c = at.get(k)!;
        expect(c.depth).toBe(n.depth + 1);
        expect(c.y).toBeGreaterThan(n.y);
        expect(c.x).toBeGreaterThan(n.x);
        expect(c.x + c.w).toBeCloseTo(n.x + n.w);
      }
    });
  }
});

describe('folding', () => {
  const fake = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  };

  it('shows everything on a first visit; only explorables in the branches with children fold', () => {
    expect(readFolds(foldable, fake()).size).toBe(0);
    expect(inBranches.filter(foldable)).toEqual(['ctrnn-maps', 'walker', 'visual', 'homeostatic']);
  });

  it('remembers what was folded, drops what can no longer fold, and survives broken storage', () => {
    const s = fake();
    writeFolds(new Set(['visual', 'walker']), s);
    expect([...readFolds(foldable, s)].sort()).toEqual(['visual', 'walker']);
    writeFolds(new Set(), s);
    expect(readFolds(foldable, s).size).toBe(0);
    // The old first-visit fold after CTRNNs is now a step of the path
    s.setItem('bbe-explore-folded', JSON.stringify(['ctrnn', 'pce', 'visual', 'nope', 3]));
    expect([...readFolds(foldable, s)]).toEqual(['visual']);
    s.setItem('bbe-explore-folded', '{broken');
    expect(readFolds(foldable, s).size).toBe(0);
    s.setItem('bbe-explore-folded', '{"a":1}');
    expect(readFolds(foldable, s).size).toBe(0);
    expect(readFolds(foldable, null).size).toBe(0);
    const throws = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
    expect(readFolds(foldable, throws).size).toBe(0);
    expect(() => writeFolds(new Set(['visual']), throws)).not.toThrow();
  });

  it('lets a row grow to fit a name that wraps, keeping rows apart and connectors on their nodes', () => {
    const grow = (id: string) => (id.length % 3 === 0 ? 90 : id.length % 3 === 1 ? 52 : 70);
    for (const width of [1208, 358, 300]) {
      const S = layoutStart(path, width, grow);
      if (S.mode === 'wide') for (const n of S.nodes) expect(n.h).toBe(Math.max(64, ...path.map(grow)));
      else for (const n of S.nodes) expect(n.h).toBe(Math.max(NARROW.nodeH, grow(n.id)));
      const B = layoutBranches(branches, kids, width, grow);
      const m = B.mode === 'wide' ? WIDE : NARROW;
      const at = new Map(B.nodes.map((n) => [n.id, n]));
      for (const n of B.nodes) expect(n.h).toBe(Math.max(m.nodeH, grow(n.id)));
      for (const col of B.columns) {
        const ns = B.nodes.filter((n) => col.some((r) => members(r).includes(n.id)));
        for (let i = 1; i < ns.length; i++) {
          const gap = ns[i].y - (ns[i - 1].y + ns[i - 1].h);
          expect(gap).toBe(ns[i].depth === 0 ? m.branchGap : m.gapY);
        }
      }
      expect(B.height).toBe(Math.max(...B.nodes.map((n) => n.y + n.h)));
      for (const e of B.edges) {
        const [, , y0, y1] = e.d.match(/^M([\d.]+) ([\d.]+)V([\d.]+)H/)!.map(Number);
        expect(y0).toBe(at.get(e.from)!.y + at.get(e.from)!.h);
        expect(y1).toBe(at.get(e.to)!.y + at.get(e.to)!.h / 2);
      }
    }
  });

  it('lays out any folding without overlaps, every branch staying where it was', () => {
    const fold = inBranches.filter(foldable);
    for (const width of [1208, 977, 358]) {
      const full = layoutBranches(branches, kids, width);
      for (let mask = 0; mask < 1 << fold.length; mask++) {
        const f = new Set(fold.filter((_, i) => mask & (1 << i)));
        const L = layoutBranches(branches, shownChildren(f, kids), width, undefined, kids);
        const hidden = new Set([...f].flatMap((id) => descendants(id, kids)));
        expect(L.nodes.map((n) => n.id).sort()).toEqual(inBranches.filter((id) => !hidden.has(id)).sort());
        expect(L.columns).toEqual(full.columns);
        for (let i = 0; i < L.nodes.length; i++) for (let j = i + 1; j < L.nodes.length; j++) expect(apart(L.nodes[i], L.nodes[j])).toBe(true);
        for (const n of L.nodes) expect(n.x).toBe(full.nodes.find((m) => m.id === n.id)!.x);
      }
    }
  });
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
    expect(nodeStatus('homeostatic', ['ctrnn', 'ashby3'], p).next).toBe(false);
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
