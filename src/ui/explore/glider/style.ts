// Colors, notation and geometry shared by the glider explorable's figures.

import { gliderRegion, GLIDER_STATES, SQUARE, stateIndex, type Cell, type Form, type PerturbClass, type ProcessKind } from '../../../sim/analysis/glider';
import type { Theme } from '../../theme';
import { reducedMotion } from '../useLive';

/** Beer names the classes after the colors of the arcs in his figure; they are drawn here in similar colors. */
export const CLASS_COLOR: Record<PerturbClass, string> = {
  BLACK: 'var(--text-primary)', BROWN: 'var(--series-4)', BLUE: 'var(--series-1)', ORANGE: 'var(--series-2)',
  GRAY: 'var(--text-muted)', GREEN: 'var(--series-6)',
};
export function classColor(theme: Theme, k: PerturbClass): string {
  return { BLACK: theme.text, BROWN: theme.series[3], BLUE: theme.series[0], ORANGE: theme.series[1], GRAY: theme.muted, GREEN: theme.series[5] }[k];
}
/** The null class of each form: what happens when the environment is empty. */
export const NULL_CLASS: Record<Form, PerturbClass> = { W: 'BLACK', R: 'GRAY' };

/** ON cells in a glider's environment (what perturbs it). */
export const ENV_ON = 'var(--series-7)';

/** Process kinds in Beer's (2015) colors: production blue, destruction red, 1-maintenance black, 0-maintenance white. */
export const PROCESS_COLOR: Record<Exclude<ProcessKind, 'null'>, string> = {
  production: 'var(--series-1)', destruction: 'var(--series-8)', '1-maintenance': 'var(--text-primary)', '0-maintenance': 'var(--surface-1)',
};
export const PROCESS_LABEL: Record<ProcessKind, string> = {
  production: 'production', destruction: 'destruction', '1-maintenance': '1-maintenance', '0-maintenance': '0-maintenance', null: 'null',
};

const ORIENT_TEXT: Record<string, string> = { '0': '0', 'pi/2': 'π/2', pi: 'π', '-pi/2': '−π/2' };
export const splitState = (name: string) => ({ form: name[0], orient: ORIENT_TEXT[name.slice(1, -1)], chirality: name[name.length - 1] });
export const stateOf = (name: string) => GLIDER_STATES[stateIndex.get(name)!];

/** The outline of a set of cells (its outer and inner edges) as an SVG path, cells `size` apart from (r0, c0). */
export function outlinePath(cells: readonly Cell[], size: number, r0: number, c0: number): string {
  const set = new Set(cells.map(([r, c]) => `${r},${c}`));
  const has = (r: number, c: number) => set.has(`${r},${c}`);
  let d = '';
  for (const [r, c] of cells) {
    const x = (c - c0) * size, y = (r - r0) * size;
    if (!has(r - 1, c)) d += `M${x} ${y}h${size}`;
    if (!has(r + 1, c)) d += `M${x} ${y + size}h${size}`;
    if (!has(r, c - 1)) d += `M${x} ${y}v${size}`;
    if (!has(r, c + 1)) d += `M${x + size} ${y}v${size}`;
  }
  return d;
}

/** The region (ON cells and boundary) of a glider state whose square starts at (r, c). */
export const regionAt = (name: string, r: number, c: number): Cell[] =>
  gliderRegion(stateOf(name).on).map(([a, b]): Cell => [a + r, b + c]);

/** The window both editor panels show: rows and columns -2..6 of the frame (where e1..e24 ring the canonical glider). */
export const WIN = { r0: -2, c0: -2, n: 9, size: 40 };
export const CANON_ON: Record<Form, Cell[]> = {
  W: stateOf('W0R').on.map(([r, c]): Cell => [r + SQUARE[0], c + SQUARE[1]]),
  R: stateOf('R0R').on.map(([r, c]): Cell => [r + SQUARE[0], c + SQUARE[1]]),
};
export const canonRegion = (form: Form) => regionAt(`${form}0R`, SQUARE[0], SQUARE[1]);


/** Whether a figure starts playing: not for readers who ask for reduced motion. */
export const autoplay = () => !reducedMotion();
