// The sandbox's library as a whole, opened the way the page opens it: every entry compiles and runs to its end, its
// opening settings and its link back to the site name things that exist, and the requests the page makes for it (the
// run, the resting states, and the view it opens on) come back, within a time a person would wait.

import { describe, expect, it } from 'vitest';
import { findLimitCycle, nontrivial } from '../src/sim/sandbox/cycles';
import { findEquilibria } from '../src/sim/sandbox/equilibria';
import { sandboxJobs, type RunResult } from '../src/sim/sandbox/jobs';
import { DEFAULT_ENTRY, entryById, library, libraryGroups } from '../src/sim/sandbox/library';
import type { LibraryEntry, ViewId } from '../src/sim/sandbox/library/types';
import { compileModel, type Model } from '../src/sim/sandbox/model';
import { startOf } from '../src/sim/sandbox/run';
import { explorableById } from '../src/ui/explore/catalog';
import { labs } from '../src/ui/labs/catalog';
import { BLANK, boxOf, entryState, seedsOf, stateFromUrl, tryCompile } from '../src/ui/sandbox/state';
import { VIEW_IDS } from '../src/ui/sandbox/views';

const withP = (m: Model, set: Record<string, number>) => { const p = Array.from(m.p0); for (const [k, v] of Object.entries(set)) { expect(m.indexOfParam(k), k).toBeGreaterThanOrEqual(0); p[m.indexOfParam(k)] = v; } return p; };

