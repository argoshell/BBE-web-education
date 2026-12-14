// Layout of an explorable explanation: a readable prose column with figures, and a contents rail
// that shows where the reader is.

import { useEffect, useState, type ReactNode } from 'react';
import './explore.css';
import { explorableIdFromHash, markVisited } from './progress';
import { reducedMotion } from './useLive';

export interface SectionInfo { id: string; title: string }

export function Article({ title, kicker, sections, children }: { title: string; kicker: ReactNode; sections: SectionInfo[]; children: ReactNode }) {
  const [active, setActive] = useState(sections[0]?.id);
  // Remembered in this browser for the home page's tree
  useEffect(() => { const id = explorableIdFromHash(location.hash); if (id) markVisited(id); }, []);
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
          <div className="xp-kicker">{kicker}</div>
          <h1>{title}</h1>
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
