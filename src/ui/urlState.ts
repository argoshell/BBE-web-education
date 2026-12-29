// Encode page state into the URL hash so configurations can be shared: #/<page>?s=<base64url JSON>

export function parseHash(): { page: string; state: unknown } {
  const h = window.location.hash.replace(/^#\/?/, '');
  const [page, query = ''] = h.split('?');
  const s = new URLSearchParams(query).get('s');
  let state: unknown = null;
  if (s) {
    try {
      const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
      state = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    } catch {
      state = null;
    }
  }
  return { page: page || 'explore', state };
}

export function hashFor(page: string, state?: unknown): string {
  if (state === undefined) return `#/${page}`;
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const s = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#/${page}?s=${s}`;
}

let timer = 0;
/** Update the hash without adding history entries (debounced). Returns a cancel function. */
export function writeHash(page: string, state: unknown): () => void {
  clearTimeout(timer);
  timer = window.setTimeout(() => {
    // Only rewrite if we are still on this page (and keep the address's other parameters, such as a lab's view)
    if (parseHash().page !== page) return;
    const q = query();
    q.set('s', hashFor(page, state).split('?s=')[1]);
    history.replaceState(null, '', `#/${page}?${q}`);
  }, 300);
  return () => clearTimeout(timer);
}

const query = () => new URLSearchParams(window.location.hash.split('?')[1] ?? '');

/** A plain parameter of the address beside the state, such as `v`, the view a lab page is opened at. */
export function hashParam(name: string): string | null {
  return query().get(name);
}

/** Set (or with null remove) a plain parameter of the address without adding a history entry. */
export function setHashParam(page: string, name: string, value: string | null): void {
  if (parseHash().page !== page) return;
  const q = query();
  if (value === null) q.delete(name); else q.set(name, value);
  const rest = q.toString();
  history.replaceState(null, '', rest ? `#/${page}?${rest}` : `#/${page}`);
}
