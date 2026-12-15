// The Labs page and lab heads: every lab has a page, cites works in the bibliography, and every explorable's lab exists.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { labs } from '../src/ui/labs/catalog';
import { explorables } from '../src/ui/explore/catalog';
import { WORKS } from '../src/ui/explore/bibliography';

const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');

describe('labs catalog', () => {
  it('ids are unique and each is a lab route of the app, loaded with its head', () => {
    expect(new Set(labs.map((l) => l.id)).size).toBe(labs.length);
    for (const l of labs) expect(app).toContain(`labPage('${l.id}', `);
    // and no lab route is missing from the catalog
    const routes = [...app.matchAll(/labPage\('([^']+)', /g)].map((m) => m[1]);
    expect(routes.sort()).toEqual(labs.map((l) => l.id).sort());
  });

  it('every lab cites works in the bibliography and says what it reproduces and how it differs', () => {
    for (const l of labs) {
      expect(l.papers.length).toBeGreaterThan(0);
      for (const id of l.papers) expect(WORKS[id], `${l.id}: ${id}`).toBeDefined();
      for (const t of [l.name, l.basis, l.reproduces, l.differs]) expect(t.trim().length).toBeGreaterThan(0);
    }
  });

  it("every explorable's lab is in the catalog", () => {
    for (const e of explorables) if (e.lab) expect(labs.some((l) => l.id === e.lab), e.id).toBe(true);
  });

  it('an explorable names a lab only if it follows one of the papers that lab reproduces', () => {
    // the first author's surname and the year of one of the lab's papers both appear in the explorable's source
    const firstAuthor = (authors: string) => authors.split(/,| and /)[0].trim().split(' ').pop()!;
    for (const e of explorables) {
      if (!e.lab) continue;
      const lab = labs.find((l) => l.id === e.lab)!;
      const follows = lab.papers.some((id) => e.source.includes(firstAuthor(WORKS[id].authors)) && e.source.includes(WORKS[id].year));
      expect(follows, `${e.id} (${e.source}) is not about the papers of lab ${lab.id}`).toBe(true);
    }
  });
});
