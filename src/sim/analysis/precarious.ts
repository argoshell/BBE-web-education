// Numbers for the explorable "Precarious and viable" that come from the Game of Life (Beer & Di Paolo 2023; Beer,
// McShaffrey & Gaul 2024), checked in tests/protocell.test.ts.

const bits = (es: number[]) => es.reduce((m, e) => m | (1 << (e - 1)), 0);

/** Environment patterns of the canonical wedge (bit i is cell e(i+1), as in glider.ts): one it survives (a BROWN
 * perturbation, which reverses its heading), and the same with cell e13 added, which destroys it at once and leaves the
 * lattice empty by update 5. */
export const FRAGILE = { survives: bits([6, 15, 17, 18]), dies: bits([6, 13, 15, 17, 18]) };

/** Beer, McShaffrey & Gaul (2024): of the 2^78 configurations of the 78 cells of a glider, its immediate environment and the ring beyond,
 * those whose glider persists to the next step (the viability region's interior), those whose glider perishes at the
 * next step (its boundary), and those with no central glider. Quoted, not recomputed: the tests check only that they
 * add up to 2^78. */
export const INTRINSIC = {
  interior: 183_360_743_800_832n,
  boundary: 143_876_619_822_432_256n,
  outside: 302_231_310_843_676_727_443_456n,
};
