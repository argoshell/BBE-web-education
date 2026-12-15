// The list of sources at the foot of an explorable, and one citation, both with links to the works.

import type { ReactNode } from 'react';
import { WORKS, type WorkId } from './bibliography';
import { Rich } from './Rich';

/** A full stop after text, unless it already ends in one or in a question or exclamation mark. */
const stop = (text: string) => (/[.?!]\**$/.test(text) ? '' : '.');

/** One work: authors (year). Title, linked. Where it appeared. */
export function Cite({ id }: { id: WorkId }) {
  const w = WORKS[id];
  return (
    <>
      {w.authors} ({w.year}). <a href={w.url} target="_blank" rel="noreferrer"><Rich text={w.title} /></a>
      {w.linkNote ? <> ({<Rich text={w.linkNote} />})</> : null}{stop(w.title)} <Rich text={w.venue} />{stop(w.venue)}
      {w.also?.map((l) => <span key={l.url}> <a href={l.url} target="_blank" rel="noreferrer">{l.label[0].toUpperCase() + l.label.slice(1)}</a>.</span>)}
    </>
  );
}

/**
 * The sources a page follows (`ids`), then further reading (`more`), then any notes (`children`) on what the
 * page takes from them and what is its own.
 */
export function Sources({ ids, more = [], children }: { ids: WorkId[]; more?: WorkId[]; children?: ReactNode }) {
  return (
    <div className="xp-sources">
      <p className="xp-sources-head">Sources</p>
      <ul>{ids.map((id) => <li key={id}><Cite id={id} /></li>)}</ul>
      {more.length > 0 && (
        <>
          <p className="xp-sources-head">Further reading</p>
          <ul>{more.map((id) => <li key={id}><Cite id={id} /></li>)}</ul>
        </>
      )}
      {children}
    </div>
  );
}