describe('sandbox library: the whole of it', () => {
  it('ids are unique and well formed, groups are listed, and the default entry exists', () => {
    expect(library.length).toBeGreaterThanOrEqual(55);
    expect(new Set(library.map((e) => e.id)).size).toBe(library.length);
    const groups = libraryGroups.map((g) => g.id);
    expect(new Set(groups).size).toBe(groups.length);
    for (const e of library) {
      expect(e.id, e.id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(groups, e.id).toContain(e.group);
      expect(e.title.length, e.id).toBeGreaterThan(3);
      expect(e.title.length, e.id).toBeLessThan(80);
      expect(e.about.length, e.id).toBeGreaterThan(30);
      expect(e.tryIt.length, e.id).toBeGreaterThan(0);
      for (const t of e.tryIt) { expect(VIEW_IDS, e.id).toContain(t.view); expect(t.text.length, e.id).toBeGreaterThan(20); }
    }
    // Every group has something in it, and every entry can be found by its id
    for (const g of groups) expect(library.some((e) => e.group === g), g).toBe(true);
    expect(entryById(DEFAULT_ENTRY)?.id).toBe(DEFAULT_ENTRY);
    expect(entryById(undefined)).toBeUndefined();
    expect(entryById('no-such-model')).toBeUndefined();
  });

  it('every link back to the site names a page that exists', () => {
    const labIds = labs.map((l) => l.id);
    for (const e of library) {
      if (!e.from) continue;
      if (e.from.kind === 'explorable') expect(explorableById.has(e.from.id), `${e.id} -> ${e.from.id}`).toBe(true);
      else expect(labIds, e.id).toContain(e.from.id);
    }
    // The models that restate something of this site say where it is
    for (const e of library) if (e.group === 'circuits' || e.group === 'explorables' || e.group === 'ashby') expect(e.from, e.id).toBeDefined();
  });

  it('every entry compiles; its opening settings name states, quantities and parameters the model has', () => {
    for (const e of library) {
      const m = compileModel(e.text), names = [...m.states, ...m.aux], o = e.open ?? {};
      expect(m.title.length, e.id).toBeGreaterThan(3);
      if (o.view) expect(VIEW_IDS, e.id).toContain(o.view);
      for (const s of [o.x, o.y, o.of, ...(o.series ?? [])]) if (s !== undefined) expect(names, `${e.id}: ${s}`).toContain(s);
      if (o.param !== undefined) {
        const k = m.indexOfParam(o.param);
        expect(k, `${e.id}: ${o.param}`).toBeGreaterThanOrEqual(0);
        expect(m.params[k].structural, e.id).toBeFalsy();
      }
      for (const r of [o.xr, o.yr, o.range]) if (r) expect(r[1], e.id).toBeGreaterThan(r[0]);
      if (o.range) expect(o.param, e.id).toBeDefined();
      // A view that needs something the model lacks is not the one to open on
      if (o.view === 'bifurcation') expect(m.params.some((q) => !q.structural), e.id).toBe(true);
      if (o.view === 'rhythm') expect(m.autonomous, e.id).toBe(true);
      // Sliders have room: each parameter's value lies inside its range
      for (const q of m.params) { expect(q.min, `${e.id}: ${q.name}`).toBeLessThanOrEqual(q.value); expect(q.max, `${e.id}: ${q.name}`).toBeGreaterThanOrEqual(q.value); expect(q.max, `${e.id}: ${q.name}`).toBeGreaterThan(q.min); }
    }
  });

  it('the page’s state for an entry survives the address and comes back the same', () => {
    for (const e of library) {
      const s = entryState(e);
      expect(s).toEqual({ text: e.text, over: {}, x0: {}, seed: 1, lib: e.id });
      expect(stateFromUrl(JSON.parse(JSON.stringify(s)))).toEqual(s);
      expect(tryCompile(e.text).model, e.id).toBeDefined();
    }
    expect(tryCompile(BLANK).model).toBeDefined();
    expect(stateFromUrl(null)).toBeNull();
    expect(stateFromUrl({ over: {} })).toBeNull();
    // A broken text is reported with its line, not thrown
    const bad = tryCompile("x' = y\ny' = (1 - x^2*y - x");
    expect(bad.model).toBeUndefined();
    expect(bad.error?.line).toBe(2);
    expect(bad.error?.message.length).toBeGreaterThan(5);
  });
});

// ------------------------------------------------------------------ as the page opens each entry

interface Opened { e: LibraryEntry; m: Model; run: RunResult; ms: Record<string, number> }
const opened = new Map<string, Opened>();
const clock = <T>(ms: Record<string, number>, name: string, f: () => T): T => { const t0 = performance.now(), v = f(); ms[name] = performance.now() - t0; return v; };

/** What the page asks for when an entry is opened: the run, then the resting states from the run's states. */
function openEntry(e: LibraryEntry): Opened {
  const had = opened.get(e.id);
  if (had) return had;
  const m = compileModel(e.text), ref = { text: e.text, p: Array.from(m.p0) }, ms: Record<string, number> = {};
  const run = clock(ms, 'run', () => sandboxJobs['sandbox.run']({ ...ref, x0: null, seed: 1 }));
  const o: Opened = { e, m, run, ms };
  opened.set(e.id, o);
  return o;
}

describe('sandbox library: opened as the page opens it', () => {
  it('every run reaches its end with finite values and comes back as plain data', () => {
    for (const e of library) {
      const { m, run } = openEntry(e);
      // A stop condition is an ending the model asked for
      expect(['end', 'stop'], `${e.id}: ${run.end}`).toContain(run.end);
      expect(run.states.length, e.id).toBe(m.states.length);
      expect(run.aux.length, e.id).toBe(m.aux.length);
      expect(run.t.length, e.id).toBeGreaterThan(10);
      expect(run.t.length, e.id).toBeLessThanOrEqual(12001);
      for (const s of [...run.states, ...run.aux]) { expect(s.length, e.id).toBe(run.t.length); expect(s.every(Number.isFinite), e.id).toBe(true); }
      expect(run.stats.period.length, e.id).toBe(m.states.length + m.aux.length);
      expect(() => structuredClone(run), e.id).not.toThrow();
    }
  }, 240000);

  it('the resting states asked for from each run come back quickly, inside the region searched, and are resting states', () => {
    const slow: string[] = [];
    for (const e of library) {
      const { m, run, ms } = openEntry(e), ref = { text: e.text, p: Array.from(m.p0) };
      const start = startOf(m, m.p0, null, 1), seeds = seedsOf(run, start), box = boxOf(run, start);
      const eq = clock(ms, 'equilibria', () => sandboxJobs['sandbox.equilibria']({ ...ref, starts: seeds, box, t: 0 }));
      if (ms.equilibria > 4000) slow.push(`${e.id} ${Math.round(ms.equilibria)} ms`);
      expect(eq.length, e.id).toBeLessThanOrEqual(60);
      const f = new Float64Array(m.states.length);
      for (const q of eq) {
        q.x.forEach((v, i) => { expect(v, e.id).toBeGreaterThanOrEqual(box[i][0] - 0.05 * (box[i][1] - box[i][0])); expect(v, e.id).toBeLessThanOrEqual(box[i][1] + 0.05 * (box[i][1] - box[i][0])); });
        // Nothing changes there: the rates (or, for a map, the change in one step) are zero to rounding
        m.rhs(q.x, m.p0, 0, f);
        const size = 1 + Math.max(...Array.from(q.x, Math.abs));
        f.forEach((v, i) => expect(Math.abs(m.kind === 'map' ? v - q.x[i] : v), `${e.id}: state ${m.states[i]}`).toBeLessThan(1e-6 * size));
        expect(q.aux.length, e.id).toBe(m.aux.length);
      }
      expect(() => structuredClone(eq), e.id).not.toThrow();
    }
    expect(slow, 'resting-state searches over 4 s').toEqual([]);
  }, 240000);

  it('the view each entry opens on gets its answer', () => {
    const slow: string[] = [];
    const budget: Record<ViewId, number> = { series: 0, portrait: 4000, equilibria: 0, rhythm: 8000, bifurcation: 20000, basins: 30000, chaos: 20000 };
    for (const e of library) {
      const { m, run, ms } = openEntry(e), ref = { text: e.text, p: Array.from(m.p0) }, o = e.open ?? {}, view = o.view ?? 'series';
      const start = startOf(m, m.p0, null, 1), seeds = seedsOf(run, start), box = boxOf(run, start), n = m.states.length;
      const last = run.states.map((s) => s[s.length - 1]);
      const i = Math.max(0, m.states.indexOf(o.x ?? '')), j = n > 1 ? (m.states.indexOf(o.y ?? '') >= 0 && m.states.indexOf(o.y ?? '') !== i ? m.states.indexOf(o.y ?? '') : i === 0 ? 1 : 0) : 0;
      if (view === 'portrait' && n > 1 && m.states.includes(o.x ?? m.states[0]) && m.states.includes(o.y ?? m.states[1])) {
        const eq = sandboxJobs['sandbox.equilibria']({ ...ref, starts: seeds, box, t: 0 });
        const r = clock(ms, 'view', () => sandboxJobs['sandbox.plane']({ ...ref, spec: { i, j, at: last, xr: o.xr ?? [-3, 3], yr: o.yr ?? [-3, 3], t: 0 }, equilibria: eq }));
        expect(r.plane.arrows, e.id).toBeGreaterThan(0);
        expect(r.plane.u.length, e.id).toBe(r.plane.arrows ** 2);
        expect(() => structuredClone(r), e.id).not.toThrow();
      } else if (view === 'bifurcation') {
        const k = m.indexOfParam(o.param ?? m.params.find((q) => !q.structural)!.name), range = o.range ?? [m.params[k].min, m.params[k].max];
        if (m.autonomous || m.kind === 'map') {
          const r = clock(ms, 'view', () => sandboxJobs['sandbox.branches']({ ...ref, k, range, box, starts: seeds, x0: last, cycles: m.kind === 'flow' }));
          // Something is drawn: at least one curve of resting states, or a rhythm
          expect(r.branches.length + r.cycles.length, e.id).toBeGreaterThan(0);
          for (const b of r.bifurcations) { expect(b.lambda, e.id).toBeGreaterThanOrEqual(range[0] - 1e-9); expect(b.lambda, e.id).toBeLessThanOrEqual(range[1] + 1e-9); }
          expect(() => structuredClone(r), e.id).not.toThrow();
        }
      } else if (view === 'basins') {
        const r = clock(ms, 'view', () => sandboxJobs['sandbox.basins']({ ...ref, spec: { i, j: n > 1 ? j : 0, at: Array.from(start), xr: o.xr ?? [-3, 3], yr: n > 1 ? o.yr ?? [-3, 3] : o.xr ?? [-3, 3], res: 24, seed: 1, t: 0 } }));
        expect(r.attractors.length, e.id).toBeGreaterThan(0);
        expect(r.attractors.reduce((s, a) => s + a.count, 0) + r.escaped, e.id).toBe(24 * 24);
      } else if (view === 'chaos') {
        const r = clock(ms, 'view', () => sandboxJobs['sandbox.lyapunov']({ ...ref, x0: null, seed: 1 }));
        expect(r.lyap.exponents.length, e.id).toBe(n);
      } else if (view === 'rhythm') {
        const r = clock(ms, 'view', () => sandboxJobs['sandbox.cycle']({ ...ref, x0: last }));
        expect(['cycle', 'orbit', 'none'], e.id).toContain(r.kind);
      }
      if (ms.view > budget[view]) slow.push(`${e.id} (${view}) ${Math.round(ms.view)} ms`);
    }
    expect(slow, 'opening views over their time').toEqual([]);
  }, 600000);

  it('the rhythm view has an answer for every model that can have one, and never an error', () => {
    const slow: string[] = [];
    for (const e of library) {
      const { m, run, ms } = openEntry(e);
      if (run.end !== 'end') continue;
      const last = run.states.map((s) => s[s.length - 1]);
      const r = clock(ms, 'rhythm', () => sandboxJobs['sandbox.cycle']({ text: e.text, p: Array.from(m.p0), x0: last }));
      if (ms.rhythm > 8000) slow.push(`${e.id} ${Math.round(ms.rhythm)} ms`);
      if (r.kind === 'none') expect(r.why.length, e.id).toBeGreaterThan(10);
      if (r.kind === 'cycle') {
        expect(r.cycle.period, e.id).toBeGreaterThan(0);
        // An exact cycle has its multiplier of 1; one read off the run has none
        if (!r.cycle.approximate) expect(r.cycle.multipliers.length, e.id).toBe(m.states.length);
        else expect(r.cycle.multipliers, e.id).toEqual([]);
      }
      expect(() => structuredClone(r), e.id).not.toThrow();
    }
    expect(slow, 'rhythm searches over 8 s').toEqual([]);
    if (process.env.SB_TIMES) console.log([...opened.values()].map((o) => `${o.e.id.padEnd(26)} ${Object.entries(o.ms).map(([k, v]) => `${k} ${Math.round(v)}`).join('  ')}`).join('\n'));
  }, 600000);
});

// ------------------------------------------------------------------ what the guide says

describe('sandbox guide: its statements', () => {
  const model = (id: string) => compileModel(entryById(id)!.text);

  it('van der Pol: one resting state at the origin with eigenvalues mu/2 ± i sqrt(1 - mu^2/4); x between about -2 and 2, period 6.66', () => {
    const m = model('van-der-pol');
    for (const mu of [1, 0.4, -0.5, -1.2]) {
      const eq = findEquilibria(m, withP(m, { mu }), { box: [[-5, 5], [-5, 5]] });
      expect(eq).toHaveLength(1);
      expect(Math.hypot(eq[0].x[0], eq[0].x[1])).toBeLessThan(1e-9);
      for (const ev of eq[0].eigenvalues) { expect(ev.re).toBeCloseTo(mu / 2, 10); expect(Math.abs(ev.im)).toBeCloseTo(Math.sqrt(1 - (mu * mu) / 4), 10); }
      expect(eq[0].stability).toBe(mu > 0 ? 'unstable' : 'stable');
    }
    const run = sandboxJobs['sandbox.run']({ text: entryById('van-der-pol')!.text, p: Array.from(m.p0), x0: null, seed: 1 });
    expect(run.stats.period[0]).toBeCloseTo(6.66, 1);
    expect(run.stats.min[0]).toBeCloseTo(-2, 1);
    expect(run.stats.max[0]).toBeCloseTo(2, 1);
  });

  it('the excitable cell at I = 0.5: the rhythm’s second multiplier is tiny', () => {
    const m = model('fitzhugh-nagumo'), p = withP(m, { I: 0.5 });
    const c = findLimitCycle(m, p, [0, 0]);
    expect(c!.stable).toBe(true);
    const others = nontrivial(c!.multipliers).map((v) => Math.hypot(v.re, v.im));
    expect(others).toHaveLength(1);
    expect(others[0]).toBeLessThan(1e-3);
  });

  it('Lorenz: tenfold about every 2.5 time units, and 1e-8 grows to the size of the attractor in about 23', () => {
    const e = entryById('lorenz')!, m = compileModel(e.text);
    const r = sandboxJobs['sandbox.lyapunov']({ text: e.text, p: Array.from(m.p0), x0: null, seed: 1 });
    const top = r.lyap.exponents[0];
    expect(top).toBeGreaterThan(0.85);
    expect(top).toBeLessThan(0.96);
    expect(Math.abs(Math.LN10 / top - 2.5)).toBeLessThan(0.25);
    // The two runs: the first time they are more than 1 apart (the attractor is some tens across)
    const k = Array.from(r.apart.d).findIndex((d) => d > 1);
    expect(k).toBeGreaterThan(0);
    expect(r.apart.t[k]).toBeGreaterThan(15);
    expect(r.apart.t[k]).toBeLessThan(31);
    expect(Math.log(1e9) / top).toBeGreaterThan(20);
    expect(Math.log(1e9) / top).toBeLessThan(26);
  });
});
