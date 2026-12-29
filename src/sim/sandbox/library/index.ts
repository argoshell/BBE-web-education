// The sandbox's library, in the order of its groups.

import { ashbyEntries } from './ashby';
import { circuitEntries } from './circuits';
import { classicEntries } from './classics';
import { controlEntries } from './control';
import { explorableEntries } from './explorables';
import type { LibraryEntry, LibraryGroup } from './types';

export const libraryGroups: { id: LibraryGroup; label: string; about: string }[] = [
  { id: 'classics', label: 'Classic systems', about: 'Textbook systems whose answers are known.' },
  { id: 'circuits', label: 'Neural circuits of this site', about: 'The circuits of the labs and explorables, written out as equations.' },
  { id: 'explorables', label: 'Models from the explorables', about: 'The other systems this site explains.' },
  { id: 'ashby', label: 'Ashby’s machines', about: 'The systems of the Adaptivity chapter: stability, feedback, and the homeostat.' },
  { id: 'control', label: 'Control tasks', about: 'A body, a controller, and what the two do together.' },
];

export const library: LibraryEntry[] = [...classicEntries, ...circuitEntries, ...explorableEntries, ...ashbyEntries, ...controlEntries];

export const entryById = (id: string | undefined): LibraryEntry | undefined => (id ? library.find((e) => e.id === id) : undefined);

/** What the sandbox opens with. */
export const DEFAULT_ENTRY = 'van-der-pol';
