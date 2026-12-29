// The sandbox's views, by the question each answers (the order of the strip).

import type { ViewId } from '../../sim/sandbox/library/types';

export const VIEWS: { id: ViewId; label: string; question: string }[] = [
  { id: 'series', label: 'Over time', question: 'What does each quantity do over one run?' },
  { id: 'portrait', label: 'Portrait', question: 'What path does the state take, and what shapes that path?' },
  { id: 'equilibria', label: 'Resting states', question: 'Where can the system rest, and does it stay there when nudged?' },
  { id: 'rhythm', label: 'Rhythm', question: 'Does it settle into a rhythm, and how firmly is the rhythm held?' },
  { id: 'bifurcation', label: 'Across a parameter', question: 'At which values of a parameter does the behavior change kind?' },
  { id: 'basins', label: 'Basins', question: 'Which starts end where?' },
  { id: 'chaos', label: 'Predictability', question: 'Do runs that start almost together stay together?' },
];

export const VIEW_IDS: string[] = VIEWS.map((v) => v.id);
export const VIEW_NAMES = Object.fromEntries(VIEWS.map((v) => [v.id, v.label])) as Record<ViewId, string>;
