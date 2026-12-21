// A glider as an autopoietic unity: every number checked against Beer (2014), "The cognitive domain of a glider in the
// Game of Life", and Beer (2015), "Characterizing autopoiesis in the Game of Life".

import { describe, expect, it } from 'vitest';
import {
  CLASSES, CLASS_FROM_CANONICAL, cognitiveDomain, coupledRun, couplingSummary, density, emptyLattice, ENV, F, findGliders,
  frameLattice, GLIDER_STATES, glidersNear, gliderRegion, organization, perturb, placeGlider, processCensus,
  randomLattice, regionProcesses, ring, stateIndex, stepLattice, tallyPerturbations, trackGlider, applySym, stateSym,
  type Cell, type PerturbClass,
} from '../src/sim/analysis/glider';

const key = (cs: readonly Cell[]) => cs.map(([r, c]) => `${r},${c}`).sort().join(' ');

/** ON cells of a lattice as (row, column). */
const onCells = (L: ReturnType<typeof emptyLattice>): Cell[] => {
  const out: Cell[] = [];
  L.cells.forEach((v, i) => { if (v) out.push([Math.floor(i / L.cols), i % L.cols]); });
  return out;
};

/** A pattern evolved in a lattice large enough to stand in for an unbounded one, step by step (cells relative to the
 * pattern's first position). */
function evolve(on: readonly Cell[], steps: number): Cell[][] {
  let L = emptyLattice(30, 30);
  for (const [r, c] of on) L.cells[(r + 12) * 30 + c + 12] = 1;
  const out: Cell[][] = [];
  for (let k = 0; k <= steps; k++) {
    out.push(onCells(L).map(([r, c]) => [r - 12, c - 12]));
    L = stepLattice(L);
  }
  return out;
}

describe('glider states (Beer 2014, Section 3)', () => {
  it('are the 16 nonempty 3 x 3 patterns that reappear four updates later, moved one cell diagonally', () => {
    const found: string[] = [];
    for (let m = 1; m < 512; m++) {
      const on: Cell[] = [];
      for (let b = 0; b < 9; b++) if ((m >>> b) & 1) on.push([Math.floor(b / 3), b % 3]);
      const after = evolve(on, 4)[4];
      for (const [dr, dc] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (key(after) === key(on.map(([r, c]): Cell => [r + dr, c + dc]))) found.push(key(on));
      }
    }
    expect(found.length).toBe(16);
    expect(new Set(found)).toEqual(new Set(GLIDER_STATES.map((s) => key(s.on))));
  });

  it('give every state a region of its 5 ON cells and 17 OFF cells, ringed by a 24-cell 1-environment', () => {
    for (const s of GLIDER_STATES) {
      expect(gliderRegion(s.on).length).toBe(22);
      expect(ring(gliderRegion(s.on), 1).length).toBe(24);
    }
    // The canonical W and R share their region, and e1..e24 are its ring
    const W = GLIDER_STATES[stateIndex.get('W0R')!], R = GLIDER_STATES[stateIndex.get('R0R')!];
    expect(key(gliderRegion(W.on))).toBe(key(gliderRegion(R.on)));
    const shifted = (cs: readonly Cell[]) => cs.map(([r, c]): Cell => [r + 1, c + 1]);
    expect(key(ring(shifted(gliderRegion(W.on)), 1))).toBe(key(ENV));
    // The l-environment has 8l + 16 cells (Section 7)
    for (let l = 1; l <= 4; l++) expect(ring(gliderRegion(W.on), l).length).toBe(8 * l + 16);
  });

  it('cycle W0R, RpiL, Wpi/2L, R-pi/2R when left alone, moving one cell down and right every four updates', () => {
    const cyc = ['W0R'];
    let dr = 0, dc = 0;
    for (let k = 0; k < 4; k++) {
      const g = cyc[cyc.length - 1];
      const next = F(g, g[0] === 'W' ? 'BLACK' : 'GRAY')!;
      cyc.push(next.to); dr += next.dr; dc += next.dc;
    }
    expect(cyc).toEqual(['W0R', 'RpiL', 'Wpi/2L', 'R-pi/2R', 'W0R']);
    expect([dr, dc]).toEqual([1, 1]);
    // And so does Life itself
    let L = emptyLattice(20, 20);
    placeGlider(L, 'W0R', 5, 5);
    for (let k = 0; k < 4; k++) L = stepLattice(L);
    expect(glidersNear(L, 6, 6, 0)).toEqual([{ name: 'W0R', r: 6, c: 6 }]);
  });
});

