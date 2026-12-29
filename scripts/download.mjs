// One download with retries, for the scripts that fetch other authors' sources at pinned commits. A server that is
// busy for a moment (HTTP 5xx or 429, or a dropped connection) is asked again after a pause; anything else fails at once.
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

export async function download(url, tries = 5) {
  for (let k = 1; ; k++) {
    let status = 'no answer';
    try {
      const res = await fetch(url);
      if (res.ok) return Buffer.from(await res.arrayBuffer());
      status = `HTTP ${res.status}`;
      if (res.status < 500 && res.status !== 429) throw Object.assign(new Error(`${url}: ${status}`), { final: true });
    } catch (e) {
      if (e.final) throw e;
      status = status === 'no answer' ? String(e.message ?? e) : status;
    }
    if (k >= tries) throw new Error(`${url}: ${status} (after ${tries} tries)`);
    console.log(`${url}: ${status}; trying again`);
    await pause(1500 * 2 ** (k - 1));
  }
}
