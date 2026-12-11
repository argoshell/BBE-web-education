// One of Ashby's own figures, cropped from the scan of the book, kept out of sight until the reader asks for it:
// the interactive figure beside it is the page's version; this shows what Ashby drew.

import { useState, type ReactNode } from 'react';
import { BOOK, scanPageUrl } from './book';
import manifest from './book/manifest.json';

interface BookFigureInfo { id: string; file: string; width: number; height: number; caption: string; bookPage: number; scanPage: number }

// Only the addresses are bundled; an image is fetched when its figure is opened
const urls = import.meta.glob<string>('./book/*.webp', { eager: true, query: '?url', import: 'default' });
const byId = new Map((manifest as BookFigureInfo[]).map((f) => [f.id, f]));

/**
 * `id` is Ashby's own number for the figure, e.g. "7/5/1" (chapter/section/index). `children` is an optional
 * sentence on what to look for, or on how the page's version differs.
 */
export function BookFigure({ id, children }: { id: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const f = byId.get(id);
  if (!f) return null;
  const src = urls[`./book/${f.file}`];
  // The manifest's captions start with the printed label, which the summary line already gives
  const caption = f.caption.replace(/^Figure \d+\/\d+\/\d+[.:]\s*/, '');
  return (
    <details className="xp-book" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Ashby's original: Figure {f.id}</summary>
      {open && (
        <figure>
          <div className="xp-book-paper">
            <img src={src} width={f.width} height={f.height} alt={`Figure ${f.id} of Design for a Brain${caption ? `: ${caption}` : ''}`} loading="lazy" decoding="async" />
          </div>
          <figcaption>
            {caption && <span className="xp-book-caption">{caption}</span>}
            {children && <span>{children}</span>}
            <span className="muted small">
              W. Ross Ashby, <i>{BOOK.title}</i>, {BOOK.edition}, p. {f.bookPage}.{' '}
              <a href={scanPageUrl(f.scanPage)} target="_blank" rel="noreferrer">Read this page in the Internet Archive's scan</a>{' '}
              (MBLWHOI Library; no known copyright restrictions).
            </span>
          </figcaption>
        </figure>
      )}
    </details>
  );
}