describe('the cognitive domain of a glider (Beer 2014, Sections 4-5)', () => {
  const classes: Record<'W' | 'R', Uint8Array> = { W: new Uint8Array(1 << 24), R: new Uint8Array(1 << 24) };
  const tallies = {
    W: tallyPerturbations('W', undefined, classes.W, true),
    R: tallyPerturbations('R', undefined, classes.R, true),
  };

  it('splits the 2^24 perturbations into the six classes with Beer\'s counts', () => {
    expect(Object.fromEntries(tallies.W.counts)).toMatchObject({ BLACK: 8320, BROWN: 8192, BLUE: 21112, ORANGE: 34816, GRAY: 0, GREEN: 0 });
    expect(Object.fromEntries(tallies.R.counts)).toMatchObject({ GRAY: 15456, GREEN: 7040, BLACK: 0, BROWN: 0, BLUE: 0, ORANGE: 0 });
    expect(tallies.W.destroyed).toBe((1 << 24) - 72440);
    expect(tallies.R.destroyed).toBe((1 << 24) - 22496);
    // 99.57% are lethal for W and 99.87% for R
    expect((100 * tallies.W.destroyed / (1 << 24)).toFixed(2)).toBe('99.57');
    expect((100 * tallies.R.destroyed / (1 << 24)).toFixed(2)).toBe('99.87');
  });

  it('never leaves a glider within one cell other than the one its class names', () => {
    expect(tallies.W.others).toBe(0);
    expect(tallies.R.others).toBe(0);
  });

  it('shares 1,148 perturbations between BLACK and GRAY; 93,788 are knowable and 16,683,428 destroy both forms', () => {
    let shared = 0, union = 0;
    for (let p = 0; p < 1 << 24; p++) {
      const w = classes.W[p], r = classes.R[p];
      if (w || r) union++;
      if (w && r) {
        shared++;
        expect([CLASSES[w - 1], CLASSES[r - 1]]).toEqual(['BLACK', 'GRAY']);
      }
    }
    expect(shared).toBe(1148);
    expect(union).toBe(93788);
    expect((1 << 24) - union).toBe(16683428);
  });

  it('needs ON cells on opposite sides of the glider for any change: a single cell is null or lethal', () => {
    // Alone, 13 of the 24 cells leave the wedge as it would have been and 11 destroy it; for the rocket, 14 and 10
    const single = (form: 'W' | 'R') => ENV.map((_, i) => classes[form][1 << i]);
    expect(single('W').filter((k) => k === CLASSES.indexOf('BLACK') + 1).length).toBe(13);
    expect(single('W').filter((k) => k === 0).length).toBe(11);
    expect(single('R').filter((k) => k === CLASSES.indexOf('GRAY') + 1).length).toBe(14);
    expect(single('R').filter((k) => k === 0).length).toBe(10);
    // Every pattern in a class that changes the glider has two ON cells at least five cells apart
    let closest = 99;
    for (const form of ['W', 'R'] as const) for (let p = 0; p < 1 << 24; p++) {
      const k = classes[form][p];
      if (!k || CLASSES[k - 1] === 'BLACK' || CLASSES[k - 1] === 'GRAY') continue;
      const on = ENV.filter((_, i) => (p >>> i) & 1);
      let spread = 0;
      for (const a of on) for (const b of on) spread = Math.max(spread, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
      closest = Math.min(closest, spread);
    }
    expect(closest).toBe(5);
  }, 30_000);

  it('agrees with a slower search for a sample of patterns', () => {
    for (let p = 0; p < 1 << 24; p += 997) for (const form of ['W', 'R'] as const) {
      const c = perturb(form, p);
      const k = classes[form][p];
      if (!k) { expect(c).toEqual([]); continue; }
      const t = CLASS_FROM_CANONICAL[CLASSES[k - 1]];
      expect(c).toEqual([{ state: stateIndex.get(t.to)!, dr: t.dr, dc: t.dc }]);
    }
  });

  /** The distinct patterns a class's members show on some environment cells (1-based e numbers). */
  const patterns = (form: 'W' | 'R', k: PerturbClass, cells: number[]) => {
    const seen = new Set<number>();
    const idx = CLASSES.indexOf(k) + 1;
    for (let p = 0; p < 1 << 24; p++) if (classes[form][p] === idx) {
      seen.add(cells.reduce((m, e, i) => m | (((p >>> (e - 1)) & 1) << i), 0));
    }
    return seen;
  };
  const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

  it('shows the structure of the BROWN and BLACK classes cell by cell (Figure 4)', () => {
    // BROWN: e6 ON, e13 and e20-e24 OFF, e1-e5 and e7-e12 free, e14-e19 one of four patterns
    expect(patterns('W', 'BROWN', [6])).toEqual(new Set([1]));
    expect(patterns('W', 'BROWN', [13, 20, 21, 22, 23, 24])).toEqual(new Set([0]));
    expect(patterns('W', 'BROWN', [...range(1, 5), ...range(7, 12)]).size).toBe(2 ** 11);
    const brown = [...patterns('W', 'BROWN', range(14, 19))].map((m) => range(0, 5).map((i) => (m >>> i) & 1).join(''));
    expect(brown.sort()).toEqual(['001101', '010110', '111011', '111101']);
    // BLACK: e6, e13 and e20-e24 OFF; e1 and e8-e12 free; e2-e5 and e7 one of 13; e14-e19 one of 10
    expect(patterns('W', 'BLACK', [6, 13, ...range(20, 24)])).toEqual(new Set([0]));
    expect(patterns('W', 'BLACK', [1, ...range(8, 12)]).size).toBe(2 ** 6);
    expect(patterns('W', 'BLACK', [...range(2, 5), 7]).size).toBe(13);
    expect(patterns('W', 'BLACK', range(14, 19)).size).toBe(10);
    // GREEN: e6, e7 and e13 ON, e1-e5 and e24 free, the other 15 cells one of 110 patterns
    expect(patterns('R', 'GREEN', [6, 7, 13])).toEqual(new Set([7]));
    expect(patterns('R', 'GREEN', [...range(8, 12), ...range(14, 23)]).size).toBe(110);
  }, 60_000);
}, 120_000);

describe('the map F on glider states (Beer 2014, Sections 4 and 6)', () => {
  const run = (g: string, ks: PerturbClass[]) => ks.reduce<string | null>((s, k) => (s ? F(s, k)?.to ?? null : null), g);

  it('gives the transitions named in the text', () => {
    expect(F('W0R', 'ORANGE')?.to).toBe('Rpi/2R');
    expect(F('W0R', 'BLUE')?.to).toBe('Wpi/2L');
    expect(F('Wpi/2R', 'BLUE')?.to).toBe('WpiL');
    expect(run('W0R', ['BLUE', 'BROWN', 'GREEN', 'GRAY'])).toBe('WpiL');
    expect(run('W0R', ['BLUE', 'GREEN'])).toBeNull();
  });

  it('has 208 forward paths of five steps from W0R and reaches every state in four', () => {
    const W = GLIDER_STATES.map((s) => s.name);
    const paths = (g: string, k: number): number => (k === 0 ? 1 : CLASSES.reduce((n, c) => {
      const t = F(g, c);
      return t ? n + paths(t.to, k - 1) : n;
    }, 0));
    expect(paths('W0R', 5)).toBe(208);
    let reach = new Set(['W0R']);
    for (let k = 0; k < 4; k++) reach = new Set([...reach].flatMap((g) => CLASSES.map((c) => F(g, c)?.to).filter((x): x is string => !!x)));
    expect(reach).toEqual(new Set(W));
    // W0R to WpiL takes four steps, by exactly two sequences
    const seqs: string[] = [];
    const go = (g: string, seq: PerturbClass[]) => {
      if (seq.length === 4) { if (g === 'WpiL') seqs.push(seq.join(',')); return; }
      for (const c of CLASSES) { const t = F(g, c); if (t) go(t.to, [...seq, c]); }
    };
    go('W0R', []);
    expect(seqs.sort()).toEqual(['BLACK,GREEN,GRAY,BLUE', 'BLUE,BROWN,GREEN,GRAY']);
  });

  it('keeps form under BLUE and GREEN, chirality under GRAY and ORANGE, orientation under BROWN', () => {
    const turnBy = (a: string, b: string) => {
      const ta = GLIDER_STATES[stateIndex.get(a)!].turns, tb = GLIDER_STATES[stateIndex.get(b)!].turns;
      return (tb - ta + 4) % 4;
    };
    for (const s of GLIDER_STATES) for (const k of CLASSES) {
      const t = F(s.name, k);
      if (!t) continue;
      const to = GLIDER_STATES[stateIndex.get(t.to)!];
      expect(to.form === s.form, k).toBe(k === 'BLUE' || k === 'GREEN');
      expect(to.chirality === s.chirality, k).toBe(k === 'GRAY' || k === 'ORANGE');
      const turn = turnBy(s.name, t.to);
      if (k === 'BROWN') expect(turn).toBe(0);
      if (k === 'GRAY' || k === 'BLUE' || k === 'ORANGE') expect(turn % 2).toBe(1);
      if (k === 'BLACK' || k === 'GREEN') expect(turn).toBe(2);
    }
  });

  it('agrees with Life itself for every state, by symmetry', () => {
    // Take one member of each class, turn and mirror it with the glider, and run Life on a torus
    const member = (form: 'W' | 'R', k: PerturbClass) => {
      for (let p = 0; ; p++) {
        const c = perturb(form, p);
        const t = CLASS_FROM_CANONICAL[k];
        if (c.length === 1 && GLIDER_STATES[c[0].state].name === t.to && c[0].dr === t.dr && c[0].dc === t.dc) return p;
      }
    };
    for (const k of CLASSES) {
      const form = CLASS_FROM_CANONICAL[k].form;
      const p = member(form, k);
      for (const s of GLIDER_STATES.filter((x) => x.form === form)) {
        const sym = stateSym(s.name);
        let L = emptyLattice(16, 16);
        // The glider's square and environment, turned about the square's center at (8, 8)
        const put = ([r, c]: Cell) => {
          const [a, b] = applySym(sym, [r - 1, c - 1]);
          L.cells[(a + 7) * 16 + (b + 7)] = 1;
        };
        const canon = GLIDER_STATES[stateIndex.get(`${form}0R`)!].on.map(([r, c]): Cell => [r + 1, c + 1]);
        canon.forEach(put);
        ENV.forEach((e, i) => { if ((p >>> i) & 1) put(e); });
        L = stepLattice(L);
        const t = F(s.name, k)!;
        expect(glidersNear(L, 7 + t.dr, 7 + t.dc, 0).map((g) => g.name), `${s.name} ${k}`).toEqual([t.to]);
      }
    }
  });
});

describe('the structure of each class (Beer 2014, Figure 4)', () => {
  it('says which environment cells must be ON, must be OFF, are free, or are partly constrained', () => {
    const { roles, counts, shared, knowable, destroyed } = cognitiveDomain();
    expect(counts).toEqual({ BLACK: 8320, BROWN: 8192, BLUE: 21112, ORANGE: 34816, GRAY: 15456, GREEN: 7040 });
    expect([shared, knowable, destroyed.W, destroyed.R]).toEqual([1148, 93788, (1 << 24) - 72440, (1 << 24) - 22496]);
    // One letter per cell, e1..e24: I = ON, o = OFF, . = free, ~ = partly constrained
    const code = (k: PerturbClass) => roles[k].map((r) => ({ on: 'I', off: 'o', free: '.', some: '~' })[r]).join('');
    expect(code('BLACK')).toBe('.~~~~o~.....o~~~~~~ooooo');
    expect(code('BROWN')).toBe('.....I......o~~~~~~ooooo');
    expect(code('BLUE')).toBe('.~~~~o~.~~~~I~~~~~~~~~~~');
    expect(code('ORANGE')).toBe('.....I......o~~~~~~~~~~~');
    expect(code('GRAY')).toBe('.~~~~oo~~~~~o~~~~~~~~~~.');
    expect(code('GREEN')).toBe('.....II~~~~~I~~~~~~~~~~.');
  });
}, 30_000);

describe('structural coupling (Beer 2014, Section 7)', () => {
  it('leaves 4,458 of the 72,440 survivable W perturbations alive at level 2, 2,362 at level 5, 2,241 from level 10', () => {
    const { alive, paths } = couplingSummary('W');
    const total = (k: number) => Object.values(alive).reduce((s, a) => s + a![k], 0);
    expect([1, 2, 5, 10, 11, 12].map(total)).toEqual([72440, 4458, 2362, 2241, 2241, 2241]);
    // Only five of the 208 sequences of classes last five updates, and after the second only null classes follow
    expect(paths.length).toBe(5);
    for (const p of paths) for (const k of p.seq.slice(2)) expect(['BLACK', 'GRAY']).toContain(k);
  }, 60_000);

  it('the page\'s examples: the glider lasts 1 and 3 updates, while the debris lasts 4 and hundreds', () => {
    const bits = (...cells: number[]) => cells.reduce((m, e) => m | (1 << (e - 1)), 0);
    const one = bits(1, 2, 6, 15, 17, 18), three = bits(3, 5, 6, 8, 9, 10, 15, 17, 18), orange = bits(6, 15, 20, 21);
    expect(coupledRun('W', one)).toMatchObject({ survived: 1, classes: ['BROWN'] });
    expect(coupledRun('W', three)).toMatchObject({ survived: 3, classes: ['BROWN', 'GRAY', 'BLACK'] });
    expect(coupledRun('W', orange).survived).toBe(12);
    expect(coupledRun('W', orange).classes[0]).toBe('ORANGE');
    // On the page's 30 x 30 torus: cells still ON after the glider is gone
    const onAt = (p: number, ts: number[]) => {
      let L = frameLattice('W', p, 30, 30, 9, 9);
      const out: number[] = [];
      for (let t = 0; t <= Math.max(...ts); t++) { if (ts.includes(t)) out.push(L.cells.reduce((a, b) => a + b, 0)); L = stepLattice(L); }
      return out;
    };
    const a = onAt(one, [2, 4, 5]);
    expect(a[0]).toBeGreaterThan(0); expect(a[1]).toBeGreaterThan(0); expect(a[2]).toBe(0);
    for (const n of onAt(three, [50, 150, 300])) expect(n).toBeGreaterThan(0);
  });

  it('can turn a glider around for good with four cells', () => {
    // A BROWN pattern: e6, e15, e17 and e18
    const p = [6, 15, 17, 18].reduce((m, e) => m | (1 << (e - 1)), 0);
    let L = frameLattice('W', p, 40, 40, 10, 10);
    let g: { name: string; r: number; c: number } | null = { name: 'W0R', r: 11, c: 11 };
    const classes: (string | null)[] = [], at: Cell[] = [];
    for (let k = 0; k < 20 && g; k++) {
      L = stepLattice(L);
      const next = trackGlider(L, g);
      if (next) { classes.push(next.cls); at.push([next.r, next.c]); }
      g = next;
    }
    expect(classes.length).toBe(20);
    expect(classes[0]).toBe('BROWN');
    for (const k of classes.slice(1)) expect(['BLACK', 'GRAY']).toContain(k);
    // Left alone, W0R glides down and to the right; now it glides up and to the left
    expect([at[19][0] - at[15][0], at[19][1] - at[15][1]]).toEqual([-1, -1]);
  });
});

describe('gliders on a lattice', () => {
  it('make 2 production, 2 destruction, 3 1-maintenance and 15 0-maintenance processes at every update', () => {
    let L = emptyLattice(20, 20);
    placeGlider(L, 'W0R', 5, 5);
    for (let k = 0; k < 4; k++) {
      const on = onCells(L);
      const kinds = new Map<string, number>();
      for (const p of regionProcesses(on)) kinds.set(p.kind, (kinds.get(p.kind) ?? 0) + 1);
      expect(Object.fromEntries(kinds)).toEqual({ production: 2, destruction: 2, '1-maintenance': 3, '0-maintenance': 15 });
      L = stepLattice(L);
    }
  });

  it('decay from a random soup to a few percent of cells ON, leaving some gliders', () => {
    for (const seed of [1, 2, 3]) {
      let L = randomLattice(100, 100, 0.5, seed);
      expect(density(L)).toBeCloseTo(0.5, 1);
      for (let t = 0; t < 1000; t++) L = stepLattice(L);
      expect(density(L)).toBeGreaterThan(0.02);
      expect(density(L)).toBeLessThan(0.06);
    }
    let L = randomLattice(100, 100, 0.5, 1);
    for (let t = 0; t < 1000; t++) L = stepLattice(L);
    expect(findGliders(L).length).toBeGreaterThan(0);
  });
});

describe('Life\'s processes and organizations (Beer 2015)', () => {
  it('counts 56 production, 84 1-maintenance, 172 destruction, 199 0-maintenance and 1 null process', () => {
    const { all, classes } = processCensus();
    expect(Object.fromEntries(all)).toEqual({ production: 56, '1-maintenance': 84, destruction: 172, '0-maintenance': 199, null: 1 });
    // 102 classes up to rotation and reflection
    expect(Object.fromEntries(classes)).toEqual({ production: 10, '1-maintenance': 16, destruction: 35, '0-maintenance': 40, null: 1 });
  });

  it('gives a block 16 processes and 84 links, a blinker 30 and 162, a glider 88 and 566', () => {
    const shift = (a: Cell[], b: Cell[]): Cell => {
      const lo = (cs: Cell[]) => cs.reduce((m, [r, c]) => [Math.min(m[0], r), Math.min(m[1], c)], [99, 99]);
      const [a0, a1] = lo(a), [b0, b1] = lo(b);
      return [b0 - a0, b1 - a1];
    };
    const block = evolve([[0, 0], [0, 1], [1, 0], [1, 1]], 1);
    const blinker = evolve([[0, 1], [1, 1], [2, 1]], 2);
    const glider = evolve(GLIDER_STATES[0].on, 4);
    const ob = organization(block.slice(0, 1));
    const ol = organization(blinker.slice(0, 2), shift(blinker[0], blinker[2]));
    const og = organization(glider.slice(0, 4), shift(glider[0], glider[4]));
    expect([ob.processes, ob.links]).toEqual([16, 84]);
    expect([ol.processes, ol.links]).toEqual([30, 162]);
    expect([og.processes, og.links]).toEqual([88, 566]);
    // Each glider update: 2 production, 2 destruction, 3 1-maintenance and 15 0-maintenance processes
    expect(Object.fromEntries(og.kinds)).toEqual({ production: 8, destruction: 8, '1-maintenance': 12, '0-maintenance': 60 });
    expect(Object.fromEntries(ol.kinds)).toEqual({ production: 4, destruction: 4, '1-maintenance': 2, '0-maintenance': 20 });
  });
});

describe("the glider's map F (the explorable's aside)", () => {
  const NULL = { W: 'BLACK', R: 'GRAY' } as const;
  // Direction of travel: the displacement over one undisturbed cycle of four updates
  const dir = (g: string) => {
    let dr = 0, dc = 0, s = g;
    for (let k = 0; k < 4; k++) { const f = F(s, NULL[s[0] as 'W' | 'R'])!; dr += f.dr; dc += f.dc; s = f.to; }
    return [dr, dc];
  };

  it('keeps, reverses or reflects the direction of travel by class', () => {
    const effect = (k: (typeof CLASSES)[number]) => new Set(GLIDER_STATES.flatMap((s) => {
      const f = F(s.name, k);
      if (!f) return [];
      const [a, b] = [dir(s.name), dir(f.to)];
      return [a[0] === b[0] && a[1] === b[1] ? 'kept' : a[0] === -b[0] && a[1] === -b[1] ? 'reversed' : 'reflected'];
    }));
    const expected = { BLACK: 'kept', GRAY: 'kept', BLUE: 'kept', BROWN: 'reversed', ORANGE: 'reversed', GREEN: 'reflected' } as const;
    for (const k of CLASSES) expect([...effect(k)], k).toEqual([expected[k]]);
  });

  it('allows 208 sequences of five perturbations from W0R, and reaches every state within four', () => {
    let level = ['W0R'];
    const seen = new Set(level), reached: number[] = [], paths: number[] = [];
    for (let n = 1; n <= 5; n++) {
      level = level.flatMap((s) => CLASSES.map((k) => F(s, k)?.to).filter((x): x is string => !!x));
      level.forEach((s) => seen.add(s));
      paths.push(level.length); reached.push(seen.size);
    }
    expect(paths).toEqual([4, 10, 28, 76, 208]);
    expect(reached).toEqual([5, 11, 15, 16, 16]);
  });
});
