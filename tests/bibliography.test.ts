// The works the explorables cite: each has a link, each is cited somewhere, and every explorable lists its sources.

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { WORKS } from '../src/ui/explore/bibliography';
import { explorables } from '../src/ui/explore/catalog';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sourceFiles(join(dir, d.name)) : d.name.endsWith('.tsx') ? [join(dir, d.name)] : []);
}

describe('bibliography', () => {
  it('links every work, with DOIs written as doi.org links', () => {
    for (const [id, w] of Object.entries(WORKS)) {
      expect(w.url, id).toMatch(/^https:\/\//);
      if (w.url.includes('doi.org')) expect(w.url, id).toMatch(/^https:\/\/doi\.org\/10\.\d{4,9}\/\S+$/);
      for (const l of w.also ?? []) expect(l.url, id).toMatch(/^https:\/\//);
      expect(w.year, id).toMatch(/^\d{4}$/);
      for (const text of [w.authors, w.title, w.venue, w.linkNote ?? '']) {
        expect((text.match(/\*/g) ?? []).length % 2, `italics in ${id}`).toBe(0);
      }
    }
  });

  it('cites every work somewhere, and gives every explorable a list of sources', () => {
    const pages = sourceFiles('src/ui').map((f) => readFileSync(f, 'utf8'));
    const all = pages.join('\n');
    for (const id of Object.keys(WORKS)) expect(all, `${id} is never cited`).toMatch(new RegExp(`['"]${id}['"]`));
    const app = readFileSync('src/App.tsx', 'utf8');
    for (const e of explorables) {
      const m = app.match(new RegExp(`'explore/${e.id}': page\\(\\(\\) => import\\('\\./([^']+)'\\)`));
      expect(readFileSync(`src/${m![1]}.tsx`, 'utf8'), e.id).toMatch(/<Sources ids=\{\['\w+'/);
    }
  });
});
