// Layout of an explorable explanation: a readable prose column with figures, and a contents rail
// that shows where the reader is.

import { useEffect, useState, type ReactNode } from 'react';
import { explorableById } from './catalog';
import './explore.css';
import { markVisited } from './progress';
import { Rich } from './Rich';
import { reducedMotion } from './useLive';

export interface SectionInfo { id: string; title: string }

/** An explorable's page: its title, subtitle and source come from the catalog (catalog.ts). */
export function Article({ id, sections, children }: { id: string; sections: SectionInfo[]; children: ReactNode }) {
  const entry = explorableById.get(id);
  const [active, setActive] = useState(sections[0]?.id);
  // Remembered in this browser for the home page's tree
  useEffect(() => { markVisited(id); }, [id]);
  useEffect(() => {
    const els = sections.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-80px 0px -60% 0px' });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [sections]);
  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
  if (!entry) throw new Error(`No explorable ${id} in the catalog`);
  return (
    <div className="xp">
      <nav className="xp-toc" aria-label="Contents">
        <a className="xp-back" href="#/explore">← All explorables</a>
        <ol>
          {sections.map((s, k) => (
            <li key={s.id}><button className={active === s.id ? 'on' : ''} aria-current={active === s.id ? 'step' : undefined} onClick={() => go(s.id)}>
              <span className="xp-toc-n">{k}</span>{s.title}
            </button></li>
          ))}
        </ol>
      </nav>
      <article className="xp-article">
        <header className="xp-head">
          <div className="xp-kicker">{entry.draft && <span className="xp-draft">Draft</span>}Explorable explanation · <Rich text={entry.source} /></div>
          <h1>{entry.title}</h1>
          <p className="xp-subtitle"><Rich text={entry.subtitle} /></p>
          {entry.draft && <p className="xp-draft-note">A first draft, not yet reviewed: its text, figures and checks may still change.</p>}
        </header>
        {children}
      </article>
    </div>
  );
}

export function Section({ id, n, title, children }: { id: string; n: number; title: string; children: ReactNode }) {
  return (
    <section id={id} className="xp-section">
      <h2><span className="xp-section-n">{n}</span>{title}</h2>
      {children}
    </section>
  );
}
