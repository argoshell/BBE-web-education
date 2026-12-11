// A deploy replaces every hashed file of the site, so a tab opened before it can no longer load the pages and
// workers it has not loaded yet ("Failed to fetch dynamically imported module"). These helpers notice that and get
// the new build: by reloading when the reader opens another page, and by asking them to reload when a worker of
// the old build fails to start on the page they are reading.

const RELOADED_AT = 'beer-web:reloaded-for-new-build';

/** The error a dynamic import gives when its file can't be loaded (in Chrome's, Firefox's and Safari's words). */
export function isChunkLoadError(err: unknown): boolean {
  const m = err instanceof Error ? err.message : String(err);
  return /dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(m);
}

/**
 * Reload the page to get the new build, unless that was tried in the last half minute: a deploy that is really
 * broken then shows its error instead of reloading forever. True if the page is reloading.
 */
export function reloadOnce(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT) ?? 0) < 30_000) return false;
    sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Load a page's module; if its file is gone because the site was deployed again, reload into the new build. */
export function loadFresh<M>(load: () => Promise<M>): Promise<M> {
  return load().catch((err: unknown) => {
    if (!isChunkLoadError(err) || !reloadOnce()) throw err;
    // Keep showing "Loading…" until the reload replaces the page
    return new Promise<M>(() => {});
  });
}

const mainScript = (html: Document | string): string | undefined => {
  if (typeof html !== 'string') return html.querySelector<HTMLScriptElement>('script[type="module"][src]')?.src;
  const src = /<script\b[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/.exec(html)?.[1];
  return src ? new URL(src, document.baseURI).href : undefined;
};

/** Whether the site now serves another build than the one this tab runs (its entry script has another name). */
export async function newBuildDeployed(): Promise<boolean> {
  const mine = mainScript(document);
  if (!mine) return false;
  try {
    const res = await fetch('./', { cache: 'no-store' });
    if (!res.ok) return false;
    const theirs = mainScript(await res.text());
    return !!theirs && theirs !== mine;
  } catch {
    return false;
  }
}

// Whether the reader has been asked to reload, for the banner
let stale = false;
let lastCheck = 0;
const listeners = new Set<() => void>();

export const staleBuild = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  },
  get: (): boolean => stale,
};

/** A worker failed: if that is because the site has a new build, ask the reader to reload (at most one check a minute). */
export function checkForNewBuild(): void {
  if (stale || Date.now() - lastCheck < 60_000) return;
  lastCheck = Date.now();
  void newBuildDeployed().then((yes) => {
    if (!yes || stale) return;
    stale = true;
    for (const l of listeners) l();
  });
}
