// The head of a lab page: its name, the works it reproduces, what it reproduces and where it differs, and the
// explorables built on the same system.

import { Cite } from '../explore/Sources';
import { Rich } from '../explore/Rich';
import { explorablesOf, type LabEntry } from './catalog';
import './labs.css';

export function LabHeader({ lab, compact = false }: { lab: LabEntry; /** One line, with the works and the notes behind "About this lab". */ compact?: boolean }) {
  const xs = explorablesOf(lab.id);
  const about = (
    <>
      <ul className="lab-cites">{lab.papers.map((id) => <li key={id}><Cite id={id} /></li>)}</ul>
      <div className="lab-notes">
        <p><b>Model.</b> <Rich text={lab.basis} /></p>
        <p><b>Reproduces.</b> <Rich text={lab.reproduces} /></p>
        <p><b>Differs.</b> <Rich text={lab.differs} /></p>
        {xs.length > 0 && (
          <p><b>Explained step by step in</b>{' '}
            {xs.map((e, k) => <span key={e.id}>{k > 0 ? (k === xs.length - 1 ? ' and ' : ', ') : ''}<a href={`#/explore/${e.id}`}><Rich text={e.title} /></a></span>)}.
          </p>
        )}
      </div>
    </>
  );
  return (
    <header className={compact ? 'lab-head compact' : 'lab-head'}>
      <p className="lab-kicker"><a href="#/labs">Labs</a></p>
      <h2 className="lab-title"><Rich text={lab.name} /></h2>
      {compact ? <details className="lab-about"><summary>About this lab: what it reproduces and where it differs</summary>{about}</details> : about}
    </header>
  );
}
