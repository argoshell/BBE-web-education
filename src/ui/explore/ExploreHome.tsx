// Home page: choose a model system to explore. Each explorable builds one system up from pieces,
// interactively; the lab pages hold the full all-in-one tools.

import { explorables } from './catalog';
import './explore.css';

export function ExploreHome() {
  return (
    <div className="xh">
      <header className="xh-hero">
        <div className="xp-kicker">Explorable explanations</div>
        <h1>Evolved brains and bodies, one idea at a time</h1>
        <p>
          Each explorable takes one model system and builds it up piece by piece: most come from Randall Beer's
          evolutionary robotics work, and the last few go back to W. Ross Ashby's <i>Design for a Brain</i> and the work
          that followed it. You read a little, change something, predict what will happen, and see whether you were right.
          Start with the neural circuit that most of the other systems use.
        </p>
      </header>
      <div className="xh-grid">
        {explorables.map((e, k) => {
          const body = (
            <>
              <div className="meta">
                <span className="xh-step">{String(k + 1).padStart(2, '0')}</span>
                <span className={`xh-badge${e.ready ? ' ready' : ''}`}>{e.ready ? 'Ready' : 'Coming soon'}</span>
                {e.builds && <span className="muted">builds on: {e.builds}</span>}
              </div>
              <h2>{e.title}</h2>
              <p className="q">{e.question}</p>
            </>
          );
          return e.ready ? (
            <a key={e.id} className="xh-card ready" href={`#/explore/${e.id}`}>
              {body}
              <div className="meta"><b style={{ color: 'var(--accent)' }}>Start exploring →</b></div>
            </a>
          ) : (
            <div key={e.id} className="xh-card">
              {body}
              {e.lab && <div className="meta"><a href={`#/${e.lab}`}>Open the full lab page →</a></div>}
            </div>
          );
        })}
      </div>
      <h2 className="xh-section-title">The lab</h2>
      <p className="secondary" style={{ maxWidth: 720, fontSize: 15, lineHeight: 1.6 }}>
        The lab pages along the top hold the complete tools for each system: every parameter, analysis, information
        measure and in-browser evolution, all on one page. They are best once you know what you're looking at.
      </p>
    </div>
  );
}
