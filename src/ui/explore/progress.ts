// Which explorables this browser has opened, and which of their goals it has met. Kept in localStorage only; the home
// page's tree shows it. Nothing is locked by it.

export interface PageProgress { visited: boolean; goals: Record<string, boolean> }
export type Progress = Record<string, PageProgress>;

const KEY = 'bbe-explore-progress';

/** Storage only where the browser allows it (private modes and sandboxed frames may throw). */
function store(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

export function readProgress(s: Pick<Storage, 'getItem'> | null = store()): Progress {
  try {
    const p: unknown = JSON.parse(s?.getItem(KEY) ?? '{}');
    if (!p || typeof p !== 'object' || Array.isArray(p)) return {};
    const out: Progress = {};
    for (const [id, v] of Object.entries(p as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const e = v as { visited?: unknown; goals?: unknown };
      const goals: Record<string, boolean> = {};
      if (e.goals && typeof e.goals === 'object') for (const [k, g] of Object.entries(e.goals as Record<string, unknown>)) goals[k] = g === true;
      out[id] = { visited: e.visited === true, goals };
    }
    return out;
  } catch {
    return {};
  }
}

function update(f: (p: Progress) => void, s: Pick<Storage, 'getItem' | 'setItem'> | null = store()): void {
  if (!s) return;
  const p = readProgress(s);
  f(p);
  try { s.setItem(KEY, JSON.stringify(p)); } catch { /* full or not allowed: progress is a nicety */ }
}

const entry = (p: Progress, id: string) => (p[id] ??= { visited: false, goals: {} });

/** The explorable a hash route shows, e.g. '#/explore/walker' gives 'walker'. */
export function explorableIdFromHash(hash: string): string | null {
  return /^#\/explore\/([a-z0-9-]+)/.exec(hash)?.[1] ?? null;
}

export function markVisited(id: string, s?: Pick<Storage, 'getItem' | 'setItem'> | null): void {
  update((p) => { entry(p, id).visited = true; }, s);
}

/** Record that a page has a goal (by its text), and whether it has been met; once met it stays met. */
export function recordGoal(id: string, goal: string, done: boolean, s?: Pick<Storage, 'getItem' | 'setItem'> | null): void {
  update((p) => { const e = entry(p, id); e.goals[goal] = e.goals[goal] === true || done; }, s);
}

export interface NodeStatus {
  visited: boolean;
  goalsMet: number;
  /** Goals seen so far on that page (it may have more further down, not yet shown). */
  goalsSeen: number;
  /** Not visited, and everything it builds on has been. */
  next: boolean;
}

export function nodeStatus(id: string, requires: string[], p: Progress): NodeStatus {
  const e = p[id];
  const goals = Object.values(e?.goals ?? {});
  const visited = e?.visited === true;
  return {
    visited,
    goalsMet: goals.filter(Boolean).length,
    goalsSeen: goals.length,
    next: !visited && requires.length > 0 && requires.every((r) => p[r]?.visited === true),
  };
}
