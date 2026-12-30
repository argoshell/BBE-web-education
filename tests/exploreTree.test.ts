// The home page's map of explorables: the catalog's prerequisites, the chapters in the order of Beer's (2023) essay, the
// layout of a chapter, and the progress kept in the browser.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  chapterOf, chapterRoots, chapters, childrenInChapter, earlierPrereqs, explorableById, explorables, leadsTo, mapStart,
} from '../src/ui/explore/catalog';
import { explorableIdFromHash, markVisited, nodeStatus, readProgress, recordGoal } from '../src/ui/explore/progress';
import { ICONS } from '../src/ui/explore/tree/iconArt';
import { layoutChapter, NARROW, WIDE, type NodeBox } from '../src/ui/explore/tree/layout';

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

  it('starts from one explorable, and nothing builds on itself', () => {
    expect(explorables.filter((e) => e.requires.length === 0).map((e) => e.id)).toEqual([mapStart]);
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
    expect(earlierPrereqs('homeostatic')).toEqual(['ashby3']);
    expect(earlierPrereqs('ultrastable')).toEqual(['ctrnn-maps', 'ashby3']);
  });

  it('links both ways', () => {
    for (const e of explorables) for (const r of e.requires) expect(leadsTo(r).map((x) => x.id)).toContain(e.id);
  });
});

describe('chapters', () => {
  it('put every explorable in exactly one chapter', () => {
    const all = chapters.flatMap((c) => c.members);
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(explorables.map((e) => e.id).sort());
    expect(new Set(chapters.map((c) => c.id)).size).toBe(chapters.length);
  });

  it('keep what an explorable builds on in its own chapter or an earlier one', () => {
    for (const e of explorables) for (const r of e.requires) expect(chapterOf(r), `${e.id} needs ${r}`).toBeLessThanOrEqual(chapterOf(e.id));
  });

  it('start the map with Ashby, then the CTRNN pages', () => {
    expect(chapters.map((c) => c.id)).toEqual(['origins', 'dynamics', 'life', 'bbe', 'adapt', 'state', 'time', 'others', 'explain']);
    expect(chapterRoots(chapters[0])).toEqual([mapStart]);
    expect(chapters[0].members).toEqual(['ashby1', 'ashby2', 'ashby3']);
    expect(chapters[1].members).toEqual(['ctrnn', 'ctrnn-maps', 'computer', 'laws']);
    expect(chapters.find((c) => c.id === 'time')!.members).toEqual(['sequence', 'anotb', 'learning', 'rlctrnn', 'onecircuit']);
  });

  it('mark what an explorable builds on in earlier chapters, but not the CTRNN page', () => {
    const marked = Object.fromEntries(explorables.map((e) => [e.id, earlierPrereqs(e.id)]).filter(([, k]) => k.length));
    expect(marked).toEqual({
      ctrnn: ['ashby3'], homeostatic: ['ashby3'], ultrastable: ['ctrnn-maps', 'ashby3'], rhythm: ['ctrnn-maps'], infodyn: ['visual', 'relcat'], factory: ['ashby2'], glider: ['ashby2'], viability: ['ashby2'], computer: ['ashby1'], braking: ['ashby1'], limits: ['ctrnn-maps'], evolution: ['ctrnn-maps'], reactive: ['ctrnn-maps'], onecircuit: ['visual', 'walker'],
    });
  });

  it('give every chapter a claim, a section of the essay, and short names for what is planned', () => {
    for (const c of chapters) {
      expect(c.claim.length).toBeGreaterThan(20);
      expect(c.essay).toMatch(/^§\d/);
      for (const p of c.planned) expect(p.length).toBeLessThanOrEqual(36);
      expect(c.members.length + c.planned.length, c.id).toBeGreaterThan(0);
    }
  });

  it('keep the homeostasis pages in a chapter on adaptivity, after the one on bodies', () => {
    const at = (id: string) => chapters.findIndex((c) => c.id === id);
    expect(chapters[at('adapt')].members).toEqual(['homeostatic', 'extended', 'ultrastable', 'rhythm']);
    expect(at('adapt')).toBe(at('bbe') + 1);
    expect(chapters[at('life')].members).toEqual(['factory', 'glider', 'viability', 'metabolism']);
  });
});

describe('chapter layout', () => {
  it('holds all of a chapter\'s explorables, inside its width, without overlaps', () => {
    for (const c of chapters) for (const [width, mode] of [[384, 'wide'], [324, 'narrow'], [250, 'narrow']] as const) {
      const L = layoutChapter(chapterRoots(c), childrenInChapter(c), width, mode);
      expect(L.nodes.map((n) => n.id).sort()).toEqual([...c.members].sort());
      for (const n of L.nodes) expect(n.x + n.w).toBeLessThanOrEqual(width);
      for (let i = 0; i < L.nodes.length; i++) for (let j = i + 1; j < L.nodes.length; j++) expect(apart(L.nodes[i], L.nodes[j])).toBe(true);
    }
  });

  it('lets a row grow to fit a name that wraps, keeping rows apart and connectors on their nodes', () => {
    const grow = (id: string) => (id.length % 3 === 0 ? 90 : id.length % 3 === 1 ? 52 : 70);
    for (const c of chapters) for (const mode of ['wide', 'narrow'] as const) {
      const m = mode === 'wide' ? WIDE : NARROW;
      const L = layoutChapter(chapterRoots(c), childrenInChapter(c), 320, mode, grow);
      const at = new Map(L.nodes.map((n) => [n.id, n]));
      for (const n of L.nodes) expect(n.h).toBe(Math.max(m.nodeH, grow(n.id)));
      for (let i = 1; i < L.nodes.length; i++) {
        const gap = L.nodes[i].y - (L.nodes[i - 1].y + L.nodes[i - 1].h);
        expect(gap).toBe(L.nodes[i].depth === 0 ? m.outlineGap : m.gapY);
      }
      expect(L.height).toBe(Math.max(0, ...L.nodes.map((n) => n.y + n.h)));
      expect(L.edges.length).toBe(L.nodes.length - chapterRoots(c).length);
      for (const e of L.edges) {
        const [, , y0, y1] = e.d.match(/^M([\d.]+) ([\d.]+)V([\d.]+)H/)!.map(Number);
        expect(y0).toBe(at.get(e.from)!.y + at.get(e.from)!.h);
        expect(y1).toBe(at.get(e.to)!.y + at.get(e.to)!.h / 2);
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

  it('names a goal by its id, or by its text whatever its punctuation, case or spelling', () => {
    const s = fake();
    recordGoal('glider', "Find a glider's neighbour, at the centre.", true, s);
    recordGoal('glider', 'Find a glider’s neighbor at the center', false, s);
    expect(nodeStatus('glider', [], readProgress(s))).toMatchObject({ goalsMet: 1, goalsSeen: 1 });
  });

  it('gathers the versions stored for a goal whose text changed as it was met', () => {
    const s = fake();
    s.setItem('bbe-explore-progress', JSON.stringify({ walker: { visited: true, goals: { 'Walk 60 units. Best so far: 0.': false, 'Walk 60 units. Best so far: 61.': true } } }));
    recordGoal('walker', 'walk-60', false, s);
    expect(nodeStatus('walker', [], readProgress(s))).toMatchObject({ goalsMet: 1, goalsSeen: 1 });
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
