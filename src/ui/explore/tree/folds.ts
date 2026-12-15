// Which branches of the home page's tree are folded away, remembered in localStorage. A first visit folds the branch
// after "CTRNNs", so the tree starts with Ashby's chain leading to Beer's neural networks.

const KEY = 'bbe-explore-folded';

/** Folded on a first visit. */
export const DEFAULT_FOLDED: readonly string[] = ['ctrnn'];

function store(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** The folded branches, by the explorable they follow; only explorables with children count. */
export function readFolds(hasChildren: (id: string) => boolean, s: Pick<Storage, 'getItem'> | null = store()): Set<string> {
  try {
    const raw = s?.getItem(KEY);
    if (raw == null) return new Set(DEFAULT_FOLDED.filter(hasChildren));
    const v: unknown = JSON.parse(raw);
    if (!Array.isArray(v)) return new Set(DEFAULT_FOLDED.filter(hasChildren));
    return new Set(v.filter((x): x is string => typeof x === 'string' && hasChildren(x)));
  } catch {
    return new Set(DEFAULT_FOLDED.filter(hasChildren));
  }
}

export function writeFolds(folded: Set<string>, s: Pick<Storage, 'setItem'> | null = store()): void {
  try { s?.setItem(KEY, JSON.stringify([...folded].sort())); } catch { /* full or not allowed: folding is a nicety */ }
}

/** Every explorable below one, at any depth. */
export function descendants(id: string, children: (id: string) => string[]): string[] {
  const out: string[] = [];
  const walk = (k: string) => { for (const c of children(k)) { out.push(c); walk(c); } };
  walk(id);
  return out;
}

/** The children shown: none below a folded explorable. */
export const shownChildren = (folded: Set<string>, children: (id: string) => string[]) =>
  (id: string): string[] => (folded.has(id) ? [] : children(id));
