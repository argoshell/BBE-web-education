// Which branches of the home page's map are folded away, remembered in localStorage. A first visit shows everything.

const KEY = 'bbe-explore-folded';

function store(): Storage | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage; } catch { return null; }
}

/** The folded branches, by the explorable they follow; only explorables that can fold count (a fold stored by an
 * earlier version of the map, such as the start path's, is dropped). */
export function readFolds(foldable: (id: string) => boolean, s: Pick<Storage, 'getItem'> | null = store()): Set<string> {
  try {
    const v: unknown = JSON.parse(s?.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && foldable(x)) : []);
  } catch {
    return new Set();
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
