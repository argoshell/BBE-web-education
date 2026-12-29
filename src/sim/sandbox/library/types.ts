// The sandbox's library: models ready to open, each a text in the sandbox's language (../lang.ts) with a note on
// where it comes from and what to try. Entries that restate a model of this site are checked against the site's
// own implementation in tests/sandboxLibrary*.test.ts.

/** The sandbox's views, by the question each answers. */
export type ViewId = 'series' | 'portrait' | 'equilibria' | 'rhythm' | 'bifurcation' | 'basins' | 'chaos';

export type LibraryGroup = 'circuits' | 'explorables' | 'ashby' | 'classics' | 'control';

export interface LibraryEntry {
  /** Unique, lowercase with hyphens; part of the address. */
  id: string;
  group: LibraryGroup;
  /** What it is, in a few words. */
  title: string;
  /** One or two sentences: what the system is and what it shows. Plain words. */
  about: string;
  /** The model. Its first comment line is its title in the editor. */
  text: string;
  /** The page of this site the model comes from: an explorable's id (src/ui/explore/catalog.ts) or a lab's
   *  (src/ui/labs/catalog.ts). */
  from?: { kind: 'explorable' | 'lab'; id: string };
  /** Where the equations were first published, if not this site (author, year; no links). */
  source?: string;
  /** What differs from the site's page or the source: what was left out or frozen to make it a model of this kind. */
  differs?: string;
  /** Things to do with it, each in a view: an instruction and what will be seen. */
  tryIt: { view: ViewId; text: string }[];
  /** How the sandbox opens it. Names are states or auxiliary quantities as written in the model (e.g. `y[1]`, `o[2]`). */
  open?: {
    view?: ViewId;
    /** Axes of the phase portrait. */
    x?: string;
    y?: string;
    /** Their ranges. */
    xr?: [number, number];
    yr?: [number, number];
    /** What the time series shows first (default: all states). */
    series?: string[];
    /** The parameter the bifurcation view starts with, and its range. */
    param?: string;
    range?: [number, number];
    /** What the bifurcation and orbit diagrams plot. */
    of?: string;
  };
}
