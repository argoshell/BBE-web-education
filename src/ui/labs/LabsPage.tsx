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
      <aside className="labs-sandbox">
        <h3><a href="#/sandbox">Sandbox: a model of your own</a></h3>
        <p>
          Write a dynamical system as a few lines of mathematics, or open one of this site&apos;s models as equations, and
          analyze it with the same tools: resting states and their stability, phase portraits with nullclines, limit cycles,
          bifurcations across a parameter, basins of attraction and Lyapunov exponents. Its library holds the circuits behind
          these labs, the systems of the explorables, classic textbook systems and a few control tasks, each with things to
          try. Any lab&apos;s circuit can be sent there from its Dynamics card.
        </p>
      </aside>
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
