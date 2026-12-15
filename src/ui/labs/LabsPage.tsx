// The Labs page: every lab, by the published work it reproduces, in the order of the first paper.

import { Cite } from '../explore/Sources';
import { Rich } from '../explore/Rich';
import { explorablesOf, labs } from './catalog';
import './labs.css';

export function LabsPage() {
  const ordered = [...labs].sort((a, b) => a.year - b.year);
  return (
    <div className="labs-page">
      <h2 className="labs-title">Labs</h2>
      <p className="labs-intro">
        Each lab reproduces published work: the paper&apos;s agent and task, evolution in your browser, and tools to analyse
        what evolved. Where the authors&apos; code exists, the lab is a port of it, checked against the original to
        floating-point rounding; where it does not, the lab is built from the paper and lists what the paper leaves open.
        For the ideas one at a time, see the <a href="#/explore">explorables</a>.
      </p>
      <ol className="labs-list">
        {ordered.map((l) => {
          const xs = explorablesOf(l.id);
          return (
            <li key={l.id} className="labs-item">
              <h3><a href={`#/${l.id}`}><Rich text={l.name} /></a></h3>
              <ul className="lab-cites">{l.papers.map((id) => <li key={id}><Cite id={id} /></li>)}</ul>
              <p><Rich text={l.reproduces} /></p>
              <p className="labs-meta">
                <Rich text={l.basis} />
                {xs.length > 0 && <> Explorable: {xs.map((e, k) => <span key={e.id}>{k > 0 ? ', ' : ''}<a href={`#/explore/${e.id}`}><Rich text={e.title} /></a></span>)}.</>}
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
