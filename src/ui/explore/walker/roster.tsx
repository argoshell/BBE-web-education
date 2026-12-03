// The page's five walkers as one table, in order of size, with a choice of extra columns. Picking a row selects the
// walker shown in the figure that holds the table.

import type { ReactNode } from 'react';
import { WALKER_IDS, WALKERS, type WalkerId } from './walkers';

export interface RosterColumn { label: ReactNode; value: (id: WalkerId) => ReactNode }

export function WalkerRoster({ id, setId, columns, caption }: { id: WalkerId; setId: (id: WalkerId) => void; columns: RosterColumn[]; caption?: ReactNode }) {
  return (
    <div className="xp-roster">
      <table>
        {caption && <caption>{caption}</caption>}
        <thead>
          <tr><th>walker</th><th>neurons</th><th>sensor</th>{columns.map((c, k) => <th key={k}>{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {WALKER_IDS.map((k) => (
            <tr key={k} className={k === id ? 'on' : undefined} onClick={() => setId(k)}>
              <td><button className="btn small" aria-pressed={k === id} onClick={(e) => { e.stopPropagation(); setId(k); }}>{WALKERS[k].short}</button></td>
              <td className="num">{WALKERS[k].neurons}</td>
              <td>{WALKERS[k].sensor ? 'yes' : 'no'}</td>
              {columns.map((c, j) => <td key={j} className="num">{c.value(k)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
